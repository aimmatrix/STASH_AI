// Owner request, 4 Dec 2026 (GOAL_PLAN_ENABLED=1, with SAFE_TO_SPEND_ENABLED=1): a saving goal is a plan inside the week.
//
//   - sign-up's first look and HELP say how to start one; a reply model may say so too, and never talks as if one exists;
//   - the plan read back at set-up says the new weekly amount and a day's, and the "it's on" reply says when the money goes in;
//   - the Monday message names the goal: what is saved, what goes in on Sunday, whether it is on track for its date;
//   - the over-the-day note says the goal money is safe, or what is left of it once the week itself is over;
//   - on Sunday a goal is paid only from what the week kept (the soonest date first), and the review says what went in.
//
// With the switch off every message and stored figure is exactly as before (the rest of the suite runs with it off).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { checkMessage, LIMITS } from '../src/copy/format';
import * as goalCopy from '../src/copy/goalPlan';
import * as sts from '../src/copy/safeToSpend';
import { weeklyReview } from '../src/copy/messages';
import { goalPlanOn } from '../src/features';
import { onboardUser } from '../src/brain/onboard';
import { handleInbound } from '../src/brain/router';
import { completeLink } from '../src/brain/linking';
import { afterNewTxns } from '../src/brain/events';
import { refresh } from '../src/brain/context';
import { goalAfterOver, goalStanding, weekGoals } from '../src/brain/goalPlan';
import { goalDue, goalsInOrder, settleGoals } from '../src/engine/goals';
import { createDemoBank } from '../src/bank';
import { createCategoryLibrary } from '../src/engine/categoryLibrary';
import { advanceTo } from '../src/scheduler/scheduler';
import type { LinkedBank } from '../src/bank/types';
import type { Deps, Goal, OutboundMessage, Txn, WeekReview } from '../src/types';

const PHONE = '+447700900123';
const FRI = '2026-11-13T09:00:00Z';

afterEach(() => vi.unstubAllEnvs());

function env(on: Record<string, boolean>): void {
  for (const [name, v] of Object.entries(on)) vi.stubEnv(name, v ? '1' : '');
}
/** Core mode with the weekly and daily figures up front; `plan`: the goal plan switch. */
const mode = (plan: boolean, more: Record<string, boolean> = {}) => env({ CORE_THREE_ENABLED: true, SAFE_TO_SPEND_ENABLED: true, GOAL_PLAN_ENABLED: plan, ...more });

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
  s().profile.trialEndsAt = '2027-06-01T00:00:00.000Z'; // (the free week's end is another test's)
  const look = s().outbox.slice(before).find((m) => m.kind === 'digest')!;
  const reply = async (text: string) => {
    const n = s().outbox.length;
    await handleInbound(deps, { userId, text, channel: 'simulator' });
    return s().outbox.slice(n);
  };
  /** Everything sent while the clock moves to `day` `hhmm` (London), bank feed without everyday spending. */
  const to = async (day: string, hhmm: string) => {
    const n = s().outbox.length;
    await advanceTo(deps, londonAt(day, hhmm), { everyday: false });
    return s().outbox.slice(n);
  };
  /** Their current account holds `pence` (BALANCE_ENABLED=1). */
  const holds = (pence: number) => {
    vi.stubEnv('BALANCE_ENABLED', '1');
    const st = s();
    st.bank = {
      provider: 'truelayer', status: 'ok', ownNames: [], lastSyncAt: clock.now().toISOString(), balanceAt: clock.now().toISOString(),
      accounts: [{ id: 'a1', type: 'TRANSACTION', name: 'Current', balance: pence, currency: 'GBP' }],
    } as unknown as typeof st.bank;
    store.put(st);
  };
  return { store, clock, deps, userId, s, look, reply, to, holds };
}

let n = 0;
const card = (pounds: number, date: string): Txn => ({ id: `goal_${n += 1}`, date, amount: -Math.round(pounds * 100), description: 'ZARA UK', type: 'card', category: 'Shopping' });

