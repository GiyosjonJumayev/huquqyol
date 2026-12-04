// «Ish» sahifasi: fuqaro tanlagan yuristga yuborgan reja va ariza (/hisob/ish/:id).
// Faqat ikki ishtirokchi ko‘radi (fuqaro va shu yurist) — tekshiruv server/market.js caseFor() da.
// Reja va ariza saqlangan ma’lumotlardan serverda qayta hisoblanadi: muddat (MK 9-modda), normalar (lex.uz), shablon.
import { page } from "./business.js";
import { kbFor } from "./kb.js";
import { buildPlan } from "./plan.js";
import { toCyrillic } from "../public/translit.js";
import { fmtDate, fmtMoney } from "../public/i18n.js";
import { STAGES, MSG_MAX } from "./portal.js";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
const T = {
  title: ["Ish: {t}", "Дело: {t}"],
  sentTo: ["Yurist", "Юрист"], sentFrom: ["Fuqaro", "Гражданин"], sentAt: ["Yuborilgan", "Отправлено"],
  status: ["Holat", "Статус"],
  c_requested: ["So‘rov yuborilgan", "Запрос отправлен"], c_offered: ["Narx taklif qilingan", "Предложена цена"], c_agreed: ["Kelishuv tuzilgan", "Договорённость заключена"],
  c_completed: ["Bajarilgan", "Выполнено"], c_declined: ["Rad etilgan", "Отклонено"], c_cancelled: ["Bekor qilingan", "Отменено"],
  leadCitizen: ["Siz bu yuristga reja va arizangizni yubordingiz. Yurist ularni ko‘rib, narx taklif qiladi. Ma’lumotni istalgan vaqtda qaytarib olishingiz mumkin.", "Вы отправили этому юристу план и заявление. Юрист изучит их и предложит цену. Данные можно отозвать в любой момент."],
  leadLawyer: ["Fuqaro sizga o‘z ishini yubordi: muddat, qadamlar, normalar, dalillar va tayyor ariza. Ma’lumot faqat shu ish uchun; fuqaro uni qaytarib olishi mumkin.", "Гражданин отправил вам своё дело: срок, шаги, нормы, доказательства и готовое заявление. Данные — только для этого дела; гражданин может их отозвать."],
  withdrawn: ["Fuqaro ish ma’lumotlarini qaytarib oldi yoki so‘rov yopildi — ma’lumot o‘chirilgan.", "Гражданин отозвал данные дела или запрос закрыт — данные удалены."],
  message: ["Xabar", "Сообщение"],
  deadline: ["Muddat", "Срок"], days: ["{n} kun qoldi", "осталось дней: {n}"], late: ["{n} kun o‘tib ketgan", "просрочено на {n} дн."],
  lastDay: ["Oxirgi kun", "Последний день"], noLimit: ["Muddat cheklanmagan", "Срок не ограничен"], trigger: ["Hisob boshlanadigan sana", "Дата начала отсчёта"],
  steps: ["Qadamlar", "Шаги"], laws: ["Qonun normalari", "Нормы закона"], evidence: ["Dalillar", "Доказательства"],
  evHave: ["bor", "есть"], evNeed: ["kerak", "нужно"],
  fields: ["Ariza ma’lumotlari", "Данные заявления"], doc: ["Ariza", "Заявление"], recipient: ["Kimga", "Кому"],
  dl: ["Yuklab olish:", "Скачать:"], open: ["Ochish", "Открыть"],
  withdraw: ["Ma’lumotni yuristdan qaytarib olish", "Отозвать данные у юриста"],
  withdrawNote: ["Qaytarib olinsa, yurist bu ishning reja va ariza ma’lumotlarini boshqa ko‘ra olmaydi. So‘rovingiz o‘zi qoladi.", "После отзыва юрист больше не увидит план и данные заявления. Сам запрос останется."],
  // E-IMZO
  esign: ["Elektron imzo (E-IMZO)", "Электронная подпись (E-IMZO)"],
  esignLead: ["Arizani o‘z elektron raqamli imzo (ERI) kalitingiz bilan imzolang. Kompyuteringizda E-IMZO dasturi o‘rnatilgan va ishga tushgan bo‘lishi kerak.", "Подпишите заявление своим ключом ЭЦП. На компьютере должна быть установлена и запущена программа E-IMZO."],
  esignBtn: ["E-IMZO bilan imzolash", "Подписать через E-IMZO"], esignAgain: ["Qayta imzolash", "Подписать заново"],
  esignNone: ["Hali hech kim imzolamagan.", "Подписей пока нет."],
  sg_valid: ["Tasdiqlangan", "Подтверждена"], sg_unverified: ["Qabul qilingan", "Принята"], sg_invalid: ["Tasdiqlanmagan", "Не подтверждена"],
  sgOffNote: ["«Qabul qilingan» — imzo shu hujjatga qo‘yilgan va kalit muddati amalda. Imzoning rasmiy kriptografik tekshiruvi E-IMZO serveri ulanganda bajariladi.", "«Принята» — подпись относится к этому документу, ключ действует. Официальная криптографическая проверка выполняется при подключённом сервере E-IMZO."],
  sgCode: ["Tekshirish kodi", "Код проверки"], sgYou: ["siz", "вы"], sgAt: ["Imzolangan", "Подписано"],
  dlgTitle: ["E-IMZO bilan imzolash", "Подписание через E-IMZO"], dlgClose: ["Yopish", "Закрыть"], dlgCancel: ["Bekor qilish", "Отмена"],
  dlgWhat: ["Nimani imzolaysiz: ish raqami, hujjat turi va ariza mazmunining SHA-256 izi. Ariza matni E-IMZO dasturiga yuborilmaydi.", "Что вы подписываете: номер дела, тип документа и SHA-256 отпечаток содержания. Текст заявления в программу E-IMZO не передаётся."],
  dlgCheck: ["E-IMZO dasturi qidirilmoqda…", "Ищем программу E-IMZO…"],
  dlgNoApp: ["E-IMZO dasturi topilmadi. Uni o‘rnating va ishga tushiring, so‘ng «Qayta urinish» tugmasini bosing.", "Программа E-IMZO не найдена. Установите и запустите её, затем нажмите «Повторить»."],
  dlgOld: ["E-IMZO dasturi eski ({v}). Yangi versiyasini o‘rnating.", "Программа E-IMZO устарела ({v}). Установите новую версию."],
  dlgGet: ["E-IMZO’ni yuklab olish (rasmiy sayt)", "Скачать E-IMZO (официальный сайт)"], dlgRetry: ["Qayta urinish", "Повторить"],
  dlgPick: ["Kalitni tanlang", "Выберите ключ"], dlgNoKeys: ["Kompyuterda ERI kaliti topilmadi. Kalit faylini (.pfx) E-IMZO ko‘rsatgan papkaga qo‘ying yoki ID-kartani ulang.", "Ключи ЭЦП не найдены. Поместите файл ключа (.pfx) в папку E-IMZO или подключите ID-карту."],
  dlgExpired: ["muddati tugagan", "срок истёк"], dlgUntil: ["{d} gacha", "до {d}"],
  dlgSign: ["Imzolash", "Подписать"], dlgSigning: ["Imzolanmoqda. E-IMZO oynasida kalit parolini kiriting…", "Подписываем. Введите пароль ключа в окне E-IMZO…"],
  dlgSaving: ["Imzo tekshirilmoqda…", "Проверяем подпись…"], dlgDone: ["Imzo qo‘yildi. Tekshirish kodi: {c}", "Подпись поставлена. Код проверки: {c}"],
  dlgFail: ["Imzolab bo‘lmadi: {r}", "Не удалось подписать: {r}"],
  vTitle: ["Elektron imzoni tekshirish", "Проверка электронной подписи"],
  vLead: ["Hujjatdagi tekshirish kodini kiriting. Kod imzolangan PDF yoki Word faylining oxirida yozilgan.", "Введите код проверки. Он указан в конце подписанного PDF или Word."],
  vCode: ["Tekshirish kodi", "Код проверки"], vGo: ["Tekshirish", "Проверить"],
  vNone: ["Bunday kod topilmadi. Kod to‘g‘ri yozilganini tekshiring — yoki ish ma’lumotlari o‘chirilgan.", "Код не найден. Проверьте написание — или данные дела удалены."],
  vDoc: ["Hujjat", "Документ"], vSigner: ["Imzochi", "Подписант"], vIds: ["STIR / JShShIR", "ИНН / ПИНФЛ"], vValidTo: ["Kalit amal qilish muddati", "Срок действия ключа"],
  vSha: ["Hujjat izi (SHA-256)", "Отпечаток документа (SHA-256)"], vCurrent: ["Imzo hujjatning hozirgi nusxasiga mos.", "Подпись соответствует текущей версии документа."],
  vChanged: ["Diqqat: imzodan keyin hujjat o‘zgargan yoki ma’lumot o‘chirilgan — bu imzo hozirgi nusxaga tegishli emas.", "Внимание: после подписи документ изменён или данные удалены — подпись не относится к текущей версии."],
  vPrivacy: ["Bu sahifa hujjat matnini ko‘rsatmaydi. Shaxsiy raqamlarning faqat oxirgi 4 belgisi ko‘rinadi.", "Страница не показывает текст документа. Видны только последние 4 цифры личных номеров."],
  back: ["← Hisobim", "← Мой аккаунт"], contacts: ["Aloqa", "Контакты"],
  privacy: ["Bu sahifani faqat siz va tanlangan yurist ko‘radi. Ma’lumot rad etilgan yoki bekor qilingan so‘rovlarda avtomatik o‘chiriladi, yopilgan ishlarda 90 kundan keyin o‘chiriladi.", "Эту страницу видите только вы и выбранный юрист. Данные автоматически удаляются при отклонённых или отменённых запросах, а по закрытым делам — через 90 дней."],
  sources: ["Manba", "Источник"],
  // «Ish xonasi»
  room: ["Ish xonasi", "Комната дела"], roomLead: ["Yozishmani faqat siz va {who} ko‘radi. Telefon raqam yoki parolni yozmang — kerak bo‘lsa, kelishuvdan keyin aloqa ma’lumotlari ochiladi.", "Переписку видите только вы и {who}. Не пишите пароли — контакты откроются после договорённости."],
  noMsg: ["Hali xabar yo‘q. Savolingizni yozing — javob kelganda e-pochtangizga xabar beramiz.", "Сообщений пока нет. Напишите вопрос — когда придёт ответ, сообщим на почту."],
  you: ["Siz", "Вы"], write: ["Xabar", "Сообщение"], send: ["Yuborish", "Отправить"], sendHint: ["Ctrl + Enter — yuborish", "Ctrl + Enter — отправить"],
  kindLbl: ["Xabar turi", "Тип сообщения"], kindText: ["Oddiy xabar", "Обычное сообщение"], kindUpdate: ["Ish bosqichi: {s}", "Этап дела: {s}"],
  updateTag: ["Bosqich", "Этап"], read: ["o‘qildi", "прочитано"], closedRoom: ["So‘rov yopilgan — yozishma faqat o‘qish uchun.", "Запрос закрыт — переписка только для чтения."],
  newMsgs: ["Yangi xabar", "Новое сообщение"],
  st_hujjat: ["Hujjat tayyorlandi", "Документ подготовлен"], st_topshirildi: ["Topshirildi (sud yoki organga)", "Подано (в суд или орган)"], st_majlis: ["Majlis / uchrashuv belgilandi", "Назначено заседание / встреча"],
  st_javob: ["Javob kutilmoqda", "Ожидается ответ"], st_qaror: ["Qaror chiqdi", "Вынесено решение"], st_ijro: ["Ijroga topshirildi", "Передано на исполнение"], st_boshqa: ["Boshqa yangilik", "Другая новость"],
  // Hujjat tekshiruvi (v4.8)
  rv: ["Yurist xulosasi", "Заключение юриста"],
  rvOffered: ["Hujjat tekshiruvi: {p}, xulosa {d} ish kunida. Rozi bo‘lsangiz, muddat bugundan boshlanadi.", "Проверка документа: {p}, заключение за {d} раб. дн. Если согласны — срок начнётся сегодня."],
  rvOfferedL: ["Fuqaro hujjat tekshiruvini so‘radi: {p}, {d} ish kuni. U rozi bo‘lgach, xulosa yozish ochiladi.", "Гражданин запросил проверку документа: {p}, {d} раб. дн. После его согласия откроется форма заключения."],
  rvAgree: ["Roziman", "Согласен(на)"], rvCancel: ["Bekor qilish", "Отменить"],
  rvWait: ["Yurist hujjatingizni ko‘rib chiqmoqda. Xulosa muddati: {d}.", "Юрист проверяет ваш документ. Срок заключения: {d}."],
  rvDueL: ["Xulosa muddati: {d}", "Срок заключения: {d}"], rvLate: ["muddat o‘tdi", "срок прошёл"],
  rvFormLead: ["Reja va arizani o‘qing, so‘ng xulosa yozing. Har bir kamchilik uchun: qayerda, nima noto‘g‘ri, qanday tuzatish. Bo‘sh qatorlar hisobga olinmaydi.", "Прочитайте план и заявление и напишите заключение. По каждому замечанию: где, что не так, как исправить. Пустые строки не учитываются."],
  rvVerdict: ["Umumiy xulosa", "Общий вывод"], v_ok: ["Topshirsa bo‘ladi", "Можно подавать"], v_fix: ["Tuzatish kerak", "Нужно исправить"],
  v_okHint: ["jiddiy kamchilik yo‘q", "серьёзных недочётов нет"], v_fixHint: ["topshirishdan oldin tuzatilsin", "исправить до подачи"],
  rvSummary: ["Xulosa (fuqaro uchun oddiy tilda)", "Заключение (простым языком для гражданина)"],
  rvItems: ["Kamchiliklar va tavsiyalar", "Замечания и рекомендации"], rvWhere: ["Qayerda", "Где"], rvIssue: ["Nima noto‘g‘ri", "Что не так"], rvFix: ["Qanday tuzatish", "Как исправить"],
  rvWherePh: ["masalan: 2-xatboshi, talab qismi", "например: 2-й абзац, требования"],
  rvSend: ["Xulosani yuborish", "Отправить заключение"],
  rvSendNote: ["Yuborilgach xulosani o‘zgartirib bo‘lmaydi, ish «Bajarildi» bo‘ladi va fuqaroga xabar boradi. Savollar uchun «Ish xonasi» ochiq qoladi.", "После отправки заключение не изменить, дело станет «Выполнено», гражданин получит уведомление. «Комната дела» останется открытой для вопросов."],
  rvGiven: ["Xulosa berilgan: {d}", "Заключение дано: {d}"], rvNoItems: ["Alohida kamchilik ko‘rsatilmagan.", "Отдельных замечаний нет."],
  rvDisclaimer: ["Bu xulosa — yuristning shaxsiy fikri. HuquqYo‘l uni tekshirmaydi; muddat va normalarni rasmiy manbada (lex.uz) tekshiring.", "Это мнение юриста. HuquqYo‘l его не проверяет; сроки и нормы сверяйте с официальным источником (lex.uz)."],
  rvCaseGone: ["Fuqaro ish ma’lumotlarini qaytarib oldi — xulosani ish xonasida yozishingiz mumkin.", "Гражданин отозвал данные дела — заключение можно обсудить в комнате дела."],
  // Yurist hisoblari (v4.9)
  inv: ["Hisoblar va to‘lov", "Счета и оплата"],
  invLead: ["Pul to‘g‘ridan-to‘g‘ri yuristning hisobiga tushadi. HuquqYo‘l to‘lovni qabul qilmaydi, ushlamaydi va qaytarmaydi — u faqat hisob va uning holatini saqlaydi.", "Деньги поступают напрямую на счёт юриста. HuquqYo‘l не принимает, не удерживает и не возвращает платежи — только хранит счёт и его статус."],
  invNone: ["Hali hisob yo‘q.", "Счетов пока нет."],
  i_sent: ["To‘lanmagan", "Не оплачен"], i_claimed: ["To‘lov tekshirilmoqda", "Оплата проверяется"], i_paid: ["To‘langan", "Оплачен"], i_cancelled: ["Bekor qilingan", "Отменён"],
  invNo: ["Hisob №{n}", "Счёт №{n}"], invDue: ["To‘lov muddati: {d}", "Оплатить до: {d}"], invTotal: ["Jami", "Итого"],
  invPayme: ["Payme orqali to‘lash", "Оплатить через Payme"], invClick: ["Click orqali to‘lash", "Оплатить через Click"],
  invExt: ["(yuristning to‘lov sahifasi, yangi oynada)", "(страница оплаты юриста, в новом окне)"],
  invBank: ["Bank o‘tkazmasi", "Банковский перевод"], invHolder: ["Oluvchi", "Получатель"], invAcc: ["Hisob raqami", "Номер счёта"],
  invPurpose: ["To‘lov maqsadi", "Назначение платежа"], invPurposeV: ["Hisob №{n} bo‘yicha yuridik xizmat uchun", "За юридические услуги по счёту №{n}"],
  invClaim: ["To‘ladim", "Я оплатил(а)"], invHow: ["Qanday to‘ladingiz?", "Как вы оплатили?"],
  m_payme: ["Payme", "Payme"], m_click: ["Click", "Click"], m_bank: ["Bank o‘tkazmasi", "Банковский перевод"], m_cash: ["Naqd (yuristga)", "Наличными (юристу)"],
  invClaimNote: ["Izoh (ixtiyoriy): chek raqami yoki vaqti", "Комментарий (необязательно): номер чека или время"],
  invClaimHint: ["Avval to‘lang, so‘ng shu tugmani bosing — yurist pul tushganini tekshirib tasdiqlaydi.", "Сначала оплатите, затем нажмите кнопку — юрист проверит поступление и подтвердит."],
  invWait: ["Siz {m} orqali to‘laganingizni bildirdingiz. Yurist tasdiqlashi kutilmoqda.", "Вы сообщили об оплате через {m}. Ожидается подтверждение юриста."],
  invClaimedL: ["Fuqaro {m} orqali to‘laganini bildirdi{note}. Hisobingizni tekshiring.", "Гражданин сообщил об оплате через {m}{note}. Проверьте свой счёт."],
  invConfirm: ["Pul tushdi — tasdiqlayman", "Деньги поступили — подтверждаю"], invGotCash: ["To‘lovni oldim (naqd / bank)", "Оплату получил(а) (наличные / банк)"],
  invReject: ["Pul tushmadi", "Деньги не поступили"], invRejectNote: ["Fuqaroga izoh", "Комментарий гражданину"],
  invCancel: ["Hisobni bekor qilish", "Отменить счёт"], invRejected: ["Yurist to‘lovni topmadi: {r}", "Юрист не нашёл оплату: {r}"],
  invPaidAt: ["To‘langan: {d} · {m}", "Оплачено: {d} · {m}"], invDl: ["Hisob:", "Счёт:"],
  invNew: ["Yangi hisob yuborish", "Выставить новый счёт"], invTitle: ["Hisob nomi", "Название счёта"], invTitlePh: ["masalan: sudda vakillik, 1-bosqich", "например: представительство в суде, 1 этап"],
  invName: ["Xizmat", "Услуга"], invQty: ["Soni", "Кол-во"], invPrice: ["Narxi, so‘m", "Цена, сум"], invDueL: ["To‘lov muddati (ixtiyoriy)", "Срок оплаты (необязательно)"],
  invNoteL: ["Izoh fuqaroga (ixtiyoriy)", "Комментарий гражданину (необязательно)"], invSend: ["Hisobni yuborish", "Отправить счёт"],
  invNeedPayout: ["Hisob yuborish uchun avval profilingizda to‘lov rekvizitlarini kiriting.", "Чтобы выставить счёт, сначала укажите платёжные реквизиты в профиле."], invToProfile: ["Rekvizitlarni kiritish", "Указать реквизиты"],
  invSum: ["Summa serverda qatorlardan hisoblanadi. Platforma komissiyasi bu hisobdan olinmaydi.", "Сумма считается на сервере по строкам. Комиссия платформы с этого счёта не берётся."],
  track: ["Ish bosqichlari", "Этапы дела"], tr_requested: ["So‘rov", "Запрос"], tr_offered: ["Narx taklifi", "Предложение цены"], tr_agreed: ["Kelishuv", "Договорённость"], tr_completed: ["Bajarildi", "Выполнено"]
};
const L = lang => (k, v = {}) => { const s = (T[k] || [k, k])[lang === "ru" ? 1 : 0].replace(/\{(\w+)\}/g, (_, x) => v[x] ?? ""); return lang === "cyr" ? toCyrillic(s) : s; };

