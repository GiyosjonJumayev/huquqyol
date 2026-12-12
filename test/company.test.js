// Kompaniya ish joyi va yangi kirish/ro‘yxat (PostgreSQL bilan): rol bo‘yicha ro‘yxat, parol siyosati, parolsiz kirish havolasi,
// shartnoma/muddat/xat/hujjat reestri, tashkilotlar orasidagi ajratish, obunasiz «faqat ko‘rish», eksport, shablondan hujjat, kunlik eslatma.
// TEST_DATABASE_URL bo‘lmasa — o‘tkazib yuboriladi. Bazani tozalaydi: fayllar ketma-ket ishga tushirilsin (--test-concurrency=1).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { fakePkcs7 } from "./helpers/der.js";

const URL = process.env.TEST_DATABASE_URL;
const opts = { skip: !URL && "TEST_DATABASE_URL berilmagan" };
const PW = "Sinov-Kalit-2468";
let app, db, server, base, mail = [];

before(async () => {
  if (!URL) return;
  process.env.DATABASE_URL = URL;
  process.env.AUTH_RATE = "1000";
  const pg = (await import("pg")).default;
  const c = new pg.Client({ connectionString: URL }); await c.connect();
  await c.query("drop schema public cascade; create schema public;"); await c.end();
  ({ app } = await import("../server/index.js"));
  db = await import("../server/db.js");
  await db.migrate();
  (await import("../server/mail.js")).useTestMail(mail);
  await new Promise(r => { server = app.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); }); });
});
after(async () => { if (server) server.close(); if (db) await db.closeDb(); await (await import("../server/ocr.js")).shutdown(); });   // arxiv testi OCR ishchisini ochadi

function client(){
  let cookie = "";
  const keep = r => { for (const c of r.headers.getSetCookie?.() || []){ const [kv] = c.split(";"); cookie = /=$/.test(kv) || /Max-Age=0|Expires=Thu, 01 Jan 1970/i.test(c) ? "" : kv; } return r; };
  return {
    get: p => fetch(base + p, { headers: { Cookie: cookie }, redirect: "manual" }).then(keep),
    post: (p, b = {}) => fetch(base + p, { method: "POST", headers: { "Content-Type": "application/json", Cookie: cookie }, body: JSON.stringify(b) }).then(keep),
    json: async (p, b) => { const r = await fetch(base + p, { method: "POST", headers: { "Content-Type": "application/json", Cookie: cookie }, body: JSON.stringify(b ?? {}) }).then(keep); return { status: r.status, ...(await r.json()) }; }
  };
}
const iso = n => { const d = new Date(); d.setDate(d.getDate() + n); const z = x => String(x).padStart(2, "0"); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; };
const reg = (c, b) => c.json("/api/auth/register", { password: PW, consent: true, ...b });

test("Ro‘yxat: parol siyosati (keng tarqalgan, shaxsiy), maydon bo‘yicha xato, rol bo‘yicha birinchi sahifa", opts, async () => {
  const c = client();
  let r = await reg(c, { name: "Aziza Karimova", email: "aziza@test.uz", password: "Password123", role: "org", orgName: "«Sinov» MChJ" });
  assert.equal(r.status, 400); assert.equal(r.field, "password"); assert.match(r.error, /keng tarqalgan/);
  r = await reg(c, { name: "Aziza Karimova", email: "aziza@test.uz", password: "karimova2026", role: "org", orgName: "«Sinov» MChJ" });
  assert.equal(r.field, "password"); assert.match(r.error, /ismingiz/);
  r = await reg(c, { name: "Aziza Karimova", email: "aziza@test.uz", role: "org", orgName: "" });
  assert.equal(r.field, "orgName");
  r = await reg(c, { name: "Aziza Karimova", email: "aziza@test.uz", role: "org", orgName: "«Sinov» MChJ", inn: "12345" });
  assert.equal(r.field, "inn");
  r = await reg(c, { name: "Aziza Karimova", email: "aziza@test.uz", role: "org", orgName: "«Sinov» MChJ", inn: "301234567", orgSize: "11-50" });
  assert.equal(r.status, 201); assert.equal(r.next, "/kompaniya?yangi=1");
  const s = await db.one("select s.plan, s.status, o.size from subscriptions s join organizations o on o.id = s.org_id join users u on u.id = s.user_id where u.email = 'aziza@test.uz'");
  assert.deepEqual([s.plan, s.status, s.size], ["biznes", "trial", "11-50"]);
  // Yurist: turi va litsenziyasi bilan qoralama profil (moderatsiyaga tushmaydi — telefon bo‘sh)
  r = await reg(client(), { name: "Dilshod Rahimov", email: "dilshod@test.uz", role: "lawyer", lawyerKind: "advokat", license: "AV-1234", firm: "«Adolat» byurosi" });
  assert.equal(r.next, "/hisob/profil?yangi=1");
  const p = await db.one("select kind, license, firm, phone from lawyer_profiles where name = 'Dilshod Rahimov'");
  assert.deepEqual([p.kind, p.license, p.firm, p.phone], ["advokat", "AV-1234", "«Adolat» byurosi", ""]);
  // Login xatosi — parol maydoni; API xatolari foydalanuvchi tilida
  const l = await client().json("/api/auth/login", { email: "aziza@test.uz", password: "Notogri-123" });
  assert.equal(l.status, 401); assert.equal(l.field, "password");
  const g = await client().json("/api/company/records", { kind: "deadline" });
  assert.equal(g.status, 401); assert.equal(g.key, "auth"); assert.match(g.error, /kiring/);
});

test("Parolsiz kirish: bir xil javob, havola bir marta, 15 daqiqa; e-pochta tasdiqlanadi", opts, async () => {
  mail.length = 0;
  const a = await client().json("/api/auth/link", { email: "aziza@test.uz" }), b = await client().json("/api/auth/link", { email: "yoq@test.uz" });
  assert.equal(a.status, 200); assert.equal(b.status, 200); assert.equal(a.message, b.message);       // hisob borligi bilinmaydi
  await new Promise(r => setTimeout(r, 300));
  const m = mail.find(x => x.kind === "login" && x.to === "aziza@test.uz");
  assert.ok(m); assert.equal(mail.filter(x => x.kind === "login").length, 1);
  const token = new globalThis.URL(m.link).searchParams.get("t");
  const c = client();
  const page = await c.get(`/kirish/havola?t=${token}`);
  assert.equal(page.status, 200); assert.match(await page.text(), /data-api="\/api\/auth\/link\/use"/);    // ochish kirgizmaydi (skanerlar uchun)
  assert.equal((await c.get("/kompaniya")).status, 303);
  const u = await c.json("/api/auth/link/use", { token });
  assert.equal(u.status, 200); assert.equal(u.next, "/kompaniya");
  assert.equal((await c.get("/kompaniya")).status, 200);
  assert.equal((await client().json("/api/auth/link/use", { token })).status, 400);                     // takror — yo‘q
  assert.ok((await db.one("select email_verified_at from users where email = 'aziza@test.uz'")).email_verified_at);
});

