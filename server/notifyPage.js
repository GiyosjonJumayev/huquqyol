// /bildirishnomalar — barcha bildirishnomalar va Telegram ulanishi (server/notify.js).
import { page } from "./business.js";
import { toCyrillic } from "../public/translit.js";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
const T = {
  title: ["Bildirishnomalar", "Уведомления"],
  lead: ["Ishlaringiz, hisoblar, kelishuvlar va muddatlar bo‘yicha yangiliklar shu yerda. Matnlar bu yerga yozilmaydi — faqat nima bo‘lgani va havola.", "Новости по делам, счетам, согласованиям и срокам. Тексты сюда не попадают — только что произошло и ссылка."],
  none: ["Hozircha bildirishnoma yo‘q.", "Уведомлений пока нет."],
  allRead: ["Hammasini o‘qildi deb belgilash", "Отметить все прочитанными"],
  unread: ["yangi", "новое"], open: ["Ochish", "Открыть"],
  keep: ["Bildirishnomalar 90 kundan keyin o‘chiriladi.", "Уведомления удаляются через 90 дней."],
  tg: ["Telegram orqali olish", "Получать в Telegram"],
  tgLead: ["Telegram’ni ulasangiz, yangi bildirishnoma sarlavhasi va havolasi botdan keladi. Ish matni yuborilmaydi; bizda faqat chat raqami saqlanadi. Istalgan vaqtda uzish mumkin (botda /stop ham ishlaydi).", "Подключите Telegram — заголовок и ссылка нового уведомления придут от бота. Текст дела не отправляется; у нас хранится только номер чата. Отключить можно в любой момент (в боте тоже работает /stop)."],
  tgOn: ["Telegram ulangan: {d} dan beri.", "Telegram подключён с {d}."],
  tgConnect: ["Telegram’ni ulash", "Подключить Telegram"], tgOff: ["Uzish", "Отключить"],
  tgSteps: ["Tugmani bosing → Telegram ochiladi → «Start» (Boshlash) ni bosing. Havola 15 daqiqa ishlaydi va faqat bir marta.", "Нажмите кнопку → откроется Telegram → нажмите «Start». Ссылка действует 15 минут и один раз."],
  tgOpen: ["Telegram’da ochish ↗", "Открыть в Telegram ↗"], tgDone: ["Botda «Start» ni bosgach, sahifani yangilang.", "После «Start» в боте обновите страницу."],
  tgNoBot: ["Telegram bot hali sozlanmagan (administrator TELEGRAM_BOT_URL ni kiritishi kerak).", "Telegram-бот ещё не настроен (администратор должен указать TELEGRAM_BOT_URL)."]
};
const L = lang => (k, v = {}) => { const s = T[k][lang === "ru" ? 1 : 0].replace(/\{(\w+)\}/g, (_, x) => v[x] ?? ""); return lang === "cyr" ? toCyrillic(s) : s; };
const when = d => new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: process.env.TZ || "Asia/Tashkent" }).format(new Date(d)).replace(/\//g, ".");

export function notificationsPage({ lang, cssHref, fs, user, accHref, items = [], tg = {} }){
  const t = L(lang), cy = s => lang === "cyr" ? toCyrillic(String(s)) : String(s);
  const unread = items.filter(x => !x.read).length;
  const list = items.length ? `<ul class="ntlist">${items.map(x => `<li class="card nt${x.read ? "" : " new"}">
      <div><a href="${esc(x.link)}" data-nread="${x.id}"><b>${esc(cy(x.title))}</b></a>${x.read ? "" : ` <span class="tag">${esc(t("unread"))}</span>`}
      <br><span class="small muted">${esc(when(x.at))}</span></div></li>`).join("")}</ul>` : `<p class="empty">${esc(t("none"))}</p>`;
  const tgBox = !tg.ready ? `<p class="small muted">${esc(t("tgNoBot"))}</p>`
    : tg.linkedAt ? `<p><span class="tag ok">✓</span> ${esc(t("tgOn", { d: when(tg.linkedAt) }))}</p>
      <p><button class="btn ghost danger-o" type="button" data-post="/api/telegram/unlink" data-confirm>${esc(t("tgOff"))}</button></p><p class="err" data-err hidden></p>`
    : `<p class="small">${esc(t("tgSteps"))}</p>
      <form class="kform" data-api="/api/telegram/link" data-result="tgRes"><p><button class="btn primary" type="submit">${esc(t("tgConnect"))}</button></p><p class="err" data-err role="alert" hidden></p></form>
      <div id="tgRes" hidden><p><a class="btn primary" data-fill-href="url" href="#" target="_blank" rel="noopener noreferrer">${esc(t("tgOpen"))}</a></p><p class="small muted">${esc(t("tgDone"))}</p></div>`;
  return page({ lang, cssHref, fs, user, accHref, path: "/bildirishnomalar", title: t("title"), desc: t("lead"), body: `
    <h1>${esc(t("title"))}</h1><p class="lead">${esc(t("lead"))}</p>
    ${unread ? `<p><button class="btn ghost" type="button" data-post="/api/notifications/read">${esc(t("allRead"))}</button></p><p class="err" data-err hidden></p>` : ""}
    ${list}
    <p class="small muted">${esc(t("keep"))}</p>
    <section class="card" aria-labelledby="tgH"><h2 class="sec2" id="tgH">${esc(t("tg"))}</h2><p class="small muted">${esc(t("tgLead"))}</p>${tgBox}</section>` });
}
