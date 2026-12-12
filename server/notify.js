// Bildirishnomalar markazi va Telegram (v4.13).
// Har bir xat (server/mail.js sendMail) shu yerga ham keladi: oluvchi saytda ro‘yxatdan o‘tgan bo‘lsa — saytdagi 🔔 ro‘yxatiga yoziladi
// va Telegram ulangan bo‘lsa — botdan qisqa xabar boradi. Xat yoqilmagan (SMTP yo‘q) bo‘lsa ham bildirishnoma ishlaydi.
// Saqlanadi: xat turi, uning o‘zgaruvchilari (raqam, summa, hujjat nomi) va saytdagi yo‘l — ish matni emas. 90 kundan keyin o‘chiriladi.
// Telegram’ga faqat sarlavha va havola boradi (xat matni yo‘q); bazada faqat chat_id saqlanadi.
import { q, one, tx, dbEnabled } from "./db.js";
import { renderMail } from "./mail.js";
import { issueToken, takeToken } from "./account.js";
import { ValidationError } from "./validate.js";
import { audit } from "./billing.js";

const err = (key, status = 400) => Object.assign(new ValidationError(key), { status });
// Saytda ko‘rsatiladigan turlar (kirish havolasi, parol tiklash, qurilma xati — faqat e-pochtada qoladi)
export const INAPP = new Set(["message", "approval", "approvalOk", "approvalNo", "reviewDone", "invoice", "invoiceClaim", "invoicePaid", "invoiceReject", "digest", "renew", "paid"]);
const pathOf = link => { try { const u = new URL(link, "http://x"); return (u.pathname + u.search + u.hash).slice(0, 300); } catch { return "/"; } };
const cleanVars = v => Object.fromEntries(Object.entries(v || {}).slice(0, 12).map(([k, x]) => [String(k).slice(0, 20), String(x ?? "").slice(0, 300)]));

// ---------- Telegram ----------
let tgBox = null;
export const useTestTelegram = box => { tgBox = box; };                               // testlar: xabarlar massivga
const tgToken = () => (process.env.TELEGRAM_BOT_TOKEN || "").trim();
/** Bot nomi: TELEGRAM_BOT_USERNAME yoki TELEGRAM_BOT_URL (https://t.me/nom) dan. */
export function botUsername(){
  const u = (process.env.TELEGRAM_BOT_USERNAME || "").trim().replace(/^@/, "");
  if (/^[A-Za-z0-9_]{5,32}$/.test(u)) return u;
  const m = /^https:\/\/t\.me\/([A-Za-z0-9_]{5,32})\/?$/.exec((process.env.TELEGRAM_BOT_URL || "").trim());
  return m ? m[1] : null;
}
export const telegramReady = () => !!(botUsername() && (tgToken() || tgBox));
async function tgSend(chatId, text){
  if (tgBox){ tgBox.push({ chatId: String(chatId), text }); return true; }
  if (!tgToken()) return false;
  try {
    const r = await fetch(`https://api.telegram.org/bot${tgToken()}/sendMessage`, { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: String(chatId), text, link_preview_options: { is_disabled: true } }), signal: AbortSignal.timeout(8000) });
    // Foydalanuvchi botni bloklagan yoki chat yo‘q — ulanish olib tashlanadi (keyingi xabarlar urinilmaydi)
    if (r.status === 403 || r.status === 400) await q("update users set tg_chat_id = null, tg_linked_at = null where tg_chat_id = $1", [String(chatId)]);
    return r.ok;
  } catch (e){ console.error("[telegram]", e?.name || "error"); return false; }      // token va matn logga yozilmaydi
}

/** sendMail dan: e-pochta egasi saytda bo‘lsa — bildirishnoma (+ Telegram). Xato xat oqimini to‘xtatmaydi. */
export async function record(email, kind, { lang = "uz", vars = {}, link } = {}){
  if (!INAPP.has(kind) || !dbEnabled() || !email) return;
  try {
    const u = await one("select id, tg_chat_id from users where lower(email) = lower($1)", [String(email)]);
    if (!u) return;
    const v = cleanVars(vars), path = pathOf(link);
    await q("insert into notifications(user_id, kind, vars, link) values ($1, $2, $3::jsonb, $4)", [u.id, kind, JSON.stringify(v), path]);
    if (u.tg_chat_id && link) await tgSend(u.tg_chat_id, `${titleOf(kind, lang, v)}\n${link}`);
  } catch (e){ console.error("[notify]", kind, e?.code || e?.name || "error"); }
}
export const titleOf = (kind, lang, vars) => renderMail(kind, lang, vars || {}, "").subject.replace(/ — HuquqYo‘l$/, "");

