// PostgreSQL: hisoblar, obunalar, to‘lovlar, yuristlar va kelishuvlar (konsultatsiyalar).
// DATABASE_URL bo‘lmasa — sayt avvalgidek ishlaydi (fuqaro oqimi bazasiz), hisob funksiyalari 503 qaytaradi.
// Migratsiyalar ilova ishga tushganda avtomatik qo‘llanadi (schema_migrations jadvali bo‘yicha).
import pg from "pg";

const MIGRATIONS = [
  // 1 — asosiy jadvallar
  `create table users(
     id bigserial primary key,
     email text not null,
     phone text,
     name text not null,
     password_hash text not null,
     role text not null default 'citizen' check (role in ('citizen','lawyer','org','admin')),
     org_id bigint,
     failed_logins int not null default 0,
     locked_until timestamptz,
     last_login_at timestamptz,
     created_at timestamptz not null default now());
   create unique index users_email_uq on users (lower(email));

   create table organizations(
     id bigserial primary key,
     name text not null,
     kind text not null default 'korxona' check (kind in ('korxona','muassasa','firma','byuro','boshqa')),
     inn text,
     created_by bigint references users(id) on delete set null,
     created_at timestamptz not null default now());
   alter table users add constraint users_org_fk foreign key (org_id) references organizations(id) on delete set null;

   create table sessions(
     id text primary key,                       -- sha256(token): token faqat cookie da
     user_id bigint not null references users(id) on delete cascade,
     created_at timestamptz not null default now(),
     expires_at timestamptz not null,
     ip text, ua text);
   create index sessions_user on sessions(user_id);

   create table subscriptions(
     id bigserial primary key,
     user_id bigint not null references users(id) on delete cascade,
     org_id bigint references organizations(id) on delete set null,
     plan text not null check (plan in ('pro','firma','org')),
     status text not null check (status in ('trial','pending','active','cancelled','expired')),
     price bigint not null default 0,           -- oylik narx, so‘m
     started_at timestamptz not null default now(),
     ends_at timestamptz,
     created_at timestamptz not null default now());
   create index subscriptions_user on subscriptions(user_id);

   create table lawyer_profiles(
     id bigserial primary key,
     user_id bigint unique references users(id) on delete set null,
     status text not null default 'pending' check (status in ('pending','approved','rejected')),
     kind text not null default 'yurist' check (kind in ('advokat','yurist','firma','mediator')),
     name text not null, firm text, license text, region text, district text,
     phone text not null, email text,
     areas text[] not null default '{}', formats text[] not null default '{}', langs text[] not null default '{}',
     experience int not null default 0, price bigint not null default 0,
     headline text, about text,
     created_at timestamptz not null default now(),
     reviewed_at timestamptz, reviewed_by bigint references users(id) on delete set null, review_note text);

   create table consultations(
     id bigserial primary key,
     lawyer_id bigint not null references lawyer_profiles(id) on delete cascade,
     citizen_id bigint not null references users(id) on delete cascade,
     scenario text, domain text,
     format text not null default 'online' check (format in ('online','office')),
     message text not null,
     status text not null default 'requested' check (status in ('requested','offered','agreed','completed','declined','cancelled')),
     offer_price bigint, offer_note text, offer_at timestamptz,
     commission_pct numeric(5,2) not null default 10,
     created_at timestamptz not null default now(),
     updated_at timestamptz not null default now());
   create index consultations_lawyer on consultations(lawyer_id);
   create index consultations_citizen on consultations(citizen_id);

   create table payments(
     id bigserial primary key,
     user_id bigint references users(id) on delete set null,
     subscription_id bigint references subscriptions(id) on delete set null,
     consultation_id bigint references consultations(id) on delete set null,
     kind text not null check (kind in ('subscription','commission')),
     amount bigint not null check (amount >= 0),
     status text not null default 'pending' check (status in ('pending','paid','refunded','cancelled')),
     method text,
     note text,
     paid_at timestamptz,
     created_at timestamptz not null default now());
   create index payments_paid on payments(paid_at) where status = 'paid';

   create table lawyer_events(
     id bigserial primary key,
     lawyer_ref text not null,                  -- 'db:12' yoki namuna profil id si
     kind text not null check (kind in ('view','request')),
     domain text, scenario text,
     created_at timestamptz not null default now());
   create index lawyer_events_ref on lawyer_events(lawyer_ref, kind);`,
  // 2 — yurist profili (rasm, ta’lim, xizmatlar, aloqa) va Yurist Pro kabineti ma’lumotlari (hisobda saqlanadi)
  `alter table lawyer_profiles
     add column photo bytea, add column photo_type text, add column photo_at timestamptz,
     add column education text, add column achievements text, add column address text, add column hours text,
     add column telegram text, add column website text, add column license_issuer text,
     add column services jsonb not null default '[]'::jsonb,
     add column updated_at timestamptz not null default now();
   create table cabinet_data(
     user_id bigint primary key references users(id) on delete cascade,
     data jsonb not null,
     updated_at timestamptz not null default now());
   create index lawyer_events_day on lawyer_events(lawyer_ref, created_at);`,
  // 3 — moderator roli (yurist arizalari va rasm moderatsiyasi) va rasm tekshirilgan vaqt
  `alter table users drop constraint if exists users_role_check;
   alter table users add constraint users_role_check check (role in ('citizen','lawyer','org','moderator','admin'));
   alter table lawyer_profiles add column photo_reviewed_at timestamptz;`,
  // 4 — admin qo‘shadigan normativ hujjatlar (yurist yo‘nalishlari kutubxonasi)
  `create table practice_acts(
     id bigserial primary key,
     type text not null, title_uz text not null, title_ru text, num text, act_date date,
     url text not null unique, areas text[] not null,
     created_by bigint references users(id) on delete set null,
     created_at timestamptz not null default now());`,
  // 5 — onlayn to‘lov (Payme, Click), jamoalar, hisob xavfsizligi (e-pochta, 2FA), jurnal
  `alter table payments add column months int not null default 1 check (months between 1 and 36), add column refunded_at timestamptz;
   create index payments_user on payments(user_id);
   create table pay_tx(
     id bigserial primary key,
     provider text not null check (provider in ('payme','click')),
     ext_id text not null,
     paydoc_id text,                             -- Click: to‘lov hujjati raqami (qaytarish uchun)
     payment_id bigint not null references payments(id),
     amount bigint not null check (amount > 0),  -- so‘m
     state int not null check (state in (1, 2, -1, -2)),
     reason int,
     ext_time bigint not null, create_time bigint not null, perform_time bigint, cancel_time bigint,
     fiscal jsonb,
     unique (provider, ext_id));
   create index pay_tx_payment on pay_tx(payment_id);
   create unique index pay_tx_one_open on pay_tx(payment_id) where state = 1;     -- bitta buyurtma — bitta ochiq tranzaksiya
   create unique index pay_tx_one_paid on pay_tx(payment_id) where state = 2;     -- va bitta to‘langan tranzaksiya
   alter table subscriptions add column reminded_at timestamptz;

   alter table users add column org_role text check (org_role in ('owner','member')),
     add column email_verified_at timestamptz,
     add column totp_secret text, add column totp_enabled_at timestamptz, add column totp_last bigint not null default 0, add column totp_recovery text[] not null default '{}';
   update users u set org_role = 'owner' where org_id is not null;
   create index users_org on users(org_id) where org_id is not null;
   create table user_tokens(
     id text primary key,                        -- sha256(havola kaliti)
     kind text not null check (kind in ('verify','reset','invite')),
     user_id bigint references users(id) on delete cascade,
     data jsonb,
     created_at timestamptz not null default now(),
     expires_at timestamptz not null);
   create index user_tokens_user on user_tokens(user_id, kind);
   create table org_cabinet(
     org_id bigint primary key references organizations(id) on delete cascade,
     data jsonb not null, version int not null default 1,
     updated_by bigint references users(id) on delete set null,
     updated_at timestamptz not null default now());
   create table audit_log(
     id bigserial primary key,
     at timestamptz not null default now(),
     user_id bigint references users(id) on delete set null,
     action text not null, target text, data jsonb, ip text);
   create index audit_log_at on audit_log(at desc);`,
  // Fuqaro tanlagan yuristga ish paketi: reja va ariza ma’lumotlari (faqat rozilik bilan; qaytarib olinadi, rad/bekor qilinganda o‘chadi)
  `alter table consultations add column case_data jsonb, add column case_at timestamptz, add column case_withdrawn_at timestamptz;`,
  // Kompaniya ish joyi: «Kompaniya» tarifi, rekvizitlar, shartnomalar / muddatlar / xatlar / hujjatlar reestri (jamoa uchun umumiy)
  `alter table subscriptions drop constraint if exists subscriptions_plan_check;
   alter table subscriptions add constraint subscriptions_plan_check check (plan in ('pro','firma','org','biznes'));
   alter table organizations add column req jsonb not null default '{}'::jsonb, add column size text, add column digest_on date;
   alter table user_tokens drop constraint if exists user_tokens_kind_check;
   alter table user_tokens add constraint user_tokens_kind_check check (kind in ('verify','reset','invite','login'));
   create table org_records(
     id bigserial primary key,
     org_id bigint not null references organizations(id) on delete cascade,
     kind text not null check (kind in ('contract','deadline','letter','doc')),
     title text not null,
     party text, party_inn text, number text,
     amount numeric(18,2), currency text check (currency in ('UZS','USD','EUR','RUB')),
     start_date date, due_date date,
     remind_days int not null default 14 check (remind_days between 0 and 365),
     repeat text not null default 'none' check (repeat in ('none','month','quarter','year')),
     direction text check (direction in ('in','out')),
     category text,
     status text not null default 'active' check (status in ('active','done','cancelled')),
     assignee_id bigint references users(id) on delete set null,
     url text, note text,
     created_by bigint references users(id) on delete set null,
     created_at timestamptz not null default now(),
     updated_at timestamptz not null default now(),
     done_at timestamptz);
   create index org_records_org on org_records(org_id, kind, status, due_date);`,
  // Yurist baholari: faqat bajarilgan kelishuv uchun, bittadan
  `create table reviews(
     id bigserial primary key,
     consultation_id bigint not null unique references consultations(id) on delete cascade,
     lawyer_id bigint not null references lawyer_profiles(id) on delete cascade,
     citizen_id bigint references users(id) on delete set null,
     rating int not null check (rating between 1 and 5),
     text text, reply text, reply_at timestamptz,
     hidden boolean not null default false,
     created_at timestamptz not null default now());
   create index reviews_lawyer on reviews(lawyer_id, hidden);`,
  // v4.4: ishonchnomalar va litsenziyalar reestri; yangi qurilmadan kirish haqida xabar (brauzer izlari — faqat sha256)
  `alter table org_records drop constraint if exists org_records_kind_check;
   alter table org_records add constraint org_records_kind_check check (kind in ('contract','deadline','letter','doc','poa','license'));
   alter table users add column if not exists devices text[] not null default '{}';`,
  // v4.5: «Ish xonasi» — yurist va fuqaro xabarlari (faqat ikki ishtirokchi; yopilgan ishlarda 90 kundan keyin o‘chiriladi)
  `create table consultation_messages(
     id bigserial primary key,
     consultation_id bigint not null references consultations(id) on delete cascade,
     sender_id bigint references users(id) on delete set null,
     kind text not null default 'text' check (kind in ('text','update')),
     stage text, body text not null,
     created_at timestamptz not null default now(), read_at timestamptz);
   create index consultation_messages_c on consultation_messages(consultation_id, id);
   alter table consultations add column if not exists msg_notified_at timestamptz;`,
  // v4.6: E-IMZO imzolari (ish arizasi). pkcs7 — imzoning o‘zi (dalil); ish paketi o‘chirilganda imzolar ham o‘chiriladi
  `create table signatures(
     id bigserial primary key,
     code text not null unique,
     consultation_id bigint not null references consultations(id) on delete cascade,
     user_id bigint references users(id) on delete set null,
     doc_sha text not null, pkcs7 text not null,
     cn text not null, org text, title text, tin text, pinfl text, cert_serial text,
     valid_to timestamptz, signed_at timestamptz,
     status text not null default 'unverified' check (status in ('unverified','valid','invalid')),
     verify_note text, verified_at timestamptz,
     created_at timestamptz not null default now(),
     unique (consultation_id, user_id, doc_sha));
   create index signatures_c on signatures(consultation_id);`,
  // v4.7: kompaniya ichida shartnoma va hujjatlarni kelishish (navbat bilan yoki bir vaqtda)
  `create table approvals(
     id bigserial primary key,
     org_id bigint not null references organizations(id) on delete cascade,
     record_id bigint references org_records(id) on delete cascade,
     requested_by bigint references users(id) on delete set null,
     title text not null,
     mode text not null default 'seq' check (mode in ('seq','all')),
     status text not null default 'pending' check (status in ('pending','approved','rejected','cancelled')),
     note text, due_date date, snap_hash text not null,
     created_at timestamptz not null default now(), decided_at timestamptz, reminded_at timestamptz);
   create unique index approvals_one_pending on approvals(record_id) where status = 'pending';
   create index approvals_org on approvals(org_id, created_at desc);
   create table approval_steps(
     id bigserial primary key,
     approval_id bigint not null references approvals(id) on delete cascade,
     user_id bigint references users(id) on delete set null,
     pos int not null,
     decision text not null default 'pending' check (decision in ('pending','approved','rejected')),
     comment text, decided_at timestamptz);
   create index approval_steps_a on approval_steps(approval_id, pos);
   create table approval_events(
     id bigserial primary key,
     approval_id bigint not null references approvals(id) on delete cascade,
     user_id bigint references users(id) on delete set null,
     action text not null, comment text, at timestamptz not null default now());
   create index approval_events_a on approval_events(approval_id, at);`,
  // v4.8: «Hujjatni yurist ko‘rib chiqsin» — belgilangan narx va muddat (ish kunlari), xulosa
  `alter table lawyer_profiles add column review_price bigint, add column review_days int;
   alter table consultations add column kind text not null default 'consult' check (kind in ('consult','review')),
     add column review_days int, add column review_due date, add column review jsonb;`,
  // v4.13: bildirishnomalar markazi va Telegram (faqat chat_id)
  `create table notifications(
     id bigserial primary key,
     user_id bigint not null references users(id) on delete cascade,
     kind text not null, vars jsonb not null default '{}', link text not null default '/',
     created_at timestamptz not null default now(), read_at timestamptz);
   create index notifications_user on notifications(user_id, created_at desc);
   create index notifications_unread on notifications(user_id) where read_at is null;
   alter table users add column tg_chat_id text unique, add column tg_linked_at timestamptz;
   alter table user_tokens drop constraint if exists user_tokens_kind_check;
   alter table user_tokens add constraint user_tokens_kind_check check (kind in ('verify','reset','invite','login','tg'));`,
  // v4.14: shartnomalar arxivi — asl fayl (skaner / PDF) va qidiruv uchun matn; faqat shu tashkilot
  `create table org_files(
     id bigserial primary key,
     org_id bigint not null references organizations(id) on delete cascade,
     record_id bigint references org_records(id) on delete cascade,
     name text not null, mime text not null check (mime in ('application/pdf','image/jpeg','image/png')),
     size int not null check (size > 0), sha256 text not null, data bytea not null,
     text text, engine text, uploaded_by bigint references users(id) on delete set null,
     created_at timestamptz not null default now());
   create index org_files_record on org_files(record_id);
   create index org_files_org on org_files(org_id, created_at);`,
  // v4.9: yurist hisoblari — pul to‘g‘ridan-to‘g‘ri yuristga (rekvizitlar profilda, hisobda nusxasi)
  `alter table lawyer_profiles add column payout jsonb;
   create table invoices(
     id bigserial primary key,
     consultation_id bigint not null references consultations(id) on delete cascade,
     lawyer_user bigint references users(id) on delete set null,
     citizen_id bigint references users(id) on delete set null,
     number text not null, title text not null, items jsonb not null,
     amount bigint not null check (amount > 0), due_date date, note text, payout jsonb not null,
     status text not null default 'sent' check (status in ('sent','claimed','paid','cancelled')),
     method text check (method in ('payme','click','bank','cash')), claim_note text, reject_note text,
     claimed_at timestamptz, paid_at timestamptz, cancelled_at timestamptz,
     created_at timestamptz not null default now());
   create index invoices_c on invoices(consultation_id);`
];

