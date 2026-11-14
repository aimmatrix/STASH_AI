// Run 8 task 17.3 (owner question 145): "I owe Jay £20", behind OWE_ENABLED (on only for exactly '1').
//   Read back, then one question "When does Jay need it: today, this week, or no rush?"; the best day from the engine's week figure and
//   payday; a reminder on that day (its own message, brain/urgent.ts); "paid Jay" closes it; a bank payment OUT to a matching name and
//   amount asks "Looks like you paid Jay £20. Mark it done?" and is never done without a yes; "what do I owe"; cancel and undo; 10 open;
//   the split maximum per item. The payment counts as money out once, when the bank shows it. Stash never pays anyone (rule C).
//   With OWE_ENABLED unset every sentence here is answered exactly as before and nothing is stored.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { checkMessage } from '../src/copy/format';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { afterNewTxns } from '../src/brain/events';
import { sendUrgent } from '../src/brain/urgent';
import { tickUser } from '../src/scheduler/scheduler';
import { readNeed, readOweSentence } from '../src/brain/oweTurn';
import { bestPayDay, nextPayday, OWE_MAX_OPEN, type PayDayChoice } from '../src/engine/owe';
import { dayLine } from '../src/copy/owe';
import { signUp } from './support/signUp';
import type { Deps, IncomeStream, OutboundKind, OutboundMessage, SendOptions, Txn } from '../src/types';

afterEach(() => vi.unstubAllEnvs());

const MON = '2026-11-09';
const WED = '2026-11-11';

// ---------------------------------------------------------------------------
// Sentences
// ---------------------------------------------------------------------------

describe('readOweSentence: the sentence table', () => {
  const yes: [string, unknown][] = [
    ['I owe Jay £20', { kind: 'new', name: 'Jay', amountMinor: 2000 }],
    ['i owe jay 20', { kind: 'new', name: 'Jay', amountMinor: 2000 }],
    ['I need to pay Jay back £20 for dinner', { kind: 'new', name: 'Jay', amountMinor: 2000, label: 'dinner' }],
    ['I need to pay back Sam £30', { kind: 'new', name: 'Sam', amountMinor: 3000 }],
    ['I have to pay Priya £12.50 back', { kind: 'new', name: 'Priya', amountMinor: 1250 }],
    ['I owe £15.50 to Priya', { kind: 'new', name: 'Priya', amountMinor: 1550 }],
    ['I still owe Jay Smith £20 for the gig', { kind: 'new', name: 'Jay', amountMinor: 2000, label: 'gig' }],
    ['I owe my mum £50', { kind: 'new', name: 'Mum', amountMinor: 5000 }],
    ['ok I owe Jay £20 thanks', { kind: 'new', name: 'Jay', amountMinor: 2000 }],
    ['I owe Jay £20.', { kind: 'new', name: 'Jay', amountMinor: 2000 }],
    ['paid Jay', { kind: 'paid', name: 'Jay' }],
    ["I've paid Jay back", { kind: 'paid', name: 'Jay' }],
    ['I paid Jay £10', { kind: 'paid', name: 'Jay', amountMinor: 1000 }],
    ['sent Jay the money', { kind: 'paid', name: 'Jay' }],
    ['paid Jay for dinner', { kind: 'paid', name: 'Jay', label: 'dinner' }],
    ['what do I owe', { kind: 'list' }],
    ['who do I owe money to?', { kind: 'list' }],
    ['cancel what I owe Jay', { kind: 'cancel', name: 'Jay' }],
    ["I don't owe Jay anymore", { kind: 'cancel', name: 'Jay' }],
    ['forget the £20 I owe Jay', { kind: 'cancel', name: 'Jay' }],
  ];
  for (const [text, want] of yes) it(`reads "${text}"`, () => expect(readOweSentence(text)).toEqual(want));

  const no = [
    'Jay owes me £20', // the other way round: the split feature's sentence, left exactly as today
    'Jay owes me 25 for the gig',
    'I owe it to myself',
    'how much do I owe on my credit card',
    'I owe £500 on my credit card',
    'I owe the bank £20',
    'I owe HMRC £300',
    'I owe Klarna £40',
    'I owe my friend £20',
    'I owe you one',
    'I owe Jay', // no amount
    'I owe Jay £20 and Sam £10',
    'I owe Jay £20 tomorrow',
    'paid £20 for lunch',
    'spent £20 on dinner with Jay',
    'split £60 dinner with Jay and Priya',
    'who owes me',
    'how much do I owe',
    'I paid Jay £10 and Sam £5',
  ];
  for (const text of no) it(`does not read "${text}"`, () => expect(readOweSentence(text)).toBeNull());
});

