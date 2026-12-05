// Yurist Pro: «Vaqt va hisob-kitob» hujjatlari — bajarilgan ishlar dalolatnomasi va to‘lov uchun hisob (DOCX / PDF).
// Ma’lumot kabinetdan (brauzer) keladi, serverda faqat tekshiriladi va faylga aylantiriladi — hech narsa saqlanmaydi.
// Matnda qonun moddalari yo‘q: bu tomonlarning o‘zaro hujjati (huquqiy matn — yurist ko‘rib chiqishi uchun belgilangan).
import { clean, ValidationError } from "./validate.js";
import { fmtDate, fmtSum } from "../public/i18n.js";
import { parseISO } from "./dates.js";

export const FEE_CURRENCIES = ["UZS", "USD", "EUR", "RUB"];
export const FEE_ROWS_MAX = 120;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

const vMoney = (v, label) => {
  const n = Number(String(v ?? 0).replace(/\s/g, "").replace(",", "."));
  if (!Number.isFinite(n) || n < 0 || n > 1e12) throw new ValidationError("num", { label });
  return Math.round(n * 100) / 100;
};
const vDay = (v, label, required = false) => {
  const s = String(v ?? "").trim();
  if (!s && !required) return null;
  if (!ISO.test(s) || !parseISO(s)) throw new ValidationError("date", { label });
  return s;
};

/** So‘rovni tekshirish: tur, raqam, sana, tomonlar, qatorlar, to‘langan summa. */
export function vFeeDoc(b, userName = ""){
  const kind = b?.kind === "invoice" ? "invoice" : b?.kind === "act" ? "act" : null;
  if (!kind) throw new ValidationError("option", { label: ["Hujjat turi", "Тип документа"] });
  const rows = Array.isArray(b?.rows) ? b.rows : [];
  if (!rows.length) throw new ValidationError("feeRows");
  if (rows.length > FEE_ROWS_MAX) throw new ValidationError("feeRowsMax", { n: FEE_ROWS_MAX });
  const out = rows.map(r => ({
    date: vDay(r?.date, ["Sana", "Дата"]),
    desc: clean(r?.desc, 300) || "—",
    hours: r?.hours == null || r?.hours === "" ? null : (h => { if (h > 1000) throw new ValidationError("num", { label: ["Soat", "Часы"] }); return h; })(vMoney(r.hours, ["Soat", "Часы"])),
    amount: vMoney(r?.amount, ["Summa", "Сумма"])
  }));
  const from = clean(b?.from, 200) || clean(userName, 200);
  const client = clean(b?.client, 200);
  if (client.length < 2) throw Object.assign(new ValidationError("required", { label: ["Mijoz", "Клиент"] }), { field: "client" });
  return {
    kind, rows: out, from, client,
    number: clean(b?.number, 30), caseTitle: clean(b?.caseTitle, 200),
    date: vDay(b?.date, ["Sana", "Дата"]) || new Date().toISOString().slice(0, 10),
    payBy: vDay(b?.payBy, ["To‘lov muddati", "Срок оплаты"]),
    paid: vMoney(b?.paid, ["To‘langan", "Оплачено"]),
    currency: FEE_CURRENCIES.includes(b?.currency) ? b.currency : "UZS",
    letterhead: Array.isArray(b?.letterhead) ? b.letterhead.slice(0, 4).map(x => clean(x, 120)).filter(Boolean) : []
  };
}