let pool = null;
export const dbEnabled = () => !!pool;
export function initDb(url = process.env.DATABASE_URL){
  if (!url) return null;
  pool = new pg.Pool({ connectionString: url, max: Number(process.env.DB_POOL || 10),
    ssl: /sslmode=require/.test(url) || process.env.DB_SSL === "1" ? { rejectUnauthorized: process.env.DB_SSL_STRICT === "1" } : undefined });
  pool.on("error", e => console.error("[db]", e.message));
  return pool;
}
export async function closeDb(){ if (pool){ const p = pool; pool = null; await p.end(); } }

export async function q(text, params = []){
  if (!pool) throw Object.assign(new Error("db"), { status: 503, key: "dbOff" });
  return pool.query(text, params);
}
export const one = async (text, params) => (await q(text, params)).rows[0] || null;
export async function tx(fn){
  if (!pool) throw Object.assign(new Error("db"), { status: 503, key: "dbOff" });
  const c = await pool.connect();
  try { await c.query("begin"); const r = await fn((t, p) => c.query(t, p)); await c.query("commit"); return r; }
  catch (e){ await c.query("rollback").catch(() => {}); throw e; }
  finally { c.release(); }
}

// Migratsiyalar: bir nechta nusxa bir vaqtda ishga tushsa ham — advisory lock bilan bittasi bajaradi
export async function migrate(){
  if (!pool) return 0;
  return tx(async run => {
    await run("select pg_advisory_xact_lock(724501)");
    await run("create table if not exists schema_migrations(version int primary key, applied_at timestamptz not null default now())");
    const done = new Set((await run("select version from schema_migrations")).rows.map(r => r.version));
    let n = 0;
    for (let i = 0; i < MIGRATIONS.length; i++){
      if (done.has(i + 1)) continue;
      await run(MIGRATIONS[i]);
      await run("insert into schema_migrations(version) values ($1)", [i + 1]);
      n++;
    }
    return n;
  });
}