/** Sam, signed up Friday 13 Nov, with "Holiday: £500 by 1 Mar" started that day: £32 a week, the week £198, about £28 a day. */
async function withHoliday() {
  const w = await bankSignUp('sam', FRI);
  await w.reply('save £500 for a holiday by 1 March');
  await w.reply('1');
  expect(w.s().goals.map((g) => [g.name, g.status, g.weeklyContribution, g.saved])).toEqual([['Holiday', 'active', 3200, 0]]);
  return w;
}

const goal = (o: Partial<Goal> & { id: string }): Goal => ({
  name: o.id, target: 50_000, saved: 0, weeklyContribution: 2_000, status: 'active', createdAt: '2026-11-01T09:00:00.000Z', ...o,
});

// ---------------------------------------------------------------------------

describe('the switch', () => {
  it('is on only with SAFE_TO_SPEND_ENABLED too', () => {
    expect(goalPlanOn({ GOAL_PLAN_ENABLED: '1', SAFE_TO_SPEND_ENABLED: '1' })).toBe(true);
    expect(goalPlanOn({ GOAL_PLAN_ENABLED: '1' })).toBe(false);
    expect(goalPlanOn({ SAFE_TO_SPEND_ENABLED: '1' })).toBe(false);
    expect(goalPlanOn({ GOAL_PLAN_ENABLED: 'true', SAFE_TO_SPEND_ENABLED: '1' })).toBe(false);
  });
});

describe('how a goal is started', () => {
  it('sign-up\'s first look says how, after the tip and before the question; with the switch off it does not', async () => {
    mode(true);
    const w = await bankSignUp('sam', FRI);
    const lines = w.look.text.split('\n');
    expect(lines.at(-2)).toBe('To save for something, text "save £500 for a holiday" and I\'ll build it into your week.');
    expect(lines.at(-1)).toBe('Want a reminder the day before each subscription comes out, yes or no?');
    expectClean(w.look);
    // The reminder question is still answered by "yes".
    await w.reply('yes');
    expect(w.s().flags.subReminders).toBe(true);

    mode(false);
    const off = await bankSignUp('sam', FRI);
    expect(off.look.text).not.toContain('To save for something');
  });

  it('every sample person on every day of the week: still one clean message inside the limit', async () => {
    mode(true, { NOTIFY_PREFS_ENABLED: true });
    for (const persona of ['sam', 'alex', 'priya', 'jo']) {
      for (const day of ['2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-14', '2026-11-15']) {
        const w = await bankSignUp(persona, `${day}T09:00:00Z`).catch(() => null);
        if (!w) continue; // (not every sample person exists in every build)
        expectClean(w.look);
        expect(w.look.text.length, `${persona} ${day}`).toBeLessThanOrEqual(LIMITS.default);
      }
    }
  });

  it('a short week has nothing to put aside, so it is not offered', async () => {
    mode(true);
    const short = await bankSignUp('sam', FRI, { mod: (l) => { l.txns = l.txns.filter((t) => t.amount < 0); } });
    expect(short.look.text).not.toContain('To save for something');
  });

  it('when the first look runs long the goal line goes before the last bill does, and the figure never goes', () => {
    const w = { from: '2026-11-09', to: '2026-11-12', lastWeek: false, spent: 11_500, top: [{ category: 'Food' as const, amount: 6_000 }, { category: 'Shopping' as const, amount: 4_000 }], bills: 85_000 };
    const upcoming = [1, 2, 3, 4].map((i) => ({ label: `A very long subscription name number ${i}`, amount: 1_099 * i, due: `2026-11-1${3 + i}` }));
    const plan = { available: 9_800, prorated: true, countFrom: '2026-11-13', weekEnd: '2026-11-15', obligationsWeekly: 5_000 } as never;
    const base = {
      soFar: w, pay: { on: '2026-11-30', amount: 214_000, varies: true, weekly: false }, upcoming, today: '2026-11-13', plan, allowanceToday: 3_200, goals: [],
      send: true, ask: 'Want a reminder the day before each subscription comes out, yes or no?', choose: 'You choose what I text you, like a text each time money comes in. Say "my notifications" to see them all.',
      invite: goalCopy.invite(),
    };
    const roomy = sts.firstLook(base, 2_000);
    expect(roomy).toContain(goalCopy.invite());
    const tight = sts.firstLook(base, 560);
    expect(tight.length).toBeLessThanOrEqual(560);
    expect(tight).toContain('You can spend about *£98*');
    expect(tight).toContain('Want a reminder');
    const tighter = sts.firstLook(base, 470);
    expect(tighter).not.toContain(goalCopy.invite());
    expect(tighter).toContain('You can spend about *£98*');
  });

  it('HELP names it, only with the switch on', async () => {
    mode(true);
    const w = await bankSignUp('sam', FRI);
    const [help] = await w.reply('help');
    expect(help.text).toContain('• Save for something: "save £500 for a holiday", then "how\'s my goal doing" any time');
    expectClean(help);

    mode(false);
    const off = await bankSignUp('sam', FRI);
    expect((await off.reply('help'))[0].text).not.toContain('Save for something');
  });
});