// ---------- API ----------
const ID = v => { const n = Number(v); return Number.isInteger(n) && n > 0 && n < 1e15 ? n : null; };
export const unreadCount = userId => one("select count(*)::int n from notifications where user_id = $1 and read_at is null", [userId]).then(r => r.n);
export async function listFor(userId, lang, limit = 20){
  const rows = (await q("select id, kind, vars, link, created_at, read_at from notifications where user_id = $1 order by created_at desc, id desc limit $2", [userId, Math.min(100, limit)])).rows;
  return rows.map(r => ({ id: Number(r.id), kind: r.kind, title: titleOf(r.kind, lang, r.vars), link: r.link, at: r.created_at, read: !!r.read_at }));
}
/** GET /api/notifications — {unread, items} ; ?faqat=son — faqat son (navbar). */
export async function getNotifications(req, res){
  res.set("Cache-Control", "private, no-store");
  const unread = await unreadCount(req.user.id);
  if (req.query.faqat === "son") return res.json({ unread });
  res.json({ unread, items: await listFor(req.user.id, req.lang, 20) });
}
/** POST /api/notifications/read {id?} — bittasi yoki hammasi o‘qilgan. */
export async function readNotifications(req, res){
  const id = req.body?.id == null ? null : ID(req.body.id);
  if (req.body?.id != null && !id) throw err("notFound", 404);
  const r = id ? await q("update notifications set read_at = coalesce(read_at, now()) where id = $1 and user_id = $2", [id, req.user.id])
    : await q("update notifications set read_at = now() where user_id = $1 and read_at is null", [req.user.id]);
  if (id && !r.rowCount) throw err("notFound", 404);
  res.json({ ok: true, unread: await unreadCount(req.user.id) });
}
/** Sahifa ochilganda: shu sahifaga olib boradigan bildirishnomalar o‘qilgan bo‘ladi (havola #qismi hisobga olinmaydi). */
export function markSeen(userId, url){
  if (!userId || !dbEnabled()) return;
  q("update notifications set read_at = now() where user_id = $1 and read_at is null and split_part(link, '#', 1) = $2", [userId, String(url).split("#")[0].slice(0, 300)]).catch(() => {});
}

// ---------- Telegram’ni ulash ----------
/** POST /api/telegram/link — bir martalik havola (15 daqiqa): https://t.me/<bot>?start=<kalit> */
export async function telegramLink(req, res){
  const bot = botUsername();
  if (!bot) throw err("tgOff", 503);
  const t = await issueToken("tg", { userId: req.user.id, hours: 0.25 });
  res.json({ ok: true, url: `https://t.me/${bot}?start=${t}`, minutes: 15 });
}
export async function telegramUnlink(req, res){
  await q("update users set tg_chat_id = null, tg_linked_at = null where id = $1", [req.user.id]);
  await audit(q, { userId: req.user.id, action: "telegram.unlink", target: `user:${req.user.id}`, ip: req.ip });
  res.json({ ok: true });
}
/** Bot jarayonidan: /start <kalit> → shu chatni foydalanuvchiga bog‘lash. Bitta chat — bitta hisob. */
export async function linkChat(token, chatId){
  if (!dbEnabled()) return { ok: false, reason: "off" };
  return tx(async run => {
    const t = await takeToken(run, "tg", token);
    if (!t?.user_id) return { ok: false, reason: "bad" };
    await run("update users set tg_chat_id = null, tg_linked_at = null where tg_chat_id = $1 and id <> $2", [String(chatId), t.user_id]);
    const u = (await run("update users set tg_chat_id = $2, tg_linked_at = now() where id = $1 returning name", [t.user_id, String(chatId)])).rows[0];
    await audit(run, { userId: t.user_id, action: "telegram.link", target: `user:${t.user_id}`, ip: null });
    return { ok: !!u, name: u?.name || "" };
  });
}
/** Bot: /stop — shu chatga xabar yuborish to‘xtatiladi. */
export async function unlinkChat(chatId){
  if (!dbEnabled()) return 0;
  return (await q("update users set tg_chat_id = null, tg_linked_at = null where tg_chat_id = $1", [String(chatId)])).rowCount;
}
