// «Hujjatni yurist ko‘rib chiqsin» (v4.8): ish kunlari, profil narxi, xulosa tekshiruvi (bazasiz).
import { test } from "node:test";
import assert from "node:assert/strict";
import { addBusinessDays, reviewDue, vReviewOffer, vVerdict, REVIEW_MAX_ITEMS } from "../server/docReview.js";
import { toISO } from "../server/dates.js";

test("Ish kunlari: shanba, yakshanba va bayram (8-dekabr) hisoblanmaydi", () => {
  const fri = new Date(2026, 11, 4);                                         // juma
  assert.equal(toISO(addBusinessDays(fri, 1)), "2026-12-07");               // dushanba
  assert.equal(toISO(addBusinessDays(fri, 2)), "2026-12-09");               // 8-dekabr — Konstitutsiya kuni
  assert.equal(toISO(addBusinessDays(new Date(2026, 11, 5), 1)), "2026-12-07");   // shanba kuni rozi bo‘lsa ham — dushanba
  assert.equal(reviewDue(2, new Date(2026, 11, 30)), "2027-01-04");         // 1-yanvar bayram
  assert.equal(reviewDue(0, fri), "2026-12-07");                            // kamida 1 kun
});

test("Profil: narx bo‘sh — xizmat o‘chiq; narx bor — muddat 1–10 ish kuni", () => {
  assert.deepEqual(vReviewOffer({}), { review_price: null, review_days: null });
  assert.deepEqual(vReviewOffer({ reviewPrice: "0", reviewDays: "3" }), { review_price: null, review_days: null });
  assert.deepEqual(vReviewOffer({ reviewPrice: "150 000", reviewDays: "3" }), { review_price: 150000, review_days: 3 });
  for (const d of ["0", "11", "", "abc"]) assert.equal(catchField(() => vReviewOffer({ reviewPrice: "100000", reviewDays: d })), "reviewDays");
});

test("Xulosa: tur majburiy, izoh ≥ 20 belgi, bo‘sh qatorlar tashlanadi, «tuzatish kerak» — kamida bitta kamchilik", () => {
  const summary = "Ariza umuman to‘g‘ri, ikki joyini aniqlashtiring.";
  assert.equal(catchField(() => vVerdict({ summary })), "verdict");
  assert.equal(catchField(() => vVerdict({ verdict: "zo‘r", summary })), "verdict");
  assert.equal(catchField(() => vVerdict({ verdict: "ok", summary: "  qisqa  " })), "summary");
  assert.equal(catchField(() => vVerdict({ verdict: "fix", summary, items: [{}, { where: "", issue: "", fix: "" }] })), "items[0][issue]");
  assert.equal(catchField(() => vVerdict({ verdict: "ok", summary, items: [{}, { where: "2-xatboshi", issue: "" }] })), "items[1][issue]");
  const v = vVerdict({ verdict: "fix", summary, items: [{ where: " Talab qismi ", issue: "Summa raqam va so‘z bilan farq qiladi", fix: "9 000 000 so‘m deb yozing" }, {}, { issue: "Sana yo‘q" }] });
  assert.equal(v.items.length, 2); assert.equal(v.items[0].where, "Talab qismi"); assert.equal(v.items[1].fix, "");
  const many = Array.from({ length: 40 }, (_, i) => ({ issue: `Kamchilik ${i}` }));
  assert.equal(vVerdict({ verdict: "fix", summary, items: many }).items.length, REVIEW_MAX_ITEMS);
  assert.equal(vVerdict({ verdict: "ok", summary: summary + "‮" }).summary, summary);   // yo‘nalish belgisi olib tashlanadi
});

function catchField(fn){ try { fn(); } catch (e){ return e.field; } return null; }
