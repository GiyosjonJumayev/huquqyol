// Hisob sahifalari: kirish, ro‘yxatdan o‘tish, «Hisobim» (fuqaro / yurist / tashkilot), admin paneli.
// Serverda chiziladi; formalar public/account.js orqali JSON API ga yuboriladi (inline skript yo‘q — qat’iy CSP).
import { page, tr as btr, pick, areaList } from "./business.js";
import { ADMIN_SECTIONS } from "./access.js";
import { fmtSum, fmtDate } from "../public/i18n.js";
import { toCyrillic } from "../public/translit.js";
import { kbFor, COURTS, PRACTICE } from "./kb.js";
import { actTypes } from "./practice.js";
import { PRICES, providers } from "./billing.js";
import { mailEnabled } from "./mail.js";

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
const T = {
  bar: ["Ulush (diagramma)", "Доля (диаграмма)"],
  login: ["Kirish", "Вход"], register: ["Ro‘yxatdan o‘tish", "Регистрация"], email: ["E-pochta", "Эл. почта"], password: ["Parol", "Пароль"],
  name: ["F.I.Sh.", "ФИО"], phone: ["Telefon (ixtiyoriy)", "Телефон (необязательно)"],
  pwHint: ["Kamida 8 belgi: harf va raqam.", "Не менее 8 символов: буквы и цифры."],
  noAcc: ["Hisobingiz yo‘qmi?", "Нет аккаунта?"], haveAcc: ["Hisobingiz bormi?", "Уже есть аккаунт?"],
  loginLead: ["Yurist, tashkilot yoki fuqaro sifatida hisobingizga kiring.", "Войдите как юрист, организация или гражданин."],
  regLead: ["Fuqarolar uchun hujjat tayyorlash hisobsiz ham bepul. Hisob yuristga so‘rov yuborish, obuna va kelishuvlar uchun kerak.", "Гражданам готовить документы можно бесплатно и без аккаунта. Аккаунт нужен для запросов юристам, подписки и договорённостей."],
  roleQ: ["Kim sifatida", "В качестве кого"], rCitizen: ["Fuqaro", "Гражданин"], rLawyer: ["Yurist yoki advokat", "Юрист или адвокат"], rOrg: ["Tashkilot (korxona, muassasa, firma)", "Организация (предприятие, учреждение, фирма)"],
  orgName: ["Tashkilot nomi", "Название организации"], orgKind: ["Turi", "Тип"], inn: ["STIR (9 raqam, ixtiyoriy)", "ИНН (9 цифр, необязательно)"],
  kKorxona: ["Korxona", "Предприятие"], kMuassasa: ["Muassasa", "Учреждение"], kFirma: ["Yuridik firma", "Юридическая фирма"], kByuro: ["Advokatlik byurosi", "Адвокатское бюро"], kBoshqa: ["Boshqa", "Другое"],
  terms: ["Foydalanish shartlari va ma’lumotlarim qayta ishlanishiga roziman.", "Согласен(-на) с условиями использования и обработкой моих данных."],
  trialNote: ["Yurist va tashkilotlar uchun 14 kunlik bepul sinov avtomatik yoqiladi.", "Для юристов и организаций автоматически включается бесплатный пробный период на 14 дней."],
  dbOff: ["Hisobga kirish hozircha ishlamayapti. Reja va arizani hisobsiz ham tayyorlashingiz mumkin.", "Вход в аккаунт сейчас недоступен. План и заявление можно подготовить и без аккаунта."],
  hello: ["Salom, {n}", "Здравствуйте, {n}"], logout: ["Chiqish", "Выйти"],
  subs: ["Obuna", "Подписка"], noSubs: ["Hozircha obunangiz yo‘q.", "Подписки пока нет."], subscribe: ["Tariflar va obuna", "Тарифы и подписка"],
  until: ["{d} gacha", "до {d}"], price: ["Narx", "Цена"],
  st_trial: ["Sinov", "Пробный"], st_pending: ["To‘lov kutilmoqda", "Ожидает оплаты"], st_active: ["Faol", "Активна"], st_cancelled: ["Bekor qilingan", "Отменена"], st_expired: ["Muddati tugagan", "Истекла"],
  pl_pro: ["Yurist Pro", "Юрист Pro"], pl_firma: ["Firma", "Фирма"], pl_biznes: ["Kompaniya", "Компания"], pl_org: ["Tashkilot", "Организация"],
  payNote: ["To‘lov tizimi ulanmaguncha hisob-faktura bo‘yicha to‘lanadi; to‘lov tasdiqlangach obuna 30 kunga faollashadi.", "Пока платёжная система не подключена, оплата по счёту; после подтверждения подписка активна 30 дней."],
  myCons: ["Mening so‘rovlarim va kelishuvlarim", "Мои запросы и договорённости"],
  invOpen: ["to‘lanmagan hisob: {n}", "неоплаченных счетов: {n}"],
  rvKind: ["Hujjat tekshiruvi", "Проверка документа"], rvDue: ["xulosa {d} gacha", "заключение до {d}"], rvWrite: ["Xulosa yozish", "Написать заключение"],
  rvRead: ["Xulosani o‘qish", "Прочитать заключение"], rvFixed: ["qat’iy narx", "фиксированная цена"],
  roomOpen: ["Ish xonasi", "Комната дела"], unread: ["o‘qilmagan xabar", "непрочитанных"], caseAttached: ["reja va ariza biriktirilgan", "план и заявление приложены"], caseOpen: ["Reja va ariza (ish)", "План и заявление (дело)"], caseGone: ["Ish ma’lumotlari o‘chirilgan.", "Данные дела удалены."], noCons: ["Hali so‘rov yo‘q. Katalogdan yurist tanlang.", "Запросов пока нет. Выберите юриста в каталоге."],
  inCons: ["Mijozlardan so‘rovlar", "Запросы клиентов"], noIn: ["Hozircha mijozlardan so‘rov yo‘q. Profilingiz to‘liq bo‘lsa, ular tezroq keladi.", "Запросов от клиентов пока нет. С заполненным профилем они приходят быстрее."],
  c_requested: ["So‘rov yuborilgan", "Запрос отправлен"], c_offered: ["Narx taklif qilingan", "Предложена цена"], c_agreed: ["Kelishuv tuzilgan", "Договорённость заключена"],
  c_completed: ["Bajarilgan", "Выполнено"], c_declined: ["Rad etilgan", "Отклонено"], c_cancelled: ["Bekor qilingan", "Отменено"],
  agree: ["Roziman — kelishuv tuzish", "Согласен — заключить договорённость"], cancel: ["Bekor qilish", "Отменить"],
  offer: ["Narx taklif qilish", "Предложить цену"], offerPrice: ["Narx, so‘m", "Цена, сум"], offerNote: ["Izoh (xizmat hajmi, muddat)", "Комментарий (объём, сроки)"],
  decline: ["Rad etish", "Отклонить"], complete: ["Bajarildi", "Выполнено"],
  commission: ["Platforma komissiyasi: {p}%", "Комиссия платформы: {p}%"],
  profile: ["Katalogdagi profil", "Профиль в каталоге"], prof_pending: ["Moderatsiyada", "На модерации"], prof_approved: ["Tasdiqlangan — katalogda", "Подтверждён — в каталоге"], prof_rejected: ["Rad etilgan", "Отклонён"],
  profNone: ["Profil yo‘q. Kabinetda to‘ldirib, katalogga ariza yuboring.", "Профиля нет. Заполните его в кабинете и отправьте заявку."], toCabinet: ["Kabinetga o‘tish", "Перейти в кабинет"],
  security: ["Xavfsizlik", "Безопасность"], curPw: ["Joriy parol", "Текущий пароль"], newPw: ["Yangi parol", "Новый пароль"], changePw: ["Parolni almashtirish", "Сменить пароль"],
  pwChanged: ["Parol almashtirildi.", "Пароль изменён."],
  org: ["Tashkilot", "Организация"],
  contactsOf: ["Aloqa", "Контакты"],
  rvAsk: ["Ish bajarildi. Yuristni baholang — bu boshqa fuqarolarga tanlashda yordam beradi.", "Дело выполнено. Оцените юриста — это поможет другим гражданам с выбором."],
  rvStars: ["Baho", "Оценка"], rvText: ["Izoh (ixtiyoriy, ism-sharif va telefon yozmang)", "Комментарий (необязательно, без ФИО и телефонов)"], rvSend: ["Baholash", "Оценить"],
  rvYours: ["Sizning bahoingiz", "Ваша оценка"], rvGot: ["Mijoz bahosi", "Оценка клиента"], rvHidden: ["moderator yashirgan", "скрыто модератором"],
  rvReplyL: ["Javob yozish (bir marta, hammaga ko‘rinadi)", "Ответить (один раз, видно всем)"], rvReplyBtn: ["Javobni yuborish", "Отправить ответ"], rvReplyed: ["Sizning javobingiz", "Ваш ответ"],
  ad_baho: ["Baholar", "Оценки"], rvModLead: ["Fuqarolar bajarilgan ish uchun qo‘ygan baholar. Haqorat, shaxsiy ma’lumot yoki reklama bo‘lsa — yashiring (baho o‘rtachadan ham chiqadi).", "Оценки граждан за выполненные дела. Оскорбления, личные данные или реклама — скройте (оценка уйдёт и из среднего)."],
  rvHide: ["Yashirish", "Скрыть"], rvShow: ["Qaytarish", "Вернуть"],
  // Admin
  adTitle: ["Admin paneli", "Панель администратора"],
  ad_umumiy: ["Umumiy", "Обзор"], ad_murojaat: ["Murojaatlar", "Обращения"], ad_daromad: ["Daromad", "Доход"], ad_obuna: ["Obunalar", "Подписки"],
  ad_yurist: ["Yuristlar", "Юристы"], ad_kelishuv: ["Kelishuvlar", "Договорённости"], ad_users: ["Foydalanuvchilar", "Пользователи"],
  kAppeals: ["Murojaatlar (holat ochilgan)", "Обращения (открыт план)"], kDocs: ["Tayyorlangan hujjatlar", "Подготовлено документов"], kUsers: ["Foydalanuvchilar", "Пользователи"],
  kActive: ["Faol obunalar", "Активные подписки"], kMrr: ["Oylik takroriy daromad (MRR)", "Ежемесячный доход (MRR)"], kMonth: ["Shu oy tushum", "Поступления за месяц"],
  kCons: ["Kelishuvlar", "Договорённости"], kComm: ["Komissiya (jami)", "Комиссия (всего)"], kOut: ["Doiradan tashqari so‘rovlar", "Запросы вне охвата"],
  byDomain: ["Sohalar bo‘yicha murojaatlar", "Обращения по сферам"], domain: ["Soha", "Сфера"], appeals: ["Murojaat", "Обращения"], docs: ["Hujjat", "Документы"], share: ["Ulush", "Доля"],
  topCases: ["Eng ko‘p holatlar", "Самые частые ситуации"], last30: ["So‘nggi 30 kun", "Последние 30 дней"], day: ["Kun", "День"],
  revMonth: ["Oylar bo‘yicha tushum", "Поступления по месяцам"], month: ["Oy", "Месяц"], fromSubs: ["Obunalar", "Подписки"], fromComm: ["Komissiya", "Комиссия"], total: ["Jami", "Итого"],
  pendingPay: ["Tasdiqlanmagan to‘lovlar", "Неподтверждённые платежи"], confirm: ["To‘lovni tasdiqlash", "Подтвердить оплату"], amount: ["Summa", "Сумма"], who: ["Kim", "Кто"], what: ["Nima uchun", "За что"],
  subsBy: ["Tariflar bo‘yicha obunalar", "Подписки по тарифам"], plan: ["Tarif", "Тариф"], status: ["Holat", "Статус"], count: ["Soni", "Кол-во"],
  orgSubs: ["Tashkilot, korxona va firmalar obunalari", "Подписки организаций, предприятий и фирм"], trialEnd: ["7 kun ichida sinovi tugaydiganlar", "Пробный период заканчивается в 7 дней"],
  pendingLaw: ["Moderatsiyadagi yuristlar", "Юристы на модерации"], approve: ["Tasdiqlash", "Подтвердить"], reject: ["Rad etish", "Отклонить"], license: ["Litsenziya", "Лицензия"],
  perLawyer: ["Yuristlar bo‘yicha: qancha fuqaro murojaat qilgan", "По юристам: сколько граждан обратилось"], views: ["Profil ko‘rishlari", "Просмотры профиля"],
  requests: ["So‘rovlar", "Запросы"], agreed: ["Kelishuv", "Договорённости"], completed: ["Bajarilgan", "Выполнено"], value: ["Kelishuv summasi", "Сумма договорённостей"],
  demoViews: ["Namuna profillar ko‘rishlari", "Просмотры демо-профилей"],
  consBy: ["Kelishuvlar holati bo‘yicha", "Договорённости по статусу"], consDomain: ["Kelishuvlar sohalar bo‘yicha", "Договорённости по сферам"],
  roles: ["Rollar bo‘yicha", "По ролям"], newUsers: ["Yangi foydalanuvchilar (oylar)", "Новые пользователи (по месяцам)"], recent: ["So‘nggi foydalanuvchilar", "Последние пользователи"],
  role: ["Rol", "Роль"], created: ["Ro‘yxatdan o‘tgan", "Зарегистрирован"], lastLogin: ["Oxirgi kirish", "Последний вход"], save: ["Saqlash", "Сохранить"],
  ro_citizen: ["Fuqaro", "Гражданин"], ro_lawyer: ["Yurist", "Юрист"], ro_org: ["Tashkilot", "Организация"], ro_admin: ["Admin", "Админ"], ro_moderator: ["Moderator", "Модератор"], ro_guest: ["Mehmon", "Гость"],
  forgot: ["Parolni unutdingizmi?", "Забыли пароль?"], code2: ["Autentifikator kodi (yoki zaxira kod)", "Код из приложения (или резервный)"],
  lnkPays: ["To‘lovlarim", "Мои платежи"], lnkTeam: ["Jamoa", "Команда"], lnkSec: ["Xavfsizlik va ma’lumotlarim", "Безопасность и данные"],
  ad_jurnal: ["Jurnal", "Журнал"], jrLead: ["Kim, qachon, nima qildi: pul, rol va moderatsiya amallari. Shaxsiy matnlar yozilmaydi.", "Кто, когда и что сделал: деньги, роли, модерация. Личные тексты не записываются."], jrAct: ["Amal", "Действие"], jrTarget: ["Obyekt", "Объект"], jrWhen: ["Vaqt", "Время"],
  txH: ["To‘lovlar", "Платежи"], setPrice: ["Narx belgilash", "Назначить цену"], refund: ["Qaytarish", "Вернуть"], provOn: ["Ulangan to‘lov usullari: {l}", "Подключённые способы оплаты: {l}"], provOff: ["To‘lov tizimi ulanmagan (.env: PAYME_*, CLICK_*, COMPANY_*)", "Платёжные системы не подключены (.env: PAYME_*, CLICK_*, COMPANY_*)"], markPaid: ["Bank orqali tushdi", "Поступил через банк"],
  ps_pending: ["Kutilmoqda", "Ожидает"], ps_paid: ["To‘langan", "Оплачен"], ps_refunded: ["Qaytarilgan", "Возвращён"], ps_cancelled: ["Bekor", "Отменён"],
  ad_baza: ["Huquqiy baza", "Правовая база"], bzTitle: ["Yo‘nalish bazasiga hujjat qo‘shish", "Добавить акт в базу направлений"],
  bzLead: ["Qo‘shilgan hujjat shu yo‘nalishdagi yuristlarning kabinetida darhol paydo bo‘ladi. Faqat rasmiy havola (lex.uz, gov.uz, sud.uz).", "Добавленный акт сразу появится в кабинете юристов этого направления. Только официальная ссылка (lex.uz, gov.uz, sud.uz)."],
  bzUz: ["Nomi (o‘zbekcha)", "Название (узб.)"], bzRu: ["Nomi (ruscha, ixtiyoriy)", "Название (рус., необязательно)"], bzType: ["Turi", "Тип"], bzNum: ["Raqami", "Номер"], bzDate: ["Sanasi", "Дата"], bzUrl: ["Havola", "Ссылка"], bzAreas: ["Yo‘nalishlar", "Направления"],
  bzAdd: ["Bazaga qo‘shish", "Добавить в базу"], bzList: ["Qo‘lda qo‘shilganlar", "Добавленные вручную"], bzDel: ["O‘chirish", "Удалить"], bzBase: ["Asosiy bazada tekshirilgan hujjatlar: {n}", "Проверенных актов в основной базе: {n}"],
  ad_rasm: ["Rasmlar", "Фото"], ad_parol: ["Parol", "Пароль"],
  photoQueue: ["Tekshirilmagan rasmlar", "Непроверенные фото"], photoLead: ["Yuristlar katalog uchun yuklagan rasmlar. Rasmda odamning yuzi bo‘lishi kerak; reklama va nomaqbul tasvir bo‘lmasligi kerak.", "Фото, загруженные юристами для каталога. На фото должно быть лицо человека, без рекламы и недопустимых изображений."],
  photoOk: ["Tasdiqlash", "Одобрить"], photoDel: ["Rasmni o‘chirish", "Удалить фото"], photoOf: ["{n} rasmi", "Фото: {n}"], uploaded: ["Yuklangan", "Загружено"],
  modLead: ["Moderator paneli: yurist arizalari va rasmlar.", "Панель модератора: заявки юристов и фото."],
  apTitle: ["Yurist bo‘lish", "Стать юристом"],
  apLead: ["Ariza moderatorga yuboriladi. Litsenziya yoki guvohnoma tekshirilgach, hisobingiz yurist hisobiga aylanadi va profilingizni to‘ldirishingiz mumkin.", "Заявка уходит модератору. После проверки лицензии или удостоверения ваш аккаунт станет аккаунтом юриста, и вы сможете заполнить профиль."],
  apKind: ["Kim sifatida", "В качестве кого"], k_advokat: ["Advokat", "Адвокат"], k_yurist: ["Yurist", "Юрист"], k_firma: ["Yuridik firma", "Юридическая фирма"], k_mediator: ["Mediator", "Медиатор"],
  apFirm: ["Firma yoki byuro (ixtiyoriy)", "Фирма или бюро (необязательно)"], apLicense: ["Litsenziya yoki guvohnoma raqami", "Номер лицензии или удостоверения"],
  apRegion: ["Hudud", "Регион"], apDistrict: ["Tuman yoki shahar", "Район или город"], apExp: ["Tajriba (yil)", "Опыт (лет)"], apPhone: ["Telefon", "Телефон"],
  apAreas: ["Faoliyat sohalari", "Сферы практики"], apFormats: ["Xizmat shakli", "Формат"], online: ["Onlayn", "Онлайн"], office: ["Ofisda", "В офисе"],
  apLangs: ["Tillar", "Языки"], l_uz: ["O‘zbek", "Узбекский"], l_ru: ["Rus", "Русский"], l_en: ["Ingliz", "Английский"],
  apHeadline: ["Qisqa tavsif", "Краткое описание"], apAbout: ["O‘zingiz haqida", "О себе"],
  apConsent: ["Ma’lumotlarim to‘g‘ri; litsenziya tekshirilishiga roziman.", "Мои данные верны; согласен на проверку лицензии."],
  apSend: ["Arizani yuborish", "Отправить заявку"],
  apStatus: ["Arizangiz holati", "Статус заявки"], ap_pending: ["Ko‘rib chiqilmoqda", "На рассмотрении"], ap_rejected: ["Rad etildi", "Отклонена"], ap_approved: ["Tasdiqlandi", "Одобрена"],
  apAgain: ["Arizani yangilab qayta yuborish mumkin.", "Можно обновить заявку и отправить снова."],
  apCta: ["Siz yuristmisiz? Katalogga qo‘shilish uchun ariza bering.", "Вы юрист? Подайте заявку на включение в каталог."], apGo: ["Yurist bo‘lish →", "Стать юристом →"],
  fbTitle: ["Bu bo‘lim sizning hisobingiz uchun emas", "Этот раздел не для вашего аккаунта"],
  fbRole: ["Siz «{r}» sifatida kirgansiz. Bu sahifani boshqa turdagi hisob ochadi.", "Вы вошли как «{r}». Эту страницу открывает аккаунт другого типа."],
  fbSection: ["Bu bo‘lim sizning rolingiz uchun yopiq.", "Этот раздел закрыт для вашей роли."],
  fbHome: ["Mening sahifamga", "На мою страницу"], fbStart: ["Bosh sahifaga", "На главную"], fbOther: ["Boshqa hisob bilan kirish", "Войти в другой аккаунт"],
  none: ["Hozircha bu yerda hech narsa yo‘q.", "Пока здесь ничего нет."], statsOff: ["Anonim statistika o‘chirilgan (STATS=0).", "Анонимная статистика отключена (STATS=0)."]
};
const L = lang => (k, v = {}) => { const s = (T[k] || [k, k])[lang === "ru" ? 1 : 0].replace(/\{(\w+)\}/g, (_, x) => v[x] ?? ""); return lang === "cyr" ? toCyrillic(s) : s; };
const money = (n, lang) => `${fmtSum(Number(n) || 0)} ${lang === "ru" ? "сум" : lang === "cyr" ? "сўм" : "so‘m"}`;
const date = (d, lang) => d ? (s => lang === "cyr" ? toCyrillic(s) : s)(fmtDate(new Date(d), lang === "ru" ? "ru" : "uz")) : "—";
const field = (id, label, input, hint = "") => `<div class="field"><label for="${id}">${esc(label)}</label>${input}${hint ? `<span class="hint">${esc(hint)}</span>` : ""}</div>`;
const err = `<p class="err" data-err role="alert" hidden></p>`;
// «Chiqish» — qizil tugma (matn + belgi), klaviatura bilan ishlaydi; public/session.js boshqaradi
const LOGOUT_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 17l-5-5 5-5"/><path d="M5 12h11"/></svg>';
export const logoutButton = t => `<button class="btn danger logoutbtn" type="button" data-logout>${LOGOUT_ICON}<span>${esc(t("logout"))}</span></button>`;
const safeNext = n => typeof n === "string" && /^\/[a-z0-9/_-]*(\?[a-z0-9=&_%-]*)?$/i.test(n) && !n.startsWith("//") ? n : "";

