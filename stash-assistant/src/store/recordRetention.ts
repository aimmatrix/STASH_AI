// Security run S3 (P2, keep less): a person's OWN record is bounded. store/retention.ts prunes shared data only; this prunes the record.
// RECORD_RETENTION=1 only (exactly '1'): unset, nothing here deletes or changes anything (runRecordRetention returns null at once), so
// replies and out/ are as before. The report (S3.0, retentionReport) runs with the switch off: it only counts.
//
//   S3.1 message text   the words of a message older than MESSAGE_TEXT_KEEP_DAYS are blanked ('' in place). SHAPE: the entry stays (id,
//                       time, kind, delivery) and only its words go. Undo and the automatic budget change's undo (brain/lastThing.ts) and
//                       two in-flight "did Stash answer?" checks (server/routes.ts, scheduler/scenarios.ts) compare the LENGTH of the inbox
//                       and outbox; delivery reports find a message by id or provider id; the large-payment note and weekly review read
//                       an old message's kind and time. Dropping entries would break all of those; blanking breaks none. Every reader of
//                       an old message's WORDS reads it inside a window far shorter than 30 days (topic 24 h, split and owe checks 24 h,
//                       a find offer, the last two turns). Also blanked: the rejected-reply log (guardLog) entries past the limit go.
//                       FAIL-SAFE: an entry whose time cannot be read is kept as it is; a message still waiting to go out (held,
//                       sending, queued) keeps its words.
//   S3.2 bank rows      rows dated more than BANK_ROW_KEEP_DAYS ago go, ONLY when every figure Stash works out (the plan, today's
//                       figures, each income and bill with its amount, cadence, next date, status and confidence, spending, questions)
//                       is identical without them. VERIFIED (16 Nov): the engine reads the WHOLE history with no window. A yearly bill
//                       needs its previous payment up to 380 days back to be found at all and up to about 760 days back to stay found
//                       until the next renewal (engine/recurring.ts, cadence.ts 'yearly' 350-380 days); termly pay reads 400 days
//                       (income.ts TERMLY_CYCLE_DAYS); freelance pay reads 6 calendar months; a bill's confidence reads all its
//                       sightings. No plain age limit keeps all of those, so: rows of a quarterly, termly or yearly bill or pay are always
//                       kept; if the figures still differ, every row of every bill and pay is kept and only everyday rows go; if they
//                       still differ, nothing goes (counted). The default stays above the 365 days a (re-)link fetches, so a pruned row
//                       is never fetched back. Remembered answers ("this payee is a one-off", with the row ids it was about) are
//                       knowledge and stay: emptying their row list would widen them to the whole payee (engine/analyse.ts).
//   S3.3 lapsed people  removed after LAPSED_DELETE_DAYS of silence when they are no longer a customer (lapsedVerdict below): every bank
//                       is revoked at the provider first, then removeUser; someone who sent STOP keeps their opt-out in the holding
//                       ledger (waitlist/holding.ts keepOptOut). Nothing is sent to them. One operator line per run, counts only.
//                       FAIL-SAFE: any doubt keeps the record and counts it under "kept, unsure".
//
// WHEN IT RUNS: the real-clock ticker (scheduler.ts tickAll) calls recordRetentionTick, which runs at most once every RECORD_RETENTION_EVERY_MS
// of wall time per store, at the EARLIER of the wall clock and the scheduler's clock (a simulator clock moved ahead never deletes early).
import type { Deps, IsoDay, Snapshot, Store, SubscriptionStatus, UserState } from '../types';
import { addDays, toLocalIsoDay } from '../clock';
import { timeZoneFor } from '../bank/countries';
import { recomputePlan } from '../brain/context';
import { trialPhase } from '../brain/trial';
import { accessOf, restartAllowed, subscriptionAccess } from '../billing/subscription';
import { BUYERS_FILE_DEFAULT, isFounder } from '../billing/founders';
import { PAY_TOKEN_TTL_MS, removeUser, tokenLive } from '../brain/identity';
import { banksOf, revokeRecord } from '../bank/banks';
import { keepOptOut } from '../waitlist/holding';
import { HIDDEN_REPLY_WINDOW_MS } from '../lock/privateMode';
import { withCurrency } from '../money';
import { readSideFile } from './sealedFile';

type Env = Record<string, string | undefined>;

