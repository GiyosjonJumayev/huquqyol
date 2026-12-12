# O‘zgarishlar tarixi

## 4.14.0 — 2026-12-12 · Shartnomalar arxivi va skanerdan o‘qish
- **«📷 Skaner yoki PDF’dan to‘ldirish»** (Kompaniya → yangi yozuv): shartnoma rasmi yoki PDF tanlanadi — sarlavha, raqam, kontragent (o‘z tashkilotingiz emas),
  STIR, summa va valyuta, tuzilgan sana va «… gacha amal qiladi» muddati formaga **taklif** sifatida tushadi (belgilanadi); foydalanuvchi tekshirib saqlaydi.
  Topilmagan yoki OCR buzgan qiymat bo‘sh qoladi — hech narsa o‘ylab topilmaydi; huquqiy muddat hisoblanmaydi.
- **Matn shu serverda o‘qiladi, AI ishlatilmaydi:** rasm — Tesseract OCR; matnli PDF — brauzerda pdf.js; skanerlangan PDF — birinchi 3 sahifa OCR.
- **Arxiv:** asl fayl yozuvga biriktiriladi (tahrirda «📎 Fayl biriktirish», ro‘yxat, yuklab olish, o‘chirish; reestrda «📎 N ta fayl»).
  Faqat shu tashkilot yuklab oladi (har doim fayl sifatida, `nosniff` va `sandbox`). PDF/JPG/PNG, 10 MB gacha, tashkilotga 300 MB.
  Saqlanmagan formadagi fayl 1 kundan keyin, yozuv o‘chsa — uning fayllari ham o‘chadi.
- **Arxiv matni qidiruvda:** reestr qidiruvi va Ctrl+K fayl ichidagi so‘zni ham topadi (faqat o‘z tashkiloti).
- Maxfiylik sahifasi yangilandi (uz/ru).

## 4.13.0 — 2026-12-12 · Bildirishnomalar markazi va Telegram
- **🔔 Navbarda bildirishnomalar** (kirgan foydalanuvchiga): o‘qilmaganlar soni, `/bildirishnomalar` sahifasi, «Hammasini o‘qildi».
  Ish xonasidagi xabar, kelishish, yurist xulosasi, hisob (yangi / to‘ladim / to‘landi / topilmadi), muddatlar va obuna — barchasi.
  Havolani bosish yoki o‘sha sahifani ochish bildirishnomani o‘qilgan qiladi. Xat (SMTP) o‘chiq bo‘lsa ham ishlaydi.
- **Telegram:** «Telegram’ni ulash» → bir martalik havola (15 daqiqa) → botda «Start». Keyin yangi bildirishnoma sarlavhasi va havolasi botdan keladi.
  Botda `/stop`, saytda «Uzish». Foydalanuvchi botni bloklasa — ulanish avtomatik olib tashlanadi.
- **Maxfiylik:** saqlanadi faqat xat turi, raqam/summa/hujjat nomi va havola — xabar matni emas; 90 kundan keyin o‘chiriladi.
  Telegram uchun faqat chat raqami; botga xat matni yuborilmaydi. Maxfiylik sahifasi yangilandi (uz/ru).
- Ichki: barcha xatlar `sendMail` orqali `server/notify.js` ga ham tushadi (xat kechikmaydi). Yangi env: `TELEGRAM_BOT_USERNAME`
  (yoki `TELEGRAM_BOT_URL` dan olinadi); veb-server ham `TELEGRAM_BOT_TOKEN` ni o‘qiydi.

## 4.12.0 — 2026-12-10 · Ctrl+K qidiruv
- **Istalgan sahifadan bitta oyna** (Ctrl+K / ⌘K, «/» yoki navbardagi 🔍): holatlar (reja va ariza), qonun moddalari («333-modda», «ст. 333» — lex.uz),
  sahifalar (faqat shu rolga ochiqlari), kirgan foydalanuvchiga — o‘z ishlari, kompaniyaga — o‘z yozuvlari. Begona ish va yozuvlar chiqmaydi.
