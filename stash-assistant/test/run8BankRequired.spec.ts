// Run 8 task 18.1 (owner question 144): BANK_REQUIRED. Stash works only with a linked bank; a link that stops working because of the
// person's consent gets RELINK_GRACE_DAYS (7) from the first failed read, then only the re-link step. Every call to a bank goes through
// the fake bank (test/support/fakeBank.ts); the real fetch is a spy that must never be called. Clocks are the virtual clock.
import fastify from 'fastify';
import formbody from '@fastify/formbody';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addDays, localAt, toLocalIsoDay } from '../src/clock';
import { onboardUser } from '../src/brain/onboard';
import { handleInbound } from '../src/brain/router';
import { findByRelinkToken } from '../src/brain/linking';
import { bankLinkedForGate, bankStanding, bankRequiredTick, noteBroken } from '../src/brain/bankRequired';
import { sendUrgent } from '../src/brain/urgent';
import { photosRead } from '../src/server/inbound';
import { bankStateFrom } from '../src/bank/state';
import { advanceTo } from '../src/scheduler/scheduler';
import { registerLinkRoutes } from '../src/server/linkRoutes';
import { bankRequiredOn, relinkGraceDays } from '../src/features';
import * as lc from '../src/copy/linking';
import type { OutboundMessage, UserState } from '../src/types';
import { bankWorld, TL_ROTATED, type BankItem, type BankWorld } from './support/fakeBank';

const MON = '2026-11-09'; // a Monday
const at = (day: string, hhmm: string) => localAt(day, hhmm).toISOString();
const D = (n: number) => addDays(MON, n);
const spy = { fetch: vi.fn() };
let realFetch: typeof fetch;

