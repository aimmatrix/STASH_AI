// The demo account reset (scripts/seed-demo-persona.ts is the one caller; the tests run it on an in-memory store).
//
// One person, found by their phone number, has their money data replaced by a synthetic persona's (fixtures/personas.ts) and two
// made-up banks (fixtures/demoBanks.ts), following the control panel's "Welcome" replay (scheduler/scenarios.ts welcome): the record is
// removed and signed up again with the SAME user id. What makes them that person and their standing is put back; everything else is
// gone. The welcome and the first set-up question are written to their thread as HELD (transport/trust.ts SIGN_UP_KINDS): nothing is
// sent here, and their next text releases them (server/inbound.ts handleOneInner, transport/index.ts flushHeld) as for a new sign-up.
//
// Why made-up money here is safe (and why the script refuses otherwise):
//  - it refuses unless every bank provider setting is a sandbox one (PLAID_ENV and TRUELAYER_ENV unset or "sandbox", MONO_SECRET_KEY
//    unset or a test key: the same reading as server/liveGuard.ts liveSettings). On such a server no real bank can be linked, so
//    made-up figures can never sit beside, or be mistaken for, a real account's;
//  - the persona's banks are provider 'demo' with no credential: no provider is ever called for them, and the demo provider itself stays
//    switched off without SIMULATOR (bank/index.ts createDemoBank), so a link page can still never load persona money into anyone;
//  - send money needs a Plaid-linked bank and a saved payee (brain/sendMoneyTurn.ts): the persona has neither, so no payment can start;
//  - exactly one person is touched, found by their full number; no match or more than one is a refusal with nothing written;
//  - nothing is printed but counts, a masked user id and the fixture's own bank names (never a number, name, token or key).
import type { Deps, OutboundMessage, SendFn, UserState } from '../types';
import { banksOf } from '../bank/banks';
import { liveSettings } from '../server/liveGuard';
import { removeUser } from '../brain/identity';
import { onboardUser } from '../brain/onboard';
import { refresh } from '../brain/context';
import { normalisePhone } from '../store/store';
import { recordDelivery, recordOutbound } from '../transport/outbox';
import { channelOf } from '../transport';
import { maskUserId } from '../log';
import { toLocalIsoDay } from '../clock';
import { timeZoneFor } from '../bank/countries';
import { getPersona } from './personas';
import { DEMO_PERSONA_BANK_IDS, demoPersonaBanks } from './demoBanks';

type Env = Record<string, string | undefined>;

export interface DemoSeedInput {
  /** DEMO_SEED_PHONE: the person's number, E.164. */
  phone: string | undefined;
  /** DEMO_SEED_PERSONA: default 'sam'. */
  persona: string | undefined;
  /** DEMO_SEED_CONFIRM: exactly '1' writes; anything else is a dry run. */
  confirm: string | undefined;
  /** The server's settings (the bank provider ones are checked). */
  env: Env;
}

export type DemoSeedRefusal = { ok: false; reason: 'live_bank' | 'bad_phone' | 'bad_persona' | 'no_user' | 'many_users' | 'no_name'; message: string };

export interface DemoSeedCounts {
  banks: number; credentials: number; txns: number; goals: number; splits: number; owes: number; payees: number; requests: number;
  memories: number; openItems: number; baskets: number; sends: number; messages: number;
}

export type DemoSeedResult = DemoSeedRefusal | {
  ok: true;
  /** 'dry_run': nothing written. 'seeded': written. 'already': this person already is that persona with the demo banks; nothing written. */
  done: 'dry_run' | 'seeded' | 'already';
  user: string;
  persona: string;
  dropped: DemoSeedCounts;
  lines: string[];
};

/** Bank provider settings that select real banks (names only). The script refuses while any is set. */
export function liveBankSettings(env: Env): string[] {
  return liveSettings(env).filter((n) => n !== 'STRIPE_SECRET_KEY');
}

/** The checks that need no store: settings, number, persona. A refusal, or the normalised number and persona id. */
export function checkDemoSeedInput(i: DemoSeedInput): DemoSeedRefusal | { phone: string; persona: string; write: boolean } {
  const live = liveBankSettings(i.env);
  if (live.length > 0) {
    return { ok: false, reason: 'live_bank', message: `Refused: ${live.join(', ')} ${live.length === 1 ? 'selects' : 'select'} real banks. This script only runs where every bank setting is a sandbox one. Nothing was written.` };
  }
  const raw = String(i.phone ?? '').trim();
  const phone = raw ? normalisePhone(raw) : '';
  if (!/^\+\d{8,15}$/.test(phone)) return { ok: false, reason: 'bad_phone', message: 'Refused: DEMO_SEED_PHONE must be the full number with its country code (E.164). Nothing was written.' };
  const persona = String(i.persona ?? '').trim() || 'sam';
  if (!getPersona(persona)) return { ok: false, reason: 'bad_persona', message: 'Refused: DEMO_SEED_PERSONA must be one of sam, priya, jay, alex. Nothing was written.' };
  return { phone, persona, write: i.confirm === '1' };
}