- Klaviatura: ↑ ↓, Enter, Esc; fokus qaytadi; ekran o‘quvchi uchun combobox/listbox. Uz / кирилл / ru, telefon va qorong‘i rejim.
- **Maxfiylik:** qidiruv so‘zi so‘rov tanasida (POST) ketadi, proksi logiga tushmaydi; Caddy logidan `q` parametri ham o‘chiriladi.
- Tuzatildi («Savol-javob», v4.10): server javobini kutayotganda yozilgan keyingi javob yo‘qolardi; tarmoq uzilsa, javob maydonga qaytadi;
  suhbat ro‘yxatini klaviatura bilan aylantirish mumkin.

## 4.11.0 — 2026-12-05 · «Mening ishlarim» va ovozli kiritish
- **Ishlar tarixi:** bosh sahifada «Mening ishlarim» — oxirgi 10 ta ish (holat, qarshi tomon, sana, to‘ldirilgan maydonlar soni), «Ochish» va «O‘chirish» (tasdiq bilan).
  Faqat shu brauzerda (`huquqyol:cases`), serverga yuborilmaydi. «Yangidan boshlash» endi eski ishni o‘chirmaydi — u tarixda qoladi.
  Boshqa holat tahlil qilinsa — yangi ish. «Ma’lumotlarimni o‘chirish» tarixni ham tozalaydi. Eski versiyadagi joriy ish tarixga avtomatik o‘tadi.
- **Ovoz:** birinchi marta ishlatishda ogohlantirish — ovoz brauzer xizmati orqali matnga aylanadi (Chrome/Edge — Google/Microsoft), HuquqYo‘l ovozni saqlamaydi,
  shaxsiy raqamlarni klaviaturada yozish tavsiya etiladi. Yozish holati (tugma «To‘xtatish», qizil va miltillovchi; harakat kamaytirilganda — miltillamaydi),
  2 daqiqadan keyin avtomatik to‘xtaydi, bir vaqtda bitta mikrofon. «Savol-javob»da ham mikrofon tugmasi.
  Brauzer qo‘llamasa (telefonda) — klaviaturadagi 🎤 haqida maslahat.
- Maxfiylik sahifasi: savol-javob, tarix va ovoz haqida jumla (uz/ru). E2E: yangi test (tarix + savol-javob + axe).

## 4.10.0 — 2026-12-05 · «Savol-javob» rejimi (yo‘naltirilgan to‘ldirish)
- Ariza ekranida **«💬 Savol-javob bilan to‘ldirish»**: arizaga yetishmayotgan ma’lumot bittadan so‘raladi, javob darhol formaga va o‘ngdagi arizaga tushadi.
- **Nimani so‘rashni kod hal qiladi, AI emas:** tanlangan hujjat shablonidagi bo‘sh joylar (forma tartibida — avval o‘zingiz haqingizda);
  sud o‘rniga avval tuman so‘raladi (sud tumandan avtomatik aniqlanadi). Bu erkin huquqiy chatbot emas.
- **Javoblar qoidalar bilan o‘qiladi:** sana («15.09.2026», «15-sentabr», «3 марта», «kecha»), summa («9,5 mln», «800 ming», «9 000 000»;
  dollar — so‘mda yozishni so‘raydi), son («uch»), telefon, variant (tugma, raqam yoki matn). Noto‘g‘ri javobda nima kerakligi aytiladi va qayta so‘raladi.
- **AI ixtiyoriy:** kalit bo‘lsa, faqat qoidalar tushunmagan variant/summa/son/sana javobidan SHU maydon qiymatini ajratadi; natija baribir tekshiruvdan o‘tadi.
  Kalitsiz to‘liq ishlaydi (tugmalar va qoidalar).
- «O‘tkazib yuborish» («bilmayman» ham), oxirida «O‘tkazib yuborilganlarni qayta so‘rash». Server hech narsa saqlamaydi; uz / кирилл / ru.

## 4.9.0 — 2026-12-05 · Yurist hisobini onlayn to‘lash (pul to‘g‘ridan-to‘g‘ri yuristga)
- **Yurist rekvizitlari** (`/hisob/profil#tolov`): Payme va Click to‘lov havolasi (faqat `https://` va rasmiy domenlar: payme.uz / paycom.uz / click.uz),
  bank hisobi (20 raqam), MFO, STIR. Katalogda ko‘rinmaydi — faqat yuborilgan hisobda.
