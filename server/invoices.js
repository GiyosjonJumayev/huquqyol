// Yurist hisobini onlayn to‘lash (v4.9). Pul to‘g‘ridan-to‘g‘ri yuristga tushadi — HuquqYo‘l pulni qabul qilmaydi, ushlamaydi va qaytarmaydi
// (to‘lov agenti emas). Yurist profilida o‘z rekvizitlarini beradi: Payme / Click to‘lov havolasi (faqat rasmiy domenlar) va bank hisobi.
// Oqim: yurist kelishilgan ish bo‘yicha hisob yuboradi (summa serverda qatorlardan hisoblanadi) → fuqaro yuristning havolasi yoki
// bank orqali to‘laydi va «To‘ladim» deydi → yurist o‘z hisobini tekshirib «Tasdiqlayman» (yoki «Pul tushmadi») deydi.
// Hisob PDF/Word — feeDocs.js modeli; to‘langanidan keyin chek o‘rnida. Har bir amal audit jurnaliga yoziladi.
import { q, one, tx } from "./db.js";
import { clean, ValidationError } from "./validate.js";
import { parseISO, toISO, addDays } from "./dates.js";
import { audit } from "./billing.js";

export const INV_ITEMS_MAX = 10, INV_OPEN_MAX = 5;
export const PAY_METHODS = ["payme", "click", "bank", "cash"];
const err = (key, status = 400, vars) => Object.assign(new ValidationError(key, vars), { status });
const fieldErr = (key, field, vars) => Object.assign(err(key, 400, vars), { field });
const int = (v, max) => { const n = Math.round(Number(String(v ?? "").replace(/[\s ]/g, ""))); return Number.isFinite(n) && n >= 0 && n <= max ? n : NaN; };

// ---------- Yurist rekvizitlari (lawyer_profiles.payout; katalogda ko‘rinmaydi) ----------
const PAY_HOSTS = { payme: /^(?:[a-z0-9-]+\.)*(?:payme\.uz|paycom\.uz)$/, click: /^(?:[a-z0-9-]+\.)*click\.uz$/ };
export function payUrl(v, kind){
  const s = clean(v, 300).trim();
  if (!s) return "";
  let u; try { u = new URL(s); } catch { return null; }
  if (u.protocol !== "https:" || u.username || u.password || u.port || !PAY_HOSTS[kind].test(u.hostname.toLowerCase())) return null;
  return u.href;
}
/** Profil formasidan: payPayme, payClick, payHolder, payBank, payAccount, payMfo, payInn → payout (yoki null — rekvizit yo‘q). */
export function vPayout(b){
  const out = {};
  for (const [k, f] of [["payme", "payPayme"], ["click", "payClick"]]){
    const u = payUrl(b?.[f], k);
    if (u === null) throw fieldErr(k === "payme" ? "payLinkPayme" : "payLinkClick", f);
    if (u) out[k] = u;
  }
  const digits = (f, n, key) => { const s = String(b?.[f] ?? "").replace(/\s/g, ""); if (s && !new RegExp(`^\\d{${n}}$`).test(s)) throw fieldErr(key, f); return s; };
  const account = digits("payAccount", 20, "payAccount"), mfo = digits("payMfo", 5, "payMfo"), inn = digits("payInn", 9, "payInn");
  const holder = clean(b?.payHolder, 160).trim(), bank = clean(b?.payBank, 120).trim();
  if (account || mfo || bank){
    if (!account) throw fieldErr("payAccount", "payAccount");
    if (!mfo) throw fieldErr("payMfo", "payMfo");
    if (holder.length < 2) throw fieldErr("required", "payHolder", { label: ["Hisob egasi", "Владелец счёта"] });
    Object.assign(out, { holder, bank, account, mfo, ...(inn ? { inn } : {}) });
  } else if (holder) out.holder = holder;
  return out.payme || out.click || out.account ? out : null;
}

