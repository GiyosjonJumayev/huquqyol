// PKCS#7 / CMS SignedData (E-IMZO create_pkcs7 natijasi) — minimal DER o‘quvchi, tashqi kutubxonasiz.
// Nima qiladi: imzolangan mazmunni (eContent), imzochi sertifikatining egasi (CN, tashkilot, STIR/JShShIR), amal muddati
// va imzo vaqtini ajratib oladi. Nima QILMAYDI: kriptografik imzoni tekshirmaydi (O‘z DSt 1092 algoritmlari Node’da yo‘q) —
// buni E-IMZO-SERVER qiladi (server/esign.js, EIMZO_SERVER_URL). Shu sabab natija «rasmiy tekshirilgan» deb ko‘rsatilmaydi.

function node(buf, pos){
  if (pos + 2 > buf.length) throw new Error("der");
  const tag = buf[pos];
  let len = buf[pos + 1], off = pos + 2;
  if (len === 0x80) throw new Error("der-indefinite");
  if (len & 0x80){
    const n = len & 0x7f;
    if (n < 1 || n > 4) throw new Error("der-len");
    len = 0;
    for (let i = 0; i < n; i++) len = len * 256 + buf[off++];
  }
  if (off + len > buf.length) throw new Error("der-overflow");
  return { tag, hs: off, end: off + len, buf };
}
const kids = n => { const out = []; let p = n.hs; while (p < n.end){ const k = node(n.buf, p); out.push(k); p = k.end; } return out; };
const bytes = n => n.buf.subarray(n.hs, n.end);

function oid(n){
  const b = bytes(n); if (!b.length) return "";
  const out = [Math.floor(b[0] / 40), b[0] % 40];
  let v = 0;
  for (let i = 1; i < b.length; i++){ v = v * 128 + (b[i] & 0x7f); if (!(b[i] & 0x80)){ out.push(v); v = 0; } }
  return out.join(".");
}
function str(n){
  const b = bytes(n);
  if (n.tag === 0x1e){ let s = ""; for (let i = 0; i + 1 < b.length; i += 2) s += String.fromCharCode(b[i] << 8 | b[i + 1]); return s; }   // BMPString
  if (n.tag === 0x14) return b.toString("latin1");
  return b.toString("utf8");
}
function time(n){
  const s = bytes(n).toString("ascii");
  const m = n.tag === 0x17 ? /^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?Z$/.exec(s) : /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?(?:\.\d+)?Z$/.exec(s);
  if (!m) return null;
  const y = n.tag === 0x17 ? (Number(m[1]) < 50 ? 2000 : 1900) + Number(m[1]) : Number(m[1]);
  return new Date(Date.UTC(y, Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6] || 0)));
}
// Sertifikat egasi maydonlari (X.500 + O‘zbekiston OID’lari)
const NAME = { "2.5.4.3": "cn", "2.5.4.4": "surname", "2.5.4.42": "given", "2.5.4.10": "org", "2.5.4.11": "unit", "2.5.4.12": "title",
  "2.5.4.5": "serial", "2.5.4.6": "country", "2.5.4.7": "locality", "2.5.4.8": "region", "0.9.2342.19200300.100.1.1": "uid",
  "1.2.860.3.16.1.1": "tin", "1.2.860.3.16.1.2": "pinfl" };
function name(n){
  const out = {};
  for (const rdn of kids(n)) for (const atv of kids(rdn)){
    const [o, v] = kids(atv); const k = NAME[oid(o)];
    if (k && v && !(k in out)) out[k] = str(v).slice(0, 300);
  }
  return out;
}
const hex = n => bytes(n).toString("hex").replace(/^(00)+(?=.)/, "");

function certificate(c){
  const tbs = kids(kids(c)[0]);
  let i = tbs[0]?.tag === 0xa0 ? 1 : 0;                          // [0] version
  const serial = hex(tbs[i++]); i++;                              // signature algorithm
  const issuer = name(tbs[i++]);
  const [nb, na] = kids(tbs[i++]);
  const subject = name(tbs[i++]);
  return { serial, issuer, subject, notBefore: time(nb), notAfter: time(na) };
}

/** base64 PKCS#7 → { content: Buffer, signers: [{ subject, issuer, serial, notBefore, notAfter, signingTime }] }. Buzuq bo‘lsa — xato. */
export function parsePkcs7(b64){
  const buf = Buffer.from(String(b64).replace(/\s+/g, ""), "base64");
  if (buf.length < 64) throw new Error("pkcs7-short");
  const root = node(buf, 0);
  if (root.end !== buf.length || root.tag !== 0x30) throw new Error("pkcs7-root");
  const [type, wrap] = kids(root);
  if (oid(type) !== "1.2.840.113549.1.7.2" || wrap?.tag !== 0xa0) throw new Error("pkcs7-type");
  const sd = kids(kids(wrap)[0]);
  const encap = kids(sd[2]);
  let content = Buffer.alloc(0);
  if (encap[1]?.tag === 0xa0){
    const oct = kids(encap[1])[0];
    if (oct.tag === 0x04) content = Buffer.from(bytes(oct));
    else if (oct.tag === 0x24) content = Buffer.concat(kids(oct).map(bytes));    // bo‘laklangan OCTET STRING
  }
  let i = 3; const certs = [];
  if (sd[i]?.tag === 0xa0){ for (const c of kids(sd[i])) if (c.tag === 0x30) certs.push(certificate(c)); i++; }
  if (sd[i]?.tag === 0xa1) i++;                                   // CRL
  const infos = sd[i]?.tag === 0x31 ? kids(sd[i]) : [];
  const signers = infos.slice(0, 10).map(si => {
    const f = kids(si);
    const sid = f[1]; let cert = null;
    if (sid?.tag === 0x30){ const [, sn] = kids(sid); cert = certs.find(c => c.serial === hex(sn)); }
    let signingTime = null;
    const attrs = f.find(x => x.tag === 0xa0);
    if (attrs) for (const a of kids(attrs)){
      const [o, set] = kids(a);
      if (oid(o) === "1.2.840.113549.1.9.5"){ const v = kids(set)[0]; if (v) signingTime = time(v); }
    }
    cert ||= certs[0] || null;
    return cert ? { ...cert, signingTime } : null;
  }).filter(Boolean);
  if (!signers.length) throw new Error("pkcs7-nosigner");
  return { content, signers };
}
