// E-IMZO bilan imzolash oynasi (ish sahifasi, /hisob/ish/:id#imzo). Tashqi skriptsiz: foydalanuvchi kompyuteridagi
// E-IMZO dasturi bilan to‘g‘ridan-to‘g‘ri WebSocket orqali gaplashadi (CAPIWS protokoli: {plugin, name, arguments} → {success, reason, …}).
// Kalit fayli va parol brauzerga kelmaydi — parolni E-IMZO o‘z oynasida so‘raydi. Serverga faqat tayyor PKCS#7 yuboriladi.
const WS = (globalThis.location?.protocol === "https:" ? "wss://127.0.0.1:64443" : "ws://127.0.0.1:64646") + "/service/cryptapi";
const MIN_VERSION = 336;                                     // 3.36 — create_pkcs7 / load_key bilan yangi API

/** Bitta CAPIWS chaqiruvi: har biri yangi ulanish, birinchi javob — natija. */
export function capi(msg, timeout = 30000){
  return new Promise((resolve, reject) => {
    let ws, done = false;
    const end = (fn, v) => { if (done) return; done = true; clearTimeout(timer); try { ws?.close(); } catch {} fn(v); };
    const timer = setTimeout(() => end(reject, new Error("timeout")), timeout);
    try { ws = new WebSocket(WS); } catch { return end(reject, new Error("noapp")); }
    ws.onopen = () => ws.send(JSON.stringify(msg));
    ws.onmessage = e => { let d; try { d = JSON.parse(e.data); } catch { d = { success: false, reason: "json" }; } end(resolve, d); };
    ws.onerror = () => end(reject, new Error("noapp"));
    ws.onclose = e => end(reject, new Error(e.code === 1000 ? "closed" : "noapp"));
  });
}

/** Sertifikat taxallusi (alias): "CN=…,O=…,1.2.860.3.16.1.1=…,VALIDTO=2026.08.19 13:53:00" → maydonlar. */
export function parseAlias(alias){
  const s = String(alias || "").replace(/1\.2\.860\.3\.16\.1\.1=/gi, "INN=").replace(/1\.2\.860\.3\.16\.1\.2=/gi, "PINFL=");
  const out = {}, re = /(?:^|,)([A-Za-z]+)=((?:(?!,[A-Za-z]+=).)*)/g;
  let m; while ((m = re.exec(s))) out[m[1].toUpperCase()] = m[2].trim();
  const date = v => { if (!v) return null; const d = new Date(v.replace(/\./g, "-").replace(" ", "T")); return isNaN(d) ? null : d; };
  return { cn: out.CN || "", org: out.O || "", title: out.T || "", tin: out.INN || out.UID || "", pinfl: out.PINFL || "",
    serial: out.SERIALNUMBER || "", validFrom: date(out.VALIDFROM), validTo: date(out.VALIDTO) };
}

