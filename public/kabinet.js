// Yurist Pro kabineti: mijozlar va ishlar kartotekasi, muddatlar kalendari, o‘z blankasi va shablonlari,
// tashkilot hujjatlari kutubxonasi, katalogdagi profil. Ma’lumotlar faqat shu brauzerda (localStorage) saqlanadi —
// serverga faqat foydalanuvchi o‘zi bosganda yuboriladi: hujjat yuklab olish (saqlanmaydi) va katalogga ariza.
import { esc } from "/shared.js";
import { toCyrillic as toCyr } from "/translit.js";
import { normLang, fmtDate } from "/i18n.js";
import { createPractice } from "/practice.js";

const root = document.getElementById("kab");
const LANG = normLang(root.dataset.lang), RU = LANG === "ru";
const L = (uz, ru) => RU ? ru : LANG === "cyr" ? toCyr(uz) : uz;
// Ikki joy: shaxsiy kabinet va jamoa kartotekasi (/kabinet?joy=jamoa) — alohida saqlanadi
const UID = root.dataset.uid || "", TEAM = "team" in root.dataset && new URLSearchParams(location.search).get("joy") === "jamoa";
const KEY = TEAM ? "huquqyol:pro:jamoa" : "huquqyol:pro", API_CAB = TEAM ? "/api/team/cabinet" : "/api/cabinet";
let MEMBERS = [];
const iso = (d = new Date()) => { const z = n => String(n).padStart(2, "0"); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; };
const uid = () => Math.random().toString(36).slice(2, 10);
const dt = s => s ? fmtDate(new Date(s + "T00:00:00"), RU ? "ru" : "uz") : "";
const showDate = s => LANG === "cyr" ? toCyr(dt(s)) : dt(s);

const EMPTY = () => ({ v:1, plan:"pro", since: iso(), clients:[], cases:[], letterhead:{ on:false, lines:["", "", "", ""] }, templates:[], org:{ name:"", docs:[] }, profile:{}, areas:[], saved:[],
  fees:[], payments:[], billing:{ rate:0, currency:"UZS", next:1 }, timer:null });
// Boshqa hisobning shu brauzerda qolgan nusxasi hech qachon ishlatilmaydi
function load(){ try { const d = JSON.parse(localStorage.getItem(KEY)); return d && (!d.uid || d.uid === UID) ? { ...EMPTY(), ...d, uid: UID } : { ...EMPTY(), uid: UID }; } catch { return { ...EMPTY(), uid: UID }; } }
let S = load();
// Saqlash: brauzerda (darhol) va hisobda (1,5 soniyadan keyin) — boshqa qurilmada ham ochiladi
const SYNC = root.dataset.sync === "1";
let syncT = null, syncState = "";
function setSync(st){ syncState = st; const el = document.getElementById("syncState"); if (el) el.textContent = SYNC_TEXT[st] ? L(...SYNC_TEXT[st]) : ""; }
const SYNC_TEXT = { saving:["Saqlanmoqda…", "Сохранение…"], saved:["✓ Hisobingizda saqlandi", "✓ Сохранено в аккаунте"], error:["Hisobga saqlanmadi — internetni tekshiring (ma’lumot brauzerda bor)", "Не сохранено в аккаунте — проверьте интернет (данные есть в браузере)"] };
// Oxirgi server holati (BASE): ikki qurilma yoki hamkasb bir vaqtda yozsa, 409 keladi — uch tomonlama birlashtirib qayta yuboramiz
let BASE = null, VERSION = 0, STAMP = null, pushing = false, again = false;
const copy = x => JSON.parse(JSON.stringify(x));
function merge3(base, mine, theirs){
  const list = (b = [], m = [], t = []) => {
    const key = x => JSON.stringify(x), B = new Map(b.map(x => [x.id, key(x)])), M = new Map(m.map(x => [x.id, x])), T = new Set(t.map(x => x.id));
    const out = t.filter(x => M.has(x.id) || !B.has(x.id) || key(x) !== B.get(x.id))               // men o‘chirgan va boshqalar tegmagan — o‘chadi
      .map(x => M.has(x.id) && key(M.get(x.id)) !== B.get(x.id) ? M.get(x.id) : x);               // men o‘zgartirgan — meniki
    return [...m.filter(x => !T.has(x.id) && (!B.has(x.id) || key(x) !== B.get(x.id))), ...out];  // men qo‘shgan yoki tahrirlagan — qoladi
  };
  const b = base || {};
  return { ...theirs, ...mine, clients: list(b.clients, mine.clients, theirs.clients), cases: list(b.cases, mine.cases, theirs.cases), templates: list(b.templates, mine.templates, theirs.templates),
    fees: list(b.fees, mine.fees, theirs.fees), payments: list(b.payments, mine.payments, theirs.payments),
    billing: { ...(theirs.billing || {}), ...(mine.billing || {}), next: Math.max(mine.billing?.next || 1, theirs.billing?.next || 1) },
    org: { name: mine.org?.name || theirs.org?.name || "", docs: list(b.org?.docs, mine.org?.docs, theirs.org?.docs) } };
}
async function getServer(){
  const r = await fetch(API_CAB, { credentials:"same-origin" });
  if (!r.ok) throw Object.assign(new Error("get"), { status: r.status });
  const d = await r.json();
  if (d.members) MEMBERS = d.members;
  return d;
}
async function pushServer(){
  if (pushing){ again = true; return; }
  pushing = true;
  try {
    setSync("saving");
    for (let i = 0; ; i++){
      const sent = copy(S);
      const r = await fetch(API_CAB, { method:"POST", headers:{ "Content-Type":"application/json" }, body: JSON.stringify(TEAM ? { data: sent, version: VERSION } : { data: sent, base: STAMP }), credentials:"same-origin" });
      if (r.status === 409 && i < 4){
        const d = await getServer();
        S = { ...EMPTY(), ...merge3(BASE, S, { ...EMPTY(), ...(d.data || {}) }), uid: UID };
        BASE = copy(d.data || EMPTY()); VERSION = d.version || 0; STAMP = d.updatedAt;
        if (!panel.contains(document.activeElement) || document.activeElement === panel) go(tab);   // yozayotgan odamga xalaqit bermaymiz
        continue;
      }
      if (!r.ok) throw 0;
      const d = await r.json(); BASE = sent; VERSION = d.version || 0; STAMP = d.updatedAt;
      break;
    }
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {}
    setSync("saved");
  } catch { setSync("error"); }
  finally { pushing = false; if (again){ again = false; pushServer(); } }
}
const save = () => {
  S.savedAt = new Date().toISOString();
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {}
  if (SYNC){ clearTimeout(syncT); syncT = setTimeout(pushServer, 1500); }
};

// Ma’lumotlar: holatlar va qonunlar (meta), hududlar (sudlar bazasi)
let META = null, COURTS = null;
const getMeta = () => fetch("/api/meta").then(r => r.json()).then(m => (META = m)).catch(() => null);
const getCourts = () => fetch("/api/courts").then(r => r.json()).then(c => (COURTS = c)).catch(() => null);
const EXTRA_AREAS = [["jinoyat", "Jinoyat ishlari", "Уголовные дела"], ["soliq", "Soliq", "Налоги"], ["biznes", "Biznes va korporativ", "Бизнес и корпоративное право"],
  ["shartnoma", "Shartnomalar", "Договоры"], ["meros", "Meros", "Наследство"], ["yer", "Yer va ko‘chmas mulk", "Земля и недвижимость"]];