const FLOW = ["requested", "offered", "agreed", "completed"];
// Vaqt: «03.12, 16:18» (Toshkent) — server va brauzerda bir xil (brauzerlarda o‘zbekcha oy nomlari bir xil emas)
const when = d => new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: process.env.TZ || "Asia/Tashkent" }).format(new Date(d)).replace("/", ".");

// Hujjat tekshiruvi: taklif → (fuqaro rozi) → yurist xulosa yozadi → xulosa ikkala tomonga ko‘rinadi
const RV_ROWS = 6;
function reviewBox(t, lang, c){
  if (c.kind !== "review") return "";
  const base = lang === "ru" ? "ru" : "uz", cy = x => lang === "cyr" ? toCyrillic(String(x ?? "")) : String(x ?? "");
  const d = x => cy(fmtDate(x instanceof Date ? x : new Date(String(x).slice(0, 10) + "T00:00:00"), base));
  const price = fmtMoney(Number(c.offer_price), lang), days = c.review_days || 1;
  const due = c.review_due ? d(c.review_due) : "";
  const late = c.review_due && !c.review && new Date(String(c.review_due).slice(0, 10) + "T23:59:59") < new Date();
  const head = `<h2 class="sec2" id="rvH">📄 ${esc(t("rv"))}</h2>`;
  let body = "";
  if (c.review){
    const r = c.review;
    body = `<p class="rvverdict"><span class="tag ${r.verdict === "ok" ? "ok" : "alert"}">${esc(t("v_" + r.verdict))}</span> <span class="small muted">${esc(t("rvGiven", { d: d(new Date(r.at)) }))} · ${esc(c.lawyer_name)}</span></p>
      <p class="pre">${esc(r.summary)}</p>
      ${r.items?.length ? `<ol class="rvitems">${r.items.map(x => `<li>${x.where ? `<p class="small"><b>${esc(x.where)}</b></p>` : ""}<p>${esc(x.issue)}</p>${x.fix ? `<p class="rvfix">→ ${esc(x.fix)}</p>` : ""}</li>`).join("")}</ol>` : `<p class="small muted">${esc(t("rvNoItems"))}</p>`}
      <p class="small muted">${esc(t("rvDisclaimer"))}</p>`;
  } else if (c.status === "offered"){
    body = c.side === "citizen"
      ? `<p>${esc(t("rvOffered", { p: price, d: days }))}</p><p class="rowbtn"><button class="btn primary" type="button" data-post="/api/consultations/${c.id}/agree">${esc(t("rvAgree"))}</button><button class="btn ghost" type="button" data-post="/api/consultations/${c.id}/cancel">${esc(t("rvCancel"))}</button></p><p class="err" data-err hidden></p>`
      : `<p>${esc(t("rvOfferedL", { p: price, d: days }))}</p>`;
  } else if (c.status === "agreed"){
    const dueP = due ? `<p class="small"><b>${esc(t("rvDueL", { d: due }))}</b>${late ? ` <span class="tag alert">${esc(t("rvLate"))}</span>` : ""}</p>` : "";
    if (c.side === "citizen") body = `<p>${esc(t("rvWait", { d: due || "—" }))}</p>${late ? `<p><span class="tag alert">${esc(t("rvLate"))}</span></p>` : ""}`;
    else {
      const rows = Array.from({ length: RV_ROWS }, (_, i) => `<tr><td><input name="items[${i}][where]" maxlength="120" aria-label="${esc(t("rvWhere"))} ${i + 1}"${i === 0 ? ` placeholder="${esc(t("rvWherePh"))}"` : ""}></td>
        <td><textarea name="items[${i}][issue]" rows="2" maxlength="600" aria-label="${esc(t("rvIssue"))} ${i + 1}"></textarea></td>
        <td><textarea name="items[${i}][fix]" rows="2" maxlength="600" aria-label="${esc(t("rvFix"))} ${i + 1}"></textarea></td></tr>`).join("");
      body = `${dueP}${c.case_data ? "" : `<p class="note warn" role="note">${esc(t("rvCaseGone"))}</p>`}<p class="small">${esc(t("rvFormLead"))}</p>
      <form class="kform rvform" data-api="/api/consultations/${c.id}/verdict" data-confirm="${esc(t("rvSendNote"))}" novalidate>
        <fieldset class="rvpick"><legend>${esc(t("rvVerdict"))}</legend>
          <label class="check"><input type="radio" name="verdict" value="ok"> <b>${esc(t("v_ok"))}</b> <span class="small muted">— ${esc(t("v_okHint"))}</span></label>
          <label class="check"><input type="radio" name="verdict" value="fix"> <b>${esc(t("v_fix"))}</b> <span class="small muted">— ${esc(t("v_fixHint"))}</span></label></fieldset>
        <div class="field"><label for="rv_sum">${esc(t("rvSummary"))}</label><textarea id="rv_sum" name="summary" rows="5" maxlength="3000" required minlength="20"></textarea></div>
        <p class="lbl">${esc(t("rvItems"))}</p>
        <div class="tscroll" tabindex="0"><table class="rvtable"><thead><tr><th scope="col">${esc(t("rvWhere"))}</th><th scope="col">${esc(t("rvIssue"))}</th><th scope="col">${esc(t("rvFix"))}</th></tr></thead><tbody>${rows}</tbody></table></div>
        <p class="small muted">${esc(t("rvSendNote"))}</p>
        <p><button class="btn primary" type="submit">${esc(t("rvSend"))}</button></p><p class="err" data-err role="alert" hidden></p></form>`;
    }
  } else return "";
  return `<section class="card rvbox" id="xulosa" aria-labelledby="rvH">${head}${body}</section>`;
}

