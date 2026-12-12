// Hisob sahifalari (kirish, ro‘yxat, «Hisobim», admin, katalog, tariflar): formalar va tugmalar JSON API ga.
//  <form data-api="/api/..." data-next="/hisob">  — maydonlar JSON bo‘lib yuboriladi (checkbox → true/false)
//  <button data-post="/api/..." data-body='{"plan":"pro"}'> — bitta amal; muvaffaqiyatda sahifa yangilanadi yoki next ga o‘tiladi
import { mountA11y } from "/a11y.js";
import "/session.js";
const lang = document.documentElement.dataset.lang || "uz";
mountA11y({ lang });                                 // «Aa Qulaylik» oynasi (shrift, ovoz, mavzu) — bosh sahifadagi bilan bir xil
const NET = { uz:"Internet aloqasi yo‘q. Qayta urinib ko‘ring.", cyr:"Интернет алоқаси йўқ. Қайта уриниб кўринг.", ru:"Нет соединения. Попробуйте ещё раз." };
const ERR = { uz:"Nimadir ishlamadi. Qayta urinib ko‘ring.", cyr:"Нимадир ишламади. Қайта уриниб кўринг.", ru:"Что-то пошло не так. Попробуйте ещё раз." };
const MOD = { uz:"Profil moderatsiyaga yuborildi.", cyr:"Профил модерацияга юборилди.", ru:"Профиль отправлен на модерацию." };

// Yurist rasmi: muharrir (surish, kattalashtirish, burish) → 480×480 JPEG → server. Sahifa yangilanmaydi.
const PH = { small:{ uz:"Rasm juda kichik: kamida 100×100 piksel bo‘lsin.", cyr:"Расм жуда кичик: камида 100×100 пиксел бўлсин.", ru:"Фото слишком маленькое: минимум 100×100 пикселей." },
  read:{ uz:"Bu faylni rasm sifatida ochib bo‘lmadi. JPEG, PNG yoki WEBP tanlang.", cyr:"Бу файлни расм сифатида очиб бўлмади. JPEG, PNG ёки WEBP танланг.", ru:"Не удалось открыть файл как фото. Выберите JPEG, PNG или WEBP." },
  ok:{ uz:"Rasm saqlandi.", cyr:"Расм сақланди.", ru:"Фото сохранено." } };
async function uploadPhoto(box, file, url){
  const ok = box.querySelector("[data-photo-ok]"); showErr(box, ""); if (ok) ok.textContent = "";
  let data;
  try { const { cropPhoto } = await import("/cropper.js"); data = await cropPhoto(file, lang); }
  catch (x){ showErr(box, (x?.key === "small" ? PH.small : PH.read)[lang] || PH.read.uz); return; }
  if (!data) return;
  box.classList.add("busyphoto");
  try {
    const d = await send(url, { data });
    document.querySelectorAll("[data-photo-img]").forEach(cur => {
      const img = document.createElement("img"); img.className = "ava big photo"; img.alt = ""; img.width = img.height = cur.width || 120; img.src = d.url; img.setAttribute("data-photo-img", ""); cur.replaceWith(img);
    });
    box.querySelectorAll("[data-photo-del]").forEach(x => { x.hidden = false; });
    box.querySelectorAll("[data-photo-state]").forEach(x => { x.hidden = true; });
    if (ok) ok.textContent = PH.ok[lang] || PH.ok.uz;
  } catch (x){ showErr(box, x.message); }
  finally { box.classList.remove("busyphoto"); }
}
document.addEventListener("change", e => {
  const inp = e.target.closest("input[type=file][data-photo]"); if (!inp?.files?.[0]) return;
  const file = inp.files[0]; inp.value = "";
  uploadPhoto(inp.closest("[data-photo-box]") || document.body, file, inp.dataset.photo);
});
for (const box of document.querySelectorAll("[data-photo-box]")){
  const over = v => box.classList.toggle("dragover", v);
  box.addEventListener("dragover", e => { if ([...(e.dataTransfer?.types || [])].includes("Files")){ e.preventDefault(); over(true); } });
  box.addEventListener("dragleave", e => { if (!box.contains(e.relatedTarget)) over(false); });
  box.addEventListener("drop", e => { const f = e.dataTransfer?.files?.[0]; over(false); if (!f) return; e.preventDefault(); uploadPhoto(box, f, box.querySelector("[data-photo]").dataset.photo); });
}