const box = typeof document !== "undefined" ? document.getElementById("esignDlg") : null;
const btn = box && document.querySelector("[data-esign]");
if (box && btn){
  let cfg = {}; try { cfg = JSON.parse(document.getElementById("esign-cfg")?.textContent || "{}"); } catch {}
  const tx = (k, v = {}) => (cfg.tx?.[k] || k).replace(/\{(\w+)\}/g, (_, x) => v[x] ?? "");
  const $ = s => box.querySelector(s);
  const state = $("[data-es-state]"), keysBox = $("[data-es-keys]"), list = $("[data-es-list]"), get = $("[data-es-get]");
  const go = $("[data-es-go]"), retry = $("[data-es-retry]"), close = $("[data-es-close]");
  const day = d => d ? `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}` : "";
  const mask = s => s ? "•".repeat(Math.max(0, s.length - 4)) + s.slice(-4) : "";
  let keys = [], busy = false, signed = false;

  const say = (text, kind = "") => { state.textContent = text; state.className = `esstate ${kind}`; };
  const show = (el, on) => { el.hidden = !on; };

  async function start(){
    show(keysBox, false); show(get, false); show(go, false); show(retry, false); list.replaceChildren(); keys = [];
    say(tx("dlgCheck"));
    let v;
    try { v = await capi({ name: "version" }, 8000); } catch { say(tx("dlgNoApp"), "err"); show(get, true); show(retry, true); return; }
    const ver = parseInt(v.major, 10) * 100 + parseInt(v.minor, 10);
    if (!v.success || !(ver >= MIN_VERSION)){ say(tx("dlgOld", { v: `${v.major ?? "?"}.${v.minor ?? "?"}` }), "err"); show(get, true); show(retry, true); return; }
    if (cfg.keys?.length) try { await capi({ name: "apikey", arguments: cfg.keys }, 8000); } catch {}
    try {
      const r = await capi({ plugin: "pfx", name: "list_all_certificates" });
      for (const c of r.success ? r.certificates || [] : []) keys.push({ type: "pfx", src: c, ...parseAlias(c.alias) });
    } catch {}
    if (ver >= 486) try {                                     // ID-karta / token (yangi versiyalarda)
      const r = await capi({ plugin: "ftjc", name: "list_all_keys", arguments: [""] });
      for (const c of r.success ? r.tokens || [] : []) keys.push({ type: "ftjc", src: c, ...parseAlias(c.info), cn: parseAlias(c.info).cn || c.ownerName || "ID-karta" });
    } catch {}
    keys = keys.filter(k => k.tin || k.pinfl || k.type === "ftjc");
    if (!keys.length){ say(tx("dlgNoKeys"), "err"); show(retry, true); return; }
    say("");
    const now = Date.now();
    keys.forEach((k, i) => {
      const expired = k.validTo && k.validTo.getTime() < now;
      const lab = document.createElement("label"); lab.className = `eskey${expired ? " off" : ""}`;
      const inp = Object.assign(document.createElement("input"), { type: "radio", name: "eskey", value: String(i), disabled: !!expired });
      const txt = document.createElement("span");
      const b = document.createElement("b"); b.textContent = k.cn || "—"; txt.append(b);
      const meta = [k.title, k.org, k.tin ? `STIR ${mask(k.tin)}` : "", k.pinfl ? `JShShIR ${mask(k.pinfl)}` : "",
        expired ? tx("dlgExpired") : k.validTo ? tx("dlgUntil", { d: day(k.validTo) }) : ""].filter(Boolean).join(" · ");
      const sm = document.createElement("small"); sm.textContent = meta; txt.append(document.createElement("br"), sm);
      lab.append(inp, txt); list.append(lab);
    });
    const first = list.querySelector("input:not([disabled])");
    if (first) first.checked = true;
    show(keysBox, true); show(go, !!first);
    (first || close).focus();
  }

  async function sign(){
    if (busy) return;
    const i = Number(list.querySelector("input:checked")?.value), k = keys[i];
    if (!k) return;
    busy = true; go.disabled = true; retry.hidden = true;
    try {
      const prep = await fetch(cfg.url, { credentials: "same-origin", cache: "no-store" });
      if (!prep.ok) throw new Error((await prep.json().catch(() => ({}))).error || String(prep.status));
      const { data64 } = await prep.json();
      say(tx("dlgSigning"));
      const lk = await capi(k.type === "pfx"
        ? { plugin: "pfx", name: "load_key", arguments: [k.src.disk, k.src.path, k.src.name, k.src.alias] }
        : { plugin: "ftjc", name: "load_key", arguments: [k.src.cardUID] }, 300000);
      if (!lk.success || !lk.keyId) throw new Error(lk.reason || "load_key");
      const p = await capi({ plugin: "pkcs7", name: "create_pkcs7", arguments: [data64, lk.keyId, "no"] }, 300000);
      if (!p.success || !p.pkcs7_64) throw new Error(p.reason || "create_pkcs7");
      say(tx("dlgSaving"));
      const r = await fetch(cfg.url, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pkcs7: p.pkcs7_64, lang: document.documentElement.dataset.lang || "uz" }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || String(r.status));
      signed = true; show(keysBox, false); show(go, false);
      say(tx("dlgDone", { c: j.signature?.code || "" }), "ok");
      close.focus();
    } catch (e){
      say(tx("dlgFail", { r: e.message === "noapp" || e.message === "timeout" ? tx("dlgNoApp") : e.message }), "err");
      show(retry, true);
    } finally { busy = false; go.disabled = false; }
  }

  btn.addEventListener("click", () => { box.showModal(); start(); });
  retry.addEventListener("click", start);
  go.addEventListener("click", sign);
  close.addEventListener("click", () => box.close());
  box.addEventListener("close", () => { if (signed) location.reload(); });
}