// ---- the switch and the keeping times (owner question E1: confirm each) ----------------------------------------------------------------
export const RECORD_RETENTION_ENV = 'RECORD_RETENTION';
/** True only when RECORD_RETENTION is exactly '1'. */
export function recordRetentionOn(env: Env = process.env): boolean {
  return env[RECORD_RETENTION_ENV] === '1';
}
/** S3.1: the words of a message are kept this many days. MESSAGE_TEXT_KEEP_DAYS overrides it (a whole number, at least MIN). */
export const MESSAGE_TEXT_KEEP_DAYS = 30;
/** S3.2: bank rows are kept this many days. BANK_ROW_KEEP_DAYS overrides it (at least MIN: above the 365 days a link fetches). */
export const BANK_ROW_KEEP_DAYS = 400;
/** S3.3: a record that is no longer a customer is removed after this many days of silence. LAPSED_DELETE_DAYS overrides it. */
export const LAPSED_DELETE_DAYS = 90;
/** The smallest values an override may set. FAIL-SAFE: a smaller or unreadable value uses the default (it would delete more). */
export const MIN_KEEP_DAYS = { MESSAGE_TEXT_KEEP_DAYS: 2, BANK_ROW_KEEP_DAYS: 366, LAPSED_DELETE_DAYS: 30 } as const;
/** The ticker runs the record retention at most this often (wall time). */
export const RECORD_RETENTION_EVERY_MS = 24 * 60 * 60 * 1000;

const DAY_MS = 24 * 60 * 60 * 1000;

/** The keeping times in force: the defaults, or a valid override from the environment. */
export function keepDays(env: Env = process.env): { message: number; bank: number; lapsed: number } {
  const read = (name: keyof typeof MIN_KEEP_DAYS, fallback: number): number => {
    const raw = env[name]?.trim();
    if (!raw || !/^\d{1,5}$/.test(raw)) return fallback;
    const n = Number(raw);
    return n >= MIN_KEEP_DAYS[name] ? n : fallback;
  };
  return {
    message: read('MESSAGE_TEXT_KEEP_DAYS', MESSAGE_TEXT_KEEP_DAYS),
    bank: read('BANK_ROW_KEEP_DAYS', BANK_ROW_KEEP_DAYS),
    lapsed: read('LAPSED_DELETE_DAYS', LAPSED_DELETE_DAYS),
  };
}

const timeOf = (iso: unknown): number => (typeof iso === 'string' ? Date.parse(iso) : NaN);

// ---- S3.1: old message text -------------------------------------------------------------------------------------------------------------

/** Outbound messages that have not gone yet: their words are still needed to send them. */
const NOT_SENT_YET = new Set(['held', 'sending', 'queued']);

/** How many messages (in and out) have words older than the limit. Counting only. */
export function oldTextCount(state: UserState, now: Date, days: number): number {
  const cutoff = now.getTime() - days * DAY_MS;
  let n = 0;
  for (const m of state.inbox ?? []) { const t = timeOf(m.at); if (Number.isFinite(t) && t < cutoff && (m.text !== '' || m.media)) n += 1; }
  for (const m of state.outbox ?? []) {
    const t = timeOf(m.at);
    if (Number.isFinite(t) && t < cutoff && m.text !== '' && !NOT_SENT_YET.has(m.delivery?.status ?? '')) n += 1;
  }
  n += oldHeld(state, cutoff, now).length;
  if (oldSendFlow(state, cutoff)) n += 1;
  return n;
}

/**
 * Security audit (16 Nov, send money): a send flow keeps the details the person typed before the YES (sealed: the payee's name, sort code
 * and account number) until their next text, which drops it once it is older than 30 minutes (brain/sendMoneyTurn.ts SEND_FLOW_MS).
 * Someone who never texts again keeps it for ever. One older than the message limit can never be used again, so it goes with the old
 * message text. FAIL-SAFE: a flow whose time cannot be read is kept as it is.
 */
function oldSendFlow(state: UserState, cutoff: number): boolean {
  if (state.flow?.type !== 'send_money') return false;
  const t = timeOf(state.flow.at);
  return Number.isFinite(t) && t < cutoff;
}

/**
 * Audit 16 Nov: the private-mode hold (lock.privateHeld, S4.4) keeps a proactive message's words (figures, a payer's name) until the person's
 * next text, which releases only those inside HIDDEN_REPLY_WINDOW_MS and drops the rest. Someone who goes quiet keeps them for ever. These
 * are the held entries older than the limit AND past that window (the limit's floor of 2 days is always past it): never released again.
 * FAIL-SAFE: an entry whose time cannot be read is kept as it is.
 */