/** The one person with this number, or a refusal (none, or more than one). */
export function findOne(users: UserState[], phone: string): DemoSeedRefusal | UserState {
  const hits = users.filter((u) => normalisePhone(u.profile.phone) === phone);
  if (hits.length === 0) return { ok: false, reason: 'no_user', message: 'Refused: no user has that number. Nothing was written.' };
  if (hits.length > 1) return { ok: false, reason: 'many_users', message: `Refused: ${hits.length} users have that number, so it is not clear which one. Nothing was written.` };
  if (!hits[0].profile.name?.trim()) return { ok: false, reason: 'no_name', message: 'Refused: that user has no name saved, so the welcome could not greet them. Nothing was written.' };
  return hits[0];
}

/** Already that persona, with exactly the demo banks and no other: running again writes nothing. */
export function alreadySeeded(state: UserState, persona: string): boolean {
  const ids = banksOf(state).map((b) => `${b.provider}:${b.id ?? ''}:${b.credential ? 'cred' : ''}`).sort();
  const want = DEMO_PERSONA_BANK_IDS.map((id) => `demo:${id}:`).sort();
  return state.profile.personaId === persona && ids.length === want.length && ids.every((x, k) => x === want[k]);
}

/** What the reset drops, counted (never a value). */
export function countDropped(s: UserState): DemoSeedCounts {
  const banks = banksOf(s);
  const asks = [s.flow, s.goalAsk, s.splitAsk, s.wishAsk, s.findFollow, s.bankRemoveAsk, s.payeeChange, s.addBank].filter(Boolean).length;
  return {
    banks: banks.length,
    credentials: banks.filter((b) => b.credential).length,
    txns: s.txns.length,
    goals: s.goals.length,
    splits: s.splits?.length ?? 0,
    owes: s.owes?.length ?? 0,
    payees: (s.payee ? 1 : 0) + (s.payLinks?.length ?? 0) + (s.sendPayees?.length ?? 0),
    requests: (s.requests?.length ?? 0) + (s.payProfile ? 1 : 0),
    memories: (s.memories?.length ?? 0) + (s.knowledge?.length ?? 0),
    openItems: asks + s.questions.filter((q) => q.status === 'asked' || q.status === 'queued').length,
    baskets: s.baskets?.length ?? 0,
    sends: (s.sends?.length ?? 0) + (s.scheduledSends?.length ?? 0),
    messages: s.inbox.length + s.outbox.length,
  };
}

const KEPT = 'user id, name, number, email, app and its settings, consent time, time zone and home country, pause/stop, trial, payment, '
  + 'subscription and founder state, daily-reminder and big-payment settings, reply style, Face ID and lock state, today\'s model and search use';

function report(done: 'dry_run' | 'seeded' | 'already', user: UserState, persona: string, d: DemoSeedCounts): DemoSeedResult {
  const who = maskUserId(user.profile.userId);
  const verb = done === 'seeded' ? 'Dropped' : 'Would drop';
  const lines = done === 'already'
    ? [`Already seeded: ${who} is persona ${persona} with the demo banks only. Nothing was written (running it again changes nothing).`]
    : [
      done === 'dry_run' ? 'DRY RUN: nothing was written. Set DEMO_SEED_CONFIRM=1 to do it.' : `Seeded ${who} as persona ${persona}.`,
      `Found exactly one user for that number: ${who}.`,
      `${verb}: ${d.banks} bank link(s) (${d.credentials} with a stored credential), ${d.txns} payment(s), ${d.goals} goal(s), ${d.splits} split(s), `
        + `${d.owes} owed item(s), ${d.payees} payee / pay-back detail(s), ${d.requests} pay request(s) or pay page, ${d.memories} memory note(s), `
        + `${d.openItems} open question(s) or flow(s), ${d.baskets} basket(s), ${d.sends} send record(s), ${d.messages} message(s) in the thread.`,
      `Kept: ${KEPT}.`,
      `${done === 'seeded' ? 'Now' : 'Would be'}: persona ${persona}'s 12 months of payments, banks Oakbridge Bank (Current Account, Easy Saver) and Fernway Card (credit card), all GBP; `
        + 'the welcome and first set-up question held until their next text.',
    ];
  return { ok: true, done, user: who, persona, dropped: d, lines };
}

/**
 * The dry run: reads only (the script passes the records read-only from the file). A refusal, 'already' or 'dry_run'; never writes.
 */