// ---------- Kirish va ro‘yxatdan o‘tish ----------
// Standartlar: WCAG 2.2 (3.3.7 takror kiritmaslik, 3.3.8 kirishda kognitiv test yo‘q — parolni joylash va menejer ishlaydi), NIST SP 800-63B
// (uzun parol ruxsat, keng tarqalgan parollar rad, majburiy almashtirish yo‘q), to‘g‘ri autocomplete, maydon bo‘yicha xato va fokus.
const A = {
  welcomeBack: ["Qaytganingizdan xursandmiz", "Рады видеть вас снова"],
  sideLogin: ["Bitta hisob — o‘z rolingiz uchun ish joyi.", "Один аккаунт — рабочее место под вашу роль."],
  perkCit: ["Fuqaro: arizalar, yuristga so‘rovlar va kelishuvlar", "Гражданин: заявления, запросы юристам и договорённости"],
  perkLaw: ["Yurist va advokat: mijozlar, ishlar, muddatlar, katalogdagi profil", "Юрист и адвокат: клиенты, дела, сроки, профиль в каталоге"],
  perkOrg: ["Kompaniya: shartnomalar, muddatlar, xatlar va tayyor hujjatlar", "Компания: договоры, сроки, письма и готовые документы"],
  secure: ["Parollar shifrlangan holda saqlanadi (scrypt). Ikki bosqichli kirish va qurilmalarni boshqarish — «Xavfsizlik» bo‘limida.", "Пароли хранятся в зашифрованном виде (scrypt). Двухэтапный вход и управление устройствами — в разделе «Безопасность»."],
  show: ["Ko‘rsatish", "Показать"], hide: ["Yashirish", "Скрыть"], showPw: ["Parolni ko‘rsatish", "Показать пароль"],
  caps: ["Caps Lock yoqilgan.", "Включён Caps Lock."], or: ["yoki", "или"],
  linkH: ["Parolsiz kirish", "Вход без пароля"], linkLead: ["E-pochtangizga bir martalik kirish havolasini yuboramiz (15 daqiqa amal qiladi).", "Отправим на почту одноразовую ссылку для входа (действует 15 минут)."],
  linkBtn: ["Havolani yuborish", "Отправить ссылку"], linkSentOk: ["Agar bu e-pochta bilan hisob bo‘lsa, havola yuborildi. Pochtangizni (va «Spam» papkasini) tekshiring.", "Если аккаунт с этой почтой есть, ссылка отправлена. Проверьте почту (и папку «Спам»)."],
  emailHint: ["Masalan: ism@mail.uz", "Например: name@mail.uz"],
  regH: ["Hisob yaratish", "Создать аккаунт"], regLead2: ["2 daqiqa. Fuqarolar uchun reja va ariza hisobsiz ham bepul.", "2 минуты. Гражданам план и заявление доступны и без аккаунта."],
  rolePick: ["Kim sifatida foydalanasiz?", "Как вы будете пользоваться?"],
  rcCitizenD: ["Ariza tayyorlash bepul. Hisob — yuristga ish yuborish va kelishuvlar uchun.", "Заявления — бесплатно. Аккаунт — чтобы отправлять дело юристу и вести договорённости."],
  rcLawyerD: ["Mijozlar va ishlar kartotekasi, muddatlar, blanka, katalogda profil.", "Картотека клиентов и дел, сроки, бланк, профиль в каталоге."],
  rcOrgD: ["Yuristi yo‘q korxona uchun: shartnomalar, muddatlar, xatlar, tayyor hujjatlar.", "Для компании без юриста: договоры, сроки, письма, готовые документы."],
  rCompany: ["Kompaniya yoki tashkilot", "Компания или организация"], free: ["Bepul", "Бесплатно"], trial14: ["14 kun bepul", "14 дней бесплатно"],
  secOrg: ["Kompaniya", "Компания"], secLawyer: ["Faoliyatingiz", "Ваша практика"], secYou: ["Siz haqingizda", "О вас"], secLogin: ["Kirish ma’lumotlari", "Данные для входа"],
  orgSize: ["Xodimlar soni", "Количество сотрудников"], notSet: ["— tanlang —", "— выберите —"],
  lawKind: ["Siz kimsiz", "Кто вы"], lawLicense: ["Litsenziya yoki guvohnoma raqami (ixtiyoriy)", "Номер лицензии или удостоверения (необязательно)"],
  lawLicenseH: ["Katalogga chiqish uchun moderator tekshiradi. Hozir bo‘sh qoldirsangiz, keyin profilda kiritasiz.", "Для каталога модератор проверит его. Можно оставить пустым и указать позже в профиле."],
  lawFirm: ["Byuro yoki firma (ixtiyoriy)", "Бюро или фирма (необязательно)"],
  nameYou: ["Ismingiz va familiyangiz", "Имя и фамилия"], nameOrgH: ["Hisob egasi — kompaniya nomidan ishlaydigan shaxs.", "Владелец аккаунта — человек, работающий от имени компании."],
  pwNew: ["Parol o‘ylab toping", "Придумайте пароль"], pwRules: ["Parol talablari", "Требования к паролю"],
  ruleLen: ["kamida 8 belgi (12+ — yaxshiroq)", "не менее 8 символов (12+ — лучше)"], ruleLetter: ["harf", "буква"], ruleDigit: ["raqam", "цифра"],
  pwTip: ["Maslahat: 3–4 so‘zli ibora eslab qolishga oson va buzish qiyin, masalan «choynak-yashil-bahor-7».", "Совет: фраза из 3–4 слов легко запоминается и трудно подбирается, например «чайник-зелёный-весна-7»."],
  strength: ["Parol kuchi", "Надёжность пароля"], st0: ["juda zaif", "очень слабый"], st1: ["zaif", "слабый"], st2: ["o‘rtacha", "средний"], st3: ["yaxshi", "хороший"], st4: ["kuchli", "сильный"],
  consentA: ["Men", "Я принимаю"], offer: ["foydalanish shartlari (oferta)", "условия использования (оферту)"], and: ["va", "и"], privacyL: ["maxfiylik siyosati", "политику конфиденциальности"], consentB: ["bilan tanishdim va roziman.", "и согласен(-на) с ними."],
  createBtn: ["Hisob yaratish", "Создать аккаунт"], trialCit: ["Fuqaro hisobi doim bepul.", "Аккаунт гражданина всегда бесплатный."],
  trialPro: ["14 kunlik bepul sinov avtomatik yoqiladi — karta kerak emas, avtomatik yechib olish yo‘q.", "Бесплатный период 14 дней включается автоматически — без карты и автосписаний."],
  linkPageH: ["Hisobga kirish", "Вход в аккаунт"], linkPageLead: ["Kirish uchun tugmani bosing. Havola bir marta ishlaydi.", "Нажмите кнопку, чтобы войти. Ссылка срабатывает один раз."],
  linkBad: ["Havola eskirgan yoki allaqachon ishlatilgan. Yangisini so‘rang yoki parol bilan kiring.", "Ссылка устарела или уже использована. Запросите новую или войдите с паролем."],
  enter: ["Kirish", "Войти"]
};
const aT = lang => (k, v = {}) => { const s = (A[k] || T[k] || [k, k])[lang === "ru" ? 1 : 0].replace(/\{(\w+)\}/g, (_, x) => v[x] ?? ""); return lang === "cyr" ? toCyrillic(s) : s; };
const EYE = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const pwField = (t, id, label, ac, hint = "", extra = "") => `<div class="field need"><label for="${id}">${esc(label)}</label>
  <div class="pwwrap"><input id="${id}" name="password" type="password" required maxlength="200" autocomplete="${ac}" autocapitalize="none" spellcheck="false"${hint ? ` aria-describedby="${id}_h ${id}_caps"` : ` aria-describedby="${id}_caps"`}${extra}>
  <button class="pwtoggle" type="button" data-pw-toggle="${id}" aria-controls="${id}" aria-pressed="false" aria-label="${esc(t("showPw"))}" data-show="${esc(t("show"))}" data-hide="${esc(t("hide"))}">${EYE}<span>${esc(t("show"))}</span></button></div>
  <span class="hint warn" id="${id}_caps" data-caps hidden>⇪ ${esc(t("caps"))}</span>${hint ? `<span class="hint" id="${id}_h">${esc(hint)}</span>` : ""}</div>`;