function oldHeld(state: UserState, cutoff: number, now: Date): NonNullable<NonNullable<UserState['lock']>['privateHeld']> {
  return (state.lock?.privateHeld ?? []).filter((h) => {
    const t = timeOf(h.at);
    return Number.isFinite(t) && t < cutoff && now.getTime() - t > HIDDEN_REPLY_WINDOW_MS;
  });
}

/**
 * S3.1: blanks the words of every message older than `days` (the entry, its id, time, kind and delivery stay), and drops rejected-reply log
 * entries older than that. Returns how many messages were blanked plus log entries dropped (0 = nothing changed).
 * FAIL-SAFE: an unreadable time keeps the entry as it is; a message not sent yet keeps its words.
 */
export function pruneMessageText(state: UserState, now: Date, days: number): number {
  const cutoff = now.getTime() - days * DAY_MS;
  if (!Number.isFinite(cutoff)) return 0;
  let n = 0;
  for (const m of state.inbox ?? []) {
    const t = timeOf(m.at);
    if (!Number.isFinite(t) || t >= cutoff) continue;
    if (m.text !== '' || m.media) { m.text = ''; delete m.media; n += 1; }
  }
  for (const m of state.outbox ?? []) {
    const t = timeOf(m.at);
    if (!Number.isFinite(t) || t >= cutoff || NOT_SENT_YET.has(m.delivery?.status ?? '')) continue;
    if (m.text !== '') { m.text = ''; n += 1; }
  }
  if (Array.isArray(state.guardLog)) {
    const kept = state.guardLog.filter((g) => { const t = timeOf(g.at); return !Number.isFinite(t) || t >= cutoff; });
    n += state.guardLog.length - kept.length;
    if (kept.length !== state.guardLog.length) state.guardLog = kept;
  }
  // Held private-mode messages past the limit (oldHeld): dropped exactly as the next text would drop them (lock/privateMode.ts takeHeld),
  // so the next reply is the same: a question one carried, marked asked when the hidden form went but never seen, goes back to the queue.
  const stale = oldHeld(state, cutoff, now);
  if (stale.length > 0 && state.lock?.privateHeld) {
    for (const h of stale) {
      if (!h.question) continue;
      for (const q of state.questions ?? []) if (q.status === 'asked' && q.askedAt === h.at) { q.status = 'queued'; delete q.askedAt; }
    }
    const left = state.lock.privateHeld.filter((h) => !stale.includes(h));
    if (left.length > 0) state.lock.privateHeld = left;
    else delete state.lock.privateHeld;
    n += stale.length;
  }
  if (oldSendFlow(state, cutoff)) { state.flow = undefined; n += 1; }
  // (Owner test, 21 Nov 2026, brain/shelf.ts: set-aside questions, a send's sealed details among them, go with the old message text.)
  if (state.shelf?.some((e) => timeOf(e.at) < cutoff)) {
    const left = state.shelf.filter((e) => !(timeOf(e.at) < cutoff));
    n += state.shelf.length - left.length;
    if (left.length) state.shelf = left;
    else delete state.shelf;
  }
  return n;
}

// ---- S3.2: old bank rows ----------------------------------------------------------------------------------------------------------------

const IS_DAY = /^\d{4}-\d{2}-\d{2}$/;
const LONG_CADENCES = new Set(['quarterly', 'termly', 'yearly']);

/** The rows dated before the limit (person's local day). FAIL-SAFE: a row whose day cannot be read, or that is still pending, is never one. */
function oldRows(state: UserState, now: Date, days: number): { cutoff: IsoDay; ids: Set<string> } {
  const today = toLocalIsoDay(now, timeZoneFor(state.profile));
  const cutoff = addDays(today, -days);
  const ids = new Set<string>();
  for (const t of state.txns ?? []) {
    if (typeof t.date !== 'string' || !IS_DAY.test(t.date) || !Number.isFinite(Date.parse(t.date)) || t.pending) continue;
    if (t.date < cutoff) ids.add(t.id);
  }
  return { cutoff, ids };
}

/** How many bank rows are older than the limit. Counting only. */
export function oldRowCount(state: UserState, now: Date, days: number): number {
  return oldRows(state, now, days).ids.size;
}