test("Kompaniya: reestr, avtomatik raqam, takrorlanadigan muddat, ajratish, eksport, hujjat, obunasiz «faqat ko‘rish»", opts, async () => {
  const c = client();
  assert.equal((await c.post("/api/auth/login", { email: "aziza@test.uz", password: PW })).status, 200);
  assert.equal((await c.get("/kompaniya")).status, 200);
  for (const b of ["shartnomalar", "muddatlar", "xatlar", "kutubxona", "hujjatlar", "qonunlar", "rekvizitlar", "hujjatlar&shablon=bz_talab", "yoq"]) assert.equal((await c.get(`/kompaniya?b=${b}`)).status, 200, b);
  // Boshqa rollar
  const cit = client(); await reg(cit, { name: "Bobur Aliyev", email: "bobur@test.uz" });
  assert.equal((await cit.get("/kompaniya")).status, 403);
  assert.equal((await client().get("/kompaniya")).status, 303);
  // Tekshiruv: maydon bo‘yicha
  let r = await c.json("/api/company/records", { kind: "contract", title: "x", party: "A" });
  assert.equal(r.field, "title");
  r = await c.json("/api/company/records", { kind: "contract", title: "Shartnoma", party: "«Tekstil» MChJ", start_date: "2026-03-01", due_date: "2026-02-01" });
  assert.equal(r.field, "due_date");
  r = await c.json("/api/company/records", { kind: "contract", title: "Shartnoma", party: "«Tekstil» MChJ", amount: "abc" });
  assert.equal(r.field, "amount");
  r = await c.json("/api/company/records", { kind: "deadline", title: "Hisobot", due_date: "2026-02-30" });
  assert.equal(r.field, "due_date");
  r = await c.json("/api/company/records", { kind: "contract", title: "=HYPERLINK(\"x\")", party: "«Tekstil Plyus» MChJ", party_inn: "302222222", amount: "150 000 000", due_date: iso(10), remind_days: 30 });
  assert.equal(r.status, 201);
  const contract = r.id;
  // Xatlar: kiruvchi va chiquvchi alohida raqamlanadi
  const l1 = await c.json("/api/company/records", { kind: "letter", direction: "in", party: "Soliq inspeksiyasi", title: "So‘rov", due_date: iso(2) });
  const l2 = await c.json("/api/company/records", { kind: "letter", direction: "in", party: "Bank", title: "Xabar" });
  const l3 = await c.json("/api/company/records", { kind: "letter", direction: "out", party: "Bank", title: "Javob" });
  const y = new Date().getFullYear();
  assert.deepEqual([l1.number, l2.number, l3.number], [`K-${y}/001`, `K-${y}/002`, `Ch-${y}/001`]);
  // Takrorlanadigan muddat: «bajarildi» → keyingisi bir yildan keyin
  const d = await c.json("/api/company/records", { kind: "deadline", title: "Litsenziyani uzaytirish", category: "litsenziya", due_date: "2026-02-28", repeat: "year" });
  const done = await c.json(`/api/company/records/${d.id}/done`);
  assert.ok(done.nextId);
  assert.equal((await db.one("select to_char(due_date, 'YYYY-MM-DD') as d, status from org_records where id = $1", [done.nextId])).d, "2027-02-28");
  assert.equal((await c.json(`/api/company/records/${d.id}/done`)).status, 409);
  // Panel va filtr
  const dash = await (await c.get("/kompaniya")).text();
  assert.match(dash, /Tekstil Plyus/); assert.match(dash, /class="due soon"/);
  const soon = await (await c.get("/kompaniya?b=shartnomalar&muddat=soon&q=tekstil")).text();
  assert.match(soon, /Topildi: 1/);
  // Rekvizitlar: faqat egasi; noto‘g‘ri hisob raqami — maydon xatosi
  assert.equal((await c.json("/api/company/requisites", { name: "«Sinov» MChJ", account: "123" })).field, "account");
  assert.equal((await c.json("/api/company/requisites", { name: "«Sinov» MChJ", inn: "301234567", city: "Toshkent sh.", director: "A. Karimova", directorPos: "Direktor", account: "20208000900123456001", mfo: "00873" })).status, 200);
  // Shablondan hujjat: chiquvchi xat jurnalga yoziladi, raqam hujjatda
  const doc = await c.post("/api/company/doc/docx", { tpl: "bz_talab", values: { other: "«Tekstil Plyus» MChJ", sum: "150 000 000" }, logOut: true });
  assert.equal(doc.status, 200);
  assert.equal(decodeURIComponent(doc.headers.get("x-record-number")), `Ch-${y}/002`);
  assert.match(doc.headers.get("content-type"), /wordprocessingml/);
  const pdf = await c.post("/api/company/doc/pdf", { tpl: "m_buyruq", values: { person: "Ali Valiyev" }, docLang: "cyr" });
  assert.equal(pdf.status, 200); assert.equal(pdf.headers.get("x-record-number"), null);
  assert.equal((await c.post("/api/company/doc/pdf", { tpl: "sorov" })).status, 400);                 // advokat shabloni — kompaniyada yo‘q
  // Eksport: Excel formula in’ektsiyasidan himoya; kalendar
  const bytes = Buffer.from(await (await c.get("/kompaniya/eksport/contract")).arrayBuffer()), csv = bytes.toString("utf8");
  assert.deepEqual([...bytes.subarray(0, 3)], [0xEF, 0xBB, 0xBF]); assert.match(csv, /number,title/); assert.match(csv, /'=HYPERLINK/);
  const ics = await (await c.get("/kompaniya/kalendar")).text();
  assert.match(ics, /BEGIN:VCALENDAR/); assert.match(ics, /TRIGGER:-P30D/);
  // Boshqa kompaniya: birovning yozuvini ko‘rmaydi va o‘zgartira olmaydi
  const o2 = client(); await reg(o2, { name: "Sardor Tursunov", email: "sardor@test.uz", role: "org", orgName: "«Boshqa» MChJ" });
  assert.equal((await o2.json(`/api/company/records/${contract}`, { title: "Buzildi", party: "X" })).status, 404);
  assert.equal((await o2.json(`/api/company/records/${contract}/delete`)).status, 404);
  assert.doesNotMatch(await (await o2.get("/kompaniya?b=shartnomalar")).text(), /Tekstil/);
  assert.doesNotMatch(await (await o2.get(`/kompaniya?b=shartnomalar&id=${contract}`)).text(), /Tekstil/);
  // Jurnal: amal yoziladi, matn yozilmaydi
  const au = await db.q("select action, data from audit_log where action like 'company.%'");
  assert.ok(au.rows.some(x => x.action === "company.create")); assert.ok(au.rows.every(x => !JSON.stringify(x.data || {}).includes("Tekstil")));
  // Obuna tugadi: yozish — 402, ko‘rish va eksport — ochiq
  await db.q("update subscriptions set status = 'expired', ends_at = now() - interval '1 day' where org_id = (select org_id from users where email = 'aziza@test.uz')");
  r = await c.json("/api/company/records", { kind: "deadline", title: "Yangi", due_date: iso(5) });
  assert.equal(r.status, 402); assert.match(r.error, /obuna/i);
  const ro = await (await c.get("/kompaniya?b=shartnomalar")).text();
  assert.match(ro, /Obuna faol emas/); assert.doesNotMatch(ro, /data-api="\/api\/company\/records"/);
  assert.equal((await c.get("/kompaniya/eksport/letter")).status, 200);
  await db.q("update subscriptions set status = 'trial', ends_at = now() + interval '5 days' where org_id = (select org_id from users where email = 'aziza@test.uz')");
});

test("Kunlik eslatma: egasiga (va mas’ulga) — bir kunda bir marta, faqat faol tarifda", opts, async () => {
  process.env.PUBLIC_HOST = "huquqyol.test";
  const { runJobs } = await import("../server/jobs.js");
  mail.length = 0;
  const at9 = new Date(); at9.setHours(9, 0, 0, 0);
  const r = await runJobs(at9.getTime());
  assert.ok(r.digest >= 1);
  const m = mail.filter(x => x.kind === "digest");
  assert.ok(m.some(x => x.to === "aziza@test.uz" && /Tekstil Plyus/.test(x.text) && x.link === "https://huquqyol.test/kompaniya"));
  assert.ok(!m.some(x => x.to === "sardor@test.uz"));                                                   // yozuvi yo‘q
  mail.length = 0;
  await runJobs(at9.getTime());
  assert.equal(mail.filter(x => x.kind === "digest").length, 0);                                         // bugun yuborilgan
  delete process.env.PUBLIC_HOST;
});

test("Kompaniya v2: kontragentlar, tarix, «menga biriktirilgan», Excel (CSV) import", opts, async () => {
  const c = client();
  assert.equal((await c.post("/api/auth/login", { email: "aziza@test.uz", password: PW })).status, 200);
  const kp = await (await c.get("/kompaniya?b=kontragentlar")).text();
  assert.match(kp, /Tekstil Plyus/); const kpRow = kp.slice(kp.indexOf("Tekstil Plyus"), kp.indexOf("</tr>", kp.indexOf("Tekstil Plyus"))); assert.match(kpRow, /150\s000\s000/, kpRow);
  const th = await (await c.get("/kompaniya?b=tarix")).text();
  assert.match(th, /Aziza Karimova<\/b> qo‘shdi/); assert.match(th, /rekvizitlarni yangiladi/);
  // Boshqa kompaniya tarixi ko‘rinmaydi
  const o2 = client(); await o2.post("/api/auth/login", { email: "sardor@test.uz", password: PW });
  assert.doesNotMatch(await (await o2.get("/kompaniya?b=tarix")).text(), /Aziza/);
  // Mas’ul: o‘zimga biriktirilgan
  const me = Number((await db.one("select id from users where email = 'aziza@test.uz'")).id);
  await c.json("/api/company/records", { kind: "deadline", title: "Mening vazifam", due_date: iso(20), assignee_id: String(me) });
  const mine = await (await c.get("/kompaniya?b=muddatlar&meniki=1")).text();
  assert.match(mine, /Mening vazifam/); assert.doesNotMatch(mine, /Litsenziyani uzaytirish/);
  // Import: nuqtali vergul, o‘zbekcha sarlavha, DD.MM.YYYY, xatoli qator o‘tkaziladi
  const csv = "﻿Nomi;Kontragent;STIR;Summa;Valyuta;Muddat\r\n\"Ijara; ombor\";«Ombor» MChJ;301111111;12 000 000;UZS;31.12.2026\r\nXizmat;«IT Servis» MChJ;123;5000;USD;2026-06-30\r\n=cmd;«Formula» MChJ;;;;\r\n";
  const r = await c.json("/api/company/import", { kind: "contract", csv });
  assert.equal(r.status, 201); assert.equal(r.imported, 2); assert.equal(r.skipped, 1);
  assert.equal(r.bad[0].row, 3); assert.equal(r.bad[0].field, "party_inn"); assert.match(r.bad[0].error, /STIR/);
  const row = await db.one("select title, to_char(due_date, 'YYYY-MM-DD') as d, amount::text from org_records where party = '«Ombor» MChJ'");
  assert.deepEqual([row.title, row.d, row.amount], ["Ijara; ombor", "2026-12-31", "12000000.00"]);
  assert.equal((await c.json("/api/company/import", { kind: "contract", csv: "a,b\r\n1,2" })).field, "csv");
  assert.equal((await c.json("/api/company/import", { kind: "letter", csv })).status, 400);
  assert.match(await (await c.get("/kompaniya?b=tarix")).text(), /Excel’dan import qildi/);
});

test("Yurist bahosi: faqat bajarilgan ishga, bir marta; javob; moderator yashiradi; katalogda o‘rtacha", opts, async () => {
  const lw = client(); await reg(lw, { name: "Dilnoza Ishonch", email: "dilnoza.b@test.uz", role: "lawyer" });
  const lid = Number((await db.one("select id from lawyer_profiles where name = 'Dilnoza Ishonch'")).id);
  await db.q("update lawyer_profiles set status = 'approved', phone = '+998 90 000 00 00', areas = '{mehnat}', formats = '{online}' where id = $1", [lid]);
  await db.q("update subscriptions set status = 'active', ends_at = now() + interval '30 days' where user_id = (select user_id from lawyer_profiles where id = $1)", [lid]);
  const cit = client(); await reg(cit, { name: "Bekzod Tursunov", email: "bekzod@test.uz" });
  const cid = Number((await db.one("select id from users where email = 'bekzod@test.uz'")).id);
  const con = Number((await db.one("insert into consultations(lawyer_id, citizen_id, message, status) values ($1, $2, 'Ish haqi to‘lanmadi', 'agreed') returning id", [lid, cid])).id);
  assert.equal((await cit.json(`/api/consultations/${con}/review`, { rating: 5 })).status, 409);              // hali bajarilmagan
  await db.q("update consultations set status = 'completed' where id = $1", [con]);
  assert.equal((await cit.json(`/api/consultations/${con}/review`, { rating: 7 })).field, "rating");
  assert.equal((await client().json(`/api/consultations/${con}/review`, { rating: 5 })).status, 401);
  const other = client(); await reg(other, { name: "Begona Odam", email: "begona.b@test.uz" });
  assert.equal((await other.json(`/api/consultations/${con}/review`, { rating: 1 })).status, 403);
  assert.equal((await cit.json(`/api/consultations/${con}/review`, { rating: 4, text: "Tez va tushunarli <b>javob</b>" })).status, 201);
  assert.equal((await cit.json(`/api/consultations/${con}/review`, { rating: 1 })).status, 409);              // takror yo‘q
  // Yurist javobi — bir marta
  assert.equal((await lw.json(`/api/consultations/${con}/reply`, { reply: "Rahmat!" })).status, 200);
  assert.equal((await lw.json(`/api/consultations/${con}/reply`, { reply: "Yana" })).status, 404);
  // Profil va katalog
  const prof = await (await client().get(`/yuristlar/y${lid}`)).text();                          // mehmon ko‘zi bilan (navbarda ism yo‘q)
  assert.match(prof, /Bekzod T\./); assert.doesNotMatch(prof, /Tursunov/); assert.match(prof, /&lt;b&gt;javob/); assert.match(prof, /Rahmat!/);
  assert.match(await (await cit.get("/yuristlar?tartib=baho")).text(), /5 dan 4 · 1 ta baho/);
  assert.doesNotMatch(await (await cit.get("/yuristlar/namuna-1")).text(), /id="baholar"/);              // DEMO profilda baho bo‘limi yo‘q
  assert.match(await (await cit.get("/hisob")).text(), /Sizning bahoingiz/);
  // Moderatsiya: yashirilgan baho profil va o‘rtachadan chiqadi
  await db.q("update users set role = 'moderator' where email = 'begona.b@test.uz'");
  const rid = Number((await db.one("select id from reviews where consultation_id = $1", [con])).id);
  assert.match(await (await other.get("/admin?b=baho")).text(), /Tez va tushunarli/);
  assert.equal((await other.json(`/api/admin/review/${rid}/hide`)).status, 200);
  assert.doesNotMatch(await (await cit.get(`/yuristlar/y${lid}`)).text(), /Tez va tushunarli/);
  assert.doesNotMatch(await (await cit.get("/yuristlar")).text(), /1 ta baho/);
});

test("Ish xonasi: faqat ikki ishtirokchi, bosqich faqat yuristdan, o‘qilganlik, matnsiz xat, yopilgan so‘rovda yozib bo‘lmaydi", opts, async () => {
  const lw = client(); await reg(lw, { name: "Sardor Vakil", email: "sardor.v@test.uz", role: "lawyer" });
  const lid = Number((await db.one("select id from lawyer_profiles where name = 'Sardor Vakil'")).id);
  const cit = client(); await reg(cit, { name: "Gulnora Aliyeva", email: "gulnora@test.uz" });
  const cid = Number((await db.one("select id from users where email = 'gulnora@test.uz'")).id);
  const con = Number((await db.one("insert into consultations(lawyer_id, citizen_id, message, status) values ($1, $2, 'Ijara puli qaytarilmadi', 'requested') returning id", [lid, cid])).id);
  mail.length = 0;
  // Fuqaro yozadi — yuristga matnsiz xat; HTML matn sifatida saqlanadi
  let r = await cit.json(`/api/consultations/${con}/message`, { body: "Salom! <script>x</script>\n\nHujjatlar tayyor." });
  assert.equal(r.status, 201); assert.equal(r.message.mine, true);
  const m1 = mail.find(x => x.kind === "message");
  assert.ok(m1); assert.equal(m1.to, "sardor.v@test.uz"); assert.doesNotMatch(m1.text, /Hujjatlar tayyor/); assert.match(m1.link, new RegExp(`/hisob/ish/${con}#xabarlar$`));
  // 30 daqiqa ichida ikkinchi xat yo‘q
  await cit.json(`/api/consultations/${con}/message`, { body: "Yana bir savol" });
  assert.equal(mail.filter(x => x.kind === "message").length, 1);
  // Bo‘sh, juda uzun, fuqaro «bosqich» yubora olmaydi, begona — 404, mehmon — 401
  assert.equal((await cit.json(`/api/consultations/${con}/message`, { body: "   " })).field, "body");
  assert.equal((await cit.json(`/api/consultations/${con}/message`, { body: "x".repeat(4001) })).field, "body");
  assert.equal((await cit.json(`/api/consultations/${con}/message`, { body: "Bosqich", kind: "update", stage: "qaror" })).status, 403);
  const other = client(); await reg(other, { name: "Begona Kishi", email: "begona.x@test.uz" });
  assert.equal((await other.json(`/api/consultations/${con}/message`, { body: "Salom" })).status, 404);
  assert.equal((await other.get(`/api/consultations/${con}/messages`)).status, 404);
  assert.equal((await client().get(`/api/consultations/${con}/messages`)).status, 401);
  // «Hisobim»da yuristga o‘qilmagan belgi
  assert.match(await (await lw.get("/hisob")).text(), /Ish xonasi <span class="cnt alert">2/);
  // Yurist sahifani ochadi: xabarlar o‘qilgan; HTML qochirilgan; bosqich yangilanishi
  const page = await (await lw.get(`/hisob/ish/${con}`)).text();
  assert.match(page, /&lt;script&gt;x&lt;\/script&gt;/); assert.doesNotMatch(page, /<script>x<\/script>/); assert.match(page, /Bosqich yangilanishi|Ish bosqichi: Qaror chiqdi/);
  assert.equal((await db.one("select count(*)::int n from consultation_messages where consultation_id = $1 and read_at is null", [con])).n, 0);
  r = await lw.json(`/api/consultations/${con}/message`, { body: "Da’vo 12-dekabrda topshirildi", kind: "update", stage: "topshirildi" });
  assert.equal(r.message.kind, "update"); assert.equal(r.message.stage, "topshirildi");
  // Fuqaro yangilanishlarni oladi: after bo‘yicha faqat yangilari, o‘zining xabarlari «o‘qildi»
  const first = Number((await db.one("select min(id) as id from consultation_messages where consultation_id = $1", [con])).id);
  const feed = await (await cit.get(`/api/consultations/${con}/messages?after=${first}`)).json();
  assert.equal(feed.messages.length, 2); assert.equal(feed.messages.at(-1).stage, "topshirildi"); assert.ok(feed.seenUpTo >= first);
  // Bekor qilingan so‘rov — faqat o‘qish
  await db.q("update consultations set status = 'cancelled' where id = $1", [con]);
  assert.equal((await cit.json(`/api/consultations/${con}/message`, { body: "Salom" })).status, 409);
  assert.match(await (await cit.get(`/hisob/ish/${con}`)).text(), /faqat o‘qish uchun/);
  // Yopilganiga 90 kun o‘tgach — xabarlar o‘chadi
  await db.q("update consultations set updated_at = now() - interval '91 days' where id = $1", [con]);
  const { runJobs } = await import("../server/jobs.js");
  await runJobs();
  assert.equal((await db.one("select count(*)::int n from consultation_messages where consultation_id = $1", [con])).n, 0);
});

test("Kompaniya v4.4: ishonchnoma va litsenziya reestri, huquqiy holat ko‘rsatkichi", opts, async () => {
  const c = client();
  assert.equal((await c.post("/api/auth/login", { email: "aziza@test.uz", password: PW })).status, 200);
  // Ishonchnoma: vakil va muddat majburiy; muddat berilgan sanadan oldin bo‘lmaydi
  let r = await c.json("/api/company/records", { kind: "poa", title: "Sudda vakillik", category: "sud" });
  assert.equal(r.status, 400); assert.equal(r.field, "party");
  r = await c.json("/api/company/records", { kind: "poa", title: "Sudda vakillik", party: "Olimov Jasur", start_date: iso(0), due_date: iso(-5) });
  assert.equal(r.field, "due_date");
  r = await c.json("/api/company/records", { kind: "poa", title: "Sudda vakillik", party: "Olimov Jasur", number: "7", category: "sud", start_date: iso(-300), due_date: iso(10) });
  assert.equal(r.status, 201); assert.equal(r.next, "/kompaniya?b=ishonchnomalar");
  const poa = r.id;
  // Litsenziya: muddatsiz ham bo‘ladi, eslatma 60 kun
  r = await c.json("/api/company/records", { kind: "license", title: "Chakana savdo", party: "Hokimlik", category: "ruxsatnoma" });
  assert.equal(r.status, 201);
  assert.equal((await db.one("select remind_days from org_records where id = $1", [r.id])).remind_days, 60);
  let html = await (await c.get("/kompaniya?b=ishonchnomalar")).text();
  assert.match(html, /Olimov Jasur/); assert.match(html, /10 kun qoldi/); assert.match(html, /Bekor qilindi/);
  assert.match(await (await c.get("/kompaniya?b=litsenziyalar")).text(), /muddatsiz/);
  // Huquqiy holat: 30 kun ichida tugaydigan ishonchnoma — qizil band
  html = await (await c.get("/kompaniya")).text();
  assert.match(html, /Huquqiy holat/); assert.match(html, /30 kun ichida tugaydi: 1 ta/);
  assert.equal((await c.json(`/api/company/records/${poa}/done`)).status, 200);
  html = await (await c.get("/kompaniya")).text();
  assert.match(html, /30 kun ichida tugaydigan ishonchnoma yoki litsenziya yo‘q/);
  // Eksport va import ham ishlaydi
  const csv = await (await c.get("/kompaniya/eksport/poa")).text();
  assert.match(csv, /Olimov Jasur/);
  r = await c.json("/api/company/import", { kind: "poa", csv: "Vakil;Vakolatlar;Amal qilish muddati\r\nKarimova Nodira;Bankda vakillik;31.12.2027\r\nBo‘sh;;\r\n" });
  assert.equal(r.imported, 1); assert.equal(r.skipped, 1);
  // Tushunarsiz tur rad etiladi
  assert.equal((await c.json("/api/company/records", { kind: "boshqa", title: "X" })).status, 400);
});

test("Yurist: dalolatnoma va to‘lov hisobi (DOCX/PDF), faqat Pro; yangi qurilmadan kirish haqida xat", opts, async () => {
  const c = client();
  assert.equal((await c.post("/api/auth/login", { email: "dilshod@test.uz", password: PW })).status, 200);
  const body = { kind: "act", number: "3", client: "Karimov Bekzod", caseTitle: "Ish haqini undirish", paid: 200000, lang: "uz",
    rows: [{ date: iso(-2), desc: "Da’vo arizasi", hours: 2, amount: 400000 }, { date: iso(-1), desc: "Sud majlisi", hours: 1.5, amount: 300000 }] };
  let r = await c.post("/api/lawyer/act/docx", body);
  assert.equal(r.status, 200); assert.match(r.headers.get("content-disposition"), /dalolatnoma-3\.docx/);
  assert.equal((await r.arrayBuffer()).byteLength > 3000, true);
  r = await c.post("/api/lawyer/act/pdf", { ...body, kind: "invoice", lang: "ru", currency: "USD" });
  assert.equal(r.status, 200); assert.equal(r.headers.get("content-type"), "application/pdf");
  assert.equal(new TextDecoder().decode((await r.arrayBuffer()).slice(0, 5)), "%PDF-");
  // Model: jami, to‘langan, qarz
  const { feeModel, vFeeDoc } = await import("../server/feeDocs.js");
  const m = feeModel(vFeeDoc(body), "uz");
  assert.deepEqual([m.total, m.due], [700000, 500000]);
  assert.ok(m.blocks.some(b => b.t === "table" && b.rows.length === 2));
  // Tekshiruv: manfiy summa, mijozsiz, qatorsiz
  assert.equal((await c.json("/api/lawyer/act/pdf", { ...body, rows: [{ desc: "x", amount: -5 }] })).status, 400);
  assert.equal((await c.json("/api/lawyer/act/pdf", { ...body, client: "" })).field, "client");
  assert.match((await c.json("/api/lawyer/act/pdf", { ...body, rows: [] })).error, /kamida bitta/);
  assert.equal((await c.post("/api/lawyer/act/xls", body)).status, 404);
  // Fuqaro — yo‘q; mehmon — kirish kerak
  const g = client();
  assert.equal((await g.post("/api/lawyer/act/pdf", body)).status, 401);
  // Yangi qurilma: avval Chrome/Windows, keyin Firefox/Android — faqat ikkinchisida xat
  const login = ua => fetch(base + "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json", "User-Agent": ua }, body: JSON.stringify({ email: "dilshod@test.uz", password: PW }) });
  const n0 = mail.filter(x => x.kind === "device").length;
  await login("Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/141.0.0.0 Safari/537.36");
  await login("Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/142.0.0.0 Safari/537.36");      // versiya o‘zgardi — o‘sha qurilma
  const n1 = mail.filter(x => x.kind === "device").length;
  await login("Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0");
  const dev = mail.filter(x => x.kind === "device");
  assert.equal(dev.length, n1 + 1); assert.ok(n1 - n0 <= 1);
  const last = dev.at(-1);
  assert.equal(last.to, "dilshod@test.uz"); assert.match(last.text, /Firefox · Android/); assert.match(last.link, /\/xavfsizlik$/);
  const d = await db.one("select devices from users where email = 'dilshod@test.uz'");
  assert.ok(d.devices.length >= 2 && d.devices.length <= 10); assert.ok(d.devices.every(x => /^[0-9a-f]{24}$/.test(x)));
});