const emailField = (t, id, ac, val = "") => `<div class="field need"><label for="${id}">${esc(t("email"))}</label>
  <input id="${id}" name="email" type="email" required maxlength="254" autocomplete="${ac}" inputmode="email" autocapitalize="none" spellcheck="false" value="${esc(val)}" aria-describedby="${id}_s" data-email-check>
  <span class="hint" id="${id}_s" data-email-sugg aria-live="polite"></span></div>`;
const side = (t, mode) => `<aside class="authside" aria-labelledby="as_h"><p class="eyebrow">HuquqYo‘l</p>
  <h2 id="as_h">${esc(t(mode === "login" ? "welcomeBack" : "regH"))}</h2><p>${esc(t(mode === "login" ? "sideLogin" : "regLead2"))}</p>
  <ul class="authperks"><li data-perk="citizen">${esc(t("perkCit"))}</li><li data-perk="lawyer">${esc(t("perkLaw"))}</li><li data-perk="org">${esc(t("perkOrg"))}</li></ul>
  <p class="small authsec">🔒 ${esc(t("secure"))}</p></aside>`;

export function loginPage({ lang, cssHref, fs, user, accHref, query, db }){
  const t = aT(lang), next = safeNext(query.next), qs = next ? `?next=${encodeURIComponent(next)}` : "";
  const mail = mailEnabled();
  return page({ lang, cssHref, fs, user, accHref, path: "/kirish", title: t("login"), desc: t("loginLead"), body: `
    <div class="authwrap">${side(t, "login")}
    <section class="card authcard" aria-labelledby="lg_h"><h1 id="lg_h">${esc(t("login"))}</h1><p class="lead">${esc(t("loginLead"))}</p>
    ${!db ? `<p class="note warn">${esc(t("dbOff"))}</p>` : `<form class="kform authform" data-api="/api/auth/login"${next ? ` data-next="${esc(next)}"` : ""} novalidate>
      ${emailField(t, "l_email", "username")}
      ${pwField(t, "l_pw", t("password"), "current-password")}
      <p class="small authforgot"><a href="/parol-unutdim">${esc(t("forgot"))}</a></p>
      <div data-code hidden>${field("l_code", t("code2"), `<input id="l_code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="20" autocapitalize="none">`)}</div>
      <button class="btn primary wide" type="submit">${esc(t("login"))}</button>${err}</form>
    ${mail ? `<div class="orline" role="separator"><span>${esc(t("or"))}</span></div>
    <details class="linkbox"><summary>✉ ${esc(t("linkH"))}</summary><form class="kform" data-api="/api/auth/link" data-ok="${esc(t("linkSentOk"))}" novalidate>
      <p class="small muted">${esc(t("linkLead"))}</p>${emailField(t, "k_email", "email")}
      <button class="btn ghost" type="submit">${esc(t("linkBtn"))}</button><p class="ok" data-ok-msg role="status" hidden></p>${err}</form></details>` : ""}
    <p class="authalt">${esc(t("noAcc"))} <a href="/royxat${qs}">${esc(t("register"))}</a></p>`}</section></div>` });
}