// Profil: yo‘nalish belgilanishi bilan shu sohaning hujjatlari soni va namunalari darhol ko‘rinadi
const prData = document.getElementById("practice-data"), prBox = document.getElementById("practicePrev");
if (prData && prBox){
  const P = JSON.parse(prData.textContent), el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt) n.textContent = txt; return n; };
  const draw = () => {
    const ids = [...document.querySelectorAll('input[name="areas[]"]:checked')].map(x => x.value).filter(x => P.areas[x]);
    prBox.replaceChildren(...(ids.length ? ids.map(id => {
      const a = P.areas[id], c = el("article", "pcard");
      c.append(el("h3", "", a.title));
      const p = el("p", "chips2"); for (const k of ["law", "reg", "order", "plenum", "tpl"]) if (a[k]) p.append(el("span", "chip", `${P.labels[k]}: ${a[k]}`));
      const ul = el("ul", "small muted"); for (const x of a.top) ul.append(el("li", "", x));
      c.append(p, ul); return c;
    }) : [el("p", "empty", P.labels.none)]));
  };
  document.addEventListener("change", e => { if (e.target.name === "areas[]") draw(); });
  draw();
}

const SURE = { uz:"Aniqmi? Yana bosing", cyr:"Аниқми? Яна босинг", ru:"Точно? Нажмите ещё раз" };
async function send(url, body){
  let r;
  try { r = await fetch(url, { method:"POST", headers:{ "Content-Type":"application/json" }, body: JSON.stringify({ ...body, lang }), credentials:"same-origin" }); }
  catch { throw new Error(NET[lang] || NET.uz); }
  let data = {};
  try { data = await r.json(); } catch {}
  if (!r.ok) throw Object.assign(new Error(data.error || ERR[lang] || ERR.uz), { data });
  return data;
}
const showErr = (scope, msg) => { const e = scope.querySelector("[data-err]") || scope.parentElement?.querySelector("[data-err]"); if (e){ e.textContent = msg; e.hidden = !msg; } };
const go = next => { if (next) location.assign(next); else location.reload(); };

