// E-IMZO: PKCS#7 o‘quvchi (DER), sertifikat taxallusi, E-IMZO-SERVER javoblari, tekshirish kodi (bazasiz).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { parsePkcs7 } from "../server/pkcs7.js";
import { remoteVerify, newCode, normCode, docHash, manifest } from "../server/esign.js";
import { parseAlias } from "../public/esign.js";
import { fakePkcs7 } from "./helpers/der.js";

test("PKCS#7: imzolangan matn, imzochi (CN BMPString, tashkilot, STIR, JShShIR), muddat va imzo vaqti; buzuq ma’lumot — xato", () => {
  const at = new Date("2026-12-03T10:15:00Z"), to = new Date("2027-08-19T13:53:00Z");
  const p = parsePkcs7(fakePkcs7({ content: "HuquqYo‘l — E-IMZO\nIsh №7", cn: "ALIYEVA GULNORA ҚОДИРОВНА", org: "«Bog‘ bo‘yi» MChJ", title: "Direktor",
    tin: "301234567", pinfl: "41234567890123", notAfter: to, signingTime: at }));
  assert.equal(p.content.toString("utf8"), "HuquqYo‘l — E-IMZO\nIsh №7");
  const s = p.signers[0];
  assert.equal(s.subject.cn, "ALIYEVA GULNORA ҚОДИРОВНА");                // boshqa (CA) sertifikat emas — seriya bo‘yicha topildi
  assert.equal(s.subject.org, "«Bog‘ bo‘yi» MChJ"); assert.equal(s.subject.title, "Direktor");
  assert.equal(s.subject.tin, "301234567"); assert.equal(s.subject.pinfl, "41234567890123");
  assert.equal(s.notAfter.toISOString(), to.toISOString()); assert.equal(s.signingTime.toISOString(), at.toISOString());
  for (const bad of ["", "AAAA", Buffer.alloc(100, 1).toString("base64"), fakePkcs7({ content: "x" }).slice(0, 200)])
    assert.throws(() => parsePkcs7(bad));
});

test("E-IMZO taxallusi: vergul bilan ajratilgan maydonlar, O‘zbekiston OID’lari, sana YYYY.MM.DD", () => {
  const a = parseAlias("cn=aliyev ali,name=ali,o=bog‘ mchj,t=direktor,1.2.860.3.16.1.1=301234567,1.2.860.3.16.1.2=41234567890123,serialnumber=7a1b,validfrom=2025.08.19 13:53:00,validto=2027.08.19 13:53:00");
  assert.equal(a.cn, "aliyev ali"); assert.equal(a.org, "bog‘ mchj"); assert.equal(a.tin, "301234567"); assert.equal(a.pinfl, "41234567890123");
  assert.equal(a.validTo.getFullYear(), 2027); assert.equal(a.validTo.getMonth(), 7);
  assert.equal(parseAlias("CN=Test,UID=401234567").tin, "401234567");
  assert.equal(parseAlias("").cn, "");
});

test("Tekshirish kodi: 16 belgi, adashtiradigan harflarsiz; normallashtirish; manifest hujjat mazmuniga bog‘liq, kalit tartibiga emas", () => {
  for (let i = 0; i < 50; i++) assert.match(newCode(), /^[A-HJKMNP-Z2-9]{4}(-[A-HJKMNP-Z2-9]{4}){3}$/);
  assert.equal(normCode(" abcd efgh-jkmn pqrs "), "ABCD-EFGH-JKMN-PQRS");
  assert.equal(docHash({ b: 1, a: [1, { y: 2, x: 1 }] }), docHash({ a: [1, { x: 1, y: 2 }], b: 1 }));
  const m1 = manifest({ id: 5, case_data: { scenario: "s", recipient: "r", form: { a: 1 } } });
  const m2 = manifest({ id: 5, case_data: { scenario: "s", recipient: "r", form: { a: 2 } } });
  assert.notEqual(m1.sha, m2.sha); assert.match(m1.text, /^HuquqYo‘l — E-IMZO\nIsh №5 · s\/r\nSHA-256: [0-9a-f]{64}$/);
});

test("E-IMZO-SERVER: tasdiqlandi / rad etildi / javob yo‘q — «tekshirilmagan»; ulanmagan bo‘lsa so‘rov yuborilmaydi", async () => {
  let reply = {}, got = null;
  const srv = createServer((req, res) => { let b = ""; req.on("data", c => b += c); req.on("end", () => {
    got = { url: req.url, body: b, ip: req.headers["x-real-ip"] };
    if (reply === "500"){ res.statusCode = 500; return res.end(); }
    res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(reply)); }); });
  await new Promise(r => srv.listen(0, "127.0.0.1", r));
  const old = process.env.EIMZO_SERVER_URL;
  try {
    delete process.env.EIMZO_SERVER_URL;
    assert.deepEqual(await remoteVerify("AAA"), { status: "unverified", note: "off" }); assert.equal(got, null);
    process.env.EIMZO_SERVER_URL = `http://127.0.0.1:${srv.address().port}/`;
    reply = { status: 1, pkcs7Info: { signers: [{ verified: true, certificateVerified: true }] } };
    assert.equal((await remoteVerify("PKCS7", { ip: "10.0.0.5" })).status, "valid");
    assert.deepEqual(got, { url: "/backend/pkcs7/verify/attached", body: "PKCS7", ip: "10.0.0.5" });
    reply = { status: -10, message: "Invalid signature" };
    assert.equal((await remoteVerify("X")).status, "invalid");
    reply = { status: 1, pkcs7Info: { signers: [{ verified: true, certificateVerified: false }] } };
    assert.equal((await remoteVerify("X")).status, "invalid");
    reply = "500";
    assert.equal((await remoteVerify("X")).status, "unverified");
  } finally {
    if (old === undefined) delete process.env.EIMZO_SERVER_URL; else process.env.EIMZO_SERVER_URL = old;
    srv.close();
  }
});
