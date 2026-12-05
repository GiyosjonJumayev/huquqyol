// Yurist hisoblari (v4.9): to‘lov havolasi faqat rasmiy domen, rekvizitlar, hisob qatorlari va summa (bazasiz).
import { test } from "node:test";
import assert from "node:assert/strict";
import { payUrl, vPayout, vInvoice, invoiceDoc, INV_ITEMS_MAX } from "../server/invoices.js";
import { vFeeDoc, feeModel } from "../server/feeDocs.js";

const field = fn => { try { fn(); } catch (e){ return e.field; } return null; };

test("To‘lov havolasi: faqat https va payme.uz / paycom.uz / click.uz (qo‘shimcha domen, port, login — rad)", () => {
  assert.equal(payUrl("https://payme.uz/fallback/merchant/?id=abc", "payme"), "https://payme.uz/fallback/merchant/?id=abc");
  assert.equal(payUrl("https://checkout.paycom.uz/bT0xMjM=", "payme"), "https://checkout.paycom.uz/bT0xMjM=");
  assert.equal(payUrl("https://my.click.uz/services/pay?service_id=1", "click"), "https://my.click.uz/services/pay?service_id=1");
  assert.equal(payUrl("", "payme"), "");
  for (const bad of ["http://payme.uz/x", "https://payme.uz.evil.com/x", "https://evilpayme.uz/x", "https://payme.uz:8443/x", "https://a:b@payme.uz/", "javascript:alert(1)", "https://click.uz/x"])
    assert.equal(payUrl(bad, "payme"), null, bad);
  assert.equal(payUrl("https://payme.uz/x", "click"), null);
});

test("Rekvizitlar: bo‘sh — null; bank hisobi to‘liq bo‘lishi kerak; noto‘g‘ri havola — maydon xatosi", () => {
  assert.equal(vPayout({}), null);
  assert.equal(vPayout({ payHolder: "Ali" }), null);
  assert.deepEqual(vPayout({ payClick: "https://my.click.uz/p/1" }), { click: "https://my.click.uz/p/1" });
  assert.equal(field(() => vPayout({ payPayme: "https://evil.uz/" })), "payPayme");
  assert.equal(field(() => vPayout({ payAccount: "2020 8000 1234 5678 9012", payMfo: "00440" })), "payHolder");
  assert.equal(field(() => vPayout({ payAccount: "123", payMfo: "00440", payHolder: "Ali" })), "payAccount");
  assert.equal(field(() => vPayout({ payAccount: "20208000123456789012", payHolder: "Ali" })), "payMfo");
  assert.equal(field(() => vPayout({ payAccount: "20208000123456789012", payMfo: "00440", payHolder: "Ali", payInn: "12" })), "payInn");
  assert.deepEqual(vPayout({ payAccount: "2020 8000 1234 5678 9012", payMfo: "00440", payHolder: " YaTT Karimova N. ", payBank: "Kapitalbank" }),
    { holder: "YaTT Karimova N.", bank: "Kapitalbank", account: "20208000123456789012", mfo: "00440" });
});

test("Hisob: summa serverda qatorlardan; bo‘sh qatorlar tashlanadi; narx, miqdor va muddat tekshiriladi", () => {
  const v = vInvoice({ title: "Sudda vakillik", items: [{ name: "Da’vo arizasi", qty: "1", price: "300 000" }, {}, { name: "Majlisda ishtirok", qty: "2", price: "250000" }], total: 1 });
  assert.equal(v.amount, 800000); assert.equal(v.items.length, 2); assert.equal(v.due, null);
  assert.equal(field(() => vInvoice({ items: [{ name: "X", price: 1 }] })), "title");
  assert.equal(field(() => vInvoice({ title: "Hisob", items: [] })), "items[0][price]");
  assert.equal(field(() => vInvoice({ title: "Hisob", items: [{ name: "Xizmat", price: "0" }] })), "items[0][price]");
  assert.equal(field(() => vInvoice({ title: "Hisob", items: [{ name: "Xizmat", price: "1000", qty: "0" }] })), "items[0][qty]");
  assert.equal(field(() => vInvoice({ title: "Hisob", items: [{ price: "1000" }] })), "items[0][name]");
  assert.equal(field(() => vInvoice({ title: "Hisob", items: [{ name: "Xizmat", price: "1000" }], due_date: "2020-01-01" })), "due_date");
  const many = Array.from({ length: 30 }, (_, i) => ({ name: `Xizmat ${i}`, price: 1000 }));
  assert.equal(vInvoice({ title: "Hisob", items: many }).items.length, INV_ITEMS_MAX);
});

test("Hisob hujjati: rekvizitlar blankada, to‘langan bo‘lsa — «To‘langan» va qoldiq 0", () => {
  const i = { number: "7-1", created_at: "2026-12-05T10:00:00Z", due_date: "2026-12-15", status: "paid", amount: 800000, lawyer_name: "Nodira Karimova", citizen_name: "Sherzod T.",
    items: [{ name: "Da’vo arizasi", qty: 1, price: 300000 }, { name: "Majlis", qty: 2, price: 250000 }],
    payout: { holder: "YaTT Karimova N.", bank: "Kapitalbank", account: "20208000123456789012", mfo: "00440" } };
  const m = feeModel(vFeeDoc(invoiceDoc(i, "Ish haqi")), "uz");
  assert.equal(m.total, 800000); assert.equal(m.due, 0);
  const text = JSON.stringify(m.blocks);
  assert.match(text, /20208000123456789012/); assert.match(text, /Majlis × 2/); assert.doesNotMatch(text, /To‘lov muddati/);
});