document.addEventListener("submit", async e => {
  const f = e.target.closest("form[data-api]"); if (!f) return;
  e.preventDefault();
  // Qaytarib bo‘lmaydigan amal (masalan, yurist xulosasi): birinchi bosishda «Aniqmi?», 5 soniya ichida ikkinchi bosish — yuborish
  const sb = f.querySelector('[type="submit"]');
  if ("confirm" in f.dataset && sb && sb.dataset.armed !== "1"){
    sb.dataset.armed = "1"; sb.dataset.label ||= sb.textContent; sb.textContent = SURE[lang] || SURE.uz;
    setTimeout(() => { sb.dataset.armed = ""; sb.textContent = sb.dataset.label; }, 5000); return;
  }
  // Maydonlar: «areas[]» — belgilanganlar ro‘yxati; «services[0][name]» — jadval qatorlari; checkbox — true/false
  const body = {};
  for (const el of f.elements){
    if (!el.name || el.disabled || (el.type !== "hidden" && el.closest("[hidden]"))) continue;
    const arr = /^(\w+)\[\]$/.exec(el.name), row = /^(\w+)\[(\d+)\]\[(\w+)\]$/.exec(el.name);
    const val = el.type === "checkbox" && !arr ? el.checked : el.value;
    if (arr){ (body[arr[1]] ||= []); if (el.checked) body[arr[1]].push(el.value); }
    else if (row){ const list = (body[row[1]] ||= []); (list[+row[2]] ||= {})[row[3]] = val; }
    else if (el.type === "radio"){ if (el.checked) body[el.name] = el.value; }
    else body[el.name] = val;
  }
  for (const k of Object.keys(body)) if (Array.isArray(body[k])) body[k] = body[k].filter(x => x !== undefined);
  // Yuristga so‘rov: fuqaro belgilagan bo‘lsa, shu brauzerdagi reja va ariza ma’lumotlari qo‘shiladi
  if ("case" in f.dataset && body.shareCase === true){ const s = savedCase(); if (s) body.case = caseBody(s); else body.shareCase = false; }
  const btn = f.querySelector('[type="submit"]');
  clearMarks(f);
  showErr(f, ""); const okEl = f.querySelector("[data-ok-msg]"); if (okEl) okEl.hidden = true;
  if (btn) btn.disabled = true;
  try {
    const d = await send(f.dataset.api, body);
    if (f.dataset.result) showResult(document.getElementById(f.dataset.result), d, f);
    else if (f.dataset.ok){ if (okEl){ okEl.textContent = f.dataset.ok + (d.recheck ? ` ${MOD[lang] || MOD.uz}` : ""); okEl.hidden = false; okEl.focus?.(); } if (!("reload" in f.dataset)) f.reset(); }
    else go(f.dataset.next || d.next);
  } catch (x){
    showErr(f, x.message);
    markField(f, x.data?.field, x.message);
    if (x.data?.need === "code"){ const c = f.querySelector("[data-code]"); if (c){ c.hidden = false; const i = c.querySelector("input"); i.required = true; i.value = ""; i.focus(); } }
  }
  finally { if (btn) btn.disabled = false; }
});
// Server javobini sahifadagi yashirin blokka joylash (2FA kaliti, zaxira kodlar, taklif havolasi)
function showResult(box, d, f){
  if (!box) return;
  for (const el of box.querySelectorAll("[data-fill]")){ const v = d[el.dataset.fill] || ""; el.textContent = "abs" in el.dataset ? location.origin + v : v; }
  for (const el of box.querySelectorAll("[data-fill-href]")) if (/^(otpauth:\/\/|https:\/\/t\.me\/[A-Za-z0-9_]{5,32}\?start=[A-Za-z0-9_-]{30,64}$)/.test(d[el.dataset.fillHref] || "")) el.href = d[el.dataset.fillHref];   // faqat 2FA va Telegram havolasi
  for (const el of box.querySelectorAll("[data-fill-list]")) el.replaceChildren(...(d[el.dataset.fillList] || []).map(x => { const li = document.createElement("li"); li.textContent = x; return li; }));
  box.hidden = false;
  if (!box.contains(f) && !f.contains(box)) f.hidden = true;
  else f.reset();
  box.querySelector("input, a, h3")?.focus?.();
}
// To‘lov holati: provayderdan qaytgach sahifa o‘zi yangilanadi (10 daqiqagacha, faqat oyna ochiq bo‘lganda)
const pay = document.querySelector("[data-pay-status]");
if (pay){
  const until = Date.now() + 10 * 60e3;
  const tick = async () => {
    if (Date.now() > until) return;
    if (!document.hidden) try { const d = await (await fetch(pay.dataset.payStatus, { credentials:"same-origin", cache:"no-store" })).json(); if (d.status && d.status !== "pending") return location.reload(); } catch {}
    setTimeout(tick, 4000);
  };
  setTimeout(tick, 4000);
}

document.addEventListener("click", async e => {
  const b = e.target.closest("button[data-post]"); if (!b) return;
  if ("confirm" in b.dataset && b.dataset.armed !== "1"){ b.dataset.armed = "1"; b.textContent = SURE[lang] || SURE.uz; setTimeout(() => { b.dataset.armed = ""; }, 5000); return; }
  let body = {}; try { body = b.dataset.body ? JSON.parse(b.dataset.body) : {}; } catch {}
  b.disabled = true;
  try { const d = await send(b.dataset.post, body); go(b.dataset.next || d.next); }
  catch (x){ showErr(b.closest("li, article, form, div") || document.body, x.message); b.disabled = false; }
});