/** Every figure a reply can be made from, as one string: the same string means the same answers. Explanations and row ids are left out. */
function figuresOf(snap: Snapshot): string {
  const a = snap.analysis;
  const strip = <T extends object>(x: T): Omit<T, 'txnIds' | 'reasons'> => {
    const { txnIds: _i, reasons: _r, ...rest } = x as T & { txnIds?: unknown; reasons?: unknown };
    return rest as Omit<T, 'txnIds' | 'reasons'>;
  };
  return JSON.stringify({
    today: snap.today, plan: snap.plan, day: snap.day, usualWeek: snap.usualWeek,
    incomes: a.incomes.map(strip), obligations: a.obligations.map(strip), spending: a.spending, questions: a.questions,
  });
}

/** The figures for a copy of the record with only `keep` rows (nothing on the real record changes). */
function figuresWith(state: UserState, now: Date, drop: ReadonlySet<string> | null): { print: string; snap: Snapshot } {
  const copy = structuredClone(state);
  if (drop) copy.txns = copy.txns.filter((t) => !drop.has(t.id));
  const snap = withCurrency(copy.profile.currency ?? 'GBP', () => recomputePlan(copy, now).snapshot);
  return { print: figuresOf(snap), snap };
}

export interface RowPrune { removed: number; keptForFigures: number }

/**
 * S3.2: removes bank rows dated more than `days` ago when the figures are identical without them (see the header for the order tried).
 * Derived state that lists row ids is cleaned with them: the cached analysis, and an owe's "not this payment" list.
 */
export function pruneBankRows(state: UserState, now: Date, days: number): RowPrune {
  const { ids } = oldRows(state, now, days);
  if (ids.size === 0) return { removed: 0, keptForFigures: 0 };
  const base = figuresWith(state, now, null);
  const streams = [...base.snap.analysis.incomes, ...base.snap.analysis.obligations];
  const longIds = new Set(streams.filter((s) => LONG_CADENCES.has(s.cadence)).flatMap((s) => s.txnIds));
  const streamIds = new Set(streams.flatMap((s) => s.txnIds));
  let lastTried = -1;
  for (const keep of [longIds, streamIds]) {
    const drop = new Set([...ids].filter((id) => !keep.has(id)));
    if (drop.size === 0 || drop.size === lastTried) continue;
    lastTried = drop.size;
    if (figuresWith(state, now, drop).print !== base.print) continue;
    applyRowDrop(state, drop);
    return { removed: drop.size, keptForFigures: ids.size - drop.size };
  }
  return { removed: 0, keptForFigures: ids.size };
}

function applyRowDrop(state: UserState, drop: ReadonlySet<string>): void {
  state.txns = state.txns.filter((t) => !drop.has(t.id));
  const a = state.analysis;
  if (a) {
    a.txns = a.txns.filter((t) => !drop.has(t.id));
    for (const s of [...a.incomes, ...a.obligations]) s.txnIds = s.txnIds.filter((id) => !drop.has(id));
  }
  for (const o of state.owes ?? []) if (o.notTxnIds) o.notTxnIds = o.notTxnIds.filter((id) => !drop.has(id));
}

// ---- S3.3: lapsed people ------------------------------------------------------------------------------------------------------------

export type LapsedReason = 'free_week_ended' | 'subscription_ended' | 'stopped';
export type KeptWhy = 'recent' | 'paying' | 'free_week' | 'founder' | 'customer' | 'unsure';
export type Verdict = { lapsed: true; reason: LapsedReason } | { lapsed: false; why: KeptWhy };

const KNOWN_STATUSES = new Set<SubscriptionStatus>(['active', 'trialing', 'past_due', 'unpaid', 'canceled', 'incomplete', 'incomplete_expired']);
const keep = (why: KeptWhy): Verdict => ({ lapsed: false, why });

/** The last time the person texted (any app), or the sign-up time when they never did. null when a time cannot be read (= unsure). */
export function lastInboundMs(state: UserState): number | null {
  let last = -Infinity;
  for (const m of state.inbox ?? []) {
    const t = timeOf(m.at);
    if (!Number.isFinite(t)) return null;
    last = Math.max(last, t);
  }
  for (const at of [state.flags?.lastInboundAt, state.flags?.lastIMessageAt]) {
    if (at === undefined || at === null) continue;
    const t = timeOf(at);
    if (!Number.isFinite(t)) return null;
    last = Math.max(last, t);
  }
  if (last > -Infinity) return last;
  const joined = timeOf(state.profile?.joinedAt);
  return Number.isFinite(joined) ? joined : null;
}

