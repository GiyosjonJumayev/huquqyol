// Sessiya: «Chiqish» tugmasi (navbar menyusi, «Hisobim» va admin sarlavhasi, 403 sahifasi) — barcha sahifalarda bir xil.
// <button data-logout [data-next="/kirish"]> — serverda sessiya o‘chiriladi, keyin bosh sahifaga (yoki data-next ga) o‘tiladi.
document.addEventListener("click", async e => {
  const b = e.target.closest("[data-logout]"); if (!b) return;
  e.preventDefault();
  b.disabled = true;
  // Umumiy kompyuterda keyingi odam mijozlar ma’lumotini ko‘rmasin: kabinet nusxasi brauzerdan o‘chiriladi (serverda saqlangan)
  try { for (const k of Object.keys(localStorage)) if (k.startsWith("huquqyol:pro")) localStorage.removeItem(k); } catch {}
  try { await fetch("/api/auth/logout", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}", credentials: "same-origin" }); } catch {}
  location.assign(b.dataset.next || "/");
});

// 🔔 Bildirishnomalar soni: kirgan foydalanuvchida sahifa ochilganda va oynaga qaytilganda (faqat son, matn yo‘q)
const T_NT = { uz: ["Bildirishnomalar", "ta yangi"], cyr: ["Билдиришномалар", "та янги"], ru: ["Уведомления", "новых"] };
let bellBusy = false, bellOff = false;
async function refreshBell(){
  if (bellBusy || bellOff || !document.querySelector(".navbar[data-auth]") || !document.querySelector("[data-bell]")) return;
  bellBusy = true;
  try {
    const r = await fetch("/api/notifications?faqat=son", { credentials: "same-origin" });
    if (!r.ok){ r.body?.cancel().catch(() => {}); if (r.status === 401) bellOff = true; return; }   // tanani yopamiz (so‘rov ochiq qolmasin); sessiya yo‘q — qayta so‘ramaymiz
    const n = Number((await r.json()).unread) || 0, [name, word] = T_NT[document.documentElement.dataset.lang] || T_NT.uz;
    document.querySelectorAll("[data-bell]").forEach(a => {
      const b = a.querySelector("[data-bell-n]"); b.textContent = n > 99 ? "99+" : String(n); b.hidden = !n;
      a.setAttribute("aria-label", n ? `${name}: ${n} ${word}` : name);
    });
  } catch {} finally { bellBusy = false; }
}
document.addEventListener("hy:auth", refreshBell);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") refreshBell(); });
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", refreshBell); else refreshBell();
// Bildirishnoma havolasi bosilganda — o‘qilgan (sahifa almashsa ham so‘rov yetib boradi)
document.addEventListener("click", e => {
  const a = e.target.closest("a[data-nread]"); if (!a) return;
  fetch("/api/notifications/read", { method: "POST", keepalive: true, credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: Number(a.dataset.nread) }) }).catch(() => {});
});

// Ctrl+K / ⌘K yoki «/» (matn maydonida bo‘lmasa) va navbardagi 🔍 — qidiruv oynasi (public/search.js, birinchi ochilganda yuklanadi)
const openSearch = from => import("/search.js").then(m => m.openSearch(from)).catch(() => location.assign("/"));
document.addEventListener("keydown", e => {
  const typing = e.target.closest?.("input, textarea, select, [contenteditable=true]");
  if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "k"){ e.preventDefault(); openSearch(document.activeElement); }
  else if (e.key === "/" && !typing && !e.ctrlKey && !e.metaKey && !e.altKey && !document.querySelector("dialog[open]")){ e.preventDefault(); openSearch(document.activeElement); }
});
document.addEventListener("click", e => { const b = e.target.closest("[data-search]"); if (b){ e.preventDefault(); openSearch(b); } });

// Navbar sig‘ishi: bo‘limlar, til va hisob bir qatorga sig‘masa — hammasi ☰ menyuga yig‘iladi (.navbar.compact).
// Kenglik, til, shrift darajasi va ism uzunligidan qat’i nazar hech narsa ustma-ust tushmaydi.
// JavaScript’siz holat uchun CSS dagi zaxira qoida: kirgan foydalanuvchida 1280px gacha ☰.
let lastKey = "";
function fitNav(force = false){
  const key = `${innerWidth}|${document.documentElement.dataset.fs || 0}|${document.querySelector(".navbar")?.hasAttribute("data-auth")}`;
  if (!force && key === lastKey) return;
  lastKey = key;
  for (const nb of document.querySelectorAll(".navbar")){
    nb.classList.remove("compact");
    const links = nb.querySelector(".navlinks"), right = nb.querySelector(".navright"), brand = nb.querySelector(".brand");
    if (!links || getComputedStyle(links).display === "none") continue;         // allaqachon ☰ (CSS qoidasi)
    const l = links.getBoundingClientRect(), r = right.getBoundingClientRect(), b = brand.getBoundingClientRect();
    const overflow = links.scrollWidth > links.clientWidth + 1 || l.right > r.left + 1 || b.right > l.left + 1 || r.right > nb.getBoundingClientRect().right + 1;
    nb.classList.toggle("compact", overflow);
  }
}
addEventListener("resize", () => fitNav());
addEventListener("hy:layout", () => fitNav(true));
document.fonts?.ready.then(() => fitNav(true));
fitNav(true);
