// Owner request, 3 Dec 2026 (SAFE_TO_SPEND_ENABLED=1): a new person sees the value at once, and the weekly amount with its daily
// safe-to-spend figure stays in front of them.
//
//   - sign-up's first look (core mode): the week so far (Monday to yesterday; a Monday sign-up: last week), the next pay (an average,
//     said as one, when it moves around), what is coming out, the week's amount with roughly a day's, and one tip;
//   - every Monday at 09:00: the new week's amount and roughly a day's;
//   - going over today's amount: one kind note, only when it is worth saying, and no second message on top of it that evening;
//   - "I'm going out tonight": a figure from what their days out have cost, never more than the week can give.
//
// With the switch off every message, slot and stored field is exactly as before (the rest of the suite runs with it off).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { checkMessage } from '../src/copy/format';
import * as lc from '../src/copy/linking';
import * as sts from '../src/copy/safeToSpend';
import { CHOOSE_AT_SIGNUP, HELP_LINE } from '../src/copy/notify';
import { featureOn, safeToSpendOn } from '../src/features';
import { onboardUser } from '../src/brain/onboard';
import { handleInbound } from '../src/brain/router';
import { completeLink } from '../src/brain/linking';
import { afterNewTxns } from '../src/brain/events';
import { refresh } from '../src/brain/context';
import {
  biggestUpcoming, comingUp, nextPay, outingKindOf, outingPlan, outingTypical, overNoteMin, overWorthSaying, weekByBalance, weekSoFar, weekSoFarAsked,
} from '../src/brain/safeToSpend';
import { createDemoBank } from '../src/bank';
import { createCategoryLibrary } from '../src/engine/categoryLibrary';
import { advanceTo } from '../src/scheduler/scheduler';
import { slotsOn, SLOTS, WEEK_START } from '../src/scheduler/slots';
import type { LinkedBank } from '../src/bank/types';
import type { Analysis, DayState, Deps, IncomeStream, Obligation, OutboundMessage, Snapshot, Txn, WeekPlan } from '../src/types';

const PHONE = '+447700900123';
const MON = '2026-11-09T09:00:00Z';
const TUE = '2026-11-10T09:00:00Z';
const FRI = '2026-11-13T09:00:00Z';
const SUN = '2026-11-15T09:00:00Z';

afterEach(() => vi.unstubAllEnvs());

function env(on: Record<string, boolean>): void {
  for (const [name, v] of Object.entries(on)) vi.stubEnv(name, v ? '1' : '');
}
/** Core mode with the switch on; `send`: they can send money by text. */
const on = (o: { send?: boolean } = {}) => env({ CORE_THREE_ENABLED: true, SAFE_TO_SPEND_ENABLED: true, SEND_MONEY_ENABLED: !!o.send });

function expectClean(m: { kind: OutboundMessage['kind']; text: string }): void {
  expect(checkMessage(m.text, m.kind), `${m.kind}: ${m.text}`).toEqual([]);
  expect(m.text, m.kind).not.toMatch(/[—–]/);
}

async function bankSignUp(personaId: string, start: string, o: { mod?: (l: LinkedBank) => void } = {}) {
  const store = createStore();
  const clock = createClock(start);
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), library: createCategoryLibrary(), baseUrl: 'https://stash.test' };
  const { userId } = await onboardUser(deps, { name: 'Sam', phone: PHONE, personaId: 'bank', consent: true, email: 'sam@example.com' });
  const before = store.require(userId).outbox.length;
  const linked = await createDemoBank(() => new Date(start)).finish({ token: 't', callbackUrl: 'x', query: { persona: personaId } });
  o.mod?.(linked);
  await completeLink(deps, store.require(userId), linked, { personaId });
  const s = () => store.require(userId);
  const back = s().outbox.slice(before);
  const look = back.find((m) => m.kind === 'digest')!;
  const reply = (text: string) => handleInbound(deps, { userId, text, channel: 'simulator' });
  /** Everything sent while the clock moves to `day` `hhmm` (London), bank feed without everyday spending. */
  const to = async (day: string, hhmm: string, everyday = false) => {
    const n = s().outbox.length;
    await advanceTo(deps, londonAt(day, hhmm), { everyday });
    return s().outbox.slice(n);
  };
  return { store, clock, deps, userId, s, back, look, reply, to };
}

// ---------------------------------------------------------------------------

describe('the switch', () => {
  it('is on only for exactly "1", and turns nothing else on', () => {
    expect(safeToSpendOn({})).toBe(false);
    for (const v of ['0', 'true', '', ' 1', '1 ', 'yes', 'on', '01']) expect(safeToSpendOn({ SAFE_TO_SPEND_ENABLED: v }), JSON.stringify(v)).toBe(false);
    expect(safeToSpendOn({ SAFE_TO_SPEND_ENABLED: '1' })).toBe(true);
    expect(featureOn({ SAFE_TO_SPEND_ENABLED: '1' }, 'CORE_THREE_ENABLED')).toBe(false);
  });

  it('off: the day has its five slots; on: 09:00 is added on a Monday only', () => {
    expect(slotsOn('2026-11-16', {})).toBe(SLOTS);
    expect(slotsOn('2026-11-16', { SAFE_TO_SPEND_ENABLED: '1' })).toEqual(['08:00', '08:30', WEEK_START, '13:00', '18:00', '20:30']);
    for (const day of ['2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-21', '2026-11-22']) {
      expect(slotsOn(day, { SAFE_TO_SPEND_ENABLED: '1' }), day).toBe(SLOTS);
    }
  });
});

// ---------------------------------------------------------------------------

