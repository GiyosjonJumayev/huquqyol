// Kompaniya: shartnoma va hujjatlarni ichki kelishish (tasdiqlash) — «Kelishish» bo‘limi (/kompaniya?b=kelishuv).
// Tashabbuskor yozuvni 1–5 hamkasbiga yuboradi: navbat bilan (seq) yoki bir vaqtda (all). Har biri «Tasdiqlayman» yoki
// «Rad etaman» (sabab majburiy) deydi. Bitta rad — kelishuv to‘xtaydi; hammasi tasdiqlasa — «Tasdiqlangan».
// Yozuv kelishuv paytida tahrirlansa, qarorlar bekor bo‘lib, kelishuv qaytadan boshlanadi (kelishilgan nusxa = tasdiqlangan nusxa).
// Faqat shu tashkilot a’zolari ko‘radi. Muddatni foydalanuvchi kiritadi (ixtiyoriy) — tizim o‘ylab topmaydi.
import { createHash } from "node:crypto";
import { q, tx } from "./db.js";
import { clean, ValidationError } from "./validate.js";
import { audit } from "./billing.js";

const err = (key, status = 400, vars) => Object.assign(new ValidationError(key, vars), { status });
const fieldErr = (key, field, vars) => Object.assign(err(key, 400, vars), { field });
export const APPROVABLE = ["contract", "letter", "doc"];
export const MAX_APPROVERS = 5;
const SNAP = ["title", "party", "party_inn", "number", "amount", "currency", "start_date", "due_date", "url", "note"];
const snapshot = r => Object.fromEntries(SNAP.map(k => [k, r[k] == null ? null : String(r[k])]));
export const snapHash = r => createHash("sha256").update(JSON.stringify(snapshot(r))).digest("hex");

/** Yuborish shakli: a1..a5 (navbat tartibida), mode, note, due_date. */
export function vApproval(b, members, me){
  const ids = [];
  for (let i = 1; i <= MAX_APPROVERS; i++){
    const v = b?.[`a${i}`];
    if (v == null || v === "") continue;
    const id = Number(v);
    if (!members.includes(id)) throw fieldErr("apBadMember", `a${i}`);
    if (id === me) throw fieldErr("apSelf", `a${i}`);
    if (ids.includes(id)) throw fieldErr("apDup", `a${i}`);
    ids.push(id);
  }
  if (!ids.length) throw fieldErr("apNone", "a1");
  const due = String(b?.due_date ?? "").trim();
  if (due && !/^\d{4}-\d{2}-\d{2}$/.test(due)) throw fieldErr("date", "due_date", { label: "" });
  return { ids, mode: b?.mode === "all" ? "all" : "seq", note: clean(b?.note, 1000) || null, due: due || null };
}

/** Navbatdagi kutilayotgan qadam(lar): seq — eng kichik pos, all — hammasi. */
const waiting = (mode, steps) => {
  const pend = steps.filter(s => s.decision === "pending");
  return mode === "all" ? pend : pend.length ? [pend.reduce((a, b) => a.pos < b.pos ? a : b)] : [];
};

async function mailTo(ids, kind, vars, link){
  if (!ids.length || !link) return;
  const { sendMail } = await import("./mail.js");
  const rows = (await q("select email from users where id = any($1::bigint[])", [ids])).rows;
  for (const r of rows) sendMail(r.email, kind, { vars, link }).catch(() => {});
}
const linkOf = async req => { const { siteUrl } = await import("./mail.js"); const u = siteUrl(req); return u ? `${u}/kompaniya?b=kelishuv` : null; };

/** POST /api/company/records/:id/approval */
export async function startApproval(req, res, rec, members){
  if (!APPROVABLE.includes(rec.kind)) throw err("notFound", 404);
  if (rec.status !== "active") throw err("conflict", 409);
  const v = vApproval(req.body, members.map(m => m.id), req.user.id);
  const orgId = req.user.org_id;
  const out = await tx(async run => {
    await run("select id from org_records where id = $1 for update", [rec.id]);
    if ((await run("select 1 from approvals where record_id = $1 and status = 'pending'", [rec.id])).rowCount) throw err("apBusy", 409);
    const a = (await run(`insert into approvals(org_id, record_id, requested_by, mode, note, due_date, snap_hash, title)
      values ($1, $2, $3, $4, $5, $6, $7, $8) returning id`, [orgId, rec.id, req.user.id, v.mode, v.note, v.due, snapHash(rec), rec.title])).rows[0];
    for (const [i, uid] of v.ids.entries()) await run("insert into approval_steps(approval_id, user_id, pos) values ($1, $2, $3)", [a.id, uid, i + 1]);
    await run("insert into approval_events(approval_id, user_id, action, comment) values ($1, $2, 'start', $3)", [a.id, req.user.id, v.note]);
    await audit(run, { userId: req.user.id, action: "company.approval", target: `record:${rec.id}`, data: { org: orgId, kind: rec.kind, n: v.ids.length }, ip: req.ip });
    return Number(a.id);
  });
  await mailTo(v.mode === "all" ? v.ids : [v.ids[0]], "approval", { who: req.user.name, title: rec.title }, await linkOf(req));
  res.status(201).json({ ok: true, id: out, next: "/kompaniya?b=kelishuv&kimdan=men" });
}

