// Run 9 task 23.1 (owner question 189): the big payment note, LARGE_PAYMENT_ENABLED=1. A payment out that a bank sync brings, dated today
// or yesterday, at or above the person's amount (£100 / ₦50,000 by default), gets ONE note per sync: "£240 went to Currys today. That
// leaves you £74 for today." (the figure is the one "what can I spend today" gives). Never a move between their own accounts, never the
// history read at link, never twice; a payment Stash asks about gets its question. The day's one message, or at once with
// URGENT_NOTES_ENABLED=1. Every bank call goes through the fake bank; clocks are the virtual clock.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { addDays, localAt } from '../src/clock';
import { handleInbound } from '../src/brain/router';
import { advanceTo } from '../src/scheduler/scheduler';
import { syncBank } from '../src/bank/sync';
import { withCurrency } from '../src/money';
import {
  LARGE_PAYMENT_DEFAULT, largeNoteDue, largePaymentOn, largePaymentTurn, largeThreshold,
} from '../src/brain/largePaymentTurn';
import * as lp from '../src/copy/largePayment';
import { largePaymentTemplate, renderTemplate } from '../src/transport/templates';
import type { OutboundMessage, UserState } from '../src/types';
import { bankWorld, type BankItem, type BankWorld } from './support/fakeBank';