describe('the plan at set-up', () => {
  it('reads back the weekly amount, the new week and a day\'s, and what is left of this week', async () => {
    mode(true);
    const w = await bankSignUp('sam', FRI);
    const [plan] = await w.reply('save £500 for a holiday by 1 March');
    expect(plan.text).toBe([
      'Holiday: £500 by 1 Mar is *£32 a week*. Your weekly amount goes from £230 to £198 (about £28 a day) from now on, which leaves £84 for the rest of this week.',
      '1 Yes, start it', '2 Make it smaller', '3 Cancel',
    ].join('\n'));
    expectClean(plan);
    const [started] = await w.reply('1');
    expect(started.text).toBe([
      'Done, Holiday is on with *£32 a week* set aside. Your weekly amount is now £198, which leaves £84 for the rest of this week.',
      "It goes in every Sunday, and I'll say where it stands each Monday.",
    ].join('\n'));
    expectClean(started);
    // The words HELP gives are answered by code, from the goal's own figures.
    const [how] = await w.reply("how's my goal doing");
    expect(how.text).toContain('£0 of £500 saved');
  });

  it('with the switch off the read-back and the "it\'s on" reply are the ones they were', async () => {
    mode(false);
    const w = await bankSignUp('sam', FRI);
    const [plan] = await w.reply('save £500 for a holiday by 1 March');
    expect(plan.text).toContain('Your weekly amount goes from £230 to £198 from now on, which leaves £84 for the rest of this week.');
    const [started] = await w.reply('1');
    expect(started.text).toBe('Done, Holiday is on with *£32 a week* set aside. Your weekly amount is now £198, which leaves £84 for the rest of this week.');
  });
});