- **Hisob yuborish** (ish sahifasi, «Hisoblar va to‘lov»): kelishuv tuzilgan yoki bajarilgan ishda; 10 tagacha xizmat qatori, summa serverda hisoblanadi,
  ixtiyoriy muddat va izoh. Bitta ishda 5 tagacha ochiq hisob; raqam «ish-tartib» (masalan, 12-1).
- **Fuqaro:** «Payme orqali to‘lash ↗» / «Click orqali to‘lash ↗» (yuristning sahifasi, yangi oynada), bank rekvizitlari va to‘lov maqsadi,
  so‘ng «To‘ladim» (usul + chek raqami). «Hisobim»da «💳 to‘lanmagan hisob» belgisi.
- **Yurist:** «Pul tushdi — tasdiqlayman», «Pul tushmadi» (sabab bilan, fuqaroga xat) yoki «Hisobni bekor qilish»; naqd/bank olinganini o‘zi belgilashi mumkin.
- Hisob PDF / Word — to‘langanidan keyin «To‘langan» qatori bilan (chek o‘rnida). Xatlar: yangi hisob, to‘lov bildirildi, tasdiqlandi, topilmadi.
- **Pul HuquqYo‘l orqali o‘tmaydi:** platforma to‘lov agenti emas, pulni ushlamaydi va qaytarmaydi; bu hisoblardan komissiya olinmaydi. Har bir amal audit jurnalida.
- Maxfiylik siyosatiga hisob va yurist xulosasi haqida jumla qo‘shildi.

## 4.8.0 — 2026-12-04 · «Hujjatni yurist ko‘rib chiqsin» (qat’iy narx)
- **Yurist profilida yangi xizmat:** hujjat tekshiruvi — narx va muddat (1–10 ish kuni) oldindan belgilanadi, savdolashuv yo‘q.
  Katalogda belgi va «Xizmat: hujjat tekshiruvi» filtri, profilda xizmatlar jadvalining birinchi qatori.
- **Fuqaro:** so‘rov formasida «Hujjatimni ko‘rib chiqsin» varianti — reja va ariza avtomatik biriktiriladi (paket bo‘lmasa, variant o‘chiq va sababi yoziladi).
  So‘rov darhol profil narxi bilan taklif bo‘ladi (brauzer yuborgan narxga ishonilmaydi); «Roziman» — ish sahifasida ham.
- **Muddat:** fuqaro rozi bo‘lgan kundan ish kunlarida (dushanba–juma, rasmiy bayramlarsiz) hisoblanadi; o‘tib ketsa — belgi.
- **Yurist xulosasi** (`/hisob/ish/:id#xulosa`): umumiy baho («Topshirsa bo‘ladi» / «Tuzatish kerak»), oddiy tildagi izoh va
  «qayerda — nima noto‘g‘ri — qanday tuzatish» ro‘yxati (20 tagacha). Bir marta yuboriladi (ikki bosqichli tasdiq), ish «Bajarildi» bo‘ladi,
  fuqaroga xat (xulosa matnisiz). Oddiy «Bajarildi» va narx o‘zgartirish bu turda yopiq.
- Xulosa ish ma’lumoti hisoblanadi: faqat ikki ishtirokchi ko‘radi, yopilgan ishlarda 90 kundan keyin o‘chiriladi. Komissiya — mavjud kelishuv oqimi orqali.

## 4.7.0 — 2026-12-03 · Kompaniya ichida kelishish (tasdiqlash)
- **«Kelishish» bo‘limi:** shartnoma, xat yoki ichki hujjatni 1–5 hamkasbga yuborish — **navbat bilan** (keyingisi oldingisi tasdiqlagach ko‘radi)
  yoki **bir vaqtda**. Har biri «Tasdiqlayman» (izoh bilan) yoki «Rad etaman» (sabab majburiy) deydi; bitta rad — kelishuv to‘xtaydi.
  Ixtiyoriy izoh («nimaga e’tibor bersin») va kelishish muddati (foydalanuvchi kiritadi).
- **Kelishilgan nusxa = tasdiqlangan nusxa:** kelishuv paytida yozuv tahrirlansa, qarorlar bekor bo‘lib, kelishuv yangi nusxa bilan qaytadan boshlanadi.
- «Mendan kutilmoqda / Men yuborganlar / Hammasi» ko‘rinishlari, har bir qadam va izoh, to‘liq tarix (kim, qachon, nima dedi).
  Shartnomalar ro‘yxatida holat belgisi («kelishuvda 1/2», «tasdiqlangan», «rad etilgan») va «Kelishishga yuborish» tugmasi; panelda «Sizdan kelishuv kutilmoqda».
