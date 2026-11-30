// Yurist baholari: faqat «bajarilgan» kelishuv uchun, faqat o‘sha fuqaro, bitta kelishuvga — bitta baho (1–5 va ixtiyoriy izoh).
// Yurist bir marta javob yozadi. Moderator/admin nomaqbul izohni yashiradi (baho o‘rtachadan ham chiqadi).
// Namuna (DEMO) profillarga baho yo‘q — soxta sharh hech qachon ko‘rsatilmaydi.
import { q, one, tx } from "./db.js";
import { clean, ValidationError } from "./validate.js";
import { audit } from "./billing.js";

const err = (key, status = 400, vars) => Object.assign(new ValidationError(key, vars), { status });
const idOf = v => { const n = Number(v); return Number.isSafeInteger(n) && n > 0 ? n : 0; };

export async function submitReview(req, res){
  const id = idOf(req.params.id), rating = Number(req.body?.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw Object.assign(err("rating"), { field: "rating" });
  const text = clean(req.body?.text, 1000);
  await tx(async run => {
    const c = (await run("select id, citizen_id, lawyer_id, status from consultations where id = $1 for update", [id])).rows[0];
    if (!c) throw err("notFound", 404);
    if (Number(c.citizen_id) !== req.user.id) throw err("forbidden", 403);
    if (c.status !== "completed") throw err("badState", 409);
    const r = await run(`insert into reviews(consultation_id, lawyer_id, citizen_id, rating, text) values ($1, $2, $3, $4, $5)
      on conflict (consultation_id) do nothing returning id`, [id, c.lawyer_id, req.user.id, rating, text || null]);
    if (!r.rowCount) throw err("reviewed", 409);
    await audit(run, { userId: req.user.id, action: "review.create", target: `consultation:${id}`, data: { rating }, ip: req.ip });
  });
  res.status(201).json({ ok: true });
}
export async function replyReview(req, res){
  const id = idOf(req.params.id), text = clean(req.body?.reply, 1000);
  if (text.length < 2) throw Object.assign(err("required", 400, { label: ["Javob", "Ответ"] }), { field: "reply" });
  const r = await q(`update reviews r set reply = $2, reply_at = now() from lawyer_profiles p
    where r.consultation_id = $1 and p.id = r.lawyer_id and p.user_id = $3 and r.reply is null`, [id, text, req.user.id]);
  if (!r.rowCount) throw err("notFound", 404);
  await audit(q, { userId: req.user.id, action: "review.reply", target: `consultation:${id}`, ip: req.ip });
  res.json({ ok: true });
}
/** Katalog va profil uchun: { [lawyerId]: { avg, n } } — yashirilganlar hisobga olinmaydi. */
export async function ratingsOf(ids){
  if (!ids.length) return {};
  const r = await q("select lawyer_id, round(avg(rating)::numeric, 1)::float as avg, count(*)::int as n from reviews where not hidden and lawyer_id = any($1::bigint[]) group by lawyer_id", [ids]);
  return Object.fromEntries(r.rows.map(x => [Number(x.lawyer_id), { avg: x.avg, n: x.n }]));
}
/** Profil sahifasi uchun so‘nggi baholar (fuqaro ismi qisqartiriladi: «Aziza K.»). */
export async function reviewsOf(lawyerId, limit = 20){
  const r = await q(`select r.rating, r.text, r.reply, r.reply_at, r.created_at, u.name from reviews r left join users u on u.id = r.citizen_id
    where r.lawyer_id = $1 and not r.hidden order by r.created_at desc limit $2`, [lawyerId, limit]);
  return r.rows.map(x => ({ ...x, name: shortName(x.name) }));
}
export const shortName = n => { const w = String(n || "").trim().split(/\s+/).filter(Boolean); return w.length ? w[0] + (w[1] ? ` ${w[1][0]}.` : "") : "—"; };
export const recentReviews = () => q(`select r.id, r.rating, r.text, r.hidden, r.created_at, p.name as lawyer_name, u.name as citizen_name from reviews r
  join lawyer_profiles p on p.id = r.lawyer_id left join users u on u.id = r.citizen_id order by r.created_at desc limit 100`).then(r => r.rows);
export async function moderateReview(id, act, req){
  const r = await q("update reviews set hidden = $2 where id = $1", [idOf(id), act === "hide"]);
  if (!r.rowCount) throw err("notFound", 404);
}