/**
 * S3.3: is this record lapsed? Lapsed = no longer a customer for one of the three reasons, the reason itself older than the window, and
 * silent (no inbound text) for longer than `days`. FAIL-SAFE (give this weight): never a paying person (any access through a subscription),
 * never someone in their free week, never a founder, never anyone who texted within the window; an unreadable date, a billing state it
 * does not know, a payment in progress (an incomplete subscription, a live pay link), a paused or unpaid subscription, or a refund whose
 * subscription may still be live, all keep the record as 'unsure'.
 * Audit 16 Nov: `o.foundersUnreadable` (foundersUnreadable below, worked out once per run): a record that would be lapsed is kept as
 * 'unsure', because a founder cannot then be told apart from anyone else.
 */
export function lapsedVerdict(state: UserState, now: Date, days: number, env: Env = process.env, o: { foundersUnreadable?: boolean } = {}): Verdict {
  const v = verdictOf(state, now, days, env);
  return v.lapsed && o.foundersUnreadable ? keep('unsure') : v;
}

/**
 * Audit 16 Nov (FAIL-SAFE, a founder is never removed): the founders list is read from the buyers file (billing/founders.ts founderList),
 * and a file that cannot be read gives the last list read in this process, or NONE at all after a start. That happens for real when a
 * rekey stopped before its side files moved (the file is still sealed with the old STORE_KEY), or the file is damaged or not readable.
 * Every founder would then look like an ended free week. True when the file is there but cannot be read now, for the env given or
 * process.env (founderList is read with both). No file at all is "nobody from the waitlist yet", as founderList reads it.
 */
export function foundersUnreadable(env: Env = process.env): boolean {
  const envs = env === process.env ? [env] : [env, process.env as Env];
  for (const e of envs) {
    const file = e.EARLY_ACCESS_BUYERS_FILE?.trim() || BUYERS_FILE_DEFAULT;
    try {
      readSideFile(file, e);
    } catch (err) {
      if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') return true;
    }
  }
  return false;
}

function verdictOf(state: UserState, now: Date, days: number, env: Env): Verdict {
  try {
    const p = state.profile;
    const nowMs = now.getTime();
    const windowMs = days * DAY_MS;
    if (!p || !Number.isFinite(nowMs)) return keep('unsure');
    const last = lastInboundMs(state);
    if (last === null) return keep('unsure');
    if (nowMs - last <= windowMs) return keep('recent');
    if (isFounder(p)) return keep('founder');
    const sub = p.subscription;
    if (sub && !KNOWN_STATUSES.has(sub.status)) return keep('unsure');
    if (sub?.status === 'incomplete') return keep('unsure'); // a payment in progress
    if (p.payToken && tokenLive(p.payTokenAt, PAY_TOKEN_TTL_MS, now)) return keep('unsure'); // a pay link still open
    if (sub?.founderPause || sub?.bankPause) return keep('unsure'); // paused, not ended
    const access = accessOf(p, now, env);
    if (access.access) return keep(access.state === 'founder' ? 'founder' : 'paying');
    const phase = trialPhase(p, now);
    if (phase === 'trial' || phase === 'last_day' || phase === 'grace') return keep('free_week');
    if (phase === 'paid') return keep('paying');
    const older = (iso: unknown): boolean | null => { const t = timeOf(iso); return Number.isFinite(t) ? nowMs - t > windowMs : null; };

    if (p.stopped) {
      const o = older(p.stoppedAt);
      return o === null ? keep('unsure') : o ? { lapsed: true, reason: 'stopped' } : keep('recent');
    }
    if (sub) {
      const a = subscriptionAccess(p, now);
      if (a.state !== 'ended') return keep('unsure');
      if (sub.status === 'unpaid') return keep('unsure'); // Stripe still holds the subscription
      if (sub.refundedAt && !restartAllowed(sub)) return keep('unsure'); // the refund's cancel may have failed: the operator must look
      const o = older(sub.refundedAt ?? sub.currentPeriodEnd);
      return o === null ? keep('unsure') : o ? { lapsed: true, reason: 'subscription_ended' } : keep('recent');
    }
    if (p.paidAt) return keep('unsure'); // paid with no subscription record and not a founder: not a state this rule knows
    if (p.trialEndsAt === undefined) return keep('customer'); // no free-week clock (a demo persona, a country with no price yet)
    const o = older(p.trialEndsAt);
    if (o === null) return keep('unsure');
    if (phase !== 'ended') return keep('customer');
    return o ? { lapsed: true, reason: 'free_week_ended' } : keep('recent');
  } catch {
    return keep('unsure');
  }
}