// Yurist hisoblari: pul yuristning o‘z Payme / Click / bank hisobiga; sayt faqat holatni yuritadi (server/invoices.js)
function invoiceBox(t, lang, c, invoices, payout){
  const open = ["agreed", "completed"].includes(c.status);
  if (!open && !invoices.length) return "";
  const base = lang === "ru" ? "ru" : "uz", cy = x => lang === "cyr" ? toCyrillic(String(x ?? "")) : String(x ?? "");
  const day = x => cy(fmtDate(x instanceof Date ? x : new Date(String(x).slice(0, 10) + "T00:00:00"), base));
  const sum = n => fmtMoney(Number(n), lang), m = k => t("m_" + k);
  const card = i => {
    const p = i.payout || {}, tagCls = i.status === "paid" ? "ok" : i.status === "claimed" ? "warn" : i.status === "cancelled" ? "" : "alert";
    const rows = i.items.map(x => `<tr><td>${esc(x.name)}</td><td class="numc">${x.qty}</td><td class="numc">${esc(sum(x.price))}</td><td class="numc">${esc(sum(x.qty * x.price))}</td></tr>`).join("");
    let act = "";
    if (c.side === "citizen" && i.status === "sent"){
      const links = [p.payme && `<a class="btn primary" href="${esc(p.payme)}" target="_blank" rel="noopener noreferrer nofollow">${esc(t("invPayme"))} ↗<span class="sr"> ${esc(t("invExt"))}</span></a>`,
        p.click && `<a class="btn primary" href="${esc(p.click)}" target="_blank" rel="noopener noreferrer nofollow">${esc(t("invClick"))} ↗<span class="sr"> ${esc(t("invExt"))}</span></a>`].filter(Boolean).join("");
      const bank = p.account ? `<details class="invbank"><summary>${esc(t("invBank"))}</summary><dl class="casefields">
        <div><dt>${esc(t("invHolder"))}</dt><dd>${esc(p.holder || "")}${p.inn ? ` · STIR ${esc(p.inn)}` : ""}</dd></div>
        <div><dt>${esc(t("invAcc"))}</dt><dd class="mono">${esc(p.account)}${p.bank ? ` · ${esc(p.bank)}` : ""}${p.mfo ? ` · MFO ${esc(p.mfo)}` : ""}</dd></div>
        <div><dt>${esc(t("invPurpose"))}</dt><dd>${esc(t("invPurposeV", { n: i.number }))}</dd></div></dl></details>` : "";
      const methods = PAY.filter(k => k === "cash" || (k === "bank" ? p.account : p[k]));
      act = `${i.reject_note ? `<p class="note warn" role="note">${esc(t("invRejected", { r: i.reject_note }))}</p>` : ""}
        ${links ? `<p class="rowbtn">${links}</p>` : ""}${bank}
        <form class="kform invclaim" data-api="/api/invoices/${i.id}/claim" novalidate><p class="small muted">${esc(t("invClaimHint"))}</p>
          <div class="grid2"><div class="field"><label for="im${i.id}">${esc(t("invHow"))}</label><select id="im${i.id}" name="method" required><option value="">—</option>${methods.map(k => `<option value="${k}">${esc(m(k))}</option>`).join("")}</select></div>
          <div class="field"><label for="in${i.id}">${esc(t("invClaimNote"))}</label><input id="in${i.id}" name="note" maxlength="300"></div></div>
          <p><button class="btn primary" type="submit">${esc(t("invClaim"))}</button></p><p class="err" data-err role="alert" hidden></p></form>`;
    } else if (c.side === "citizen" && i.status === "claimed") act = `<p>${esc(t("invWait", { m: m(i.method) }))}</p>`;
    else if (c.side === "lawyer" && ["sent", "claimed"].includes(i.status)){
      act = `${i.status === "claimed" ? `<p><b>${esc(t("invClaimedL", { m: m(i.method), note: i.claim_note ? ` (${i.claim_note})` : "" }))}</b></p>` : ""}
        <p class="rowbtn"><button class="btn primary" type="button" data-post="/api/invoices/${i.id}/confirm" data-confirm>${esc(t(i.status === "claimed" ? "invConfirm" : "invGotCash"))}</button>
          <button class="btn ghost danger-o" type="button" data-post="/api/invoices/${i.id}/cancel" data-confirm>${esc(t("invCancel"))}</button></p><p class="err" data-err hidden></p>
        ${i.status === "claimed" ? `<form class="kform inline" data-api="/api/invoices/${i.id}/reject" novalidate><div class="field"><label for="ir${i.id}">${esc(t("invRejectNote"))}</label><input id="ir${i.id}" name="note" maxlength="300" required></div>
          <button class="btn ghost" type="submit">${esc(t("invReject"))}</button><p class="err" data-err role="alert" hidden></p></form>` : ""}`;
    }
    if (i.status === "paid") act = `<p class="small">${esc(t("invPaidAt", { d: day(new Date(i.paid_at)), m: m(i.method || "cash") }))}</p>` + act;
    return `<li class="card inv st-${i.status}"><div class="invhead"><h3>${esc(t("invNo", { n: i.number }))} · ${esc(i.title)}</h3><span class="tag ${tagCls}">${esc(t("i_" + i.status))}</span></div>
      <div class="tscroll" tabindex="0"><table class="invtable"><thead><tr><th scope="col">${esc(t("invName"))}</th><th scope="col" class="numc">${esc(t("invQty"))}</th><th scope="col" class="numc">${esc(t("invPrice"))}</th><th scope="col" class="numc">${esc(t("invTotal"))}</th></tr></thead>
      <tbody>${rows}</tbody><tfoot><tr><th scope="row" colspan="3">${esc(t("invTotal"))}</th><td class="numc"><b>${esc(sum(i.amount))}</b></td></tr></tfoot></table></div>
      ${i.due_date && ["sent", "claimed"].includes(i.status) ? `<p class="small"><b>${esc(t("invDue", { d: day(i.due_date) }))}</b></p>` : ""}
      ${i.note ? `<p class="pre small">${esc(i.note)}</p>` : ""}
      ${act}
      <p class="rowbtn small"><span>${esc(t("invDl"))}</span><a class="btn ghost sm" href="/hisob/hisobvaraq/${i.id}/pdf" download>PDF</a><a class="btn ghost sm" href="/hisob/hisobvaraq/${i.id}/docx" download>Word</a></p></li>`;
  };
  let form = "";
  if (c.side === "lawyer" && open){
    if (!payout) form = `<p class="note warn" role="note">${esc(t("invNeedPayout"))} <a href="/hisob/profil#tolov">${esc(t("invToProfile"))}</a></p>`;
    else {
      const rows = [0, 1, 2].map(k => `<tr><td><input name="items[${k}][name]" maxlength="200" aria-label="${esc(t("invName"))} ${k + 1}"></td>
        <td><input name="items[${k}][qty]" inputmode="numeric" maxlength="4" value="1" aria-label="${esc(t("invQty"))} ${k + 1}"></td>
        <td><input name="items[${k}][price]" inputmode="numeric" maxlength="14" aria-label="${esc(t("invPrice"))} ${k + 1}"></td></tr>`).join("");
      form = `<details class="invnew"${invoices.length ? "" : " open"}><summary>${esc(t("invNew"))}</summary>
        <form class="kform" data-api="/api/consultations/${c.id}/invoice" novalidate>
          <div class="field"><label for="iv_t">${esc(t("invTitle"))}</label><input id="iv_t" name="title" maxlength="200" required placeholder="${esc(t("invTitlePh"))}"></div>
          <div class="tscroll" tabindex="0"><table class="rvtable invrows"><thead><tr><th scope="col">${esc(t("invName"))}</th><th scope="col">${esc(t("invQty"))}</th><th scope="col">${esc(t("invPrice"))}</th></tr></thead><tbody>${rows}</tbody></table></div>
          <div class="grid2"><div class="field"><label for="iv_d">${esc(t("invDueL"))}</label><input id="iv_d" name="due_date" type="date"></div>
          <div class="field"><label for="iv_n">${esc(t("invNoteL"))}</label><input id="iv_n" name="note" maxlength="500"></div></div>
          <p class="small muted">${esc(t("invSum"))}</p>
          <p><button class="btn primary" type="submit">${esc(t("invSend"))}</button></p><p class="err" data-err role="alert" hidden></p></form></details>`;
    }
  }
  return `<section class="card invbox" id="tolov" aria-labelledby="invH"><h2 class="sec2" id="invH">💳 ${esc(t("inv"))}</h2>
    <p class="small muted">${esc(t("invLead"))}</p>
    ${invoices.length ? `<ul class="invlist">${invoices.map(card).join("")}</ul>` : `<p class="empty">${esc(t("invNone"))}</p>`}${form}</section>`;
}
const PAY = ["payme", "click", "bank", "cash"];