const W = {
  uz: { act: "BAJARILGAN ISHLAR (KO‘RSATILGAN XIZMATLAR) DALOLATNOMASI", invoice: "TO‘LOV UCHUN HISOB", no: "№", of: "", from: "Ijrochi", client: "Buyurtmachi", case: "Ish",
    intro: "Ijrochi buyurtmachiga quyidagi yuridik xizmatlarni ko‘rsatdi:", introInv: "Quyidagi yuridik xizmatlar uchun to‘lovni amalga oshirishingizni so‘raymiz:",
    cols: ["№", "Sana", "Xizmat", "Soat", "Summa"], total: "Jami", paid: "To‘langan", due: "To‘lanishi kerak", hours: "Jami soat",
    noClaims: "Xizmatlar to‘liq hajmda ko‘rsatildi. Buyurtmachining xizmatlar hajmi, sifati va muddati bo‘yicha e’tirozlari yo‘q.",
    payBy: "To‘lov muddati: {d}.", reqs: "To‘lov rekvizitlari hujjat tepasida (blankada) ko‘rsatilgan.", sign: "____________", sum: "so‘m" },
  ru: { act: "АКТ ВЫПОЛНЕННЫХ РАБОТ (ОКАЗАННЫХ УСЛУГ)", invoice: "СЧЁТ НА ОПЛАТУ", no: "№", of: "", from: "Исполнитель", client: "Заказчик", case: "Дело",
    intro: "Исполнитель оказал Заказчику следующие юридические услуги:", introInv: "Просим оплатить следующие юридические услуги:",
    cols: ["№", "Дата", "Услуга", "Часы", "Сумма"], total: "Итого", paid: "Оплачено", due: "К оплате", hours: "Всего часов",
    noClaims: "Услуги оказаны в полном объёме. Заказчик претензий по объёму, качеству и срокам оказания услуг не имеет.",
    payBy: "Срок оплаты: {d}.", reqs: "Платёжные реквизиты указаны в шапке документа (на бланке).", sign: "____________", sum: "сум" }
};

/** Hujjat modeli (documents.js blok modeli + «table» va «sign2»). */
export function feeModel(v, lang = "uz"){
  const w = W[lang === "ru" ? "ru" : "uz"], L = lang === "ru" ? "ru" : "uz";
  const money = n => `${fmtSum(n)}${Number.isInteger(n) ? "" : "," + String(Math.round(n * 100) % 100).padStart(2, "0")} ${v.currency === "UZS" ? w.sum : v.currency}`;
  const day = s => s ? fmtDate(parseISO(s), L) : "";
  const total = Math.round(v.rows.reduce((s, r) => s + r.amount, 0) * 100) / 100;
  const hours = v.rows.reduce((s, r) => s + (r.hours || 0), 0);
  const due = Math.max(0, Math.round((total - v.paid) * 100) / 100);
  const B = [];
  if (v.letterhead.length) B.push({ t: "head", lines: v.letterhead.map(l => [{ v: l }]) });
  B.push({ t: "title", text: v.kind === "act" ? w.act : w.invoice });
  B.push({ t: "sub", text: `${v.number ? `${w.no} ${v.number} · ` : ""}${day(v.date)}` });
  const who = [[w.from, v.from], [w.client, v.client], [w.case, v.caseTitle]].filter(x => x[1]);
  for (const [k, val] of who) B.push({ t: "kv", text: `${k}: `, value: val });
  B.push({ t: "p", parts: [{ v: v.kind === "act" ? w.intro : w.introInv }] });
  B.push({ t: "table", head: w.cols, align: ["center", "left", "left", "right", "right"], widths: [0.07, 0.16, 0.47, 0.1, 0.2],
    rows: v.rows.map((r, i) => [String(i + 1), day(r.date), r.desc, r.hours == null ? "" : String(r.hours).replace(".", ","), money(r.amount)]) });
  const totals = [[w.total, money(total)]];
  if (hours) totals.unshift([w.hours, String(Math.round(hours * 100) / 100).replace(".", ",")]);
  if (v.paid) totals.push([w.paid, money(v.paid)], [w.due, money(due)]);
  else if (v.kind === "invoice") totals.push([w.due, money(total)]);
  B.push({ t: "totals", rows: totals });
  if (v.kind === "act") B.push({ t: "p", parts: [{ v: w.noClaims }] });
  else {
    if (v.payBy) B.push({ t: "p", parts: [{ v: w.payBy.replace("{d}", day(v.payBy)) }] });
    if (v.letterhead.length) B.push({ t: "p", parts: [{ v: w.reqs }] });
  }
  B.push(v.kind === "act"
    ? { t: "sign2", cols: [[w.from, v.from, w.sign], [w.client, v.client, w.sign]] }
    : { t: "sign2", cols: [[w.from, v.from, w.sign]] });
  return { scenario: null, recipient: v.kind, lang: L, blocks: B, missing: [], total, due };
}