// Navbar: ochiladigan menyular tashqariga bosilganda yoki Esc bilan yopiladi
document.addEventListener("click", e => { document.querySelectorAll("details.navdd[open]").forEach(d => { if (!d.contains(e.target)) d.removeAttribute("open"); }); });
document.addEventListener("keydown", e => { if (e.key === "Escape") document.querySelectorAll("details.navdd[open]").forEach(d => { d.removeAttribute("open"); d.querySelector("summary")?.focus(); }); });

// Ro‘yxatdan o‘tish: «Tashkilot» tanlanganda tashkilot maydonlari ko‘rinadi
document.addEventListener("change", e => {
  const r = e.target.closest('input[data-toggle]'); if (!r) return;
  const g = document.querySelector(`[data-group="${r.dataset.toggle}"]`);
  if (g) g.hidden = r.dataset.show !== "true";
});


// ---------- Ish paketi: bosh sahifada tayyorlangan reja va ariza (faqat shu brauzerda) → tanlangan yuristga ----------
const CASE_T = {
  fields: { uz:"To‘ldirilgan ariza maydonlari: {n}", cyr:"Тўлдирилган ариза майдонлари: {n}", ru:"Заполнено полей заявления: {n}" },
  ev: { uz:"Belgilangan dalillar: {n}", cyr:"Белгиланган далиллар: {n}", ru:"Отмечено доказательств: {n}" },
  date: { uz:"Muddat hisoblanadigan sana: {d}", cyr:"Муддат ҳисобланадиган сана: {d}", ru:"Дата начала отсчёта срока: {d}" },
  saved: { uz:"Saqlangan: {d}", cyr:"Сақланган: {d}", ru:"Сохранено: {d}" }
};
const ct = (k, v) => (CASE_T[k][lang] || CASE_T[k].uz).replace(/\{(\w+)\}/g, (_, x) => v[x] ?? "");
function savedCase(){ try { const s = JSON.parse(localStorage.getItem("huquqyol:v2")); return s?.scn ? s : null; } catch { return null; } }
function caseBody(s){
  const form = {};
  for (const [k, v] of Object.entries({ ...(s.applicant || {}), ...(s.formByScn?.[s.scn] || {}) })) if (!k.startsWith("_") && v !== "" && v != null) form[k] = v;
  return { scenario: s.scn, recipient: s.recipient, triggerDate: s.trigger, form, evidence: Array.isArray(s.evidence) ? s.evidence : [], lang };
}
for (const f of document.querySelectorAll("form[data-case]")){
  const s = savedCase(), want = f.dataset.case;
  const box = f.querySelector("[data-case-box]"), none = f.querySelector("[data-case-none]");
  // Hujjat tekshiruvi faqat ish paketi bilan: paket yo‘q bo‘lsa, variant o‘chiriladi va sababi ko‘rsatiladi
  const rv = f.querySelector("[data-review]");
  if (rv && (!s || (want && want !== s.scn))){
    rv.disabled = true; if (rv.checked){ rv.checked = false; f.querySelector('[name="kind"][value="consult"]').checked = true; }
    f.querySelector("[data-review-need]").hidden = false; f.querySelector("[data-review-note]").hidden = true;
  }
  if (!s || (want && want !== s.scn)){ if (none) none.hidden = false; continue; }
  const b = caseBody(s), list = box.querySelector("[data-case-sum]");
  const items = [ct("fields", { n: Object.keys(b.form).length }), ct("ev", { n: b.evidence.length })];
  if (b.triggerDate) items.push(ct("date", { d: b.triggerDate.split("-").reverse().join(".") }));
  if (s.at){ const d = new Date(s.at), z = n => String(n).padStart(2, "0"); items.push(ct("saved", { d: `${z(d.getDate())}.${z(d.getMonth() + 1)}.${d.getFullYear()}` })); }
  list.replaceChildren(...items.map(x => Object.assign(document.createElement("li"), { textContent: x })));
  box.hidden = false;
  const cb = box.querySelector('[name="shareCase"]'), msg = f.querySelector("[data-case-optional]");
  const sync = () => { if (msg){ msg.required = !cb.checked; msg.minLength = cb.checked ? 0 : 10; } };
  cb.addEventListener("change", sync); sync();
  // «Hujjatimni ko‘rib chiqsin»: ish paketi avtomatik belgilanadi, shakl (onlayn/ofis) kerak emas
  const fmt = f.querySelector("[data-consult-only]");
  const kind = () => { const r = !!rv?.checked; if (r) cb.checked = true; if (fmt) fmt.hidden = r; sync(); };
  f.addEventListener("change", e => { if (e.target.name === "kind") kind(); }); kind();
}


