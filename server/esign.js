// E-IMZO elektron raqamli imzo (ERI): ish arizasini fuqaro va/yoki yurist o‘z kaliti bilan imzolaydi.
// Oqim: brauzer GET /api/esign/case/:id → imzolanadigan matn (manifest: ish raqami, hujjat turi, mazmun SHA-256) →
// foydalanuvchi kompyuteridagi E-IMZO dasturi PKCS#7 yasaydi (public/esign.js) → POST /api/esign/case/:id.
// Server: imzolangan matn hozirgi hujjat bilan aynan bir xilligini, sertifikat muddatini tekshiradi; EIMZO_SERVER_URL berilgan bo‘lsa —
// E-IMZO-SERVER orqali imzo va sertifikatni rasmiy tekshiradi. Bu ulanmagan bo‘lsa holat «tekshirilmagan» deb halol ko‘rsatiladi.
// Har bir imzoga tekshirish kodi beriladi: /imzo/KOD (kodi bor kishi hujjat turi, imzochi va vaqtni ko‘radi, hujjat matnini emas).
// Ish paketi o‘chirilganda (qaytarib olish, rad, 90 kun) imzolar ham o‘chiriladi.
import { createHash, randomInt } from "node:crypto";
import { q, one } from "./db.js";
import { ValidationError } from "./validate.js";
import { audit } from "./billing.js";
import { caseFor } from "./market.js";
import { parsePkcs7 } from "./pkcs7.js";

const err = (key, status = 400, vars) => Object.assign(new ValidationError(key, vars), { status });
export const PKCS7_MAX = 64 * 1024;
const ALPHA = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";                 // 0/O, 1/I/L yo‘q — qo‘lda terishda adashmaslik uchun

