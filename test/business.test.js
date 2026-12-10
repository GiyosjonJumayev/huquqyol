import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "hy-biz-"));
process.env.LAWYER_APPS_FILE = join(dir, "apps.jsonl");
const { app } = await import("../server/index.js");
const { LAWYERS, filterLawyers, PLANS } = await import("../server/business.js");
const { documentModel, customModel, toDocx, toPdf } = await import("../server/documents.js");

let server, base;
before(() => new Promise(r => { server = app.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); }); }));
after(() => server.close());
const get = (p, lang = "uz") => fetch(base + p, { headers:{ Cookie:`hy_lang=${lang}` } });
const post = (p, b) => fetch(base + p, { method:"POST", headers:{ "Content-Type":"application/json" }, body: JSON.stringify(b) });

test("Namuna profillar aniq belgilangan: haqiqiy telefon va e-pochta yo‘q", () => {
  assert.ok(LAWYERS.length >= 6);
  for (const l of LAWYERS){
    assert.equal(l.demo, true, l.id);
    assert.match(l.contacts.phone, /^\+998 00 /, l.id);                 // «00» — mavjud bo‘lmagan operator kodi
    assert.match(l.contacts.email, /@example\.com$/, l.id);
    assert.equal(l.license.verified, false, l.id);
    assert.ok(l.services.length && l.services.every(s => Number.isInteger(s.price) && s.price >= 0), l.id);
  }
});

test("Katalog filtri: soha, hudud, shakl; Pro profillar yuqorida", () => {
  assert.ok(filterLawyers({ soha:"mehnat" }).every(l => l.areas.includes("mehnat")));
  assert.ok(filterLawyers({ hudud:"Toshkent shahri", shakl:"online" }).every(l => l.region === "Toshkent shahri" && l.formats.includes("online")));
  const all = filterLawyers({});
  const firstFree = all.findIndex(l => l.plan === "free");
  assert.ok(all.slice(firstFree).every(l => l.plan === "free"));
  assert.equal(PLANS.length, 5);                     // fuqaro, Yurist Pro, Firma, Kompaniya, Tashkilot
});

test("Sahifalar uch tilda: tariflar, katalog, profil; inline skript va style yo‘q", async () => {
  for (const lang of ["uz", "cyr", "ru"]){
    for (const p of ["/tariflar", "/yuristlar", "/yuristlar?soha=oila&shakl=online", "/yuristlar/namuna-1"]){
      const r = await get(p, lang), html = await r.text();
      assert.equal(r.status, 200, `${lang} ${p}`);
      assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), `${p}: inline skript`);
      assert.ok(!/\sstyle=/i.test(html), `${p}: style atributi`);
      if (lang === "ru") assert.ok(!/[a-z]{4,}/i.test(html.replace(/<[^>]+>/g, " ").replace(/HuquqYo‘l|Ctrl|Pro|Payme|Click|example\.com|namuna\d|lex\.uz|UZ|RU|EN|my\.sud\.uz|O‘zb|Ўзб|DOCX|PDF|JSON|JavaScript|Telegram|Excel|DEMO|Mizon|murojaat\.gov\.uz|pm\.gov\.uz|yurxizmat\.uz/g, "")), `${p}: ruscha sahifada lotin matn`);
    }
  }
  const t = await (await get("/yuristlar")).text();
  assert.equal((t.match(/<span class="tag demo">DEMO — namuna profil<\/span>/g) || []).length, LAWYERS.filter(l => l.demo).length);
  assert.match(t, /profillar namuna, haqiqiy yuristlar emas/);
  const prof = await (await get("/yuristlar/namuna-1")).text();
  assert.match(prof, /haqiqiy yurist emas/);
  assert.match(prof, /\+998 00 000 00 01/);
  assert.ok(!/href="tel:/.test(prof), "namuna profilda qo‘ng‘iroq havolasi bo‘lmaydi");
  assert.equal((await get("/yuristlar/yoq-profil")).status, 404);
  const plans = await (await get("/tariflar")).text();
  for (const s of ["Mijozlar va ishlar kartotekasi", "Barcha muddatlar bitta kalendarda", "O‘z blankasi", "Katalogda profil", "Tashkilot hujjatlari kutubxonasi"]) assert.ok(plans.includes(s), s);
  const kab = await fetch(base + "/kabinet", { redirect: "manual" });       // kirmagan foydalanuvchi — kirish sahifasiga (server/access.js)
  assert.equal(kab.status, 303);
  assert.equal(kab.headers.get("location"), "/kirish?next=%2Fkabinet");
});

test("Holatdan katalogga: ?holat= sohani tanlaydi", async () => {
  const html = await (await get("/yuristlar?holat=ish_haqi")).text();
  assert.match(html, /<option value="mehnat" selected>/);
  assert.match(html, /Holatingiz: Ish haqi/);
});