export function registerPage({ lang, cssHref, fs, user, accHref, query, db }){
  const t = aT(lang), tar = query.tarif;
  const role0 = ["org", "biznes"].includes(tar) ? "org" : tar ? "lawyer" : (["lawyer", "org"].includes(query.rol) ? query.rol : "citizen");
  const next = safeNext(query.next) || (tar && tar !== "biznes" ? "/tariflar" : "");
  const kinds = [["korxona", "kKorxona"], ["muassasa", "kMuassasa"], ["firma", "kFirma"], ["byuro", "kByuro"], ["boshqa", "kBoshqa"]];
  const shown = r => r.split(" ").includes(role0) ? "" : " hidden";
  const card = (v, title, desc, badge) => `<label class="rolecard"><input type="radio" name="role" value="${v}"${v === role0 ? " checked" : ""} data-role-switch>
    <span class="rc"><b>${esc(title)}</b><span class="small">${esc(desc)}</span><span class="chip${v === "citizen" ? "" : " ok"}">${esc(badge)}</span></span></label>`;
  return page({ lang, cssHref, fs, user, accHref, path: "/royxat", title: t("register"), desc: t("regLead"), body: `
    <div class="authwrap reg" data-role="${role0}">${side(t, "register")}
    <section class="card authcard" aria-labelledby="rg_h"><h1 id="rg_h">${esc(t("register"))}</h1>
    ${!db ? `<p class="note warn">${esc(t("dbOff"))}</p>` : `<form class="kform authform" data-api="/api/auth/register"${next ? ` data-next="${esc(next)}"` : ""} novalidate>
      <fieldset class="rolefs"><legend>${esc(t("rolePick"))}</legend><div class="rolecards">
        ${card("citizen", t("rCitizen"), t("rcCitizenD"), t("free"))}${card("lawyer", t("rLawyer"), t("rcLawyerD"), t("trial14"))}${card("org", t("rCompany"), t("rcOrgD"), t("trial14"))}</div></fieldset>
      <fieldset class="authsec2" data-for="org"${shown("org")}><legend>${esc(t("secOrg"))}</legend>
        ${field("r_org", t("orgName"), `<input id="r_org" name="orgName" maxlength="200" autocomplete="organization" required>`, "", )}
        <div class="grid2">${field("r_inn", t("inn"), `<input id="r_inn" name="inn" inputmode="numeric" maxlength="9" pattern="\\d{9}" autocomplete="off">`)}
        ${field("r_kind", t("orgKind"), `<select id="r_kind" name="orgKind">${kinds.map(([v, k]) => `<option value="${v}">${esc(t(k))}</option>`).join("")}</select>`)}
        ${field("r_size", t("orgSize"), `<select id="r_size" name="orgSize"><option value="">${esc(t("notSet"))}</option>${["1-10", "11-50", "51-250", "250+"].map(s => `<option value="${s}">${s}</option>`).join("")}</select>`)}</div></fieldset>
      <fieldset class="authsec2" data-for="lawyer"${shown("lawyer")}><legend>${esc(t("secLawyer"))}</legend>
        <div class="grid2">${field("r_lk", t("lawKind"), `<select id="r_lk" name="lawyerKind">${["advokat", "yurist", "mediator"].map(k => `<option value="${k}"${k === "yurist" ? " selected" : ""}>${esc(t("k_" + k))}</option>`).join("")}</select>`)}
        ${field("r_firm", t("lawFirm"), `<input id="r_firm" name="firm" maxlength="200" autocomplete="organization">`)}</div>
        ${field("r_lic", t("lawLicense"), `<input id="r_lic" name="license" maxlength="60" autocomplete="off">`, t("lawLicenseH"))}</fieldset>
      <fieldset class="authsec2"><legend>${esc(t("secYou"))}</legend>
        <div class="grid2">${field("r_name", t("nameYou"), `<input id="r_name" name="name" required minlength="2" maxlength="120" autocomplete="name">`)}
        ${field("r_phone", t("phone"), `<input id="r_phone" name="phone" type="tel" maxlength="40" autocomplete="tel" inputmode="tel" placeholder="+998 90 123 45 67">`)}</div>
        <p class="small muted" data-for="org"${shown("org")}>${esc(t("nameOrgH"))}</p></fieldset>
      <fieldset class="authsec2"><legend>${esc(t("secLogin"))}</legend>
        ${emailField(t, "r_email", "email")}
        ${pwField(t, "r_pw", t("pwNew"), "new-password", t("pwTip"), ` minlength="8" data-strength`)}
        <div class="pwmeter" data-meter aria-live="polite"><span class="bar" aria-hidden="true"><i></i></span><span class="small"><span>${esc(t("strength"))}:</span> <b data-meter-label>—</b></span></div>
        <ul class="pwrules small" aria-label="${esc(t("pwRules"))}"><li data-rule="len">${esc(t("ruleLen"))}</li><li data-rule="letter">${esc(t("ruleLetter"))}</li><li data-rule="digit">${esc(t("ruleDigit"))}</li></ul>
        <template data-strength-labels>${[0, 1, 2, 3, 4].map(i => `<span>${esc(t("st" + i))}</span>`).join("")}</template></fieldset>
      <label class="check consent"><input type="checkbox" name="consent" required> <span>${esc(t("consentA"))} <a href="/oferta" target="_blank" rel="noopener">${esc(t("offer"))}</a> ${esc(t("and"))} <a href="/maxfiylik" target="_blank" rel="noopener">${esc(t("privacyL"))}</a> ${esc(t("consentB"))}</span></label>
      <p class="small muted" data-for="citizen"${shown("citizen")}>${esc(t("trialCit"))}</p><p class="small muted" data-for="lawyer org"${shown("lawyer org")}>${esc(t("trialPro"))}</p>
      <button class="btn primary wide" type="submit">${esc(t("createBtn"))}</button>${err}</form>
    <p class="authalt">${esc(t("haveAcc"))} <a href="/kirish${next ? `?next=${encodeURIComponent(next)}` : ""}">${esc(t("login"))}</a></p>`}</section></div>` });
}