const stable = v => Array.isArray(v) ? `[${v.map(stable).join(",")}]`
  : v && typeof v === "object" ? `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${stable(v[k])}`).join(",")}}` : JSON.stringify(v ?? null);
export const docHash = data => createHash("sha256").update(stable(data)).digest("hex");

/** Imzolanadigan matn: til va dizaynga bog‘liq emas, faqat ish raqami, hujjat turi va mazmun xeshi. */
export function manifest(c){
  const d = c.case_data, sha = docHash(d);
  return { sha, text: `HuquqYo‘l — E-IMZO\nIsh №${c.id} · ${d.scenario}/${d.recipient || "-"}\nSHA-256: ${sha}` };
}
export const newCode = () => Array.from({ length: 16 }, () => ALPHA[randomInt(ALPHA.length)]).join("").replace(/(.{4})(?!$)/g, "$1-");
export const normCode = s => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 16).replace(/(.{4})(?!$)/g, "$1-");

// Shaxsiy raqamlar ochiq ko‘rsatilmaydi: oxirgi 4 ta belgi
const mask = s => s ? "•".repeat(Math.max(0, String(s).length - 4)) + String(s).slice(-4) : null;
function signerOf(s){
  const sub = s.subject || {};
  const cn = sub.cn || [sub.surname, sub.given].filter(Boolean).join(" ") || "—";
  return { cn: cn.slice(0, 200), org: sub.org?.slice(0, 200) || null, title: sub.title?.slice(0, 200) || null,
    tin: mask(sub.tin || sub.uid), pinfl: mask(sub.pinfl), serial: s.serial?.slice(0, 80) || null,
    validTo: s.notAfter, signedAt: s.signingTime };
}

/** E-IMZO-SERVER: POST /backend/pkcs7/verify/attached (faqat backend’dan). valid | invalid | unverified (ulanmagan yoki javob yo‘q). */
export async function remoteVerify(pkcs7, { ip, host } = {}){
  const url = (process.env.EIMZO_SERVER_URL || "").replace(/\/+$/, "");
  if (!url) return { status: "unverified", note: "off" };
  try {
    const r = await fetch(`${url}/backend/pkcs7/verify/attached`, { method: "POST", body: pkcs7,
      headers: { "Content-Type": "text/plain", "X-Real-IP": ip || "127.0.0.1", ...(host ? { Host: host } : {}) }, signal: AbortSignal.timeout(10000) });
    if (!r.ok) return { status: "unverified", note: `http ${r.status}` };
    const j = await r.json();
    const signers = j?.pkcs7Info?.signers || [];
    if (j?.status !== 1) return { status: "invalid", note: String(j?.message || j?.status).slice(0, 200) };
    const ok = signers.length && signers.every(s => s.verified !== false && s.certificateVerified !== false && s.certificateValidAtSigningTime !== false);
    return ok ? { status: "valid", note: "" } : { status: "invalid", note: "signer" };
  } catch (e){ return { status: "unverified", note: e.name === "TimeoutError" ? "timeout" : "network" }; }
}

const view = r => ({ code: r.code, mine: !!r.mine, cn: r.cn, org: r.org, title: r.title, tin: r.tin, pinfl: r.pinfl, status: r.status,
  validTo: r.valid_to, signedAt: r.signed_at, at: r.created_at });

/** Ishning hozirgi hujjatiga qo‘yilgan imzolar (eskilari — hujjat o‘zgargan bo‘lsa — ko‘rsatilmaydi). */
export async function signaturesFor(c, userId){
  if (!c.case_data) return [];
  const { sha } = manifest(c);
  const r = await q(`select *, user_id = $3 as mine from signatures where consultation_id = $1 and doc_sha = $2 order by created_at`, [c.id, sha, userId]);
  return r.rows.map(view);
}

/** GET /api/esign/case/:id — imzolanadigan matn (base64) va mavjud imzolar. */
export async function prepareCase(req, res){
  const c = await caseFor(req.user, req.params.id);
  if (!c?.case_data) throw err("notFound", 404);
  const m = manifest(c);
  res.set("Cache-Control", "private, no-store").json({ data64: Buffer.from(m.text, "utf8").toString("base64"), sha: m.sha, signatures: await signaturesFor(c, req.user.id) });
}

/** POST /api/esign/case/:id — {pkcs7} (base64, attached). */
export async function signCase(req, res){
  const c = await caseFor(req.user, req.params.id);
  if (!c?.case_data) throw err("notFound", 404);
  if (["declined", "cancelled"].includes(c.status)) throw err("msgClosed", 409);
  const raw = String(req.body?.pkcs7 ?? "").replace(/\s+/g, "");
  if (!raw || raw.length > PKCS7_MAX || !/^[A-Za-z0-9+/]+=*$/.test(raw)) throw Object.assign(err("signBad"), { field: "pkcs7" });
  let p;
  try { p = parsePkcs7(raw); } catch { throw Object.assign(err("signBad"), { field: "pkcs7" }); }
  const m = manifest(c);
  // Imzolangan matn aynan shu ishning hozirgi hujjati bo‘lishi shart (boshqa hujjat yoki eski nusxa imzosi qabul qilinmaydi)
  if (!p.content.equals(Buffer.from(m.text, "utf8"))) throw Object.assign(err("signMismatch"), { field: "pkcs7" });
  const s = signerOf(p.signers[0]), now = Date.now();
  if (!s.validTo || s.validTo.getTime() < now || (p.signers[0].notBefore && p.signers[0].notBefore.getTime() > now + 5 * 60e3)) throw Object.assign(err("signExpired"), { field: "pkcs7" });
  const v = await remoteVerify(raw, { ip: req.ip, host: (process.env.PUBLIC_HOST || req.get("host") || "").trim() });
  if (v.status === "invalid") throw Object.assign(err("signInvalid"), { field: "pkcs7" });
  // Bir kishi bitta hujjatni bir marta imzolaydi: qayta imzolash eski yozuvni yangilaydi (kod o‘zgarmaydi)
  const row = await one(`insert into signatures(code, consultation_id, user_id, doc_sha, pkcs7, cn, org, title, tin, pinfl, cert_serial, valid_to, signed_at, status, verify_note, verified_at)
    values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, case when $14 = 'valid' then now() end)
    on conflict (consultation_id, user_id, doc_sha) do update set pkcs7 = excluded.pkcs7, cn = excluded.cn, org = excluded.org, title = excluded.title,
      tin = excluded.tin, pinfl = excluded.pinfl, cert_serial = excluded.cert_serial, valid_to = excluded.valid_to, signed_at = excluded.signed_at,
      status = excluded.status, verify_note = excluded.verify_note, verified_at = excluded.verified_at, created_at = now()
    returning *, true as mine`,
    [newCode(), c.id, req.user.id, m.sha, raw, s.cn, s.org, s.title, s.tin, s.pinfl, s.serial, s.validTo, s.signedAt || new Date(), v.status, v.note]);
  await audit(q, { userId: req.user.id, action: "case.sign", target: `consultation:${c.id}`, data: { status: v.status }, ip: req.ip });
  res.status(201).json({ ok: true, signature: view(row) });
}

/** Ochiq tekshirish (/imzo/KOD): faqat kod bilan; hujjat matni va to‘liq shaxsiy raqamlar ko‘rsatilmaydi. */
export async function lookupCode(code){
  const k = normCode(code);
  if (k.length !== 19) return null;
  const r = await one(`select s.*, c.case_data, c.id as cid from signatures s join consultations c on c.id = s.consultation_id where s.code = $1`, [k]);
  if (!r) return null;
  const current = !!r.case_data && docHash(r.case_data) === r.doc_sha;
  return { ...view(r), sha: r.doc_sha, current, scenario: r.case_data?.scenario || null, recipient: r.case_data?.recipient || null };
}

/** Soatlik vazifa: E-IMZO-SERVER ulangan bo‘lsa, «tekshirilmagan» imzolarni qayta tekshirish (7 kun ichidagilar, 20 tadan). */
export async function reverifyPending(){
  if (!process.env.EIMZO_SERVER_URL) return 0;
  const rows = (await q("select id, pkcs7 from signatures where status = 'unverified' and created_at > now() - interval '7 days' order by id limit 20")).rows;
  let n = 0;
  for (const r of rows){
    const v = await remoteVerify(r.pkcs7, { host: process.env.PUBLIC_HOST });
    if (v.status === "unverified") continue;
    await q("update signatures set status = $2, verify_note = $3, verified_at = now() where id = $1", [r.id, v.status, v.note]); n++;
  }
  return n;
}