/** Every switch a feature's entry sentence needs, so the gate is what refuses it (not a switch that is off). */
const ALL_FEATURES = {
  SEARCH_ENABLED: '1', MEDIA_ENABLED: '1', BASKETS_ENABLED: '1', SPLIT_ENABLED: '1', CATEGORY_PLAN_ENABLED: '1', SCREENSHOT_ENABLED: '1',
  RUNWAY_ENABLED: '1', URGENT_NOTES_ENABLED: '1', OWE_ENABLED: '1',
};
const TOUCHED = ['BANK_REQUIRED', 'RELINK_GRACE_DAYS', ...Object.keys(ALL_FEATURES)];
let saved: Record<string, string | undefined> = {};
const setEnv = (vars: Record<string, string | undefined>) => {
  for (const [k, v] of Object.entries(vars)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
};

beforeEach(() => {
  realFetch = globalThis.fetch; globalThis.fetch = spy.fetch as unknown as typeof fetch; spy.fetch.mockReset();
  saved = Object.fromEntries(TOUCHED.map((k) => [k, process.env[k]]));
  setEnv(Object.fromEntries(TOUCHED.map((k) => [k, undefined])));
});
afterEach(() => {
  globalThis.fetch = realFetch;
  setEnv(saved);
  expect(spy.fetch).not.toHaveBeenCalled();
});

/** A purchase at the fake bank on `day` (pounds). */
const buy = (id: string, day: string, desc: string, pounds: number): BankItem => ({ id, at: `${day}T10:00:00Z`, desc, amount: pounds, type: 'DEBIT', category: 'PURCHASE' });
const sayAs = (w: BankWorld, userId: string, text: string, extra: { unreadPhotos?: boolean } = {}) =>
  handleInbound(w.deps, { userId, text, channel: 'simulator', ...extra });
const say = (w: BankWorld, text: string) => sayAs(w, w.userId, text);
const state = (w: BankWorld) => w.store.require(w.userId);
const links = (ms: readonly OutboundMessage[]) => ms.filter((m) => m.text.includes('/link/'));
/** The outbox length when the bank was settled in (the sign-up link before it is not a re-link line). */
const setup = new WeakMap<BankWorld, number>();
const asks = (w: BankWorld) => links(state(w).outbox.slice(setup.get(w) ?? 0));
const dayOf = (m: OutboundMessage) => toLocalIsoDay(new Date(m.at));

/** What a feature would change: if any of it moves, the sentence was not refused. */
function holdings(s: UserState): string {
  const { txns, rules, goals, flow, memories, knowledge, baskets, splits, payee, categoryPlan, searchUse, owes, undo, questions } = s;
  return JSON.stringify({ txns, rules, goals, flow, memories, knowledge, baskets, splits, payee, categoryPlan, searchUse, owes, undo, questions });
}

/** The entry sentence of every feature a person can reach by text (reports/PHASE-18-notes-18.1.md lists them). */
const ENTRY_SENTENCES = [
  'I spent £12 on lunch',                        // typed logging
  'spent 8 cash on a haircut',                   // typed cash log
  'what can I spend today',                      // the day's figure
  'how am I doing',                              // the week
  "what's coming out",                           // bills
  'save £400 for a holiday by March',            // a goal
  'split £60 dinner with Jay and Priya',         // split a bill
  'my sort code is 12-34-56 and account number 12345678', // payee details
  'I owe Jay £20',                               // owe
  'what do I owe',                               // owe list
  'find me running shoes under £60',             // search (a find)
  'milk, bread, 2 pizzas and chicken',           // a basket / grocery prices
  "I've got £120 until the 15th",                // runway
  "how's food",                                  // category plan
  'build me a budget',                           // category plan
  'I get paid on the 28th',                      // memory / knowledge
  'remember I have a dentist appointment on Friday', // memory
  'undo',                                        // undo
  'daily on',                                    // daily reminders
  'reminders on',                                // subscription reminders
  '₦5000 on food',                               // the other-currency line
  'hi',                                          // small talk
];

// ---------------------------------------------------------------------------
describe('the switches', () => {
  it('BANK_REQUIRED is on only for exactly "1"; RELINK_GRACE_DAYS is 1 to 90, else 7', () => {
    for (const v of [undefined, '', '0', 'true', ' 1', '1 ', 'yes']) expect(bankRequiredOn({ BANK_REQUIRED: v }), String(v)).toBe(false);
    expect(bankRequiredOn({ BANK_REQUIRED: '1' })).toBe(true);
    expect(relinkGraceDays({})).toBe(7);
    expect(relinkGraceDays({ RELINK_GRACE_DAYS: '3' })).toBe(3);
    expect(relinkGraceDays({ RELINK_GRACE_DAYS: ' 14 ' })).toBe(14);
    for (const v of ['', '0', '-1', '7.5', 'week', '91', '365']) expect(relinkGraceDays({ RELINK_GRACE_DAYS: v }), v).toBe(7);
  });
});

// ---------------------------------------------------------------------------
describe('before a bank is linked (BANK_REQUIRED=1): every message gets the link step', () => {
  async function prelink(): Promise<{ w: BankWorld; userId: string }> {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00') });
    const { userId } = await onboardUser(w.deps, { name: 'Ana', phone: '+447700900456', personaId: 'bank', consent: true, email: 'ana@example.com' });
    return { w, userId };
  }

  it('every feature\'s entry sentence (and a photo) gets the link step, and changes nothing', async () => {
    setEnv({ ...ALL_FEATURES, BANK_REQUIRED: '1' });
    const { w, userId } = await prelink();
    const s = w.store.require(userId);
    expect(s.onboarding!.step).toBe('link');
    expect(bankLinkedForGate(s)).toBe(false);
    const before = holdings(s);
    for (const text of ENTRY_SENTENCES) {
      const reply = await sayAs(w, userId, text);
      expect(reply, text).toHaveLength(1);
      // 3 Dec 2026: the link step may answer what was asked first; it always ends with the next step (the link above, or the link itself).
      const t = reply[0].text;
      expect(t === lc.linkNudge() || t.endsWith(lc.LINK_TAIL_ABOVE) || t.includes("Here's your link again:\nhttps://stash.test/link/"), `${text} -> ${t}`).toBe(true);
    }
    const photo = await sayAs(w, userId, '', { unreadPhotos: true });
    expect(photo).toHaveLength(1);
    expect(photo[0].text === lc.linkNudge() || photo[0].text.includes("Here's your link again:\nhttps://stash.test/link/")).toBe(true);
    // "link" still sends a new link (the link step's own words).
    const again = await sayAs(w, userId, 'link');
    expect(again[0].text).toContain(`https://stash.test/link/${w.store.require(userId).onboarding!.linkToken}`);
    expect(holdings(w.store.require(userId))).toBe(before);
  });

  it('STOP, "delete my data", HELP and paying still work', async () => {
    setEnv({ ...ALL_FEATURES, BANK_REQUIRED: '1' });
    const { w, userId } = await prelink();
    expect((await sayAs(w, userId, 'help')).map((m) => m.text)).toEqual([lc.bankRequiredHelp()]);
    expect((await sayAs(w, userId, 'billing'))[0].kind).toBe('billing');
    // Production readiness (R7-3, owner rule): was "the free week has ended: any text gets the pay link". The free week now runs from the
    // bank link, so before the link the pay gate never answers: the person is shown the link step, and can still pay from BILLING.
    const s = w.store.require(userId);
    s.profile.trialEndsAt = at(D(-5), '09:00');
    w.store.put(s);
    const pay = await sayAs(w, userId, 'what can I spend today');
    expect(pay[0].kind).not.toBe('trial');
    expect(pay[0].text).not.toContain('/pay/');
    const del = await sayAs(w, userId, 'delete my data');
    expect(del[0].kind).toBe('optout');
    expect(w.store.require(userId).flags.deleteAskedAt).toBeDefined();
    const stop = await sayAs(w, userId, 'STOP');
    expect(stop[0].kind).toBe('optout');
    expect(w.store.require(userId).profile.stopped).toBeTruthy();
  });

  // Hardening C9 (UX-2) changed this test: HELP at the link step used to get the same nudge as anything else; it now gets one line that
  // says what Stash does and the next step. Any other text still gets the nudge.
  it('flag unset: HELP while linking gets the link step\'s help line; other text the nudge', async () => {
    const { w, userId } = await prelink();
    expect((await sayAs(w, userId, 'help')).map((m) => m.text)).toEqual([lc.LINK_HELP]);
    expect((await sayAs(w, userId, 'asdf qwerty')).map((m) => m.text)).toEqual([lc.linkNudge()]);
  });
});

// ---------------------------------------------------------------------------
describe('the grace period (BANK_REQUIRED=1, fake clock)', () => {
  beforeEach(() => setEnv({ BANK_REQUIRED: '1' }));

  /** Linked Monday morning; the bank says the consent ended at the 13:00 read the same day. */
  async function broken(o: { paying?: boolean } = {}): Promise<BankWorld> {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00') });
    if (o.paying) {
      const s = state(w);
      s.profile.subscription = { subscriptionId: 'sub_test', status: 'active', cancelAtPeriodEnd: false, eventAt: 1, currentPeriodEnd: at(D(40), '00:00') };
      w.store.put(s);
    }
    setup.set(w, state(w).outbox.length);
    w.bank.mode = 'revoked';
    await advanceTo(w.deps, localAt(MON, '13:30'));
    return w;
  }

  it('day 1: the clock starts at the first failed read; the one re-link line says the days left; everything still answers', async () => {
    const w = await broken();
    const bank = state(w).bank!;
    expect(bank.status).toBe('needs_relink');
    expect(bank.graceFrom).toBe(MON);
    expect(bankStanding(state(w), w.clock.now())).toEqual({ kind: 'grace', day: 1, daysLeft: 7, asOf: MON });
    const sent = asks(w);
    expect(sent).toHaveLength(1);
    expect(sent[0].text).toContain('Your bank link stopped working, so my figures are as of today. 7 days left before I pause.');
    expect(sent[0].text).toContain(`https://stash.test/link/${bank.relinkToken}`);
    // Review round 1 (finding 4): a typed spend's reply does not get the line; an answer with Stash's figures does.
    const logged = await say(w, 'I spent £5 on coffee');
    expect(state(w).txns.some((t) => t.type === 'cash_manual' && t.amount === -500)).toBe(true);
    expect(logged.map((m) => m.text).join('\n')).not.toContain('My figures are as of');
    const reply = await say(w, 'what can I spend today');
    expect(reply[0].text).toContain('(My figures are as of today, when your bank last updated.)');
  });

  it('days 1 to 7: one line a day, figures say their day ("as of Monday"); day 7 is the last; day 8: only the re-link step', async () => {
    const w = await broken();
    await advanceTo(w.deps, localAt(D(2), '10:00'));
    const answer = await say(w, 'what can I spend today');
    expect(answer).toHaveLength(1);
    expect(answer[0].text).toContain('(My figures are as of Monday, when your bank last updated.)');
    expect(answer[0].text.match(/My figures are as of/g)).toHaveLength(1);

    await advanceTo(w.deps, localAt(D(6), '23:00'));
    const sentAsks = asks(w);
    // One a day, on each of the 7 grace days, never two in a day.
    expect(sentAsks.map(dayOf)).toEqual([0, 1, 2, 3, 4, 5, 6].map(D));
    expect(sentAsks.at(-1)!.text).toContain('Today is the last day before I pause.');
    expect(sentAsks[3].text).toContain('4 days left before I pause.');
    // Day 7 still answers (and logs).
    const day7 = await say(w, 'I spent £3 on a bus');
    expect(day7[0].kind).not.toBe('link');
    expect(state(w).txns.filter((t) => t.type === 'cash_manual')).toHaveLength(1);

    // Day 8: locked. Nothing proactive all day; every feature's entry sentence gets the re-link step and changes nothing.
    setEnv({ ...ALL_FEATURES, BANK_REQUIRED: '1' });
    const before = state(w).outbox.length;
    await advanceTo(w.deps, localAt(D(7), '23:00'));
    expect(state(w).outbox.slice(before)).toEqual([]);
    expect(bankStanding(state(w), w.clock.now()).kind).toBe('locked');
    const held = holdings(state(w));
    for (const text of ENTRY_SENTENCES) {
      const reply = await say(w, text);
      expect(reply, text).toHaveLength(1);
      expect(reply[0].kind, text).toBe('link');
      expect(reply[0].text, text).toContain('Stash is paused until you link your bank again. Your figures are as of Mon 9 Nov.');
      expect(reply[0].text, text).toContain(`https://stash.test/link/${state(w).bank!.relinkToken}`);
      expect(reply[0].text, text).not.toContain('subscription');
    }
    expect(holdings(state(w))).toBe(held);
    // STOP, delete, help and paying still work.
    expect((await say(w, 'help')).map((m) => m.text)).toEqual([lc.relinkLockedHelp()]);
    expect((await say(w, 'billing'))[0].kind).toBe('billing');
    expect((await say(w, 'delete my data'))[0].kind).toBe('optout');
    expect((await say(w, 'no'))[0].kind).toBe('optout');
    expect((await say(w, 'STOP'))[0].kind).toBe('optout');
    expect(state(w).profile.stopped).toBeTruthy();
  });

  it('a paying person who is locked out is told plainly that the subscription is still on', async () => {
    const w = await broken({ paying: true });
    await advanceTo(w.deps, localAt(D(8), '10:00'));
    const reply = await say(w, 'how am I doing');
    expect(reply[0].text).toContain('Your subscription is still on. Reply BILLING to manage it.');
  });

  it('RELINK_GRACE_DAYS=3: locked on day 4', async () => {
    setEnv({ BANK_REQUIRED: '1', RELINK_GRACE_DAYS: '3' });
    const w = await broken();
    await advanceTo(w.deps, localAt(D(2), '23:00'));
    expect(bankStanding(state(w), w.clock.now()).kind).toBe('grace');
    expect(asks(w)).toHaveLength(3);
    await advanceTo(w.deps, localAt(D(3), '10:00'));
    expect((await say(w, 'how am I doing'))[0].kind).toBe('link');
  });

  it('a re-link mid-grace ends it and catches up the missed days', async () => {
    const w = await broken();
    await advanceTo(w.deps, localAt(D(3), '10:00'));
    const token = state(w).bank!.relinkToken!;
    const server = fastify();
    await server.register(formbody);
    registerLinkRoutes(server, { deps: w.deps, providers: w.deps.bank!.providers, env: w.env, baseUrl: 'https://stash.test' });
    expect((await server.inject({ method: 'GET', url: `/link/${token}` })).statusCode).toBe(302);
    w.bank.mode = 'ok';
    w.bank.refreshToken = TL_ROTATED;
    w.bank.items.push(buy('miss1', D(1), 'GREGGS', 3), buy('miss2', D(2), 'PRET A MANGER', 4.5)); // spent while the link was down
    const back = await server.inject({ method: 'GET', url: `/link/${token}/back?code=fresh&state=${token}` });
    expect(back.body).toContain('Bank linked again');

    const s = state(w);
    expect(s.bank!.status).toBe('ok');
    expect(s.bank!.graceFrom).toBeUndefined();
    expect(s.txns.map((t) => t.id)).toEqual(expect.arrayContaining(['tl_miss1', 'tl_miss2']));
    expect(bankStanding(s, w.clock.now()).kind).toBe('linked');
    const reply = await say(w, 'what can I spend today');
    expect(reply[0].text).not.toContain('My figures are as of');
    // No more re-link lines, and it reads the bank again.
    const asked = asks(w).length;
    await advanceTo(w.deps, localAt(D(12), '23:00'));
    expect(asks(w)).toHaveLength(asked);
    expect(state(w).bank!.status).toBe('ok');
    expect(state(w).bank!.lastSyncDay).toBe(D(12));
    await server.close();
  });

  it('a provider or bank outage does not start the clock', async () => {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00') });
    setup.set(w, state(w).outbox.length);
    w.bank.mode = 'down';
    await advanceTo(w.deps, localAt(D(12), '23:00'));
    const s = state(w);
    expect(s.bank!.status).toBe('ok');
    expect(s.bank!.graceFrom).toBeUndefined();
    expect(asks(w)).toHaveLength(0);
    expect(bankStanding(s, w.clock.now()).kind).toBe('linked');
    const reply = await say(w, 'I spent £5 on coffee');
    expect(reply[0].kind).not.toBe('link');
    expect(reply[0].text).not.toContain('My figures are as of');
    // The outage ends: the sync catches up by itself.
    w.bank.mode = 'ok';
    await advanceTo(w.deps, localAt(D(13), '13:30'));
    expect(state(w).bank!.lastSyncDay).toBe(D(13));
  });

  it('review round 1, finding 1: a locked person gets no owed reminder and no split note; both go after the re-link', async () => {
    setEnv({ BANK_REQUIRED: '1', OWE_ENABLED: '1', URGENT_NOTES_ENABLED: '1', SPLIT_ENABLED: '1' });
    const w = await broken();
    await advanceTo(w.deps, localAt(D(7), '08:00')); // day 8: locked
    const s = state(w);
    s.owes = [{ id: 'ow_1', name: 'Jay', amountMinor: 2000, currency: 'GBP', createdDay: MON, createdAt: at(MON, '10:00'), status: 'open', need: 'no_rush', payOn: D(9), remindOn: D(9) }];
    s.txns.push({ id: 'cr1', date: D(7), amount: 3000, description: 'MAX POWER', type: 'faster_payment' });
    s.splits = [{
      id: 'sp_1', label: 'dinner', currency: 'GBP', totalMinor: 6000, ownShareMinor: 3000, token: 'splittokensplittoken12', tokenAt: at(MON, '10:00'),
      createdDay: MON, createdAt: at(MON, '10:00'),
      people: [{ name: 'Max', owedMinor: 3000, status: 'paid', ref: 'STASH-AB12', paidAt: at(D(7), '07:00'), paidTxnId: 'cr1' }],
    }];
    w.store.put(s);
    const before = state(w).outbox.length;
    expect(await sendUrgent(w.deps, state(w), new Date(at(D(9), '10:00')))).toEqual([]);
    await advanceTo(w.deps, localAt(D(10), '23:00')); // the reminder day passes while locked
    expect(state(w).outbox.slice(before)).toEqual([]);
    expect((await say(w, 'paid Jay'))[0].kind).toBe('link');

    // The re-link: the overdue reminder and the "Max paid" note go at the next send.
    const token = state(w).bank!.relinkToken!;
    const server = fastify();
    await server.register(formbody);
    registerLinkRoutes(server, { deps: w.deps, providers: w.deps.bank!.providers, env: w.env, baseUrl: 'https://stash.test' });
    w.setNow(at(D(11), '10:00'));
    await server.inject({ method: 'GET', url: `/link/${token}` });
    w.bank.mode = 'ok';
    w.bank.refreshToken = TL_ROTATED;
    expect((await server.inject({ method: 'GET', url: `/link/${token}/back?code=fresh&state=${token}` })).body).toContain('Bank linked again');
    const out = await sendUrgent(w.deps, state(w), w.clock.now());
    expect(out.map((m) => m.kind).sort()).toEqual(['owe_reminder', 'split_paid']);
    await server.close();
  });

  it('review round 1, finding 3: "not found" for every account starts the clock the day the consent is judged ended, not the first 404', async () => {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00') });
    setup.set(w, state(w).outbox.length);
    w.bank.accountStatus = { cur: 404 };
    await advanceTo(w.deps, localAt(D(2), '23:00'));
    expect(state(w).bank!.status).toBe('ok');
    expect(state(w).bank!.accountsGoneSince).toBe(MON);
    await advanceTo(w.deps, localAt(D(3), '13:30'));
    expect(state(w).bank!.status).toBe('needs_relink');
    expect(state(w).bank!.graceFrom).toBe(D(3));
    await advanceTo(w.deps, localAt(D(9), '23:00'));
    expect(asks(w).map(dayOf)).toEqual([3, 4, 5, 6, 7, 8, 9].map(D));
    expect(bankStanding(state(w), w.clock.now()).kind).toBe('grace');
  });

  it('review round 1, finding 5: linked before live sync existed: their own "link once more" text, not "stopped working"', async () => {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00') });
    setup.set(w, state(w).outbox.length);
    const s = state(w);
    delete s.bank; // as a person linked before live sync existed (no bank record, onboarding says TrueLayer)
    w.store.put(s);
    await advanceTo(w.deps, localAt(D(1), '23:00'));
    expect(state(w).bank).toMatchObject({ status: 'needs_relink', relinkReason: 'upgrade', graceFrom: MON });
    const sent = asks(w);
    expect(sent).toHaveLength(2);
    for (const m of sent) {
      expect(m.text).toContain('I need you to link your bank once more');
      expect(m.text).not.toContain('stopped working');
    }
  });

  it('review round 1, finding 2: pictures from a person who is not linked, or locked, are never fetched; flag unset: as before', async () => {
    const w = await broken();
    const { userId } = await onboardUser(w.deps, { name: 'Ana', phone: '+447700900456', personaId: 'bank', consent: true, email: 'ana@example.com' });
    const ana = w.store.require(userId);
    const grace = new Date(at(D(2), '10:00'));
    const locked = new Date(at(D(8), '10:00'));
    expect(photosRead(ana, 'is this right', grace)).toBe(false);
    expect(photosRead(state(w), 'is this right', grace)).toBe(true);
    expect(photosRead(state(w), 'is this right', locked)).toBe(false);
    setEnv({ BANK_REQUIRED: undefined });
    expect(photosRead(ana, 'is this right', grace)).toBe(true);
    expect(photosRead(state(w), 'is this right', locked)).toBe(true);
  });

  it('the clock starts at the first failed read even when it is first seen later (the re-link token\'s day)', () => {
    const s = { profile: { tz: 'Europe/London' }, bank: { status: 'needs_relink', relinkTokenAt: at(D(1), '13:00') } } as unknown as UserState;
    expect(noteBroken(s, localAt(D(4), '09:00'))).toBe(true);
    expect(s.bank!.graceFrom).toBe(D(1));
    expect(noteBroken(s, localAt(D(5), '09:00'))).toBe(false); // recorded once
  });

  it('the provider warns before the consent ends: one ask for the re-approval, REAPPROVE_WARN_DAYS before; the link page takes it', async () => {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00') });
    setup.set(w, state(w).outbox.length);
    const s = state(w);
    s.bank!.consentExpiresAt = at(D(10), '12:00');
    w.store.put(s);
    await advanceTo(w.deps, localAt(D(2), '23:00'));
    expect(asks(w)).toHaveLength(0);
    await advanceTo(w.deps, localAt(D(3), '23:00'));
    const sentAsks = asks(w);
    expect(sentAsks).toHaveLength(1);
    expect(sentAsks[0].text).toContain('Your bank needs you to approve Stash again by Thu 19 Nov');
    const token = state(w).bank!.relinkToken!;
    expect(sentAsks[0].text).toContain(`https://stash.test/link/${token}`);
    expect(findByRelinkToken(w.deps, token)?.profile.userId).toBe(w.userId);
    await advanceTo(w.deps, localAt(D(9), '23:00'));
    expect(asks(w)).toHaveLength(1); // once
    expect(state(w).bank!.status).toBe('ok');
  });

  it('the provider\'s end date is kept only with the flag on', () => {
    const linked = { provider: 'truelayer' as const, institution: 'Mock', currency: 'GBP' as const, accounts: [], txns: [], consentExpiresAt: '2027-02-01T00:00:00Z' };
    const o = { userId: 'u_x', today: MON, now: new Date(at(MON, '09:00')) };
    expect(bankStateFrom(linked, o)!.consentExpiresAt).toBe('2027-02-01T00:00:00.000Z');
    setEnv({ BANK_REQUIRED: undefined });
    expect(bankStateFrom(linked, o)).not.toHaveProperty('consentExpiresAt');
    expect(bankRequiredTick({ profile: {}, bank: { status: 'needs_relink' } } as unknown as UserState, new Date())).toBe(false);
  });
});

// ---------------------------------------------------------------------------
describe('BANK_REQUIRED unset, "0", "true" or " 1": the same replies and state as with it unset', () => {
  /** A broken link for 10 days with texts on the way, and a person who has not linked texting: everything the switch would change. */
  async function scenario(): Promise<string> {
    const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00') });
    const { userId } = await onboardUser(w.deps, { name: 'Ana', phone: '+447700900456', personaId: 'bank', consent: true, email: 'ana@example.com' });
    w.bank.mode = 'revoked';
    await advanceTo(w.deps, localAt(D(2), '10:00'));
    for (const text of ['what can I spend today', 'I spent £5 on coffee', 'help']) await say(w, text);
    for (const text of ['help', 'I spent £5 on coffee', 'what can I spend today']) await sayAs(w, userId, text);
    await advanceTo(w.deps, localAt(D(9), '10:00'));
    for (const text of ['how am I doing', 'I spent £3 on a bus', 'link']) await say(w, text);
    const strip = (s: UserState) => ({ ...s, outbox: s.outbox.map((m) => [m.kind, m.at, m.text]), inbox: s.inbox.map((m) => [m.at, m.text]) });
    const all = [state(w), w.store.require(userId)].map(strip);
    // Random ids, tokens and sealed credentials differ between any two runs; nothing else may.
    return JSON.stringify(all).replace(/v1\.[A-Za-z0-9_-]+/g, 'SEALED').replace(/[A-Za-z0-9_-]{22,}/g, 'RND');
  }

  it('byte-identical', async () => {
    const base = await scenario();
    expect(base).not.toContain('graceFrom');
    expect(base).not.toContain('My figures are as of');
    for (const v of ['0', 'true', ' 1']) {
      setEnv({ BANK_REQUIRED: v });
      expect(await scenario(), JSON.stringify(v)).toBe(base);
    }
    // The control: exactly '1' does change it (the scenario reaches what the switch changes).
    setEnv({ BANK_REQUIRED: '1' });
    expect(await scenario()).not.toBe(base);
  });
});
