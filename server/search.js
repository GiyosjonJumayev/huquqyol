// Ctrl+K qidiruv (v4.12): bitta oynadan holat, qonun moddasi, sahifa va o‘z ishlaringizni topish.
// Ochiq qism: holatlar (BM25 + kalit so‘zlar — server/rag.js), normalar (lex.uz havolasi), shu rolga ruxsat etilgan sahifalar.
// Kirgan foydalanuvchiga — faqat o‘zi ishtirok etgan ishlar (fuqaro yoki yurist sifatida) va o‘z tashkiloti yozuvlari.
// Qidiruv so‘zi saqlanmaydi va logga yozilmaydi (shu sabab POST: URL proksi logiga tushadi).
import { kbFor } from "./kb.js";
import { retrieve } from "./rag.js";
import { PAGES, roleOf } from "./access.js";
import { normalize, toLatin } from "./text.js";
import { toCyrillic } from "../public/translit.js";
import { q as dbq, dbEnabled } from "./db.js";
import { SECTION } from "./company.js";

const L = (lang, uz, ru) => lang === "ru" ? ru : lang === "cyr" ? toCyrillic(uz) : uz;
const fold = s => toLatin(normalize(s)).replace(/[‘’'`ʻʼ]/g, "");
const MAX = { scenario: 5, norm: 4, page: 6, case: 5, record: 5 };

// Sahifalar: yo‘l, nom, qidiruv uchun qo‘shimcha so‘zlar (uz / ru)
const SITE = [
  ["/", "Ariza yozish — vaziyatni tasvirlash", "Написать заявление — описать ситуацию", "bosh ariza shikoyat murojaat главная жалоба обращение"],
  ["/yuristlar", "Yurist yoki advokat topish", "Найти юриста или адвоката", "katalog advokat юрист адвокат каталог"],
  ["/yuristlar?xizmat=tekshiruv", "Hujjatni yurist ko‘rib chiqsin (qat’iy narx)", "Проверка документа юристом (фикс. цена)", "tekshiruv xulosa проверка заключение"],
  ["/tariflar", "Tariflar va narxlar", "Тарифы и цены", "obuna pro narx подписка цена"],
  ["/imzo", "Elektron imzoni tekshirish (E-IMZO)", "Проверка электронной подписи (E-IMZO)", "eimzo eri kod imzo эцп подпись код"],
  ["/statistika", "Ochiq statistika", "Открытая статистика", "statistika raqamlar статистика"],
  ["/maxfiylik", "Maxfiylik siyosati", "Политика конфиденциальности", "shaxsiy ma’lumot maxfiylik персональные данные"],
  ["/oferta", "Ommaviy oferta", "Публичная оферта", "shartlar qaytarish условия возврат"],
  ["/hisob", "Hisobim: so‘rovlar va ishlar", "Мой аккаунт: запросы и дела", "kabinet so‘rov ish аккаунт запрос дело"],
  ["/hisob/tolovlar", "To‘lovlarim", "Мои платежи", "to‘lov chek платёж чек"],
  ["/bildirishnomalar", "Bildirishnomalar va Telegram", "Уведомления и Telegram", "xabar yangilik telegram bot уведомление новости"],
  ["/xavfsizlik", "Xavfsizlik: parol, 2FA, qurilmalar", "Безопасность: пароль, 2FA, устройства", "parol ikki bosqichli пароль двухэтапная"],
  ["/jamoa", "Jamoa", "Команда", "hamkasb taklif коллега приглашение"],
  ["/hisob/profil", "Yurist profilim (narx, rekvizitlar)", "Мой профиль юриста (цены, реквизиты)", "profil rasm rekvizit профиль фото реквизиты"],
  ["/kabinet", "Yurist Pro kabineti", "Кабинет Юрист Pro", "pro kabinet shablon vaqt hisob кабинет шаблон"],
  ["/kompaniya", "Kompaniya: shartnomalar va muddatlar", "Компания: договоры и сроки", "shartnoma muddat xat договор срок письмо"],
  ["/kompaniya?b=kelishuv", "Kompaniya: kelishish (tasdiqlash)", "Компания: согласование", "kelishuv tasdiq согласование"],
  ["/admin", "Boshqaruv paneli", "Панель управления", "admin moderator админ"]
];
const allowed = (path, role) => PAGES.find(p => p.path === path.split("?")[0])?.roles.includes(role);
const hit = (q, ...texts) => { const t = fold(texts.join(" ")); return q.every(w => t.includes(w)); };

/** POST /api/search {q} — {items:[{kind, title, sub?, href, ext?}]}; bo‘sh so‘rov — asosiy sahifalar va oxirgi ishlar. */
export async function search({ q: raw, lang = "uz", user = null }){
  const text = String(raw ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").trim().slice(0, 100);
  const words = fold(text).split(/\s+/).filter(w => w.length >= 2).slice(0, 8);
  const role = roleOf(user), kb = kbFor(lang === "ru" ? "ru" : "uz"), out = [];
  const cy = s => lang === "cyr" ? toCyrillic(String(s ?? "")) : String(s ?? "");

  // Sahifalar (faqat shu rolga ochiqlari)
  // Bo‘sh so‘rovda kirgan foydalanuvchining o‘z bo‘limlari birinchi
  const OWN = ["/hisob", "/kompaniya", "/kabinet", "/admin"];
  const site = role === "guest" || words.length ? SITE : [...SITE.filter(([p]) => OWN.includes(p)), ...SITE.filter(([p]) => !OWN.includes(p))];
  const pages = site.filter(([p]) => allowed(p, role))
    .filter(([, uz, ru, kw]) => !words.length || hit(words, uz, ru, kw))
    .slice(0, words.length ? MAX.page : 6)
    .map(([href, uz, ru]) => ({ kind: "page", title: L(lang, uz, ru), href }));

  if (words.length){
    // Holatlar: kalit so‘z / BM25 reytingi + nom bo‘yicha to‘g‘ridan-to‘g‘ri moslik
    const r = retrieve(text + (/[Ѐ-ӿ]/.test(text) ? " " + toLatin(text) : ""));
    const byTitle = kb.SCENARIOS.filter(s => hit(words, s.title, s.card || ""));
    const ranked = r.ranked.filter(x => x.keywordHits > 0 || x.score >= 3).map(x => kb.SCENARIO_BY_ID[x.id]).filter(Boolean);
    for (const s of [...new Map([...ranked, ...byTitle].map(s => [s.id, s])).values()].slice(0, MAX.scenario))
      out.push({ kind: "scenario", title: cy(s.title), sub: cy(s.card || s.short || ""), href: `/?holat=${s.id}` });
    // Normalar: «333-modda» / «ст. 333» — modda raqami bo‘yicha; aks holda matn bo‘yicha (faqat haqiqiy moslik)
    const art = normalize(text).match(/(\d{1,4})\s*-?\s*(?:modda|moddasi|статья|статьи|ст(?![а-я]))|(?:статья|ст\.?|st\.?|modda)\s*(\d{1,4})/);
    const num = art && (art[1] || art[2]);
    const norms = num ? kb.NORMS.filter(n => new RegExp(`(^|\\D)${num}(\\D|$)`).test(n.article || ""))
      : r.norms.filter(n => n.score > 0).map(n => kb.NORM_BY_ID[n.id]).filter(Boolean);
    for (const n of norms.slice(0, MAX.norm))
      out.push({ kind: "norm", title: cy(`${n.article ? n.article + " — " : ""}${n.title}`), sub: cy(n.lawName || ""), href: n.lawUrl || "https://lex.uz", ext: true });
  }
  out.push(...pages);

  // Kirgan foydalanuvchining o‘z ma’lumotlari
  if (user && dbEnabled()){
    const like = words.length ? `%${text.replace(/[%_\\]/g, "\\$&")}%` : null;
    if (["citizen", "lawyer", "org"].includes(role)){
      const rows = (await dbq(`select c.id, c.scenario, c.status, c.created_at, p.name as lawyer_name, u.name as citizen_name, (c.citizen_id = $1) as mine
        from consultations c join lawyer_profiles p on p.id = c.lawyer_id join users u on u.id = c.citizen_id
        where (c.citizen_id = $1 or p.user_id = $1) order by c.updated_at desc nulls last, c.created_at desc limit 200`, [user.id])).rows;
      const found = rows.map(c => {
        const sc = c.scenario && kb.SCENARIO_BY_ID[c.scenario], who = c.mine ? c.lawyer_name : c.citizen_name;
        return { c, title: cy(`${L(lang, "Ish", "Дело")} №${c.id}${sc ? ` — ${sc.title}` : ""}`), sub: who };
      }).filter(x => !words.length || hit(words, x.title, x.sub, String(x.c.id)) || (/^\d+$/.test(text) && String(x.c.id) === text));
      out.push(...found.slice(0, words.length ? MAX.case : 3).map(x => ({ kind: "case", title: x.title, sub: x.sub, href: `/hisob/ish/${x.c.id}` })));
    }
    if (role === "org" && user.org_id && like){
      const recs = (await dbq(`select id, kind, title, party, number from org_records where org_id = $1
        and (title ilike $2 or party ilike $2 or number ilike $2 or exists (select 1 from org_files f where f.record_id = org_records.id and f.text ilike $2))
        order by updated_at desc limit $3`, [user.org_id, like, MAX.record])).rows;
      out.push(...recs.map(x => ({ kind: "record", title: x.title, sub: [x.party, x.number].filter(Boolean).join(" · "),
        href: `/kompaniya?b=${SECTION[x.kind] || "umumiy"}&holat=all&q=${encodeURIComponent(x.title)}` })));
    }
  }
  return { items: out.slice(0, 20) };
}