- Xatlar: navbatdagi kelishuvchiga, natija — tashabbuskorga (rad sababi bilan); «Eslatma yuborish» (12 soatda bir marta); tashabbuskor yoki egasi bekor qila oladi.
- Yozish obuna bilan (`need:"pro"`), boshqa tashkilot kelishuvlari ko‘rinmaydi (404).

## 4.6.0 — 2026-12-03 · E-IMZO bilan imzolash
- **Arizani E-IMZO bilan imzolash** (ish sahifasi, «Elektron imzo» bloki): fuqaro ham, yurist ham kompyuteridagi E-IMZO dasturi orqali
  o‘z ERI kalitini tanlaydi (muddati o‘tgan kalitlar o‘chirilgan ko‘rinadi), parolni E-IMZO o‘z oynasida so‘raydi. Tashqi skript yo‘q —
  E-IMZO bilan to‘g‘ridan-to‘g‘ri ishlaydi; CSP faqat ikki mahalliy manzilga ruxsat beradi.
- Imzolanadigan matn — ish raqami, hujjat turi va ariza mazmunining SHA-256 izi (ariza matni E-IMZO’ga yuborilmaydi).
  Server imzo aynan shu hujjatning hozirgi nusxasiga qo‘yilganini va kalit muddatini tekshiradi; `EIMZO_SERVER_URL` berilsa — E-IMZO-SERVER
  orqali rasmiy tekshiruv («Tasdiqlangan»), aks holda halol «Qabul qilingan» holati.
- **Tekshirish kodi** va ochiq sahifa `/imzo/KOD`: imzochi, tashkilot, vaqt, kalit muddati, hujjat izi; STIR/JShShIR ning faqat oxirgi 4 belgisi.
  Kod imzolangan PDF/Word faylining oxiriga yoziladi.
- Ish ma’lumotlari o‘chirilganda imzolar ham o‘chiriladi. Sozlash: `docs/ESIGN.md`. Maxfiylik siyosati yangilandi.

## 4.5.0 — 2026-12-03 · «Ish xonasi»: yurist va fuqaro uchun yopiq yozishma
- **Ish xonasi** (`/hisob/ish/:id`): har bir yuristga yuborilgan so‘rov uchun yopiq kanal — xabarlarni faqat fuqaro va tanlangan yurist ko‘radi.
  Ish holati ko‘rsatkichi (So‘rov → Narx taklifi → Kelishuv → Bajarildi), yurist **ish bosqichini** belgilaydi (hujjat tayyor, topshirildi,
  majlis, javob kutilmoqda, qaror, ijro), «✓✓ o‘qildi» belgisi, Ctrl + Enter bilan yuborish, sahifa ochiq turganda 15 soniyada yangilanish.
- «Hisobim»dagi har bir so‘rovda «Ish xonasi» tugmasi va o‘qilmagan xabarlar soni.
- **Maxfiylik va xavfsizlik:** xatga xabar matni qo‘shilmaydi (faqat «yangi xabar bor» va havola, bir ishga 30 daqiqada ko‘pi bilan bitta xat);
  rad etilgan / bekor qilingan so‘rovda yozib bo‘lmaydi; daqiqasiga 20 xabar chegarasi; boshqaruv va yo‘nalish belgilarisiz matn; yopilgan ishlarda
  xabarlar 90 kundan keyin o‘chiriladi. Maxfiylik siyosati yangilandi.

## 4.4.0 — 2026-11-30 · Yurist uchun vaqt va hisob-kitob, kompaniya uchun ishonchnoma va litsenziyalar
- **Yurist Pro — «Vaqt va hisob»:** taymer (ish ustida ishlaganda yoqiladi, 6 daqiqalik aniqlikda stavka bo‘yicha yoziladi, sahifa yopilsa ham to‘xtamaydi),
  xizmat va olingan to‘lovlarni yozish, ish bo‘yicha qarz, oy bo‘yicha ko‘rsatkichlar. Bir tugma bilan **bajarilgan ishlar dalolatnomasi** va **to‘lov uchun hisob**
  (Word/PDF, blankada, raqam avtomatik). Excel (CSV) ga yuklash. Hujjatlar serverda saqlanmaydi.
