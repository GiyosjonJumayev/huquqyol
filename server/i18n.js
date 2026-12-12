// Server tomonidagi til: so‘rov tilini aniqlash, server xabarlari va kirill yozuviga o‘girish.
// Tillar: uz (lotin), cyr (o‘zbek kirill — lotindan avtomatik), ru (rus).
import { toCyrillic } from "../public/translit.js";
import { LANGS } from "../public/i18n.js";

export const LANG_COOKIE = "hy_lang";
// Eski mijozlar "lat" yuboradi
export const parseLang = v => v === "lat" ? "uz" : LANGS.includes(v) ? v : null;

function fromCookie(header){
  const m = /(?:^|;\s*)hy_lang=([a-z]{2,3})/.exec(header || "");
  return m ? parseLang(m[1]) : null;
}
function fromAccept(header){
  for (const part of String(header || "").toLowerCase().split(",")){
    const tag = part.trim().split(";")[0];
    if (tag.startsWith("ru")) return "ru";
    if (tag === "uz-cyrl" || tag.startsWith("uz-cyrl")) return "cyr";
    if (tag.startsWith("uz")) return "uz";
  }
  return null;
}
// Ustuvorlik: so‘rov tanasi → ?lang= → cookie → brauzer tili → o‘zbek
export const resolveLang = req =>
  parseLang(req.body?.lang) || parseLang(req.query?.lang) || fromCookie(req.headers.cookie) || fromAccept(req.headers["accept-language"]) || "uz";

