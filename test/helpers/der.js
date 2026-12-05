// Testlar uchun soxta PKCS#7 (CMS SignedData): haqiqiy kriptografiyasiz, lekin E-IMZO natijasi bilan bir xil tuzilma.
const len = n => { if (n < 128) return Buffer.from([n]); const b = []; while (n){ b.unshift(n & 255); n = Math.floor(n / 256); } return Buffer.from([0x80 | b.length, ...b]); };
export const tlv = (tag, ...parts) => { const body = Buffer.concat(parts.map(p => Buffer.isBuffer(p) ? p : Buffer.from(p))); return Buffer.concat([Buffer.from([tag]), len(body.length), body]); };
const oid = s => { const a = s.split(".").map(Number), out = [a[0] * 40 + a[1]];
  for (const v of a.slice(2)){ const b = [v & 127]; let x = Math.floor(v / 128); while (x){ b.unshift((x & 127) | 128); x = Math.floor(x / 128); } out.push(...b); }
  return tlv(6, Buffer.from(out)); };
const utf8 = s => tlv(0x0c, Buffer.from(s, "utf8"));
const bmp = s => tlv(0x1e, Buffer.from(s, "utf16le").swap16());
const prn = s => tlv(0x13, Buffer.from(s, "ascii"));
const utc = d => tlv(0x17, Buffer.from(d.toISOString().replace(/[-:T]/g, "").slice(2, 14) + "Z"));
const gen = d => tlv(0x18, Buffer.from(d.toISOString().replace(/[-:T]/g, "").slice(0, 14) + "Z"));
const seq = (...p) => tlv(0x30, ...p), set = (...p) => tlv(0x31, ...p), int = hex => tlv(2, Buffer.from(hex, "hex"));
const name = pairs => seq(...pairs.map(([o, v]) => set(seq(oid(o), v))));

export function fakePkcs7({ content, cn = "ALIYEVA GULNORA", org, title, tin, pinfl, serial = "0a1b2c3d",
  notBefore = new Date(Date.now() - 86400e3), notAfter = new Date(Date.now() + 365 * 86400e3), signingTime = new Date() }){
  const subject = name([["2.5.4.3", bmp(cn)], ...(org ? [["2.5.4.10", utf8(org)]] : []), ...(title ? [["2.5.4.12", utf8(title)]] : []),
    ...(tin ? [["1.2.860.3.16.1.1", prn(tin)]] : []), ...(pinfl ? [["1.2.860.3.16.1.2", prn(pinfl)]] : [])]);
  const issuer = name([["2.5.4.3", utf8("Test CA")]]), alg = seq(oid("1.2.860.3.15.1.1.2.1"));
  const tbs = seq(tlv(0xa0, int("02")), int(serial), alg, issuer, seq(utc(notBefore), gen(notAfter)), subject, seq(alg, tlv(3, Buffer.from([0, 1, 2]))));
  const cert = seq(tbs, alg, tlv(3, Buffer.from([0, 9, 9])));
  const other = seq(seq(tlv(0xa0, int("02")), int("ff01"), alg, issuer, seq(utc(notBefore), gen(notAfter)), name([["2.5.4.3", utf8("Test CA")]]), seq(alg, tlv(3, Buffer.from([0])))), alg, tlv(3, Buffer.from([0])));
  const attrs = tlv(0xa0, seq(oid("1.2.840.113549.1.9.5"), set(utc(signingTime))));
  const si = seq(int("01"), seq(issuer, int(serial)), alg, attrs, alg, tlv(4, Buffer.alloc(64, 7)));
  const sd = seq(int("01"), set(alg), seq(oid("1.2.840.113549.1.7.1"), tlv(0xa0, tlv(4, Buffer.from(content, "utf8")))), tlv(0xa0, other, cert), set(si));
  return seq(oid("1.2.840.113549.1.7.2"), tlv(0xa0, sd)).toString("base64");
}
