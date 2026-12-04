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
import { textPartLinks } from '../src/engine/owe';
import { bestPayDay, nextPayday, OWE_MAX_OPEN, type PayDayChoice } from '../src/engine/owe';
import { dayLine } from '../src/copy/owe';
import { signUp } from './support/signUp';
import type { Deps, IncomeStream, OutboundKind, OutboundMessage, OweRecord, SendOptions, SendRoute, Txn } from '../src/types';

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
    ['who do I owe money to?', { kind: 'list', people: true }],
    ['cancel what I owe Jay', { kind: 'cancel', name: 'Jay' }],
    ['I owe Mr Jay Okafor £20', { kind: 'new', name: 'Jay', amountMinor: 2000 }], // finding 4: a title is skipped
    ['I owe Zara £15', { kind: 'new', name: 'Zara', amountMinor: 1500 }], // a shop name that is also a first name stays a friend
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
    // review round 1, finding 4: lenders, banks, cards, telcos, utilities, shops; a title with a surname only
    'I owe Barclaycard £200', 'I owe Santander £50', 'I owe Lloyds £30', 'I owe Nationwide £40', 'I owe Sky £45', 'I owe Vodafone £25',
    'I owe Steam £10', 'I owe Next £60', 'I owe British Gas £80', 'I owe Virgin Media £35', 'I owe Capital One £100', 'I owe Amex £300',
    'I owe Octopus £70', 'I owe EE £20', 'I owe Thames Water £30', 'I owe Tesco £12', 'I owe Dr Smith £20', 'I owe Mrs Patel £15',
    'paid Dr', 'I need to pay back Barclaycard £50',
  ];
  for (const text of no) it(`does not read "${text}"`, () => expect(readOweSentence(text)).toBeNull());
});