// ---- the report (S3.0): counts only -----------------------------------------------------------------------------------------------------

export interface RetentionReport {
  people: number;
  peopleWithOldText: number;
  oldTextMessages: number;
  peopleWithOldBankRows: number;
  oldBankRows: number;
  lapsed: Record<LapsedReason, number>;
  kept: Record<KeptWhy, number>;
  days: { message: number; bank: number; lapsed: number };
  /** Audit 16 Nov: present (true) only when the founders list could not be read: nobody would be removed as lapsed (all counted unsure). */
  foundersUnreadable?: true;
}

/** S3.0: what a run WOULD remove, counted. Reads only; changes nothing; runs with the switch off. No name, number or id in it. */
export function retentionReport(users: readonly UserState[], now: Date, env: Env = process.env): RetentionReport {
  const days = keepDays(env);
  const r: RetentionReport = {
    people: 0, peopleWithOldText: 0, oldTextMessages: 0, peopleWithOldBankRows: 0, oldBankRows: 0,
    lapsed: { free_week_ended: 0, subscription_ended: 0, stopped: 0 },
    kept: { recent: 0, paying: 0, free_week: 0, founder: 0, customer: 0, unsure: 0 },
    days,
  };
  const foundersBad = foundersUnreadable(env);
  if (foundersBad) r.foundersUnreadable = true;
  for (const u of users) {
    r.people += 1;
    let text = 0;
    let rows = 0;
    try { text = oldTextCount(u, now, days.message); } catch { /* counted as none */ }
    try { rows = oldRowCount(u, now, days.bank); } catch { /* counted as none */ }
    if (text > 0) { r.peopleWithOldText += 1; r.oldTextMessages += text; }
    if (rows > 0) { r.peopleWithOldBankRows += 1; r.oldBankRows += rows; }
    const v = lapsedVerdict(u, now, days.lapsed, env, { foundersUnreadable: foundersBad });
    if (v.lapsed) r.lapsed[v.reason] += 1;
    else r.kept[v.why] += 1;
  }
  return r;
}

/** The report as plain lines (counts and the limits only). */
export function formatRetentionReport(r: RetentionReport): string {
  return [
    `Records: ${r.people}`,
    `Message text older than ${r.days.message} days: ${r.oldTextMessages} message(s) in ${r.peopleWithOldText} record(s)`,
    `Bank rows older than ${r.days.bank} days: ${r.oldBankRows} row(s) in ${r.peopleWithOldBankRows} record(s) (a row is only removed when every figure stays the same)`,
    `Lapsed after ${r.days.lapsed} days, would be removed: free week ended ${r.lapsed.free_week_ended}, subscription ended ${r.lapsed.subscription_ended}, stopped ${r.lapsed.stopped}`,
    `Kept: texted within the window ${r.kept.recent}, paying ${r.kept.paying}, in their free week ${r.kept.free_week}, founder ${r.kept.founder}, still a customer ${r.kept.customer}, kept, unsure ${r.kept.unsure}`,
    ...(r.foundersUnreadable ? ['The founders list (the early-access buyers file) could not be read, so nobody would be removed as lapsed: fix it first.'] : []),
  ].join('\n');
}

// ---- the run (RECORD_RETENTION=1) ---------------------------------------------------------------------------------------------------

export interface RetentionRun {
  textPruned: number;
  rowsRemoved: number;
  rowsKeptForFigures: number;
  removed: Record<LapsedReason, number>;
  keptUnsure: number;
  revokeFailed: number;
  failed: number;
}

/**
 * One record retention pass over every record. Null (and nothing touched) unless RECORD_RETENTION=1, or when `now` cannot be read.
 * Writes ONE operator line with counts. A person who texts while their bank is being revoked is kept (checked again after the wait).
 */