// ---------- Maydon bo‘yicha xato (server «field» qaytaradi): maydon belgilanadi, xato matni ostida, fokus unga ----------
function markField(f, name, text){
  if (!name) return;
  const el = f.elements[name] instanceof RadioNodeList ? f.elements[name][0] : f.elements[name];
  if (!el || !el.closest) return;
  const box = el.closest(".field") || el.closest("label") || el.parentElement;
  el.setAttribute("aria-invalid", "true");
  let m = box.querySelector(".ferr");
  if (!m){ m = document.createElement("span"); m.className = "err ferr"; m.id = `${el.id || name}_err`; box.append(m); }
  m.textContent = text;
  el.setAttribute("aria-describedby", [...new Set([...(el.getAttribute("aria-describedby") || "").split(" ").filter(Boolean), m.id])].join(" "));
  el.focus();
}
function clearMarks(f){
  for (const el of f.querySelectorAll('[aria-invalid="true"]')) el.removeAttribute("aria-invalid");
  for (const m of f.querySelectorAll(".ferr")) m.remove();
}
document.addEventListener("input", e => { const el = e.target; if (el.getAttribute?.("aria-invalid") === "true"){ el.removeAttribute("aria-invalid"); el.closest(".field")?.querySelector(".ferr")?.remove(); } });

// ---------- Parol: ko‘rsatish / yashirish, Caps Lock, kuchi ----------
document.addEventListener("click", e => {
  const b = e.target.closest("[data-pw-toggle]"); if (!b) return;
  const i = document.getElementById(b.dataset.pwToggle); if (!i) return;
  const show = i.type === "password";
  i.type = show ? "text" : "password";
  b.setAttribute("aria-pressed", String(show));
  b.querySelector("span").textContent = show ? b.dataset.hide : b.dataset.show;
  i.focus();
});
const capsCheck = e => {
  if (!(e.target instanceof HTMLInputElement) || !e.target.closest(".pwwrap") || typeof e.getModifierState !== "function") return;
  const n = document.getElementById(`${e.target.id}_caps`); if (n) n.hidden = !e.getModifierState("CapsLock");
};
document.addEventListener("keydown", capsCheck); document.addEventListener("keyup", capsCheck);
// Taxminiy kuch: uzunlik muhimroq (NIST), turli belgilar — qo‘shimcha; oddiy naqshlar — pastroq
function pwScore(pw){
  if (!pw) return -1;
  let s = pw.length >= 16 ? 3 : pw.length >= 12 ? 2 : pw.length >= 8 ? 1 : 0;
  const kinds = [/\p{Ll}/u, /\p{Lu}/u, /\d/, /[^\p{L}\d]/u].filter(r => r.test(pw)).length;
  if (kinds >= 3) s++;
  if (/^(.)\1+$/.test(pw) || /^(?:0123|1234|qwer|asdf|parol|pass)/i.test(pw) || /(.)\1{3,}/.test(pw)) s = Math.min(s, 1);
  if (!/\p{L}/u.test(pw) || !/\d/.test(pw)) s = Math.min(s, 1);
  return Math.max(0, Math.min(4, s));
}
for (const i of document.querySelectorAll("input[data-strength]")){
  const f = i.form, meter = f.querySelector("[data-meter]"), label = f.querySelector("[data-meter-label]"), names = [...(f.querySelector("template[data-strength-labels]")?.content.children || [])].map(x => x.textContent);
  const rules = { len: v => v.length >= 8, letter: v => /\p{L}/u.test(v), digit: v => /\d/.test(v) };
  const upd = () => {
    const v = i.value, sc = pwScore(v);
    meter.dataset.score = String(sc);
    label.textContent = sc < 0 ? "—" : names[sc] || "";
    for (const li of f.querySelectorAll("[data-rule]")) li.classList.toggle("ok", rules[li.dataset.rule](v));
  };
  i.addEventListener("input", upd); upd();
}

