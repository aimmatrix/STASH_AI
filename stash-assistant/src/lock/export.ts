// Security run S6.1: "export my data". DATA_VIEW_ENABLED=1 only (and the check itself needs PASSKEY_ENABLED=1: with it unset no verify
// link is ever made, so no export can be had: FAIL-SAFE, never an export without the check).
//
//   "export my data" (brain/dataTurn.ts) -> a risky action (lock/risky.ts 'export'): the reply is one line and a /verify link
//   the check passes on the page         -> server/verifyRoutes.ts calls deliverExport: the person's record as ONE JSON download, in the
//                                           result response only (never stored, never sent in chat, never logged), and the S6.4 notice
//
// What is in it is an ALLOW-list (buildExport): each field is copied by name, so a field added to the record later is left out until
// someone decides it belongs. FAIL-SAFE (showing data): a field not named here is not exported. Never in it: the bank credential (sealed
// or not), any token or link token, passkey data, internal ids, hashes, a reveal link's sealed answer, a held private-mode message, Stripe
// ids. After it is built, every string is scrubbed once more of every such value the record holds and of every Stash link, so a token
// that found its way into a message text (a split link, a verify link Stash sent) is never handed over either.
//
// EXPORTS_PER_DAY: counted per person over the last 24 hours, at the ask (dataTurn.ts) and again at delivery (two links made earlier
// cannot both be used past the limit).
import { styleLines } from '../brain/replyStyle';
import type { Deps, IsoTime, UserState } from '../types';
import { banksOf } from '../bank/banks';
import { timeZoneFor } from '../bank/countries';
import { toLocalIsoDay } from '../clock';
import { passkeyOn } from './config';
import * as copy from '../copy/security';

type Env = Record<string, string | undefined>;

/** DATA_VIEW_ENABLED: on only when exactly '1'. Off, "what data do you have" and "export my data" are read as before. */
export function dataViewOn(env: Env = process.env): boolean {
  return env.DATA_VIEW_ENABLED === '1';
}

/** The most exports one person can have in 24 hours. */
export const EXPORTS_PER_DAY = 2;
const EXPORT_WINDOW_MS = 24 * 60 * 60 * 1000;
/** What a token, a Stash link or another scrubbed value becomes in the file. */
export const EXPORT_REMOVED = '[removed]';
/** A scrubbed value must be at least this long (shorter ones would cut ordinary words). */
const SCRUB_MIN = 6;

const recent = (at: string, now: Date): boolean => {
  const t = Date.parse(at);
  return Number.isFinite(t) && now.getTime() - t >= 0 && now.getTime() - t < EXPORT_WINDOW_MS;
};

/** The exports handed over in the last 24 hours. */
export function exportsToday(state: UserState, now: Date): number {
  return (state.lock?.exportsAt ?? []).filter((a) => recent(a, now)).length;
}

/** May another export be had now? */
export function exportAllowed(state: UserState, now: Date): boolean {
  return exportsToday(state, now) < EXPORTS_PER_DAY;
}

const pounds = (minor: number | undefined | null): number | undefined => (typeof minor === 'number' && Number.isFinite(minor) ? minor / 100 : undefined);

/** Drops undefined values (so the file holds only what is there). */
function compact<T extends Record<string, unknown>>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}