- **Kompaniya:** «Ishonchnomalar» (kimga, qanday vakolat, qachongacha; «Bekor qilindi») va «Litsenziyalar» (litsenziya, ruxsatnoma, sertifikat; muddatsiz ham) —
  muddat tugashidan oldin eslatma, kunlik xat, kalendar, Excel eksport/import. Paneldagi **«Huquqiy holat»** ko‘rsatkichi (0–100): muddati o‘tganlar,
  30 kunda tugaydigan ishonchnoma/litsenziyalar, tugash sanasiz shartnomalar, rekvizitlar, mas’ulsiz yozuvlar — har biri tuzatish havolasi bilan.
- **Xavfsizlik:** yangi qurilmadan kirilganda e-pochtaga ogohlantirish (qurilma izi — brauzer va OT turidan xesh, IP’siz, oxirgi 10 ta). Maxfiylik matni yangilandi.

## 4.3.0 — 2026-11-30 · Yurist baholari, kompaniya uchun kontragentlar, tarix va import
- **Yurist baholari:** fuqaro faqat platformada **bajarilgan** kelishuv uchun bir marta baho qo‘yadi (1–5 yulduz va ixtiyoriy izoh).
  Yurist bir marta ochiq javob yozadi. Profilda «Mijozlar baholari» (ism qisqartiriladi: «Bekzod T.»), katalog kartasida o‘rtacha baho.
  Moderator va admin «Baholar» bo‘limida nomaqbul izohni yashiradi (o‘rtachadan ham chiqadi). DEMO profillarda baho bo‘limi yo‘q — soxta sharh hech qachon ko‘rsatilmaydi.
- **Katalog:** saralash — tavsiya etilgan, baho, tajriba, narx.
- **Kompaniya:** «Kontragentlar» (shartnoma va xatlardan avtomatik: faol shartnomalar, summa, xatlar, eng yaqin muddat, muddati o‘tganlar);
  «Tarix» (kim, qachon, qaysi yozuvni qo‘shdi/tahrirladi/bajardi/o‘chirdi, eksport va import — matn va summalarsiz);
  «Faqat menga biriktirilgan» filtri; **Excel (CSV) dan import** — shartnoma, muddat va ichki hujjatlar (vergul yoki nuqtali vergul, o‘zbekcha sarlavhalar,
  sana DD.MM.YYYY ham), har bir qator yozuv kabi tekshiriladi, xatoli qatorlar raqami va sababi bilan ko‘rsatiladi.
- Maxfiylik siyosati: baholar qanday ko‘rinishi qo‘shildi.

## 4.2.0 — 2026-11-28 · Yangi kirish va ro‘yxat, «Kompaniya» ish joyi
- **Ro‘yxatdan o‘tish:** rol kartochkalari (Fuqaro · Yurist yoki advokat · Kompaniya), har bir rol uchun o‘z maydonlari
  (kompaniya: nom, STIR, turi, xodimlar soni; advokat: turi, litsenziya, byuro — qoralama profil avtomatik yaratiladi), parolni ko‘rsatish tugmasi,
  parol kuchi ko‘rsatkichi va talablar ro‘yxati, Caps Lock ogohlantirishi, e-pochtadagi xato domenga taklif («gmial.com» → «gmail.com»),
  oferta va maxfiylik havolalari. Ro‘yxatdan keyin har bir rol o‘z birinchi sahifasiga o‘tadi.
- **Parol siyosati (NIST SP 800-63B):** keng tarqalgan parollar va e-pochta/ism bilan bir xil parol rad etiladi; uzun ibora-parol tavsiya qilinadi.
- **Kirish:** ikki ustunli sahifa, maydon bo‘yicha xato (aria-invalid, fokus), **parolsiz kirish** — e-pochtaga bir martalik havola (15 daqiqa;
  havola sahifani ochadi, kirish tugma bilan — pochta skanerlari uni ishlatib qo‘ya olmaydi; 2FA yoqilgan bo‘lsa kod ham so‘raladi).
  API kirish xatolari endi foydalanuvchi tilida.
