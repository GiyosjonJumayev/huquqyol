// Kompaniya: shartnomalar arxivi va skanerdan o‘qish (v4.14).
// Skaner (rasm) yoki PDF yuklanadi → matn olinadi (rasm — serverdagi Tesseract OCR; matnli PDF — brauzerda pdf.js;
// skanerlangan PDF — brauzer sahifalarni rasmga aylantiradi, server OCR qiladi) → shartnoma maydonlari TAKLIF qilinadi
// (server/contractParse.js) → foydalanuvchi tekshirib saqlaydi. Asl fayl yozuvga biriktirilib, faqat shu tashkilotga ko‘rinadi.
// Matn faqat qidiruv uchun saqlanadi; fayl va matn logga yozilmaydi. AI ishlatilmaydi — hujjat tashqi xizmatga chiqmaydi.
import { createHash } from "node:crypto";
import { q, one, tx } from "./db.js";
import { clean, ValidationError } from "./validate.js";
import { recognize, OcrError } from "./ocr.js";
import { parseContract } from "./contractParse.js";
import { fixMixedScript } from "./docparse.js";
import { audit } from "./billing.js";

export const FILE_MAX = 10 * 1024 * 1024, ORG_QUOTA = 300 * 1024 * 1024, ORG_FILES = 2000, OCR_PAGES = 3;
const err = (key, status = 400, vars) => Object.assign(new ValidationError(key, vars), { status });
const MIME = { "application/pdf": b => b.subarray(0, 5).toString("latin1") === "%PDF-", "image/jpeg": b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  "image/png": b => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) };
const EXT = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png" };

function dataUrl(v, allowed, max){
  const m = /^data:([a-z]+\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/]+={0,2})$/.exec(typeof v === "string" ? v : "");
  if (!m || !allowed.includes(m[1])) throw err("arcFormat");
  const buf = Buffer.from(m[2], "base64");
  if (buf.length > max) throw err("arcBig", 413, { n: Math.round(max / 1048576) });
  if (buf.length < 100 || !MIME[m[1]](buf)) throw err("arcFormat");
  return { mime: m[1], buf };
}
/** Fayl nomi: boshqaruv va yo‘l belgilarisiz, kengaytma turiga mos. */
export function safeFileName(name, mime){
  const base = clean(String(name || ""), 120).replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").replace(/\.[A-Za-z0-9]{1,5}$/, "").trim() || "hujjat";
  return `${base}.${EXT[mime]}`;
}
export function vScan(b){
  const file = dataUrl(b?.file, Object.keys(MIME), FILE_MAX);
  const name = safeFileName(b?.name, file.mime);
  let text = null, images = [];
  if (file.mime === "application/pdf"){
    if (typeof b?.text === "string" && b.text.replace(/\s/g, "").length >= 40) text = clean(b.text, 60_000);
    else {
      images = (Array.isArray(b?.images) ? b.images : []).slice(0, OCR_PAGES).map(x => dataUrl(x, ["image/jpeg", "image/png"], 3_500_000).buf);
      if (!images.length) throw err("arcNoText");
    }
  } else images = [file.buf];
  const record = b?.record == null || b.record === "" ? null : Number(b.record);
  if (record != null && !Number.isSafeInteger(record)) throw err("notFound", 404);
  return { ...file, name, text, images, record };
}

