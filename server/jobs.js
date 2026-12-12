// Davriy vazifalar (soatiga bir marta): muddati tugagan obunalar, eski sessiya va havolalar, to‘lanmagan buyurtmalar, eslatma xatlari.
// Bir nechta nusxa ishlasa ham advisory lock bilan faqat bittasi bajaradi.
import { tx, dbEnabled } from "./db.js";
import { TX_TTL } from "./billing.js";
import { sendMail, mailEnabled } from "./mail.js";
import { fmtDate } from "../public/i18n.js";
import { digestRows, groupDigest, todayISO } from "./company.js";
import { reverifyPending } from "./esign.js";

export async function runJobs(now = Date.now()){
  if (!dbEnabled()) return null;
  const remind = [], digest = [];
  const out = await tx(async run => {
    if (!(await run("select pg_try_advisory_xact_lock(724502) as ok")).rows[0].ok) return null;
    const n = async (sql, p = []) => (await run(sql, p)).rowCount;
    const r = {
      subs: await n("update subscriptions set status = 'expired' where status in ('active','trial') and ends_at is not null and ends_at <= now()"),
      sessions: await n("delete from sessions where expires_at <= now()"),
      tokens: await n("delete from user_tokens where expires_at <= now()"),
      tx: 0, orders: 0
    };
    for (const [p, ttl] of Object.entries(TX_TTL)) r.tx += await n("update pay_tx set state = -1, reason = 4, cancel_time = $2 where provider = $1 and state = 1 and ext_time < $3", [p, now, now - ttl]);
    // 14 kun to‘lanmagan obuna buyurtmasi yopiladi (komissiya va kelishuv narxi kutayotgan tashkilot buyurtmasi qoladi)
    r.orders = await n(`update payments p set status = 'cancelled' where status = 'pending' and kind = 'subscription' and amount > 0 and created_at < now() - interval '14 days'
      and not exists(select 1 from pay_tx t where t.payment_id = p.id and t.state = 1)`);
    await run("update subscriptions s set status = 'cancelled' where status = 'pending' and not exists(select 1 from payments p where p.subscription_id = s.id and p.status = 'pending')");
    if (mailEnabled() && process.env.PUBLIC_HOST){
      remind.push(...(await run(`update subscriptions s set reminded_at = now() from users u where u.id = s.user_id and s.status = 'active' and s.reminded_at is null
        and s.ends_at between now() and now() + interval '5 days' returning u.email, s.ends_at, s.plan`)).rows);
    }
    // Ish paketi (reja + ariza) yopilgan kelishuvlarda 90 kundan keyin o‘chiriladi (maxfiylik siyosatidagi va’da)
    r.cases = await n(`update consultations set case_data = null, review = null, case_withdrawn_at = now() where (case_data is not null or review is not null)
      and status in ('completed','declined','cancelled') and updated_at < now() - interval '90 days'`);
    // «Ish xonasi» xabarlari ham yopilgan ishlarda 90 kundan keyin o‘chiriladi
    r.messages = await n(`delete from consultation_messages m using consultations c where c.id = m.consultation_id
      and c.status in ('completed','declined','cancelled') and c.updated_at < now() - interval '90 days'`);
    // Arxiv: yuklanib, lekin yozuvga biriktirilmagan fayllar (forma saqlanmagan) 1 kundan keyin o‘chiriladi
    r.files = await n("delete from org_files where record_id is null and created_at < now() - interval '1 day'");
    // Bildirishnomalar 90 kundan keyin o‘chiriladi
    r.notifications = await n("delete from notifications where created_at < now() - interval '90 days'");
    // E-IMZO imzolari ish paketi bilan birga yo‘qoladi
    r.signatures = await n("delete from signatures s using consultations c where c.id = s.consultation_id and c.case_data is null");
    await run("delete from audit_log where at < now() - interval '3 years'");
    // Kompaniya: kunlik eslatma (ertalab 8 dan keyin, tashkilotga kuniga bir marta) — faqat sarlavha, kontragent va sana
    r.digest = 0;
    if (mailEnabled() && process.env.PUBLIC_HOST && new Date(now).getHours() >= 8){
      const rows = await digestRows(run, todayISO());
      digest.push(...groupDigest(rows));
      const orgs = [...new Set(rows.map(x => Number(x.org_id)))];
      if (orgs.length) r.digest = await n("update organizations set digest_on = $1::date where id = any($2::bigint[])", [todayISO(), orgs]);
    }
    return r;
  });
  for (const m of digest){
    const list = m.items.slice(0, 20).map(x => `${x.due_date.split("-").reverse().join(".")} — ${x.title}${x.party ? ` (${x.party})` : ""}`).join("; ") + (m.items.length > 20 ? " …" : "");
    await sendMail(m.to, "digest", { vars: { org: m.org, n: m.items.length, list }, link: `https://${process.env.PUBLIC_HOST}/kompaniya` });
  }
  if (out) out.reverified = await reverifyPending().catch(() => 0);
  for (const x of remind) await sendMail(x.email, "renew", { vars: { date: fmtDate(new Date(x.ends_at), "uz") }, link: `https://${process.env.PUBLIC_HOST}/tariflar` });
  return out;
}
let timer = null;
export function startJobs(){
  const go = () => runJobs().catch(e => console.error("[jobs]", e.message));
  setTimeout(go, 15_000).unref();
  timer = setInterval(go, 3600e3); timer.unref();
}
export const stopJobs = () => clearInterval(timer);