- **«Kompaniya» tarifi va ish joyi (/kompaniya)** — yuristi yo‘q korxonalar uchun: shartnomalar reestri (kontragent, STIR, summa, valyuta, muddat),
  muddatlar (litsenziya, ishonchnoma, hisobot; har oy/chorak/yil takrorlanadi), kiruvchi/chiquvchi xatlar jurnali (avtomatik raqam K-/Ch-YIL/NNN),
  ichki hujjatlar kutubxonasi, faoliyatga oid qonunlar (lex.uz, bazadan), rekvizitlar va blanka, 9 ta tasdiqlangan shablondan hujjat
  (buyruq, pretenziya, xizmat shartnomasi, kelishmovchilik bayonnomasi, dalolatnoma, qaror) jonli ko‘rinish bilan — DOCX/PDF, chiquvchi xat jurnalga avtomatik.
  Bosh panel: muddati o‘tgan / eslatma vaqti kelgan, faol shartnomalar summasi, boshlash ro‘yxati. Excel (CSV) va kalendar (.ics) eksport,
  e-pochtaga kunlik eslatma (egasiga va mas’ulga). Obuna tugasa ham ko‘rish va eksport ochiq — ma’lumot egasiniki.
- Xavfsizlik: tashkilotlar orasida qat’iy ajratish, har bir o‘zgarish jurnalga (matnsiz), CSV formula in’ektsiyasidan himoya, rekvizitlarni faqat egasi o‘zgartiradi.
- Testlar: `test/company.test.js` (ro‘yxat, parolsiz kirish, kompaniya reestri, eslatma).

## 4.1.0 — 2026-11-26 · Mamlakat statistikasi va ishni yuristga yuborish
- **Statistika (/statistika):** davr tanlovi — 7 kun, 30 kun, 3 oy, 1 yil — va har bir ko‘rsatkich oldingi shunday davr bilan solishtiriladi.
  Ko‘rsatkichlar: faol foydalanuvchilar (kun ichida noyob), ochilgan rejalar, tayyorlangan arizalar (konversiya bilan), yuristga yuborilgan ishlar,
  hujjat rasmi/PDF’dan o‘qish, qamrovdan tashqari so‘rovlar. «Qaysi sohada huquqiy yordam ko‘proq kerak» (ulush, o‘zgarish, hujjatlar, yuristga),
  14 hudud bo‘yicha arizalar (faqat viloyat nomi — formadagi tumandan), dinamika (kun / hafta / oy), eng ko‘p holatlar, platforma ko‘rsatkichlari (bazadan, faqat sanoqlar).
- **Ochiq ma’lumot:** `GET /api/stats?davr=7|30|90|365` (davr hisoboti bilan) va `GET /api/stats.csv` (Excel uchun UTF-8 BOM).
- **Ishni yuristga yuborish:** ariza ekranida «Ishni yuristga yuboring» → katalog (holat saqlanadi) → yurist profili → «Tayyorlagan reja va arizamni ham yuborish».
  Yurist `/hisob/ish/:id` sahifasida muddat (MK 9-modda bo‘yicha qayta hisoblanadi), qadamlar, lex.uz normalari, dalillar, ariza maydonlarini ko‘radi va arizani DOCX/PDF qilib yuklab oladi.
- **Maxfiylik va xavfsizlik:** ish paketi faqat fuqaro belgilasa yuboriladi va faqat ikki ishtirokchiga ko‘rinadi (begona — 404, admin — 403);
  har bir maydon ariza kabi tekshiriladi (noto‘g‘risi tashlanadi); fuqaro istalgan vaqtda qaytarib oladi; rad/bekor qilinganda darhol, yopilgan ishlarda 90 kundan keyin o‘chiriladi;
  yuborish, ko‘rish va yuklab olish jurnalga yoziladi; shaxsiy ma’lumotlar eksportiga qo‘shildi. Maxfiylik siyosati yangilandi.
- Testlar: 178 unit/DB + 15 brauzer testi.