// ---------- Hisob ----------
export function vInvoice(b){
  const title = clean(b?.title, 200).trim();
  if (title.length < 3) throw fieldErr("required", "title", { label: ["Hisob nomi", "Название счёта"] });
  const raw = Array.isArray(b?.items) ? b.items.slice(0, INV_ITEMS_MAX) : [];
  const items = [];
  raw.forEach((x, i) => {
    const name = clean(x?.name, 200).trim(), qs = String(x?.qty ?? "").trim(), ps = String(x?.price ?? "").trim();
    if (!name && !ps) return;
    if (name.length < 2) throw fieldErr("required", `items[${i}][name]`, { label: ["Xizmat", "Услуга"] });
    const qty = qs === "" ? 1 : int(qs, 1000), price = int(ps, 1e10);
    if (!(qty >= 1)) throw fieldErr("invQty", `items[${i}][qty]`);
    if (!(price > 0)) throw fieldErr("invPrice", `items[${i}][price]`);
    items.push({ name, qty, price });
  });
  if (!items.length) throw fieldErr("invPrice", "items[0][price]");
  const amount = items.reduce((s, x) => s + x.qty * x.price, 0);
  if (amount > 1e11) throw fieldErr("invPrice", "items[0][price]");
  let due = null;
  const ds = String(b?.due_date ?? "").trim();
  if (ds){
    const d = /^\d{4}-\d{2}-\d{2}$/.test(ds) && parseISO(ds);
    const today = toISO(new Date());
    if (!d || ds < today || ds > toISO(addDays(new Date(), 365))) throw fieldErr("invDue", "due_date");
    due = ds;
  }
  return { title, items, amount, due, note: clean(b?.note, 500).trim() };
}

/** POST /api/consultations/:id/invoice — faqat shu ishning yuristi, kelishuv tuzilgan yoki bajarilgan ishda. */
export async function createInvoice(req, res, c){
  if (c.side !== "lawyer") throw err("forbidden", 403);
  if (!["agreed", "completed"].includes(c.status)) throw err("invState", 409);
  const v = vInvoice(req.body);
  const prof = await one("select payout from lawyer_profiles where id = $1", [c.lawyer_id]);
  if (!prof?.payout) throw err("invNoPayout", 409);
  const inv = await tx(async run => {
    await run("select id from consultations where id = $1 for update", [c.id]);
    const n = (await run("select count(*)::int n, count(*) filter (where status in ('sent','claimed'))::int open from invoices where consultation_id = $1", [c.id])).rows[0];
    if (n.open >= INV_OPEN_MAX) throw err("invTooMany", 409, { n: INV_OPEN_MAX });
    const r = (await run(`insert into invoices(consultation_id, lawyer_user, citizen_id, number, title, items, amount, due_date, note, payout)
      values ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,$10::jsonb) returning id, number`,
      [c.id, req.user.id, c.citizen_id, `${c.id}-${n.n + 1}`, v.title, JSON.stringify(v.items), v.amount, v.due, v.note || null, JSON.stringify(prof.payout)])).rows[0];
    await audit(run, { userId: req.user.id, action: "invoice.create", target: `invoice:${r.id}`, data: { consultation: Number(c.id), amount: v.amount }, ip: req.ip });
    return r;
  });
  notify(req, c.citizen_email, "invoice", { n: inv.number, sum: v.amount, who: c.lawyer_name }, c.id);
  res.status(201).json({ ok: true, id: Number(inv.id) });
}