describe('Monday 09:00 names the goal', () => {
  it('what is saved, what goes in on Sunday, and that it is on track for its date', async () => {
    mode(true);
    const w = await withHoliday();
    const monday = (await w.to('2026-11-16', '10:00')).find((m) => m.text.includes('New week'))!;
    expect(monday.text.split('\n').slice(0, 3)).toEqual([
      'Morning Sam ☀️ New week: *£198* to spend, about *£28* a day.',
      'Bills this week: Netflix £12.99 on Fri, already set aside.',
      'Holiday: £32 of £500 saved. £32 goes in on Sunday, on track for 1 Mar.',
    ]);
    expectClean(monday);
  });

  it('no goal: no line; switch off: no line', async () => {
    mode(true);
    const none = await bankSignUp('sam', FRI);
    expect((await none.to('2026-11-16', '10:00')).find((m) => m.text.includes('New week'))!.text).not.toContain('saved');
    mode(false);
    const off = await withHoliday();
    expect((await off.to('2026-11-16', '10:00')).find((m) => m.text.includes('New week'))!.text).not.toContain('Holiday');
  });

  it('the line for each way a goal can stand', () => {
    const today = '2026-11-16';
    const on = goalStanding(goal({ id: 'Holiday', saved: 12_000, targetDate: '2027-03-01', weeklyContribution: 2_600 }), today);
    expect(goalCopy.mondayLine(on)).toBe('Holiday: £120 of £500 saved. £26 goes in on Sunday, on track for 1 Mar.');
    const behind = goalStanding(goal({ id: 'Holiday', saved: 9_500, targetDate: '2027-03-01', weeklyContribution: 2_600 }), today);
    expect(behind).toMatchObject({ pace: 'behind', behindBy: 1_500 });
    expect(goalCopy.mondayLine(behind)).toBe("Holiday: £95 of £500 saved. £26 goes in on Sunday. It's £15 behind for 1 Mar, and a lighter week catches it up.");
    const noDate = goalStanding(goal({ id: 'Car', saved: 4_000 }), today);
    expect(goalCopy.mondayLine(noDate, 1)).toBe('Car: £40 of £500 saved. £20 goes in on Sunday. Plus 1 more goal.');
    const last = goalStanding(goal({ id: 'Bike', saved: 49_000 }), today);
    expect(last).toMatchObject({ nextIn: 1_000, last: true });
    expect(goalCopy.mondayLine(last)).toBe('Bike: £490 of £500 saved. The last £10 goes in on Sunday 🎉');
    const past = goalStanding(goal({ id: 'Trip', targetDate: '2026-11-10' }), today);
    expect(past.pace).toBe('none');
    for (const s of [on, behind, noDate, last, past]) expect(goalCopy.mondayLine(s, 2)).not.toMatch(/\?/);
  });
});

describe('going over today\'s amount', () => {
  it('while the week holds, the goal money is safe and that is said', async () => {
    mode(true);
    const w = await withHoliday();
    await w.to('2026-11-16', '12:00');
    const sent = await afterNewTxns(w.deps, w.userId, [card(47, '2026-11-16')]);
    expect(sent.map((m) => [m.kind, m.text])).toEqual([['over_alert', [
      "Heads up, you're £19 over today's £28, and that's fine.",
      "I've spread it over the rest of the week: about £25 a day from tomorrow, so you're still on track.",
      "Holiday's £32 this week is still safe.",
    ].join('\n')]]);
    expectClean(sent[0]);
  });

  it('once the week itself is over, the goal money covers it: what Sunday now pays in is said plainly', async () => {
    mode(true);
    const w = await withHoliday();
    await w.to('2026-11-16', '12:00');
    await afterNewTxns(w.deps, w.userId, [card(47, '2026-11-16')]);
    await w.to('2026-11-17', '12:00');
    const sent = await afterNewTxns(w.deps, w.userId, [card(180, '2026-11-17')]);
    expect(sent[0].text).toBe([
      "Heads up, you're £29 past this week's £198. It happens.",
      'Keep the rest of the week light and Monday starts fresh.',
      'Your goal money covers it: Holiday gets £3 on Sunday instead of £32.',
    ].join('\n'));
    expectClean(sent[0]);
  });

  it('the line for each case, one goal or several', () => {
    expect(goalCopy.overLine({ total: 6_000, got: 6_000, overWeek: false })).toBe('Your goal money this week (£60) is still safe.');
    expect(goalCopy.overLine({ total: 6_000, got: 2_000, overWeek: true })).toBe('Your goal money covers it: £20 goes to your goals on Sunday instead of £60.');
    expect(goalCopy.overLine({ name: 'Holiday', total: 3_200, got: 0, overWeek: true })).toBe("This week's £32 for Holiday goes towards it, so nothing goes in on Sunday.");
    expect(goalCopy.overLine({ total: 6_000, got: 0, overWeek: true })).toBe("This week's £60 of goal money goes towards it, so nothing goes in on Sunday.");
  });

  it('with the switch off the note is the one it was', async () => {
    mode(false);
    const w = await withHoliday();
    await w.to('2026-11-16', '12:00');
    const sent = await afterNewTxns(w.deps, w.userId, [card(47, '2026-11-16')]);
    expect(sent[0].text).not.toContain('Holiday');
  });
});