test("Hisob egasi o‘chirilsa — kompaniya yozuvlari va rekvizitlar ham o‘chadi", opts, async () => {
  const c = client();
  assert.equal((await c.post("/api/auth/login", { email: "aziza@test.uz", password: PW })).status, 200);
  const org = (await db.one("select org_id from users where email = 'aziza@test.uz'")).org_id;
  assert.ok((await db.one("select count(*)::int n from org_records where org_id = $1", [org])).n > 0);
  assert.equal((await c.json("/api/account/delete", { password: PW })).status, 200);
  assert.equal((await db.one("select count(*)::int n from org_records where org_id = $1", [org])).n, 0);
  assert.deepEqual((await db.one("select req from organizations where id = $1", [org])).req, {});
});

test("E-IMZO: faqat shu ishning hozirgi hujjati imzolanadi, muddati o‘tgan kalit rad etiladi, ochiq tekshirish kodi, E-IMZO-SERVER, qaytarib olinganda o‘chadi", opts, async () => {
  const lw = client(); await reg(lw, { name: "Imzo Yurist", email: "imzo.y@test.uz", role: "lawyer" });
  const lid = Number((await db.one("select id from lawyer_profiles where name = 'Imzo Yurist'")).id);
  const cit = client(); await reg(cit, { name: "Imzo Fuqaro", email: "imzo.f@test.uz" });
  const cid = Number((await db.one("select id from users where email = 'imzo.f@test.uz'")).id);
  const caseData = { scenario: "ish_haqi", recipient: "employer", lang: "uz", form: { fio: "Imzo Fuqaro" }, evidence: [] };
  const con = Number((await db.one("insert into consultations(lawyer_id, citizen_id, message, status, scenario, case_data, case_at) values ($1, $2, '—', 'requested', 'ish_haqi', $3, now()) returning id", [lid, cid, caseData])).id);
  const url = `/api/esign/case/${con}`;
  // Imzolanadigan matn: ish raqami, hujjat turi, mazmun izi
  const prep = await (await cit.get(url)).json();
  const text = Buffer.from(prep.data64, "base64").toString("utf8");
  assert.match(text, new RegExp(`^HuquqYo‘l — E-IMZO
Ish №${con} · ish_haqi/employer
SHA-256: ${prep.sha}$`));
  assert.deepEqual(prep.signatures, []);
  // Begona — 404, mehmon — 401
  const other = client(); await reg(other, { name: "Begona Imzo", email: "begona.i@test.uz" });
  assert.equal((await other.get(url)).status, 404);
  assert.equal((await other.json(url, { pkcs7: fakePkcs7({ content: text }) })).status, 404);
  assert.equal((await client().get(url)).status, 401);
  // Buzuq, boshqa matn, muddati o‘tgan kalit
  assert.equal((await cit.json(url, { pkcs7: "bu imzo emas" })).field, "pkcs7");
  let r = await cit.json(url, { pkcs7: fakePkcs7({ content: text.replace(prep.sha, "0".repeat(64)) }) });
  assert.equal(r.status, 400); assert.match(r.error, /boshqa hujjat|o‘zgargan/);
  r = await cit.json(url, { pkcs7: fakePkcs7({ content: text, notAfter: new Date(Date.now() - 86400e3) }) });
  assert.equal(r.status, 400); assert.match(r.error, /muddati/);
  // To‘g‘ri imzo: E-IMZO-SERVER ulanmagan → «qabul qilingan» (tekshirilmagan); kod; shaxsiy raqamlar yashirin
  r = await cit.json(url, { pkcs7: fakePkcs7({ content: text, cn: "IMZO FUQARO", pinfl: "41234567890123", tin: "512345678" }) });
  assert.equal(r.status, 201); assert.equal(r.signature.status, "unverified"); assert.equal(r.signature.pinfl, "••••••••••0123");
  const code = r.signature.code; assert.match(code, /^[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$/);
  // Qayta imzolash — yangi yozuv emas, kod o‘zgarmaydi
  r = await cit.json(url, { pkcs7: fakePkcs7({ content: text, cn: "IMZO FUQARO", pinfl: "41234567890123" }) });
  assert.equal(r.signature.code, code);
  assert.equal((await db.one("select count(*)::int n from signatures where consultation_id = $1", [con])).n, 1);
  assert.doesNotMatch((await db.one("select pinfl from signatures where code = $1", [code])).pinfl, /4123456789/);
  // Yurist: E-IMZO-SERVER tasdiqlaydi → «tasdiqlangan»; rad etsa — saqlanmaydi
  let reply = { status: 1, pkcs7Info: { signers: [{ verified: true, certificateVerified: true }] } };
  const srv = createServer((q, s) => { q.resume(); q.on("end", () => { s.setHeader("Content-Type", "application/json"); s.end(JSON.stringify(reply)); }); });
  await new Promise(x => srv.listen(0, "127.0.0.1", x));
  process.env.EIMZO_SERVER_URL = `http://127.0.0.1:${srv.address().port}`;
  try {
    reply = { status: -10, message: "bad" };
    assert.equal((await lw.json(url, { pkcs7: fakePkcs7({ content: text, cn: "IMZO YURIST" }) })).status, 400);
    reply = { status: 1, pkcs7Info: { signers: [{ verified: true, certificateVerified: true }] } };
    r = await lw.json(url, { pkcs7: fakePkcs7({ content: text, cn: "IMZO YURIST", org: "Imzo Advokatlik byurosi" }) });
    assert.equal(r.status, 201); assert.equal(r.signature.status, "valid");
  } finally { delete process.env.EIMZO_SERVER_URL; srv.close(); }
  // Ish sahifasi: ikkala imzo, tugma, sozlama JSON; hujjat oxirida imzo bloki (PDF)
  const page = await (await cit.get(`/hisob/ish/${con}`)).text();
  assert.match(page, /IMZO FUQARO/); assert.match(page, /IMZO YURIST/); assert.match(page, new RegExp(`/imzo/${code}`));
  assert.match(page, /data-esign/); assert.match(page, /id="esign-cfg"/); assert.match(page, /Qayta imzolash/);
  assert.ok(!/\sstyle=/.test(page) && !/<script(?![^>]*\b(?:src=|type="application\/json"))/.test(page));
  assert.equal((await cit.get(`/hisob/ish/${con}/pdf`)).status, 200);
  // Ochiq tekshirish: mehmon ham ko‘radi; to‘liq JShShIR yo‘q; kichik harf / bo‘shliq — yo‘naltirish; noma’lum kod
  const guest = client();
  const v = await guest.get(`/imzo/${code}`); assert.equal(v.status, 200);
  const vh = await v.text();
  assert.match(vh, /IMZO FUQARO/); assert.match(vh, /0123/); assert.doesNotMatch(vh, /41234567890123/); assert.match(vh, /hozirgi nusxasiga mos/);
  assert.equal(v.headers.get("x-robots-tag"), "noindex");
  const low = await guest.get(`/imzo/${code.toLowerCase().replace(/-/g, "")}`);
  assert.equal(low.status, 301); assert.equal(low.headers.get("location"), `/imzo/${code}`);
  assert.match(await (await guest.get("/imzo/AAAA-BBBB-CCCC-DDDD")).text(), /Bunday kod topilmadi/);
  assert.equal((await guest.get("/imzo")).status, 200);
  // Fuqaro ma’lumotni qaytarib oldi — imzolar ham o‘chdi
  assert.equal((await cit.json(`/api/consultations/${con}/withdraw`)).status, 200);
  assert.equal((await db.one("select count(*)::int n from signatures where consultation_id = $1", [con])).n, 0);
  assert.match(await (await guest.get(`/imzo/${code}`)).text(), /Bunday kod topilmadi/);
});

test("Kelishish: navbat bilan va bir vaqtda, faqat navbatdagi qaror beradi, rad — sabab bilan, tahrir kelishuvni qaytadan boshlaydi, xatlar, eslatma, bekor qilish", opts, async () => {
  const own = client(); await reg(own, { name: "Dilnoza Rahimova", email: "dilnoza@test.uz", role: "org", orgName: "«Kelishuv» MChJ" });
  const org = Number((await db.one("select org_id from users where email = 'dilnoza@test.uz'")).org_id);
  const mk = async (name, email) => { const c = client(); await reg(c, { name, email });
    const id = Number((await db.one("update users set org_id = $2, org_role = 'member', role = 'org' where email = $1 returning id", [email, org])).id); return { c, id }; };
  const bob = await mk("Bobur Aliyev", "bobur.k@test.uz"), kam = await mk("Kamola Yusupova", "kamola.k@test.uz");
  const out = client(); await reg(out, { name: "Begona Firma", email: "begona.f@test.uz", role: "org", orgName: "«Begona» MChJ" });
  const outId = Number((await db.one("select id from users where email = 'begona.f@test.uz'")).id);
  let r = await own.json("/api/company/records", { kind: "contract", title: "Yetkazib berish shartnomasi", party: "«Tarmoq» MChJ", amount: "15000000", currency: "UZS", due_date: iso(90) });
  assert.equal(r.status, 201); const rec = r.id;
  const send = (c, b) => c.json(`/api/company/records/${rec}/approval`, b);
  // Tekshiruvlar: hech kim, o‘zi, begona, takror
  assert.equal((await send(own, {})).field, "a1");
  const me = Number((await db.one("select id from users where email = 'dilnoza@test.uz'")).id);
  assert.equal((await send(own, { a1: me })).field, "a1");
  assert.equal((await send(own, { a1: outId })).field, "a1");
  assert.equal((await send(own, { a1: bob.id, a2: bob.id })).field, "a2");
  // Navbat bilan: xat faqat birinchisiga
  mail.length = 0;
  r = await send(own, { a1: bob.id, a2: kam.id, mode: "seq", note: "Jarima bandiga qarang" });
  assert.equal(r.status, 201);
  assert.deepEqual(mail.filter(m => m.kind === "approval").map(m => m.to), ["bobur.k@test.uz"]);
  assert.match(mail[0].subject, /Yetkazib berish shartnomasi/);
  assert.equal((await send(own, { a1: kam.id })).status, 409);                             // bitta yozuv — bitta faol kelishuv
  const ap = Number((await db.one("select id from approvals where record_id = $1 and status = 'pending'", [rec])).id);
  const act = (c, a, b = {}) => c.json(`/api/company/approvals/${ap}/${a}`, b);
  // Kamola hali navbatda emas; begona tashkilot — 404; mehmon — 401
  assert.equal((await act(kam.c, "approve")).status, 403);
  assert.equal((await act(out, "approve")).status, 404);
  assert.equal((await client().json(`/api/company/approvals/${ap}/approve`, {})).status, 401);
  // «Mendan kutilmoqda»: Boburda bor, Kamolada yo‘q
  assert.match(await (await bob.c.get("/kompaniya?b=kelishuv")).text(), /Sizdan kelishuv kutilmoqda|Tasdiqlayman/);
  assert.doesNotMatch(await (await kam.c.get("/kompaniya?b=kelishuv&kimdan=menga")).text(), /approvals\/\d+\/approve/);
  mail.length = 0;
  r = await act(bob.c, "approve", { comment: "Rozi" });
  assert.equal(r.status, 200); assert.equal(r.state, "pending");
  assert.deepEqual(mail.filter(m => m.kind === "approval").map(m => m.to), ["kamola.k@test.uz"]);
  // Egasi yozuvni o‘zgartirdi — qarorlar bekor, navbat yana Boburda
  mail.length = 0;
  r = await own.json(`/api/company/records/${rec}`, { title: "Yetkazib berish shartnomasi (2-tahrir)", party: "«Tarmoq» MChJ", amount: "16000000", currency: "UZS", due_date: iso(90) });
  assert.equal(r.status, 200);
  assert.equal((await db.one("select count(*)::int n from approval_steps where approval_id = $1 and decision = 'pending'", [ap])).n, 2);
  assert.deepEqual(mail.filter(m => m.kind === "approval").map(m => m.to), ["bobur.k@test.uz"]);
  assert.equal((await act(kam.c, "approve")).status, 403);
  assert.equal((await act(bob.c, "approve")).status, 200);
  // Rad: sabab majburiy; tashabbuskorga sabab bilan xat
  assert.equal((await act(kam.c, "reject", { comment: "  " })).field, "comment");
  mail.length = 0;
  r = await act(kam.c, "reject", { comment: "To‘lov muddati 10 kun bo‘lsin" });
  assert.equal(r.state, "rejected");
  const no = mail.find(m => m.kind === "approvalNo");
  assert.equal(no.to, "dilnoza@test.uz"); assert.match(no.text, /To‘lov muddati 10 kun/);
  assert.equal((await act(bob.c, "approve")).status, 409);                                // yakunlangan
  // Bir vaqtda: ikkalasiga xat, ikkalasi tasdiqlasa — «Tasdiqlangan»
  mail.length = 0;
  r = await send(own, { a1: bob.id, a2: kam.id, mode: "all" }); assert.equal(r.status, 201);
  assert.deepEqual(mail.filter(m => m.kind === "approval").map(m => m.to).sort(), ["bobur.k@test.uz", "kamola.k@test.uz"]);
  const ap2 = r.id;
  assert.equal((await kam.c.json(`/api/company/approvals/${ap2}/approve`, {})).state, "pending");
  mail.length = 0;
  assert.equal((await bob.c.json(`/api/company/approvals/${ap2}/approve`, {})).state, "approved");
  assert.equal(mail.find(m => m.kind === "approvalOk")?.to, "dilnoza@test.uz");
  const reg1 = await (await own.get("/kompaniya?b=shartnomalar")).text();
  assert.match(reg1, /class="tag ap-approved"/);
  const page = await (await own.get("/kompaniya?b=kelishuv&kimdan=hammasi")).text();
  assert.match(page, /To‘lov muddati 10 kun bo‘lsin/); assert.match(page, /yozuvni o‘zgartirdi/); assert.match(page, /Jarima bandiga qarang/);
  assert.ok(!/\sstyle=/.test(page));
  // Eslatma (12 soatda bir marta) va bekor qilish: faqat tashabbuskor yoki egasi
  r = await own.json("/api/company/records", { kind: "doc", title: "Ichki tartib qoidalari", category: "boshqa" });
  const doc = r.id;
  r = await own.json(`/api/company/records/${doc}/approval`, { a1: kam.id }); const ap3 = r.id;
  assert.equal((await bob.c.json(`/api/company/approvals/${ap3}/cancel`, {})).status, 403);
  mail.length = 0;
  assert.equal((await own.json(`/api/company/approvals/${ap3}/remind`, {})).status, 200);
  assert.equal(mail.filter(m => m.kind === "approval").length, 1);
  assert.equal((await own.json(`/api/company/approvals/${ap3}/remind`, {})).status, 429);
  assert.equal((await own.json(`/api/company/approvals/${ap3}/cancel`, {})).status, 200);
  assert.equal((await kam.c.json(`/api/company/approvals/${ap3}/approve`, {})).status, 409);
  // Muddat kiritilgan bo‘lmagan turdagi yozuv (muddat) kelishuvga yuborilmaydi
  r = await own.json("/api/company/records", { kind: "deadline", title: "Soliq hisoboti", due_date: iso(10), category: "boshqa" });
  assert.equal((await own.json(`/api/company/records/${r.id}/approval`, { a1: bob.id })).status, 404);
  // Obuna tugadi — qaror berib bo‘lmaydi (402); yozuv o‘chirilsa — kelishuvlar ham
  r = await own.json(`/api/company/records/${doc}/approval`, { a1: kam.id }); const ap4 = r.id;
  await db.q("update subscriptions set status = 'expired', ends_at = now() - interval '1 day' where org_id = $1", [org]);
  assert.equal((await kam.c.json(`/api/company/approvals/${ap4}/approve`, {})).status, 402);
  await db.q("update subscriptions set status = 'trial', ends_at = now() + interval '5 days' where org_id = $1", [org]);
  assert.equal((await own.json(`/api/company/records/${doc}/delete`, {})).status, 200);
  assert.equal((await db.one("select count(*)::int n from approvals where record_id = $1", [doc])).n, 0);
  // Tarix bo‘limida kelishuv amallari ko‘rinadi
  assert.match(await (await own.get("/kompaniya?b=tarix")).text(), /kelishishga yubordi/);
});

test("Hujjat tekshiruvi: narx profildan, ish paketi majburiy, rozi bo‘lgach muddat (ish kunlari), xulosa faqat yuristdan va bir marta, fuqaroga xat", opts, async () => {
  const lw = client(); await reg(lw, { name: "Tekshiruv Yurist", email: "rv.y@test.uz", role: "lawyer" });
  assert.equal((await lw.json("/api/lawyer/profile", { name: "Tekshiruv Yurist", phone: "+998 90 222 33 44", kind: "yurist", areas: ["mehnat"], formats: ["online"],
    reviewPrice: "150 000", reviewDays: "11" })).field, "reviewDays");
  assert.equal((await lw.json("/api/lawyer/profile", { name: "Tekshiruv Yurist", phone: "+998 90 222 33 44", kind: "yurist", areas: ["mehnat"], formats: ["online"],
    reviewPrice: "150 000", reviewDays: "2" })).ok, true);
  const lid = Number((await db.one("select id from lawyer_profiles where name = 'Tekshiruv Yurist'")).id);
  assert.deepEqual(await db.one("select review_price::int p, review_days d from lawyer_profiles where id = $1", [lid]), { p: 150000, d: 2 });
  await db.q("update lawyer_profiles set status = 'approved' where id = $1", [lid]);
  await db.q("update subscriptions set status = 'active', ends_at = now() + interval '30 days' where user_id = (select user_id from lawyer_profiles where id = $1)", [lid]);
  // Katalog: belgi va filtr; profil: xizmat qatori va so‘rov turi
  const cat = await (await client().get("/yuristlar?xizmat=tekshiruv")).text();
  assert.match(cat, /Tekshiruv Yurist/); assert.match(cat, /class="tag rv"/);
  const cit = client(); await reg(cit, { name: "Tekshiruv Fuqaro", email: "rv.f@test.uz" });
  const pg = await (await cit.get(`/yuristlar/y${lid}?xizmat=tekshiruv`)).text();
  assert.match(pg, /value="review" data-review checked/); assert.match(pg, /class="rvrow"/);
  const caseIn = { scenario: "ish_haqi", recipient: "court", triggerDate: "2026-09-01", evidence: [0], lang: "uz", form: { fio: "Tekshiruv Fuqaro" } };
  // Ish paketisiz — rad; brauzer yuborgan narx e’tiborga olinmaydi
  assert.equal((await cit.json("/api/consultations", { lawyer: lid, kind: "review", message: "Arizamni ko‘rib chiqing, iltimos" })).field, "shareCase");
  let r = await cit.json("/api/consultations", { lawyer: lid, kind: "review", shareCase: true, case: caseIn, price: 1, offer_price: 1 });
  assert.equal(r.status, 201); const id = r.id;
  let c = await db.one("select kind, status, offer_price::int p, review_days, review_due from consultations where id = $1", [id]);
  assert.deepEqual(c, { kind: "review", status: "offered", p: 150000, review_days: 2, review_due: null });
  // Yurist narxni o‘zgartira olmaydi; «bajarildi» — faqat xulosa bilan
  assert.equal((await lw.json(`/api/consultations/${id}/offer`, { price: 999 })).status, 409);
  assert.equal((await lw.json(`/api/consultations/${id}/verdict`, { verdict: "ok", summary: "Hammasi joyida, topshiravering mumkin." })).status, 409);
  assert.match(await (await cit.get(`/hisob/ish/${id}`)).text(), /id="xulosa"[\s\S]*\/api\/consultations\/\d+\/agree/);
  assert.equal((await cit.json(`/api/consultations/${id}/agree`, {})).status, 200);
  c = await db.one("select status, review_due::text due from consultations where id = $1", [id]);
  assert.equal(c.status, "agreed"); assert.match(c.due, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(new Date(c.due) > new Date(iso(0)));
  assert.equal((await db.one("select amount::int a from payments where consultation_id = $1 and kind = 'commission'", [id])).a, 15000);
  assert.equal((await lw.json(`/api/consultations/${id}/complete`, {})).status, 409);
  // Forma faqat yuristda; fuqaro va begona xulosa yoza olmaydi
  assert.match(await (await lw.get(`/hisob/ish/${id}`)).text(), /data-api="\/api\/consultations\/\d+\/verdict"/);
  assert.doesNotMatch(await (await cit.get(`/hisob/ish/${id}`)).text(), /\/verdict"/);
  const good = { verdict: "fix", summary: "Ariza asosan to‘g‘ri, lekin sudga topshirishdan oldin ikki joyini tuzating.",
    items: [{ where: "Talab qismi", issue: "Summa raqam va so‘z bilan farq qiladi", fix: "9 000 000 so‘m deb yozing" }, {}] };
  assert.equal((await cit.json(`/api/consultations/${id}/verdict`, good)).status, 403);
  const other = client(); await reg(other, { name: "Begona Tekshiruv", email: "rv.b@test.uz" });
  assert.equal((await other.json(`/api/consultations/${id}/verdict`, good)).status, 404);
  assert.equal((await lw.json(`/api/consultations/${id}/verdict`, { ...good, items: [] })).field, "items[0][issue]");
  mail.length = 0;
  assert.equal((await lw.json(`/api/consultations/${id}/verdict`, good)).status, 200);
  assert.equal((await lw.json(`/api/consultations/${id}/verdict`, good)).status, 409);                    // bir marta
  assert.equal((await db.one("select status from consultations where id = $1", [id])).status, "completed");
  const m = mail.find(x => x.kind === "reviewDone");
  assert.equal(m.to, "rv.f@test.uz"); assert.doesNotMatch(m.text, /Summa raqam/);                         // xatda xulosa matni yo‘q
  const page = await (await cit.get(`/hisob/ish/${id}`)).text();
  assert.match(page, /Tuzatish kerak/); assert.match(page, /Summa raqam va so‘z bilan farq qiladi/); assert.match(page, /9 000 000 so‘m deb yozing/);
  assert.ok(!/\sstyle=/.test(page));
  assert.match(await (await cit.get("/hisob")).text(), /Xulosani o‘qish/);
  // Xizmat o‘chirilsa — yangi so‘rov rad etiladi
  assert.equal((await lw.json("/api/lawyer/profile", { name: "Tekshiruv Yurist", phone: "+998 90 222 33 44", kind: "yurist", areas: ["mehnat"], formats: ["online"], reviewPrice: "" })).ok, true);
  assert.equal((await cit.json("/api/consultations", { lawyer: lid, kind: "review", shareCase: true, case: caseIn })).status, 409);
});

test("Yurist hisobi: rekvizitsiz — yo‘q; faqat kelishilgan ishda; «To‘ladim» → tasdiq / «Pul tushmadi»; faqat ikki tomon; PDF; xatlar", opts, async () => {
  const lw = client(); await reg(lw, { name: "Hisob Yurist", email: "inv.y@test.uz", role: "lawyer" });
  const lid = Number((await db.one("select id from lawyer_profiles where name = 'Hisob Yurist'")).id);
  await db.q("update lawyer_profiles set status = 'approved', phone = '+998 90 333 44 55' where id = $1", [lid]);
  const cit = client(); await reg(cit, { name: "Hisob Fuqaro", email: "inv.f@test.uz" });
  const cid = Number((await db.one("select id from users where email = 'inv.f@test.uz'")).id);
  const con = Number((await db.one("insert into consultations(lawyer_id, citizen_id, message, status, scenario, offer_price) values ($1, $2, 'Yordam kerak', 'offered', 'ish_haqi', 500000) returning id", [lid, cid])).id);
  const inv = { title: "Sudda vakillik", items: [{ name: "Da’vo arizasi", qty: "1", price: "300 000" }, { name: "Majlisda ishtirok", qty: "2", price: "250000" }], total: 1, due_date: iso(10) };
  const send = b => lw.json(`/api/consultations/${con}/invoice`, b);
  assert.equal((await send(inv)).status, 409);                                         // kelishuv hali yo‘q
  await db.q("update consultations set status = 'agreed' where id = $1", [con]);
  let r = await send(inv); assert.equal(r.status, 409); assert.match(r.error, /rekvizit/);   // rekvizitsiz
  assert.match(await (await lw.get(`/hisob/ish/${con}`)).text(), /\/hisob\/profil#tolov/);
  // Rekvizitlar: begona domen — rad; to‘g‘risi saqlanadi, katalogda ko‘rinmaydi
  const prof = { name: "Hisob Yurist", phone: "+998 90 333 44 55", kind: "yurist", areas: ["mehnat"], formats: ["online"] };
  assert.equal((await lw.json("/api/lawyer/profile", { ...prof, payPayme: "https://payme.uz.evil.com/pay" })).field, "payPayme");
  assert.equal((await lw.json("/api/lawyer/profile", { ...prof, payPayme: "https://payme.uz/fallback/merchant/?id=abc", payHolder: "YaTT Hisob Yurist", payAccount: "20208000123456789012", payMfo: "00440" })).ok, true);
  await db.q("update subscriptions set status = 'active', ends_at = now() + interval '30 days' where user_id = (select user_id from lawyer_profiles where id = $1)", [lid]);
  await db.q("update lawyer_profiles set status = 'approved' where id = $1", [lid]);
  assert.doesNotMatch(await (await client().get(`/yuristlar/y${lid}`)).text(), /20208000123456789012/);
  // Fuqaro hisob yubora olmaydi; yurist yuboradi — summa serverda, fuqaroga xat
  assert.equal((await cit.json(`/api/consultations/${con}/invoice`, inv)).status, 403);
  mail.length = 0;
  r = await send(inv); assert.equal(r.status, 201); const id = r.id;
  const row = await db.one("select number, amount::int a, status, payout->>'account' acc from invoices where id = $1", [id]);
  assert.deepEqual(row, { number: `${con}-1`, a: 800000, status: "sent", acc: "20208000123456789012" });
  const m1 = mail.find(x => x.kind === "invoice"); assert.equal(m1.to, "inv.f@test.uz"); assert.match(m1.subject, /800 000/);
  // Fuqaro sahifasi: Payme havolasi (yangi oynada), bank rekviziti, «To‘ladim»
  const page = await (await cit.get(`/hisob/ish/${con}`)).text();
  assert.match(page, /href="https:\/\/payme\.uz\/fallback\/merchant\/\?id=abc" target="_blank" rel="noopener noreferrer nofollow"/);
  assert.match(page, /20208000123456789012/); assert.match(page, /\/api\/invoices\/\d+\/claim/); assert.ok(!/\sstyle=/.test(page));
  assert.match(await (await cit.get("/hisob")).text(), /to‘lanmagan hisob: 1/);
  // Begona — 404 (hisob borligi ham aytilmaydi), mehmon — 401; yurist «To‘ladim» deya olmaydi
  const other = client(); await reg(other, { name: "Begona Hisob", email: "inv.b@test.uz" });
  assert.equal((await other.json(`/api/invoices/${id}/claim`, { method: "payme" })).status, 404);
  assert.equal((await client().json(`/api/invoices/${id}/claim`, { method: "payme" })).status, 401);
  assert.equal((await lw.json(`/api/invoices/${id}/claim`, { method: "payme" })).status, 403);
  assert.equal((await other.get(`/hisob/hisobvaraq/${id}/pdf`)).status, 404);
  // To‘ladim → yuristga xat → «Pul tushmadi» (sabab majburiy) → fuqaroga xat → yana To‘ladim → tasdiq
  assert.equal((await cit.json(`/api/invoices/${id}/claim`, {})).field, "method");
  mail.length = 0;
  assert.equal((await cit.json(`/api/invoices/${id}/claim`, { method: "payme", note: "chek 4411" })).state, "claimed");
  assert.equal(mail.find(x => x.kind === "invoiceClaim")?.to, "inv.y@test.uz");
  assert.match(await (await lw.get(`/hisob/ish/${con}`)).text(), /chek 4411/);
  assert.equal((await cit.json(`/api/invoices/${id}/claim`, { method: "payme" })).status, 409);
  assert.equal((await lw.json(`/api/invoices/${id}/reject`, { note: " " })).field, "note");
  mail.length = 0;
  assert.equal((await lw.json(`/api/invoices/${id}/reject`, { note: "Hisobga tushmadi, chekni yuboring" })).state, "sent");
  assert.match(mail.find(x => x.kind === "invoiceReject").text, /chekni yuboring/);
  assert.match(await (await cit.get(`/hisob/ish/${con}`)).text(), /Yurist to‘lovni topmadi: Hisobga tushmadi/);
  assert.equal((await cit.json(`/api/invoices/${id}/claim`, { method: "bank" })).state, "claimed");
  assert.equal((await cit.json(`/api/invoices/${id}/confirm`, {})).status, 403);
  mail.length = 0;
  assert.equal((await lw.json(`/api/invoices/${id}/confirm`, {})).state, "paid");
  assert.equal(mail.find(x => x.kind === "invoicePaid")?.to, "inv.f@test.uz");
  assert.equal((await lw.json(`/api/invoices/${id}/cancel`, {})).status, 409);               // to‘langanini bekor qilib bo‘lmaydi
  const pdf = await cit.get(`/hisob/hisobvaraq/${id}/pdf`);
  assert.equal(pdf.status, 200); assert.equal(pdf.headers.get("content-type"), "application/pdf");
  assert.equal((await db.one("select method, status from invoices where id = $1", [id])).method, "bank");
  // Ikkinchi hisob: naqd olindi (yurist o‘zi tasdiqlaydi); uchinchisi bekor; audit
  r = await send({ title: "Maslahat", items: [{ name: "Konsultatsiya", price: "100000" }] });
  assert.equal(r.status, 201); assert.equal((await db.one("select number from invoices where id = $1", [r.id])).number, `${con}-2`);
  assert.equal((await lw.json(`/api/invoices/${r.id}/confirm`, {})).state, "paid");
  assert.equal((await db.one("select method from invoices where id = $1", [r.id])).method, "cash");
  r = await send({ title: "Qo‘shimcha", items: [{ name: "Nusxa", price: "5000" }] });
  assert.equal((await lw.json(`/api/invoices/${r.id}/cancel`, {})).state, "cancelled");
  assert.equal((await cit.json(`/api/invoices/${r.id}/claim`, { method: "cash" })).status, 409);
  assert.equal((await db.one("select count(*)::int n from audit_log where action like 'invoice.%' and target like 'invoice:%'")).n >= 8, true);
  assert.doesNotMatch(await (await cit.get("/hisob")).text(), /to‘lanmagan hisob/);
});

test("Ctrl+K qidiruv: faqat o‘zi ishtirok etgan ishlar va o‘z tashkiloti yozuvlari; mehmonga shaxsiy hech narsa yo‘q", opts, async () => {
  const lw = client(); await reg(lw, { name: "Qidiruv Yurist", email: "sr.y@test.uz", role: "lawyer" });
  const lid = Number((await db.one("select id from lawyer_profiles where name = 'Qidiruv Yurist'")).id);
  const cit = client(); await reg(cit, { name: "Qidiruv Fuqaro", email: "sr.f@test.uz" });
  const cid = Number((await db.one("select id from users where email = 'sr.f@test.uz'")).id);
  const con = Number((await db.one("insert into consultations(lawyer_id, citizen_id, message, status, scenario) values ($1, $2, 'x', 'requested', 'aliment') returning id", [lid, cid])).id);
  const find = async (c, q) => (await c.json("/api/search", { q })).items;
  assert.equal((await cit.get("/api/search?q=aliment")).status, 404);                          // so‘z URL’da yuborilmaydi (proksi logi)
  assert.ok((await find(cit, "Qidiruv Yurist")).some(i => i.kind === "case" && i.href === `/hisob/ish/${con}`));
  assert.ok((await find(lw, "aliment")).some(i => i.kind === "case" && i.href === `/hisob/ish/${con}`));
  assert.ok((await find(lw, String(con))).some(i => i.href === `/hisob/ish/${con}`));
  const other = client(); await reg(other, { name: "Begona Qidiruv", email: "sr.b@test.uz" });
  assert.ok(!(await find(other, "Qidiruv")).some(i => i.kind === "case"));
  assert.ok(!(await find(client(), "Qidiruv")).some(i => i.kind === "case"));
  // Tashkilot yozuvlari — faqat o‘z tashkiloti
  const own = client(); await reg(own, { name: "Qidiruv Firma", email: "sr.o@test.uz", role: "org", orgName: "«Qidiruv» MChJ" });
  assert.equal((await own.json("/api/company/records", { kind: "contract", title: "Ijara shartnomasi Chilonzor", party: "«Sky» MChJ", number: "IJ-7" })).status, 201);
  const recs = (await find(own, "IJ-7")).filter(i => i.kind === "record");
  assert.equal(recs.length, 1); assert.match(recs[0].href, /^\/kompaniya\?b=shartnomalar&holat=all&q=/);
  const out = client(); await reg(out, { name: "Begona Firma2", email: "sr.o2@test.uz", role: "org", orgName: "«Boshqa» MChJ" });
  assert.ok(!(await find(out, "IJ-7")).some(i => i.kind === "record"));
  assert.ok(!(await find(own, "%")).some(i => i.kind === "record"));                          // LIKE belgilari ekranlanadi
});

test("Bildirishnomalar: xat bilan birga yoziladi, sahifa ochilganda o‘qiladi, faqat egasiga; Telegram — bir martalik havola, faqat sarlavha va havola", opts, async () => {
  const { useTestTelegram, linkChat, unlinkChat } = await import("../server/notify.js");
  const tg = []; useTestTelegram(tg);
  const lw = client(); await reg(lw, { name: "Xabar Yurist", email: "nt.y@test.uz", role: "lawyer" });
  const lid = Number((await db.one("select id from lawyer_profiles where name = 'Xabar Yurist'")).id);
  const cit = client(); await reg(cit, { name: "Xabar Fuqaro", email: "nt.f@test.uz" });
  const cid = Number((await db.one("select id from users where email = 'nt.f@test.uz'")).id);
  const con = Number((await db.one("insert into consultations(lawyer_id, citizen_id, message, status, scenario) values ($1, $2, 'x', 'requested', 'aliment') returning id", [lid, cid])).id);
  const wait = async fn => { for (let i = 0; i < 40; i++){ const v = await fn(); if (v) return v; await new Promise(r => setTimeout(r, 25)); } return fn(); };
  const count = async c => (await (await c.get("/api/notifications?faqat=son")).json()).unread;
  assert.equal((await client().get("/api/notifications")).status, 401);
  assert.equal((await cit.json(`/api/consultations/${con}/message`, { body: "Maxfiy matn: pasport AA1234567" })).status, 201);
  assert.equal(await wait(async () => (await count(lw)) === 1), true);
  const list = await (await lw.get("/api/notifications")).json();
  assert.match(list.items[0].title, new RegExp(`Ish №${con}`)); assert.equal(list.items[0].link, `/hisob/ish/${con}#xabarlar`);
  assert.doesNotMatch(JSON.stringify(list), /pasport/);                                             // xabar matni saqlanmaydi
  assert.equal(await count(cit), 0);                                                                 // yuboruvchiga emas
  // Begona bildirishnomani o‘qilgan qila olmaydi; ish sahifasi ochilganda o‘qiladi
  assert.equal((await cit.json("/api/notifications/read", { id: list.items[0].id })).status, 404);
  assert.equal((await lw.get(`/hisob/ish/${con}`)).status, 200);
  assert.equal(await wait(async () => (await count(lw)) === 0), true);
  const page = await (await lw.get("/bildirishnomalar")).text();
  assert.match(page, new RegExp(`Ish №${con}`)); assert.ok(!/\sstyle=/.test(page));
  // Telegram: bot nomisiz — 503; nom bilan — bir martalik havola
  const old = process.env.TELEGRAM_BOT_USERNAME;
  delete process.env.TELEGRAM_BOT_USERNAME;
  assert.equal((await lw.json("/api/telegram/link", {})).status, 503);
  process.env.TELEGRAM_BOT_USERNAME = "huquqyol_test_bot";
  const r = await lw.json("/api/telegram/link", {});
  const key = /^https:\/\/t\.me\/huquqyol_test_bot\?start=([A-Za-z0-9_-]{30,64})$/.exec(r.url)?.[1];
  assert.ok(key, r.url);
  assert.deepEqual(await linkChat(key, 777001), { ok: true, name: "Xabar Yurist" });
  assert.equal((await linkChat(key, 777002)).ok, false);                                             // bir marta
  assert.match(await (await lw.get("/bildirishnomalar")).text(), /Telegram ulangan/);
  await db.q("update consultations set msg_notified_at = null where id = $1", [con]);
  tg.length = 0;
  await cit.json(`/api/consultations/${con}/message`, { body: "Ikkinchi maxfiy matn" });
  const m = await wait(async () => tg.find(x => x.chatId === "777001"));
  assert.ok(m); assert.match(m.text, new RegExp(`Ish №${con}`)); assert.match(m.text, new RegExp(`/hisob/ish/${con}#xabarlar`));
  assert.doesNotMatch(m.text, /maxfiy matn/i);                                                       // faqat sarlavha va havola
  // Hammasini o‘qish, uzish (sayt va /stop)
  assert.equal((await lw.json("/api/notifications/read", {})).unread, 0);
  assert.equal((await lw.json("/api/telegram/unlink", {})).status, 200);
  assert.equal((await db.one("select tg_chat_id from users where email = 'nt.y@test.uz'")).tg_chat_id, null);
  const key2 = /start=(.+)$/.exec((await lw.json("/api/telegram/link", {})).url)[1];
  await linkChat(key2, 777003);
  assert.equal(await unlinkChat(777003), 1);
  if (old === undefined) delete process.env.TELEGRAM_BOT_USERNAME; else process.env.TELEGRAM_BOT_USERNAME = old;
  useTestTelegram(null);
});

test("Shartnomalar arxivi: PDF matnidan maydonlar, saqlanganda fayl biriktiriladi, faqat o‘z tashkiloti yuklab oladi, arxiv matni qidiruvda, skaner OCR", opts, async () => {
  const { readFileSync } = await import("node:fs");
  const own = client(); await reg(own, { name: "Arxiv Egasi", email: "arc.o@test.uz", role: "org", orgName: "«Bog‘ bo‘yi» MChJ" });
  const out = client(); await reg(out, { name: "Begona Arxiv", email: "arc.b@test.uz", role: "org", orgName: "«Boshqa» MChJ" });
  const pdf = "data:application/pdf;base64," + Buffer.from("%PDF-1.4\n" + "%".repeat(300)).toString("base64");
  const text = `MAHSULOT YETKAZIB BERISH SHARTNOMASI № YB-14/2026\nToshkent sh. 15.03.2026\n«Bog‘ bo‘yi» MChJ va «Tarmoq Savdo» MChJ STIR 305123456\nShartnoma summasi 48 500 000 so‘m.\nShartnoma 31.12.2030 yilgacha amal qiladi. Maxsus band: penya 0,1 foiz.`;
  assert.equal((await client().json("/api/company/scan", { file: pdf, text })).status, 401);
  let r = await own.json("/api/company/scan", { name: "yetkazib-berish.pdf", file: pdf, text });
  assert.equal(r.status, 201); assert.equal(r.engine, "pdf");
  assert.equal(r.fields.party, "«Tarmoq Savdo» MChJ"); assert.equal(r.fields.number, "YB-14/2026"); assert.equal(r.fields.due_date, "2030-12-31");
  const fileId = r.id;
  assert.equal((await own.get(`/kompaniya/fayl/${fileId}`)).status, 404);                          // biriktirilmagan — hali arxivda emas
  // Begona tashkilot bu faylni o‘z yozuviga ulay olmaydi
  r = await out.json("/api/company/records", { kind: "contract", title: "O‘g‘irlik urinish", party: "X MChJ", file_id: fileId });
  assert.equal(r.status, 201);
  assert.equal((await db.one("select record_id from org_files where id = $1", [fileId])).record_id, null);
  // Egasi saqlaydi — fayl yozuvga
  r = await own.json("/api/company/records", { kind: "contract", title: "Mahsulot yetkazib berish shartnomasi", party: "«Tarmoq Savdo» MChJ", number: "YB-14/2026", amount: "48500000", currency: "UZS", due_date: "2030-12-31", file_id: fileId });
  assert.equal(r.status, 201); const rec = r.id;
  assert.equal(Number((await db.one("select record_id from org_files where id = $1", [fileId])).record_id), rec);
  const dl = await own.get(`/kompaniya/fayl/${fileId}`);
  assert.equal(dl.status, 200); assert.equal(dl.headers.get("content-type"), "application/pdf");
  assert.match(dl.headers.get("content-disposition"), /^attachment; filename="yetkazib-berish\.pdf"/);
  assert.equal(dl.headers.get("x-content-type-options"), "nosniff"); assert.match(dl.headers.get("content-security-policy"), /sandbox/);
  assert.ok(Buffer.from(await dl.arrayBuffer()).subarray(0, 5).equals(Buffer.from("%PDF-")));
  assert.equal((await out.get(`/kompaniya/fayl/${fileId}`)).status, 404);
  assert.notEqual((await client().get(`/kompaniya/fayl/${fileId}`)).status, 200);
  // Arxiv matni qidiruvda: reestr va Ctrl+K («penya» faqat fayl matnida)
  assert.match(await (await own.get("/kompaniya?b=shartnomalar&holat=all&q=penya")).text(), /Mahsulot yetkazib berish shartnomasi/);
  assert.ok((await own.json("/api/search", { q: "penya" })).items.some(i => i.kind === "record"));
  assert.ok(!(await out.json("/api/search", { q: "penya" })).items.some(i => i.kind === "record"));
  // Tahrir sahifasida fayllar ro‘yxati; reestrda 📎
  const ed = await (await own.get(`/kompaniya?b=shartnomalar&id=${rec}`)).text();
  assert.match(ed, new RegExp(`/kompaniya/fayl/${fileId}`)); assert.match(ed, /data-scan data-record=/); assert.ok(!/\sstyle=/.test(ed));
  assert.match(await (await own.get("/kompaniya?b=shartnomalar")).text(), /📎 1 ta fayl/);
  // Mavjud yozuvga skaner (haqiqiy OCR, rasm) — biriktiriladi; begona yozuvga — 404
  const jpg = "data:image/jpeg;base64," + readFileSync(new globalThis.URL("./fixtures/yhxx-qaror-foto.jpg", import.meta.url)).toString("base64");
  r = await own.json("/api/company/scan", { name: "skan.jpg", file: jpg, record: rec });
  assert.equal(r.status, 201); assert.equal(r.engine, "ocr"); assert.ok(r.excerpt.length > 20);
  assert.equal((await out.json("/api/company/scan", { name: "x.pdf", file: pdf, text, record: rec })).status, 404);
  assert.equal((await db.one("select count(*)::int n from org_files where record_id = $1", [rec])).n, 2);
  // O‘chirish: begona — 404; egasi — o‘chadi; yozuv o‘chsa — fayllar ham
  assert.equal((await out.json(`/api/company/files/${fileId}/delete`, {})).status, 404);
  assert.equal((await own.json(`/api/company/files/${fileId}/delete`, {})).status, 200);
  assert.equal((await own.json(`/api/company/records/${rec}/delete`, {})).status, 200);
  assert.equal((await db.one("select count(*)::int n from org_files where record_id = $1", [rec])).n, 0);
  // Biriktirilmagan fayllar 1 kundan keyin tozalanadi (jobs)
  r = await own.json("/api/company/scan", { name: "eski.pdf", file: pdf, text });
  await db.q("update org_files set created_at = now() - interval '2 days' where id = $1", [r.id]);
  const { runJobs } = await import("../server/jobs.js");
  await runJobs();
  assert.equal((await db.one("select count(*)::int n from org_files where id = $1", [r.id])).n, 0);
});