describe('readNeed: the answer to "When does Jay need it?"', () => {
  const table: [string, string | null][] = [
    ['today', 'today'], ['Today please', 'today'], ['asap', 'today'], ["it's urgent", 'today'], ['now', 'today'], ['tonight', 'today'],
    ['this week', 'week'], ['by the weekend', 'week'], ['by Friday', 'week'], ['end of the week', 'week'],
    ['no rush', 'no_rush'], ['no hurry', 'no_rush'], ['not urgent', 'no_rush'], ['whenever', 'no_rush'], ['not today', 'no_rush'], ['payday', 'no_rush'],
    ['spent £5 on lunch today', null], ['what can I spend today and tomorrow and the day after that', null], ['hello', null], ['yes', null],
  ];
  for (const [text, want] of table) it(`"${text}" -> ${want}`, () => expect(readNeed(text)).toBe(want));
});

// ---------------------------------------------------------------------------
// The best day, over fixture weeks (engine figures only)
// ---------------------------------------------------------------------------

describe('bestPayDay over fixture weeks (Mon 9 to Sun 15 Nov 2026, week figure £230)', () => {
  const plan = { weekEnd: '2026-11-15', budget: 23000 };
  const line = (c: PayDayChoice, amount = 2000, today = WED) => {
    const l = dayLine(c, { name: 'Jay', amount, currency: 'GBP', today });
    expect(checkMessage(l.text, l.asks ? 'question' : 'reply'), l.text).toEqual([]);
    return l;
  };

  it('fits today: today, and says what is left for the week', () => {
    const c = bestPayDay({ amountMinor: 2000, need: 'no_rush', today: WED, plan, day: { remainingWeek: 6100 }, payday: '2026-11-13' });
    expect(c).toEqual({ kind: 'today_fits', day: WED, left: 4100 });
    expect(line(c)).toEqual({ text: 'You can pay Jay £20 today and still have £41 for the week. Pay in your own bank app, then say "paid Jay".', asks: false });
  });

  it('exactly fits (leaves £0): today', () => {
    expect(bestPayDay({ amountMinor: 2000, need: 'week', today: WED, plan, day: { remainingWeek: 2000 }, payday: undefined }).kind).toBe('today_fits');
  });

  it('this week, does not fit, payday on Friday: Friday (payday), and asks to remind', () => {
    const c = bestPayDay({ amountMinor: 2000, need: 'week', today: WED, plan, day: { remainingWeek: 800 }, payday: '2026-11-13' });
    expect(c).toEqual({ kind: 'later', day: '2026-11-13', over: 1200, payday: true, big: false });
    expect(line(c)).toEqual({ text: 'Paying today puts you £12 over this week. Friday (payday) is better. Remind you then?', asks: true });
  });

  it('urgent ("today") always wins, and says what it does to the week', () => {
    const c = bestPayDay({ amountMinor: 2000, need: 'today', today: WED, plan, day: { remainingWeek: 800 }, payday: '2026-11-13' });
    expect(c).toEqual({ kind: 'today_over', day: WED, over: 1200, need: 'today' });
    expect(line(c).text).toBe('Paying Jay £20 today puts you £12 over this week, so the rest of the week is tighter. Say "paid Jay" once it\'s done.');
  });

  it('this week, no payday this week: today, saying any day this week does the same', () => {
    const c = bestPayDay({ amountMinor: 2000, need: 'week', today: WED, plan, day: { remainingWeek: 800 }, payday: '2026-11-30' });
    expect(c).toEqual({ kind: 'today_over', day: WED, over: 1200, need: 'week' });
    expect(line(c).text).toContain('puts you £12 over it, whichever day you pay');
  });

  it('no rush, payday in next week: payday', () => {
    const c = bestPayDay({ amountMinor: 2000, need: 'no_rush', today: WED, plan, day: { remainingWeek: 800 }, payday: '2026-11-20' });
    expect(c).toEqual({ kind: 'later', day: '2026-11-20', over: 1200, payday: true, big: false });
    expect(line(c).text).toBe('Paying today puts you £12 over this week. Fri 20 Nov (payday) is better. Remind you then?');
  });

  it('no rush, payday this Friday: still next week (a payment counts in the week it lands; next week has room)', () => {
    const c = bestPayDay({ amountMinor: 2000, need: 'no_rush', today: WED, plan, day: { remainingWeek: 800 }, payday: '2026-11-13' });
    expect(c).toEqual({ kind: 'later', day: '2026-11-16', over: 1200, payday: false, big: false });
    expect(line(c).text).toBe('Paying today puts you £12 over this week. Monday is better. Remind you then?');
  });

  it('no rush, more than a whole week: payday, and says so', () => {
    const c = bestPayDay({ amountMinor: 30000, need: 'no_rush', today: WED, plan, day: { remainingWeek: 800 }, payday: '2026-11-30' });
    expect(c).toEqual({ kind: 'later', day: '2026-11-30', over: 29200, payday: true, big: true });
    expect(line(c, 30000).text).toBe("Paying today puts you £292 over this week, and £300 is more than a whole week's money. Mon 30 Nov (payday) is the easiest day. Remind you then?");
  });

  it('already over this week: the over figure counts from the week as it stands', () => {
    const c = bestPayDay({ amountMinor: 2000, need: 'today', today: WED, plan, day: { remainingWeek: -500 }, payday: undefined });
    expect(c).toEqual({ kind: 'today_over', day: WED, over: 2500, need: 'today' });
  });

  it('nextPayday: the next counted pay after today (monthly and weekly), never today, never an uncounted one', () => {
    const s = (o: Partial<IncomeStream>): IncomeStream => ({
      id: 'i', key: 'k', label: 'Pay', kind: 'salary', cadence: 'monthly', pattern: 'fixed', typicalAmount: 100000, weeklyEstimate: 23000,
      txnIds: [], confidence: 1, status: 'confirmed', counted: true, reasons: [], ...o,
    });
    expect(nextPayday([s({ nextExpected: '2026-11-30', dayOfMonth: 30 })], WED)).toBe('2026-11-30');
    expect(nextPayday([s({ cadence: 'weekly', nextExpected: '2026-11-06' })], WED)).toBe('2026-11-13');
    expect(nextPayday([s({ cadence: 'weekly', nextExpected: '2026-11-11' })], WED)).toBe('2026-11-18');
    expect(nextPayday([s({ counted: false, nextExpected: '2026-11-13' })], WED)).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// The chat, end to end
// ---------------------------------------------------------------------------

interface Sent { kind: OutboundKind; text: string; opts?: SendOptions }

async function world(o: { owe?: string; split?: boolean } = {}) {
  if (o.owe !== undefined) vi.stubEnv('OWE_ENABLED', o.owe);
  if (o.split) vi.stubEnv('SPLIT_ENABLED', '1');
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const rec = createRecordingSender(store, clock);
  const sent: Sent[] = [];
  const send = async (userId: string, kind: OutboundKind, text: string, opts?: SendOptions): Promise<OutboundMessage> => {
    const m = await rec(userId, kind, text);
    sent.push({ kind, text, ...(opts ? { opts } : {}) });
    return m;
  };
  const deps: Deps = { store, clock, llm: null, send };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  st.flags.onboardingQuestionsAsked = 3;
  st.profile.trialEndsAt = '2027-06-01T12:00:00.000Z';
  clock.set(londonAt(WED, '12:00').toISOString());
  refresh(st, clock.now());
  store.put(st);
  sent.length = 0;
  const s = () => store.require(userId);
  const say = async (text: string) => {
    const from = sent.length;
    await handleInbound(deps, { userId, text, channel: 'simulator' });
    return sent.slice(from);
  };
  const reply = async (text: string) => (await say(text)).map((m) => m.text).join('\n');
  const week = () => { const d = refresh(s(), clock.now()).day; return d.spentBeforeToday + d.spentToday; };
  const remaining = () => refresh(s(), clock.now()).day.remainingWeek;
  const land = (t: Txn) => afterNewTxns(deps, userId, [t], { source: 'bank' });
  const spend = (pence: number, id = 'big') => { const x = s(); x.txns.push({ id, date: WED, amount: -pence, description: 'CURRYS', type: 'card', category: 'Shopping' }); store.put(x); };
  const set = (day: string, hhmm: string) => clock.set(londonAt(day, hhmm).toISOString());
  const urgentNow = async () => { const out = await sendUrgent(deps, s(), clock.now()); store.put(s()); return out; };
  return { store, clock, deps, userId, sent, s, say, reply, week, remaining, land, spend, set, urgentNow };
}

const payOut = (id: string, payee: string, pence = 2000, o: Partial<Txn> = {}): Txn => ({ id, date: WED, amount: -pence, description: payee, counterparty: payee, type: 'faster_payment', ...o });

function clean(messages: readonly { kind: OutboundKind; text: string }[]) {
  for (const m of messages) expect(checkMessage(m.text, m.kind), m.text).toEqual([]);
}

describe('OWE_ENABLED=1: the conversation', () => {
  it('"I owe Jay £20 for dinner": read back with the one question; "today" fits: today, with what is left', async () => {
    const w = await world({ owe: '1' });
    const before = w.week();
    const first = await w.say('I owe Jay £20 for dinner');
    expect(first).toEqual([{ kind: 'question', text: 'Got it: you owe Jay £20 for dinner. When does Jay need it: today, this week, or no rush?' }]);
    expect(w.s().owes).toMatchObject([{ name: 'Jay', amountMinor: 2000, label: 'dinner', status: 'open', createdDay: WED }]);
    expect(w.s().flow).toMatchObject({ type: 'owe', awaiting: 'when' });
    const second = await w.say('today');
    expect(second).toEqual([{ kind: 'reply', text: `You can pay Jay £20 today and still have £${(w.remaining() - 2000) / 100} for the week. Pay in your own bank app, then say "paid Jay".` }]);
    expect(w.s().flow).toBeUndefined();
    expect(w.s().owes![0]).toMatchObject({ need: 'today', payOn: WED });
    expect(w.s().owes![0].remindOn).toBeUndefined();
    expect(w.week()).toBe(before); // a record is never a spend
    clean([...first, ...second]);
  });

  it('"I need to pay Jay back £50", not fitting, no rush: Monday is better; yes sets one reminder that goes on Monday after 9:00, once', async () => {
    const w = await world({ owe: '1' });
    w.spend(w.remaining() - 3000); // £30 left this week
    await w.say('I need to pay Jay back £50');
    const day = await w.say('no rush');
    expect(day).toEqual([{ kind: 'question', text: 'Paying today puts you £20 over this week. Monday is better. Remind you then?' }]);
    expect(await w.reply('yes')).toBe("Done, I'll remind you on Monday.");
    expect(w.s().owes![0]).toMatchObject({ payOn: '2026-11-16', remindOn: '2026-11-16' });
    w.set('2026-11-15', '12:00');
    expect(await w.urgentNow()).toEqual([]);
    w.set('2026-11-16', '08:30');
    expect(await w.urgentNow()).toEqual([]);
    w.set('2026-11-16', '09:30');
    const out = await w.urgentNow();
    expect(out.map((m) => [m.kind, m.text])).toEqual([['owe_reminder', "Reminder: you said you owe Jay £50. Pay them in your own bank app, then tell me and I'll tick it off."]]);
    expect(await w.urgentNow()).toEqual([]);
    clean(w.sent);
  });

  it('a no to "Remind you then?" sets nothing; the scheduler tick never sends a reminder that was not asked for', async () => {
    const w = await world({ owe: '1' });
    w.spend(w.remaining() - 1000);
    await w.say('I owe Jay £20');
    await w.say('no rush');
    expect(await w.reply('no')).toBe('OK, no reminder. Say "paid Jay" when it\'s done.');
    w.set('2026-11-16', '10:00');
    expect(await tickUser(w.deps, w.userId, w.clock.now())).toEqual(expect.not.arrayContaining([expect.objectContaining({ kind: 'owe_reminder' })]));
  });

  it('the reminder also goes from the real-clock tick (OWE_ENABLED alone, URGENT_NOTES_ENABLED unset)', async () => {
    const w = await world({ owe: '1' });
    w.spend(w.remaining() - 1000);
    await w.say('I owe Jay £20');
    await w.say('no rush');
    await w.say('yes');
    w.set('2026-11-16', '10:00');
    const out = await tickUser(w.deps, w.userId, w.clock.now());
    expect(out.filter((m) => m.kind === 'owe_reminder').map((m) => m.text)).toEqual(["Reminder: you said you owe Jay £20. Pay them in your own bank app, then tell me and I'll tick it off."]);
  });

  it('"today" when it does not fit: today wins, and Stash says what it does to the week', async () => {
    const w = await world({ owe: '1' });
    w.spend(w.remaining() - 800);
    await w.say('I owe Jay £20');
    expect(await w.reply('asap')).toBe('Paying Jay £20 today puts you £12 over this week, so the rest of the week is tighter. Say "paid Jay" once it\'s done.');
    expect(w.s().flow).toBeUndefined();
  });

  it('an answer that is not one drops the question and is read as before (the record stays, with no day)', async () => {
    const w = await world({ owe: '1' });
    await w.say('I owe Jay £20');
    const other = await w.reply('spent £5 on lunch');
    expect(other).toContain('£5');
    expect(w.s().flow?.type).not.toBe('owe');
    expect(w.s().owes![0]).toMatchObject({ status: 'open' });
    expect(w.s().owes![0].need).toBeUndefined();
  });

  it('"paid Jay" closes it (logs nothing); a part, too much, undo', async () => {
    const w = await world({ owe: '1' });
    await w.say('I owe Jay £20 for dinner');
    await w.say('today');
    const before = w.week();
    expect(await w.reply('I paid Jay £5')).toBe('Noted £5 paid to Jay. You still owe £15.');
    expect(await w.reply('paid Jay £50')).toBe('You only owe Jay £15. Say "paid Jay" when it\'s all paid.');
    expect(await w.reply("I've paid Jay back")).toBe("Ticked off: you've paid Jay £20 for dinner.");
    expect(w.s().owes![0]).toMatchObject({ status: 'paid', paidMinor: 2000 });
    expect(w.week()).toBe(before);
    expect(await w.reply('undo')).toBe('You owe Jay £15 again.');
    expect(w.s().owes![0]).toMatchObject({ status: 'open', paidMinor: 500 });
  });

  it('"paid Jay" with nothing owed to Jay is read exactly as before', async () => {
    const off = await world();
    const a = await off.reply('paid Jay £10');
    vi.unstubAllEnvs();
    const on = await world({ owe: '1' });
    expect(await on.reply('paid Jay £10')).toBe(a);
  });

  it('"what do I owe" lists them; with none it is read as before (bills due)', async () => {
    const off = await world();
    const bills = await off.reply('what do I owe');
    vi.unstubAllEnvs();
    const w = await world({ owe: '1' });
    expect(await w.reply('what do I owe')).toBe(bills);
    await w.say('I owe Jay £20 for dinner');
    await w.say('no rush'); // fits: today
    await w.say('I owe Priya £7.50');
    const list = await w.reply('what do I owe');
    expect(list).toBe('You owe: Jay £20 for dinner (today), Priya £7.50. Say "paid Jay" when one is done.');
    clean(w.sent);
  });

  it('cancel and undo, as for splits', async () => {
    const w = await world({ owe: '1' });
    await w.say('I owe Jay £20');
    expect(await w.reply('cancel what I owe Jay')).toBe("Done, I've taken the £20 you owe Jay off your list.");
    expect(w.s().owes![0].status).toBe('cancelled');
    expect(w.s().flow).toBeUndefined();
    expect(await w.reply('undo')).toBe('You owe Jay £20 again.');
    expect(w.s().owes![0].status).toBe('open');
    const v = await world({ owe: '1' });
    await v.say('I owe Sam £9');
    expect(await v.reply('undo')).toBe('Removed the £9 you owe Sam.');
    expect(v.s().owes).toBeUndefined();
    expect(v.s().flow).toBeUndefined();
  });

  it('a named undo: the "Do you mean" line gives words that work when typed', async () => {
    const w = await world({ owe: '1' });
    await w.say('I owe Jay £20');
    await w.say('today');
    expect(await w.reply('undo')).toBe('Do you mean the £20 you owe Jay? Say "undo the £20 I owe Jay".');
    expect(await w.reply('undo the £20 I owe Jay')).toBe('Removed the £20 you owe Jay.');
    expect(w.s().owes).toBeUndefined();
  });

  it('limits: 10 open, and the split maximum per item', async () => {
    const w = await world({ owe: '1' });
    for (let i = 0; i < OWE_MAX_OPEN; i++) await w.say(`I owe Jay £${i + 1}`);
    expect(w.s().owes).toHaveLength(OWE_MAX_OPEN);
    expect(await w.reply('I owe Sam £5')).toBe('You\'ve got 10 things owed already. Tick one off first, like "paid Jay".');
    const v = await world({ owe: '1' });
    expect(await v.reply('I owe Jay £2000.01')).toBe('I can only keep track of amounts up to £2,000.');
    expect(v.s().owes).toBeUndefined();
  });

  it('"Jay owes me £20" is not this feature: answered exactly as with the switch off (split on and off)', async () => {
    for (const split of [false, true]) {
      const off = await world({ split });
      const a = await off.reply('Jay owes me £20');
      const stateOff = off.s();
      vi.unstubAllEnvs();
      const on = await world({ owe: '1', split });
      expect(await on.reply('Jay owes me £20')).toBe(a);
      expect(on.s().owes).toBeUndefined();
      expect(JSON.stringify(on.s().splits)).toBe(JSON.stringify(stateOff.splits));
      vi.unstubAllEnvs();
    }
  });

  it('with SPLIT_ENABLED=1 too, "I owe Jay £20" is this feature (no longer the split line "I only keep track of money people owe you")', async () => {
    const w = await world({ owe: '1', split: true });
    expect(await w.reply('I owe Jay £20')).toContain('When does Jay need it:');
  });
});

describe('a bank payment out to Jay: asks, never done without a yes, counted once', () => {
  async function owing() {
    const w = await world({ owe: '1' });
    await w.say('I owe Jay £20 for dinner');
    await w.say('no rush');
    return w;
  }

  it('a payment to JAY OKAFOR for £20: "Looks like you paid Jay £20. Mark it done?"; open until yes; the week counts it once', async () => {
    const w = await owing();
    const before = w.week();
    const out = await w.land(payOut('p1', 'JAY OKAFOR'));
    expect(out.filter((m) => m.kind === 'question').map((m) => m.text)).toEqual(['Looks like you paid Jay £20. Mark it done?']);
    expect(w.s().owes![0].status).toBe('open');
    expect(w.week()).toBe(before + 2000);
    expect(await w.urgentNow()).toEqual([]); // asked once
    expect(await w.reply('yes')).toBe("Ticked off: you've paid Jay £20 for dinner.");
    expect(w.s().owes![0]).toMatchObject({ status: 'paid', paidTxnId: 'p1' });
    for (let i = 0; i < 3; i++) refresh(w.s(), w.clock.now());
    expect(w.week()).toBe(before + 2000);
    expect(await w.reply('undo')).toBe('You owe Jay £20 again.');
    expect(w.week()).toBe(before + 2000);
    clean(w.sent);
  });

  it('a no leaves it open and never asks about that payment again', async () => {
    const w = await owing();
    await w.land(payOut('p1', 'J OKAFOR'));
    expect(await w.reply('no')).toBe('OK, it stays open. Say "paid Jay" when it\'s done.');
    expect(w.s().owes![0]).toMatchObject({ status: 'open', notTxnIds: ['p1'] });
    expect(await w.urgentNow()).toEqual([]);
    w.set('2026-11-12', '12:00');
    expect(await w.urgentNow()).toEqual([]);
  });

  it('no question for a business, another name, another amount, money in, or an own-account move', async () => {
    const w = await owing();
    for (const t of [
      payOut('b1', 'JAY CAFE LTD'), payOut('b2', 'PRIYA SHAH'), payOut('b3', 'JAY OKAFOR', 1999),
      payOut('b4', 'JAY OKAFOR', -2000), payOut('b5', 'JAY OKAFOR', 2000, { type: 'transfer_own' }),
    ]) {
      const out = await w.land(t);
      expect(out.filter((m) => m.text.includes('Mark it done')), t.id).toEqual([]);
    }
    expect(w.s().owes![0].check).toBeUndefined();
  });

  it('"paid Jay" first, then the bank payment: no question, counted once', async () => {
    const w = await owing();
    await w.say('paid Jay');
    const before = w.week();
    const out = await w.land(payOut('p1', 'JAY OKAFOR'));
    expect(out.filter((m) => m.text.includes('Mark it done'))).toEqual([]);
    expect(w.week()).toBe(before + 2000);
  });

  it('a yes long after (over 24 hours) is not read as the answer', async () => {
    const w = await owing();
    await w.land(payOut('p1', 'JAY OKAFOR'));
    w.set('2026-11-12', '13:00');
    await w.say('yes');
    expect(w.s().owes![0].status).toBe('open');
  });

  it('the reminder is held while the payment is being asked about', async () => {
    const w = await world({ owe: '1' });
    w.spend(w.remaining() - 1000);
    await w.say('I owe Jay £20');
    await w.say('no rush');
    await w.say('yes');
    w.set('2026-11-16', '10:00');
    await w.land(payOut('p1', 'JAY OKAFOR', 2000, { date: '2026-11-16' }));
    const out = await w.urgentNow();
    expect(out.filter((m) => m.kind === 'owe_reminder')).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Switch off: unchanged
// ---------------------------------------------------------------------------

describe('OWE_ENABLED unset (or not exactly "1"): every sentence answered exactly as before, nothing stored', () => {
  const script = [
    'I owe Jay £20', 'today', 'I need to pay Jay back £20 for dinner', 'no rush', 'yes', 'what do I owe', 'paid Jay', 'I paid Jay £10',
    'cancel what I owe Jay', "I don't owe Jay anymore", 'Jay owes me £20', 'I owe it to myself', 'how much do I owe on my credit card', 'undo',
  ];

  async function run(owe: string | undefined, split: boolean) {
    const w = await world({ ...(owe !== undefined ? { owe } : {}), split });
    const replies: string[] = [];
    for (const text of script) replies.push(await w.reply(text));
    await w.land(payOut('p1', 'JAY OKAFOR'));
    w.set('2026-11-16', '10:00');
    await tickUser(w.deps, w.userId, w.clock.now());
    // (message ids carry a process-wide counter, so they differ between two worlds in one process: masked, nothing else is)
    const state = JSON.stringify(w.s()).replace(/"(in|out)_[a-z0-9]+_[a-z0-9]+"/g, '"$1_id"');
    const sent = JSON.stringify(w.sent);
    vi.unstubAllEnvs();
    return { replies, state, sent, owes: w.s().owes };
  }

  for (const split of [false, true]) {
    it(`replies, messages and state are identical for unset, '0', 'true' and ' 1' (SPLIT_ENABLED ${split ? 'on' : 'off'})`, async () => {
      const base = await run(undefined, split);
      expect(base.owes).toBeUndefined();
      expect(base.state).not.toContain('"owe');
      for (const v of ['0', 'true', ' 1']) {
        const other = await run(v, split);
        expect(other.replies, v).toEqual(base.replies);
        expect(other.state, v).toBe(base.state);
        expect(other.sent, v).toBe(base.sent);
      }
    });
  }

  it('records saved while it was on: nothing is sent and nothing read once it is off', async () => {
    const w = await world({ owe: '1' });
    w.spend(w.remaining() - 1000);
    await w.say('I owe Jay £20');
    await w.say('no rush');
    await w.say('yes');
    vi.unstubAllEnvs();
    w.set('2026-11-16', '10:00');
    expect(await w.urgentNow()).toEqual([]);
    const out = await tickUser(w.deps, w.userId, w.clock.now());
    expect(out.filter((m) => m.kind === 'owe_reminder')).toEqual([]);
    expect(await w.land(payOut('p1', 'JAY OKAFOR', 2000, { date: '2026-11-16' }))).toEqual(expect.not.arrayContaining([expect.objectContaining({ text: expect.stringContaining('Mark it done') })]));
  });
});
