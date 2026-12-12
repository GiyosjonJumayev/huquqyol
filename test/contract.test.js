// Shartnomalar arxivi (v4.14): shartnoma matnidan maydonlar (uz / ru / OCR xatolari), fayl tekshiruvi (bazasiz).
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseContract, pickParty, pickDates, pickContractNumber } from "../server/contractParse.js";
import { vScan, safeFileName } from "../server/archive.js";

const today = new Date(2026, 11, 12);
const UZ = `MAHSULOT YETKAZIB BERISH SHARTNOMASI № YB-14/2026
Toshkent sh.            15.03.2026
«Bog‘ bo‘yi» MChJ (Xaridor) bir tomondan va «Tarmoq Savdo» MChJ (Yetkazib beruvchi) STIR 305123456 ikkinchi tomondan
1. Shartnoma summasi 48 500 000 (qirq sakkiz million besh yuz ming) so‘m.
5. Shartnoma 31.12.2026 yilgacha amal qiladi.
Xaridor STIR 301234567, h/r 20208000123456789012`;

test("O‘zbekcha shartnoma: sarlavha, raqam, qarshi tomon (o‘zimiz emas), STIR, summa, boshlanish va amal qilish muddati", () => {
  const r = parseContract(UZ, { ownName: "«Bog‘ bo‘yi» MChJ", ownInn: "301234567", today });
  assert.equal(r.title, "Mahsulot yetkazib berish shartnomasi");
  assert.equal(r.number, "YB-14/2026"); assert.equal(r.party, "«Tarmoq Savdo» MChJ"); assert.equal(r.party_inn, "305123456");
  assert.equal(r.amount, "48500000"); assert.equal(r.currency, "UZS");
  assert.equal(r.start_date, "2026-03-15"); assert.equal(r.due_date, "2026-12-31");
  assert.deepEqual(r.found.length, 8);
});

test("Ruscha shartnoma: «ООО «…»», ИНН, USD, «срок действия до»; bir raqamli №", () => {
  const ru = `ДОГОВОР АРЕНДЫ НЕЖИЛОГО ПОМЕЩЕНИЯ № 7\nг. Ташкент  01.02.2026 г.\nООО «Sky City», ИНН 302111222, именуемое Арендодатель, и ООО «Наша фирма»\nАрендная плата 12 000 USD в месяц.\nСрок действия договора до 31.01.2027 г.`;
  const r = parseContract(ru, { ownName: "ООО «Наша фирма»", today });
  assert.equal(r.title, "Договор аренды нежилого помещения"); assert.equal(r.number, "7");
  assert.equal(r.party, "ООО «Sky City»"); assert.equal(r.party_inn, "302111222");
  assert.equal(r.currency, "USD"); assert.equal(r.due_date, "2027-01-31");
});

test("Hech narsa o‘ylab topilmaydi: muddat kalit so‘zsiz sana bo‘lsa — yo‘q; bo‘sh matn — bo‘sh natija", () => {
  assert.deepEqual(pickDates("Toshkent 15.03.2026\nTo‘lov 20.03.2026 kuni qilinadi", today), { start: "2026-03-15", due: null });
  const r = parseContract("salom dunyo", {});
  assert.deepEqual(r.found, []); assert.equal(r.title, null); assert.equal(r.amount, null); assert.equal(r.currency, null);
  assert.equal(pickParty("«Bizning firma» MChJ va «Bizning firma» MChJ", "«Bizning firma» MChJ"), null);
  assert.equal(pickContractNumber("IJARA SHARTNOMASI № 1.)-27/2026"), null);                   // OCR buzgan raqam — taxmin qilinmaydi
  assert.equal(pickContractNumber("Договор No 15-K от 01.02.2026"), "15-K");
});

test("Fayl tekshiruvi: faqat PDF/JPG/PNG, sehrli baytlar, hajm, matnsiz PDF — sahifa rasmlari kerak; xavfsiz nom", () => {
  const pdf = "data:application/pdf;base64," + Buffer.from("%PDF-1.4\n" + "x".repeat(200)).toString("base64");
  const fake = "data:application/pdf;base64," + Buffer.from("<html>" + "x".repeat(200)).toString("base64");
  const field = fn => { try { fn(); } catch (e){ return e.key; } return null; };
  assert.equal(field(() => vScan({ file: fake, text: "x".repeat(50) })), "arcFormat");
  assert.equal(field(() => vScan({ file: "data:text/html;base64,PGh0bWw+", text: "x" })), "arcFormat");
  assert.equal(field(() => vScan({ file: pdf })), "arcNoText");
  assert.equal(vScan({ file: pdf, text: "Shartnoma ".repeat(10), name: "../../etc/passwd.exe" }).name, ".._.._etc_passwd.pdf");
  assert.equal(field(() => vScan({ file: "data:application/pdf;base64," + Buffer.alloc(11 * 1024 * 1024, 37).toString("base64") })), "arcBig");
  assert.equal(safeFileName("Shartnoma «Sky».PNG", "image/png"), "Shartnoma «Sky».png");
  assert.equal(safeFileName("", "image/jpeg"), "hujjat.jpg");
  assert.equal(field(() => vScan({ file: pdf, text: "x".repeat(50), record: "1; drop" })), "notFound");
});