describe('sign-up: the first look', () => {
  it('a Friday sign-up: Monday to Thursday, the next pay, what is coming out, the rest of the week and a day, one tip, the reminder question', async () => {
    on({ send: true });
    const w = await bankSignUp('sam', FRI);
    expect(w.back.map((m) => m.kind)).toEqual(['bank_linked', 'digest']);
    expect(w.look.text).toBe([
      "Here's your week so far, Mon to Thu:",
      '• £115 spent day to day. Biggest: 🍔 Food (£31) and 🛍️ Shopping (£31)',
      '• Next pay: £2,140 on Mon 30 Nov',
      '• Coming up: Three £18 on Sun and Netflix £12.99 on Fri 20 Nov',
      '',
      'You can spend about *£98* for the rest of this week, roughly *£32* a day, with your bills already set aside.',
      'Tell me before a night out or a big buy and I\'ll say what\'s safe to spend. To pay someone, just text "send £20 to Jay".',
      'Want a reminder the day before each subscription comes out, yes or no?',
    ].join('\n'));
    expectClean(w.look);
    expect(w.s().onboarding!.step).toBe('done');
    // The figures are the engine's: the week's amount and the day's are the ones "what can I spend today" answers with.
    const snap = refresh(w.s(), w.clock.now());
    expect(snap.plan.available).toBe(9800);
    expect(snap.day.allowanceToday).toBe(3200);
  });

  it('a Monday sign-up: nothing of this week has happened, so it is last week', async () => {
    on();
    const w = await bankSignUp('sam', MON);
    const lines = w.look.text.split('\n');
    expect(lines[0]).toBe("Here's last week:");
    expect(lines[1]).toBe('• £205 spent day to day. Biggest: 🛍️ Shopping (£69) and 🚆 Transport (£64)');
    expect(lines[2]).toBe('• £36 went out on bills');
    expect(w.look.text).toContain('You can spend about *£230* this week, roughly *£32* a day, with your bills already set aside.');
    expect(w.look.text).not.toContain('send £'); // send money is off for them: the tip does not name it
    expectClean(w.look);
  });

  it('a Tuesday sign-up: yesterday, named', async () => {
    on();
    const w = await bankSignUp('sam', TUE);
    expect(w.look.text.split('\n')[0]).toBe("Here's yesterday (Monday):");
    expect(w.look.text).toContain('You can spend about *£197* for the rest of this week, roughly *£32* a day');
    expectClean(w.look);
  });

  it('a Sunday sign-up: the week is one day, so the amount is today\'s', async () => {
    on();
    const w = await bankSignUp('sam', SUN);
    expect(w.look.text.split('\n')[0]).toBe("Here's your week so far, Mon to Sat:");
    expect(w.look.text).toContain('You can spend about *£32* today, with your bills already set aside.');
    expect(w.look.text).not.toContain('a day');
    expectClean(w.look);
  });

  it('pay that moves around is said as an average, and that it moves', async () => {
    on();
    const w = await bankSignUp('jay', FRI);
    expect(w.look.text).toContain('• Next pay: about £270 on Tue (your average, it moves around)');
    expect(w.look.text).not.toContain('?'); // no subscription to remind about: no question
    expectClean(w.look);
  });

  it('a short week keeps its own explanation and question, word for word, after the week so far', async () => {
    on();
    const w = await bankSignUp('sam', FRI, { mod: (l) => { l.txns = l.txns.filter((t) => t.amount < 0); } });
    expect(w.look.text.startsWith("Here's your week so far, Mon to Thu:\n• £115 spent day to day")).toBe(true);
    expect(w.look.text.endsWith("I can't see regular money coming in yet, so I've set your week at *£0* for now. Is there money I'm missing?\n1 Yes\n2 No, it's tight right now")).toBe(true);
    expect(w.look.text).not.toContain('Next pay');
    expect(w.look.text).not.toContain('Tell me before');
    expect(w.s().flow?.type).toBe('shortfall');
    expectClean(w.look);
  });

  it('the reminder question is still answered by "yes"', async () => {
    on();
    const w = await bankSignUp('sam', FRI);
    expect(w.look.text.endsWith(lc.REMINDER_ASK)).toBe(true);
    const out = await w.reply('yes');
    expect(out.map((m) => m.text)).toEqual([lc.remindersOn()]);
    expect(w.s().flags.subReminders).toBe(true);
  });

  it('every sample person on every day of the week: one clean message inside the limit', async () => {
    on({ send: true });
    for (const persona of ['sam', 'jay', 'priya', 'alex']) {
      for (const d of [9, 10, 11, 12, 13, 14, 15]) {
        const w = await bankSignUp(persona, `2026-11-${String(d).padStart(2, '0')}T09:00:00Z`);
        expect(w.back.map((m) => m.kind), `${persona} ${d}`).toEqual(['bank_linked', 'digest']);
        expect(w.look.text.length, `${persona} ${d}`).toBeLessThanOrEqual(600);
        expectClean(w.look);
      }
    }
  });

  it('with the switch off the first look is the one it was', async () => {
    env({ CORE_THREE_ENABLED: true });
    const w = await bankSignUp('sam', FRI);
    expect(w.look.text.startsWith("Here's your last 30 days:")).toBe(true);
    expect(w.look.text).not.toContain('week so far');
  });

  it('a long list of bills is cut to fit, the least needed parts first', () => {
    const base = {
      soFar: { from: '2026-11-09', to: '2026-11-12', lastWeek: false, spent: 11_500, top: [{ category: 'Food' as const, amount: 3100 }, { category: 'Shopping' as const, amount: 3100 }], bills: 85_000 },
      pay: { on: '2026-11-30', amount: 214_000, varies: true, weekly: false },
      upcoming: ['A Very Long Company Name Limited Direct Debit', 'Another Very Long Company Name Limited', 'Third Very Long Company Name Limited', 'Fourth One']
        .map((label, i) => ({ label, amount: 10_000 * (i + 1), due: `2026-11-${14 + i}` })),
      today: '2026-11-13',
      plan: { weekStart: '2026-11-09', weekEnd: '2026-11-15', countFrom: '2026-11-13', prorated: true, available: 9800, budget: 23_000, obligationsWeekly: 23_900, goalsWeekly: 0 } as WeekPlan,
      allowanceToday: 3200, goals: [], send: true, ask: lc.REMINDER_ASK,
    };
    const full = sts.firstLook(base);
    expect(full.length).toBeLessThanOrEqual(600);
    expect(full).toContain('Fourth One £400 on Tue and 2 more'); // the two biggest named, long names shortened
    const tight = sts.firstLook(base, 420);
    expect(tight.length).toBeLessThanOrEqual(420);
    expect(tight).toContain('You can spend about *£98* for the rest of this week'); // the figure is never what goes
    expect(tight.endsWith(lc.REMINDER_ASK)).toBe(true);
    expect(tight).not.toContain('send £20'); // the send example went first
  });
});