const TABS = [
  ["umumiy", "Umumiy", "Обзор"], ["yonalish", "Yo‘nalishim", "Моё направление"], ["mijozlar", "Mijozlar", "Клиенты"], ["ishlar", "Ishlar", "Дела"], ["kalendar", "Kalendar", "Календарь"], ["hisob", "Vaqt va hisob", "Время и счета"],
  ["blanka", "Blanka", "Бланк"], ["shablonlar", "Shablonlar", "Шаблоны"], ["tashkilot", "Tashkilot hujjatlari", "Документы организации"], ["profil", "Katalog profili", "Профиль в каталоге"]
];
const STAGES = [["prep", "Tayyorgarlik", "Подготовка"], ["pre", "Sudgacha", "Досудебная стадия"], ["court", "Sudda", "В суде"], ["exec", "Ijroda", "Исполнение"], ["closed", "Yopilgan", "Закрыто"]];
const DOC_TYPES = [["nizom", "Nizom (ustav)", "Устав (положение)"], ["qoida", "Ichki qoida", "Внутреннее правило"], ["buyruq", "Buyruq", "Приказ"],
  ["yoriqnoma", "Lavozim yo‘riqnomasi", "Должностная инструкция"], ["shablon", "Ichki shablon", "Внутренний шаблон"], ["qonun", "Qonun yoki normativ hujjat", "Закон или нормативный акт"]];
const opt = (list, cur) => list.map(([v, uz, ru]) => `<option value="${esc(v)}"${v === cur ? " selected" : ""}>${esc(L(uz, ru))}</option>`).join("");
const name = (list, v) => { const x = list.find(i => i[0] === v); return x ? L(x[1], x[2]) : ""; };

// ---------- Qobiq ----------
let tab = TABS.some(t => t[0] === location.hash.slice(1)) ? location.hash.slice(1) : "umumiy";
root.innerHTML = `<h1>${esc(L("Yurist kabineti", "Кабинет юриста"))} ${TEAM ? `<span class="tag pro">${esc(L("Jamoa", "Команда"))}</span>` : `<span class="tag pro">Pro</span>`}</h1>
  ${"team" in root.dataset ? `<p class="pview" role="group" aria-label="${esc(L("Qaysi kartoteka", "Какая картотека"))}"><a class="chipbtn" href="/kabinet"${TEAM ? "" : ` aria-current="page"`}>${esc(L("Shaxsiy", "Личная"))}</a><a class="chipbtn" href="/kabinet?joy=jamoa"${TEAM ? ` aria-current="page"` : ""}>${esc(L("Jamoa", "Команда"))}</a></p>` : ""}
  <p class="note">${esc(L("Ma’lumotlar hisobingizda saqlanadi va boshqa qurilmalarda ham ochiladi. Zaxira nusxa — «Umumiy» bo‘limida.", "Данные хранятся в вашем аккаунте и открываются на других устройствах. Резервная копия — в разделе «Обзор»."))} <span class="syncstate" id="syncState" aria-live="polite"></span></p>
  <nav class="kabtabs" role="tablist" aria-label="${esc(L("Kabinet bo‘limlari", "Разделы кабинета"))}">${TABS.map(([id, uz, ru]) => `<a role="tab" href="#${id}" data-tab="${id}">${esc(L(uz, ru))}</a>`).join("")}</nav>
  <section id="panel" class="kabpanel" role="tabpanel" tabindex="-1"></section><div class="sr" aria-live="polite" id="kabLive"></div>`;
const panel = document.getElementById("panel");
const say = m => { const l = document.getElementById("kabLive"); l.textContent = ""; setTimeout(() => { l.textContent = m; }, 30); };
function go(id, focus){
  tab = id;
  if (location.hash.slice(1) !== id) history.replaceState(null, "", "#" + id);
  document.querySelectorAll(".kabtabs a").forEach(a => a.setAttribute("aria-selected", String(a.dataset.tab === id)));
  panel.innerHTML = (VIEWS[id] || VIEWS.umumiy)();
  AFTER[id]?.();
  if (focus) panel.focus();
}
window.addEventListener("hashchange", () => { const id = location.hash.slice(1); if (TABS.some(t => t[0] === id) && id !== tab) go(id, true); });