export function linkPage({ lang, cssHref, fs, user, accHref, token, valid }){
  const t = aT(lang);
  return page({ lang, cssHref, fs, user, accHref, path: "/kirish/havola", title: t("linkPageH"), desc: "", body: `
    <div class="authwrap single"><section class="card authcard"><h1>${esc(t("linkPageH"))}</h1>
    ${valid ? `<p class="lead">${esc(t("linkPageLead"))}</p><form class="kform authform" data-api="/api/auth/link/use" novalidate><input type="hidden" name="token" value="${esc(token)}">
      <div data-code hidden>${field("lk_code", t("code2"), `<input id="lk_code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="20">`)}</div>
      <button class="btn primary wide" type="submit">${esc(t("enter"))}</button>${err}</form>`
    : `<p class="note warn">${esc(t("linkBad"))}</p><p><a class="btn primary" href="/kirish">${esc(t("login"))}</a></p>`}</section></div>` });
}

// Baho: fuqaro — bajarilgan ishdan keyin bir marta; yurist — ko‘radi va bir marta javob yozadi
const STARS = n => `${"★".repeat(n)}${"☆".repeat(5 - n)}`;
function reviewBlock(c, lang, side){
  const t = L(lang);
  if (c.status !== "completed") return "";
  if (c.rating == null) return side === "citizen" ? `<form class="kform rvform" data-api="/api/consultations/${c.id}/review" novalidate>
      <p class="small"><b>${esc(t("rvAsk"))}</b></p>
      <fieldset class="starpick"><legend>${esc(t("rvStars"))}</legend>${[5, 4, 3, 2, 1].map(n => `<input type="radio" id="rv${c.id}_${n}" name="rating" value="${n}"${n === 5 ? " required" : ""}><label for="rv${c.id}_${n}" title="${n}"><span aria-hidden="true">★</span><span class="sr">${n}</span></label>`).join("")}</fieldset>
      <div class="field"><label for="rvt${c.id}">${esc(t("rvText"))}</label><textarea id="rvt${c.id}" name="text" maxlength="1000" rows="3"></textarea></div>
      <p><button class="btn primary sm" type="submit">${esc(t("rvSend"))}</button></p>${err}</form>` : "";
  const head = `<p class="small"><b>${esc(t(side === "citizen" ? "rvYours" : "rvGot"))}:</b> <span class="stars" role="img" aria-label="${c.rating}/5"><span aria-hidden="true">${STARS(c.rating)}</span></span>${c.review_hidden ? ` <span class="tag">${esc(t("rvHidden"))}</span>` : ""}</p>${c.review_text ? `<p class="pre small">${esc(c.review_text)}</p>` : ""}`;
  if (c.review_reply) return head + `<p class="small"><b>${esc(t("rvReplyed"))}:</b></p><p class="pre small">${esc(c.review_reply)}</p>`;
  return head + (side === "lawyer" ? `<form class="kform rvform" data-api="/api/consultations/${c.id}/reply" novalidate><div class="field"><label for="rr${c.id}">${esc(t("rvReplyL"))}</label><textarea id="rr${c.id}" name="reply" maxlength="1000" rows="2" required></textarea></div>
      <p><button class="btn ghost sm" type="submit">${esc(t("rvReplyBtn"))}</button></p>${err}</form>` : "");
}
const consRow = (c, lang, side) => {
  const t = L(lang), sc = c.scenario && kbFor(lang === "ru" ? "ru" : "uz").SCENARIO_BY_ID[c.scenario];
  const who = side === "citizen" ? c.lawyer_name : c.citizen_name;
  const contacts = side === "citizen" ? [c.lawyer_phone, c.lawyer_email] : [c.citizen_phone, c.citizen_email];
  const act = (a, label, cls = "ghost") => `<button class="btn ${cls}" type="button" data-post="/api/consultations/${c.id}/${a}">${esc(t(label))}</button>`;
  let actions = "";
  if (side === "citizen" && c.status === "offered") actions = act("agree", "agree", "primary") + act("cancel", "cancel");
  else if (side === "citizen" && c.status === "requested") actions = act("cancel", "cancel");
  else if (side === "lawyer" && c.kind === "review" && c.status === "offered") actions = act("decline", "decline");
  else if (side === "lawyer" && c.kind === "review" && c.status === "agreed") actions = `<a class="btn primary" href="/hisob/ish/${c.id}#xulosa">${esc(t("rvWrite"))}</a>`;
  else if (side === "lawyer" && ["requested", "offered"].includes(c.status)) actions = `<form class="inline" data-api="/api/consultations/${c.id}/offer">
      <input name="price" inputmode="numeric" required aria-label="${esc(t("offerPrice"))}" placeholder="${esc(t("offerPrice"))}" value="${c.offer_price ?? ""}">
      <input name="note" maxlength="500" aria-label="${esc(t("offerNote"))}" placeholder="${esc(t("offerNote"))}" value="${esc(c.offer_note || "")}">
      <button class="btn primary" type="submit">${esc(t("offer"))}</button></form>${act("decline", "decline")}`;
  else if (side === "lawyer" && c.status === "agreed") actions = act("complete", "complete", "primary");
  const showContacts = ["agreed", "completed"].includes(c.status) || side === "citizen";
  const rv = c.kind === "review" ? ` <span class="tag rv">📄 ${esc(t("rvKind"))}</span>${c.review_due && c.status === "agreed" ? ` <span class="small muted">· ${esc(t("rvDue", { d: date(c.review_due, lang) }))}</span>` : ""}` : "";
  if (c.kind === "review" && c.status === "completed" && c.review) actions = `<a class="btn primary" href="/hisob/ish/${c.id}#xulosa">${esc(t("rvRead"))}</a>`;
  const inv = c.inv_open ? ` <a class="tag inv" href="/hisob/ish/${c.id}#tolov">💳 ${esc(t("invOpen", { n: c.inv_open }))}</a>` : "";
  return `<li class="cons st-${c.status}"><div><span class="tag">${esc(t("c_" + c.status))}</span>${rv}${inv} <b>${esc(who)}</b> · ${esc(date(c.created_at, lang))}
      ${sc ? `<br><span class="muted">${esc(lang === "cyr" ? toCyrillic(sc.title) : sc.title)}</span>` : ""}
      ${c.message && c.message !== "—" ? `<p class="pre">${esc(c.message)}</p>` : ""}
      <p class="rowbtn"><a class="btn ${c.unread ? "primary" : "ghost"} sm" href="/hisob/ish/${c.id}#xabarlar">💬 ${esc(t("roomOpen"))}${c.unread ? ` <span class="cnt alert">${c.unread}<span class="sr"> — ${esc(t("unread"))}</span></span>` : ""}</a>
        ${c.has_case ? `<span class="small muted">📎 ${esc(t("caseAttached"))}</span>` : c.case_withdrawn_at ? `<span class="small muted">${esc(t("caseGone"))}</span>` : ""}</p>
      ${c.offer_price != null ? `<p><b>${esc(t("price"))}: ${esc(money(c.offer_price, lang))}</b>${c.offer_note ? ` — ${esc(c.offer_note)}` : ""}${c.kind === "review" ? ` <span class="small muted">(${esc(t("rvFixed"))})</span>` : ""}${side === "lawyer" ? ` <span class="small muted">(${esc(t("commission", { p: Number(c.commission_pct) }))})</span>` : ""}</p>` : ""}
      ${reviewBlock(c, lang, side)}
      ${showContacts ? `<p class="small">${esc(t("contactsOf"))}: ${contacts.filter(Boolean).map(esc).join(" · ") || "—"}</p>` : ""}</div>
    <div class="rowbtn">${actions}</div>${err}</li>`;
};

