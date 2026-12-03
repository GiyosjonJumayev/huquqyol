// «Ish xonasi» — yurist va fuqaro o‘rtasidagi yopiq kanal (/hisob/ish/:id): xabarlar, yuristning bosqich yangilanishlari, o‘qilganlik.
// Faqat ikki ishtirokchi ko‘radi va yozadi (caseFor). Rad etilgan / bekor qilingan so‘rovda yozib bo‘lmaydi.
// Xat (e-pochta) matnsiz: «yangi xabar bor» va havola; bir ishga 30 daqiqada ko‘pi bilan bitta xat.
// Yopilgan ishlarda xabarlar 90 kundan keyin o‘chiriladi (server/jobs.js) — maxfiylik siyosatidagi va’da.
import { q, one, tx } from "./db.js";
import { ValidationError } from "./validate.js";
import { audit } from "./billing.js";
import { caseFor } from "./market.js";

const err = (key, status = 400, vars) => Object.assign(new ValidationError(key, vars), { status });
export const MSG_MAX = 4000;
// Yurist yozadigan bosqichlar (faqat yorliq — sana va matnni yurist o‘zi yozadi, tizim muddat o‘ylab topmaydi)
export const STAGES = ["hujjat", "topshirildi", "majlis", "javob", "qaror", "ijro", "boshqa"];
const OPEN = ["requested", "offered", "agreed", "completed"];

/** Xabar matni: boshqaruv belgilarisiz (yangi qator qoladi), bo‘sh emas, 4000 belgigacha. */
export function vMessage(v){
  const s = String(v ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000B-\u001F\u007F‪-‮⁦-⁩]/g, "").replace(/\n{4,}/g, "\n\n\n").trim();
  if (!s) throw Object.assign(err("msgEmpty"), { field: "body" });
  if (s.length > MSG_MAX) throw Object.assign(err("msgLong", 400, { n: MSG_MAX }), { field: "body" });
  return s;
}

const row = (r, me) => ({ id: Number(r.id), mine: Number(r.sender_id) === me, kind: r.kind, stage: r.stage, body: r.body, at: r.created_at, read: !!r.read_at });

/** Ish xabarlari (eskidan yangiga). after — shu id dan keyingilari (yangilash uchun). */
export async function messagesOf(consultationId, userId, after = 0){
  const rows = (await q(`select id, sender_id, kind, stage, body, created_at, read_at from consultation_messages
    where consultation_id = $1 and id > $2 order by id limit 500`, [consultationId, after])).rows;
  return rows.map(r => row(r, userId));
}
/** Menga kelgan o‘qilmaganlarni o‘qilgan deb belgilash (sahifa ochilganda / yangilanganda). */
export const markRead = (consultationId, userId) =>
  q("update consultation_messages set read_at = now() where consultation_id = $1 and sender_id is distinct from $2 and read_at is null", [consultationId, userId]);
/** «Hisobim» ro‘yxati uchun: har bir ish bo‘yicha o‘qilmagan xabarlar soni. */
export async function unreadFor(userId){
  const r = await q(`select m.consultation_id as id, count(*)::int as n from consultation_messages m join consultations c on c.id = m.consultation_id
    join lawyer_profiles p on p.id = c.lawyer_id
    where (c.citizen_id = $1 or p.user_id = $1) and m.sender_id is distinct from $1 and m.read_at is null group by m.consultation_id`, [userId]);
  return new Map(r.rows.map(x => [Number(x.id), x.n]));
}

/** POST /api/consultations/:id/message — {body, kind?: "update", stage?} */
export async function postMessage(req, res){
  const c = await caseFor(req.user, req.params.id);
  if (!c) throw err("notFound", 404);
  if (!OPEN.includes(c.status)) throw err("msgClosed", 409);
  const body = vMessage(req.body?.body);
  const update = req.body?.kind === "update";
  if (update && c.side !== "lawyer") throw err("forbidden", 403);
  const stage = update ? (STAGES.includes(req.body?.stage) ? req.body.stage : "boshqa") : null;
  const out = await tx(async run => {
    // Spamdan himoya: bitta ishga bir daqiqada 20 tadan ko‘p xabar yo‘q
    const n = (await run("select count(*)::int as n from consultation_messages where consultation_id = $1 and sender_id = $2 and created_at > now() - interval '1 minute'", [c.id, req.user.id])).rows[0].n;
    if (n >= 20) throw err("tooFast", 429);
    const m = (await run(`insert into consultation_messages(consultation_id, sender_id, kind, stage, body) values ($1, $2, $3, $4, $5)
      returning id, sender_id, kind, stage, body, created_at, read_at`, [c.id, req.user.id, update ? "update" : "text", stage, body])).rows[0];
    await run("update consultations set updated_at = now() where id = $1", [c.id]);
    // Xat: oxirgi xatdan 30 daqiqa o‘tgan bo‘lsa (matnsiz). Qaysi tomonga — ikkinchi ishtirokchiga.
    const notify = (await run(`update consultations set msg_notified_at = now() where id = $1 and (msg_notified_at is null or msg_notified_at < now() - interval '30 minutes') returning id`, [c.id])).rowCount;
    await audit(run, { userId: req.user.id, action: update ? "case.update" : "case.message", target: `consultation:${c.id}`, ip: req.ip });
    return { m, notify };
  });
  if (out.notify){
    const to = c.side === "citizen" ? (await one("select email from users where id = $1", [c.lawyer_user]))?.email : c.citizen_email;
    const { sendMail, siteUrl } = await import("./mail.js"), link = siteUrl(req);
    if (to && link) sendMail(to, "message", { lang: req.lang, vars: { n: c.id }, link: `${link}/hisob/ish/${c.id}#xabarlar` }).catch(() => {});
  }
  res.status(201).json({ ok: true, message: row(out.m, req.user.id) });
}

/** GET /api/consultations/:id/messages?after=ID — yangi xabarlar (o‘qilgan deb belgilanadi). */
export async function getMessages(req, res){
  const c = await caseFor(req.user, req.params.id);
  if (!c) throw err("notFound", 404);
  const after = Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, Math.floor(Number(req.query.after) || 0)));
  const list = await messagesOf(c.id, req.user.id, after);
  if (list.some(m => !m.mine && !m.read)) await markRead(c.id, req.user.id);
  // O‘zim yozganlarning o‘qilganligi: ko‘rsatkich uchun eng oxirgi o‘qilgan id
  const seen = await one("select max(id) as id from consultation_messages where consultation_id = $1 and sender_id = $2 and read_at is not null", [c.id, req.user.id]);
  res.set("Cache-Control", "private, no-store").json({ messages: list, seenUpTo: Number(seen?.id || 0), status: c.status });
}
