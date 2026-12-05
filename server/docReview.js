// «Hujjatni yurist ko‘rib chiqsin» — belgilangan narxdagi hujjat tekshiruvi (v4.8).
// Yurist profilida narx va muddatni (ish kunlarida) belgilaydi. Fuqaro ish paketini (reja + ariza) biriktirib so‘rov yuboradi —
// so‘rov darhol shu narx bilan «taklif» holatida bo‘ladi; fuqaro rozi bo‘lgach muddat boshlanadi (dushanba–juma, bayramlarsiz).
// Yurist yozma xulosa beradi: umumiy baho (topshirsa bo‘ladi / tuzatish kerak), izoh va «qayerda — nima — qanday tuzatish» ro‘yxati.
// Xulosa ish ma’lumoti hisoblanadi: faqat ikki ishtirokchi ko‘radi, ish paketi bilan birga o‘chiriladi.
import { tx } from "./db.js";
import { clean, ValidationError } from "./validate.js";
import { addDays, isNonWorking, toISO } from "./dates.js";
import { audit } from "./billing.js";

export const REVIEW_MAX_DAYS = 10, REVIEW_MAX_ITEMS = 20;
const err = (key, status = 400, vars) => Object.assign(new ValidationError(key, vars), { status });
const fieldErr = (key, field, vars) => Object.assign(err(key, 400, vars), { field });

/** Ish kunlari: dushanba–juma, rasmiy bayramlar va ko‘chirilgan dam olish kunlarisiz. */
export const isBusinessDay = d => d.getDay() !== 6 && !isNonWorking(d);
export function addBusinessDays(from, n){
  let d = new Date(from.getFullYear(), from.getMonth(), from.getDate()), k = 0;
  while (k < n){ d = addDays(d, 1); if (isBusinessDay(d)) k++; }
  return d;
}
/** Profil maydonlari: narx 0 yoki bo‘sh — xizmat o‘chiq. Muddat 1–10 ish kuni. */
export function vReviewOffer(b){
  const price = Math.min(1e10, Math.max(0, Math.round(Number(String(b?.reviewPrice ?? "").replace(/\D/g, "")) || 0)));
  const days = Math.round(Number(b?.reviewDays) || 0);
  if (price > 0 && (days < 1 || days > REVIEW_MAX_DAYS)) throw fieldErr("rvDays", "reviewDays", { n: REVIEW_MAX_DAYS });
  return { review_price: price > 0 ? price : null, review_days: price > 0 ? days : null };
}
/** Yurist xulosasi: {verdict: ok|fix, summary, items:[{where, issue, fix}]} */
export function vVerdict(b){
  const verdict = ["ok", "fix"].includes(b?.verdict) ? b.verdict : null;
  if (!verdict) throw fieldErr("rvVerdict", "verdict");
  const summary = clean(b?.summary, 3000).trim();
  if (summary.length < 20) throw fieldErr("rvSummary", "summary");
  const raw = Array.isArray(b?.items) ? b.items.slice(0, REVIEW_MAX_ITEMS) : [];
  const items = [];
  raw.forEach((x, i) => {
    const it = { where: clean(x?.where, 120).trim(), issue: clean(x?.issue, 600).trim(), fix: clean(x?.fix, 600).trim() };
    if (!it.where && !it.issue && !it.fix) return;
    if (it.issue.length < 3) throw fieldErr("rvItem", `items[${i}][issue]`);
    items.push(it);
  });
  if (verdict === "fix" && !items.length) throw fieldErr("rvNeedItems", "items[0][issue]");
  return { verdict, summary, items };
}

/** POST /api/consultations/:id/verdict — faqat shu ishning yuristi, «kelishuv» holatida, bir marta. */
export async function submitVerdict(req, res){
  const v = vVerdict(req.body), id = Math.round(Number(req.params.id)) || 0;
  const c = await tx(async run => {
    const c = (await run(`select c.id, c.status, c.kind, c.review, c.citizen_id, p.user_id as lawyer_user, p.name as lawyer_name, u.email as citizen_email
      from consultations c join lawyer_profiles p on p.id = c.lawyer_id join users u on u.id = c.citizen_id where c.id = $1 for update of c`, [id])).rows[0];
    if (!c) throw err("notFound", 404);
    if (Number(c.lawyer_user) !== req.user.id) throw err(Number(c.citizen_id) === req.user.id ? "forbidden" : "notFound", Number(c.citizen_id) === req.user.id ? 403 : 404);
    if (c.kind !== "review" || c.status !== "agreed" || c.review) throw err("badState", 409);
    await run(`update consultations set review = $2::jsonb, status = 'completed', updated_at = now() where id = $1`,
      [id, JSON.stringify({ ...v, at: new Date().toISOString() })]);
    await audit(run, { userId: req.user.id, action: "review.verdict", target: `consultation:${id}`, data: { verdict: v.verdict, items: v.items.length }, ip: req.ip });
    return c;
  });
  // Fuqaroga xat: xulosa matnisiz (maxfiylik) — faqat havola
  const { sendMail, siteUrl } = await import("./mail.js"), link = siteUrl(req);
  if (c.citizen_email && link) sendMail(c.citizen_email, "reviewDone", { lang: req.lang, vars: { n: id, who: c.lawyer_name }, link: `${link}/hisob/ish/${id}#xulosa` }).catch(() => {});
  res.json({ ok: true });                                                 // sahifa yangilanadi — xulosa ko‘rinadi
}

/** Fuqaro rozi bo‘lgan kundan boshlab muddat (ISO sana) — market.js agree ichida. */
export const reviewDue = (days, from = new Date()) => toISO(addBusinessDays(from, Math.max(1, Number(days) || 1)));