// Owner, 3 Dec 2026 ("can you add that information so user can know during the onboarding"): with NOTIFY_PREFS_ENABLED=1 the first look
// says they choose what Stash texts them, and HELP names it. Unset, both are word for word what they were (the tests above).
describe('sign-up: they are told they choose what Stash texts them (NOTIFY_PREFS_ENABLED=1)', () => {
  const onChoose = (o: { send?: boolean } = {}) => { on(o); vi.stubEnv('NOTIFY_PREFS_ENABLED', '1'); };

  it('the line sits after the tip and before the reminder question, and that question is still answered by "yes"', async () => {
    onChoose({ send: true });
    const w = await bankSignUp('sam', FRI);
    expect(w.back.map((m) => m.kind)).toEqual(['bank_linked', 'digest']);
    // (The message was near its limit: the send example, which the welcome has already given, makes room for the line.)
    expect(w.look.text.split('\n').slice(-3)).toEqual([
      'Tell me before a night out or a big buy and I\'ll say what\'s safe to spend.',
      'You choose what I text you, like a text each time money comes in. Say "my notifications" to see them all.',
      'Want a reminder the day before each subscription comes out, yes or no?',
    ]);
    expectClean(w.look);
    expect(w.look.text.length).toBeLessThanOrEqual(600);
    expect((await w.reply('yes')).map((m) => m.text)).toEqual([lc.remindersOn()]);
    // The words it names work at once.
    const list = (await w.reply('my notifications'))[0].text;
    expect(list).toContain('Each time money comes in');
    expect((await w.reply('text me when money comes in'))[0].text).toContain("I'll text you each time money comes in.");
  });

  it('every sample person on every day of the week: still one clean message inside the limit, with the line', async () => {
    onChoose({ send: true });
    for (const persona of ['sam', 'jay', 'priya', 'alex']) {
      for (const d of [9, 10, 11, 12, 13, 14, 15]) {
        const w = await bankSignUp(persona, `2026-11-${String(d).padStart(2, '0')}T09:00:00Z`);
        expect(w.back.map((m) => m.kind), `${persona} ${d}`).toEqual(['bank_linked', 'digest']);
        expect(w.look.text.length, `${persona} ${d}`).toBeLessThanOrEqual(600);
        expect(w.look.text, `${persona} ${d}`).toContain(CHOOSE_AT_SIGNUP);
        expectClean(w.look);
      }
    }
  });

  it('a short week: the line goes before the explanation, and the message still ends on its own question', async () => {
    onChoose();
    const w = await bankSignUp('sam', FRI, { mod: (l) => { l.txns = l.txns.filter((t) => t.amount < 0); } });
    expect(w.look.text).toContain(`${CHOOSE_AT_SIGNUP}\n\nI can't see regular money coming in yet`);
    expect(w.look.text.endsWith("Is there money I'm missing?\n1 Yes\n2 No, it's tight right now")).toBe(true);
    expect(w.s().flow?.type).toBe('shortfall');
    expectClean(w.look);
  });

  it('when the message runs long the line is the last thing to go, and never the figure or the question', () => {
    const base = {
      soFar: { from: '2026-11-09', to: '2026-11-12', lastWeek: false, spent: 11_500, top: [{ category: 'Food' as const, amount: 3100 }, { category: 'Shopping' as const, amount: 3100 }], bills: 85_000 },
      pay: { on: '2026-11-30', amount: 214_000, varies: true, weekly: false },
      upcoming: ['A Very Long Company Name Limited Direct Debit', 'Another Very Long Company Name Limited'].map((label, i) => ({ label, amount: 10_000 * (i + 1), due: `2026-11-${14 + i}` })),
      today: '2026-11-13',
      plan: { weekStart: '2026-11-09', weekEnd: '2026-11-15', countFrom: '2026-11-13', prorated: true, available: 9800, budget: 23_000, obligationsWeekly: 23_900, goalsWeekly: 0 } as WeekPlan,
      allowanceToday: 3200, goals: [], send: true, ask: lc.REMINDER_ASK, choose: CHOOSE_AT_SIGNUP,
    };
    const full = sts.firstLook(base);
    expect(full).toContain(CHOOSE_AT_SIGNUP);
    expect(full.length).toBeLessThanOrEqual(600);
    const bare = sts.firstLook(base, 420); // room for the figures, the week and the question only
    expect(bare.length).toBeLessThanOrEqual(420);
    expect(bare).not.toContain(CHOOSE_AT_SIGNUP);
    expect(bare).toContain('You can spend about *£98* for the rest of this week');
    expect(bare.endsWith(lc.REMINDER_ASK)).toBe(true);
    // A recap asked for later never carries it.
    expect(sts.firstLook({ ...base, recap: true })).not.toContain(CHOOSE_AT_SIGNUP);
  });

  it('HELP names it, only with the switch on', async () => {
    onChoose();
    const w = await bankSignUp('sam', FRI);
    const help = (await w.reply('help'))[0];
    expect(help.text).toContain(HELP_LINE);
    expectClean(help);
    vi.stubEnv('NOTIFY_PREFS_ENABLED', '');
    expect((await w.reply('help'))[0].text).not.toContain('my notifications');
  });
});

// ---------------------------------------------------------------------------

const txn = (id: string, date: string, amount: number, o: Partial<Txn> = {}): Txn => ({ id, date, amount, description: 'NANDOS', type: 'card', category: 'Food', ...o });
const analysisOf = (txns: Txn[], o: { incomes?: IncomeStream[]; obligations?: Obligation[] } = {}): Analysis =>
  ({ txns, incomes: o.incomes ?? [], obligations: o.obligations ?? [], spending: [], questions: [], rules: [] }) as unknown as Analysis;