// ---------- Yordamchilar ----------
const deadlines = () => S.cases.flatMap(c => (c.deadlines || []).map(d => ({ ...d, case: c }))).sort((a, b) => a.date.localeCompare(b.date));
const daysTo = s => Math.round((new Date(s + "T00:00:00") - new Date(iso() + "T00:00:00")) / 864e5);
const clientName = id => S.clients.find(c => c.id === id)?.name || "";
const scnTitle = id => META?.scenarios.find(s => s.id === id)?.title || "";
function download(blob, file){ const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = file; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
const letterhead = () => S.letterhead.on ? S.letterhead.lines.map(s => s.trim()).filter(Boolean) : [];
async function customDoc(title, text, fmt, extra = {}){
  const r = await fetch(`/api/custom/${fmt}`, { method:"POST", headers:{ "Content-Type":"application/json" }, body: JSON.stringify({ title, text, letterhead: letterhead(), lang: LANG, ...extra }) });
  if (!r.ok){ let m = L("Nimadir ishlamadi. Qayta urinib ko‘ring.", "Что-то пошло не так. Попробуйте ещё раз."); try { m = (await r.json()).error || m; } catch {} throw new Error(m); }
  download(await r.blob(), `${(title || "hujjat").replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 60)}.${fmt}`);
}
// ---------- Vaqt va hisob-kitob ----------
const CURS = [["UZS", "so‘m", "сум"], ["USD", "USD", "USD"], ["EUR", "EUR", "EUR"], ["RUB", "RUB", "RUB"]];
const BL = () => ({ rate: 0, currency: "UZS", next: 1, ...(S.billing || {}) });
const num = v => { const n = Number(String(v ?? "").replace(/\s/g, "").replace(",", ".")); return Number.isFinite(n) && n >= 0 ? n : 0; };
const r2 = n => Math.round(n * 100) / 100;
const grp = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
const money = n => { const c = BL().currency; return `${grp(n)} ${c === "UZS" ? L("so‘m", "сум") : c}`; };
const hrs = n => String(r2(n)).replace(".", ",");
function caseMoney(id){
  const f = (S.fees || []).filter(x => x.caseId === id), p = (S.payments || []).filter(x => x.caseId === id);
  const billed = r2(f.reduce((s, x) => s + num(x.amount), 0)), paid = r2(p.reduce((s, x) => s + num(x.amount), 0));
  return { fees: f, hours: r2(f.reduce((s, x) => s + num(x.hours), 0)), billed, paid, debt: Math.max(0, r2(billed - paid)) };
}
function feeTotals(){
  const m = iso().slice(0, 7), f = S.fees || [], p = S.payments || [];
  const month = f.filter(x => (x.date || "").startsWith(m));
  const debt = r2(S.cases.reduce((s, c) => s + caseMoney(c.id).debt, 0));
  return { mAmount: r2(month.reduce((s, x) => s + num(x.amount), 0)), mHours: r2(month.reduce((s, x) => s + num(x.hours), 0)),
    mPaid: r2(p.filter(x => (x.date || "").startsWith(m)).reduce((s, x) => s + num(x.amount), 0)), debt };
}
const caseTitle = id => S.cases.find(c => c.id === id)?.title || L("(o‘chirilgan ish)", "(удалённое дело)");
const elapsed = t => { const s = Math.max(0, Math.floor((Date.now() - t.start) / 1000)), z = n => String(n).padStart(2, "0"); return `${z(Math.floor(s / 3600))}:${z(Math.floor(s / 60) % 60)}:${z(s % 60)}`; };
async function feeDoc(caseId, kind, fmt){
  const c = S.cases.find(x => x.id === caseId), m = caseMoney(caseId), client = clientName(c?.clientId);
  if (!c) return;
  if (!client) throw new Error(L("Avval ishga mijoz biriktiring («Ishlar» → yangi ish yoki mijoz).", "Сначала привяжите клиента к делу (раздел «Дела»)."));
  if (!m.fees.length) throw new Error(L("Bu ish bo‘yicha xizmat yozuvi yo‘q.", "По этому делу нет записей об услугах."));
  const b = BL(), number = String(b.next);
  const r = await fetch(`/api/lawyer/act/${fmt}`, { method:"POST", headers:{ "Content-Type":"application/json" }, credentials:"same-origin",
    body: JSON.stringify({ kind, number, date: iso(), from: letterhead()[0] || "", client, caseTitle: c.title + (c.number ? ` (№ ${c.number})` : ""), currency: b.currency, lang: LANG,
      paid: m.paid, letterhead: letterhead(), rows: [...m.fees].sort((x, y) => (x.date || "").localeCompare(y.date || "")).slice(-120).map(f => ({ date: f.date, desc: f.desc, hours: f.hours === "" || f.hours == null ? null : num(f.hours), amount: num(f.amount) })) }) });
  if (!r.ok){ let m2 = L("Nimadir ishlamadi. Qayta urinib ko‘ring.", "Что-то пошло не так. Попробуйте ещё раз."); try { m2 = (await r.json()).error || m2; } catch {} throw new Error(m2); }
  download(await r.blob(), `${kind === "act" ? L("dalolatnoma", "akt") : L("hisob", "schet")}-${number}.${fmt}`);
  S.billing = { ...b, next: b.next + 1 }; save();
}
function feeCsv(){
  const cell = v => { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",;\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const rows = [["date", "case", "client", "type", "description", "hours", "amount", "currency"].join(","),
    ...(S.fees || []).map(f => { const c = S.cases.find(x => x.id === f.caseId); return [f.date, c?.title, clientName(c?.clientId), "fee", f.desc, f.hours ?? "", num(f.amount), BL().currency].map(cell).join(","); }),
    ...(S.payments || []).map(p => { const c = S.cases.find(x => x.id === p.caseId); return [p.date, c?.title, clientName(c?.clientId), "payment", p.note, "", num(p.amount), BL().currency].map(cell).join(","); })];
  download(new Blob(["\uFEFF" + rows.join("\r\n")], { type:"text/csv" }), `huquqyol-hisob-${iso()}.csv`);
}
let timerTick = null;

const field = (id, label, input, hint = "") => `<div class="field"><label for="${id}">${esc(label)}</label>${input}${hint ? `<span class="hint">${esc(hint)}</span>` : ""}</div>`;
const inp = (id, v = "", attrs = "") => `<input id="${id}" value="${esc(v)}" ${attrs}>`;
const empty = t => `<p class="empty">${esc(t)}</p>`;

// ---------- Bo‘limlar ----------
const practice = createPractice({ L, LANG, state: () => S, save, say, go, showDate, iso, customDoc });
const VIEWS = {
  yonalish: () => practice.view(),
  umumiy(){
    const dl = deadlines().filter(d => !d.done), over = dl.filter(d => daysTo(d.date) < 0).length, week = dl.filter(d => daysTo(d.date) >= 0 && daysTo(d.date) <= 7).length;
    return `<div class="kabstats">
        <div class="stattile"><div class="stv">${S.clients.length}</div><div class="stl">${esc(L("Mijozlar", "Клиенты"))}</div></div>
        <div class="stattile"><div class="stv">${S.cases.filter(c => c.stage !== "closed").length}</div><div class="stl">${esc(L("Faol ishlar", "Активные дела"))}</div></div>
        <div class="stattile${week ? " warnt" : ""}"><div class="stv">${week}</div><div class="stl">${esc(L("7 kun ichidagi muddatlar", "Сроки в ближайшие 7 дней"))}</div></div>
        <div class="stattile${over ? " badt" : ""}"><div class="stv">${over}</div><div class="stl">${esc(L("O‘tib ketgan muddatlar", "Просроченные сроки"))}</div></div>
        <a class="stattile" href="#hisob"><div class="stv">${esc(money(feeTotals().debt))}</div><div class="stl">${esc(L("Mijozlar qarzi", "Долг клиентов"))}</div></a></div>
      <p class="rowbtn"><a class="btn ghost" href="/hisob/tolovlar">${esc(L("Obuna va to‘lovlar", "Подписка и оплата"))}</a>${"team" in root.dataset ? `<a class="btn ghost" href="/jamoa">${esc(L("Jamoa a’zolari", "Участники команды"))}</a>` : ""}</p>
      <h2 class="sec">${esc(L("Zaxira nusxa", "Резервная копия"))}</h2>
      <p>${esc(L("Ma’lumotlar hisobingizda va shu brauzerda saqlanadi. Yo‘qotmaslik uchun vaqti-vaqti bilan faylga ham saqlab qo‘ying.", "Данные хранятся в вашем аккаунте и в этом браузере. Для надёжности иногда сохраняйте их и в файл."))}</p>
      <div class="rowbtn"><button class="btn primary" type="button" data-act="export">${esc(L("Faylga saqlash (JSON)", "Сохранить в файл (JSON)"))}</button>
        <label class="btn ghost filebtn">${esc(L("Fayldan tiklash", "Восстановить из файла"))}<input type="file" accept="application/json,.json" id="importFile" class="sr"></label></div>`;
  },
  mijozlar(){
    return `<form class="card kform" data-form="client"><h2>${esc(L("Yangi mijoz", "Новый клиент"))}</h2>
        ${field("c_name", L("F.I.Sh. yoki tashkilot nomi", "ФИО или название организации"), inp("c_name", "", 'required maxlength="160" autocomplete="off"'))}
        ${field("c_phone", L("Telefon", "Телефон"), inp("c_phone", "", 'type="tel" maxlength="40" autocomplete="off"'))}
        ${field("c_note", L("Izoh", "Заметка"), `<textarea id="c_note" maxlength="1000"></textarea>`)}
        <button class="btn primary" type="submit">${esc(L("Qo‘shish", "Добавить"))}</button></form>
      <h2 class="sec">${esc(L("Mijozlar", "Клиенты"))} (${S.clients.length})</h2>
      ${S.clients.length ? `<ul class="klist">${S.clients.map(c => { const n = S.cases.filter(x => x.clientId === c.id).length;
        return `<li><div><b>${esc(c.name)}</b>${c.phone ? ` · <span class="mono">${esc(c.phone)}</span>` : ""}<br><span class="muted">${esc(c.note || "")}</span></div>
          <div class="rowbtn"><span class="small muted">${esc(L(`${n} ta ish`, `дел: ${n}`))}</span><button class="linkbtn" type="button" data-act="delClient" data-id="${c.id}">${esc(L("O‘chirish", "Удалить"))}</button></div></li>`; }).join("")}</ul>`
        : empty(L("Hali mijoz yo‘q.", "Клиентов пока нет."))}`;
  },
  ishlar(){
    const scen = META ? META.scenarios.map(s => [s.id, s.title, s.title]) : [];
    return `<form class="card kform" data-form="case"><h2>${esc(L("Yangi ish", "Новое дело"))}</h2>
        ${field("k_title", L("Ish nomi", "Название дела"), inp("k_title", "", 'required maxlength="200" autocomplete="off"'), L("Masalan: Karimov — ish haqini undirish", "Например: Каримов — взыскание зарплаты"))}
        <div class="grid2">
        ${field("k_client", L("Mijoz", "Клиент"), `<select id="k_client"><option value="">—</option>${S.clients.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join("")}</select>`)}
        ${field("k_scn", L("Holat turi (HuquqYo‘l)", "Тип ситуации (HuquqYo‘l)"), `<select id="k_scn"><option value="">—</option>${scen.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join("")}</select>`)}
        ${field("k_court", L("Sud yoki organ", "Суд или орган"), inp("k_court", "", 'maxlength="200" autocomplete="off"'))}
        ${field("k_num", L("Ish raqami", "Номер дела"), inp("k_num", "", 'maxlength="60" autocomplete="off"'))}
        ${field("k_stage", L("Bosqich", "Стадия"), `<select id="k_stage">${opt(STAGES, "prep")}</select>`)}
        ${field("k_dl", L("Birinchi muddat", "Первый срок"), inp("k_dl", "", 'type="date"'))}
        </div>
        ${field("k_dlnote", L("Muddat nimaga", "Что за срок"), inp("k_dlnote", "", 'maxlength="160" autocomplete="off"'), L("Masalan: sudga da’vo berish", "Например: подать иск в суд"))}
        <button class="btn primary" type="submit">${esc(L("Ish qo‘shish", "Добавить дело"))}</button></form>
      <h2 class="sec">${esc(L("Ishlar", "Дела"))} (${S.cases.length})</h2>
      ${S.cases.length ? S.cases.map(c => `<article class="card kcase" aria-labelledby="h_${c.id}">
        <div class="kchead"><h3 id="h_${c.id}">${esc(c.title)}</h3><select data-act="stage" data-id="${c.id}" aria-label="${esc(L("Bosqich", "Стадия"))}">${opt(STAGES, c.stage)}</select></div>
        <p class="muted">${[clientName(c.clientId), scnTitle(c.scenario), c.court, c.number && `№ ${c.number}`].filter(Boolean).map(esc).join(" · ")}</p>
        ${TEAM && MEMBERS.length ? `<div class="field kassign"><label for="as_${c.id}">${esc(L("Mas’ul", "Ответственный"))}</label><select id="as_${c.id}" data-act="assign" data-id="${c.id}"><option value="">—</option>${MEMBERS.map(m => `<option value="${esc(m.id)}"${m.id === c.assignee ? " selected" : ""}>${esc(m.name)}</option>`).join("")}</select></div>` : ""}
        <ul class="kdl">${(c.deadlines || []).map(d => `<li class="${d.done ? "done" : daysTo(d.date) < 0 ? "over" : daysTo(d.date) <= 7 ? "soon" : ""}">
          <label><input type="checkbox" data-act="dlDone" data-case="${c.id}" data-id="${d.id}"${d.done ? " checked" : ""}> <b>${esc(showDate(d.date))}</b> — ${esc(d.note || "")}</label>
          <button class="linkbtn" type="button" data-act="delDl" data-case="${c.id}" data-id="${d.id}">${esc(L("O‘chirish", "Удалить"))}</button></li>`).join("")}</ul>
        ${c.tasks?.length ? `<details class="ktasks"${c.tasks.some(t => !t.done) ? " open" : ""}><summary>${esc(L("Ish ro‘yxati", "Чек-лист"))}: ${c.tasks.filter(t => t.done).length}/${c.tasks.length}</summary><ul class="kdl">${c.tasks.map(t => `<li class="${t.done ? "done" : ""}"><label><input type="checkbox" data-act="taskDone" data-case="${c.id}" data-id="${t.id}"${t.done ? " checked" : ""}> ${esc(t.text)}</label></li>`).join("")}</ul></details>` : ""}
        <form class="inline" data-form="dl" data-case="${c.id}"><input type="date" required aria-label="${esc(L("Muddat sanasi", "Дата срока"))}" name="date">
          <input name="note" maxlength="160" placeholder="${esc(L("Muddat nimaga", "Что за срок"))}" aria-label="${esc(L("Muddat nimaga", "Что за срок"))}">
          <button class="btn ghost" type="submit">${esc(L("Muddat qo‘shish", "Добавить срок"))}</button></form>
        <p class="rowbtn"><button class="linkbtn" type="button" data-act="delCase" data-id="${c.id}">${esc(L("Ishni o‘chirish", "Удалить дело"))}</button></p>
      </article>`).join("") : empty(L("Hali ish yo‘q. HuquqYo‘lda reja tuzganingizda muddatni shu yerga qo‘shing.", "Дел пока нет. Добавьте сроки из плана HuquqYo‘l сюда."))}`;
  },
  kalendar(){
    const dl = deadlines().filter(d => !d.done);
    const groups = new Map();
    for (const d of dl){ const k = d.date.slice(0, 7); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(d); }
    const month = k => { const s = fmtDate(new Date(k + "-01T00:00:00"), RU ? "ru" : "uz").replace(/^\d+[-\s]?/, ""); return LANG === "cyr" ? toCyr(s) : s; };
    return `<p>${esc(L("Barcha ishlar bo‘yicha bajarilmagan muddatlar. Telefoningiz kalendariga qo‘shish uchun .ics faylni yuklab oling.", "Все невыполненные сроки по делам. Скачайте .ics, чтобы добавить их в календарь телефона."))}</p>
      <p><button class="btn primary" type="button" data-act="ics"${dl.length ? "" : " disabled"}>${esc(L("Kalendarga eksport (.ics)", "Экспорт в календарь (.ics)"))}</button></p>
      ${dl.length ? [...groups].map(([k, list]) => `<h2 class="sec">${esc(month(k))}</h2><ul class="kcal">${list.map(d => { const n = daysTo(d.date);
        const badge = n < 0 ? L(`${-n} kun o‘tdi`, `просрочено на ${-n} дн.`) : n === 0 ? L("Bugun", "Сегодня") : L(`${n} kun qoldi`, `осталось ${n} дн.`);
        return `<li class="${n < 0 ? "over" : n <= 7 ? "soon" : ""}"><span class="kd">${esc(showDate(d.date))}</span><span><b>${esc(d.note || "")}</b><br><span class="muted">${esc(d.case.title)}${d.case.clientId ? " · " + esc(clientName(d.case.clientId)) : ""}</span></span><span class="kb">${esc(badge)}</span></li>`; }).join("")}</ul>`).join("")
        : empty(L("Muddat yo‘q. «Ishlar» bo‘limida ishga muddat qo‘shing.", "Сроков нет. Добавьте срок к делу в разделе «Дела»."))}`;
  },
  hisob(){
    const t = feeTotals(), b = BL(), cases = S.cases.filter(c => c.stage !== "closed" || caseMoney(c.id).debt);
    const caseOpt = (cur = "") => `<option value="">—</option>${cases.map(c => `<option value="${c.id}"${c.id === cur ? " selected" : ""}>${esc(c.title)}${c.clientId ? ` · ${esc(clientName(c.clientId))}` : ""}</option>`).join("")}`;
    if (!S.cases.length) return empty(L("Avval «Ishlar» bo‘limida ish qo‘shing — keyin unga sarflangan vaqt va to‘lovlarni yozasiz.", "Сначала добавьте дело в разделе «Дела» — затем записывайте по нему время и оплаты."));
    const tm = S.timer;
    const timer = tm ? `<section class="card ktimer on" aria-labelledby="tmH"><h2 id="tmH">⏱ ${esc(caseTitle(tm.caseId))}</h2>
        <p class="ktime" id="timerOut" aria-live="off">${elapsed(tm)}</p>${tm.desc ? `<p class="muted">${esc(tm.desc)}</p>` : ""}
        <p class="rowbtn"><button class="btn primary" type="button" data-act="timerStop">${esc(L("To‘xtatish va yozish", "Остановить и записать"))}</button>
        <button class="linkbtn" type="button" data-act="timerCancel">${esc(L("Bekor qilish", "Отменить"))}</button></p></section>`
      : `<form class="card kform ktimer" data-form="timer"><h2>⏱ ${esc(L("Taymer", "Таймер"))}</h2><p class="small muted">${esc(L("Ish ustida ishlay boshlaganda yoqing — to‘xtatganda vaqt (6 daqiqalik aniqlikda) stavka bo‘yicha yoziladi. Sahifani yopsangiz ham taymer to‘xtamaydi.", "Включите, когда начинаете работу — при остановке время (с точностью 6 минут) запишется по ставке. Таймер не останавливается, даже если закрыть страницу."))}</p>
        <div class="grid2">${field("tm_case", L("Ish", "Дело"), `<select id="tm_case" required>${caseOpt()}</select>`)}${field("tm_desc", L("Nima qilinyapti", "Что делаете"), inp("tm_desc", "", 'maxlength="300" autocomplete="off"'))}</div>
        <button class="btn primary" type="submit">${esc(L("Boshlash", "Старт"))}</button></form>`;
    const rows = S.cases.map(c => ({ c, m: caseMoney(c.id) })).filter(x => x.m.fees.length || x.m.paid);
    const table = rows.length ? `<div class="tscroll" tabindex="0"><table class="ctable ftable"><caption class="sr">${esc(L("Ishlar bo‘yicha hisob-kitob", "Расчёты по делам"))}</caption><thead><tr>
        <th scope="col">${esc(L("Ish", "Дело"))}</th><th scope="col" class="numc">${esc(L("Soat", "Часы"))}</th><th scope="col" class="numc">${esc(L("Hisoblangan", "Начислено"))}</th>
        <th scope="col" class="numc">${esc(L("To‘langan", "Оплачено"))}</th><th scope="col" class="numc">${esc(L("Qarz", "Долг"))}</th><th scope="col">${esc(L("Hujjatlar", "Документы"))}</th></tr></thead>
      <tbody>${rows.map(({ c, m }) => `<tr><td><b>${esc(c.title)}</b>${c.clientId ? `<br><span class="small muted">${esc(clientName(c.clientId))}</span>` : ""}</td>
        <td class="numc">${hrs(m.hours)}</td><td class="numc">${esc(money(m.billed))}</td><td class="numc">${esc(money(m.paid))}</td>
        <td class="numc">${m.debt ? `<b class="due late">${esc(money(m.debt))}</b>` : "—"}</td>
        <td class="acts"><span class="small">${esc(L("Dalolatnoma", "Акт"))}:</span> <button class="linkbtn" type="button" data-act="feeDoc" data-id="${c.id}" data-kind="act" data-fmt="docx">Word</button> <button class="linkbtn" type="button" data-act="feeDoc" data-id="${c.id}" data-kind="act" data-fmt="pdf">PDF</button><br>
          <span class="small">${esc(L("Hisob", "Счёт"))}:</span> <button class="linkbtn" type="button" data-act="feeDoc" data-id="${c.id}" data-kind="invoice" data-fmt="docx">Word</button> <button class="linkbtn" type="button" data-act="feeDoc" data-id="${c.id}" data-kind="invoice" data-fmt="pdf">PDF</button></td></tr>`).join("")}</tbody></table></div>`
      : empty(L("Hali yozuv yo‘q. Taymerni yoqing yoki xizmatni qo‘lda kiriting.", "Записей пока нет. Включите таймер или внесите услугу вручную."));
    const log = [...(S.fees || []).map(x => ({ ...x, t: "fee" })), ...(S.payments || []).map(x => ({ ...x, t: "pay" }))].sort((a, b2) => (b2.date || "").localeCompare(a.date || "")).slice(0, 40);
    return `<div class="kabstats">
        <div class="stattile"><div class="stv">${esc(money(t.mAmount))}</div><div class="stl">${esc(L("Shu oy hisoblandi", "Начислено за месяц"))}</div></div>
        <div class="stattile"><div class="stv">${hrs(t.mHours)}</div><div class="stl">${esc(L("Shu oy soat", "Часов за месяц"))}</div></div>
        <div class="stattile"><div class="stv">${esc(money(t.mPaid))}</div><div class="stl">${esc(L("Shu oy olindi", "Получено за месяц"))}</div></div>
        <div class="stattile${t.debt ? " warnt" : ""}"><div class="stv">${esc(money(t.debt))}</div><div class="stl">${esc(L("Mijozlar qarzi", "Долг клиентов"))}</div></div></div>
      ${timer}
      <div class="grid2 kfees">
      <form class="card kform" data-form="fee"><h2>${esc(L("Xizmat yozish", "Записать услугу"))}</h2>
        ${field("f_case", L("Ish", "Дело"), `<select id="f_case" required>${caseOpt()}</select>`)}
        ${field("f_desc", L("Nima qilindi", "Что сделано"), inp("f_desc", "", 'required maxlength="300" autocomplete="off"'), L("Masalan: da’vo arizasini tayyorlash", "Например: подготовка искового заявления"))}
        <div class="grid2 tight">${field("f_date", L("Sana", "Дата"), inp("f_date", iso(), 'type="date" required'))}${field("f_hours", L("Soat", "Часы"), inp("f_hours", "", 'inputmode="decimal" maxlength="6" placeholder="1,5"'))}</div>
        ${field("f_amount", L("Summa", "Сумма"), inp("f_amount", "", 'inputmode="decimal" maxlength="16"'), b.rate ? L(`Bo‘sh qoldirsangiz: soat × ${grp(b.rate)}`, `Если пусто: часы × ${grp(b.rate)}`) : L("Qat’iy narx yoki soatlik stavkani pastda kiriting", "Фиксированная цена или укажите ставку ниже"))}
        <button class="btn primary" type="submit">${esc(L("Yozish", "Записать"))}</button></form>
      <form class="card kform" data-form="pay"><h2>${esc(L("To‘lov olindi", "Получена оплата"))}</h2>
        ${field("p_case", L("Ish", "Дело"), `<select id="p_case" required>${caseOpt()}</select>`)}
        <div class="grid2 tight">${field("p_date", L("Sana", "Дата"), inp("p_date", iso(), 'type="date" required'))}${field("p_amount", L("Summa", "Сумма"), inp("p_amount", "", 'inputmode="decimal" maxlength="16" required'))}</div>
        ${field("p_note", L("Izoh", "Примечание"), inp("p_note", "", 'maxlength="200" autocomplete="off"'), L("Masalan: naqd, bank o‘tkazmasi, Click", "Например: наличные, перевод, Click"))}
        <button class="btn primary" type="submit">${esc(L("Yozish", "Записать"))}</button></form></div>
      <h2 class="sec">${esc(L("Ishlar bo‘yicha", "По делам"))}</h2>
      <p class="small muted">${esc(L("Dalolatnoma va hisob ish bo‘yicha barcha xizmatlar bilan, blankangizda chiqadi. Raqam avtomatik oshadi. Matnni imzolashdan oldin tekshiring.", "Акт и счёт выходят на вашем бланке со всеми услугами по делу. Номер растёт автоматически. Проверьте текст перед подписанием."))}</p>
      ${table}
      <details class="card addbox"><summary><b>${esc(L("Stavka va valyuta", "Ставка и валюта"))}</b></summary>
        <form class="kform" data-form="rate"><div class="grid2 tight">${field("b_rate", L("Soatlik stavka", "Ставка в час"), inp("b_rate", b.rate || "", 'inputmode="decimal" maxlength="14"'))}
          ${field("b_cur", L("Valyuta", "Валюта"), `<select id="b_cur">${opt(CURS, b.currency)}</select>`)}${field("b_next", L("Keyingi hujjat raqami", "Номер следующего документа"), inp("b_next", b.next, 'type="number" min="1" max="999999"'))}</div>
          <button class="btn primary" type="submit">${esc(L("Saqlash", "Сохранить"))}</button></form></details>
      <h2 class="sec">${esc(L("Oxirgi yozuvlar", "Последние записи"))}</h2>
      ${log.length ? `<ul class="klist">${log.map(x => `<li><div><span class="tag${x.t === "pay" ? " ok" : ""}">${esc(x.t === "pay" ? L("to‘lov", "оплата") : L("xizmat", "услуга"))}</span> <b>${esc(showDate(x.date))}</b> · ${esc(caseTitle(x.caseId))}<br>
          <span class="muted">${esc(x.t === "pay" ? x.note || "" : x.desc || "")}${x.hours ? ` · ${hrs(num(x.hours))} ${esc(L("soat", "ч"))}` : ""}</span></div>
        <div class="rowbtn"><b>${x.t === "pay" ? "+" : ""}${esc(money(num(x.amount)))}</b><button class="linkbtn" type="button" data-act="${x.t === "pay" ? "payDel" : "feeDel"}" data-id="${x.id}">${esc(L("O‘chirish", "Удалить"))}</button></div></li>`).join("")}</ul>
        <p><button class="btn ghost" type="button" data-act="feeCsv">${esc(L("Excel (CSV) ga yuklash", "Выгрузить в Excel (CSV)"))}</button></p>` : ""}`;
  },
  blanka(){
    const lh = S.letterhead, ph = [L("Advokatlik byurosi yoki F.I.Sh.", "Адвокатское бюро или ФИО"), L("Manzil", "Адрес"), L("Telefon, e-pochta", "Телефон, эл. почта"), L("Litsenziya raqami, STIR", "Номер лицензии, ИНН")];
    return `<form class="card kform" data-form="letterhead"><h2>${esc(L("O‘z blankangiz", "Ваш бланк"))}</h2>
        <p class="muted">${esc(L("Blanka yoqilganda HuquqYo‘lda tayyorlangan barcha arizalar va o‘z shablonlaringiz shu rekvizitlar bilan chiqadi (PDF va DOCX).", "Когда бланк включён, все заявления HuquqYo‘l и ваши шаблоны выходят с этими реквизитами (PDF и DOCX)."))}</p>
        <label class="check"><input type="checkbox" id="lh_on"${lh.on ? " checked" : ""}> ${esc(L("Blankani barcha hujjatlarda ishlatish", "Использовать бланк во всех документах"))}</label>
        ${lh.lines.map((v, i) => field(`lh_${i}`, `${i + 1}-${L("qator", "строка")}`, inp(`lh_${i}`, v, `maxlength="120" placeholder="${esc(ph[i])}" autocomplete="off"`))).join("")}
        <button class="btn primary" type="submit">${esc(L("Saqlash", "Сохранить"))}</button></form>
      <h2 class="sec">${esc(L("Ko‘rinishi", "Предпросмотр"))}</h2>
      <div class="paper lhprev">${lh.lines.filter(s => s.trim()).map((s, i) => `<div class="${i ? "" : "b"}">${esc(s)}</div>`).join("") || `<div class="muted">${esc(L("Qatorlarni to‘ldiring", "Заполните строки"))}</div>`}</div>`;
  },
  shablonlar(){
    const cur = S.templates.find(t => t.id === editing) || { id:"", title:"", text:"" };
    return `<form class="card kform" data-form="tpl"><h2>${esc(cur.id ? L("Shablonni tahrirlash", "Редактирование шаблона") : L("Yangi shablon", "Новый шаблон"))}</h2>
        ${field("t_title", L("Hujjat sarlavhasi", "Заголовок документа"), inp("t_title", cur.title, 'maxlength="120" autocomplete="off"'), L("Masalan: ADVOKAT SO‘ROVI", "Например: АДВОКАТСКИЙ ЗАПРОС"))}
        ${field("t_text", L("Matn", "Текст"), `<textarea id="t_text" rows="14" maxlength="20000" required>${esc(cur.text)}</textarea>`, L("Bo‘sh qator — yangi xatboshi. [F.I.Sh.] kabi joylarni yuklab olishdan oldin to‘ldiring.", "Пустая строка — новый абзац. Места вроде [ФИО] заполните перед скачиванием."))}
        <div class="rowbtn"><button class="btn primary" type="submit">${esc(L("Saqlash", "Сохранить"))}</button>
          <button class="btn ghost" type="button" data-act="tplDl" data-fmt="docx">DOCX</button><button class="btn ghost" type="button" data-act="tplDl" data-fmt="pdf">PDF</button>
          ${cur.id ? `<button class="linkbtn" type="button" data-act="tplNew">${esc(L("Yangi shablon", "Новый шаблон"))}</button>` : ""}</div>
        <p class="small muted">${esc(L(S.letterhead.on ? "Blanka yoqilgan: hujjat rekvizitlaringiz bilan chiqadi." : "Blanka o‘chiq — «Blanka» bo‘limida yoqing.", S.letterhead.on ? "Бланк включён: документ выйдет с вашими реквизитами." : "Бланк выключен — включите в разделе «Бланк»."))}</p></form>
      <h2 class="sec">${esc(L("Shablonlarim", "Мои шаблоны"))} (${S.templates.length})</h2>
      ${S.templates.length ? `<ul class="klist">${S.templates.map(t => `<li><div><b>${esc(t.title || L("Sarlavhasiz", "Без заголовка"))}</b><br><span class="muted">${esc(t.text.slice(0, 120))}…</span></div>
        <div class="rowbtn"><button class="linkbtn" type="button" data-act="tplEdit" data-id="${t.id}">${esc(L("Tahrirlash", "Изменить"))}</button><button class="linkbtn" type="button" data-act="tplDel" data-id="${t.id}">${esc(L("O‘chirish", "Удалить"))}</button></div></li>`).join("")}</ul>`
        : empty(L("Hali shablon yo‘q. HuquqYo‘lda tayyorlangan ariza matnini («Matnni nusxalash») shu yerga qo‘yib, o‘zingizga moslang.", "Шаблонов пока нет. Вставьте сюда текст заявления из HuquqYo‘l («Скопировать текст») и доработайте под себя."))}`;
  },
  tashkilot(){
    const q = (orgFilter.q || "").toLowerCase(), type = orgFilter.type || "";
    const docs = S.org.docs.filter(d => (!type || d.type === type) && (!q || `${d.title} ${d.number} ${d.text}`.toLowerCase().includes(q)));
    const laws = META ? Object.entries(META.laws).filter(([, l]) => l.url) : [];
    return `<p>${esc(L("Tashkilot yuristi uchun: ustav, ichki qoidalar, buyruqlar, ichki shablonlar va faoliyatga oid qonunlar bitta joyda. Matnli hujjatni bir tugma bilan shablonga aylantirib, tashkilot blankasida yuklab olish mumkin.", "Для юриста организации: устав, внутренние правила, приказы, шаблоны и законы по деятельности в одном месте. Текстовый документ можно одной кнопкой превратить в шаблон и скачать на бланке организации."))}</p>
      <form class="card kform" data-form="org"><h2>${esc(L("Hujjat qo‘shish", "Добавить документ"))}</h2>
        ${field("o_name", L("Tashkilot nomi", "Название организации"), inp("o_name", S.org.name, 'maxlength="200" autocomplete="organization"'))}
        <div class="grid2">${field("d_type", L("Turi", "Тип"), `<select id="d_type">${opt(DOC_TYPES, "nizom")}</select>`)}
        ${field("d_title", L("Nomi", "Название"), inp("d_title", "", 'maxlength="200" autocomplete="off"'))}
        ${field("d_num", L("Raqami va sanasi", "Номер и дата"), inp("d_num", "", 'maxlength="80" autocomplete="off"'), L("Masalan: 12-son, 01.03.2026", "Например: № 12 от 01.03.2026"))}
        ${field("d_url", L("Havola (lex.uz yoki ichki tizim)", "Ссылка (lex.uz или внутренняя система)"), inp("d_url", "", 'type="url" maxlength="300" placeholder="https://"'))}</div>
        ${field("d_text", L("Matn yoki qisqa mazmuni", "Текст или краткое содержание"), `<textarea id="d_text" rows="6" maxlength="20000"></textarea>`)}
        <button class="btn primary" type="submit">${esc(L("Kutubxonaga qo‘shish", "Добавить в библиотеку"))}</button></form>
      <h2 class="sec">${esc(L("Kutubxona", "Библиотека"))} (${S.org.docs.length})</h2>
      <div class="kfilter"><input id="o_q" type="search" value="${esc(orgFilter.q || "")}" placeholder="${esc(L("Qidirish…", "Поиск…"))}" aria-label="${esc(L("Kutubxonadan qidirish", "Поиск по библиотеке"))}">
        <select id="o_type" aria-label="${esc(L("Turi bo‘yicha", "По типу"))}"><option value="">${esc(L("Barcha turlar", "Все типы"))}</option>${opt(DOC_TYPES, type)}</select></div>
      ${docs.length ? `<ul class="klist">${docs.map(d => `<li><div><span class="tag">${esc(name(DOC_TYPES, d.type))}</span> <b>${esc(d.title)}</b>${d.number ? ` · ${esc(d.number)}` : ""}
          ${d.url ? `<br><a href="${esc(d.url)}" target="_blank" rel="noopener noreferrer">${esc(d.url.replace(/^https?:\/\//, "").slice(0, 60))} ↗</a>` : ""}
          ${d.text ? `<details><summary>${esc(L("Matn", "Текст"))}</summary><p class="pre">${esc(d.text)}</p></details>` : ""}</div>
        <div class="rowbtn">${d.text ? `<button class="linkbtn" type="button" data-act="toTpl" data-id="${d.id}">${esc(L("Shablonga aylantirish", "Сделать шаблоном"))}</button>` : ""}<button class="linkbtn" type="button" data-act="delDoc" data-id="${d.id}">${esc(L("O‘chirish", "Удалить"))}</button></div></li>`).join("")}</ul>`
        : empty(S.org.docs.length ? L("Qidiruv bo‘yicha hech narsa topilmadi.", "По запросу ничего не найдено.") : L("Kutubxona bo‘sh. Ustav, ichki qoidalar va buyruqlarni qo‘shing.", "Библиотека пуста. Добавьте устав, внутренние правила и приказы."))}
      ${laws.length ? `<h2 class="sec">${esc(L("Qonunlar bazasidan qo‘shish", "Добавить из базы законов"))}</h2><ul class="klist">${laws.map(([k, l]) => `<li><div><b>${esc(l.name)}</b><br><a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.url.replace(/^https:\/\//, ""))} ↗</a></div>
        <div class="rowbtn">${S.org.docs.some(d => d.url === l.url) ? `<span class="small muted">✓ ${esc(L("Qo‘shilgan", "Добавлено"))}</span>` : `<button class="linkbtn" type="button" data-act="addLaw" data-k="${esc(k)}">${esc(L("Qo‘shish", "Добавить"))}</button>`}</div></li>`).join("")}</ul>` : ""}`;
  },
  profil(){
    return `<section class="card"><h2>${esc(L("Katalogdagi profilingiz", "Ваш профиль в каталоге"))}</h2>
      <p>${esc(L("Rasm, tajriba, ta’lim, xizmatlar va narxlar, aloqa ma’lumotlari — profil sahifasida. Litsenziya tekshirilgach va Yurist Pro faol bo‘lsa, profil katalogda fuqarolarga ko‘rinadi.", "Фото, опыт, образование, услуги и цены, контакты — на странице профиля. После проверки лицензии и при активном «Юрист Pro» профиль виден гражданам в каталоге."))}</p>
      <p class="rowbtn"><a class="btn primary" href="/hisob/profil">${esc(L("Profilni tahrirlash", "Редактировать профиль"))}</a><a class="btn ghost" href="/hisob/statistika">${esc(L("Statistika", "Статистика"))}</a></p></section>`;
  }
};
let editing = "", orgFilter = {};
const AFTER = {
  yonalish: () => practice.after(),
  hisob(){
    clearInterval(timerTick);
    if (S.timer) timerTick = setInterval(() => { const o = document.getElementById("timerOut"); if (!o || !S.timer){ clearInterval(timerTick); return; } o.textContent = elapsed(S.timer); }, 1000);
  },
  tashkilot(){
    const f = () => { orgFilter = { q: document.getElementById("o_q").value, type: document.getElementById("o_type").value }; const pos = document.getElementById("o_q").selectionStart; go("tashkilot"); const q = document.getElementById("o_q"); q.focus(); q.setSelectionRange(pos, pos); };
    document.getElementById("o_q").addEventListener("input", f);
    document.getElementById("o_type").addEventListener("change", f);
  }
};

// ---------- Hodisalar ----------
const val = id => document.getElementById(id)?.value.trim() ?? "";
panel.addEventListener("input", e => { practice.input(e); });
panel.addEventListener("submit", async e => {
  e.preventDefault();
  if (practice.submit(e)) return;
  const f = e.target.dataset.form;
  if (f === "client"){ if (!val("c_name")) return; S.clients.push({ id: uid(), name: val("c_name"), phone: val("c_phone"), note: val("c_note") }); say(L("Mijoz qo‘shildi", "Клиент добавлен")); }
  else if (f === "case"){
    if (!val("k_title")) return;
    const c = { id: uid(), title: val("k_title"), clientId: val("k_client"), scenario: val("k_scn"), court: val("k_court"), number: val("k_num"), stage: val("k_stage") || "prep", deadlines: [] };
    if (val("k_dl")) c.deadlines.push({ id: uid(), date: val("k_dl"), note: val("k_dlnote"), done: false });
    S.cases.unshift(c); say(L("Ish qo‘shildi", "Дело добавлено"));
  }
  else if (f === "dl"){ const c = S.cases.find(x => x.id === e.target.dataset.case), d = e.target.date.value; if (!c || !d) return; c.deadlines.push({ id: uid(), date: d, note: e.target.note.value.trim(), done: false }); c.deadlines.sort((a, b) => a.date.localeCompare(b.date)); }
  else if (f === "fee"){
    const caseId = val("f_case"), h = val("f_hours") ? num(val("f_hours")) : null, b = BL();
    let amount = val("f_amount") ? num(val("f_amount")) : h != null && b.rate ? r2(h * b.rate) : null;
    if (!caseId || !val("f_desc")){ say(L("Ish va xizmatni kiriting", "Укажите дело и услугу")); return; }
    if (amount == null){ say(L("Summani yoki soatlik stavkani kiriting", "Укажите сумму или ставку в час")); document.getElementById("f_amount").focus(); return; }
    (S.fees ||= []).push({ id: uid(), caseId, date: val("f_date") || iso(), desc: val("f_desc"), hours: h, amount });
    say(L("Xizmat yozildi", "Услуга записана"));
  }
  else if (f === "pay"){
    const caseId = val("p_case"), amount = num(val("p_amount"));
    if (!caseId || !amount){ say(L("Ish va summani kiriting", "Укажите дело и сумму")); return; }
    (S.payments ||= []).push({ id: uid(), caseId, date: val("p_date") || iso(), amount, note: val("p_note") });
    say(L("To‘lov yozildi", "Оплата записана"));
  }
  else if (f === "rate"){ S.billing = { ...BL(), rate: num(val("b_rate")), currency: CURS.some(c => c[0] === val("b_cur")) ? val("b_cur") : "UZS", next: Math.max(1, Math.floor(num(val("b_next"))) || 1) }; say(L("Saqlandi", "Сохранено")); }
  else if (f === "timer"){ if (!val("tm_case")) return; S.timer = { caseId: val("tm_case"), desc: val("tm_desc"), start: Date.now() }; say(L("Taymer yoqildi", "Таймер запущен")); }
  else if (f === "letterhead"){ S.letterhead = { on: document.getElementById("lh_on").checked, lines: [0, 1, 2, 3].map(i => val(`lh_${i}`)) }; say(L("Blanka saqlandi", "Бланк сохранён")); }
  else if (f === "tpl"){ saveTpl(); say(L("Shablon saqlandi", "Шаблон сохранён")); }
  else if (f === "org"){
    S.org.name = val("o_name");
    if (val("d_title")) S.org.docs.unshift({ id: uid(), type: val("d_type"), title: val("d_title"), number: val("d_num"), url: /^https?:\/\//.test(val("d_url")) ? val("d_url") : "", text: val("d_text") });
    say(L("Saqlandi", "Сохранено"));
  }
  save(); go(tab);
});
function saveTpl(){
  const t = { id: editing || uid(), title: val("t_title"), text: document.getElementById("t_text").value };
  const i = S.templates.findIndex(x => x.id === t.id);
  if (i >= 0) S.templates[i] = t; else S.templates.unshift(t);
  editing = t.id;
}
panel.addEventListener("change", e => {
  if (practice.change(e)) return;
  const a = e.target.dataset.act;
  if (a === "assign"){ const c = S.cases.find(x => x.id === e.target.dataset.id); if (c){ c.assignee = e.target.value; save(); } return; }
  if (a === "stage"){ const c = S.cases.find(x => x.id === e.target.dataset.id); if (c){ c.stage = e.target.value; save(); } return; }
  if (a === "dlDone"){ const c = S.cases.find(x => x.id === e.target.dataset.case), d = c?.deadlines.find(x => x.id === e.target.dataset.id); if (d){ d.done = e.target.checked; save(); go(tab); } return; }
  if (a === "taskDone"){ const c = S.cases.find(x => x.id === e.target.dataset.case), d = c?.tasks?.find(x => x.id === e.target.dataset.id); if (d){ d.done = e.target.checked; save(); go(tab); } return; }
  if (e.target.id === "importFile" && e.target.files[0]){
    e.target.files[0].text().then(t => { const d = JSON.parse(t); if (!d || d.v !== 1 || !Array.isArray(d.cases)) throw 0; S = { ...EMPTY(), ...d, uid: UID }; save(); go("umumiy"); say(L("Ma’lumotlar tiklandi", "Данные восстановлены")); })
      .catch(() => say(L("Fayl mos emas", "Файл не подходит")));
  }
});
panel.addEventListener("click", async e => {
  if (e.target.closest("[data-pact]")){ await practice.click(e); return; }
  const b = e.target.closest("[data-act]"); if (!b || b.tagName === "SELECT" || b.type === "checkbox") return;
  const a = b.dataset.act, id = b.dataset.id;
  const del = (list, msg) => { const i = list.findIndex(x => x.id === id); if (i >= 0) list.splice(i, 1); say(msg); };
  if (a === "delClient"){ del(S.clients, L("Mijoz o‘chirildi", "Клиент удалён")); S.cases.forEach(c => { if (c.clientId === id) c.clientId = ""; }); }
  else if (a === "delCase") del(S.cases, L("Ish o‘chirildi", "Дело удалено"));
  else if (a === "delDl"){ const c = S.cases.find(x => x.id === b.dataset.case); if (c) c.deadlines = c.deadlines.filter(d => d.id !== id); }
  else if (a === "tplEdit"){ editing = id; go("shablonlar"); document.getElementById("t_title").focus(); return; }
  else if (a === "tplNew"){ editing = ""; go("shablonlar"); document.getElementById("t_title").focus(); return; }
  else if (a === "tplDel"){ del(S.templates, L("Shablon o‘chirildi", "Шаблон удалён")); if (editing === id) editing = ""; }
  else if (a === "tplDl"){
    const text = document.getElementById("t_text").value;
    try { b.disabled = true; await customDoc(val("t_title"), text, b.dataset.fmt); } catch (x){ say(x.message); } finally { b.disabled = false; }
    return;
  }
  else if (a === "delDoc") del(S.org.docs, L("Hujjat o‘chirildi", "Документ удалён"));
  else if (a === "feeDel") del(S.fees, L("Yozuv o‘chirildi", "Запись удалена"));
  else if (a === "payDel") del(S.payments, L("To‘lov o‘chirildi", "Оплата удалена"));
  else if (a === "timerCancel"){ S.timer = null; say(L("Taymer bekor qilindi", "Таймер отменён")); }
  else if (a === "timerStop"){
    const t = S.timer; if (!t) return;
    const h = Math.max(0.1, Math.ceil((Date.now() - t.start) / 360000) / 10), b = BL();
    (S.fees ||= []).push({ id: uid(), caseId: t.caseId, date: iso(), desc: t.desc || L("Ish ustida ishlash", "Работа по делу"), hours: h, amount: r2(h * (b.rate || 0)) });
    S.timer = null; say(L(`${hrs(h)} soat yozildi`, `Записано ${hrs(h)} ч`) + (b.rate ? "" : L(" — stavka kiritilmagan, summani tahrirlang", " — ставка не указана, поправьте сумму")));
  }
  else if (a === "feeDoc"){
    try { b.disabled = true; await feeDoc(id, b.dataset.kind, b.dataset.fmt); say(L("Hujjat tayyor", "Документ готов")); } catch (x){ say(x.message); alert(x.message); } finally { b.disabled = false; }
    return;
  }
  else if (a === "feeCsv"){ feeCsv(); return; }
  else if (a === "toTpl"){ const d = S.org.docs.find(x => x.id === id); if (d){ const t = { id: uid(), title: d.title, text: d.text }; S.templates.unshift(t); editing = t.id; save(); go("shablonlar"); say(L("Shablonga aylantirildi", "Превращено в шаблон")); } return; }
  else if (a === "addLaw"){ const l = META?.laws[b.dataset.k]; if (l) S.org.docs.push({ id: uid(), type: "qonun", title: l.name, number: "", url: l.url, text: "" }); }
  else if (a === "export"){ download(new Blob([JSON.stringify(S, null, 1)], { type:"application/json" }), `huquqyol-kabinet-${iso()}.json`); return; }
  else if (a === "ics"){ download(new Blob([ics()], { type:"text/calendar" }), "huquqyol-muddatlar.ics"); return; }
  else return;
  save(); go(tab);
});
function ics(){
  const esc2 = s => String(s).replace(/[\\;,]/g, m => "\\" + m).replace(/\n/g, "\\n");
  const ev = deadlines().filter(d => !d.done).map(d => { const day = d.date.replace(/-/g, "");
    return ["BEGIN:VEVENT", `UID:${d.id}@huquqyol`, `DTSTAMP:${iso().replace(/-/g, "")}T000000Z`, `DTSTART;VALUE=DATE:${day}`, `SUMMARY:${esc2(`${d.note || L("Muddat", "Срок")} — ${d.case.title}`)}`,
      "BEGIN:VALARM", "TRIGGER:-P1D", "ACTION:DISPLAY", `DESCRIPTION:${esc2(d.note || d.case.title)}`, "END:VALARM", "END:VEVENT"].join("\r\n"); });
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//HuquqYol//Kabinet//UZ", "CALSCALE:GREGORIAN", ...ev, "END:VCALENDAR"].join("\r\n");
}

go(tab);
const pull = !SYNC ? Promise.resolve() : getServer().then(d => {
  const server = d.data && d.data.v === 1 ? { ...EMPTY(), ...d.data } : null, dirty = S.savedAt && (S.clients.length || S.cases.length || S.templates.length || S.org.docs.length || S.fees?.length || S.payments?.length || S.letterhead.lines.some(Boolean));
  BASE = server ? copy(server) : null; VERSION = d.version || 0; STAMP = d.updatedAt;
  if (server && (!dirty || (server.savedAt || "") >= (S.savedAt || ""))){ S = { ...server, uid: UID }; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} setSync("saved"); }
  else if (dirty){ if (server) S = { ...merge3(null, S, server), uid: UID }; pushServer(); }          // oflayn yozilgan ma’lumot yo‘qolmaydi
}).catch(x => { if (TEAM && x.status === 402) location.replace("/jamoa"); else setSync("error"); });
Promise.all([getMeta(), getCourts(), pull]).then(() => go(tab));