const MON = '2026-11-09'; // a Monday
const TUE = addDays(MON, 1);
const WED = addDays(MON, 2);
const at = (day: string, hhmm: string) => localAt(day, hhmm).toISOString();
const TOUCHED = ['LARGE_PAYMENT_ENABLED', 'URGENT_NOTES_ENABLED', 'BANK_REQUIRED', 'OWE_ENABLED'];
let saved: Record<string, string | undefined> = {};
const setEnv = (vars: Record<string, string | undefined>) => {
  for (const [k, v] of Object.entries(vars)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
};
beforeEach(() => {
  saved = Object.fromEntries(TOUCHED.map((k) => [k, process.env[k]]));
  setEnv(Object.fromEntries(TOUCHED.map((k) => [k, undefined])));
});
afterEach(() => setEnv(saved));

const buy = (id: string, day: string, desc: string, pounds: number, hhmm = '11:00'): BankItem =>
  ({ id, at: `${day}T${hhmm}:00Z`, desc, amount: pounds, type: 'DEBIT', category: 'PURCHASE' });
const transfer = (id: string, day: string, desc: string, pounds: number): BankItem =>
  ({ id, at: `${day}T11:00:00Z`, desc, amount: pounds, type: 'DEBIT', category: 'TRANSFER' });
/** A big monthly pay, so today's amount has room for a £240 payment (Sam's own week is £230). */
const pay = (m: string): BankItem => ({ id: `p${m}`, at: `2026-${m}-28T09:00:00Z`, desc: 'BIGCORP LTD SALARY', amount: 9000, type: 'CREDIT', category: 'OTHER' });
const world = (o: { setup?: (b: BankWorld['bank']) => void } = {}) => bankWorld({
  clock: 'virtual', start: at(MON, '09:00'),
  setup: (b) => { b.items.push(...['04', '05', '06', '07', '08', '09', '10'].map(pay)); o.setup?.(b); },
});
const state = (w: BankWorld) => w.store.require(w.userId);
const edit = (w: BankWorld, f: (s: UserState) => void) => { const s = state(w); f(s); w.store.put(s); };
const say = (w: BankWorld, text: string) => handleInbound(w.deps, { userId: w.userId, text, channel: 'simulator' });
const notes = (w: BankWorld): OutboundMessage[] => state(w).outbox.filter((m) => m.kind === 'large_payment');
const figure = (text: string, re: RegExp): string => re.exec(text)?.[1] ?? 'none';

// ---------------------------------------------------------------------------
describe('the switch and the defaults', () => {
  it('LARGE_PAYMENT_ENABLED is on only for exactly "1"; the default is £100 / ₦50,000', () => {
    for (const v of [undefined, '', '0', 'true', ' 1', '1 ', 'yes']) expect(largePaymentOn({ LARGE_PAYMENT_ENABLED: v }), String(v)).toBe(false);
    expect(largePaymentOn({ LARGE_PAYMENT_ENABLED: '1' })).toBe(true);
    expect(LARGE_PAYMENT_DEFAULT).toEqual({ GBP: 10_000, NGN: 5_000_000, USD: 12_500, CAD: 17_500 });
  });

  it('NGN: the default amount is ₦50,000, and a naira amount is set and said in naira', async () => {
    setEnv({ LARGE_PAYMENT_ENABLED: '1' });
    const w = await world();
    edit(w, (s) => { s.profile.currency = 'NGN'; });
    const s = state(w);
    expect(largeThreshold(s)).toBe(5_000_000);
    const r = withCurrency('NGN', () => largePaymentTurn(s, 'tell me about payments over ₦80,000', { currency: 'NGN' }));
    expect(r?.reply).toBe("Done. I'll tell you about payments over ₦80,000.");
    expect(largeThreshold(s)).toBe(8_000_000);
    expect(withCurrency('NGN', () => largePaymentTurn(s, 'stop telling me about big payments', { currency: 'NGN' }))).not.toBeNull();
    expect(withCurrency('NGN', () => largePaymentTurn(s, 'tell me about big payments again', { currency: 'NGN' }))?.reply)
      .toBe("Done. I'll tell you about payments over ₦80,000 again.");
  });
});

// ---------------------------------------------------------------------------
describe('the note', () => {
  it('a £240 card payment in the 13:00 sync: one note, with the amount, the merchant and the "what can I spend today" figure', async () => {
    setEnv({ LARGE_PAYMENT_ENABLED: '1' });
    const w = await world();
    w.bank.items.push(buy('c1', MON, 'CURRYS', 240));
    await advanceTo(w.deps, localAt(MON, '13:05'));
    expect(notes(w).map((m) => m.text)).toEqual(['£240 went to Currys today. That leaves you £74 for today.']);
    const today = await say(w, 'what can I spend today');
    expect(figure(today[0].text, /(£[\d,.]+) left to spend today/)).toBe(figure(notes(w)[0].text, /leaves you (£[\d,.]+) for today/));
    // It was the day's one message: nothing else proactive goes today.
    expect(state(w).flags.lastProactiveDay).toBe(MON);
    await advanceTo(w.deps, localAt(MON, '21:00'));
    expect(notes(w)).toHaveLength(1);
  });

  it('a £900 move to their own savings: no note', async () => {
    setEnv({ LARGE_PAYMENT_ENABLED: '1' });
    const w = await world();
    w.bank.items.push(transfer('s1', MON, 'TO EASY ACCESS SAVER', 900));
    await advanceTo(w.deps, localAt(MON, '21:00'));
    expect(state(w).txns.some((t) => t.id === 'tl_s1')).toBe(true);
    expect(notes(w)).toEqual([]);
  });

  it('a transfer Stash has to ask about (own account or spending?) gets its question, not a note', async () => {
    setEnv({ LARGE_PAYMENT_ENABLED: '1' });
    const w = await world();
    w.bank.items.push(transfer('m1', MON, 'TO MARCUS', 300));
    await advanceTo(w.deps, localAt(TUE, '21:00'));
    expect(state(w).questions.some((q) => q.kind === 'own_or_spend')).toBe(true);
    expect(notes(w)).toEqual([]);
  });

  it('three payments over their amount in one sync: one note naming the largest, "and 2 more"', async () => {
    setEnv({ LARGE_PAYMENT_ENABLED: '1' });
    const w = await world();
    // (Their own amount of £50, so the three stay inside today's figure: an over-budget alert would tell them instead.)
    edit(w, (s) => { s.flags.largePaymentMinor = 5_000; });
    w.bank.items.push(buy('a1', MON, 'ARGOS', 60, '09:30'), buy('a2', MON, 'JOHN LEWIS', 120, '10:00'), buy('a3', MON, 'IKEA', 70, '10:30'));
    await advanceTo(w.deps, localAt(MON, '21:00'));
    const all = notes(w);
    expect(all).toHaveLength(1);
    expect(all[0].text).toMatch(/^£120 went to John Lewis today, and 2 more payments over £50\. That leaves you £\d+ for today\.$/);
  });

  it('the history read at link: no note', async () => {
    setEnv({ LARGE_PAYMENT_ENABLED: '1' });
    const w = await world({ setup: (b) => b.items.push(buy('h1', MON, 'CURRYS', 500, '08:00')) });
    expect(state(w).txns.some((t) => t.id === 'tl_h1')).toBe(true);
    await advanceTo(w.deps, localAt(TUE, '21:00'));
    expect(notes(w)).toEqual([]);
  });

  it('a sync at 22:30 local: held until after 08:00, then said as yesterday', async () => {
    setEnv({ LARGE_PAYMENT_ENABLED: '1' });
    const w = await world();
    await advanceTo(w.deps, localAt(MON, '21:00'));
    w.bank.items.push(buy('n1', MON, 'CURRYS', 240, '22:10'));
    w.setNow(at(MON, '22:30'));
    await syncBank(w.deps, w.userId, w.clock.now(), { reason: 'daily' });
    expect(state(w).txns.some((t) => t.id === 'tl_n1')).toBe(true);
    await advanceTo(w.deps, localAt(TUE, '07:59'));
    expect(notes(w)).toEqual([]);
    await advanceTo(w.deps, localAt(TUE, '08:01'));
    const all = notes(w);
    expect(all).toHaveLength(1);
    expect(all[0].text).toMatch(/^£240 went to Currys yesterday\. That leaves you £\d+ for today\.$/);
    expect(all[0].at).toBe(at(TUE, '08:00'));
  });

  it('the day\'s message has gone: the note waits for the next allowed message', async () => {
    setEnv({ LARGE_PAYMENT_ENABLED: '1' });
    const w = await world();
    edit(w, (s) => { s.flags.lastProactiveDay = MON; });
    w.bank.items.push(buy('c1', MON, 'CURRYS', 240));
    await advanceTo(w.deps, localAt(MON, '21:00'));
    expect(notes(w)).toEqual([]);
    await advanceTo(w.deps, localAt(TUE, '08:05'));
    expect(notes(w).map((m) => m.text)).toEqual([expect.stringMatching(/^£240 went to Currys yesterday\./)]);
  });

  it('STOP: nothing', async () => {
    setEnv({ LARGE_PAYMENT_ENABLED: '1' });
    const w = await world();
    await say(w, 'STOP');
    w.bank.items.push(buy('c1', MON, 'CURRYS', 240));
    await advanceTo(w.deps, localAt(TUE, '21:00'));
    expect(notes(w)).toEqual([]);
  });

  it('paused: nothing', async () => {
    setEnv({ LARGE_PAYMENT_ENABLED: '1' });
    const w = await world();
    await say(w, 'pause');
    w.bank.items.push(buy('c1', MON, 'CURRYS', 240));
    await advanceTo(w.deps, localAt(TUE, '21:00'));
    expect(notes(w)).toEqual([]);
  });

  for (const urgent of [false, true]) {
    it(`locked out (BANK_REQUIRED=1)${urgent ? ', urgent mode' : ''}: a note that was waiting does not go`, async () => {
      setEnv({ LARGE_PAYMENT_ENABLED: '1', ...(urgent ? { URGENT_NOTES_ENABLED: '1' } : {}) });
      const w = await world();
      edit(w, (s) => { s.flags.lastProactiveDay = MON; s.flags.urgentDay = MON; s.flags.urgentCount = 3; });
      w.bank.items.push(buy('c1', MON, 'CURRYS', 240));
      await advanceTo(w.deps, localAt(MON, '21:00'));
      expect(state(w).flags.largePaymentFresh).toEqual(['tl_c1']);
      setEnv({ BANK_REQUIRED: '1' });
      edit(w, (s) => { s.bank!.status = 'needs_relink'; s.bank!.graceFrom = addDays(MON, -30); });
      await advanceTo(w.deps, localAt(TUE, '21:00'));
      expect(notes(w)).toEqual([]);
    });
  }

  it('URGENT_NOTES_ENABLED=1: the note goes at once as its own message, even when the day\'s message has gone', async () => {
    setEnv({ LARGE_PAYMENT_ENABLED: '1', URGENT_NOTES_ENABLED: '1' });
    const w = await world();
    edit(w, (s) => { s.flags.lastProactiveDay = MON; });
    w.bank.items.push(buy('c1', MON, 'CURRYS', 240));
    w.setNow(at(MON, '13:00'));
    const out = await syncBank(w.deps, w.userId, w.clock.now(), { reason: 'daily' });
    expect(out.messages.map((m) => [m.kind, m.text])).toEqual([['large_payment', '£240 went to Currys today. That leaves you £74 for today.']]);
    expect(state(w).flags.urgentCount).toBe(1);
    await advanceTo(w.deps, localAt(TUE, '21:00'));
    expect(notes(w)).toHaveLength(1);
  });

  it('never noted twice: not on a later sync, nor when the same payment comes back under a new id (another bank, a re-link)', async () => {
    setEnv({ LARGE_PAYMENT_ENABLED: '1' });
    const w = await world();
    w.bank.items.push(buy('c1', MON, 'CURRYS', 240));
    await advanceTo(w.deps, localAt(MON, '13:05'));
    expect(notes(w)).toHaveLength(1);
    w.bank.items.push(buy('c1-again', MON, 'CURRYS', 240));
    await advanceTo(w.deps, localAt(TUE, '13:05'));
    expect(state(w).txns.some((t) => t.id === 'tl_c1-again')).toBe(true);
    // Put back on the waiting list by hand: still never noted again.
    edit(w, (s) => { s.flags.largePaymentFresh = ['tl_c1', 'tl_c1-again']; });
    expect(largeNoteDue(state(w), w.clock.now())).toBeNull();
    await advanceTo(w.deps, localAt(WED, '21:00'));
    expect(notes(w)).toHaveLength(1);
  });

  it('a payment older than yesterday that arrives late: no note', async () => {
    setEnv({ LARGE_PAYMENT_ENABLED: '1' });
    const w = await world();
    await advanceTo(w.deps, localAt(WED, '09:00'));
    w.bank.items.push(buy('o1', MON, 'CURRYS', 240));
    await advanceTo(w.deps, localAt(WED, '21:00'));
    expect(state(w).txns.some((t) => t.id === 'tl_o1')).toBe(true);
    expect(notes(w)).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
describe('one message per event, one proactive message a day', () => {
  for (const urgent of [false, true]) {
    it(`an over-budget alert for the same payment went: no note as well, and the payment is marked noted${urgent ? ' (urgent mode)' : ''}`, async () => {
      setEnv({ LARGE_PAYMENT_ENABLED: '1', ...(urgent ? { URGENT_NOTES_ENABLED: '1' } : {}) });
      const w = await bankWorld({ clock: 'virtual', start: at(MON, '09:00') }); // Sam: a £230 week, so £240 tips it over
      w.bank.items.push(buy('c1', MON, 'CURRYS', 240));
      await advanceTo(w.deps, localAt(TUE, '21:00'));
      expect(state(w).outbox.filter((m) => m.kind === 'over_alert')).toHaveLength(1);
      expect(notes(w)).toEqual([]);
      expect(state(w).flags.largePaymentNoted?.map((n) => n.id)).toEqual(['tl_c1']);
      expect(state(w).flags.largePaymentFresh).toBeUndefined();
    });
  }

  it('the daily message already went (a plain 08:30 reminder): the note is never a second proactive message that day', async () => {
    setEnv({ LARGE_PAYMENT_ENABLED: '1' });
    const w = await world();
    await advanceTo(w.deps, localAt(MON, '21:00')); // the sign-up day's linking messages are done
    edit(w, (s) => { s.profile.dailyReminders = true; });
    const from = state(w).outbox.length;
    w.bank.items.push(buy('c1', TUE, 'CURRYS', 240));
    await advanceTo(w.deps, localAt(TUE, '21:00'));
    const sent = (day: string) => state(w).outbox.slice(from).filter((m) => m.at.startsWith(day) && m.kind !== 'over_alert');
    expect(sent(TUE).map((m) => m.kind)).toEqual(['daily_reminder']);
    expect(notes(w)).toEqual([]);
    await advanceTo(w.deps, localAt(WED, '21:00'));
    // Wednesday: one message, the reminder carrying the note.
    const wed = sent(WED);
    expect(wed).toHaveLength(1);
    expect(wed[0].kind).toBe('daily_reminder');
    expect(wed[0].text).toMatch(/£240 went to Currys yesterday\. That leaves you £\d+ for today\./);
  });
});

// ---------------------------------------------------------------------------
describe('chat: the amount, off and on', () => {
  it('"tell me about payments over £250" sets it; "stop..." turns it off; "...again" turns it back on; each with one line', async () => {
    setEnv({ LARGE_PAYMENT_ENABLED: '1' });
    const w = await world();
    expect((await say(w, 'tell me about payments over £250')).map((m) => m.text)).toEqual([lp.largePaymentSet(25_000)]);
    expect(state(w).flags.largePaymentMinor).toBe(25_000);
    w.bank.items.push(buy('c1', MON, 'CURRYS', 240));
    await advanceTo(w.deps, localAt(MON, '21:00'));
    expect(notes(w)).toEqual([]); // under their amount

    expect((await say(w, 'Stop telling me about big payments')).map((m) => m.text)).toEqual(["Done. I won't tell you about big payments any more."]);
    w.bank.items.push(buy('c2', TUE, 'JOHN LEWIS', 300));
    await advanceTo(w.deps, localAt(TUE, '21:00'));
    expect(notes(w)).toEqual([]); // off

    expect((await say(w, 'tell me about big payments again')).map((m) => m.text)).toEqual(["Done. I'll tell you about payments over £250 again."]);
    w.bank.items.push(buy('c3', WED, 'IKEA', 300));
    await advanceTo(w.deps, localAt(WED, '21:00'));
    expect(notes(w).map((m) => m.text)).toEqual([expect.stringMatching(/^£300 went to Ikea today\./)]); // the one from while it was off never comes up
  });

  it('FAIL-SAFE: an amount it cannot read for sure saves nothing; a sentence that is not plainly one of these is routed as before', async () => {
    setEnv({ LARGE_PAYMENT_ENABLED: '1' });
    const w = await world();
    const s = state(w);
    const turn = (t: string) => withCurrency('GBP', () => largePaymentTurn(s, t, { currency: 'GBP' }));
    for (const t of ['tell me about payments over lots', 'tell me about payments over £10-20', 'tell me about payments over £50 and £80', 'tell me about payments over ₦5,000']) {
      expect(turn(t)?.reply, t).toBe(lp.largePaymentUnclear(25_000));
      expect(s.flags.largePaymentMinor, t).toBeUndefined();
    }
    for (const t of ["don't tell me about payments over £50", 'how big was my biggest payment', 'stop', 'I spent £250 on payments']) expect(turn(t), t).toBeNull();
    expect(s.flags.largePaymentOff).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
describe('WhatsApp outside the window', () => {
  it('the template stash_large_payment carries the amount, merchant, day word and today figure', () => {
    const t = largePaymentTemplate({ amount: '£240', merchant: 'Currys', when: 'today', left: '£31' });
    expect(t).toEqual({ name: 'stash_large_payment', vars: ['£240', 'Currys', 'today', '£31'] });
    expect(renderTemplate(t!)).toBe('Big payment: £240 went to Currys today. That leaves you £31 for today.');
  });
});

// ---------------------------------------------------------------------------
describe('switch off', () => {
  it('nothing is kept, nothing is sent, and the chat sentences are not read', async () => {
    const w = await world();
    w.bank.items.push(buy('c1', MON, 'CURRYS', 240), buy('c2', MON, 'JOHN LEWIS', 320));
    await advanceTo(w.deps, localAt(TUE, '21:00'));
    expect(notes(w)).toEqual([]);
    const s = state(w);
    expect(s.flags.largePaymentFresh).toBeUndefined();
    expect(s.flags.largePaymentNoted).toBeUndefined();
    expect(largeNoteDue(s, w.clock.now())).toBeNull();
    for (const t of ['tell me about payments over £250', 'stop telling me about big payments', 'tell me about big payments again']) {
      expect(largePaymentTurn(s, t, { currency: 'GBP' }), t).toBeNull();
    }
    expect(Object.keys(s.flags).filter((k) => k.startsWith('largePayment'))).toEqual([]);
  });

});