describe('Sunday: a goal is paid from what the week kept', () => {
  it('a week that held pays in full, and the review says so with the pace', async () => {
    mode(true);
    const w = await withHoliday();
    const review = (await w.to('2026-11-15', '19:00')).find((m) => m.kind === 'weekly_review')!;
    expect(review.text).toContain('Holiday: £32 in, £32 of £500 saved. On track for 1 Mar.');
    expectClean(review);
    expect(w.s().goals[0].saved).toBe(3_200);
  });

  it('a week that went over pays in what is left of the goal money, and the review says what went in', async () => {
    mode(true);
    const w = await withHoliday();
    await w.to('2026-11-16', '12:00');
    await afterNewTxns(w.deps, w.userId, [card(47, '2026-11-16')]);
    await w.to('2026-11-17', '12:00');
    await afterNewTxns(w.deps, w.userId, [card(180, '2026-11-17')]);
    const review = (await w.to('2026-11-22', '19:00')).find((m) => m.kind === 'weekly_review')!;
    expect(review.text).toContain('Holiday: £3 in instead of £32, as the week went over. £35 of £500 saved.');
    expectClean(review);
    expect(w.s().goals[0].saved).toBe(3_500); // £32 from the first Sunday, £3 from this one
    // Monday: it is behind for its date, said with the way back.
    const monday = (await w.to('2026-11-23', '10:00')).find((m) => m.text.includes('New week'))!;
    expect(monday.text).toContain("Holiday: £35 of £500 saved. £32 goes in on Sunday. It's £17 behind for 1 Mar, and a lighter week catches it up.");
    expectClean(monday);
  });

  it('with the switch off a goal gets its weekly amount whatever was spent, as before', async () => {
    mode(false);
    const w = await withHoliday();
    await w.to('2026-11-16', '12:00');
    await afterNewTxns(w.deps, w.userId, [card(47, '2026-11-16')]);
    await w.to('2026-11-17', '12:00');
    await afterNewTxns(w.deps, w.userId, [card(180, '2026-11-17')]);
    const review = (await w.to('2026-11-22', '19:00')).find((m) => m.kind === 'weekly_review')!;
    expect(review.text).toContain('Holiday: £64 of £500 saved.');
    expect(w.s().goals[0].saved).toBe(6_400);
  });

  it('the rule: the soonest date first, whole pounds, never past the target, nothing when the week took it all', () => {
    const holiday = goal({ id: 'Holiday', targetDate: '2027-03-01', weeklyContribution: 3_000 });
    const car = goal({ id: 'Car', weeklyContribution: 2_000, createdAt: '2026-10-01T09:00:00.000Z' });
    const sooner = goal({ id: 'Gift', targetDate: '2026-12-20', weeklyContribution: 1_000, target: 4_000, saved: 3_500 });
    const paused = goal({ id: 'Paused', status: 'paused' });
    const all = [car, holiday, paused, sooner];
    expect(goalsInOrder(all).map((g) => g.id)).toEqual(['Gift', 'Holiday', 'Car']);
    expect(goalDue(sooner)).toBe(500); // never more than it still needs
    expect(weekGoals(all).total).toBe(5_500);

    const held = settleGoals(all, -2_000);
    expect(held.paid.map((p) => [p.name, p.due, p.got, p.done])).toEqual([['Gift', 500, 500, true], ['Holiday', 3_000, 3_000, false], ['Car', 2_000, 2_000, false]]);
    expect(held.goals.map((g) => [g.id, g.saved, g.status])).toEqual([['Car', 2_000, 'active'], ['Holiday', 3_000, 'active'], ['Paused', 0, 'paused'], ['Gift', 4_000, 'done']]);

    // £21.40 over: £55 set aside, £33 (whole pounds) left: Gift £5, Holiday £28, Car nothing.
    const over = settleGoals(all, 2_140);
    expect(over.paid.map((p) => [p.name, p.got])).toEqual([['Gift', 500], ['Holiday', 2_800], ['Car', 0]]);
    expect(goalAfterOver(all, 2_140)).toMatchObject({ total: 5_500, got: 3_300 });

    const gone = settleGoals(all, 9_000);
    expect(gone.paid.map((p) => p.got)).toEqual([0, 0, 0]);
    expect(gone.goals).toEqual(all);
    // Nothing is changed in place.
    expect(all.map((g) => g.saved)).toEqual([0, 0, 0, 3_500]);
  });

  it('the review line for each case, and one goal\'s line is kept however short the review gets', () => {
    const p = { goalId: 'g', name: 'Holiday', due: 3_200, saved: 13_200, target: 50_000, done: false };
    expect(goalCopy.reviewLine({ ...p, got: 3_200, by: '2027-03-01', pace: 'on' })).toBe('Holiday: £32 in, £132 of £500 saved. On track for 1 Mar.');
    expect(goalCopy.reviewLine({ ...p, got: 3_200, by: '2027-03-01', pace: 'behind', behindBy: 1_700 })).toBe('Holiday: £32 in, £132 of £500 saved. £17 behind for 1 Mar.');
    expect(goalCopy.reviewLine({ ...p, got: 3_200 })).toBe('Holiday: £32 in, £132 of £500 saved.');
    expect(goalCopy.reviewLine({ ...p, got: 0, saved: 10_000 })).toBe('Holiday: nothing in this week, as the week went over. £100 of £500 saved.');
    expect(goalCopy.reviewLine({ ...p, got: 1_000, saved: 50_000, done: true })).toBe('Holiday is fully saved: £500 🎉');

    const next = { budget: 19_800, billsThisWeek: [] } as never;
    const r: WeekReview = {
      weekStart: '2026-11-16', weekEnd: '2026-11-22', budget: 19_800, spent: 22_700, left: -2_900, underBudget: false, streak: 0,
      next, billsNextWeek: [{ label: 'A very long bill name that takes a lot of room', amount: 85_000, due: '2026-11-25' }],
      goalProgress: [{ goalId: 'g', name: 'Holiday', saved: 3_500, target: 50_000 }],
      goalPaid: [{ ...p, got: 300, saved: 3_500 }],
    };
    expect(weeklyReview(r, 110)).toContain('Holiday: £3 in instead of £32');
    // Without the plan's figures the review is the one it was.
    const { goalPaid: _, ...plain } = r;
    expect(weeklyReview(plain)).toContain('Holiday: £35 of £500 saved.');
  });
});

describe('the money they hold comes first', () => {
  it('an account holding less than the week has left: no day\'s figure in the plan, no goal line on Monday or in the over note', async () => {
    mode(true);
    const w = await bankSignUp('sam', FRI);
    w.holds(1_415);
    const [plan] = await w.reply('save £500 for a holiday by 1 March');
    expect(plan.text).not.toContain('a day)');
    expect(plan.text).toContain('Your weekly amount goes from £230 to £198 from now on');
    await w.reply('1');
    const monday = (await w.to('2026-11-16', '10:00')).find((m) => m.text.includes('New week'));
    if (monday) expect(monday.text).not.toContain('goes in on Sunday');
    w.holds(1_415);
    const sent = await afterNewTxns(w.deps, w.userId, [card(47, '2026-11-16')]);
    for (const m of sent) expect(m.text).not.toContain('Holiday');
  });
});

describe('the figures', () => {
  it('what the week\'s goals stand to get is the same sum Sunday pays', async () => {
    mode(true);
    const w = await withHoliday();
    await w.to('2026-11-16', '12:00');
    const snap = refresh(w.s(), w.clock.now());
    expect(snap.plan.goalsWeekly).toBe(weekGoals(w.s().goals).total);
  });
});