/** POST /api/company/approvals/:id/:act — approve | reject | cancel | remind */
export async function actApproval(req, res){
  const act = req.params.act, orgId = req.user.org_id;
  if (!["approve", "reject", "cancel", "remind"].includes(act)) throw err("notFound", 404);
  const id = Number(req.params.id);
  if (!orgId || !Number.isSafeInteger(id)) throw err("notFound", 404);
  const comment = clean(req.body?.comment, 1000) || null;
  if (act === "reject" && !comment) throw fieldErr("apReason", "comment");
  let notify = [], kind = null;
  const out = await tx(async run => {
    const a = (await run("select * from approvals where id = $1 and org_id = $2 for update", [id, orgId])).rows[0];
    if (!a) throw err("notFound", 404);
    if (a.status !== "pending") throw err("apClosed", 409);
    const steps = (await run("select * from approval_steps where approval_id = $1 order by pos", [id])).rows.map(s => ({ ...s, user_id: Number(s.user_id) }));
    const owner = Number(a.requested_by) === req.user.id || req.user.org_role === "owner";
    if (act === "cancel" || act === "remind"){
      if (!owner) throw err("forbidden", 403);
      if (act === "cancel"){
        await run("update approvals set status = 'cancelled', decided_at = now() where id = $1", [id]);
      } else {
        // Eslatma: navbatdagilarga, 12 soatda ko‘pi bilan bir marta
        const r = await run("update approvals set reminded_at = now() where id = $1 and (reminded_at is null or reminded_at < now() - interval '12 hours') returning id", [id]);
        if (!r.rowCount) throw err("tooFast", 429);
        notify = waiting(a.mode, steps).map(s => s.user_id); kind = "approval";
      }
      await run("insert into approval_events(approval_id, user_id, action, comment) values ($1, $2, $3, $4)", [id, req.user.id, act, comment]);
      return { a, status: act === "cancel" ? "cancelled" : "pending" };
    }
    // Qaror: faqat navbatdagi kelishuvchi (seq) yoki o‘z qadami kutilayotgan a’zo (all)
    const mine = waiting(a.mode, steps).find(s => s.user_id === req.user.id);
    if (!mine) throw err(steps.some(s => s.user_id === req.user.id) ? "apNotYet" : "forbidden", 403);
    // Yozuv kelishuvdan keyin o‘zgargan bo‘lsa (boshqa yo‘l bilan) — eski nusxa tasdiqlanmaydi
    const rec = (await run(`select title, party, party_inn, number, amount, currency, to_char(start_date, 'YYYY-MM-DD') as start_date,
      to_char(due_date, 'YYYY-MM-DD') as due_date, url, note from org_records where id = $1`, [a.record_id])).rows[0];
    if (!rec || snapHash(rec) !== a.snap_hash) throw err("apChanged", 409);
    const decision = act === "approve" ? "approved" : "rejected";
    await run("update approval_steps set decision = $2, comment = $3, decided_at = now() where id = $1", [mine.id, decision, comment]);
    await run("insert into approval_events(approval_id, user_id, action, comment) values ($1, $2, $3, $4)", [id, req.user.id, act, comment]);
    mine.decision = decision;
    let status = "pending";
    if (decision === "rejected") status = "rejected";
    else if (steps.every(s => s.decision === "approved")) status = "approved";
    if (status !== "pending"){
      await run("update approvals set status = $2, decided_at = now() where id = $1", [id, status]);
      notify = [Number(a.requested_by)]; kind = status === "approved" ? "approvalOk" : "approvalNo";
    } else if (a.mode === "seq"){ notify = waiting(a.mode, steps).map(s => s.user_id); kind = "approval"; }
    await audit(run, { userId: req.user.id, action: `company.approval.${act}`, target: `record:${a.record_id}`, data: { org: orgId, status }, ip: req.ip });
    return { a, status };
  });
  if (kind) await mailTo(notify.filter(x => x !== req.user.id), kind,
    { who: req.user.name, title: out.a.title, reason: comment || "—" }, await linkOf(req));
  res.json({ ok: true, state: out.status });
}