test("«Yurist bo‘lish» arizasi: faqat kirgan fuqaro; rozilik, telefon va e-pochta tekshiriladi", async () => {
  const { vLawyerApply, saveApplication } = await import("../server/business.js");
  const ok = { name:"Test Yurist", phone:"+998 90 123 45 67", email:"t@example.com", kind:"advokat", areas:["mehnat", "yoq-soha"], region:"Toshkent shahri", formats:["online"], consent:true };
  assert.equal((await post("/api/lawyers/apply", ok)).status, 401);                // hisobsiz ariza yo‘q (server/access.js)
  assert.throws(() => vLawyerApply({ ...ok, consent:false }));
  assert.throws(() => vLawyerApply({ ...ok, phone:"abc" }));
  assert.throws(() => vLawyerApply({ ...ok, email:"yomon" }));
  const v = vLawyerApply(ok);
  assert.deepEqual(v.areas, ["mehnat"]);                                         // noma’lum soha tashlanadi
  saveApplication(v);
  assert.ok(existsSync(process.env.LAWYER_APPS_FILE));
  const rec = JSON.parse(readFileSync(process.env.LAWYER_APPS_FILE, "utf8").trim().split("\n").at(-1));
  assert.equal(rec.status, "pending");
});

test("Blanka: hujjat tepasida rekvizitlar; o‘z shabloni DOCX va PDF", async () => {
  const m = documentModel({ scenario:"qarz", recipient:"court", form:{}, triggerDate:"2026-09-01", letterhead:["«Adolat» advokatlik byurosi", "Toshkent sh., 1-uy"] });
  assert.equal(m.blocks[0].t, "head");
  assert.equal(m.blocks[0].lines[0][0].v, "«Adolat» advokatlik byurosi");
  assert.equal(m.blocks[1].t, "addr");
  const c = customModel({ title:"ADVOKAT SO‘ROVI", text:"Birinchi xatboshi.\n\nIkkinchi\nxatboshi.", letterhead:["Byuro"] });
  assert.deepEqual(c.blocks.map(b => b.t), ["head", "title", "p", "p", "sign"]);
  assert.equal(c.blocks[3].parts[0].v, "Ikkinchi xatboshi.");
  assert.equal((await toDocx(c)).subarray(0, 2).toString(), "PK");
  assert.equal((await toPdf(c)).subarray(0, 5).toString(), "%PDF-");
  // API: blanka bilan hujjat va o‘z shabloni
  const r = await post("/api/document/preview", { scenario:"qarz", recipient:"court", letterhead:["Byuro", "", "x".repeat(300)] });
  const pm = await r.json();
  assert.equal(pm.blocks[0].t, "head");
  assert.equal(pm.blocks[0].lines.length, 2);
  assert.equal(pm.blocks[0].lines[1][0].v.length, 120);
  const d = await post("/api/custom/pdf", { title:"Xat", text:"Matn", letterhead:["Byuro"] });
  assert.equal(d.status, 200);
  assert.equal(Buffer.from(await d.arrayBuffer()).subarray(0, 5).toString(), "%PDF-");
  assert.equal((await post("/api/custom/docx", { title:"Xat", text:"" })).status, 400);
  assert.equal((await post("/api/custom/exe", { text:"Matn" })).status, 404);
});

test("Navbar: barcha sahifalarda bir xil; faol bo‘lim, til, hisob; mobil menyu; /api/me", async () => {
  const { siteNav, acctHTML } = await import("../public/shared.js");
  const { makeT } = await import("../public/i18n.js");
  for (const [p, cur] of [["/", null], ["/yuristlar", "/yuristlar"], ["/tariflar", "/tariflar"], ["/statistika", null], ["/maxfiylik", null]]){
    const html = await (await get(p)).text();
    assert.match(html, /<header class="nav"/, p);
    assert.match(html, /class="navdd navmenu"/, p);                                 // mobil menyu
    assert.match(html, /href="\/kirish"/, p);
    if (cur) assert.match(html, new RegExp(`class="navlink" href="${cur}" data-nav="${cur}" aria-current="page"`), p);
    assert.match(html, /<a class="navlink" href="\/kabinet" data-nav="\/kabinet" hidden>/, p);               // mehmon uchun «Kabinet» yashirin
    assert.ok(!/\sstyle=/.test(html.replace(/<svg[\s\S]*?<\/svg>/g, "")), p);
  }
  const home = await (await get("/")).text();
  assert.equal((home.match(/id="a11yBtn"/g) || []).length, 1);
  assert.match(home, /<button type="button" class="navlink" data-go="1">/);         // SPA: «Ariza tayyorlash» — qayta yuklamasdan
  assert.match(home, /data-lang="uz" aria-pressed="true"/);
  assert.match(await (await get("/", "ru")).text(), /Написать заявление/);
  const me = await get("/api/me");
  assert.equal(me.headers.get("cache-control"), "private, no-store");
  assert.deepEqual(await me.json(), { user: null, nav: ["/", "/yuristlar", "/tariflar"] });
  // Kirgan foydalanuvchi: avatar tugmasi va menyu; admin uchun «Admin panel», «Hisobim» yo‘q (rollar — server/access.js)
  const { navFor } = await import("../server/access.js");
  const t = makeT("uz");
  const a = acctHTML({ name: "Giyosjon Jumayev", role: "admin" }, t, { nav: navFor("admin") });
  assert.match(a, /href="\/admin"/);
  assert.ok(!/href="\/hisob"/.test(a));
  assert.match(a, /<button class="btn danger logoutbtn" type="button" data-logout>/);
  assert.match(a, /<span class="av" aria-hidden="true">GJ<\/span>/);
  assert.match(siteNav({ lang: "cyr", t: makeT("cyr"), path: "/tariflar" }), /Тарифлар/);
});

