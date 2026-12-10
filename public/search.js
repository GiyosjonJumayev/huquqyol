// Ctrl+K (⌘K) qidiruv oynasi — barcha sahifalarda (public/session.js birinchi ochilganda yuklaydi).
// Combobox + listbox naqshi (WAI-ARIA): ↑ ↓ — tanlash, Enter — ochish, Esc — yopish; fokus oyna ichida, yopilganda qaytadi.
// Natijalar /api/search dan; matnlar faqat textContent orqali qo‘yiladi (XSS yo‘q). Qidiruv so‘zi hech qayerda saqlanmaydi.
import { makeT } from "/i18n.js";

const LANG = document.documentElement.dataset.lang || "uz";
const t = makeT(LANG);
const KIND = { scenario: "srScenario", norm: "srNorm", page: "srPage", case: "srCase", record: "srRecord" };
const ORDER = ["case", "record", "scenario", "norm", "page"];
let dlg, input, list, status, items = [], active = -1, seq = 0, timer = 0, opener = null, shownFor = null;

const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

function build(){
  dlg = el("dialog", { className: "cmdk", id: "cmdk" });
  dlg.setAttribute("aria-labelledby", "cmdkT");
  input = el("input", { id: "cmdkIn", type: "search", autocomplete: "off", spellcheck: false, maxLength: 100, placeholder: t("srPh") });
  input.setAttribute("role", "combobox"); input.setAttribute("aria-expanded", "true");
  input.setAttribute("aria-controls", "cmdkList"); input.setAttribute("aria-autocomplete", "list");
  list = el("ul", { id: "cmdkList", className: "cmdklist" }); list.setAttribute("role", "listbox"); list.setAttribute("aria-label", t("srTitle"));
  status = el("p", { className: "sr", id: "cmdkStatus" }); status.setAttribute("role", "status");
  const close = el("button", { type: "button", className: "cmdkx", textContent: "Esc" }); close.setAttribute("aria-label", t("srClose"));
  const label = el("label", { className: "sr", htmlFor: "cmdkIn", textContent: t("srTitle") });
  dlg.append(
    el("h2", { id: "cmdkT", className: "sr", textContent: t("srTitle") }),
    el("div", { className: "cmdkbox" }, label, input, close),
    list, status,
    el("p", { className: "cmdkfoot small muted", textContent: t("srKeys") })
  );
  document.body.append(dlg);
  close.addEventListener("click", () => dlg.close());
  dlg.addEventListener("close", () => { clearTimeout(timer); opener?.focus?.(); document.documentElement.classList.remove("cmdk-open"); });
  dlg.addEventListener("click", e => { if (e.target === dlg) dlg.close(); });               // fonni bosish — yopish
  input.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(run, 160); });
  input.addEventListener("keydown", onKey);
  list.addEventListener("mousedown", e => e.preventDefault());                               // fokus maydonda qoladi
  list.addEventListener("click", e => { const li = e.target.closest("[role=option]"); if (li) go(Number(li.dataset.i)); });
  list.addEventListener("mousemove", e => { const li = e.target.closest("[role=option]"); if (li && Number(li.dataset.i) !== active) mark(Number(li.dataset.i)); });
}

async function run(){
  const q = input.value.trim(), my = ++seq;
  try {
    const r = await fetch("/api/search", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ q }) });
    if (!r.ok) throw new Error(String(r.status));
    const d = await r.json();
    if (my !== seq) return;                                                                  // eskirgan javob
    render(d.items || [], q);
  } catch { if (my === seq) render([], q, true); }
}

function render(found, q, failed = false){
  shownFor = q;
  items = [...found].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
  list.replaceChildren();
  let last = "";
  items.forEach((x, i) => {
    if (x.kind !== last){ last = x.kind; const h = el("li", { className: "cmdkgrp", textContent: t(KIND[x.kind] || "srPage") }); h.setAttribute("role", "presentation"); list.append(h); }
    const li = el("li", { id: `cmdk-o${i}`, className: `cmdkitem k-${x.kind}` },
      el("span", { className: "cmdkt", textContent: x.title }),
      ...(x.sub ? [el("span", { className: "cmdks small muted", textContent: x.sub })] : []),
      ...(x.ext ? [el("span", { className: "cmdkext small muted", textContent: "lex.uz ↗" })] : []));
    li.setAttribute("role", "option"); li.dataset.i = i; li.setAttribute("aria-selected", "false");
    list.append(li);
  });
  if (!items.length){ const e = el("li", { className: "cmdkempty", textContent: t(failed ? "srFail" : "srNone") }); e.setAttribute("role", "presentation"); list.append(e); }
  status.textContent = failed ? t("srFail") : q ? t("srFound", { n: items.length }) : "";
  mark(items.length ? 0 : -1);
}
function mark(i){
  active = i;
  list.querySelectorAll("[role=option]").forEach(li => li.setAttribute("aria-selected", String(Number(li.dataset.i) === i)));
  if (i >= 0){ input.setAttribute("aria-activedescendant", `cmdk-o${i}`); list.querySelector(`#cmdk-o${i}`)?.scrollIntoView({ block: "nearest" }); }
  else input.removeAttribute("aria-activedescendant");
}
function go(i){
  const x = items[i]; if (!x) return;
  // Faqat o‘z saytimiz yo‘llari yoki lex.uz (server shunday qaytaradi; brauzerda ham tekshiriladi)
  const u = new URL(x.href, location.origin);
  if (x.ext){ if (u.protocol === "https:" && /(^|\.)lex\.uz$/.test(u.hostname)) window.open(u.href, "_blank", "noopener,noreferrer"); return; }
  if (u.origin !== location.origin) return;
  dlg.close();
  location.assign(u.pathname + u.search + u.hash);
}
async function onKey(e){
  if (e.isComposing) return;
  if (e.key === "ArrowDown" || e.key === "ArrowUp"){
    e.preventDefault(); if (!items.length) return;
    mark((active + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length);
  } else if (e.key === "Home" && e.ctrlKey){ e.preventDefault(); mark(0); }
  else if (e.key === "End" && e.ctrlKey){ e.preventDefault(); mark(items.length - 1); }
  else if (e.key === "Enter"){
    e.preventDefault();
    // Tez yozib Enter bosilsa: ro‘yxat hali eski so‘rovniki — avval yangi natijani kutamiz (aks holda noto‘g‘ri band ochilardi)
    const q = input.value.trim();
    if (q !== shownFor){ clearTimeout(timer); await run(); if (q !== shownFor || input.value.trim() !== q || !dlg.open) return; }
    if (active >= 0) go(active);
  }
}

/** Oynani ochish (Ctrl+K, «/» yoki navbardagi 🔍). */
export function openSearch(from = document.activeElement){
  if (!dlg) build();
  if (dlg.open) return input.focus();
  opener = from;
  dlg.showModal();
  document.documentElement.classList.add("cmdk-open");
  input.value = ""; shownFor = null; input.focus();
  run();
}