// ---------- E-pochta: tez-tez uchraydigan xato domenlar uchun taklif ----------
const DOMAINS = ["gmail.com", "mail.ru", "yandex.ru", "yandex.com", "yahoo.com", "outlook.com", "hotmail.com", "icloud.com", "inbox.ru", "list.ru", "bk.ru", "mail.uz", "umail.uz", "inbox.uz"];
const SUGG = { uz:"Balki {e} demoqchisiz?", cyr:"Балки {e} демоқчисиз?", ru:"Возможно, вы имели в виду {e}?" };
function lev(a, b){
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
for (const i of document.querySelectorAll("input[data-email-check]")){
  const out = document.getElementById(`${i.id}_s`);
  i.addEventListener("blur", () => {
    out.replaceChildren();
    const m = /^([^@\s]+)@([^@\s]+)$/.exec(i.value.trim().toLowerCase()); if (!m || DOMAINS.includes(m[2])) return;
    const best = DOMAINS.map(d => [d, lev(m[2], d)]).sort((a, b) => a[1] - b[1])[0];
    if (!best || best[1] > 2) return;
    const fixed = `${m[1]}@${best[0]}`, [pre, post] = (SUGG[lang] || SUGG.uz).split("{e}");
    const b = Object.assign(document.createElement("button"), { type: "button", className: "linkbtn", textContent: fixed });
    b.addEventListener("click", () => { i.value = fixed; out.replaceChildren(); i.focus(); });
    out.append(pre, b, post);
  });
}

// ---------- Ro‘yxat: rol tanlanganda tegishli bo‘limlar ----------
for (const r of document.querySelectorAll("input[data-role-switch]")){
  r.addEventListener("change", () => {
    if (!r.checked) return;
    const wrap = r.closest(".authwrap"); if (wrap) wrap.dataset.role = r.value;
    for (const el of r.form.querySelectorAll("[data-for]")) el.hidden = !el.dataset.for.split(" ").includes(r.value);
  });
}

// ---------- Kompaniya: shablondan hujjat — jonli ko‘rinish va yuklab olish (DOCX / PDF) ----------
const tplData = document.getElementById("tpl-data"), tplPrev = document.getElementById("tplPreview");
if (tplData && tplPrev){
  const D = JSON.parse(tplData.textContent), form = document.querySelector("form[data-download]");
  const vals = () => Object.fromEntries([...form.querySelectorAll("[data-tpl-k]")].map(x => [x.dataset.tplK, x.value.trim()]));
  const fill = (s, v) => s.replace(/\{\{(\w+)\}\}/g, (_, k) => v[k] || "________");
  const draw = () => {
    const v = vals(), el = (tag, cls, txt) => Object.assign(document.createElement(tag), { className: cls || "", textContent: txt || "" });
    const nodes = [];
    if (D.lh?.length){ const h = el("div", "lhead"); D.lh.forEach((l, i) => { const p = el("p"); if (i) p.textContent = l; else p.append(el("b", "", l)); h.append(p); }); nodes.push(h); }
    if (D.to?.length){ const a = el("div", "addr"); for (const l of D.to) a.append(el("p", "", fill(l, v))); nodes.push(a); }
    if (D.title) nodes.push(el("p", "dtitle", D.title));
    for (const para of fill(D.text, v).split(/\n{2,}/)) nodes.push(el("p", "", para));
    tplPrev.replaceChildren(...nodes);
  };
  form.addEventListener("input", draw); draw();
}
document.addEventListener("submit", async e => {
  const f = e.target.closest("form[data-download]"); if (!f) return;
  e.preventDefault();
  const fmt = e.submitter?.dataset.fmt === "pdf" ? "pdf" : "docx";
  const values = {}; for (const x of f.querySelectorAll("[data-tpl-k]")) values[x.dataset.tplK] = x.value;
  const body = { tpl: f.elements.tpl.value, values, docLang: f.elements.docLang?.value || lang, logOut: !!f.elements.logOut?.checked, lang };
  const ok = f.querySelector("[data-ok-msg]"); showErr(f, ""); if (ok) ok.hidden = true;
  const btns = f.querySelectorAll('[type="submit"]'); btns.forEach(b => { b.disabled = true; });
  try {
    let r;
    try { r = await fetch(f.dataset.download + fmt, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), credentials: "same-origin" }); }
    catch { throw new Error(NET[lang] || NET.uz); }
    if (!r.ok){ let d = {}; try { d = await r.json(); } catch {} throw new Error(d.error || ERR[lang] || ERR.uz); }
    const blob = await r.blob(), name = /filename="([^"]+)"/.exec(r.headers.get("Content-Disposition") || "")?.[1] || `hujjat.${fmt}`;
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    const no = r.headers.get("X-Record-Number");
    if (ok){ ok.textContent = `✓ ${name}${no ? ` · № ${decodeURIComponent(no)}` : ""}`; ok.hidden = false; }
  } catch (x){ showErr(f, x.message); }
  finally { btns.forEach(b => { b.disabled = false; }); }
});