export async function runRecordRetention(deps: Pick<Deps, 'store' | 'library' | 'bank' | 'log'>, now: Date, env: Env = process.env): Promise<RetentionRun | null> {
  if (!recordRetentionOn(env) || !Number.isFinite(now.getTime())) return null;
  const days = keepDays(env);
  const run: RetentionRun = { textPruned: 0, rowsRemoved: 0, rowsKeptForFigures: 0, removed: { free_week_ended: 0, subscription_ended: 0, stopped: 0 }, keptUnsure: 0, revokeFailed: 0, failed: 0 };
  const foundersBad = foundersUnreadable(env); // once per run (audit 16 Nov): unreadable -> nobody is removed as lapsed
  for (const state of [...deps.store.list()]) {
    try {
      if (deps.store.get(state.profile.userId) !== state) continue; // removed or replaced meanwhile
      const text = pruneMessageText(state, now, days.message);
      const rows = pruneBankRows(state, now, days.bank);
      run.textPruned += text;
      run.rowsRemoved += rows.removed;
      run.rowsKeptForFigures += rows.keptForFigures;
      if (text > 0 || rows.removed > 0) deps.store.put(state);
      const v = lapsedVerdict(state, now, days.lapsed, env, { foundersUnreadable: foundersBad });
      if (!v.lapsed) { if (v.why === 'unsure') run.keptUnsure += 1; continue; }
      await removeLapsed(deps, state, now, days.lapsed, env, run, foundersBad);
    } catch {
      run.failed += 1;
    }
  }
  const removed = run.removed.free_week_ended + run.removed.subscription_ended + run.removed.stopped;
  deps.log?.(`record retention: ${run.textPruned} old message text(s) cleared, ${run.rowsRemoved} old bank row(s) removed (${run.rowsKeptForFigures} kept for figures), `
    + `${removed} lapsed record(s) removed (free week ${run.removed.free_week_ended}, subscription ${run.removed.subscription_ended}, stopped ${run.removed.stopped}), `
    + `${run.keptUnsure} kept unsure${foundersBad ? ' (the founders list could not be read, so nobody was removed as lapsed)' : ''}`
    + `${run.revokeFailed ? `, ${run.revokeFailed} bank revoke(s) failed: remove Stash at the provider by hand` : ''}${run.failed ? `, ${run.failed} record(s) skipped after an error` : ''}`);
  return run;
}

/** Ends every bank link at the provider (each on its own; a failure never stops the removal), then removes the record. Sends nothing. */
async function removeLapsed(deps: Pick<Deps, 'store' | 'library' | 'bank' | 'log'>, state: UserState, now: Date, days: number, env: Env, run: RetentionRun, foundersBad: boolean): Promise<void> {
  const userId = state.profile.userId;
  for (const bank of banksOf(state)) {
    if ((await revokeRecord(deps as Deps, userId, bank)) === 'failed') run.revokeFailed += 1;
  }
  // FAIL-SAFE: they may have texted (or been removed) while the provider was asked. Only the same record, still lapsed, goes.
  if (deps.store.get(userId) !== state) return;
  const again = lapsedVerdict(state, now, days, env, { foundersUnreadable: foundersBad });
  if (!again.lapsed) { if (again.why === 'unsure') run.keptUnsure += 1; return; }
  if (again.reason === 'stopped') keepOptOut(deps.store, state.profile.phone, new Date(timeOf(state.profile.stoppedAt)));
  removeUser(deps, userId);
  run.removed[again.reason] += 1;
}

// ---- the ticker's hook --------------------------------------------------------------------------------------------------------------------

const lastRunWall = new WeakMap<Store, number>();

/**
 * Called by the scheduler's tickAll about once a minute: runs runRecordRetention at most once every RECORD_RETENTION_EVERY_MS of wall time
 * for this store, at the earlier of `now` and the wall clock. Never throws (one failure line). Null when it did not run.
 */
export async function recordRetentionTick(deps: Pick<Deps, 'store' | 'library' | 'bank' | 'log'>, now: Date, env: Env = process.env, wallMs: number = Date.now()): Promise<RetentionRun | null> {
  if (!recordRetentionOn(env)) return null;
  const last = lastRunWall.get(deps.store);
  if (last !== undefined && wallMs - last < RECORD_RETENTION_EVERY_MS) return null;
  lastRunWall.set(deps.store, wallMs);
  const t = Math.min(now.getTime(), wallMs);
  if (!Number.isFinite(t)) return null;
  try {
    return await runRecordRetention(deps, new Date(t), env);
  } catch {
    deps.log?.('record retention: the run stopped after an error; it will be tried again tomorrow');
    return null;
  }
}