export function planDemoSeed(users: UserState[], i: DemoSeedInput): DemoSeedResult {
  const c = checkDemoSeedInput(i);
  if ('ok' in c) return c;
  const one = findOne(users, c.phone);
  if ('ok' in one) return one;
  if (alreadySeeded(one, c.persona)) return report('already', one, c.persona, countDropped(one));
  return report('dry_run', one, c.persona, countDropped(one));
}

/** A sender that writes each message to the thread as HELD for the person's next text, and sends nothing. */
function heldSender(deps: Pick<Deps, 'store' | 'clock'>): SendFn {
  return (async (userId, kind, text) => {
    const m = recordOutbound(deps.store, deps.clock, userId, kind, text);
    const delivery: OutboundMessage['delivery'] = { channel: channelOf(deps.store.require(userId)), ok: false, status: 'held' };
    recordDelivery(deps.store, userId, m.id, delivery);
    return { ...m, delivery };
  }) as SendFn;
}

/**
 * THE reset. With DEMO_SEED_CONFIRM other than '1' it is the dry run (planDemoSeed). Every check runs before anything is written.
 */
export async function seedDemoPersona(deps: Pick<Deps, 'store' | 'clock'>, i: DemoSeedInput): Promise<DemoSeedResult> {
  const c = checkDemoSeedInput(i);
  if ('ok' in c) return c;
  const one = findOne(deps.store.list(), c.phone);
  if ('ok' in one) return one;
  const dropped = countDropped(one);
  if (alreadySeeded(one, c.persona)) return report('already', one, c.persona, dropped);
  if (!c.write) return report('dry_run', one, c.persona, dropped);

  const old = structuredClone(one);
  const { userId } = old.profile;
  const p = old.profile;
  const f = old.flags;
  removeUser(deps, userId);
  try {
    await onboardUser({ store: deps.store, clock: deps.clock, llm: null, send: heldSender(deps) }, {
      name: p.name, phone: p.phone, personaId: c.persona, consent: true, ...(p.email ? { email: p.email } : {}),
      channel: f.channel, sendToWhatsApp: f.sendToWhatsApp, sendToIMessage: f.sendToIMessage,
      lastIMessageAt: f.lastIMessageAt, lastInboundAt: f.lastInboundAt,
    }, { userId });
  } catch (err) {
    // FAIL-SAFE: the sign-up refused (it checks the name, number and email again): the person is put back exactly as they were.
    if (deps.store.get(userId)) removeUser(deps, userId);
    deps.store.put(old);
    throw err;
  }

  const st = deps.store.require(userId);
  const now = deps.clock.now();
  // Identity and standing, put back as they were. joinedAt is the reset time: the persona's history ends the day before it and the
  // daily feed starts the day after it (scheduler feedTxns), so it must be the same day the history was made for.
  const keepProfile = ['tz', 'dailyReminders', 'paused', 'pausedAt', 'stopped', 'stoppedAt', 'consentAt', 'country', 'homeCountry', 'homeCountryAt',
    'homeTz', 'homeTzAt', 'homeTzAskBase', 'trialEndsAt', 'trialDays', 'paidAt', 'subscription', 'endedSubscriptionIds', 'payToken', 'payTokenAt',
    'billingToken', 'billingTokenAt'] as const;
  for (const k of keepProfile) {
    if (p[k] === undefined) delete (st.profile as unknown as Record<string, unknown>)[k];
    else (st.profile as unknown as Record<string, unknown>)[k] = p[k];
  }
  st.profile.currency = 'GBP'; // every persona's money is in pounds
  const keepFlags = ['recoveredInboundId', 'lastTemplateDay', 'lastProactiveDay', 'pausedNoticeSent', 'pausedNoticeAt', 'subReminders', 'trialNoticeSent',
    'trialLinkSent', 'trialFollowUpSent', 'trialUnpriced', 'largePaymentMinor', 'largePaymentOff'] as const;
  for (const k of keepFlags) if (f[k] !== undefined) (st.flags as unknown as Record<string, unknown>)[k] = f[k];
  if (old.replyStyle) st.replyStyle = old.replyStyle;
  if (old.passkey) st.passkey = old.passkey;
  if (old.lock) st.lock = old.lock;
  if (old.modelUse) st.modelUse = old.modelUse;
  if (old.searchUse) st.searchUse = old.searchUse;
  if (old.modelCapNoticed) st.modelCapNoticed = old.modelCapNoticed;

  const today = toLocalIsoDay(now, timeZoneFor(st.profile));
  const { bank, moreBanks } = demoPersonaBanks(st.txns, today, now);
  st.bank = bank;
  st.moreBanks = moreBanks;
  refresh(st, now);
  deps.store.put(st);
  return report('seeded', st, c.persona, dropped);
}