const income = (o: Partial<IncomeStream>): IncomeStream => ({
  id: 'i1', key: 'ACME', label: 'Salary from ACME', kind: 'salary', cadence: 'monthly', pattern: 'fixed', typicalAmount: 200_000, weeklyEstimate: 46_000,
  txnIds: [], confidence: 1, status: 'confirmed', counted: true, reasons: [], ...o,
});
const bill = (o: Partial<Obligation>): Obligation => ({
  id: 'o1', key: 'RENT', label: 'Rent', kind: 'housing', category: 'Housing', cadence: 'monthly', amount: 85_000, weeklyEquivalent: 19_600,
  txnIds: [], confidence: 1, status: 'confirmed', counted: true, reasons: [], ...o,
});

describe('the figures', () => {
  it('the week so far is Monday to yesterday; on a Monday it is last week; bills are apart from everyday spending', () => {
    const rent = bill({ txnIds: ['r'] });
    const a = analysisOf([
      txn('a', '2026-11-08', -900), // last week (Sunday)
      txn('b', '2026-11-09', -1200),
      txn('c', '2026-11-11', -2000, { category: 'Shopping', description: 'ZARA' }),
      txn('r', '2026-11-10', -85_000, { category: 'Housing', description: 'RENT', type: 'standing_order' as Txn['type'] }),
      txn('d', '2026-11-13', -5000), // today: not counted
    ], { obligations: [rent] });
    const fri = weekSoFar(a, '2026-11-13');
    expect(fri).toMatchObject({ from: '2026-11-09', to: '2026-11-12', lastWeek: false, spent: 3200, bills: 85_000 });
    expect(fri.top).toEqual([{ category: 'Shopping', amount: 2000 }, { category: 'Food', amount: 1200 }]);
    const mon = weekSoFar(a, '2026-11-09');
    expect(mon).toMatchObject({ from: '2026-11-02', to: '2026-11-08', lastWeek: true, spent: 900, bills: 0 });
    expect(weekSoFar(a, '2026-11-10')).toMatchObject({ from: '2026-11-09', to: '2026-11-09', spent: 1200 });
  });

  it('the next pay: a fixed one is its amount; one that moves is the average of its last payments; none seen is nothing', () => {
    const today = '2026-11-13';
    expect(nextPay(analysisOf([], { incomes: [income({ nextExpected: '2026-11-30' })] }), today)).toEqual({ on: '2026-11-30', amount: 200_000, varies: false, weekly: false });
    const paid = [txn('p1', '2026-10-02', 30_000), txn('p2', '2026-10-09', 20_000), txn('p3', '2026-10-16', 25_050)];
    const wages = income({ kind: 'wages', cadence: 'weekly', pattern: 'variable', typicalAmount: 25_050, txnIds: ['p1', 'p2', 'p3'], nextExpected: '2026-11-14' });
    expect(nextPay(analysisOf(paid, { incomes: [wages] }), today)).toEqual({ on: '2026-11-14', amount: 25_000, varies: true, weekly: false }); // (300 + 200 + 250.50) / 3, whole pounds
    // A flatmate's transfer due sooner is not "pay" while a salary is expected.
    const flatmate = income({ id: 'i2', kind: 'person', label: 'J SMITH', typicalAmount: 20_000, nextExpected: '2026-11-14' });
    expect(nextPay(analysisOf([], { incomes: [flatmate, income({ nextExpected: '2026-11-30' })] }), today)?.on).toBe('2026-11-30');
    // No day to name: what a week brings in on average.
    expect(nextPay(analysisOf([], { incomes: [income({ kind: 'gig', pattern: 'irregular', weeklyEstimate: 19_400 })] }), today)).toEqual({ amount: 19_400, varies: true, weekly: true });
    // Not counted, ruled out, or nothing: never a pay Stash cannot see.
    expect(nextPay(analysisOf([], { incomes: [income({ counted: false, nextExpected: '2026-11-30' })] }), today)).toBeNull();
    expect(nextPay(analysisOf([]), today)).toBeNull();
  });

  it('coming up: each bill once, soonest first; the ones named are the biggest', () => {
    const a = analysisOf([], { obligations: [
      bill({ id: 'o1', label: 'Rent', amount: 85_000, nextDue: '2026-11-25' }),
      bill({ id: 'o2', label: 'Duolingo', kind: 'subscription', cadence: 'weekly', amount: 299, nextDue: '2026-11-14' }),
      bill({ id: 'o3', label: 'Netflix', kind: 'subscription', amount: 1299, nextDue: '2026-11-20' }),
      bill({ id: 'o4', label: 'Gym', kind: 'subscription', amount: 2500, nextDue: '2026-11-21' }),
      bill({ id: 'o5', label: 'Far off', cadence: 'yearly', amount: 9900, nextDue: '2027-03-20' }),
      bill({ id: 'o6', label: 'Not counted', amount: 9900, nextDue: '2026-11-15', counted: false }),
    ] });
    const list = comingUp(a, '2026-11-13');
    expect(list.map((b) => `${b.label} ${b.due}`)).toEqual(['Duolingo 2026-11-14', 'Netflix 2026-11-20', 'Gym 2026-11-21', 'Rent 2026-11-25']);
    expect(biggestUpcoming(list, 2).map((b) => b.label)).toEqual(['Gym', 'Rent']);
    expect(sts.comingUpLine(list, '2026-11-13', 3)).toBe('Coming up: Netflix £12.99 on Fri 20 Nov, Gym £25 on Sat 21 Nov, Rent £850 on Wed 25 Nov and 1 more');
    expect(sts.comingUpLine([], '2026-11-13', 3)).toBeNull();
  });

  it('going over by pennies is not worth a text; a tenth of the day (and at least £2) is; the week going over always is', () => {
    const day = (o: Partial<DayState>): DayState => ({ date: '2026-11-13', spentBeforeToday: 0, spentToday: 0, allowanceToday: 3200, remainingWeek: 10_000, daysLeftIncludingToday: 3, overToday: false, overWeek: false, ...o });
    expect(overNoteMin(3200)).toBe(320);
    expect(overNoteMin(800)).toBe(200);
    expect(overWorthSaying(day({ spentToday: 3283, overToday: true }))).toBe(false);
    expect(overWorthSaying(day({ spentToday: 3520, overToday: true }))).toBe(true);
    expect(overWorthSaying(day({ spentToday: 3000 }))).toBe(false);
    expect(overWorthSaying(day({ spentToday: 3283, overToday: true, overWeek: true }))).toBe(true);
  });
});