/** Ish holati: So‘rov → Narx taklifi → Kelishuv → Bajarildi (rad etilgan / bekor qilingan — alohida belgi). */
function tracker(t, c){
  const at = FLOW.indexOf(c.status), closed = at < 0;
  return `<nav class="ctrack${closed ? " closed" : ""}" aria-label="${esc(t("track"))}"><ol>${FLOW.map((s, i) => {
    const st = closed ? "" : i < at ? "done" : i === at ? "now" : "";
    return `<li class="${st}"${i === at ? ` aria-current="step"` : ""}><span class="dot" aria-hidden="true">${i < at && !closed ? "✓" : i + 1}</span><span>${esc(t("tr_" + s))}</span></li>`; }).join("")}</ol>
    ${closed ? `<p class="small"><span class="tag">${esc(t("c_" + c.status))}</span></p>` : ""}</nav>`;
}

/** Yozishma: xabarlar ro‘yxati va yuborish formasi (account.js: data-chat, har 15 soniyada yangilanadi). */
function room(t, lang, c, messages, me){
  const other = c.side === "citizen" ? c.lawyer_name : c.citizen_name, open = !["declined", "cancelled"].includes(c.status);
  const seen = Math.max(0, ...messages.filter(m => m.mine && m.read).map(m => m.id));
  const item = m => `<li class="cmsg ${m.mine ? "mine" : "theirs"}${m.kind === "update" ? " upd" : ""}" data-id="${m.id}">
      <p class="mmeta"><b>${esc(m.mine ? t("you") : other)}</b> · <time datetime="${esc(new Date(m.at).toISOString())}">${esc(when(m.at))}</time>${m.mine && m.id <= seen ? ` · <span class="mread">✓✓ ${esc(t("read"))}</span>` : ""}</p>
      ${m.kind === "update" ? `<p class="mstage"><span class="tag">${esc(t("updateTag"))}</span> <b>${esc(t("st_" + (m.stage || "boshqa")))}</b></p>` : ""}
      <p class="pre">${esc(m.body)}</p></li>`;
  const cfg = JSON.stringify({ me: t("you"), other, read: t("read"), upd: t("updateTag"), stages: Object.fromEntries(STAGES.map(s => [s, t("st_" + s)])), tz: process.env.TZ || "Asia/Tashkent", seen }).replace(/</g, "\\u003c");
  const form = open ? `<form class="chatform" data-chat="/api/consultations/${c.id}/message" novalidate>
      ${c.side === "lawyer" ? `<div class="field"><label for="ch_kind">${esc(t("kindLbl"))}</label><select id="ch_kind" name="stage"><option value="">${esc(t("kindText"))}</option>${STAGES.map(s => `<option value="${s}">${esc(t("kindUpdate", { s: t("st_" + s) }))}</option>`).join("")}</select></div>` : ""}
      <div class="field"><label for="ch_body">${esc(t("write"))}</label><textarea id="ch_body" name="body" rows="3" maxlength="${MSG_MAX}" required aria-describedby="ch_hint"></textarea>
        <span class="hint" id="ch_hint">${esc(t("sendHint"))}</span></div>
      <p class="rowbtn"><button class="btn primary" type="submit">${esc(t("send"))}</button></p><p class="err" data-err role="alert" hidden></p></form>`
    : `<p class="note" role="note">${esc(t("closedRoom"))}</p>`;
  return `<section class="card room" id="xabarlar" aria-labelledby="rmH"><h2 class="sec2" id="rmH">💬 ${esc(t("room"))}</h2>
    <p class="small muted">${esc(t("roomLead", { who: other }))}</p>
    <ol class="msgs" id="msgList" data-feed="/api/consultations/${c.id}/messages" data-last="${messages.at(-1)?.id || 0}" aria-live="polite" aria-relevant="additions" tabindex="0" aria-label="${esc(t("room"))}">${messages.map(item).join("")}</ol>
    <p class="empty" data-empty${messages.length ? " hidden" : ""}>${esc(t("noMsg"))}</p>
    ${form}<script type="application/json" id="chat-cfg">${cfg}</script></section>`;
}