// Kim, qaysi holatdan, qayerga: fuqaro «To‘ladim»; yurist tasdiqlaydi, «Pul tushmadi» deydi yoki bekor qiladi
const ACTS = {
  claim:   { who: "citizen", from: ["sent"], to: "claimed" },
  confirm: { who: "lawyer",  from: ["sent", "claimed"], to: "paid" },
  reject:  { who: "lawyer",  from: ["claimed"], to: "sent" },
  cancel:  { who: "lawyer",  from: ["sent", "claimed"], to: "cancelled" }
};
/** POST /api/invoices/:id/:act */
export async function actInvoice(req, res){
  const a = ACTS[req.params.act];
  if (!a) throw err("option", 404);
  const id = int(req.params.id, 1e12);
  const out = await tx(async run => {
    const i = (await run(`select i.*, p.name as lawyer_name, u.email as citizen_email, lu.email as lawyer_email from invoices i
      join consultations c on c.id = i.consultation_id join lawyer_profiles p on p.id = c.lawyer_id
      left join users u on u.id = i.citizen_id left join users lu on lu.id = i.lawyer_user where i.id = $1 for update of i`, [Number.isFinite(id) ? id : 0])).rows[0];
    const side = !i ? null : Number(i.lawyer_user) === req.user.id ? "lawyer" : Number(i.citizen_id) === req.user.id ? "citizen" : null;
    if (!side) throw err("notFound", 404);                                  // begonaga hisob borligi ham aytilmaydi
    if (side !== a.who) throw err("forbidden", 403);
    if (!a.from.includes(i.status)) throw err("badState", 409);
    let method = null, note = null;
    if (req.params.act === "claim"){
      method = PAY_METHODS.includes(req.body?.method) ? req.body.method : null;
      if (!method) throw fieldErr("payMethod", "method");
      note = clean(req.body?.note, 300).trim() || null;
      await run("update invoices set status = 'claimed', method = $2, claim_note = $3, claimed_at = now(), reject_note = null where id = $1", [i.id, method, note]);
    } else if (req.params.act === "confirm"){
      // Yurist to‘g‘ridan-to‘g‘ri olgan bo‘lsa (naqd / bank), usulini o‘zi belgilaydi
      method = i.method || (PAY_METHODS.includes(req.body?.method) ? req.body.method : "cash");
      await run("update invoices set status = 'paid', method = $2, paid_at = now() where id = $1", [i.id, method]);
    } else if (req.params.act === "reject"){
      note = clean(req.body?.note, 300).trim();
      if (note.length < 3) throw fieldErr("invReason", "note");
      await run("update invoices set status = 'sent', reject_note = $2, claimed_at = null, method = null, claim_note = null where id = $1", [i.id, note]);
    } else await run("update invoices set status = 'cancelled', cancelled_at = now() where id = $1", [i.id]);
    await audit(run, { userId: req.user.id, action: `invoice.${req.params.act}`, target: `invoice:${i.id}`, data: { consultation: Number(i.consultation_id), amount: Number(i.amount), ...(method ? { method } : {}) }, ip: req.ip });
    return { i, note };
  });
  const { i } = out, vars = { n: i.number, sum: Number(i.amount), who: i.lawyer_name };
  if (req.params.act === "claim") notify(req, i.lawyer_email, "invoiceClaim", vars, i.consultation_id);
  if (req.params.act === "confirm") notify(req, i.citizen_email, "invoicePaid", vars, i.consultation_id);
  if (req.params.act === "reject") notify(req, i.citizen_email, "invoiceReject", { ...vars, reason: out.note }, i.consultation_id);
  res.json({ ok: true, state: ACTS[req.params.act].to });
}

async function notify(req, to, kind, vars, caseId){
  if (!to) return;
  const { sendMail, siteUrl } = await import("./mail.js"), link = siteUrl(req);
  if (!link) return;
  const sum = new Intl.NumberFormat("ru-RU").format(vars.sum).replace(/ /g, " ");
  sendMail(to, kind, { lang: req.lang, vars: { ...vars, sum }, link: `${link}/hisob/ish/${caseId}#tolov` }).catch(() => {});
}

/** Ish sahifasi uchun: shu ishning hisoblari (faqat ikki ishtirokchi — caseFor tekshirgandan keyin chaqiriladi). */
export const invoicesOf = caseId => q("select * from invoices where consultation_id = $1 order by created_at desc", [caseId]).then(r => r.rows);
/** PDF / Word: faqat hisobning ikki tomoni. */
export async function invoiceFor(user, id){
  const n = int(id, 1e12);
  if (!Number.isFinite(n)) return null;
  const i = await one(`select i.*, p.name as lawyer_name, u.name as citizen_name, c.scenario from invoices i join consultations c on c.id = i.consultation_id
    join lawyer_profiles p on p.id = c.lawyer_id left join users u on u.id = i.citizen_id where i.id = $1`, [n]);
  return i && (Number(i.lawyer_user) === user.id || Number(i.citizen_id) === user.id) ? i : null;
}
/** feeDocs.js modeli uchun ma’lumot: qatorlar, to‘langan summa, rekvizitlar «blanka»da. */
export function invoiceDoc(i, caseTitle = ""){
  const p = i.payout || {}, iso = d => d ? (d instanceof Date ? toISO(d) : String(d).slice(0, 10)) : null;
  return {
    kind: "invoice", number: i.number, date: iso(new Date(i.created_at)), payBy: i.status === "paid" ? null : iso(i.due_date),
    from: i.lawyer_name, client: i.citizen_name || "—", caseTitle, currency: "UZS",
    paid: i.status === "paid" ? Number(i.amount) : 0,
    rows: i.items.map(x => ({ date: null, desc: x.qty > 1 ? `${x.name} × ${x.qty}` : x.name, hours: null, amount: x.qty * x.price })),
    letterhead: [p.holder || i.lawyer_name, p.bank && `${p.bank}${p.mfo ? `, MFO ${p.mfo}` : ""}`, p.account && `H/r ${p.account}${p.inn ? ` · STIR ${p.inn}` : ""}`].filter(Boolean)
  };
}