// ---------------------------------------------------------------------------

describe('a day or night out', () => {
  const plan = { weekStart: '2026-11-16', weekEnd: '2026-11-22', countFrom: '2026-11-16', prorated: false, available: 23_000, budget: 23_000 } as WeekPlan;
  const wed: DayState = { date: '2026-11-18', spentBeforeToday: 6000, spentToday: 0, allowanceToday: 3400, remainingWeek: 17_000, daysLeftIncludingToday: 5, overToday: false, overWeek: false };
  /** Days out over the last three months, as each day's total (pence). */
  const nights = (totals: number[]): Txn[] => totals.map((v, i) => txn(`n${i}`, `2026-10-${String(3 + i * 4).padStart(2, '0')}`, -v, { category: 'Entertainment', description: 'THE CROWN PUB' }));
  const snapOf = (txns: Txn[], day: DayState = wed): Snapshot => ({ today: day.date, analysis: analysisOf(txns), plan, day, usualWeek: 20_000 });

  it('which plans compare with their ordinary days out', () => {
    expect(outingKindOf('Meal out')).toBe('meal');
    expect(outingKindOf('Date')).toBe('meal');
    for (const l of ['Night out', 'Drinks', 'Party', 'Birthday', 'Gig']) expect(outingKindOf(l), l).toBe('night');
    for (const l of ['Wedding', 'Festival', 'Hen do', 'Stag do', 'Event']) expect(outingKindOf(l), l).toBeNull();
  });

  it('what a night out has cost: one of their bigger days, never a coffee, a grocery shop or a bill', () => {
    const a = analysisOf([
      ...nights([2000, 3000, 4500, 6000]),
      txn('c1', '2026-10-06', -350, { description: 'PRET' }), // a coffee: under the day's minimum
      txn('g1', '2026-10-08', -9000, { description: 'TESCO STORES' }), // groceries
      txn('old', '2026-07-01', -50_000, { category: 'Entertainment' }), // over three months ago
      txn('today', '2026-11-18', -9900, { category: 'Entertainment' }), // today itself is not history
    ]);
    expect(outingTypical(a, '2026-11-18', 'night')).toBe(4500);
    expect(outingTypical(analysisOf(nights([2000, 3000])), '2026-11-18', 'night')).toBeNull(); // two nights are not a habit
  });

  it('what a meal out has cost: the middle one of their meals out', () => {
    const meals = [1800, 2400, 5200].map((v, i) => txn(`m${i}`, `2026-10-${10 + i}`, -v));
    expect(outingTypical(analysisOf([...meals, txn('c', '2026-10-20', -400)]), '2026-11-18', 'meal')).toBe(2400);
  });

  it('an ordinary day covers it', () => {
    const p = outingPlan(snapOf(nights([1500, 2000, 2500, 2600])), '2026-11-18', 'Night out')!;
    expect(p).toMatchObject({ kind: 'night', typical: 2500, usual: 3400, aim: 2500, fits: 'day' });
    expect(sts.outingNow({ label: 'Night out', plan: p, lead: 'today' })).toBe("Have a good one 🎉 Your bigger days out have cost about £25 over the last 3 months, and today's £34 covers that.");
  });

  it('it takes a bit from the other days, and says what that leaves them', () => {
    const p = outingPlan(snapOf(nights([2000, 3000, 4500, 6000])), '2026-11-18', 'Night out')!;
    expect(p).toMatchObject({ typical: 4500, aim: 4500, fits: 'stretch', othersEach: 3100, otherDays: 4 });
    expect(sts.outingNow({ label: 'Night out', plan: p, lead: 'today' }))
      .toBe("Have a good one 🎉 Your bigger days out have cost about £45 over the last 3 months. Go for about £45 and the other 4 days get £31 each, so you're still on track.");
    // The figures add up: the night and the other days never come to more than what is left of the week.
    expect(p.aim + p.othersEach! * p.otherDays).toBeLessThanOrEqual(17_000);
  });

  it('their usual night is more than the week can give: capped, so the other days keep their floor', () => {
    const p = outingPlan(snapOf(nights([9000, 10_000, 12_000, 15_000])), '2026-11-18', 'Night out')!;
    expect(p).toMatchObject({ typical: 12_000, aim: 9000, fits: 'capped', othersEach: 2000, otherDays: 4 });
    expect(sts.outingNow({ label: 'Night out', plan: p, lead: 'today' }))
      .toBe("Have a good one 🎉 Your bigger days out have cost about £120 over the last 3 months. This week I'd keep it to £90, so the other 4 days still get £20 each.");
    expect(p.aim + p.othersEach! * p.otherDays).toBeLessThanOrEqual(17_000);
  });

  it('the last day of the week: only what is left', () => {
    const sun: DayState = { ...wed, date: '2026-11-22', spentBeforeToday: 20_000, remainingWeek: 3000, daysLeftIncludingToday: 1, allowanceToday: 3000 };
    const p = outingPlan(snapOf(nights([2000, 3000, 4500, 6000]), sun), '2026-11-22', 'Night out')!;
    expect(p).toMatchObject({ aim: 3000, fits: 'capped', othersEach: null });
    expect(sts.outingLine(p, 'today')).toBe("Your bigger days out have cost about £45 over the last 3 months. I'd keep it to £30, which is what's left of this week.");
  });

  it('tomorrow: the day after takes its own share of what is left', () => {
    const p = outingPlan(snapOf([1800, 2400, 5200].map((v, i) => txn(`m${i}`, `2026-10-${10 + i}`, -v))), '2026-11-19', 'Meal out')!;
    expect(p).toMatchObject({ kind: 'meal', typical: 2400, fits: 'day' });
    expect(sts.outingNow({ label: 'Meal out', plan: p, lead: 'tomorrow' })).toBe("Meal out tomorrow 🎉 A meal out usually costs you about £24, and tomorrow's £42 covers that.");
  });

  it('nothing to go on: no figure is made up (the caller says what it said before)', () => {
    expect(outingPlan(snapOf([]), '2026-11-18', 'Night out')).toBeNull(); // no days out seen
    expect(outingPlan(snapOf(nights([2000, 3000, 4500, 6000])), '2026-11-18', 'Wedding')).toBeNull(); // not a kind that compares
    expect(outingPlan(snapOf(nights([2000, 3000, 4500, 6000])), '2026-11-21', 'Night out')).toBeNull(); // further off than tomorrow
    const spent: DayState = { ...wed, spentBeforeToday: 23_000, remainingWeek: 0, allowanceToday: 0 };
    expect(outingPlan(snapOf(nights([2000, 3000, 4500, 6000]), spent), '2026-11-18', 'Night out')).toBeNull(); // the week is used up
  });

  it('"I\'m going out tonight" in the chat: the figure from their own spending; with the switch off, the reply as it was', async () => {
    on();
    const w = await bankSignUp('sam', FRI);
    await w.to('2026-11-16', '10:00');
    const out = await w.reply("i'm going out tonight");
    expect(out.map((m) => m.text)).toEqual(["Have a good one 🎉 Your bigger days out have cost about £21 over the last 3 months, and today's £32 covers that."]);
    expectClean(out[0]);

    vi.unstubAllEnvs();
    env({ CORE_THREE_ENABLED: true });
    const off = await bankSignUp('sam', FRI);
    await off.to('2026-11-16', '10:00');
    const before = await off.reply("i'm going out tonight");
    expect(before[0].text.startsWith('Have a good one 🎉 Today\'s £32.')).toBe(true);
    expect(before[0].text).not.toContain('last 3 months');
  });

  it('a plan for later in the week still gets its text the evening before, with the figure', async () => {
    on();
    const w = await bankSignUp('sam', FRI);
    await w.to('2026-11-16', '10:00');
    expect((await w.reply('dinner tomorrow night'))[0].text).toBe("Nice, meal out tomorrow 🎉 I'll text you tonight with what you can spend on it.");
    const evening = await w.to('2026-11-16', '18:30');
    expect(evening.map((m) => [m.kind, m.text])).toEqual([['event_eve', "Meal out tomorrow 🎉 A meal out usually costs you about £21, and tomorrow's £38 covers that."]]); // Monday's £32 was not spent: it is shared over the days left
  });
});