test("Shrift shkalasi: server sahifalari bosh sahifa klasslari (.big, .how) bilan to‘qnashmaydi; sarlavha — reja sahifasidagi kabi", async () => {
  for (const p of ["/kabinet", "/yuristlar/namuna-1", "/tariflar", "/kirish"]){
    const html = await (await get(p)).text();
    assert.ok(!/class="[^"]*\b(big|how)\b[^"]*"/.test(html.replace(/class="ava big[^"]*"/g, "")), p);   // .big — 54px raqam, .how — bosh sahifa kartalari
  }
  const css = readFileSync(new URL("../public/app.css", import.meta.url), "utf8");
  assert.match(css, /\.biz h1,\.stats h1\{font-size:calc\(clamp\(26px,4\.5vw,36px\) \* var\(--fs\)\)/);
  assert.match(css, /\.case-head h1,\.case-head h2\{font-family:var\(--f-display\);font-size:calc\(clamp\(26px,4\.5vw,36px\) \* var\(--fs\)\)/);
});

test("DEMO belgisi: namuna profil — katalog kartasida va profilda, aloqa «namuna — ishlamaydi»; haqiqiy profilda yo‘q", async () => {
  const { lawyersPage, lawyerPage } = await import("../server/business.js");
  const prof = await (await get("/yuristlar/namuna-1")).text();
  assert.match(prof, /<h1>[^<]+<span class="tag demo">DEMO — namuna profil<\/span>/);
  assert.equal((prof.match(/<span class="fakec">namuna — ishlamaydi<\/span>/g) || []).length, 2);     // telefon va e-pochta
  assert.ok(!/href="(tel:|mailto:|https:\/\/t\.me\/)/.test(prof.split('<main id="main">')[1].split("</main>")[0]));   // footer’dagi bot havolasi hisobga olinmaydi
  assert.match(prof, /Namuna profilga so‘rov yuborib bo‘lmaydi/);
  const ru = await (await get("/yuristlar/namuna-1", "ru")).text();
  assert.match(ru, /DEMO — образец профиля/);
  assert.match(ru, /образец — не работает/);
  // Haqiqiy (bazadan tasdiqlangan) profil: belgi yo‘q, aloqa — havola
  const real = { ...LAWYERS[0], id: "y77", dbId: 77, demo: false, userId: 5, contacts: { phone: "+998 90 123 45 67", email: "yurist@misol.uz", telegram: "yurist_test" } };
  const args = { lang: "uz", cssHref: "/app.css", accHref: "", extra: [real] };
  const cat = lawyersPage({ ...args, query: {} });
  assert.match(cat, /<article class="lawyer" aria-labelledby="lw_y77">/);
  assert.ok(!/lw_y77"><a[^>]*>[^<]*<\/a> <span class="tag demo">/.test(cat));
  const rp = lawyerPage({ ...args, id: "y77", user: null });
  assert.ok(!/DEMO|fakec|tag demo/.test(rp));
  assert.match(rp, /href="tel:\+998901234567"/);
  assert.match(rp, /href="mailto:yurist@misol\.uz"/);
});

test("Telegram bot havolasi: @nom, t.me/nom, to‘liq URL qabul qilinadi; noto‘g‘ri qiymatda standart bot", async () => {
  const { botUrlOf, botHref, siteFooter } = await import("../public/shared.js");
  const { makeT } = await import("../public/i18n.js");
  for (const v of ["@huquq_yol_bot", "huquq_yol_bot", "t.me/huquq_yol_bot", "https://t.me/huquq_yol_bot"]) assert.equal(botUrlOf(v), "https://t.me/huquq_yol_bot", v);
  for (const v of ["", "@ab", "javascript:alert(1)", "https://evil.com/x", "@bad name"]) assert.equal(botUrlOf(v), "", v);
  assert.equal(botHref("javascript:alert(1)"), "https://t.me/huquq_yol_bot");
  const f = siteFooter(makeT("uz"), { botUrl: "@huquq_yol_bot" });
  assert.match(f, /<a href="https:\/\/t\.me\/huquq_yol_bot" target="_blank" rel="noopener noreferrer">Telegram bot/);
  const html = await (await get("/maxfiylik")).text();
  assert.match(html, /href="https:\/\/t\.me\/huquq_yol_bot"[^>]*>Botni ochish/);
});