/**
 * Yozuv tahrirlanganda (server/company.js updateRecord): kutilayotgan kelishuv qaytadan boshlanadi —
 * barcha qarorlar «kutilmoqda» ga qaytadi, nusxa izi yangilanadi. Qaytadan kim bilan gaplashish kerakligi qaytariladi.
 */
export async function restartOnEdit(run, recordId, userId, rec){
  const a = (await run("select id, mode, snap_hash from approvals where record_id = $1 and status = 'pending' for update", [recordId])).rows[0];
  if (!a || a.snap_hash === snapHash(rec)) return [];
  await run("update approval_steps set decision = 'pending', comment = null, decided_at = null where approval_id = $1", [a.id]);
  await run("update approvals set snap_hash = $2, title = $3 where id = $1", [a.id, snapHash(rec), rec.title]);
  await run("insert into approval_events(approval_id, user_id, action) values ($1, $2, 'restart')", [a.id, userId]);
  const steps = (await run("select id, user_id, pos, decision from approval_steps where approval_id = $1", [a.id])).rows.map(s => ({ ...s, user_id: Number(s.user_id) }));
  return waiting(a.mode, steps).map(s => s.user_id);
}
export const notifyRestart = async (req, ids, title) => mailTo(ids.filter(x => x !== req.user.id), "approval", { who: req.user.name, title }, await linkOf(req));

/** Bo‘lim uchun ro‘yxat: menga kutilayotganlar, men yuborganlar, hammasi (oxirgi 100). */
export async function approvalsOf(orgId, userId, view = "menga"){
  const p = [orgId], w = ["a.org_id = $1"];
  if (view === "men"){ p.push(userId); w.push(`a.requested_by = $${p.length}`); }
  else if (view !== "hammasi") w.push("a.status = 'pending'");
  const list = (await q(`select a.id, a.record_id, a.title, a.mode, a.status, a.note, to_char(a.due_date, 'YYYY-MM-DD') as due_date, a.created_at, a.decided_at, a.reminded_at,
      a.requested_by, u.name as requested_name, r.kind, r.party, r.amount, r.currency, r.number
    from approvals a left join users u on u.id = a.requested_by left join org_records r on r.id = a.record_id
    where ${w.join(" and ")} order by (a.status = 'pending') desc, a.created_at desc limit 100`, p)).rows;
  if (!list.length) return [];
  const ids = list.map(a => a.id);
  const steps = (await q(`select s.approval_id, s.user_id, s.pos, s.decision, s.comment, s.decided_at, u.name from approval_steps s left join users u on u.id = s.user_id
    where s.approval_id = any($1::bigint[]) order by s.pos`, [ids])).rows;
  const events = (await q(`select e.approval_id, e.user_id, e.action, e.comment, e.at, u.name from approval_events e left join users u on u.id = e.user_id
    where e.approval_id = any($1::bigint[]) order by e.at, e.id`, [ids])).rows;
  const out = list.map(a => {
    const st = steps.filter(s => s.approval_id === a.id).map(s => ({ ...s, user_id: Number(s.user_id) }));
    const now = a.status === "pending" ? waiting(a.mode, st).map(s => s.user_id) : [];
    return { ...a, id: Number(a.id), record_id: a.record_id == null ? null : Number(a.record_id), requested_by: Number(a.requested_by), steps: st,
      events: events.filter(e => e.approval_id === a.id), waitingFor: now, myTurn: now.includes(userId) };
  });
  return view === "menga" ? out.filter(a => a.myTurn) : out;
}
/** Navbar / panel uchun: mendan kutilayotgan kelishuvlar soni. */
export async function myTurnCount(orgId, userId){
  return (await approvalsOf(orgId, userId, "menga")).length;
}
/** Reestr qatorlari uchun: yozuv → oxirgi kelishuv holati. */
export async function approvalStates(orgId){
  const r = await q(`select distinct on (a.record_id) a.record_id, a.status, a.id,
      (select count(*) filter (where decision = 'approved') from approval_steps s where s.approval_id = a.id)::int as ok,
      (select count(*) from approval_steps s where s.approval_id = a.id)::int as n
    from approvals a where a.org_id = $1 and a.status <> 'cancelled' order by a.record_id, a.created_at desc`, [orgId]);
  return new Map(r.rows.map(x => [Number(x.record_id), { status: x.status, ok: x.ok, n: x.n, id: Number(x.id) }]));
}
