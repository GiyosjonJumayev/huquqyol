// Shartnoma matnidan (OCR yoki matnli PDF) maydonlarni qoidalar bilan ajratish — AI kerak emas (v4.14).
// Natija faqat TAKLIF: foydalanuvchi formada ko‘rib, tuzatib saqlaydi. Topilmagan maydon bo‘sh qoladi — hech narsa o‘ylab topilmaydi.
// Huquqiy muddat hisoblanmaydi: «amal qilish muddati» faqat matnda aniq sana yozilgan bo‘lsa olinadi.
import { findDates, pickAmount, fixMixedScript } from "./docparse.js";

const ORG = /(?:[«"“„]([^»"”“]{2,80})[»"”“]\s*(MChJ|MCHJ|AJ|XK|QK|OK|AT|YaTT|ЯТТ|МЧЖ|АЖ|ХК|ООО|ОАО|АО|ЗАО|ЧП|ИП|LLC|JSC)?)|(?:(?<![\p{L}])(MChJ|MCHJ|AJ|XK|YaTT|МЧЖ|АЖ|ООО|АО|ИП|LLC)\s+[«"“„]([^»"”“]{2,80})[»"”“])/gu;
const norm = s => String(s || "").toLowerCase().replace(/[«»"“”„'‘’ʻʼ`\s]+/g, " ").replace(/\b(mchj|aj|xk|ooo|ао|ооо|мчж|llc|jsc)\b/g, "").trim();

/** Shartnoma sarlavhasi: «… SHARTNOMASI» / «ДОГОВОР …» qatori. */
export function pickContractTitle(text){
  for (const raw of text.split("\n").slice(0, 25)){
    const ln = raw.replace(/\s+/g, " ").trim();
    if (ln.length < 6 || ln.length > 140) continue;
    if (/shartnoma|договор|shartnomasi|контракт|kontrakt/i.test(ln) && !/(asosida|bo‘yicha|по\s+договору|согласно)/i.test(ln)){
      const t = ln.replace(/№.*$/, "").replace(/[\s:.-]+$/, "").trim();
      // Katta harflarda yozilgan sarlavha → oddiy gap («MAHSULOT YETKAZIB BERISH SHARTNOMASI» → «Mahsulot yetkazib berish shartnomasi»)
      if (t.length >= 6) return t === t.toUpperCase() ? t.charAt(0) + t.slice(1).toLowerCase() : t;
    }
  }
  return null;
}
/** Qarshi tomon: matndagi tashkilot nomlari ichidan o‘zimiz (ownName) bo‘lmagan birinchisi. */
export function pickParty(text, ownName = ""){
  const own = norm(ownName), seen = [];
  for (const m of text.matchAll(ORG)){
    const name = (m[1] || m[4] || "").replace(/\s+/g, " ").trim(), form = (m[2] || m[3] || "").trim();
    if (name.length < 2) continue;
    const full = m[3] ? `${form} «${name}»` : `«${name}»${form ? " " + form : ""}`;
    if (own && (norm(name) === own || norm(full) === own || own.includes(norm(name)))) continue;
    seen.push(full);
  }
  return seen[0] || null;
}
/** STIR (9 raqam, «STIR / ИНН / INN» yonida); o‘zimizning STIR tashlanadi. */
export function pickInn(text, ownInn = ""){
  for (const m of text.matchAll(/(?:STIR|СТИР|ИНН|INN|TIN)\s*[:№]?\s*(\d{3}\s?\d{3}\s?\d{3})(?!\d)/giu)){
    const v = m[1].replace(/\s/g, "");
    if (v !== String(ownInn || "")) return v;
  }
  return null;
}
/** Shartnoma raqami: «№» dan keyingi butun belgi guruhi. OCR buzgan bo‘lsa («1.)-27/2026») — bo‘sh (noto‘g‘ri raqamdan bo‘sh maydon yaxshi). */
export function pickContractNumber(text){
  const head = text.split("\n").slice(0, 8).join("\n");
  const m = /(?:№|N[o°º]\.?(?=\s*[\dA-Za-zА-Яа-я]))\s*([^\s,;]{1,30})/u.exec(head);
  if (!m) return null;
  const tok = m[1].replace(/[.:]+$/, "");
  return /^[A-Za-zА-Яа-яЁё]{0,5}[-\/]?\d[\dA-Za-zА-Яа-яЁё\/-]{0,24}$/u.test(tok) && /\d/.test(tok) ? tok : null;
}
export function pickCurrency(text){
  if (/\bUSD\b|\$|AQSH\s+dollar|доллар/i.test(text)) return "USD";
  if (/\bEUR\b|€|evro|евро/i.test(text)) return "EUR";
  if (/\bRUB\b|rubl|рубл/i.test(text)) return "RUB";
  return "UZS";
}
// Amal qilish muddati: kalit so‘z yonidagi sana (kelajak ham bo‘lishi mumkin)
const DUE_KW = /(amal\s+qil|kuchda\s+bo‘l|gacha|muddati|действ|срок\s+действ|до\s+\d|по\s+\d|истека|tugaydi|муддат)/i;
export function pickDates(text, today = new Date()){
  const all = findDates(text, today, { future: true });
  if (!all.length) return { start: null, due: null };
  const lineOf = i => { const s = text.lastIndexOf("\n", i) + 1, e = text.indexOf("\n", i); return text.slice(s, e < 0 ? undefined : e); };
  const start = all[0].iso;
  const dueHit = all.find(d => d.index > 0 && DUE_KW.test(lineOf(d.index)) && d.iso > start);
  return { start, due: dueHit?.iso || null };
}

/** Matn → {title, party, party_inn, number, amount, currency, start_date, due_date, found: [maydonlar]}. */
export function parseContract(text, { ownName = "", ownInn = "", today = new Date() } = {}){
  const t = fixMixedScript(String(text || "").replace(/\r/g, "")).slice(0, 60_000);
  const { start, due } = pickDates(t, today);
  const amount = pickAmount(t);
  const out = {
    title: pickContractTitle(t), party: pickParty(t, ownName), party_inn: pickInn(t, ownInn), number: pickContractNumber(t),
    amount: amount ? String(amount) : null, currency: amount ? pickCurrency(t) : null, start_date: start, due_date: due
  };
  return { ...out, found: Object.keys(out).filter(k => out[k]) };
}