const fmtWhen = d => d ? new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: process.env.TZ || "Asia/Tashkent" }).format(new Date(d)).replace(/\//g, ".") : "—";

/** E-IMZO bloki: hujjatga qo‘yilgan imzolar va imzolash tugmasi (oyna — public/esign.js). */
function esignBox(t, lang, c, sigs){
  const open = !["declined", "cancelled"].includes(c.status), mine = sigs.some(s => s.mine);
  const cy = x => lang === "cyr" ? toCyrillic(String(x ?? "")) : String(x ?? "");
  const list = sigs.length ? `<ul class="sigs">${sigs.map(s => `<li class="sig st-${esc(s.status)}">
      <span class="tag ${s.status === "valid" ? "ok" : s.status === "invalid" ? "alert" : ""}">${esc(t("sg_" + s.status))}</span>
      <b>${esc(s.cn)}</b>${s.mine ? ` <span class="small muted">(${esc(t("sgYou"))})</span>` : ""}${s.org ? `<br><span class="small muted">${esc([s.title, s.org].filter(Boolean).join(", "))}</span>` : ""}
      <br><span class="small">${esc(t("sgAt"))}: ${esc(fmtWhen(s.signedAt || s.at))} · ${esc(t("sgCode"))}: <a href="/imzo/${esc(s.code)}"><code>${esc(s.code)}</code></a></span></li>`).join("")}</ul>`
    : `<p class="small muted">${esc(t("esignNone"))}</p>`;
  const cfg = JSON.stringify({ url: `/api/esign/case/${c.id}`, keys: (process.env.EIMZO_KEYS || "").split(",").map(x => x.trim().split(":")).filter(p => p.length === 2 && p[0] && p[1]).flat(),
    tx: Object.fromEntries(["dlgCheck", "dlgNoApp", "dlgOld", "dlgPick", "dlgNoKeys", "dlgExpired", "dlgUntil", "dlgSigning", "dlgSaving", "dlgDone", "dlgFail"].map(k => [k, t(k, { d: "{d}", v: "{v}", c: "{c}", r: "{r}" })])) }).replace(/</g, "\\u003c");
  return `<section class="card esign" id="imzo" aria-labelledby="sgH"><h2 class="sec2" id="sgH">✍️ ${esc(t("esign"))}</h2>
    <p class="small">${esc(t("esignLead"))}</p>${list}
    ${sigs.some(s => s.status === "unverified") ? `<p class="small muted">${esc(t("sgOffNote"))}</p>` : ""}
    ${open ? `<p class="rowbtn"><button class="btn ${mine ? "ghost" : "primary"}" type="button" data-esign aria-haspopup="dialog" aria-controls="esignDlg">${esc(t(mine ? "esignAgain" : "esignBtn"))}</button></p>` : ""}
    <dialog class="dlg esigndlg" id="esignDlg" aria-labelledby="esDlgH">
      <h2 id="esDlgH">${esc(t("dlgTitle"))}</h2>
      <p class="small">${esc(t("dlgWhat"))}</p>
      <p class="esstate" data-es-state role="status" aria-live="polite"></p>
      <fieldset class="eskeys" data-es-keys hidden><legend>${esc(t("dlgPick"))}</legend><div data-es-list></div></fieldset>
      <p class="esget" data-es-get hidden><a href="https://e-imzo.uz" target="_blank" rel="noopener noreferrer">${esc(t("dlgGet"))} ↗</a></p>
      <p class="rowbtn"><button class="btn primary" type="button" data-es-go hidden>${esc(t("dlgSign"))}</button>
        <button class="btn ghost" type="button" data-es-retry hidden>${esc(t("dlgRetry"))}</button>
        <button class="btn ghost" type="button" data-es-close>${esc(t("dlgClose"))}</button></p>
    </dialog><script type="application/json" id="esign-cfg">${cfg}</script></section>`;
}

export function casePage({ lang, cssHref, fs, user, accHref, c, messages = [], signatures = [], invoices = [], payout = false }){
  const t = L(lang), base = lang === "ru" ? "ru" : "uz", kb = kbFor(base), cy = x => lang === "cyr" ? toCyrillic(String(x ?? "")) : String(x ?? "");
  const sc = c.scenario && kb.SCENARIO_BY_ID[c.scenario];
  const title = sc ? cy(sc.title) : `№ ${c.id}`;
  const who = c.side === "citizen" ? `${t("sentTo")}: ${c.lawyer_name}` : `${t("sentFrom")}: ${c.citizen_name}`;
  const contacts = c.side === "citizen" ? [c.lawyer_phone, c.lawyer_email] : ["agreed", "completed"].includes(c.status) ? [c.citizen_phone, c.citizen_email] : [];
  const head = `<p><a href="/hisob">${esc(t("back"))}</a></p>
    <h1>${esc(t("title", { t: title }))}</h1>
    <p class="casemeta"><span class="tag">${esc(t("c_" + c.status))}</span> <b>${esc(who)}</b> · ${esc(t("sentAt"))}: ${esc(cy(fmtDate(new Date(c.case_at || c.created_at), base)))}</p>
    ${contacts.filter(Boolean).length ? `<p class="small">${esc(t("contacts"))}: ${contacts.filter(Boolean).map(esc).join(" · ")}</p>` : ""}
    ${tracker(t, c)}
    ${c.case_data ? `<p class="lead">${esc(t(c.side === "citizen" ? "leadCitizen" : "leadLawyer"))}</p>` : ""}
    ${c.message && c.message !== "—" ? `<section class="card"><h2 class="sec2">${esc(t("message"))}</h2><p class="pre">${esc(c.message)}</p></section>` : ""}`;

  if (!c.case_data || !sc){
    return page({ lang, cssHref, fs, user, accHref, path: `/hisob/ish/${c.id}`, title: t("title", { t: title }), desc: "",
      body: `<div class="casepage">${head}${reviewBox(t, lang, c)}${invoiceBox(t, lang, c, invoices, payout)}${room(t, lang, c, messages, user)}${c.case_withdrawn_at ? `<p class="note warn" role="note">${esc(t("withdrawn"))}</p>` : ""}</div>` });
  }
  const d = c.case_data;
  const p = buildPlan({ scenario: d.scenario, triggerDate: d.triggerDate || undefined, form: d.form || {}, lang: base });
  const dl = p.deadline == null
    ? `<div class="big word">${esc(t("noLimit"))}</div>`
    : `<div class="big">${esc(t(p.daysLeft < 0 ? "late" : "days", { n: Math.abs(p.daysLeft) }))}</div><p>${esc(t("lastDay"))}: <b>${esc(cy(p.deadlineText))}</b></p>`;
  const deadline = `<section class="card casedl" aria-labelledby="cDl"><h2 class="sec2" id="cDl">${esc(t("deadline"))} · ${esc(cy(p.deadlineLabel))}</h2>${dl}
    <p class="small muted">${esc(cy(p.info?.trigger || t("trigger")))}: ${esc(p.trigger ? cy(fmtDate(new Date(p.trigger + "T00:00:00"), base)) : "—")}${p.risk ? ` · ${esc(cy(p.risk.label))}` : ""}</p></section>`;
  const steps = `<section aria-labelledby="cSt"><h2 class="sec" id="cSt">${esc(t("steps"))}</h2><ol class="casesteps">${p.steps.map(st =>
    `<li><b>${esc(cy(st.t))}</b> <span class="small muted">· ${esc(cy(st.org))} · ${esc(cy(st.when))}</span><p>${esc(cy(st.body))}</p></li>`).join("")}</ol></section>`;
  const laws = `<section aria-labelledby="cLw"><h2 class="sec" id="cLw">${esc(t("laws"))}</h2><ul class="caselaws">${p.norms.slice(0, 8).map(n =>
    `<li><span class="art">${esc(cy(n.article || ""))}</span> <b>${esc(cy(n.title))}</b><br><span class="small muted">${esc(cy(n.lawName))}</span>${n.lawUrl ? ` · <a href="${esc(n.lawUrl)}" target="_blank" rel="noopener noreferrer">lex.uz ↗</a>` : ""}</li>`).join("")}</ul></section>`;
  const have = new Set(d.evidence || []);
  const ev = `<section aria-labelledby="cEv"><h2 class="sec" id="cEv">${esc(t("evidence"))}</h2><ul class="caseev">${p.evidence.map((e, i) =>
    `<li class="${have.has(i) ? "have" : "need"}"><span class="tag">${esc(t(have.has(i) ? "evHave" : "evNeed"))}</span> ${esc(cy(e))}</li>`).join("")}</ul></section>`;
  const fieldsSpec = kb.fieldsOf(sc).filter(f => d.form?.[f.k] != null && d.form[f.k] !== "");
  const optLabel = (f, v) => f.options?.find(o => o.v === v)?.text || v;
  const fields = `<section aria-labelledby="cFi"><h2 class="sec" id="cFi">${esc(t("fields"))}</h2><dl class="casefields">${fieldsSpec.map(f =>
    `<div><dt>${esc(cy(f.label))}</dt><dd class="pre">${esc(f.type === "money" ? fmtMoney(Number(d.form[f.k]), lang) : cy(f.type === "select" ? optLabel(f, d.form[f.k]) : d.form[f.k]))}</dd></div>`).join("")}</dl></section>`;
  const rec = sc.docs.find(x => x.id === d.recipient) || sc.docs[0];
  const doc = `<section class="card casedoc" aria-labelledby="cDoc"><h2 class="sec2" id="cDoc">${esc(t("doc"))}</h2>
    <p>${esc(t("recipient"))}: <b>${esc(cy(rec.label))}</b></p>
    <p class="rowbtn"><span>${esc(t("dl"))}</span><a class="btn primary" href="/hisob/ish/${c.id}/docx" download>Word (DOCX)</a><a class="btn ghost" href="/hisob/ish/${c.id}/pdf" download>PDF</a></p></section>`;
  const withdraw = c.side === "citizen" ? `<section class="card casewd"><p class="small">${esc(t("withdrawNote"))}</p>
    <button class="btn ghost danger-o" type="button" data-post="/api/consultations/${c.id}/withdraw" data-confirm="${esc(t("withdrawNote"))}">${esc(t("withdraw"))}</button><p class="err" data-err hidden></p></section>` : "";
  return page({ lang, cssHref, fs, user, accHref, path: `/hisob/ish/${c.id}`, title: t("title", { t: title }), desc: "", body: `
    <div class="casepage">${head}
      ${reviewBox(t, lang, c)}
      ${invoiceBox(t, lang, c, invoices, payout)}
      ${room(t, lang, c, messages, user)}
      <div class="casegrid">${deadline}${doc}</div>
      ${esignBox(t, lang, c, signatures)}
      ${steps}${laws}${ev}${fields}
      ${withdraw}
      <p class="small muted">${esc(t("privacy"))}</p>
    </div>` });
}

/** /imzo va /imzo/:code — E-IMZO imzosini kod bo‘yicha ochiq tekshirish (server/esign.js lookupCode). */
export function verifyPage({ lang, cssHref, fs, user, accHref, code = "", r = null }){
  const t = L(lang), base = lang === "ru" ? "ru" : "uz", kb = kbFor(base), cy = x => lang === "cyr" ? toCyrillic(String(x ?? "")) : String(x ?? "");
  let res = "";
  if (code && !r) res = `<p class="note warn" role="alert">${esc(t("vNone"))}</p>`;
  else if (r){
    const sc = r.scenario && kb.SCENARIO_BY_ID[r.scenario], rec = sc?.docs.find(x => x.id === r.recipient);
    const row = (k, v) => v ? `<div><dt>${esc(t(k))}</dt><dd>${v}</dd></div>` : "";
    res = `<section class="card vres st-${esc(r.status)}" aria-labelledby="vrH"><h2 class="sec2" id="vrH"><span class="tag ${r.status === "valid" ? "ok" : r.status === "invalid" ? "alert" : ""}">${esc(t("sg_" + r.status))}</span> <code>${esc(r.code)}</code></h2>
      <dl class="casefields">${row("vDoc", sc ? esc(cy(sc.title)) + (rec ? ` — ${esc(cy(rec.label))}` : "") : "")}
        ${row("vSigner", `<b>${esc(r.cn)}</b>${r.org || r.title ? `<br><span class="small muted">${esc([r.title, r.org].filter(Boolean).join(", "))}</span>` : ""}`)}
        ${row("vIds", [r.tin, r.pinfl].filter(Boolean).map(esc).join(" · "))}
        ${row("sgAt", esc(fmtWhen(r.signedAt || r.at)))}${row("vValidTo", esc(fmtWhen(r.validTo)))}
        ${row("vSha", `<code class="wrapcode">${esc(r.sha)}</code>`)}</dl>
      <p class="note ${r.current ? "" : "warn"}" role="note">${esc(t(r.current ? "vCurrent" : "vChanged"))}</p>
      ${r.status === "unverified" ? `<p class="small muted">${esc(t("sgOffNote"))}</p>` : ""}</section>`;
  }
  return page({ lang, cssHref, fs, user, accHref, path: code ? `/imzo/${encodeURIComponent(code)}` : "/imzo", title: t("vTitle"), desc: t("vLead"), body: `
    <div class="casepage verify"><h1>${esc(t("vTitle"))}</h1><p class="lead">${esc(t("vLead"))}</p>
      <form class="card vform" data-goto="/imzo/" novalidate><div class="field"><label for="vcode">${esc(t("vCode"))}</label>
        <input id="vcode" name="code" autocomplete="off" spellcheck="false" maxlength="24" placeholder="XXXX-XXXX-XXXX-XXXX" value="${esc(code)}" required></div>
        <p class="rowbtn"><button class="btn primary" type="submit">${esc(t("vGo"))}</button></p></form>
      ${res}<p class="small muted">${esc(t("vPrivacy"))}</p></div>` });
}