/** POST /api/company/scan — {name, file, text?, images?, record?} → {id, fields, found, excerpt, engine, confidence} */
export async function scanFile(req, res){
  const orgId = req.user.org_id; if (!orgId) throw err("forbidden", 403);
  const v = vScan(req.body);
  const org = await one("select name, inn from organizations where id = $1", [orgId]);
  if (v.record != null && !await one("select id from org_records where org_id = $1 and id = $2", [orgId, v.record])) throw err("notFound", 404);
  const used = await one("select coalesce(sum(size), 0)::bigint s, count(*)::int n from org_files where org_id = $1", [orgId]);
  if (Number(used.s) + v.buf.length > ORG_QUOTA || used.n >= ORG_FILES) throw err("arcQuota", 409, { n: Math.round(ORG_QUOTA / 1048576) });
  // Matn: PDF’dagi matn (aniq) yoki OCR (sahifalar navbat bilan; band yoki sekin bo‘lsa — foydalanuvchiga tushunarli xato)
  let text = v.text, engine = "pdf", confidence = 100;
  if (text == null){
    engine = "ocr";
    const pages = [];
    try { for (const img of v.images) pages.push(await recognize(img)); }
    catch (e){ if (e instanceof OcrError) throw err(e.key, e.status); throw e; }
    text = fixMixedScript(pages.map(p => p.text).join("\n\n"));
    confidence = Math.round(pages.reduce((s, p) => s + p.confidence, 0) / Math.max(1, pages.length));
  }
  const fields = parseContract(text, { ownName: org?.name || "", ownInn: org?.inn || "" });
  const sha = createHash("sha256").update(v.buf).digest("hex");
  const row = await tx(async run => {
    const r = (await run(`insert into org_files(org_id, record_id, name, mime, size, sha256, data, text, engine, uploaded_by)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`, [orgId, v.record, v.name, v.mime, v.buf.length, sha, v.buf, text.slice(0, 60_000), engine, req.user.id])).rows[0];
    await audit(run, { userId: req.user.id, action: "company.file", target: `file:${r.id}`, data: { org: orgId, record: v.record, size: v.buf.length, engine }, ip: req.ip });
    return r;
  });
  const { found, ...suggest } = fields;
  res.status(201).json({ ok: true, id: Number(row.id), name: v.name, size: v.buf.length, engine, confidence, lowQuality: engine === "ocr" && confidence < 55,
    fields: suggest, found, excerpt: text.replace(/\s+/g, " ").trim().slice(0, 500) });
}
/** Yangi yozuv saqlanganda: shu tashkilotning biriktirilmagan fayli yozuvga ulanadi (createRecord ichida). */
export async function attachPending(run, orgId, recordId, fileId){
  const id = Number(fileId);
  if (!Number.isSafeInteger(id) || id <= 0) return false;
  return (await run("update org_files set record_id = $3 where id = $1 and org_id = $2 and record_id is null", [id, orgId, recordId])).rowCount > 0;
}
/** Yozuvlar bo‘yicha fayllar ro‘yxati (ma’lumotsiz). */
export async function filesOf(orgId, recordId){
  return (await q("select id, name, mime, size, engine, created_at from org_files where org_id = $1 and record_id = $2 order by created_at", [orgId, recordId])).rows
    .map(f => ({ ...f, id: Number(f.id), size: Number(f.size) }));
}
/** GET /kompaniya/fayl/:id — faqat shu tashkilot a’zosi; har doim yuklab olish (brauzerda ochilmaydi). */
export async function downloadFile(req, res, next){
  const id = Number(req.params.id);
  if (!req.user?.org_id || !Number.isSafeInteger(id)) return next();
  const f = await one("select id, name, mime, data from org_files where id = $1 and org_id = $2 and record_id is not null", [id, req.user.org_id]);
  if (!f) return next();
  res.set({ "Content-Type": MIME[f.mime] ? f.mime : "application/octet-stream",
    "Content-Disposition": `attachment; filename="${f.name.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "")}"; filename*=UTF-8''${encodeURIComponent(f.name)}`,
    "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "sandbox; default-src 'none'" }).send(f.data);
}
/** POST /api/company/files/:id/delete */
export async function deleteFile(req, res){
  const id = Number(req.params.id), orgId = req.user.org_id;
  if (!orgId || !Number.isSafeInteger(id)) throw err("notFound", 404);
  const r = await tx(async run => {
    const x = (await run("delete from org_files where id = $1 and org_id = $2 returning record_id", [id, orgId])).rows[0];
    if (x) await audit(run, { userId: req.user.id, action: "company.file.delete", target: `file:${id}`, data: { org: orgId, record: x.record_id == null ? null : Number(x.record_id) }, ip: req.ip });
    return x;
  });
  if (!r) throw err("notFound", 404);
  res.json({ ok: true });
}