export function accountPage({ lang, cssHref, fs, user, accHref, subs, cons, panel = "", application = null }){
  const t = L(lang);
  const subRows = subs.length ? `<ul class="klist">${subs.map(s => `<li><div><b>${esc(t("pl_" + s.plan))}</b> · <span class="tag">${esc(t("st_" + s.status))}</span>
      ${s.ends_at ? ` · ${esc(t("until", { d: date(s.ends_at, lang) }))}` : ""}<br><span class="muted">${esc(t("price"))}: ${s.plan === "org" && !Number(s.price) ? "—" : esc(money(s.price, lang))}</span></div></li>`).join("")}</ul>` : `<p class="empty">${esc(t("noSubs"))}</p>`;
  const lawyer = cons.lawyer;
  return page({ lang, cssHref, fs, user, accHref, path: "/hisob", title: t("hello", { n: user.name }), desc: "", body: `
    <div class="acchead"><div class="accwho"><h1>${esc(t("hello", { n: user.name }))}</h1><span class="tag">${esc(t("ro_" + user.role))}</span></div>${logoutButton(t)}</div>
    <p class="muted">${esc(user.email)}${user.org_name ? ` · ${esc(t("org"))}: ${esc(user.org_name)}` : ""}</p>
    ${panel}
    ${user.role === "citizen" ? applyBox(application, lang) : ""}
    ${["lawyer", "org"].includes(user.role) ? `<h2 class="sec">${esc(t("subs"))}</h2>${subRows}<p class="small muted">${esc(t("payNote"))}</p><p><a class="btn ghost" href="/tariflar">${esc(t("subscribe"))}</a> <a class="btn ghost" href="${user.role === "org" ? "/kompaniya" : "/kabinet"}">${esc(t("toCabinet"))}</a></p>` : ""}
    ${user.role === "lawyer" ? `<h2 class="sec">${esc(t("inCons"))}</h2>${cons.asLawyer.length ? `<ul class="klist">${cons.asLawyer.map(c => consRow(c, lang, "lawyer")).join("")}</ul>` : `<p class="empty">${esc(t("noIn"))}</p>`}` : ""}
    <h2 class="sec">${esc(t("myCons"))}</h2>${cons.asCitizen.length ? `<ul class="klist">${cons.asCitizen.map(c => consRow(c, lang, "citizen")).join("")}</ul>` : `<p class="empty">${esc(t("noCons"))} <a href="/yuristlar">${esc(btr(lang)("navLawyers"))}</a></p>`}
    <p class="rowbtn acclinks2">${user.role === "moderator" ? "" : `<a class="btn ghost" href="/hisob/tolovlar">${esc(t("lnkPays"))}</a>`}${["lawyer", "org"].includes(user.role) ? `<a class="btn ghost" href="/jamoa">${esc(t("lnkTeam"))}</a>` : ""}<a class="btn ghost" href="/xavfsizlik">${esc(t("lnkSec"))}</a></p>` });
}
// Fuqaro «Hisobim»: «Yurist bo‘lish» arizasi holati yoki taklif
function applyBox(app, lang){
  const t = L(lang);
  if (!app) return `<aside class="card join"><p>${esc(t("apCta"))}</p><a class="btn ghost" href="/yurist-bolish">${esc(t("apGo"))}</a></aside>`;
  return `<aside class="card join"><h2>${esc(t("apStatus"))}: <span class="tag">${esc(t("ap_" + app.status))}</span></h2>
    ${app.status === "rejected" ? `<p>${app.review_note ? esc(app.review_note) + " " : ""}${esc(t("apAgain"))}</p><a class="btn ghost" href="/yurist-bolish">${esc(t("apGo"))}</a>` : ""}</aside>`;
}

// «Yurist bo‘lish» — fuqaro arizasi (yurist profil muharriridan alohida). Moderator tasdiqlagach rol «lawyer» bo‘ladi.
export function applyPage({ lang, cssHref, fs, user, accHref, application }){
  const t = L(lang), a = application && application.status === "rejected" ? application : null;
  const pending = application?.status === "pending";
  const regionOpts = [["", "—"], ...COURTS.regions.map(r => [r.name, lang === "ru" ? r.cyr : lang === "cyr" ? toCyrillic(r.name) : r.name])];
  const sel = (id, name, opts, cur) => `<select id="${id}" name="${name}">${opts.map(([v, l]) => `<option value="${esc(v)}"${v === cur ? " selected" : ""}>${esc(l)}</option>`).join("")}</select>`;
  const checks = (name, opts, cur = []) => `<div class="checks">${opts.map(([v, l]) => `<label class="check"><input type="checkbox" name="${name}[]" value="${esc(v)}"${cur.includes(v) ? " checked" : ""}> ${esc(l)}</label>`).join("")}</div>`;
  const group = (legend, inner) => `<fieldset class="kab"><legend>${esc(legend)}</legend>${inner}</fieldset>`;
  return page({ lang, cssHref, fs, user, accHref, path: "/yurist-bolish", title: t("apTitle"), desc: t("apLead"), body: `
    <h1>${esc(t("apTitle"))}</h1><p class="lead">${esc(t("apLead"))}</p>
    ${application ? `<p class="note${pending ? " warn" : ""}" role="status">${esc(t("apStatus"))}: <b>${esc(t("ap_" + application.status))}</b>${application.status === "rejected" && application.review_note ? ` — ${esc(application.review_note)}` : ""}</p>` : ""}
    ${pending ? "" : `<form class="card kform" data-api="/api/lawyers/apply" data-next="/hisob">
      ${field("ap_kind", t("apKind"), sel("ap_kind", "kind", ["advokat", "yurist", "firma", "mediator"].map(k => [k, t("k_" + k)]), a?.kind || "yurist"))}
      ${field("ap_name", t("name"), `<input id="ap_name" name="name" required minlength="2" maxlength="120" autocomplete="name" value="${esc(a?.name || user.name)}">`)}
      ${field("ap_firm", t("apFirm"), `<input id="ap_firm" name="firm" maxlength="160" value="${esc(a?.firm || "")}">`)}
      ${field("ap_lic", t("apLicense"), `<input id="ap_lic" name="license" maxlength="60" value="${esc(a?.license || "")}">`)}
      <div class="grid2">${field("ap_region", t("apRegion"), sel("ap_region", "region", regionOpts, a?.region || ""))}
        ${field("ap_district", t("apDistrict"), `<input id="ap_district" name="district" maxlength="80" value="${esc(a?.district || "")}">`)}</div>
      <div class="grid2">${field("ap_phone", t("apPhone"), `<input id="ap_phone" name="phone" type="tel" required autocomplete="tel" maxlength="40" value="${esc(a?.phone || user.phone || "")}">`)}
        ${field("ap_email", t("email"), `<input id="ap_email" name="email" type="email" maxlength="120" autocomplete="email" value="${esc(a?.email || user.email || "")}">`)}</div>
      ${field("ap_exp", t("apExp"), `<input id="ap_exp" name="experience" inputmode="numeric" maxlength="2" value="${esc(a?.experience ?? "")}">`)}
      ${group(t("apAreas"), checks("areas", areaList(lang).map(x => [x.id, x.title]), a?.areas))}
      ${group(t("apFormats"), checks("formats", [["online", t("online")], ["office", t("office")]], a?.formats || ["online"]))}
      ${group(t("apLangs"), checks("langs", [["uz", t("l_uz")], ["ru", t("l_ru")], ["en", t("l_en")]], a?.langs || ["uz"]))}
      ${field("ap_head", t("apHeadline"), `<input id="ap_head" name="headline" maxlength="200" value="${esc(a?.headline || "")}">`)}
      ${field("ap_about", t("apAbout"), `<textarea id="ap_about" name="about" rows="5" maxlength="1500">${esc(a?.about || "")}</textarea>`)}
      <label class="check"><input type="checkbox" name="consent" required> ${esc(t("apConsent"))}</label>
      <button class="btn primary" type="submit">${esc(t("apSend"))}</button>${err}</form>`}` });
}

// 403: do‘stona xabar va rolning o‘z sahifasiga havola
export function forbiddenPage({ lang, cssHref, fs, user, accHref, reason, home }){
  const t = L(lang), role = user?.role || "guest";
  return page({ lang, cssHref, fs, user, accHref, path: "/403", title: t("fbTitle"), desc: "", body: `
    <section class="card fb" aria-labelledby="fbH"><h1 id="fbH">${esc(t("fbTitle"))}</h1>
      <p>${esc(reason === "role" ? t("fbRole", { r: t("ro_" + role) }) : t("fbSection"))}</p>
      <p class="rowbtn"><a class="btn primary" href="${esc(home)}">${esc(t("fbHome"))}</a><a class="btn ghost" href="/">${esc(t("fbStart"))}</a></p>
      <p class="small"><button class="linkbtn" type="button" data-logout data-next="/kirish">${esc(t("fbOther"))}</button></p></section>` });
}