// ---------------------------------------------------------------------------

describe('Monday 09:00: the week ahead', () => {
  it('goes once on Monday at 09:00 with the week and a day, this week\'s bill, and the tip while it is new', async () => {
    on();
    const w = await bankSignUp('sam', FRI);
    const sent = await w.to('2026-11-16', '10:00');
    const monday = sent.filter((m) => m.at.startsWith('2026-11-16'));
    expect(monday.map((m) => [m.kind, m.at])).toEqual([['daily_reminder', '2026-11-16T09:00:00.000Z']]);
    expect(monday[0].text).toBe([
      'Morning Sam ☀️ New week: *£230* to spend, about *£32* a day.',
      'Bills this week: Netflix £12.99 on Fri, already set aside.',
      "If you've got plans this week, tell me early and I'll work out what you can spend.",
    ].join('\n'));
    expectClean(monday[0]);
    expect(w.s().flags.weekStartSentWeek).toBe('2026-11-16');
    // Not again that week, on any day.
    const rest = await w.to('2026-11-22', '17:00');
    expect(rest.filter((m) => m.text.includes('New week'))).toEqual([]);
  });

  it('the tip is said for the first two Mondays only', async () => {
    on();
    const w = await bankSignUp('sam', FRI);
    w.s().profile.trialEndsAt = '2027-06-01T00:00:00.000Z'; // (the free week's end is another test's)
    const mondays: string[] = [];
    for (const day of ['2026-11-16', '2026-11-23', '2026-11-30']) {
      const sent = await w.to(day, '10:00');
      mondays.push(sent.find((m) => m.text.includes('New week'))!.text);
    }
    expect(mondays[0]).toContain('tell me early');
    expect(mondays[1]).toContain('tell me early');
    expect(mondays[2]).not.toContain('tell me early');
    expect(w.s().flags.weekStartsTold).toBe(3);
  });

  it('with the switch off nothing is sent at 09:00', async () => {
    env({ CORE_THREE_ENABLED: true });
    const w = await bankSignUp('sam', FRI);
    const sent = await w.to('2026-11-16', '12:00');
    expect(sent.filter((m) => m.at.startsWith('2026-11-16'))).toEqual([]);
    expect(w.s().flags.weekStartSentWeek).toBeUndefined();
  });

  it('not on the Monday they joined (the first look just said it), not while paused, not on a short week', async () => {
    on();
    const joined = await bankSignUp('sam', '2026-11-09T07:00:00Z');
    expect((await joined.to('2026-11-09', '12:00')).filter((m) => m.text.includes('New week'))).toEqual([]);

    const paused = await bankSignUp('sam', FRI);
    paused.s().profile.paused = true;
    expect((await paused.to('2026-11-16', '12:00')).filter((m) => m.text.includes('New week'))).toEqual([]);

    const short = await bankSignUp('sam', FRI, { mod: (l) => { l.txns = l.txns.filter((t) => t.amount < 0); } });
    expect((await short.to('2026-11-16', '12:00')).filter((m) => m.text.includes('New week'))).toEqual([]);
  });

  it('it is the day\'s one message, and a promised text may still follow that evening', async () => {
    on();
    const w = await bankSignUp('sam', FRI);
    await w.to('2026-11-16', '10:00');
    expect(w.s().flags.lastProactiveDay).toBe('2026-11-16');
    expect(w.s().flags.plainReminderDay).toBe('2026-11-16');
    await w.reply('going out tomorrow night');
    const evening = await w.to('2026-11-16', '21:00');
    expect(evening.map((m) => m.kind)).toEqual(['event_eve']);
  });

  it('someone with morning reminders on gets the week message on a Monday, not both', async () => {
    on();
    const w = await bankSignUp('sam', FRI);
    w.s().profile.dailyReminders = true;
    const sent = await w.to('2026-11-16', '10:00');
    const monday = sent.filter((m) => m.at.startsWith('2026-11-16') && m.kind === 'daily_reminder');
    expect(monday).toHaveLength(1);
    expect(monday[0].text).toContain('New week: *£230* to spend');
    // Tuesday: their ordinary morning reminder is back.
    const tuesday = (await w.to('2026-11-17', '10:00')).filter((m) => m.kind === 'daily_reminder');
    expect(tuesday).toHaveLength(1);
    expect(tuesday[0].text).not.toContain('New week');
  });
});