## 4.0.0 — 2026-11-25 · Ishchi tizim: onlayn to‘lov, jamoalar, xavfsizlik, joylashtirish
- **To‘lov:** Payme (Merchant API), Click (SHOP API), bank o‘tkazmasi (hisob-faktura PDF); 1/3/12 oylik davr, muddatidan oldin uzaytirish, qaytarish, fiskal chek havolasi, to‘lovlar tarixi, oferta.
- **Jamoa** (Firma, Tashkilot): taklif, o‘rinlar, umumiy kartoteka, mas’ul tayinlash, bir vaqtda tahrirlashni birlashtirish.
- **Hisob:** e-pochtani tasdiqlash, parolni tiklash, 2FA, qurilmalar, ma’lumotlarni yuklab olish, hisobni o‘chirish, admin jurnali.
- **Tuzatildi:** admin e-pochtasi bilan ro‘yxatdan o‘tib admin bo‘lish; shaxsiy sahifalarning service worker keshi; umumiy kompyuterda kabinet nusxasi qolishi va boshqa hisobga o‘tib ketishi; uzaytirganda qolgan kunlarning yo‘qolishi; nginx 64 KB chegarasi rasm yuklashni to‘sishi; ikki qurilmada kabinet ma’lumoti ustiga yozilishi.
- **Joylashtirish:** Docker Compose (Caddy HTTPS, PostgreSQL, kunlik zaxira, tiklash), `npm run check`, `npm run admin`, `/api/ready`.

## 3.14.0 — 2026-11-20 · PDF yuklash
- Jarima qarori, chek yoki buyruqni **PDF** sifatida ham yuklash mumkin (panel, sudrab tashlash, Ctrl+V).
- PDF brauzerning o‘zida pdf.js bilan ochiladi (o‘z serverimizdan, CDN yo‘q); PDF fayl serverga yuborilmaydi.
- Matnli PDF (Word’dan saqlangan, elektron hujjat): matn to‘g‘ridan-to‘g‘ri olinadi — OCR’siz, xatosiz, 1–2 soniyada.
- Skanerlangan PDF: birinchi 3 sahifa rasmga aylantirilib OCR qilinadi (AI kaliti bo‘lsa — barcha sahifalar bitta Claude so‘rovida).
- Parol bilan himoyalangan, buzilgan yoki 20 MB dan katta PDF uchun tushunarli xabarlar; ko‘p sahifali PDF’da qaysi sahifalar o‘qilgani aytiladi.
- Hujjat raqamlari «112-k», «45/sh» kabi harfli qo‘shimchalar bilan ham o‘qiladi.
- `/api/photo`: `images` (1–3 sahifa) va `{kind:"pdf", text}`; so‘rov chegarasi 8 MB, rasmlar jami 6 MB.
- Testlar: 83 unit + 12 brauzer testi (matnli va skanerlangan PDF namunalari bilan).

## 3.13.0 — 2026-11-20 · Bepul OCR: rasmdan o‘qish AI kalitisiz
- Hujjat rasmi AI kalitisiz ham o‘qiladi: serverning o‘zida Tesseract OCR (WebAssembly) — rus, o‘zbek lotin va o‘zbek kirill. Internet, tashqi xizmat va pul kerak emas; til fayllari npm paketlaridan.
- `server/docparse.js`: OCR matnidan qoidalar bilan hujjat turi, tashkilot, raqam, sana, summa, avtomobil raqami va sabab ajratiladi. OCR xatolariga chidamli: «№» → «Ne/WN:», «so‘m» → «5071.», «01 A» → «OLA», «S» → «$», lotin qatordagi adashgan kirill harflar («ПВВ» → «IIBB»).
- Hujjat turi aniq bo‘lsa holat to‘g‘ridan-to‘g‘ri tanlanadi (YHXX qarori → YHXX jarimasi, chek → sifatsiz tovar, bank xabari → karta…); fuqaro izoh yozsa — uning so‘zi ustun.
- AI kaliti bo‘lsa avval Claude o‘qiydi; AI xato bersa yoki o‘qiy olmasa — avtomatik OCR.
- Bosh sahifada doim ko‘rinadigan «Hujjat rasmi bormi?» paneli: rasm tanlash, sudrab tashlash, Ctrl+V; × bilan yopiladi (cookie — qayta yuklanganda ham yopiq), kamera tugmasi qayta ochadi.
- «Hujjatdan o‘qildi» kartasida o‘qish usuli (bepul OCR / Claude), past sifat ogohlantirishi va o‘qilgan matn.
- OCR bitta worker’da navbat bilan, 25 soniya chegarasi, osilsa qayta yaratiladi; `OCR=0` — o‘chirish.
- Testlar: 78 unit (OCR haqiqiy rasm namunalari bilan: telefon surati, rus tilidagi qaror, chek) + 11 brauzer testi.