// ---------- Admin ----------
const bar = (n, max) => `<svg class="hbar" width="100%" height="12" aria-hidden="true" focusable="false"><rect class="track" width="100%" height="12" rx="4"/>${n ? `<rect class="fill" width="${Math.max(1, n / max * 100).toFixed(2)}%" height="12" rx="4"/>` : ""}</svg>`;
const table = (head, rows, cls = "") => rows.length ? `<div class="tscroll" tabindex="0"><table class="${cls}"><thead><tr>${head.map(h => /^@/.test(h) ? `<th scope="col"><span class="sr">${esc(h.slice(1))}</span></th>` : `<th scope="col"${/^#/.test(h) ? ` class="numc"` : ""}>${esc(h.replace(/^#/, ""))}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>` : "";
const tile = (v, label) => `<div class="stattile"><div class="stv">${v}</div><div class="stl">${esc(label)}</div></div>`;

export function adminPage({ lang, cssHref, fs, user, accHref, query, a, s, photos = [], acts = [], reviews = [] }){
  const allowed = ADMIN_SECTIONS[user.role] || [];                 // moderator: faqat yurist arizalari va rasmlar (server/access.js)
  const t = L(lang), b = allowed.includes(query.b) ? query.b : allowed[0];
  const kb = kbFor(lang === "ru" ? "ru" : "uz"), cy = x => lang === "cyr" ? toCyrillic(x) : x;
  const ym = new Date().toISOString().slice(0, 7);
  const revMonths = [...new Set(a.revenue.map(r => r.m))];
  const revBy = (m, k) => Number(a.revenue.find(r => r.m === m && r.kind === k)?.sum || 0);
  const commTotal = a.byLawyer.reduce((n, l) => n + Number(l.commission), 0);
  const consN = a.cons.filter(c => ["agreed", "completed"].includes(c.status)).reduce((n, c) => n + c.n, 0);
  const users = a.roles.reduce((n, r) => n + r.n, 0);
  const domains = kb.DOMAINS.map(d => ({ id: d.id, title: cy(d.title), n: s.byDomain[d.id] || 0, docs: s.docsByDomain[d.id] || 0 })).sort((x, y) => y.n - x.n);
  const maxD = Math.max(1, ...domains.map(d => d.n));
  const domainTable = table([t("domain"), "@" + t("bar"), "#" + t("appeals"), "#" + t("share"), "#" + t("docs")], domains.map(d =>
    `<tr><th scope="row">${esc(d.title)}</th><td class="barcell">${bar(d.n, maxD)}</td><td class="numc">${fmtSum(d.n)}</td><td class="numc">${s.total ? Math.round(d.n / s.total * 100) : 0}%</td><td class="numc">${fmtSum(d.docs)}</td></tr>`), "stt bars");
  const revTable = table([t("month"), "#" + t("fromSubs"), "#" + t("fromComm"), "#" + t("total")], revMonths.map(m =>
    `<tr><th scope="row">${esc(m)}</th><td class="numc">${esc(money(revBy(m, "subscription"), lang))}</td><td class="numc">${esc(money(revBy(m, "commission"), lang))}</td><td class="numc"><b>${esc(money(revBy(m, "subscription") + revBy(m, "commission"), lang))}</b></td></tr>`));
  const nav = `<nav class="kabtabs" aria-label="${esc(t("adTitle"))}">${allowed.map(x => `<a href="/admin?b=${x}"${x === b ? ` aria-current="page"` : ""}>${esc(t("ad_" + x))}</a>`).join("")}</nav>`;
  const evRef = ref => a.events.find(e => e.lawyer_ref === ref) || { views: 0, requests: 0 };
  let body = "";
  if (b === "umumiy") body = `<div class="kabstats">
      ${tile(fmtSum(s.total), t("kAppeals"))}${tile(fmtSum(s.documents), t("kDocs"))}${tile(fmtSum(users), t("kUsers"))}${tile(fmtSum(a.mrr.n), t("kActive"))}
      ${tile(esc(money(a.mrr.mrr, lang)), t("kMrr"))}${tile(esc(money(revBy(ym, "subscription") + revBy(ym, "commission"), lang)), t("kMonth"))}${tile(fmtSum(consN), t("kCons"))}${tile(esc(money(commTotal, lang)), t("kComm"))}</div>
    ${!s.enabled ? `<p class="note warn">${esc(t("statsOff"))}</p>` : ""}
    <h2 class="sec">${esc(t("byDomain"))}</h2>${domainTable}
    <h2 class="sec">${esc(t("revMonth"))}</h2>${revTable || `<p class="empty">${esc(t("none"))}</p>`}
    ${a.pendingPay.length || a.pending.length ? `<p class="note warn"><a href="/admin?b=daromad">${esc(t("pendingPay"))}: ${a.pendingPay.length}</a> · <a href="/admin?b=yurist">${esc(t("pendingLaw"))}: ${a.pending.length}</a></p>` : ""}`;
  else if (b === "murojaat"){
    const scen = Object.entries(s.byScenario).filter(([id]) => kb.SCENARIO_BY_ID[id]).sort((x, y) => y[1] - x[1]).slice(0, 15);
    const maxS = Math.max(1, ...scen.map(x => x[1]));
    body = `<div class="kabstats">${tile(fmtSum(s.total), t("kAppeals"))}${tile(fmtSum(s.documents), t("kDocs"))}${tile(`${s.analyzed ? Math.round(s.outOfScope / s.analyzed * 100) : 0}%`, t("kOut"))}${tile(fmtSum(s.series.reduce((n, x) => n + x.opens, 0)), t("last30"))}</div>
      <h2 class="sec">${esc(t("byDomain"))}</h2>${domainTable}
      <h2 class="sec">${esc(t("topCases"))}</h2>${table([t("domain"), "@" + t("bar"), "#" + t("appeals")], scen.map(([id, n]) => `<tr><th scope="row">${esc(cy(kb.SCENARIO_BY_ID[id].title))}</th><td class="barcell">${bar(n, maxS)}</td><td class="numc">${fmtSum(n)}</td></tr>`), "stt bars") || `<p class="empty">${esc(t("none"))}</p>`}
      <h2 class="sec">${esc(t("last30"))}</h2>${table([t("day"), "#" + t("appeals"), "#" + t("docs")], [...s.series].reverse().map(x => `<tr><th scope="row">${esc(x.day)}</th><td class="numc">${fmtSum(x.opens)}</td><td class="numc">${fmtSum(x.docs)}</td></tr>`))}`;
  }
  else if (b === "daromad") body = `<div class="kabstats">${tile(esc(money(a.mrr.mrr, lang)), t("kMrr"))}${tile(esc(money(revBy(ym, "subscription") + revBy(ym, "commission"), lang)), t("kMonth"))}${tile(esc(money(commTotal, lang)), t("kComm"))}${tile(fmtSum(a.pendingPay.length), t("pendingPay"))}</div>
    <h2 class="sec">${esc(t("revMonth"))}</h2>${revTable || `<p class="empty">${esc(t("none"))}</p>`}
    <h2 class="sec">${esc(t("pendingPay"))}</h2>${a.pendingPay.length ? `<ul class="klist">${a.pendingPay.map(p => `<li><div><b>${esc(p.name || "—")}</b> · ${esc(p.email || "")}<br>
        <span class="muted">${esc(p.kind === "subscription" ? t("fromSubs") : t("fromComm"))} · ${esc(p.note || "")} · ${esc(date(p.created_at, lang))}</span></div>
        <div class="rowbtn">${p.kind === "subscription" && !Number(p.amount) ? `<form class="inline" data-api="/api/admin/payment/${p.id}/price"><input name="amount" inputmode="numeric" required aria-label="${esc(t("amount"))}" placeholder="${esc(t("amount"))}"><button class="btn primary sm" type="submit">${esc(t("setPrice"))}</button></form>` : ""}
        <form class="inline" data-api="/api/admin/payment/${p.id}/confirm"><input name="amount" inputmode="numeric" aria-label="${esc(t("amount"))}" value="${Number(p.amount) || ""}" placeholder="${esc(t("amount"))}">
        <button class="btn ghost sm" type="submit">${esc(t("markPaid"))}</button></form><button class="btn ghost sm" type="button" data-post="/api/admin/payment/${p.id}/cancel">${esc(t("cancel"))}</button></div>${err}</li>`).join("")}</ul>` : `<p class="empty">${esc(t("none"))}</p>`}
    <p class="note">${esc(providers().length ? t("provOn", { l: providers().join(", ") }) : t("provOff"))}</p>
    <h2 class="sec">${esc(t("txH"))}</h2>${a.lastPays.length ? `<ul class="klist">${a.lastPays.map(p => `<li><div><b>№ ${p.id}</b> · ${esc(p.name || "—")} · ${esc(p.kind === "subscription" ? t("fromSubs") : t("fromComm"))}<br><span class="small muted">${esc(date(p.paid_at || p.created_at, lang))} · ${esc(p.method || "")}</span></div>
      <div class="rowbtn"><b>${esc(money(p.amount, lang))}</b><span class="chip ${p.status === "paid" ? "ok" : ""}">${esc(t("ps_" + p.status))}</span>${p.status === "paid" ? `<button class="linkbtn" type="button" data-post="/api/admin/payment/${p.id}/refund" data-confirm>${esc(t("refund"))}<span class="sr"> № ${p.id}</span></button>` : ""}</div>${err}</li>`).join("")}</ul>` : `<p class="empty">${esc(t("none"))}</p>`}`;
  else if (b === "obuna") body = `<h2 class="sec">${esc(t("subsBy"))}</h2>${table([t("plan"), t("status"), "#" + t("count"), "#" + t("price")], a.subs.map(r => `<tr><th scope="row">${esc(t("pl_" + r.plan))}</th><td>${esc(t("st_" + r.status))}</td><td class="numc">${r.n}</td><td class="numc">${esc(money(r.sum, lang))}</td></tr>`)) || `<p class="empty">${esc(t("none"))}</p>`}
    <h2 class="sec">${esc(t("orgSubs"))}</h2>${table([t("org"), t("plan"), t("status"), t("who"), "#" + t("price"), t("created")], a.orgSubs.map(r => `<tr><th scope="row">${esc(r.org_name || "—")}${r.org_kind ? ` <span class="small muted">(${esc(r.org_kind)}${r.inn ? `, ${esc(r.inn)}` : ""})</span>` : ""}</th><td>${esc(t("pl_" + r.plan))}</td><td>${esc(t("st_" + r.status))}${r.ends_at ? `<br><span class="small muted">${esc(t("until", { d: date(r.ends_at, lang) }))}</span>` : ""}</td><td>${esc(r.name)}<br><span class="small muted">${esc(r.email)}</span></td><td class="numc">${esc(money(r.price, lang))}</td><td>${esc(date(r.created_at, lang))}${["active", "trial", "pending"].includes(r.status) ? `<br><button class="linkbtn" type="button" data-post="/api/admin/subscription/${r.id}/cancel">${esc(t("cancel"))}</button>` : ""}</td></tr>`)) || `<p class="empty">${esc(t("none"))}</p>`}
    <h2 class="sec">${esc(t("trialEnd"))}</h2>${table([t("who"), t("plan"), t("until", { d: "" }).trim() || "—"], a.trialEnding.map(r => `<tr><th scope="row">${esc(r.name)} <span class="small muted">${esc(r.email)}</span></th><td>${esc(t("pl_" + r.plan))}</td><td>${esc(date(r.ends_at, lang))}</td></tr>`)) || `<p class="empty">${esc(t("none"))}</p>`}`;
  else if (b === "yurist"){
    const demo = a.events.filter(e => !/^y\d+$/.test(e.lawyer_ref));
    body = `<h2 class="sec">${esc(t("pendingLaw"))}</h2>${a.pending.length ? `<ul class="klist">${a.pending.map(p => `<li><div><b>${esc(p.name)}</b> · ${esc(p.kind)}${p.firm ? ` · ${esc(p.firm)}` : ""}<br>
        <span class="muted">${esc(t("license"))}: ${esc(p.license || "—")} · ${esc(p.region || "")} ${esc(p.district || "")} · ${esc(p.phone)} ${esc(p.email || "")}</span>
        <br><span class="small">${esc((p.areas || []).join(", "))} · ${esc(money(p.price, lang))}</span>${p.headline ? `<p class="pre">${esc(p.headline)}</p>` : ""}</div>
        <div class="rowbtn"><button class="btn primary" type="button" data-post="/api/admin/lawyer/${p.id}/approve">${esc(t("approve"))}</button><button class="btn ghost" type="button" data-post="/api/admin/lawyer/${p.id}/reject">${esc(t("reject"))}</button></div>${err}</li>`).join("")}</ul>` : `<p class="empty">${esc(t("none"))}</p>`}
      <h2 class="sec">${esc(t("perLawyer"))}</h2>${table([btr(lang)("navLawyers"), t("status"), "#" + t("views"), "#" + t("requests"), "#" + t("agreed"), "#" + t("completed"), "#" + t("value"), "#" + t("fromComm")],
        a.byLawyer.map(l => { const e = evRef(`y${l.id}`); return `<tr><th scope="row">${l.status === "approved" ? `<a href="/yuristlar/y${l.id}">${esc(l.name)}</a>` : esc(l.name)}</th><td>${esc(t("prof_" + l.status))}</td><td class="numc">${e.views}</td><td class="numc">${l.total}</td><td class="numc">${l.agreed}</td><td class="numc">${l.completed}</td><td class="numc">${esc(money(l.value, lang))}</td><td class="numc">${esc(money(l.commission, lang))}</td></tr>`; })) || `<p class="empty">${esc(t("none"))}</p>`}
      ${demo.length ? `<h2 class="sec">${esc(t("demoViews"))}</h2>${table([btr(lang)("navLawyers"), "#" + t("views")], demo.map(e => `<tr><th scope="row"><a href="/yuristlar/${esc(e.lawyer_ref)}">${esc(e.lawyer_ref)}</a></th><td class="numc">${e.views}</td></tr>`))}` : ""}`;
  }
  else if (b === "kelishuv"){
    const maxC = Math.max(1, ...a.cons.map(c => c.n));
    body = `<h2 class="sec">${esc(t("consBy"))}</h2>${table([t("status"), "@" + t("bar"), "#" + t("count"), "#" + t("value")], a.cons.map(c => `<tr><th scope="row">${esc(t("c_" + c.status))}</th><td class="barcell">${bar(c.n, maxC)}</td><td class="numc">${c.n}</td><td class="numc">${esc(money(c.value, lang))}</td></tr>`), "stt bars") || `<p class="empty">${esc(t("none"))}</p>`}
      <h2 class="sec">${esc(t("consDomain"))}</h2>${table([t("domain"), "#" + t("count")], a.consDomain.map(d => `<tr><th scope="row">${esc(cy(kb.DOMAINS.find(x => x.id === d.domain)?.title || d.domain))}</th><td class="numc">${d.n}</td></tr>`)) || `<p class="empty">${esc(t("none"))}</p>`}`;
  }
  else if (b === "rasm") body = `<h2 class="sec">${esc(t("photoQueue"))}</h2><p class="muted">${esc(t("photoLead"))}</p>
    ${photos.length ? `<ul class="klist photoq">${photos.map(p => `<li><img class="ava big photo" src="/yuristlar/rasm/${p.id}?v=${new Date(p.photo_at).getTime()}" alt="${esc(t("photoOf", { n: p.name }))}" width="96" height="96" loading="lazy">
        <div><b>${esc(p.name)}</b> · ${esc(p.kind)} · ${esc(t("prof_" + p.status))}<br><span class="small muted">${esc(t("uploaded"))}: ${esc(date(p.photo_at, lang))}</span></div>
        <div class="rowbtn"><button class="btn primary" type="button" data-post="/api/admin/photo/${p.id}/approve">${esc(t("photoOk"))}</button><button class="btn ghost" type="button" data-post="/api/admin/photo/${p.id}/remove">${esc(t("photoDel"))}</button></div>${err}</li>`).join("")}</ul>`
      : `<p class="empty">${esc(t("none"))}</p>`}`;
  else if (b === "baho") body = `<h2 class="sec">${esc(t("ad_baho"))}</h2><p class="muted">${esc(t("rvModLead"))}</p>
    ${reviews.length ? `<ul class="klist">${reviews.map(r => `<li class="${r.hidden ? "muted" : ""}"><div><b>${"★".repeat(r.rating)}${"☆".repeat(5 - r.rating)}</b> · ${esc(r.lawyer_name)} ← ${esc(r.citizen_name || "—")} · ${esc(date(r.created_at, lang))}${r.hidden ? ` <span class="tag">${esc(t("rvHidden"))}</span>` : ""}
      ${r.text ? `<p class="pre">${esc(r.text)}</p>` : ""}</div><div class="rowbtn"><button class="btn ghost" type="button" data-post="/api/admin/review/${r.id}/${r.hidden ? "show" : "hide"}">${esc(t(r.hidden ? "rvShow" : "rvHide"))}</button></div>${err}</li>`).join("")}</ul>` : `<p class="empty">${esc(t("none"))}</p>`}`;
  else if (b === "baza"){
    const areas = areaList(lang), title = id => areas.find(x => x.id === id)?.title || id, types = actTypes(lang);
    body = `<form class="card kform" data-api="/api/admin/practice/0/add" data-next="/admin?b=baza"><h2>${esc(t("bzTitle"))}</h2><p class="muted">${esc(t("bzLead"))}</p>
        ${field("bz_uz", t("bzUz"), `<input id="bz_uz" name="titleUz" required maxlength="300">`)}${field("bz_ru", t("bzRu"), `<input id="bz_ru" name="titleRu" maxlength="300">`)}
        <div class="grid2">${field("bz_type", t("bzType"), `<select id="bz_type" name="type">${types.map(x => `<option value="${x.id}">${esc(x.title)}</option>`).join("")}</select>`)}
        ${field("bz_num", t("bzNum"), `<input id="bz_num" name="num" maxlength="40">`)}${field("bz_date", t("bzDate"), `<input id="bz_date" name="date" type="date">`)}
        ${field("bz_url", t("bzUrl"), `<input id="bz_url" name="url" type="url" required maxlength="300" placeholder="https://lex.uz/docs/…">`)}</div>
        <fieldset class="kab"><legend>${esc(t("bzAreas"))}</legend><div class="checks">${areas.map(x => `<label class="check"><input type="checkbox" name="areas[]" value="${esc(x.id)}"> ${esc(x.title)}</label>`).join("")}</div></fieldset>
        <button class="btn primary" type="submit">${esc(t("bzAdd"))}</button>${err}</form>
      <h2 class="sec">${esc(t("bzList"))} (${acts.length})</h2><p class="small muted">${esc(t("bzBase", { n: PRACTICE.acts.length }))}</p>
      ${acts.length ? `<ul class="klist">${acts.map(x => `<li><div><span class="tag">${esc(types.find(y => y.id === x.type)?.title || x.type)}</span> <b>${esc(lang === "ru" ? x.t[1] : cy(x.t[0]))}</b><br><span class="small muted">${[x.num && `№ ${x.num}`, x.date && date(x.date, lang), x.areas.map(title).join(", ")].filter(Boolean).map(esc).join(" · ")}</span><br><a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.url.replace(/^https:\/\//, ""))} ↗</a></div>
        <button class="btn ghost" type="button" data-post="/api/admin/practice/${x.dbId}/remove">${esc(t("bzDel"))}</button>${err}</li>`).join("")}</ul>` : `<p class="empty">${esc(t("none"))}</p>`}`;
  }
  else if (b === "parol") body = `<p><a class="btn primary" href="/xavfsizlik">${esc(t("lnkSec"))}</a></p>`;
  else if (b === "jurnal") body = `<p class="muted">${esc(t("jrLead"))}</p>${table([t("jrWhen"), t("who"), t("jrAct"), t("jrTarget")], a.audit.map(r => `<tr><th scope="row">${esc(date(r.at, lang))} ${esc(new Date(r.at).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tashkent" }))}</th><td>${esc(r.email || "—")}</td><td>${esc(r.action)}${r.data?.amount ? ` · ${esc(money(r.data.amount, lang))}` : ""}${r.data?.role ? ` · ${esc(r.data.role)}` : ""}</td><td>${esc(r.target || "")}</td></tr>`)) || `<p class="empty">${esc(t("none"))}</p>`}`;
  else if (b === "users"){
    const roles = ["citizen", "lawyer", "org", "moderator", "admin"];
    body = `<div class="kabstats">${roles.map(r => tile(fmtSum(a.roles.find(x => x.role === r)?.n || 0), t("ro_" + r))).join("")}</div>
      <h2 class="sec">${esc(t("newUsers"))}</h2>${table([t("month"), "#" + t("count")], a.newUsers.map(r => `<tr><th scope="row">${esc(r.m)}</th><td class="numc">${r.n}</td></tr>`)) || `<p class="empty">${esc(t("none"))}</p>`}
      <h2 class="sec">${esc(t("recent"))}</h2>${table([t("name"), t("email"), t("role"), t("created"), t("lastLogin")], a.recentUsers.map(u => `<tr><th scope="row">${esc(u.name)}</th><td>${esc(u.email)}</td>
        <td><form class="inline" data-api="/api/admin/user/${u.id}/role"><select name="role" aria-label="${esc(t("role"))}">${roles.map(r => `<option value="${r}"${r === u.role ? " selected" : ""}>${esc(t("ro_" + r))}</option>`).join("")}</select><button class="btn ghost" type="submit">${esc(t("save"))}</button></form>${err}</td>
        <td>${esc(date(u.created_at, lang))}</td><td>${esc(date(u.last_login_at, lang))}</td></tr>`))}`;
  }
  return page({ lang, cssHref, fs, user, accHref, path: `/admin?b=${b}`, title: t("adTitle"), desc: "", body: `<div class="acchead"><div class="accwho"><h1>${esc(t("adTitle"))}</h1><span class="tag">${esc(t("ro_" + user.role))}</span></div>${logoutButton(t)}</div>
    ${user.role === "moderator" ? `<p class="muted">${esc(t("modLead"))}</p>` : ""}${nav}${body}` });
}
export const pricesFor = () => PRICES;
export { consRow, field, L, esc, money, date };
export const regions = () => COURTS.regions.map(r => r.name);
export { pick };