// ---------------------------------------------------------------------------

describe('going over today\'s amount', () => {
  let n = 0;
  const card = (pounds: number, date: string): Txn => ({ id: `over_${n += 1}`, date, amount: -Math.round(pounds * 100), description: 'ZARA UK', type: 'card', category: 'Shopping' });

  /** Sam, Monday 16 Nov at 12:00, nothing spent yet this week: £230 for the week, £32 today. */
  async function monday() {
    const w = await bankSignUp('sam', FRI);
    await w.to('2026-11-16', '12:00');
    const snap = refresh(w.s(), w.clock.now());
    expect([snap.plan.available, snap.day.allowanceToday, snap.day.spentToday]).toEqual([23_000, 3200, 0]);
    return w;
  }

  it('one kind note with the new daily amount, and that they are still on track', async () => {
    on();
    const w = await monday();
    const sent = await afterNewTxns(w.deps, w.userId, [card(47, '2026-11-16')]);
    expect(sent.map((m) => [m.kind, m.text])).toEqual([['over_alert', [
      "Heads up, you're £15 over today's £32, and that's fine.",
      "I've spread it over the rest of the week: about £30 a day from tomorrow, so you're still on track.",
    ].join('\n')]]);
    expectClean(sent[0]);
    // Not a text for every purchase: nothing more that day.
    expect(await afterNewTxns(w.deps, w.userId, [card(4, '2026-11-16')])).toEqual([]);
  });

  it('over by pennies: no text, until it is worth saying', async () => {
    on();
    const w = await monday();
    expect(await afterNewTxns(w.deps, w.userId, [card(32.83, '2026-11-16')])).toEqual([]);
    expect(w.s().flags.overAlertDay).not.toBe('2026-11-16');
    const sent = await afterNewTxns(w.deps, w.userId, [card(6, '2026-11-16')]);
    expect(sent.map((m) => m.kind)).toEqual(['over_alert']);
    expect(sent[0].text).toContain("you're £6.83 over today's £32");
  });

  it('a big day that leaves the week tight is said as it is, with an offer to help, never "that\'s fine"', async () => {
    on();
    const w = await monday();
    const sent = await afterNewTxns(w.deps, w.userId, [card(150, '2026-11-16')]);
    expect(sent[0].text).toBe([
      "Heads up, you're £118 over today's £32. It happens.",
      'That leaves £80 for the week, about £13 a day from tomorrow. Text me if you want a hand making it work.',
    ].join('\n'));
    expect(sent[0].text).not.toContain("that's fine");
    expectClean(sent[0]);
  });

  it('the week itself going over: a small one "happens", a big one is said plainly', async () => {
    on();
    const small = await monday();
    const a = await afterNewTxns(small.deps, small.userId, [card(250, '2026-11-16')]);
    expect(a[0].text).toBe("Heads up, you're £20 past this week's £230. It happens.\nKeep the rest of the week light and Monday starts fresh.");
    const big = await monday();
    const b = await afterNewTxns(big.deps, big.userId, [card(900, '2026-11-16')]);
    expect(b[0].text).toBe("Heads up, you're £670 past this week's £230.\nMonday starts fresh, and I can help you plan the days till then.");
    for (const m of [a[0], b[0]]) expectClean(m);
  });

  it('no second message that evening on top of the note, unless more was spent since', async () => {
    on();
    // A Tuesday: on a Monday the 09:00 week message is already the day's one message.
    const tuesday = async () => {
      const w = await bankSignUp('sam', FRI);
      await w.to('2026-11-17', '12:00');
      expect(refresh(w.s(), w.clock.now()).day.allowanceToday).toBe(3800);
      return w;
    };
    const quiet = await tuesday();
    expect((await afterNewTxns(quiet.deps, quiet.userId, [card(55, '2026-11-17')])).map((m) => m.kind)).toEqual(['over_alert']);
    expect(quiet.s().flags.overAlertSpent).toBe(5500);
    expect((await quiet.to('2026-11-17', '21:00')).map((m) => m.kind)).toEqual([]);

    const more = await tuesday();
    await afterNewTxns(more.deps, more.userId, [card(55, '2026-11-17')]);
    await afterNewTxns(more.deps, more.userId, [card(40, '2026-11-17')]);
    const evening = await more.to('2026-11-17', '21:00');
    expect(evening.map((m) => m.kind)).toEqual(['eod_rebalance']);
    expect(evening[0].text).toContain('Your new daily amount is');
  });

  it('on a Monday the week message and the note are the day: no evening message as well', async () => {
    on();
    const w = await monday();
    await afterNewTxns(w.deps, w.userId, [card(47, '2026-11-16')]);
    await afterNewTxns(w.deps, w.userId, [card(40, '2026-11-16')]);
    expect((await w.to('2026-11-16', '21:00')).map((m) => m.kind)).toEqual([]);
  });

  it('with the switch off the note and the evening message are as they were', async () => {
    env({ CORE_THREE_ENABLED: true });
    const w = await monday();
    const sent = await afterNewTxns(w.deps, w.userId, [card(47, '2026-11-16')]);
    expect(sent[0].text.startsWith("Heads up: today's £47 is £15 over your £32 for today.")).toBe(true);
    expect((await w.to('2026-11-16', '21:00')).map((m) => m.kind)).toEqual(['eod_rebalance']);
    expect(w.s().flags.overAlertSpent).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------

describe('"my week so far", asked at any time', () => {
  it('gives the sign-up recap again: the figures, with no first-day tip and no question', async () => {
    on({ send: true });
    const w = await bankSignUp('sam', FRI);
    for (const ask of ['my week so far', "what's my week so far?", 'week recap', 'recap my week', 'Show me my week so far please']) {
      const out = await w.reply(ask);
      expect(out.map((m) => m.text), ask).toEqual([[
        "Here's your week so far, Mon to Thu:",
        '• £115 spent day to day. Biggest: 🍔 Food (£31) and 🛍️ Shopping (£31)',
        '• Next pay: £2,140 on Mon 30 Nov',
        '• Coming up: Three £18 on Sun and Netflix £12.99 on Fri 20 Nov',
        '',
        '*£0 of £98 spent* since you joined this week. £98 left, about £32 a day.', // "how am I doing", word for word
      ].join('\n')]);
      expectClean(out[0]);
    }
  });

  it('reads only that ask', () => {
    for (const t of ['my week so far', 'week so far', 'hows my week so far', 'weekly recap', 'recap of my week', 'recap this week so far']) expect(weekSoFarAsked(t), t).toBe(true);
    for (const t of ['how much have i spent so far', 'recap', 'my week', 'so far so good', 'send jay 20 this week', 'what did we talk about this week']) expect(weekSoFarAsked(t), t).toBe(false);
  });

  it('with the switch off the text is read as it was', async () => {
    env({ CORE_THREE_ENABLED: true });
    const w = await bankSignUp('sam', FRI);
    const out = await w.reply('my week so far');
    expect(out[0].text).not.toContain("Here's your week so far");
  });
});

// ---------------------------------------------------------------------------

describe('never more than the money in their current accounts (found on the live demo, 3 Dec 2026)', () => {
  /** Their current account holds `pence` (BALANCE_ENABLED=1). */
  function holds(w: Awaited<ReturnType<typeof bankSignUp>>, pence: number): void {
    vi.stubEnv('BALANCE_ENABLED', '1');
    const st = w.s();
    st.bank = {
      provider: 'truelayer', status: 'ok', ownNames: [], lastSyncAt: w.clock.now().toISOString(), balanceAt: w.clock.now().toISOString(),
      accounts: [{ id: 'a1', type: 'TRANSACTION', name: 'Current', balance: pence, currency: 'GBP' }],
    } as unknown as typeof st.bank;
    w.store.put(st);
  }

  it('"my week so far" ends as "how am I doing" does, with the same cap line', async () => {
    on();
    const w = await bankSignUp('sam', FRI);
    holds(w, 2000);
    const status = (await w.reply('how am i doing'))[0].text;
    expect(status).toContain("Your current accounts have £20, so I've kept to that.");
    const recap = (await w.reply('my week so far'))[0].text;
    expect(recap.startsWith("Here's your week so far, Mon to Thu:")).toBe(true);
    expect(recap.endsWith(status)).toBe(true);
  });

  it('the going-out figure is worked from what they hold, and says so', async () => {
    on();
    const w = await bankSignUp('sam', FRI);
    await w.to('2026-11-16', '10:00');
    holds(w, 3000); // the week has £230 left, the account £30
    const out = await w.reply("i'm going out tonight");
    expect(out.map((m) => m.text)).toEqual(["Have a good one 🎉 Your bigger days out have cost about £21 over the last 3 months. This week I'd keep it to £18, so the other 6 days still get £2 each. I'm going by what's in your account right now."]);
    expectClean(out[0]);
    // Plenty in the account: the figure is the week's, with nothing said about the account.
    const rich = await bankSignUp('sam', FRI);
    await rich.to('2026-11-16', '10:00');
    holds(rich, 500_000);
    expect((await rich.reply("i'm going out tonight"))[0].text).toBe("Have a good one 🎉 Your bigger days out have cost about £21 over the last 3 months, and today's £32 covers that.");
  });

  it('the Monday message says the lowered week, and nothing when the account is empty', async () => {
    on();
    const w = await bankSignUp('sam', FRI);
    await w.to('2026-11-15', '22:00', false);
    holds(w, 5000);
    const monday = (await w.to('2026-11-16', '10:00')).find((m) => m.text.includes('New week'))!;
    expect(monday.text.split('\n')[0]).toBe("Morning Sam ☀️ New week: *£50* to spend, about *£7* a day. I'm going by what's in your account right now.");
    expectClean(monday);

    const empty = await bankSignUp('sam', FRI);
    await empty.to('2026-11-15', '22:00', false);
    holds(empty, 0);
    expect((await empty.to('2026-11-16', '10:00')).filter((m) => m.text.includes('New week'))).toEqual([]);
  });

  it('the first look says the lowered week too', () => {
    const plan = { weekStart: '2026-11-09', weekEnd: '2026-11-15', countFrom: '2026-11-13', prorated: true, available: 9800, budget: 23_000, obligationsWeekly: 23_900, goalsWeekly: 0 } as WeekPlan;
    expect(sts.weekAmountLine({ plan, allowanceToday: 3200, goals: [], capped: { week: 4000, perDay: 1300 } }))
      .toBe("You can spend about *£40* for the rest of this week, roughly *£13* a day. I'm going by what's in your account right now.");
    expect(sts.weekAmountLine({ plan, allowanceToday: 3200, goals: [], capped: null }))
      .toBe('You can spend about *£98* for the rest of this week, roughly *£32* a day, with your bills already set aside.');
  });

  it('the figures: lowered only when the account holds less than the week has left', async () => {
    on();
    const w = await bankSignUp('sam', FRI);
    const snap = () => refresh(w.s(), w.clock.now());
    expect(weekByBalance(w.s(), snap())).toBeNull(); // no balance known
    holds(w, 4000);
    expect(weekByBalance(w.s(), snap())).toEqual({ week: 4000, perDay: 1300 });
    holds(w, 50_000);
    expect(weekByBalance(w.s(), snap())).toBeNull();
  });
});