/** Every value in the record that must never be in the file: tokens, credentials, passkey data, ids, hashes, sealed and held texts. */
export function secretsOf(state: UserState): string[] {
  const out: (string | undefined)[] = [
    state.profile.userId, state.profile.payToken, state.profile.billingToken,
    state.profile.subscription?.customerId, state.profile.subscription?.subscriptionId, state.profile.subscription?.lastInvoiceId,
    ...(state.profile.subscription?.paymentIds ?? []), ...(state.profile.endedSubscriptionIds ?? []),
    state.onboarding?.linkToken, ...Object.values(state.onboarding?.linkMeta ?? {}),
    state.addBank?.token, ...Object.values(state.addBank?.meta ?? {}),
    ...(state.removedBanks ?? []).flatMap((r) => [r.id, ...r.accountIds]),
    ...(state.splits ?? []).flatMap((s) => [s.id, s.token, s.spendTxnId, ...s.people.flatMap((p) => [p.ref, p.paidTxnId])]),
    ...(state.verifyLinks ?? []).flatMap((l) => [l.token, ...Object.values(l.payload ?? {})]),
    ...(state.exportLinks ?? []).map((l) => l.token), // hardening R6: the export page's own links
    state.passkey?.userHandle, state.passkey?.challenge?.value, state.passkey?.challenge?.token,
    ...(state.passkey?.creds ?? []).flatMap((c) => [c.id, c.publicKey]),
    state.payeeChange?.id, state.payeeChange?.base,
    ...(state.lock?.privateHeld ?? []).flatMap((h) => [h.open, h.locked]),
    // Send money (security audit 16 Nov): the sealed payees and send draft, and Plaid's payment ids (the recipient ids are inside the seals:
    // buildExport adds the ones it opens).
    ...(state.sendPayees ?? []).flatMap((p) => [p.id, p.sealed]),
    state.flow?.type === 'send_money' ? state.flow.sealed : undefined,
    ...(state.sends ?? []).flatMap((s) => [s.id, s.paymentId]),
    // Pay requests (group links, 23 Nov 2026): each request's id, page token and reference, and the pay profile's token.
    ...(state.requests ?? []).flatMap((r) => [r.id, r.token, r.ref]),
    state.payProfile?.token,
  ];
  for (const b of banksOf(state)) {
    out.push(b.credential, b.relinkToken, b.id, b.payeeOffer?.sealed, ...Object.values(b.relinkMeta ?? {}), ...b.accounts.map((a) => a.id));
  }
  return [...new Set(out.filter((v): v is string => typeof v === 'string' && v.length >= SCRUB_MIN))]
    .sort((a, b) => b.length - a.length); // longest first, so a value inside another is not left half-scrubbed
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A Stash link with a token in it (any host: a demo or an old address too). */
const TOKEN_LINK_RE = /https?:\/\/[^\s"'<>]+\/(?:verify|link|pay|billing|s|protect|export)\/[A-Za-z0-9_-]{6,}[^\s"'<>]*/g;
/** Send money: a Plaid page (a payment's approval link is one): never handed over, wherever it found its way in. */
const PLAID_LINK_RE = /https?:\/\/(?:[A-Za-z0-9-]+\.)*plaid\.com(?:[/?#][^\s"'<>]*)?/gi;

function scrubber(state: UserState, baseUrl: string | undefined, extra: readonly string[] = []): (s: string) => string {
  const secrets = [...new Set([...secretsOf(state), ...extra.filter((v) => v.length >= SCRUB_MIN)])].sort((a, b) => b.length - a.length);
  const base = baseUrl ? baseUrl.replace(/\/+$/, '') : '';
  const baseRe = base ? new RegExp(`${escapeRe(base)}(?:/[^\\s"'<>]*)?`, 'g') : null;
  return (s: string) => {
    let t = s.replace(TOKEN_LINK_RE, EXPORT_REMOVED).replace(PLAID_LINK_RE, EXPORT_REMOVED);
    if (baseRe) t = t.replace(baseRe, EXPORT_REMOVED);
    for (const v of secrets) if (t.includes(v)) t = t.split(v).join(EXPORT_REMOVED);
    return t;
  };
}

function scrubDeep(v: unknown, scrub: (s: string) => string): unknown {
  if (typeof v === 'string') return scrub(v);
  if (Array.isArray(v)) return v.map((x) => scrubDeep(x, scrub));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, scrubDeep(x, scrub)]));
  return v;
}

/**
 * The person's record as it is handed over: an allow-list of fields, then scrubbed. Amounts are in their currency's main unit
 * (pounds, naira), as the person reads them.
 */
export function buildExport(state: UserState, o: { now: Date; baseUrl?: string; open?: (sealed: string) => string | null }): Record<string, unknown> {
  const p = state.profile;
  const currency = p.currency ?? 'GBP';
  const payees = sendPayeesOf(state, o.open);
  const messages = [
    ...state.inbox.map((m) => ({ at: m.at, from: 'you', text: m.text })),
    ...state.outbox.map((m) => ({ at: m.at, from: 'stash', text: m.text })),
  ].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  const file: Record<string, unknown> = {
    about: 'Your data from Stash. Amounts are in your own currency.',
    exportedAt: o.now.toISOString(),
    profile: compact({
      name: p.name, phone: p.phone, email: p.email, country: p.country, currency, timeZone: p.tz, joinedAt: p.joinedAt,
      // HOME_COUNTRY_ENABLED: the country they told Stash they live in (ISO code) and when. Absent until they say, so a file is as before.
      livesIn: p.homeCountry, livesInSetAt: p.homeCountryAt,
      // And the time zone they picked inside it (countries with several zones), kept to send messages at the right local time.
      chosenTimeZone: p.homeTz, chosenTimeZoneSetAt: p.homeTzAt,
      consentAt: p.consentAt, dailyReminders: p.dailyReminders, paused: p.paused, stopped: p.stopped, trialEndsAt: p.trialEndsAt, paidAt: p.paidAt,
      subscription: p.subscription ? compact({ status: p.subscription.status, currentPeriodEnd: p.subscription.currentPeriodEnd, cancelAtPeriodEnd: p.subscription.cancelAtPeriodEnd }) : undefined,
      privateModeSince: state.lock?.privateSince,
      faceIdAdded: state.passkey ? state.passkey.creds.length > 0 : undefined,
    }),
    messages,
    payments: state.txns.map((t) => compact({
      date: t.date, amount: pounds(t.amount), description: t.description, counterparty: t.counterparty, category: t.category,
      kind: t.type === 'cash_manual' ? 'logged by you' : 'bank', pending: t.pending,
    })),
    banks: banksOf(state).map((b) => compact({
      provider: b.provider, bank: b.institution ?? (b === state.bank ? state.onboarding?.institution : undefined), linkedAt: b.linkedAt,
      working: b.status === 'ok', lastRead: b.lastSyncAt,
      accounts: b.accounts.map((a) => compact({ name: a.name, type: a.type, balance: pounds(a.balance ?? undefined), currency: a.currency })),
    })),
    goals: state.goals.map((g) => compact({
      name: g.name, target: pounds(g.target), saved: pounds(g.saved), byDay: g.targetDate, weekly: pounds(g.weeklyContribution), status: g.status, createdAt: g.createdAt,
    })),
    plan: state.plan ? compact({ weekStart: state.plan.weekStart, weekEnd: state.plan.weekEnd, budget: pounds(state.plan.budget), income: pounds(state.plan.incomeWeekly), bills: pounds(state.plan.obligationsWeekly), goals: pounds(state.plan.goalsWeekly) }) : undefined,
    categoryPlan: state.categoryPlan ? { status: state.categoryPlan.status, weekly: state.categoryPlan.targets.map((t) => ({ category: t.category, amount: pounds(t.weeklyMinor) })) } : undefined,
    remembered: [
      ...(state.memories ?? []).map((m) => compact({ what: m.label, kind: m.kind, day: m.day, endDay: m.endDay, at: m.at, status: m.status })),
      ...(state.knowledge ?? []).map((k) => compact({ what: k.value ? `${k.key}: ${k.value}` : k.key, kind: k.kind, at: k.at, status: k.status })),
    ],
    // Quality push (17 Nov 2026): how they asked Stash to reply ("more detail", "no emojis", "call me Sam", their notes). Absent when none.
    howYouLikeReplies: state.replyStyle ? compact({ asked: styleLines(state.replyStyle), changedAt: state.replyStyle.at }) : undefined,
    splits: (state.splits ?? []).map((s) => compact({
      what: s.label, currency: s.currency, total: pounds(s.totalMinor), yourShare: pounds(s.ownShareMinor), day: s.createdDay, cancelledAt: s.cancelledAt,
      people: s.people.map((x) => compact({ name: x.name, owes: pounds(x.owedMinor), paid: pounds(x.paidMinor), status: x.status, paidAt: x.paidAt })),
    })),
    youOwe: (state.owes ?? []).map((w) => compact({
      name: w.name, amount: pounds(w.amountMinor), paid: pounds(w.paidMinor), currency: w.currency, what: w.label, day: w.createdDay, status: w.status, payOn: w.payOn,
    })),
    receipts: (state.baskets ?? []).map((b) => compact({
      shop: b.shop, day: b.day, currency: b.currency, source: b.source, total: pounds(b.totalMinor),
      items: b.items.map((i) => compact({ name: i.name, quantity: i.quantity, price: pounds(i.lineMinor) })),
    })),
    paybackDetails: [...(state.payee ? [state.payee] : []), ...(state.payLinks ?? []).filter((l) => l !== state.payee)].map((d) => (
      d.kind === 'gb_bank' ? { accountName: d.accountName, sortCode: d.sortCode, accountNumber: d.accountNumber, savedAt: d.savedAt }
        : d.kind === 'ng_bank' ? { accountName: d.accountName, bank: d.bankName, accountNumber: d.nuban, savedAt: d.savedAt }
          : { payLink: d.url, savedAt: d.savedAt })),
    // Send money (security audit 16 Nov): the payments set up from the chat and the payees saved for them are the person's own data. Absent
    // (left out of the file) when there are none, so an export without send money is exactly as before.
    moneySent: state.sends?.length ? state.sends.map((s) => compact({ day: s.day, amount: pounds(s.amountMinor), status: s.status })) : undefined,
    sendPayees: payees.length ? payees.map((x) => x.shown) : undefined,
    // Pay requests and group links (23 Nov 2026): what was asked for, and on a group link the first names people typed when they said
    // they'd paid, with when. Absent (left out of the file) when there are none, so an export without requests is exactly as before.
    payRequests: state.requests?.length ? state.requests.map((r) => compact({
      amount: pounds(r.amountMinor), currency: r.currency, what: r.label, from: r.fromName, status: r.status, createdAt: r.createdAt,
      claimedAt: r.claimedAt, closedAt: r.closedAt, groupLink: r.group, expectedPeople: r.expected,
      saidTheyPaid: r.group ? (r.payers ?? []).map((p) => ({ name: p.name, at: p.at })) : undefined,
    })) : undefined,
  };
  return scrubDeep(compact(file), scrubber(state, o.baseUrl, payees.map((x) => x.recipientId).filter((v): v is string => !!v))) as Record<string, unknown>;
}

/**
 * The saved send payees as the person typed them (the name they use, the name on the account, sort code and account number), opened with
 * the bank vault for this person. FAIL-SAFE: no vault, or a seal that does not open or read cleanly, leaves that payee out (never a seal in
 * the file). Plaid's recipient id is not shown; it is returned so the scrub can take it out of anything else.
 */
function sendPayeesOf(state: UserState, open: ((sealed: string) => string | null) | undefined): { shown: Record<string, string>; recipientId?: string }[] {
  if (!open) return [];
  const out: { shown: Record<string, string>; recipientId?: string }[] = [];
  for (const e of state.sendPayees ?? []) {
    let v: Record<string, unknown> | null = null;
    try { const text = open(e.sealed); v = text ? JSON.parse(text) as Record<string, unknown> : null; } catch { v = null; }
    if (!v || typeof v.name !== 'string' || typeof v.holderName !== 'string' || typeof v.sortCode !== 'string' || typeof v.accountNumber !== 'string') continue;
    out.push({
      shown: { name: v.name, accountName: v.holderName, sortCode: v.sortCode, accountNumber: v.accountNumber, ...(typeof v.bankName === 'string' ? { bank: v.bankName } : {}) },
      ...(typeof v.recipientId === 'string' ? { recipientId: v.recipientId } : {}),
    });
  }
  return out;
}

/** The download's file name: no name, no number, no id (it may sit in a Downloads folder). */
export function exportFileName(state: UserState, now: Date): string {
  return `stash-data-${toLocalIsoDay(now, timeZoneFor(state.profile))}.json`;
}

export type ExportResult = { ok: true; file: { name: string; json: string } } | { ok: false; why: 'off' | 'limit' };

/**
 * The check passed for an 'export' link (server/verifyRoutes.ts): the file, the time counted, the record saved, and the S6.4 notice sent
 * as the reply to their own check. FAIL-SAFE: switch off or EXPORTS_PER_DAY reached -> nothing is built or sent.
 */
export async function deliverExport(deps: Deps, state: UserState, env: Env = process.env): Promise<ExportResult> {
  if (!dataViewOn(env)) return { ok: false, why: 'off' };
  const taken = takeExport(deps, state);
  if (!taken) return { ok: false, why: 'limit' };
  if (passkeyOn(env)) await deps.send(state.profile.userId, 'reply', copy.NOTICE_EXPORTED);
  return { ok: true, file: { name: exportFileName(state, deps.clock.now()), json: JSON.stringify(taken, null, 2) } };
}

/**
 * The export, built and counted (EXPORTS_PER_DAY) and the record saved: shared by the Face ID download (deliverExport) and the one-time
 * export page (hardening R6, server/exportRoutes.ts). Null when the day's limit is reached (nothing built, nothing counted).
 */
export function takeExport(deps: Deps, state: UserState): Record<string, unknown> | null {
  const now = deps.clock.now();
  if (!exportAllowed(state, now)) return null;
  const vault = deps.bank?.vault;
  const userId = state.profile.userId;
  const open = vault ? (sealed: string): string | null => { try { return vault.open(sealed, userId); } catch { return null; } } : undefined;
  const file = buildExport(state, { now, baseUrl: deps.baseUrl, ...(open ? { open } : {}) });
  const lock = (state.lock ??= {});
  lock.exportsAt = [...(lock.exportsAt ?? []).filter((a) => recent(a, now)), now.toISOString() as IsoTime];
  deps.store.put(state);
  return file;
}