// ---------- Kompaniya: Excel (CSV) dan import — fayl brauzerda o‘qiladi, matni serverga (1 MB gacha) ----------
const IMP_BAD = { uz:"{r}-qator: {e}", cyr:"{r}-қатор: {e}", ru:"Строка {r}: {e}" };
document.addEventListener("submit", async e => {
  const f = e.target.closest("form[data-import]"); if (!f) return;
  e.preventDefault();
  const file = f.elements.file.files?.[0], badEl = f.querySelector("[data-import-bad]");
  showErr(f, ""); clearMarks(f); badEl.hidden = true; badEl.replaceChildren();
  if (!file){ markField(f, "file", ERR[lang] || ERR.uz); return; }
  const btn = f.querySelector('[type="submit"]'); btn.disabled = true;
  try {
    const d = await send("/api/company/import", { kind: f.dataset.import, csv: await file.text() });
    go(d.next);
  } catch (x){
    showErr(f, x.message);
    const bad = x.data?.bad || [];
    if (bad.length){ badEl.append(...bad.map(b => Object.assign(document.createElement("li"), { textContent: (IMP_BAD[lang] || IMP_BAD.uz).replace("{r}", b.row).replace("{e}", b.error) }))); badEl.hidden = false; }
  } finally { btn.disabled = false; }
});

