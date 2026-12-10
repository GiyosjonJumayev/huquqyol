// Ctrl+K qidiruv (v4.12): holat, modda raqami (uz/ru), sahifalar rolga qarab, bo‘sh so‘rov (bazasiz).
import { test } from "node:test";
import assert from "node:assert/strict";
import { search } from "../server/search.js";

const kinds = r => r.items.map(i => `${i.kind}:${i.href}`);

test("Holat va normalar: so‘z, kirill, rus; modda raqami bo‘yicha", async () => {
  let r = await search({ q: "maosh bermayapti" });
  assert.equal(r.items[0].kind, "scenario"); assert.equal(r.items[0].href, "/?holat=ish_haqi");
  assert.ok(r.items.some(i => i.kind === "norm" && /lex\.uz/.test(i.href) && i.ext));
  r = await search({ q: "алимент", lang: "cyr" });
  assert.equal(r.items[0].href, "/?holat=aliment"); assert.match(r.items[0].title, /[А-Яа-яЎўҚқҒғҲҳ]/);
  for (const q of ["333-modda", "ст. 333", "статья 333"]){
    r = await search({ q, lang: "ru" });
    assert.ok(r.items.length && r.items.every(i => i.kind !== "norm" || /333/.test(i.title)), q);
    assert.ok(r.items.some(i => i.kind === "norm"), q);
  }
  r = await search({ q: "qwertyzx" });
  assert.deepEqual(r.items, []);
});

test("Sahifalar faqat shu rolga ochiqlari; bo‘sh so‘rov — asosiy sahifalar; uzun va boshqaruv belgilari kesiladi", async () => {
  const guest = await search({ q: "" });
  assert.ok(guest.items.length > 0 && guest.items.every(i => i.kind === "page"));
  assert.ok(!kinds(await search({ q: "admin" })).includes("page:/admin"));
  assert.ok(!kinds(await search({ q: "kompaniya shartnoma" })).includes("page:/kompaniya"));
  assert.ok(kinds(await search({ q: "admin", user: { id: 1, role: "admin" } })).includes("page:/admin"));
  assert.ok(kinds(await search({ q: "shartnoma", user: { id: 1, role: "org" } })).includes("page:/kompaniya"));
  assert.ok(kinds(await search({ q: "imzo" })).includes("page:/imzo"));
  const r = await search({ q: "a\u0000".repeat(500) });
  assert.ok(Array.isArray(r.items));
});
