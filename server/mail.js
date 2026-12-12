// E-pochta (SMTP): tasdiqlash, parolni tiklash, taklif, obuna eslatmasi. SMTP_URL bo‘lmasa — o‘chiq (mailEnabled() = false).
// SMTP_URL=smtps://user:parol@smtp.server.uz:465   MAIL_FROM="HuquqYo‘l <no-reply@domen.uz>"
import { toCyrillic } from "../public/translit.js";

const url = () => (process.env.SMTP_URL || "").trim();
export const mailEnabled = () => !!url() || !!testBox;
let transport = null, testBox = null;
export const useTestMail = box => { testBox = box; };                        // testlar: xatlar massivga yig‘iladi

const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const TEXT = {
  verify: { s: ["E-pochtangizni tasdiqlang", "Подтвердите эл. почту"], b: ["Hisobingizni himoya qilish uchun e-pochtangizni tasdiqlang. Havola 24 soat ishlaydi.", "Подтвердите почту, чтобы защитить аккаунт. Ссылка действует 24 часа."], a: ["Tasdiqlash", "Подтвердить"] },
  reset: { s: ["Parolni tiklash", "Восстановление пароля"], b: ["Yangi parol o‘rnatish uchun havolani bosing. U 1 soat ishlaydi va faqat bir marta. Siz so‘ramagan bo‘lsangiz, xatga e’tibor bermang.", "Перейдите по ссылке, чтобы задать новый пароль. Она действует 1 час и один раз. Если вы не запрашивали — просто не обращайте внимания."], a: ["Parolni tiklash", "Задать пароль"] },
  invite: { s: ["HuquqYo‘l jamoasiga taklif", "Приглашение в команду HuquqYo‘l"], b: ["«{org}» sizni jamoasiga taklif qildi. Havola 7 kun ishlaydi. Shu e-pochta bilan kiring yoki ro‘yxatdan o‘ting.", "«{org}» приглашает вас в команду. Ссылка действует 7 дней. Войдите или зарегистрируйтесь с этой почтой."], a: ["Taklifni ko‘rish", "Открыть приглашение"] },
  renew: { s: ["Obuna muddati tugayapti", "Подписка заканчивается"], b: ["Obunangiz {date} kuni tugaydi. Uzaytirsangiz, yangi muddat eskisining oxiriga qo‘shiladi.", "Подписка заканчивается {date}. При продлении новый срок прибавится к текущему."], a: ["Uzaytirish", "Продлить"] },
  login: { s: ["HuquqYo‘lga kirish havolasi", "Ссылка для входа в HuquqYo‘l"], b: ["Hisobingizga parolsiz kirish uchun havolani bosing. U 15 daqiqa ishlaydi va faqat bir marta. Siz so‘ramagan bo‘lsangiz, xatga e’tibor bermang — parolingiz o‘zgarmaydi.", "Нажмите на ссылку, чтобы войти без пароля. Она действует 15 минут и один раз. Если вы не запрашивали — просто не обращайте внимания, пароль не изменится."], a: ["Kirish", "Войти"] },
  digest: { s: ["«{org}»: {n} ta muddat yaqin", "«{org}»: сроков рядом — {n}"], b: ["Muddati yaqinlashgan yoki o‘tib ketgan yozuvlar: {list}", "Записи, у которых срок близко или уже прошёл: {list}"], a: ["Kompaniya bo‘limini ochish", "Открыть раздел «Компания»"] },
  message: { s: ["Ish №{n}: yangi xabar", "Дело №{n}: новое сообщение"], b: ["«Ish xonasi»da sizga yangi xabar keldi. Maxfiylik uchun xabar matni xatga qo‘shilmaydi — uni saytda o‘qing.", "В «Комнате дела» для вас новое сообщение. Для конфиденциальности текст в письмо не включается — прочитайте его на сайте."], a: ["Xabarni o‘qish", "Прочитать сообщение"] },
  approval: { s: ["Kelishish: «{title}»", "Согласование: «{title}»"], b: ["{who} sizdan «{title}» ni ko‘rib chiqib, tasdiqlashni yoki rad etishni so‘radi.", "{who} просит вас рассмотреть «{title}» и согласовать или отклонить."], a: ["Kelishuvni ochish", "Открыть согласование"] },
  approvalOk: { s: ["Tasdiqlandi: «{title}»", "Согласовано: «{title}»"], b: ["«{title}» barcha kelishuvchilar tomonidan tasdiqlandi. Oxirgi qaror: {who}.", "«{title}» согласован всеми участниками. Последнее решение: {who}."], a: ["Kelishuvni ochish", "Открыть согласование"] },
  approvalNo: { s: ["Rad etildi: «{title}»", "Отклонено: «{title}»"], b: ["{who} «{title}» ni rad etdi. Sabab: {reason}", "{who} отклонил(а) «{title}». Причина: {reason}"], a: ["Kelishuvni ochish", "Открыть согласование"] },
  device: { s: ["Hisobingizga yangi qurilmadan kirildi", "Вход в аккаунт с нового устройства"], b: ["{when} hisobingizga yangi qurilmadan kirildi: {device}. Bu siz bo‘lsangiz, hech narsa qilish shart emas. Siz bo‘lmasangiz — darhol parolni almashtiring: boshqa barcha qurilmalardagi seanslar yakunlanadi. Ikki bosqichli himoyani ham yoqing.", "{when} выполнен вход в аккаунт с нового устройства: {device}. Если это вы — ничего делать не нужно. Если не вы — сразу смените пароль: сеансы на всех других устройствах завершатся. Включите и двухэтапную защиту."], a: ["Xavfsizlik sozlamalari", "Настройки безопасности"] },
  reviewDone: { s: ["Ish №{n}: yurist xulosasi tayyor", "Дело №{n}: заключение юриста готово"], b: ["{who} hujjatingizni ko‘rib chiqdi va yozma xulosa qoldirdi. Maxfiylik uchun xulosa matni xatga qo‘shilmaydi — uni saytda o‘qing.", "{who} проверил(а) ваш документ и оставил(а) письменное заключение. Для конфиденциальности текст в письмо не включается — прочитайте его на сайте."], a: ["Xulosani o‘qish", "Прочитать заключение"] },
  invoice: { s: ["Yangi hisob №{n}: {sum} so‘m", "Новый счёт №{n}: {sum} сум"], b: ["{who} sizga {sum} so‘mlik hisob yubordi. To‘lov yuristning o‘z hisobiga Payme, Click yoki bank orqali qilinadi; to‘lagach, saytda «To‘ladim» tugmasini bosing.", "{who} выставил(а) вам счёт на {sum} сум. Оплата — напрямую на счёт юриста через Payme, Click или банк; после оплаты нажмите на сайте «Я оплатил(а)»."], a: ["Hisobni ochish", "Открыть счёт"] },
  invoiceClaim: { s: ["Hisob №{n}: fuqaro to‘laganini bildirdi", "Счёт №{n}: гражданин сообщил об оплате"], b: ["Fuqaro {sum} so‘m to‘laganini bildirdi. Hisobingizni tekshirib, saytda tasdiqlang yoki «Pul tushmadi» deng.", "Гражданин сообщил об оплате {sum} сум. Проверьте свой счёт и подтвердите на сайте или нажмите «Деньги не поступили»."], a: ["Tekshirish", "Проверить"] },
  invoicePaid: { s: ["Hisob №{n} to‘landi", "Счёт №{n} оплачен"], b: ["{who} {sum} so‘m to‘lovingizni qabul qilganini tasdiqladi. Hisobni «To‘langan» belgisi bilan yuklab olishingiz mumkin.", "{who} подтвердил(а) получение {sum} сум. Счёт с отметкой «Оплачено» можно скачать."], a: ["Hisobni ochish", "Открыть счёт"] },
  invoiceReject: { s: ["Hisob №{n}: to‘lov topilmadi", "Счёт №{n}: оплата не найдена"], b: ["{who} {sum} so‘m to‘lovni hisobida topmadi. Izoh: {reason}", "{who} не нашёл(ла) оплату {sum} сум. Комментарий: {reason}"], a: ["Hisobni ochish", "Открыть счёт"] },
  paid: { s: ["To‘lov qabul qilindi", "Оплата получена"], b: ["{sum} so‘m to‘lovingiz qabul qilindi. Rahmat!", "Ваш платёж {sum} сум получен. Спасибо!"], a: ["Chekni ko‘rish", "Открыть чек"] }
};
export function renderMail(kind, lang, vars, link){
  const i = lang === "ru" ? 1 : 0, T = TEXT[kind], f = s => { const x = s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? "")); return lang === "cyr" ? toCyrillic(x) : x; };
  const subject = f(T.s[i]).replace(/[\r\n]+/g, " "), body = f(T.b[i]), action = f(T.a[i]);
  return { subject: `${subject} — HuquqYo‘l`, text: `${body}\n\n${action}: ${link}\n\nHuquqYo‘l`,
    html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#2A2420"><h1 style="font-size:20px">${esc(subject)}</h1><p style="line-height:1.5">${esc(body)}</p><p><a href="${esc(link)}" style="display:inline-block;background:#1E5B52;color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none">${esc(action)}</a></p><p style="font-size:12px;color:#5C534B;word-break:break-all">${esc(link)}</p></div>` };
}
/** Xat yuborish. Xato foydalanuvchi oqimini to‘xtatmaydi; manzil va matn logga yozilmaydi. */
export async function sendMail(to, kind, { lang = "uz", vars = {}, link }){
  const m = { ...renderMail(kind, lang, vars, link), link };
  // Saytdagi bildirishnoma va Telegram (server/notify.js) — xat bilan parallel, xat o‘chiq bo‘lsa ham; xatni kechiktirmaydi
  const note = import("./notify.js").then(n => n.record(to, kind, { lang, vars, link })).catch(() => {});
  const sent = await deliver(to, kind, m);
  await note;
  return sent;
}
async function deliver(to, kind, m){
  if (testBox){ testBox.push({ to, kind, link: m.link, ...m }); return true; }
  if (!url()) return false;
  try {
    if (!transport){ const { default: nodemailer } = await import("nodemailer"); transport = nodemailer.createTransport(url(), { connectionTimeout: 10000, socketTimeout: 20000 }); }
    const { link, ...mail } = m;
    await transport.sendMail({ from: process.env.MAIL_FROM || "HuquqYo‘l <no-reply@localhost>", to, ...mail });
    return true;
  } catch (e){ console.error("[mail]", kind, e.code || e.message); return false; }
}
/** Havola asosi: production’da faqat PUBLIC_HOST (soxta Host sarlavhasi bilan parol tiklash havolasini o‘g‘irlab bo‘lmaydi). */
export function siteUrl(req){
  const h = (process.env.PUBLIC_HOST || "").trim();
  if (h) return `https://${h}`;
  return process.env.NODE_ENV === "production" ? null : `${req.protocol}://${req.get("host")}`;
}