describe('readNeed: only a short answer to "When does Jay need it?" (review round 1, finding 3)', () => {
  // WED = Wed 11 Nov 2026
  const table: [string, unknown][] = [
    ['today', { need: 'today' }], ['Today please', { need: 'today' }], ['asap', { need: 'today' }], ["it's urgent", { need: 'today' }],
    ['now', { need: 'today' }], ['tonight', { need: 'today' }], ['ok asap', { need: 'today' }], ['Wednesday', { need: 'today' }],
    ['this week', { need: 'week' }], ['by the weekend', { need: 'week' }], ['end of the week', { need: 'week' }],
    ['no rush', { need: 'no_rush' }], ['no hurry', { need: 'no_rush' }], ['not urgent', { need: 'no_rush' }], ['whenever', { need: 'no_rush' }],
    ['not today', { need: 'no_rush' }], ['payday', { need: 'no_rush' }], ['end of the month', { need: 'no_rush' }],
    ['tomorrow', { need: 'day', by: '2026-11-12' }], ['friday', { need: 'day', by: '2026-11-13' }], ['by Friday', { need: 'day', by: '2026-11-13' }],
    ['next friday', { need: 'day', by: '2026-11-20' }], ['on Monday', { need: 'day', by: '2026-11-16' }], ['by tomorrow please', { need: 'day', by: '2026-11-12' }],
    // ordinary messages go back to the router
    ['how much can I spend today', null], ['I spent loads today', null], ["what's left this week", null], ['how am I doing this week', null],
    ['spent £5 on lunch today', null], ['today?', null], ['what can I spend today and tomorrow', null], ['hello', null], ['yes', null],
    ['next tomorrow', null], ['friday at 5', null],
  ];
  for (const [text, want] of table) it(`"${text}" -> ${JSON.stringify(want)}`, () => expect(readNeed(text, WED)).toEqual(want));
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
    // (16 Nov 2026: "no rush" is said back, so "today" does not read as a deadline)
    expect(c).toEqual({ kind: 'today_fits', day: WED, left: 4100, need: 'no_rush' });
    expect(line(c)).toEqual({ text: 'No rush then. Paying Jay £20 today would still leave £41 for the week. Pay in your own bank app, then say "paid Jay".', asks: false });
    const week = bestPayDay({ amountMinor: 2000, need: 'week', today: WED, plan, day: { remainingWeek: 6100 }, payday: '2026-11-13' });
    expect(line(week)).toEqual({ text: 'You can pay Jay £20 today and still have £41 for the week. Pay in your own bank app, then say "paid Jay".', asks: false });
  });

  it('exactly fits (leaves £0): today', () => {
    expect(bestPayDay({ amountMinor: 2000, need: 'week', today: WED, plan, day: { remainingWeek: 2000 }, payday: undefined }).kind).toBe('today_fits');
  });

  it('this week, does not fit, payday on Friday: says honestly it is over whichever day, Friday has the money; offers Friday (finding 5)', () => {
    const c = bestPayDay({ amountMinor: 2000, need: 'week', today: WED, plan, day: { remainingWeek: 800 }, payday: '2026-11-13' });
    expect(c).toEqual({ kind: 'week_over', day: '2026-11-13', over: 1200, payday: true });
    expect(line(c)).toEqual({ text: "Paying Jay £20 this week puts you £12 over, whichever day you pay. Friday is payday, so you'll have the money then. Remind you Friday?", asks: true });
    expect(line(c).text).not.toContain('better');
  });

  it('urgent ("today") always wins, and says what it does to the week', () => {
    const c = bestPayDay({ amountMinor: 2000, need: 'today', today: WED, plan, day: { remainingWeek: 800 }, payday: '2026-11-13' });
    expect(c).toEqual({ kind: 'today_over', day: WED, over: 1200, need: 'today' });
    expect(line(c).text).toBe('Paying Jay £20 today puts you £12 over this week, so the rest of the week is tighter. Say "paid Jay" once it\'s done.');
  });

  it('this week, no payday this week: the last day of the week is offered for a reminder (finding 5); on Sunday itself, today', () => {
    const c = bestPayDay({ amountMinor: 2000, need: 'week', today: WED, plan, day: { remainingWeek: 800 }, payday: '2026-11-30' });
    expect(c).toEqual({ kind: 'week_over', day: '2026-11-15', over: 1200, payday: false });
    expect(line(c)).toEqual({ text: 'Paying Jay £20 this week puts you £12 over, whichever day you pay. Remind you Sunday?', asks: true });
    const sun = bestPayDay({ amountMinor: 2000, need: 'week', today: '2026-11-15', plan, day: { remainingWeek: 800 }, payday: undefined });
    expect(sun).toEqual({ kind: 'today_over', day: '2026-11-15', over: 1200, need: 'week' });
    expect(line(sun, 2000, '2026-11-15').text).toBe('Paying Jay £20 today puts you £12 over this week. Say "paid Jay" once it\'s done.'); // N2
  });

  it('a named day this week (finding 3): that day, fitting or saying how far over, and offers a reminder that day', () => {
    const fits = bestPayDay({ amountMinor: 2000, need: 'day', by: '2026-11-13', today: WED, plan, day: { remainingWeek: 6100 }, payday: undefined });
    expect(fits).toEqual({ kind: 'by', day: '2026-11-13', left: 4100, sameWeek: true, payday: false });
    expect(line(fits).text).toBe("Friday works: you'll still have £41 for the week. Remind you Friday?");
    const over = bestPayDay({ amountMinor: 2000, need: 'day', by: '2026-11-12', today: WED, plan, day: { remainingWeek: 800 }, payday: '2026-11-12' });
    expect(over).toEqual({ kind: 'by', day: '2026-11-12', left: -1200, sameWeek: true, payday: true });
    expect(line(over).text).toBe('Paying Jay £20 by tomorrow (payday) puts you £12 over this week. Remind you tomorrow?');
  });

  it('a named day in a later week: that week\'s whole figure', () => {
    const next = bestPayDay({ amountMinor: 2000, need: 'day', by: '2026-11-20', today: WED, plan, day: { remainingWeek: 800 }, payday: undefined });
    expect(next).toEqual({ kind: 'by', day: '2026-11-20', left: 21000, sameWeek: false, payday: false });
    expect(line(next).text).toBe('Fri 20 Nov works: that week has room for it. Remind you on Fri 20 Nov?');
    const big = bestPayDay({ amountMinor: 30000, need: 'day', by: '2026-11-20', today: WED, plan, day: { remainingWeek: 800 }, payday: undefined });
    expect(line(big, 30000).text).toBe("£300 is more than a whole week's money, so paying on Fri 20 Nov puts you £70 over that week. Remind you on Fri 20 Nov?");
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

async function world(o: { owe?: string; split?: boolean; urgent?: boolean; route?: () => SendRoute } = {}) {
  if (o.owe !== undefined) vi.stubEnv('OWE_ENABLED', o.owe);
  if (o.split) vi.stubEnv('SPLIT_ENABLED', '1');
  if (o.urgent) vi.stubEnv('URGENT_NOTES_ENABLED', '1');
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const rec = createRecordingSender(store, clock);
  const sent: Sent[] = [];
  const send = Object.assign(async (userId: string, kind: OutboundKind, text: string, opts?: SendOptions): Promise<OutboundMessage> => {
    const m = await rec(userId, kind, text);
    sent.push({ kind, text, ...(opts ? { opts } : {}) });
    return m;
  }, o.route ? { route: () => o.route!() } : {});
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

  // Merge M6 (MR3a findings 4, 10): "Remind you then?" takes only the one reader's yes: "yes..", "yes 👎", "remind me 🤔" set nothing.
  it('"Remind you then?" × "yes..", "yes 👎", "remind me 🤔": no reminder set', async () => {
    for (const doubt of ['yes..', 'yes 👎', 'remind me 🤔']) {
      const w = await world({ owe: '1' });
      w.spend(w.remaining() - 3000);
      await w.say('I need to pay Jay back £50');
      await w.say('no rush');
      await w.say(doubt);
      expect(w.s().owes![0].remindOn, doubt).toBeUndefined();
    }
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
    // (16 Nov 2026: the bracket says when the friend needs it, not the best day to pay)
    expect(list).toBe('You owe: Jay £20 for dinner (no rush), Priya £7.50. Say "paid Jay" when one is done.');
    // (16 Nov 2026: with everything paid or taken off, someone who has used the list is told it is empty)
    await w.say('paid Jay');
    await w.say('cancel what I owe Priya');
    expect(await w.reply('what do I owe')).toBe("You don't owe anyone right now.");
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

  it('a named undo still works; a bare undo after another change asks one yes/no (polish run)', async () => {
    const w = await world({ owe: '1' });
    await w.say('I owe Jay £20');
    await w.say('today');
    expect(await w.reply('undo')).toBe('Undo the £20 you owe Jay? Reply yes or no.');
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

  // Merge M6 (MR3a findings 4, 10): the owe asks read a yes or no by the one reader (replyRead.ts): a doubtful yes is never "done".
  it('"Mark it done?" × "yes 👎", "yes..", "yes?", "yes can you wait": still open; then "yes" ticks it off once', async () => {
    for (const doubt of ['yes 👎', 'yes..', 'yes?', 'yes can you wait']) {
      const w = await owing();
      await w.land(payOut('p1', 'JAY OKAFOR'));
      await w.say(doubt);
      expect(w.s().owes![0].status, doubt).toBe('open');
      expect(await w.reply('yes'), doubt).toBe("Ticked off: you've paid Jay £20 for dinner.");
      expect(w.s().owes![0].status, doubt).toBe('paid');
    }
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

// ---------------------------------------------------------------------------
// Review round 1
// ---------------------------------------------------------------------------

describe('review round 1', () => {
  it('finding 1: a part told by text, then the same payment on the bank: not asked about; the next payment is, and only it closes the record', async () => {
    const w = await world({ owe: '1' });
    await w.say('I owe Jay £20');
    await w.say('today');
    expect(await w.reply('I paid Jay £10')).toBe('Noted £10 paid to Jay. You still owe £10.');
    const before = w.week();
    const first = await w.land(payOut('p1', 'JAY OKAFOR', 1000));
    expect(first.filter((m) => m.text.includes('Mark it done'))).toEqual([]);
    const r = () => w.s().owes![0];
    expect(r()).toMatchObject({ status: 'open', paidMinor: 1000, payments: [{ minor: 1000, via: 'text', txnId: 'p1' }] });
    expect(r().check).toBeUndefined();
    expect(w.week()).toBe(before + 1000); // the bank payment counts once; the text part added nothing
    const second = await w.land(payOut('p2', 'JAY OKAFOR', 1000));
    expect(second.filter((m) => m.kind === 'question').map((m) => m.text)).toEqual(['Looks like you paid Jay £10. Mark it done?']);
    expect(await w.reply('yes')).toBe("Ticked off: you've paid Jay £20.");
    expect(r()).toMatchObject({ status: 'paid', paidMinor: 2000, paidTxnId: 'p2' });
    expect(r().payments).toHaveLength(2);
    expect(w.week()).toBe(before + 2000);
  });

  it('finding 1: a part told by text AFTER the bank showed it (booking lag) is linked too; a bank payment from before the record is never asked about', async () => {
    const w = await world({ owe: '1' });
    await w.say('I owe Jay £20');
    await w.say('no rush');
    const tomorrow = await w.land(payOut('p1', 'JAY OKAFOR', 1000, { date: '2026-11-12' }));
    expect(tomorrow.filter((m) => m.text.includes('Mark it done'))).toEqual([]); // £10 is not what is left (£20): not asked
    await w.say('paid Jay £10');
    expect(await w.urgentNow()).toEqual([]);
    expect(w.s().owes![0].payments).toEqual([expect.objectContaining({ minor: 1000, via: 'text', txnId: 'p1' })]);
  });

  it('finding 2: a window-only "Mark it done?" that cannot go never holds back another owed reminder (outside the window: its template)', async () => {
    let route: SendRoute = { via: 'free' };
    const w = await world({ owe: '1', urgent: true, route: () => route });
    w.spend(w.remaining() - 1000);
    await w.say('I owe Sam £20');
    await w.say('no rush');
    await w.say('yes'); // remind Monday
    await w.say('I owe Jay £15');
    await w.say('today');
    route = { via: 'template', lang: 'en_GB', usedToday: false, ready: () => true };
    w.set('2026-11-16', '10:00');
    w.sent.length = 0;
    await w.land(payOut('p1', 'JAY OKAFOR', 1500, { date: '2026-11-16' }));
    expect(w.s().owes!.find((r) => r.name === 'Jay')!.check).toMatchObject({ txnId: 'p1' });
    expect(w.sent.map((m) => [m.kind, m.opts?.template?.name])).toEqual([['owe_reminder', 'stash_owe_reminder']]);
    expect(w.s().owes!.find((r) => r.name === 'Jay')!.check!.askedAt).toBeUndefined(); // waits for the window
    route = { via: 'free' };
    const later = await w.urgentNow();
    expect(later.map((m) => m.text)).toEqual(['Looks like you paid Jay £15. Mark it done?']);
  });

  it('finding 3: an ordinary message while "When does Jay need it?" waits is answered as usual; a weekday answer works', async () => {
    const off = await world();
    const plain = await off.reply('how much can I spend today');
    vi.unstubAllEnvs();
    const w = await world({ owe: '1' });
    await w.say('I owe Jay £20');
    expect(await w.reply('how much can I spend today')).toBe(plain);
    expect(w.s().owes![0].need).toBeUndefined();
    await w.say('I owe Priya £5');
    expect(await w.reply('by friday')).toBe(`Friday works: you'll still have £${(w.remaining() - 500) / 100} for the week. Remind you Friday?`);
    expect(await w.reply('yes')).toBe("Done, I'll remind you on Friday.");
    expect(w.s().owes![1]).toMatchObject({ need: 'day', payOn: '2026-11-13', remindOn: '2026-11-13' });
  });

  it('finding 4: a debt to a lender, bank or shop gets exactly the reply it gets with the switch off', async () => {
    for (const text of ['I owe Barclaycard £200', 'I owe Sky £45', 'I owe Dr Smith £20']) {
      const off = await world();
      const a = await off.reply(text);
      vi.unstubAllEnvs();
      const on = await world({ owe: '1' });
      expect(await on.reply(text), text).toBe(a);
      expect(on.s().owes, text).toBeUndefined();
      vi.unstubAllEnvs();
    }
  });

  it('finding 5: "this week" with nothing better: says it is over whichever day and offers the last day of the week', async () => {
    const w = await world({ owe: '1' });
    w.spend(w.remaining() - 800);
    await w.say('I owe Jay £20');
    expect(await w.reply('this week')).toBe('Paying Jay £20 this week puts you £12 over, whichever day you pay. Remind you Sunday?');
    expect(await w.reply('yes')).toBe("Done, I'll remind you on Sunday.");
    expect(w.s().owes![0].remindOn).toBe('2026-11-15');
  });

  it('finding 6: undo after a yes to "Mark it done?" clears the question; a stray yes does nothing, and that payment is not asked about again', async () => {
    const w = await world({ owe: '1' });
    await w.say('I owe Jay £20');
    await w.say('no rush');
    await w.land(payOut('p1', 'JAY OKAFOR'));
    expect(await w.reply('yes')).toBe("Ticked off: you've paid Jay £20.");
    expect(await w.reply('undo')).toBe('You owe Jay £20 again.');
    const r = () => w.s().owes![0];
    expect(r().status).toBe('open');
    expect(r().check).toBeUndefined();
    expect(r().notTxnIds).toEqual(['p1']);
    await w.say('yes');
    expect(r().status).toBe('open');
    expect(await w.urgentNow()).toEqual([]);
  });

  it('finding 6: undo of "paid Jay" while a "Mark it done?" was waiting does not bring the question back', async () => {
    const w = await world({ owe: '1' });
    await w.say('I owe Jay £20');
    await w.say('no rush');
    await w.land(payOut('p1', 'JAY OKAFOR'));
    await w.say('paid Jay');
    expect(w.s().owes![0].payments![0]).toMatchObject({ txnId: 'p1' }); // the waiting payment was this one
    await w.say('undo');
    expect(w.s().owes![0].check).toBeUndefined();
    await w.say('yes');
    expect(w.s().owes![0].status).toBe('open');
  });
});

describe('review round 2', () => {
  it('B1: an older J SMITH payment from before the debt is never linked to "I paid Jay £10"; the real one is, and no question closes the record early', async () => {
    const w = await world({ owe: '1' });
    const x = w.s();
    x.txns.push(payOut('old', 'J SMITH', 1000, { date: '2026-11-02' }));
    w.store.put(x);
    await w.say('I owe Jay £20');
    await w.say('today');
    await w.say('I paid Jay £10');
    expect(await w.urgentNow()).toEqual([]);
    const r = () => w.s().owes![0];
    expect(r().payments![0].txnId).toBeUndefined();
    const out = await w.land(payOut('p1', 'JAY OKAFOR', 1000));
    expect(out.filter((m) => m.text.includes('Mark it done'))).toEqual([]); // it is the £10 they told Stash about
    expect(r()).toMatchObject({ status: 'open', paidMinor: 1000, payments: [{ minor: 1000, via: 'text', txnId: 'p1' }] });
    expect(r().check).toBeUndefined();
  });

  it('B1: a payment from the day before the debt may link (one day of slack); two days before never does', () => {
    const r = { id: 'o', name: 'Jay', amountMinor: 2000, currency: 'GBP', createdDay: WED, createdAt: '', status: 'open',
      payments: [{ minor: 1000, day: WED, at: '', via: 'text' }] } as unknown as OweRecord;
    expect(textPartLinks(r, [payOut('a', 'JAY OKAFOR', 1000, { date: '2026-11-10' })], new Set()).get(0)).toBe('a');
    expect(textPartLinks(r, [payOut('b', 'JAY OKAFOR', 1000, { date: '2026-11-09' })], new Set()).get(0)).toBeUndefined();
  });

  it('B1: an initial only (J OKAFOR) never links silently; it is asked about when it is what is left', async () => {
    const w = await world({ owe: '1' });
    await w.say('I owe Jay £20');
    await w.say('today');
    await w.say('I paid Jay £10');
    const out = await w.land(payOut('p1', 'J OKAFOR', 1000));
    expect(w.s().owes![0].payments![0].txnId).toBeUndefined();
    // (follow-up C1: it may be the £10 they told Stash about, so it is asked about as that part)
    expect(out.filter((m) => m.kind === 'question').map((m) => m.text)).toEqual(['Looks like a £10 payment to Jay went through. Was that the £10 you told me about today?']);
  });

  it('B1: relink: a part linked to a later payment moves to one nearer its day when that shows, and the one it leaves is free (asked about)', async () => {
    const w = await world({ owe: '1' });
    await w.say('I owe Jay £20');
    await w.say('today');
    await w.say('I paid Jay £10'); // Wed 11
    w.set('2026-11-14', '12:00');
    await w.land(payOut('late', 'JAY OKAFOR', 1000, { date: '2026-11-13' }));
    expect(w.s().owes![0].payments![0].txnId).toBe('late');
    // the bank books the Wednesday payment late (the provider sends it now, dated Wednesday)
    const out = await w.land(payOut('wed', 'JAY OKAFOR', 1000, { date: WED }));
    expect(w.s().owes![0].payments![0].txnId).toBe('wed');
    expect(out.filter((m) => m.kind === 'question').map((m) => m.text)).toEqual(['Looks like you paid Jay £10. Mark it done?']);
    expect(w.s().owes![0].check).toMatchObject({ txnId: 'late' });
  });

  it('N1: undo of "paid Jay" that took a waiting "Mark it done?" does not ask about that payment again', async () => {
    const w = await world({ owe: '1' });
    await w.say('I owe Jay £20');
    await w.say('no rush');
    await w.land(payOut('p1', 'JAY OKAFOR'));
    await w.say('paid Jay');
    await w.say('undo');
    expect(w.s().owes![0]).toMatchObject({ status: 'open', notTxnIds: ['p1'] });
    expect(await w.urgentNow()).toEqual([]);
  });
});

describe('follow-up C1 / C2: a yes never counts a told part twice', () => {
  it('C1: "I owe Jay £20", "I paid Jay £10", then £10 to J OKAFOR the same day: asked as the told part; yes links it, £10 still owed', async () => {
    const w = await world({ owe: '1' });
    await w.say('I owe Jay £20');
    await w.say('today');
    await w.say('I paid Jay £10');
    const before = w.week();
    const out = await w.land(payOut('p1', 'J OKAFOR', 1000));
    const asked = out.filter((m) => m.kind === 'question').map((m) => m.text);
    expect(asked).toEqual(['Looks like a £10 payment to Jay went through. Was that the £10 you told me about today?']);
    clean(out.map((m) => ({ kind: m.kind, text: m.text })));
    expect(await w.reply('yes')).toBe("Thanks, that's the £10 you told me about. You still owe Jay £10.");
    const r = w.s().owes![0];
    expect(r).toMatchObject({ status: 'open', paidMinor: 1000, payments: [{ minor: 1000, txnId: 'p1' }] });
    expect(r.payments).toHaveLength(1);
    expect(r.check).toBeUndefined();
    expect(w.week()).toBe(before + 1000); // the bank payment counts once, the told part added nothing
    expect(await w.urgentNow()).toEqual([]); // never asked again
    // the link holds at every later tick (an initial-only line is never moved by the silent relinking)
    w.set('2026-11-12', '12:00');
    await w.urgentNow();
    expect(w.s().owes![0].payments![0].txnId).toBe('p1');
    expect(await w.reply('undo')).toBe("OK, I've unlinked that payment. You still owe Jay £10.");
    expect(w.s().owes![0].payments![0].txnId).toBeUndefined();
    expect(w.s().owes![0].paidMinor).toBe(1000);
  });

  it('C1: a no leaves the told part as it is and never asks about that payment again', async () => {
    const w = await world({ owe: '1' });
    await w.say('I owe Jay £20');
    await w.say('today');
    await w.say('I paid Jay £10');
    await w.land(payOut('p1', 'J OKAFOR', 1000));
    expect(await w.reply('no')).toBe('OK, it stays open. Say "paid Jay" when it\'s done.');
    expect(w.s().owes![0]).toMatchObject({ paidMinor: 1000, notTxnIds: ['p1'] });
    expect(await w.urgentNow()).toEqual([]);
  });

  it('C2: two debts to Jay, each with a told £10: the full-name line links to one, the initial-only line is asked as the other\'s told part; a yes never over-counts', async () => {
    const w = await world({ owe: '1' });
    await w.say('I owe Jay £20 for dinner');
    await w.say('today');
    await w.say('I owe Jay £20 for drinks');
    await w.say('today');
    await w.say('I paid Jay £10 for dinner');
    await w.say('I paid Jay £10 for drinks');
    const paid = () => w.s().owes!.map((r) => r.paidMinor);
    expect(paid()).toEqual([1000, 1000]);
    await w.land(payOut('p1', 'JAY OKAFOR', 1000));
    expect(w.s().owes![0].payments![0].txnId).toBe('p1'); // silently: full first name
    const out = await w.land(payOut('p2', 'J OKAFOR', 1000));
    expect(out.filter((m) => m.kind === 'question').map((m) => m.text)).toEqual(['Looks like a £10 payment to Jay went through. Was that the £10 you told me about today?']);
    expect(await w.reply('yes')).toBe("Thanks, that's the £10 you told me about. You still owe Jay £10.");
    expect(paid()).toEqual([1000, 1000]);
    expect(w.s().owes!.map((r) => r.status)).toEqual(['open', 'open']);
    expect(w.s().owes!.flatMap((r) => r.payments!.map((p) => p.txnId))).toEqual(['p1', 'p2']);
    expect(await w.urgentNow()).toEqual([]);
  });
});

describe('follow-up D1 / D2', () => {
  // Dinner (debt made Sun 1 Nov) and cinema (debt made Thu 12 Nov), both owed to Jay, a told £10 on each, both told on 12 Nov.
  async function twoDebts() {
    const w = await world({ owe: '1' });
    w.set('2026-11-12', '12:00');
    const x = w.s();
    const rec = (id: string, label: string, createdDay: string): OweRecord => ({
      id, name: 'Jay', amountMinor: 2000, paidMinor: 1000, currency: 'GBP', label, createdDay, createdAt: `${createdDay}T12:00:00.000Z`, status: 'open',
      payments: [{ minor: 1000, day: '2026-11-12', at: '2026-11-12T12:00:00.000Z', via: 'text' }],
    });
    x.owes = [rec('ow_dinner', 'dinner', '2026-11-01'), rec('ow_cinema', 'cinema', '2026-11-12')];
    w.store.put(x);
    const out = await afterNewTxns(w.deps, w.userId, [payOut('p12', 'JAY OKAFOR', 1000, { date: '2026-11-12' }), payOut('p10', 'JAY OKAFOR', 1000, { date: '2026-11-10' })], { source: 'bank' });
    const owes = () => w.s().owes!;
    return { w, out, owes };
  }

  it('D1: the 10 Nov payment (before cinema\'s window) is asked as a told part, not "Mark it done?"; a yes links it to cinema, £20 paid in all', async () => {
    const { w, out, owes } = await twoDebts();
    expect(owes()[0].payments![0].txnId).toBe('p12'); // dinner's part, silently: nearest its day
    expect(out.filter((m) => m.kind === 'question').map((m) => m.text)).toEqual(['Looks like a £10 payment to Jay went through. Was that the £10 you told me about today?']);
    expect(await w.reply('yes')).toBe("Thanks, that's the £10 you told me about. You still owe Jay £10.");
    expect(owes().map((r) => [r.status, r.paidMinor])).toEqual([['open', 1000], ['open', 1000]]);
    expect(owes()[1].payments![0].txnId).toBe('p10');
    expect(owes().reduce((n, r) => n + (r.paidMinor ?? 0), 0)).toBe(2000);
    expect(await w.urgentNow()).toEqual([]);
  });

  it('D2: a no to the told-part question is remembered on every open record for Jay; never asked or linked again', async () => {
    const { w, owes } = await twoDebts();
    expect(await w.reply('no')).toBe('OK, it stays open. Say "paid Jay" when it\'s done.');
    expect(owes().map((r) => r.notTxnIds)).toEqual([['p10'], ['p10']]);
    expect(await w.urgentNow()).toEqual([]);
    w.set('2026-11-13', '12:00');
    expect(await w.urgentNow()).toEqual([]);
    expect(owes()[1].payments![0].txnId).toBeUndefined();
    expect(owes().map((r) => r.paidMinor)).toEqual([1000, 1000]);
  });
});