const M = {
  scenario:{ uz:"Bunday vaziyat topilmadi. Bosh sahifadan qaytadan tanlang.", ru:"Такой ситуации нет. Выберите её заново на главной." },
  date:{ uz:"{label}: sanani to‘liq kiriting — kun, oy va yil.", ru:"{label}: укажите полную дату — день, месяц и год." },
  future:{ uz:"{label}: bu kun hali kelmagan. Sanani tekshiring.", ru:"{label}: этот день ещё не наступил. Проверьте дату." },
  old:{ uz:"{label}: sana juda uzoq o‘tmishda. Tekshirib ko‘ring.", ru:"{label}: слишком давняя дата. Проверьте её." },
  num:{ uz:"{label}: faqat raqam yozing.", ru:"{label}: введите только число." },
  option:{ uz:"{label}: ro‘yxatdan birini tanlang.", ru:"{label}: выберите вариант из списка." },
  phone:{ uz:"Telefon raqamini tekshiring. Masalan: +998 90 123 45 67", ru:"Проверьте номер телефона. Например: +998 90 123 45 67" },
  email:{ uz:"E-pochta manzilini tekshiring. Masalan: ism@mail.uz", ru:"Проверьте адрес эл. почты. Например: name@mail.uz" },
  weakPassword:{ uz:"Parol kamida 8 belgi bo‘lsin va harf hamda raqamdan iborat bo‘lsin.", ru:"Пароль — не менее 8 символов, буквы и цифры." },
  emailTaken:{ uz:"Bu e-pochta bilan hisob allaqachon bor. Kirish sahifasidan foydalaning.", ru:"Аккаунт с этой почтой уже существует. Воспользуйтесь входом." },
  badLogin:{ uz:"E-pochta yoki parol noto‘g‘ri.", ru:"Неверная почта или пароль." },
  locked:{ uz:"Ko‘p marta noto‘g‘ri parol kiritildi. 15 daqiqadan keyin qayta urinib ko‘ring.", ru:"Слишком много неверных попыток. Попробуйте через 15 минут." },
  terms:{ uz:"Foydalanish shartlariga roziligingizni belgilang.", ru:"Отметьте согласие с условиями использования." },
  inn:{ uz:"STIR 9 ta raqamdan iborat bo‘lishi kerak.", ru:"ИНН должен состоять из 9 цифр." },
  auth:{ uz:"Avval hisobingizga kiring.", ru:"Сначала войдите в аккаунт." },
  forbidden:{ uz:"Sizning hisobingiz bu amalni bajara olmaydi.", ru:"Ваш аккаунт не может выполнить это действие." },
  dbOff:{ uz:"Hisobga kirish hozircha ishlamayapti. Reja va arizani hisobsiz ham tayyorlashingiz mumkin.", ru:"Вход в аккаунт сейчас недоступен. План и заявление можно подготовить и без аккаунта." },
  message:{ uz:"Vaziyatni kamida bir gap bilan yozing.", ru:"Опишите ситуацию хотя бы одним предложением." },
  lawyerNotFound:{ uz:"Yurist topilmadi yoki hali tasdiqlanmagan.", ru:"Юрист не найден или ещё не подтверждён." },
  ownProfile:{ uz:"O‘zingizga so‘rov yubora olmaysiz.", ru:"Нельзя отправить запрос самому себе." },
  badState:{ uz:"Holat o‘zgargan. Sahifani yangilab, qayta urinib ko‘ring.", ru:"Статус изменился. Обновите страницу и попробуйте снова." },
  needPro:{ uz:"Bu imkoniyat obunachilar uchun (Yurist Pro, Firma, Kompaniya yoki Tashkilot). «Tariflar» sahifasida obuna bo‘ling — ma’lumotlaringiz saqlanib qoladi.", ru:"Эта возможность для подписчиков («Юрист Pro», «Фирма», «Компания» или «Организация»). Оформите подписку на странице «Тарифы» — ваши данные сохранятся." },
  areas:{ uz:"Kamida bitta yo‘nalish tanlang.", ru:"Выберите хотя бы одно направление." },
  officialUrl:{ uz:"Havola rasmiy manbadan bo‘lsin: lex.uz, gov.uz yoki sud.uz (https://).", ru:"Ссылка должна вести на официальный источник: lex.uz, gov.uz или sud.uz (https://)." },
  actExists:{ uz:"Bu hujjat bazada bor.", ru:"Этот документ уже есть в базе." },
  payBusy:{ uz:"Bu buyurtma hozir to‘lanmoqda. Bir necha daqiqadan keyin qayta urinib ko‘ring.", ru:"Этот заказ сейчас оплачивается. Попробуйте через несколько минут." },
  refundPayme:{ uz:"Payme to‘lovi Payme Business kabinetidan qaytariladi — holat bu yerda o‘zi yangilanadi.", ru:"Платёж Payme возвращается в кабинете Payme Business — статус здесь обновится сам." },
  refundClick:{ uz:"Click qaytarishni rad etdi. Click kabinetida tekshiring (faqat joriy oy to‘lovlari qaytariladi).", ru:"Click отклонил возврат. Проверьте в кабинете Click (возврат — только за текущий месяц)." },
  badLink:{ uz:"Havola eskirgan yoki ishlatilgan. Yangisini so‘rang.", ru:"Ссылка устарела или уже использована. Запросите новую." },
  mailOff:{ uz:"Xat yuborish hozircha sozlanmagan. Yordam uchun bizga yozing.", ru:"Отправка писем пока не настроена. Напишите нам." },
  needCode:{ uz:"Autentifikator ilovasidagi 6 xonali kodni kiriting.", ru:"Введите 6-значный код из приложения-аутентификатора." },
  badCode:{ uz:"Kod noto‘g‘ri yoki eskirgan.", ru:"Код неверный или устарел." },
  badPassword:{ uz:"Parol noto‘g‘ri.", ru:"Неверный пароль." },
  need2fa:{ uz:"Admin paneli uchun avval ikki bosqichli kirishni yoqing.", ru:"Для админ-панели сначала включите двухэтапный вход." },
  needTeam:{ uz:"Jamoa uchun faol Firma, Kompaniya yoki Tashkilot obunasi kerak.", ru:"Для команды нужна активная подписка «Фирма», «Компания» или «Организация»." },
  rating:{ uz:"Bahoni tanlang: 1 dan 5 gacha yulduz.", ru:"Выберите оценку: от 1 до 5 звёзд." },
  reviewed:{ uz:"Bu ish uchun baho allaqachon qo‘yilgan.", ru:"Оценка за это дело уже поставлена." },
  csvEmpty:{ uz:"Faylda sarlavha va kamida bitta qator bo‘lsin.", ru:"В файле нужны заголовок и хотя бы одна строка." },
  csvBig:{ uz:"Bir marta {n} tagacha qator import qilinadi. Faylni bo‘ling.", ru:"За раз можно импортировать до {n} строк. Разделите файл." },
  csvHead:{ uz:"Birinchi qatorda ustun nomlari bo‘lsin (kamida «title» yoki «Nomi»). Namuna uchun avval eksport qilib ko‘ring.", ru:"В первой строке нужны названия столбцов (как минимум «title» или «Nomi»). Для образца сначала сделайте экспорт." },
  msgEmpty:{ uz:"Xabar bo‘sh.", ru:"Сообщение пустое." },
  msgLong:{ uz:"Xabar {n} belgidan oshmasin.", ru:"Сообщение не длиннее {n} символов." },
  msgClosed:{ uz:"So‘rov yopilgan — bu ishga xabar yozib bo‘lmaydi.", ru:"Запрос закрыт — писать по этому делу нельзя." },
  apNone:{ uz:"Kamida bitta kelishuvchini tanlang.", ru:"Выберите хотя бы одного согласующего." },
  apSelf:{ uz:"O‘zingizni kelishuvchi qilib bo‘lmaydi.", ru:"Нельзя выбрать себя согласующим." },
  apDup:{ uz:"Bir kishi ikki marta tanlangan.", ru:"Один человек выбран дважды." },
  apBadMember:{ uz:"Bu kishi jamoangizda emas.", ru:"Этого человека нет в вашей команде." },
  apBusy:{ uz:"Bu yozuv allaqachon kelishuvda. Avvalgisini yakunlang yoki bekor qiling.", ru:"Запись уже на согласовании. Завершите или отмените текущее." },
  apClosed:{ uz:"Kelishuv yakunlangan.", ru:"Согласование завершено." },
  apNotYet:{ uz:"Hali sizning navbatingiz emas.", ru:"Ещё не ваша очередь." },
  apReason:{ uz:"Rad etish sababini yozing.", ru:"Укажите причину отказа." },
  payLinkPayme:{ uz:"Payme havolasi https://…payme.uz yoki paycom.uz manzilida bo‘lsin.", ru:"Ссылка Payme должна быть на https://…payme.uz или paycom.uz." },
  payLinkClick:{ uz:"Click havolasi https://…click.uz manzilida bo‘lsin.", ru:"Ссылка Click должна быть на https://…click.uz." },
  payAccount:{ uz:"Hisob raqami 20 ta raqamdan iborat bo‘lsin.", ru:"Номер счёта — 20 цифр." },
  payMfo:{ uz:"Bank MFO kodi 5 ta raqam.", ru:"МФО банка — 5 цифр." },
  payInn:{ uz:"STIR 9 ta raqam.", ru:"ИНН — 9 цифр." },
  payMethod:{ uz:"Qanday to‘laganingizni tanlang.", ru:"Выберите, как вы оплатили." },
  invQty:{ uz:"Miqdor 1 dan 1000 gacha butun son bo‘lsin.", ru:"Количество — целое число от 1 до 1000." },
  invPrice:{ uz:"Kamida bitta xizmat va uning narxini (so‘m) yozing.", ru:"Укажите хотя бы одну услугу и её цену (сум)." },
  invDue:{ uz:"To‘lov muddati bugundan bir yilgacha bo‘lsin.", ru:"Срок оплаты — от сегодня до года вперёд." },
  invState:{ uz:"Hisobni kelishuv tuzilgandan keyin yuborish mumkin.", ru:"Счёт можно выставить после договорённости." },
  invNoPayout:{ uz:"Avval profilingizda to‘lov rekvizitlarini (Payme/Click havolasi yoki bank hisobi) kiriting.", ru:"Сначала укажите в профиле реквизиты (ссылку Payme/Click или банковский счёт)." },
  invTooMany:{ uz:"Bu ishda to‘lanmagan hisoblar ko‘p ({n} ta). Avval ularni yoping.", ru:"По делу слишком много неоплаченных счетов ({n}). Сначала закройте их." },
  invReason:{ uz:"Fuqaroga sababini qisqacha yozing.", ru:"Кратко напишите причину гражданину." },
  rvDays:{ uz:"Tekshiruv muddati 1 dan {n} gacha ish kuni bo‘lsin.", ru:"Срок проверки — от 1 до {n} рабочих дней." },
  rvVerdict:{ uz:"Umumiy xulosani tanlang: topshirsa bo‘ladi yoki tuzatish kerak.", ru:"Выберите общий вывод: можно подавать или нужно исправить." },
  rvSummary:{ uz:"Xulosani kamida 20 belgi bilan yozing.", ru:"Напишите вывод — не меньше 20 символов." },
  rvItem:{ uz:"Kamchilikni qisqacha yozing yoki qatorni bo‘sh qoldiring.", ru:"Кратко опишите замечание или оставьте строку пустой." },
  rvNeedItems:{ uz:"«Tuzatish kerak» bo‘lsa, kamida bitta kamchilikni yozing.", ru:"Если нужно исправить — укажите хотя бы одно замечание." },
  rvNoService:{ uz:"Bu yurist hozir hujjat tekshiruvi xizmatini ko‘rsatmaydi.", ru:"Этот юрист сейчас не оказывает услугу проверки документов." },
  rvNeedCase:{ uz:"Hujjat tekshiruvi uchun reja va arizangizni biriktiring.", ru:"Для проверки документа приложите план и заявление." },
  apChanged:{ uz:"Yozuv o‘zgargan. Sahifani yangilab, yangi nusxani ko‘rib chiqing.", ru:"Запись изменилась. Обновите страницу и проверьте новую версию." },
  signBad:{ uz:"Imzo o‘qilmadi. E-IMZO dasturi orqali qayta imzolang.", ru:"Подпись не прочитана. Подпишите заново через E-IMZO." },
  signMismatch:{ uz:"Imzo boshqa hujjatga qo‘yilgan yoki hujjat o‘zgargan. Sahifani yangilab, qayta imzolang.", ru:"Подпись относится к другому документу или документ изменился. Обновите страницу и подпишите заново." },
  signExpired:{ uz:"Kalit (sertifikat) muddati tugagan yoki hali kuchga kirmagan. Yangi kalit oling.", ru:"Срок ключа (сертификата) истёк или ещё не начался. Получите новый ключ." },
  signInvalid:{ uz:"E-IMZO serveri imzoni tasdiqlamadi.", ru:"Сервер E-IMZO не подтвердил подпись." },
  tooFast:{ uz:"Juda tez. Bir daqiqadan keyin qayta urinib ko‘ring.", ru:"Слишком часто. Попробуйте через минуту." },
  feeRows:{ uz:"Hujjatga kamida bitta xizmat qatorini tanlang.", ru:"Выберите хотя бы одну строку услуг." },
  feeRowsMax:{ uz:"Bitta hujjatda {n} qatordan ko‘p bo‘lmasin.", ru:"В одном документе не больше {n} строк." },
  csvNone:{ uz:"Birorta qator qabul qilinmadi. Xatolarni tuzatib qayta yuklang.", ru:"Ни одна строка не принята. Исправьте ошибки и загрузите снова." },
  amount:{ uz:"Summani raqam bilan yozing, masalan: 15 000 000 yoki 1250,50.", ru:"Укажите сумму цифрами, например: 15 000 000 или 1250,50." },
  innOrPinfl:{ uz:"STIR 9 ta raqam (yuridik shaxs) yoki JSHSHIR 14 ta raqam (jismoniy shaxs) bo‘lsin.", ru:"ИНН — 9 цифр (юрлицо) или ПИНФЛ — 14 цифр (физлицо)." },
  url:{ uz:"Havola https:// bilan boshlansin.", ru:"Ссылка должна начинаться с https://." },
  dateOrder:{ uz:"Tugash sanasi boshlanish sanasidan oldin bo‘lishi mumkin emas.", ru:"Дата окончания не может быть раньше даты начала." },
  account:{ uz:"Hisob raqami 20 ta raqamdan iborat bo‘lsin.", ru:"Расчётный счёт — 20 цифр." },
  mfo:{ uz:"MFO 5 ta raqamdan iborat bo‘lsin.", ru:"МФО — 5 цифр." },
  tooMany:{ uz:"Yozuvlar soni chegaraga yetdi. Eskilarini eksport qilib o‘chiring yoki bizga yozing.", ru:"Достигнут предел записей. Выгрузите и удалите старые или напишите нам." },
  commonPassword:{ uz:"Bu parol juda keng tarqalgan va oson topiladi. Boshqa, uzunroq parol tanlang — masalan, 3–4 so‘zdan iborat ibora.", ru:"Этот пароль слишком распространён и легко подбирается. Выберите другой, длиннее — например, фразу из 3–4 слов." },
  pwPersonal:{ uz:"Parolda e-pochta yoki ismingiz bo‘lmasin.", ru:"Пароль не должен содержать почту или имя." },
  linkSent:{ uz:"Agar bu e-pochta bilan hisob bo‘lsa, kirish havolasi yuborildi. U 15 daqiqa ishlaydi.", ru:"Если аккаунт с этой почтой существует, мы отправили ссылку для входа. Она действует 15 минут." },
  seats:{ uz:"Jamoadagi o‘rinlar to‘lgan ({n} ta).", ru:"Места в команде закончились ({n})." },
  alreadyMember:{ uz:"Bu odam allaqachon jamoada.", ru:"Этот человек уже в команде." },
  inviteEmail:{ uz:"Taklif boshqa e-pochtaga yuborilgan. Shu e-pochta bilan kiring.", ru:"Приглашение отправлено на другую почту. Войдите с ней." },
  ownTeam:{ uz:"Sizning o‘z jamoangiz bor. Avval a’zolarni chiqaring.", ru:"У вас есть своя команда. Сначала удалите участников." },
  orgMember:{ uz:"Jamoa tarifini egasi to‘laydi.", ru:"Тариф команды оплачивает владелец." },
  conflict:{ uz:"Ma’lumot boshqa joyda o‘zgargan.", ru:"Данные изменены в другом месте." },
  profileFirst:{ uz:"Avval profilni saqlang.", ru:"Сначала сохраните профиль." },
  photoType:{ uz:"Rasm JPEG, PNG yoki WEBP formatida bo‘lsin.", ru:"Фото должно быть в формате JPEG, PNG или WEBP." },
  photoSize:{ uz:"Rasm hajmi juda katta yoki fayl buzilgan.", ru:"Фото слишком большое или файл повреждён." },
  telegram:{ uz:"Telegram username 5–32 ta lotin harfi, raqam yoki _ dan iborat bo‘lsin.", ru:"Telegram username: 5–32 латинских букв, цифр или _." },
  website:{ uz:"Veb-sayt manzili https:// bilan boshlansin.", ru:"Адрес сайта должен начинаться с https://." },
  ownRole:{ uz:"O‘zingizni admin rolidan chiqara olmaysiz.", ru:"Нельзя снять с себя роль администратора." },
  required:{ uz:"«{label}» ni to‘ldiring.", ru:"Заполните поле «{label}»." },
  consent:{ uz:"Ma’lumotlaringizni katalog uchun ko‘rib chiqishga roziligingizni belgilang.", ru:"Отметьте согласие на рассмотрение данных для каталога." },
  docText:{ uz:"Hujjat matnini yozing.", ru:"Введите текст документа." },
  arcFormat:{ uz:"Faqat PDF, JPG yoki PNG fayl yuklang.", ru:"Загрузите только PDF, JPG или PNG." },
  arcBig:{ uz:"Fayl juda katta: {n} MB gacha bo‘lsin.", ru:"Файл слишком большой: до {n} МБ." },
  arcNoText:{ uz:"PDF’dan matn olib bo‘lmadi. Sahifani rasmga olib yuklang.", ru:"Не удалось получить текст из PDF. Загрузите фото страницы." },
  arcQuota:{ uz:"Arxiv to‘ldi ({n} MB). Keraksiz fayllarni o‘chiring.", ru:"Архив заполнен ({n} МБ). Удалите ненужные файлы." },
  tgOff:{ uz:"Telegram bot hali sozlanmagan.", ru:"Telegram-бот ещё не настроен." },
  guideAskText:{ uz:"{label} — yozing.", ru:"{label} — напишите." },
  guideAskSelect:{ uz:"{label} — birini tanlang.", ru:"{label} — выберите вариант." },
  guideAskDate:{ uz:"{label} — sanani yozing (masalan, 15.09.2026 yoki 15-sentabr).", ru:"{label} — укажите дату (например, 15.09.2026 или 15 сентября)." },
  guideAskMoney:{ uz:"{label} — so‘mda yozing (masalan, 9 mln yoki 9 000 000).", ru:"{label} — в сумах (например, 9 млн или 9 000 000)." },
  guideHint:{ uz:"Masalan: {h}", ru:"Например: {h}" },
  guideUsd:{ uz:"Summani so‘mda yozing. Dollarda bo‘lsa, Markaziy bank kursi bo‘yicha so‘mga aylantirib yozing.", ru:"Укажите сумму в сумах. Если в долларах — пересчитайте по курсу Центрального банка." },
  guideOption:{ uz:"Variantlardan birini tanlang yoki uning raqamini yozing.", ru:"Выберите вариант или напишите его номер." },
  guideDate:{ uz:"Sanani tushunmadim. Masalan: 15.09.2026.", ru:"Не понял дату. Например: 15.09.2026." },
  guideMoney:{ uz:"Summani tushunmadim. Masalan: 9 000 000 yoki 9 mln.", ru:"Не понял сумму. Например: 9 000 000 или 9 млн." },
  guideText:{ uz:"Kamida 2 belgi yozing yoki «O‘tkazib yuborish»ni bosing.", ru:"Напишите хотя бы 2 символа или нажмите «Пропустить»." },
  short:{ uz:"Vaziyatni bir-ikki gap bilan yozing.", ru:"Опишите ситуацию в одном-двух предложениях." },
  long:{ uz:"Matn juda uzun. 4000 belgigacha qisqartiring.", ru:"Текст слишком длинный. Сократите до 4000 символов." },
  dateLabel:{ uz:"Sana", ru:"Дата" },
  json415:{ uz:"So‘rov JSON formatida bo‘lishi kerak.", ru:"Запрос должен быть в формате JSON." },
  rate:{ uz:"Biroz shoshildingiz. Bir daqiqadan keyin qayta urinib ko‘ring.", ru:"Слишком быстро. Попробуйте ещё раз через минуту." },
  tooLarge:{ uz:"So‘rov juda katta.", ru:"Запрос слишком большой." },
  badJson:{ uz:"JSON noto‘g‘ri.", ru:"Неверный JSON." },
  notFound:{ uz:"Bu narsa topilmadi.", ru:"Ничего не найдено." },
  format:{ uz:"Format: docx yoki pdf.", ru:"Формат: docx или pdf." },
  server:{ uz:"Nimadir ishlamadi. Bir ozdan keyin qayta urinib ko‘ring.", ru:"Что-то пошло не так. Попробуйте ещё раз чуть позже." },
  origin:{ uz:"So‘rov boshqa saytdan yuborilgan.", ru:"Запрос отправлен с другого сайта." },
  photoFormat:{ uz:"Rasm JPG, PNG yoki WEBP formatida bo‘lishi kerak.", ru:"Фото должно быть в формате JPG, PNG или WEBP." },
  photoBig:{ uz:"Rasm juda katta. Kichikroq rasm yuboring.", ru:"Фото слишком большое. Отправьте фото поменьше." },
  pdfLong:{ uz:"PDF matni juda uzun. Hujjatning faqat kerakli sahifasini yuklang.", ru:"Текст PDF слишком длинный. Загрузите только нужную страницу документа." },
  photoNoOcr:{ uz:"Rasmdan o‘qish bu serverda o‘chirilgan. Vaziyatni matn bilan yozing.", ru:"Чтение фото на этом сервере отключено. Опишите ситуацию текстом." },
  photoBusy:{ uz:"Hozir ko‘p rasm o‘qilmoqda. Bir necha soniyadan keyin qayta urinib ko‘ring.", ru:"Сейчас читается много фото. Попробуйте через несколько секунд." },
  photoSlow:{ uz:"Rasmni o‘qish juda uzoq davom etdi. Kichikroq yoki aniqroq rasm bilan qayta urinib ko‘ring.", ru:"Чтение фото заняло слишком много времени. Попробуйте фото поменьше или чётче." },
  photoUnread:{ uz:"Rasmda hujjatni o‘qib bo‘lmadi. Hujjatni yorug‘ joyda, to‘liq va tekis suratga oling.", ru:"Не удалось прочитать документ на фото. Сфотографируйте его целиком, ровно и при хорошем свете." }
};
export function msg(lang, key, vars = {}){
  const m = M[key]; if (!m) return key;
  const i = lang === "ru" ? 1 : 0, s = m[lang === "ru" ? "ru" : "uz"].replace(/\{(\w+)\}/g, (_, k) => Array.isArray(vars[k]) ? vars[k][i] : vars[k] ?? "");   // [uz, ru] yorliqlar
  return lang === "cyr" ? toCyrillic(s) : s;
}

// Javobdagi barcha matnlarni kirillga o‘girish. Identifikator, URL va texnik kalitlar o‘zgarmaydi.
const KEEP = new Set(["id","k","v","type","domain","law","scenario","recipient","level","calc","url","lawUrl","lex","source","model",
  "partyField","amountField","fallbackReason","lang","fmt","docType","analysisSource","from","field","kind","for"]);
const SKIP_TREE = new Set(["retrieval", "keywords", "raw", "form", "photo"]);   // photo — hujjatdan o‘qilgan asl matn
export function deepCyr(x, key){
  if (typeof x === "string") return KEEP.has(key) ? x : toCyrillic(x);
  if (Array.isArray(x)) return x.map(v => deepCyr(v, key));
  if (x && typeof x === "object"){
    const r = {};
    for (const [k, v] of Object.entries(x)) r[k] = SKIP_TREE.has(k) ? v : deepCyr(v, k);
    return r;
  }
  return x;
}
