// Kompaniya arxivi: skaner yoki PDF’dan shartnoma maydonlarini to‘ldirish (server/archive.js, POST /api/company/scan).
// PDF: matnli bo‘lsa — matn shu brauzerda pdf.js bilan olinadi; skanerlangan bo‘lsa — birinchi 3 sahifa rasmga aylantirilib, serverda OCR qilinadi.
// Rasm: JPEG ga siqiladi (2400 px). Taklif qilingan qiymatlar faqat BO‘SH maydonlarga yoziladi va belgilanadi — foydalanuvchi tekshirib saqlaydi.
// Matnlar faqat textContent orqali.
import { makeT } from "/i18n.js";

const t = makeT(document.documentElement.dataset.lang || "uz");
const MAX = 10 * 1024 * 1024, PAGES = 3, FIELDS = ["title", "party", "party_inn", "number", "amount", "currency", "start_date", "due_date"];
const isPdf = f => f.type === "application/pdf" || /\.pdf$/i.test(f.name || "");
const asDataUrl = blob => new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => bad(r.error); r.readAsDataURL(blob); });

function toJpeg(canvas){ let q = 0.86, u = canvas.toDataURL("image/jpeg", q); while (u.length > 3_000_000 && q > 0.4){ q -= 0.12; u = canvas.toDataURL("image/jpeg", q); } return u; }
async function shrink(file, maxSide = 2400){
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
  return toJpeg(c);
}
async function readPdf(file, base){
  const pdfjs = await import(`${base}/pdf.min.mjs`); pdfjs.GlobalWorkerOptions.workerSrc = `${base}/pdf.worker.min.mjs`;
  let doc;
  try { doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false, cMapUrl: `${base}/cmaps/`, cMapPacked: true, standardFontDataUrl: `${base}/standard_fonts/` }).promise; }
  catch (e){ throw new Error(t(e?.name === "PasswordException" ? "pdfPassword" : "pdfBad")); }
  try {
    let text = "";
    for (let i = 1; i <= Math.min(doc.numPages, 8); i++) text += (await (await doc.getPage(i)).getTextContent()).items.map(it => (it.str || "") + (it.hasEOL ? "\n" : " ")).join("") + "\n\n";
    if (text.replace(/\s/g, "").length >= 40) return { text: text.slice(0, 60000) };
    const images = [];
    for (let i = 1; i <= Math.min(doc.numPages, PAGES); i++){
      const page = await doc.getPage(i), v1 = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: Math.min(4, 2000 / Math.max(v1.width, v1.height)) });
      const c = document.createElement("canvas"); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
      const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: g, viewport: vp, background: "#ffffff" }).promise;
      images.push(toJpeg(c));
    }
    return { images };
  } finally { doc.destroy(); }
}
function say(out, text, cls = ""){ out.replaceChildren(); const p = document.createElement("p"); p.className = `small ${cls}`; p.textContent = text; out.append(p); return p; }

async function run(btn, file){
  const box = btn.closest(".scanrow, .filesbox"), out = box.querySelector("[data-scan-out]");
  if (!file) return;
  const pdf = isPdf(file);
  if (!pdf && !/^image\//.test(file.type || "")) return say(out, t("scanType"), "err");
  if (file.size > MAX) return say(out, t("scanBig"), "err");
  const label = btn.textContent;
  btn.disabled = true; box.setAttribute("aria-busy", "true"); btn.textContent = t(pdf ? "pdfReading" : "photoReading");
  say(out, t("scanWait"));
  try {
    const body = { name: file.name, record: btn.dataset.record || undefined };
    if (pdf){ body.file = await asDataUrl(file); Object.assign(body, await readPdf(file, btn.dataset.pdfjs)); }
    else body.file = await shrink(file).catch(() => { throw new Error(t("photoBadFile")); });
    const r = await fetch("/api/company/scan", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || t("errServer"));
    if (btn.dataset.record){ location.reload(); return; }
    // Yangi yozuv formasi: faqat bo‘sh maydonlarga, belgilab
    const form = document.querySelector("#forma form[data-api='/api/company/records']"), got = [];
    for (const k of FIELDS){
      const el = form?.elements[k], v = d.fields?.[k];
      if (!el || v == null || v === "") continue;
      if (el.tagName === "SELECT" ? (k === "currency" && el.value !== v) : !el.value.trim()){
        el.value = v; el.dispatchEvent(new Event("input", { bubbles: true }));
        el.closest(".field")?.classList.add("autofill"); got.push(el.labels?.[0]?.textContent?.trim() || k);
      }
    }
    if (form){
      let h = form.querySelector("input[name='file_id']");
      if (!h){ h = document.createElement("input"); h.type = "hidden"; h.name = "file_id"; form.prepend(h); }
      h.value = String(d.id);
    }
    const msg = got.length ? t("scanFilled", { f: d.name, list: got.join(", ") }) : t("scanNone", { f: d.name });
    say(out, "✓ " + msg, "ok");
    if (d.lowQuality){ const w = document.createElement("p"); w.className = "small warn"; w.textContent = t("scanLow"); out.append(w); }
    (form?.querySelector(".autofill input, .autofill select") || form?.querySelector("input:not([type=hidden])"))?.focus();
  } catch (e){ say(out, e.message, "err"); }
  finally { btn.disabled = false; box.removeAttribute("aria-busy"); btn.textContent = label; }
}

/** Fayl tanlash oynasini ochish (account.js: [data-scan] bosilganda). */
export function pick(btn){
  const inp = Object.assign(document.createElement("input"), { type: "file", accept: "application/pdf,.pdf,image/jpeg,image/png,image/webp,image/heic" });
  inp.addEventListener("change", () => run(btn, inp.files?.[0]), { once: true });
  inp.click();
}
