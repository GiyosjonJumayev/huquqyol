# E-IMZO: elektron raqamli imzo (v4.6)

Fuqaro va yurist ish arizasini (`/hisob/ish/:id`) o‘z ERI kaliti bilan imzolaydi. Har bir imzoning tekshirish kodi bor
(`/imzo/KOD`). Kod imzolangan PDF yoki Word faylining oxiriga yoziladi.

## Qanday ishlaydi
1. Brauzer `GET /api/esign/case/:id` so‘raydi. Server imzolanadigan matnni (manifest) qaytaradi. Unda faqat ish raqami,
   hujjat turi (`scenario/recipient`) va ariza mazmunining SHA-256 izi bor. Ariza matni E-IMZO dasturiga yuborilmaydi.
2. `public/esign.js` foydalanuvchi kompyuteridagi E-IMZO dasturi bilan WebSocket orqali ishlaydi. Manzil:
   `wss://127.0.0.1:64443/service/cryptapi` (https sahifa) yoki `ws://127.0.0.1:64646/service/cryptapi` (http sahifa).
   Chaqiruvlar: `version` → `apikey` → `pfx.list_all_certificates` (va `ftjc.list_all_keys`) → `load_key` → `pkcs7.create_pkcs7 [data64, keyId, "no"]`.
   Kalit paroli brauzerga kelmaydi: uni E-IMZO o‘z oynasida so‘raydi.
3. `POST /api/esign/case/:id {pkcs7}` qabul qilinganda server (`server/esign.js`, `server/pkcs7.js`) quyidagilarni tekshiradi:
   - imzolangan matn shu ishning **hozirgi** manifesti bilan bayt-bayt bir xil;
   - sertifikat muddati amalda;
   - `EIMZO_SERVER_URL` berilgan bo‘lsa, `POST /backend/pkcs7/verify/attached` orqali rasmiy tekshiruv o‘tadi.

## Holatlar
| Holat | Ma’nosi |
|---|---|
| `valid` — «Tasdiqlangan» | E-IMZO-SERVER imzo va sertifikatni tasdiqladi. |
| `unverified` — «Qabul qilingan» | Imzo shu hujjatga tegishli va kalit muddati amalda. Kriptografik tekshiruv bo‘lmagan: server ulanmagan yoki javob bermagan. Server ulangach, soatlik vazifa 7 kun ichidagilarni qayta tekshiradi. |
| `invalid` | Server rad etgan imzo saqlanmaydi. Holat faqat qayta tekshiruvda paydo bo‘lishi mumkin. |

Node.js O‘z DSt 1092 algoritmlarini bilmaydi. Shu sabab server E-IMZO-SERVER’siz imzoni «tasdiqlangan» deb ko‘rsatmaydi.

## Ishga tushirish (production)
1. Sayt domeni uchun E-IMZO API kalitini oling (E-IMZO operatori orqali; IP manzil uchun kalit berilmaydi).
   E-IMZO v6 domen kalitini o‘zi yuklaydi. Eski versiyalar uchun `.env` ga `EIMZO_KEYS=huquqyol.uz:KALIT` yozing.
2. E-IMZO-SERVER’ni ichki tarmoqda o‘rnating (operator bilan shartnoma kerak) va `EIMZO_SERVER_URL=http://127.0.0.1:8080` bering.
   `/backend/*` faqat serverdan chaqiriladi va tashqariga ochilmaydi.
3. CSP: `connect-src` da faqat `wss://127.0.0.1:64443` va `ws://127.0.0.1:64646` ruxsat etilgan (`server/security.js`).
4. Muhim: o‘rnatilgan E-IMZO-SERVER versiyasining `verify/attached` javob maydonlarini
   (`status`, `pkcs7Info.signers[].verified`, `certificateVerified`) haqiqiy kalit bilan tekshiring.

## Maxfiylik
- **Saqlanadi:**
  - PKCS#7 (dalil sifatida);
  - sertifikatdagi ism, tashkilot va lavozim;
  - STIR/JShShIR ning faqat oxirgi 4 belgisi.
- **Ochiq sahifa** (`/imzo/KOD`):
  - indekslanmaydi (`X-Robots-Tag: noindex`);
  - ariza matnini ko‘rsatmaydi.
- **O‘chirish:** ish ma’lumotlari o‘chirilganda (qaytarib olish, rad etish, bekor qilish, yopilgandan 90 kun o‘tib) imzolar ham o‘chiriladi.

## Huquqiy eslatma
Imzoning yuridik kuchi «Elektron raqamli imzo to‘g‘risida»gi qonun bilan tartibga solinadi. Sahifadagi matnlar va
«Qabul qilingan» holati qanday talqin qilinishini ishga tushirishdan oldin yurist ko‘rib chiqishi kerak.