// «Ish xonasi»: xabar yuborish (sahifa yangilanmaydi), har 15 soniyada yangi xabarlar (oyna ochiq bo‘lganda), «o‘qildi» belgisi.
// Matn faqat textContent orqali qo‘yiladi — HTML sifatida hech qachon talqin qilinmaydi.
const chatList = document.getElementById("msgList");
if (chatList){
  let cfg = {}; try { cfg = JSON.parse(document.getElementById("chat-cfg")?.textContent || "{}"); } catch {}
  const when = d => new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: cfg.tz || "Asia/Tashkent" }).format(new Date(d)).replace("/", ".");
  const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text != null) x.textContent = text; return x; };
  const seen = new Set([...chatList.querySelectorAll("li[data-id]")].map(li => Number(li.dataset.id)));
  const toBottom = () => { chatList.scrollTop = chatList.scrollHeight; };
  function add(m){
    if (seen.has(m.id)) return; seen.add(m.id);
    const li = el("li", `cmsg ${m.mine ? "mine" : "theirs"}${m.kind === "update" ? " upd" : ""}`); li.dataset.id = m.id;
    const meta = el("p", "mmeta"); meta.append(el("b", "", m.mine ? cfg.me : cfg.other), " · ");
    const tm = el("time", "", when(m.at)); tm.dateTime = new Date(m.at).toISOString(); meta.append(tm); li.append(meta);
    if (m.kind === "update"){ const st = el("p", "mstage"); st.append(el("span", "tag", cfg.upd), " ", el("b", "", cfg.stages?.[m.stage] || m.stage || "")); li.append(st); }
    li.append(el("p", "pre", m.body));
    chatList.append(li);
    chatList.dataset.last = String(Math.max(Number(chatList.dataset.last || 0), m.id));
    document.querySelector("[data-empty]")?.setAttribute("hidden", "");
  }
  function markSeen(upTo){
    if (!upTo) return;
    chatList.querySelectorAll("li.mine[data-id]").forEach(li => {
      if (Number(li.dataset.id) <= upTo && !li.querySelector(".mread")){ const m = li.querySelector(".mmeta"); m.append(" · ", el("span", "mread", `✓✓ ${cfg.read}`)); }
    });
  }
  toBottom();
  const form = document.querySelector("form[data-chat]");
  if (form){
    const ta = form.querySelector("textarea");
    ta.addEventListener("keydown", e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)){ e.preventDefault(); form.requestSubmit(); } });
    form.addEventListener("submit", async e => {
      e.preventDefault();
      const text = ta.value.trim(); if (!text){ ta.focus(); return; }
      const stage = form.elements.stage?.value || "";
      const btn = form.querySelector('[type="submit"]'); btn.disabled = true; showErr(form, "");
      try {
        const d = await send(form.dataset.chat, stage ? { body: text, kind: "update", stage } : { body: text });
        add(d.message); toBottom(); ta.value = ""; if (form.elements.stage) form.elements.stage.value = ""; ta.focus();
      } catch (x){ showErr(form, x.message); }
      finally { btn.disabled = false; }
    });
  }
  // Yangilash: oyna ko‘rinib turganda 15 soniyada bir; xato bo‘lsa jim (keyingi safar qayta)
  const poll = async () => {
    if (!document.hidden) try {
      const r = await fetch(`${chatList.dataset.feed}?after=${chatList.dataset.last || 0}`, { credentials: "same-origin", cache: "no-store" });
      if (r.ok){ const d = await r.json(); const near = chatList.scrollHeight - chatList.scrollTop - chatList.clientHeight < 80; d.messages.forEach(add); if (d.messages.length && near) toBottom(); markSeen(d.seenUpTo); }
    } catch {}
    setTimeout(poll, 15000);
  };
  setTimeout(poll, 15000);
}

// E-IMZO: imzolash oynasi faqat kerakli sahifada yuklanadi (public/esign.js)
if (document.querySelector("[data-esign]")) import("/esign.js").catch(() => {});
// Kompaniya arxivi: skaner / PDF’dan to‘ldirish va fayl biriktirish (public/scan.js — faqat bosilganda yuklanadi)
document.addEventListener("click", e => { const b = e.target.closest("[data-scan]"); if (b && !b.disabled){ e.preventDefault(); import("/scan.js").then(m => m.pick(b)).catch(() => {}); } });
// Imzoni kod bo‘yicha tekshirish (/imzo): forma sahifaga o‘tadi (CSP form-action 'none' — yuborish JavaScript orqali)
for (const f of document.querySelectorAll("form[data-goto]")) f.addEventListener("submit", e => {
  e.preventDefault();
  const v = f.elements.code.value.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (v) location.assign(f.dataset.goto + encodeURIComponent(v));
  else f.elements.code.focus();
});