## 3.12.0 — 2026-11-20 · Hujjat rasmidan o‘qish
- Bosh sahifada «Rasmdan» tugmasi: jarima qarori, chek, buyruq, bank xabarnomasi yoki kommunal hisob rasmi tanlanadi.
- `POST /api/photo`: Claude vision rasmda ko‘rinib turgan faktlarni ajratadi — hujjat turi, kim chiqargani, raqami, sanasi, summasi, avtomobil raqami. Holat mavjud tahlil orqali tasniflanadi; muddat hujjat sanasidan kodda hisoblanadi, ariza maydonlari avtomatik to‘ladi.
- Rejada «Hujjatdan o‘qildi» kartasi — fuqaro o‘qilgan ma’lumotni asl hujjat bilan solishtiradi.
- Rasm brauzerda 1600 px gacha kichraytiriladi; serverda saqlanmaydi va logga yozilmaydi. Fayl turi birinchi baytlardan tekshiriladi, 3,5 MB chegarasi, alohida rate limit; boshqa API’larda 32 KB chegarasi o‘zgarmadi.
- AI kaliti bo‘lmasa tugma ko‘rinmaydi, API tushunarli 503 xabarini qaytaradi.
- 7 ta yangi test (jami 69).

## 3.11.0 — 2026-11-19 · Hakatonga tayyorgarlik
- README: muammo, yechim, raqamlar, skrinshotlar, arxitektura sxemasi, yo‘l xaritasi.
- DEMO.md: 3 daqiqalik pitch, 5 daqiqalik namoyish, zaxira reja, hakamlar savollari, sahnadan oldingi nazorat ro‘yxati.
- LICENSE, SECURITY.md, CHANGELOG.md; `docs/screenshots/`.
- Ijtimoiy tarmoqlar uchun to‘liq `og:image` / `og:url` (`PUBLIC_HOST` berilganda), `og:locale`.
- Tuzatish: anonim statistika fayli endi faqat server `start()` orqali ulanadi — testlar va skriptlar diskka yozmaydi.

## 3.10.0 — 2026-11-19 · Anonim statistika
- `/statistika` sahifasi va `GET /api/stats`: sohalar va holatlar bo‘yicha murojaatlar, hujjatlar, doiradan tashqari so‘rovlar, so‘nggi 30 kun.
- Matn, IP, cookie saqlanmaydi; takroriy sanash izi faqat xotirada va kunlik o‘chiriladi.

## 3.9.0 — 2026-11-19 · Qulaylik
- 4 darajali shrift o‘lchami (cookie bo‘yicha server tomonda qo‘llanadi).
- Matnlarni ovozli o‘qish (Web Speech API): belgilash, pauza, tezlik; o‘zbekcha ovoz bo‘lmasa rus ovozi.

## 3.8.0 — 2026-11-19 · Dalillar va «Qayerga borish»
- Har bir dalil: muhim/foydali va qayerdan olinishi.
- 13 ta idora kartasi rasmiy manbadan: manzil, telefon, onlayn murojaat, hududiy bo‘limlar.

## 3.7.0 — 2026-11-17 · 6 ta yangi soha
- Ijara, kommunal, bank va mikroqarz, yo‘l-transport, pensiya va nafaqa, mehnat migrantlari — 12 ta yangi holat.

## 3.6.0 — 2026-11-17 · Xavfsizlik
- Qat’iy CSP (`unsafe-inline` yo‘q), Fetch Metadata, Host tekshiruvi, umumiy API rate limit, service worker keshi relizga bog‘landi.

## 3.0–3.5 — 2026-11-05…06
- Uch til (o‘zbek lotin/kirill, rus), hosting (cPanel/VPS/Docker/Render), WCAG 2.2 AA, ovoz bilan kiritish, muqobil holat takliflari, kalendar eslatmasi.

## 1.0–2.1 — 2026-11-04…05
- MVP: qidiruv + Claude tahlili, reja, DOCX/PDF; 6 soha, 11 holat; shablon dvigateli, kalkulyatorlar, PWA, CI.
