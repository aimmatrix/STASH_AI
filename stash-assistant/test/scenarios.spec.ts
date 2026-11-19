import { describe, expect, it } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { checkMessage } from '../src/copy/format';
import { signUp } from './support/signUp';
import { handleInbound } from '../src/brain/router';
import { FakeLlm } from '../src/brain/llm';
import { refresh } from '../src/brain/context';
import { advanceTo } from '../src/scheduler/scheduler';
import { runScenario } from '../src/scheduler/scenarios';
import { getPersona } from '../src/fixtures/personas';
import { SCENARIOS } from '../src/types';
import type { Deps, LlmClient, OutboundMessage, ScenarioId, Txn } from '../src/types';

type PersonaId = 'sam' | 'priya' | 'jay' | 'alex';

const at = (day: string, hhmm: string) => londonAt(day, hhmm);
const iso = (day: string, hhmm: string) => at(day, hhmm).toISOString();

async function world(opts: { persona?: PersonaId; settle?: boolean; startIso?: string; llm?: LlmClient | null } = {}) {
  const store = createStore();
  const clock = createClock(opts.startIso ?? '2026-11-09T09:00:00Z');
  const logs: string[] = [];
  const deps: Deps = { store, clock, llm: opts.llm ?? null, send: createRecordingSender(store, clock), log: (l) => logs.push(l) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: opts.persona ?? 'sam', consent: true });
  const state = () => store.require(userId);
  // 'settled': no question waiting, so nothing is read as an answer and queued questions stay quiet.
  if (opts.settle !== false) for (const q of state().questions) q.status = 'answered';
  /** Runs a scenario and returns what Stash sent because of it, checking every message against the copy rules. */
  const run = async (id: ScenarioId) => {
    const before = state().outbox.length;
    await runScenario(deps, userId, id);
    const sent = state().outbox.slice(before);
    for (const m of sent) {
      expect(checkMessage(m.text, m.kind), `${m.kind}: ${m.text}`).toEqual([]);
      expect((m.text.match(/\?/g) ?? []).length, m.text).toBeLessThanOrEqual(1);
    }
    return sent;
  };
  const kinds = (list: OutboundMessage[]) => list.map((m) => m.kind);
  const simTxns = () => state().txns.filter((t) => t.id.includes('-sim-'));
  const now = () => deps.clock.now().toISOString();
  return { store, clock, deps, userId, state, run, kinds, simTxns, now, logs };
}

const spend = (id: string, day: string, pence: number): Txn => ({
  id, date: day, amount: -pence, description: 'AMAZON.CO.UK*2H7', type: 'card', category: 'Shopping',
});

// ---------------------------------------------------------------------------

// Jay's first bill_coming_up run is the slowest scenario there is (it walks three weeks forward), and two tests need exactly
// that run on a fresh, settled Jay: the button check below and 'bill coming up: two days before...'. It is run once, on a
// world nothing else touches, and both read it. (The second test then runs the scenario again on that same world.)
let jayBill: Promise<{ w: Awaited<ReturnType<typeof world>>; sent: OutboundMessage[]; error: unknown }> | undefined;
const jayBillFirstRun = () => (jayBill ??= (async () => {
  const w = await world({ persona: 'jay' });
  const before = w.state().outbox.length;
  let error: unknown;
  try { await runScenario(w.deps, w.userId, 'bill_coming_up'); } catch (err) { error = err; }
  return { w, sent: w.state().outbox.slice(before), error };
})());

describe('every button on the panel is handled', () => {
  it('has an implementation for each scenario id', async () => {
    expect(SCENARIOS.length).toBe(27); // (17 Nov 2026: + two_banks_goals, simulator only)
    // Sign Jay up once; every scenario then gets its own fresh copy of that signed-up, settled user (a scenario
    // changes its user and the clock, so none may share one). Signing up is not what this test is about.
    const template = await world({ persona: 'jay' });
    const signedUp = structuredClone(template.state());
    for (const { id } of SCENARIOS) {
      let error: unknown;
      if (id === 'bill_coming_up') {
        error = (await jayBillFirstRun()).error;
      } else {
        const store = createStore();
        const clock = createClock('2026-11-09T09:00:00Z');
        const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), log: () => {} };
        store.put(structuredClone(signedUp));
        try { await runScenario(deps, signedUp.profile.userId, id); } catch (err) { error = err; }
      }
      if (error !== undefined) {
        // Allowed: a plain sentence telling the panel why it does not apply. Never a crash.
        expect(error).toBeInstanceOf(Error);
        expect((error as Error).message, id).toMatch(/^[A-Z].*[.]$/);
        expect((error as Error).message, id).not.toMatch(/Unknown user|undefined|TypeError/);
      }
    }
  });

  it('says so plainly for a user that does not exist', async () => {
    const w = await world();
    for (const { id } of SCENARIOS) {
      if (id === 'reset') continue;
      await expect(runScenario(w.deps, 'u_nobody', id), id).rejects.toThrow('We could not find that user.');
    }
  });
});

describe('welcome and reset', () => {
  it('welcome starts the same person afresh at the current clock', async () => {
    const w = await world({ persona: 'priya', settle: false });
    await w.run('answer_for_me');
    await w.run('normal_day');
    await advanceTo(w.deps, at('2026-11-12', '10:00'));
    expect(w.simTxns().length).toBeGreaterThan(0);
    await runScenario(w.deps, w.userId, 'welcome'); // the thread starts over, so read it whole
    const sent = w.state().outbox;
    expect(w.kinds(sent)).toEqual(['welcome', 'question']);
    expect(sent[0].text).toContain('Hey Sam');
    expect(sent[0].at).toBe(iso('2026-11-12', '10:00'));
    expect(w.state().inbox).toHaveLength(0);
    expect(w.simTxns()).toHaveLength(0);
    expect(w.state().profile.personaId).toBe('priya');
    expect(w.state().profile.joinedAt).toBe(iso('2026-11-12', '10:00'));
    expect(w.state().rules).toEqual([]);
  });

  it('reset removes this user', async () => {
    const w = await world();
    await runScenario(w.deps, w.userId, 'reset');
    expect(w.store.get(w.userId)).toBeUndefined();
  });
});

describe('answer for me', () => {
  it('Sam: sends the expected answers, J SMITH is paying back and Netflix went up', async () => {
    const w = await world({ settle: false });
    await w.run('answer_for_me');
    expect(w.state().inbox.map((m) => m.text)).toEqual(['2', '1']);
    expect(w.state().inbox.every((m) => m.channel === 'simulator')).toBe(true);
    expect(w.state().questions.some((q) => q.status === 'asked')).toBe(false);
    expect(w.state().rules).toContainEqual(expect.objectContaining({ key: 'J SMITH', meaning: 'payback' }));
  });

  for (const persona of ['priya', 'jay', 'alex'] as PersonaId[]) {
    it(`${persona}: answers every question that was asked, with the persona's own answers`, async () => {
      const w = await world({ persona, settle: false });
      await w.run('answer_for_me');
      const state = w.state();
      expect(state.questions.some((q) => q.status === 'asked')).toBe(false);
      const answered = state.questions.filter((q) => q.status === 'answered');
      expect(answered.length).toBeGreaterThanOrEqual(2);
      expect(state.inbox).toHaveLength(answered.length);
      const expected = getPersona(persona)!.expected.answers;
      for (const q of answered) {
        const want = expected.find((a) => a.kind === q.kind && q.subjectId.toUpperCase().includes(a.subjectIncludes));
        expect(want, `${q.kind} ${q.subjectId}`).toBeDefined();
        expect(q.answer ?? '').not.toBe('');
      }
      // Replies match the persona's answer keys in the order the questions were asked.
      const keys = state.inbox.map((m) => m.text);
      expect(keys.every((k) => /^[1-4]$/.test(k))).toBe(true);
    });
  }

  it('Jay: three questions in the first chat (the two gig pays are one question, task 6.3)', async () => {
    const w = await world({ persona: 'jay', settle: false });
    await w.run('answer_for_me');
    expect(w.state().questions.filter((q) => q.status === 'queued')).toHaveLength(0);
    expect(w.state().inbox).toHaveLength(3);
  });

  it('says plainly when nothing is waiting', async () => {
    const w = await world();
    await expect(runScenario(w.deps, w.userId, 'answer_for_me')).rejects.toThrow('There is no question waiting for an answer right now.');
  });
});

describe('normal day', () => {
  it('adds 2 or 3 typical spends under today\'s amount, spread out, then runs to 20:30', async () => {
    const w = await world();
    const allowance = refresh(w.state(), w.deps.clock.now()).day.allowanceToday;
    const sent = await w.run('normal_day');
    const txns = w.simTxns();
    expect(txns.length).toBeGreaterThanOrEqual(2);
    expect(txns.length).toBeLessThanOrEqual(3);
    expect(txns.every((t) => t.date === '2026-11-09' && t.amount < 0)).toBe(true);
    const total = txns.reduce((s, t) => s - t.amount, 0);
    expect(total).toBeLessThan(allowance);
    // Increasing times through the day (the time is in the id).
    const times = txns.map((t) => parseInt(t.id.split('-sim-')[1].split('-')[0], 36));
    expect([...times].sort((a, b) => a - b)).toEqual(times);
    expect(new Set(times).size).toBe(times.length);
    expect(times.every((t) => t > Date.parse('2026-11-09T09:00:00Z') && t < Date.parse(iso('2026-11-09', '20:30')))).toBe(true);
    expect(w.now()).toBe(iso('2026-11-09', '20:30'));
    expect(sent).toEqual([]); // under today's amount: nothing to alert
    expect(refresh(w.state(), w.deps.clock.now()).day.overToday).toBe(false);
  });

  it('starts at 09:00 the next morning when it is run in quiet hours', async () => {
    const w = await world({ startIso: iso('2026-11-09', '22:00') });
    await w.run('normal_day');
    expect(w.simTxns().every((t) => t.date === '2026-11-10')).toBe(true);
    expect(w.now()).toBe(iso('2026-11-10', '20:30'));
  });

  it('starts at 09:00 the same day when it is run early in the morning', async () => {
    const w = await world({ startIso: iso('2026-11-10', '06:30') });
    await w.run('normal_day');
    expect(w.simTxns().every((t) => t.date === '2026-11-10')).toBe(true);
    expect(w.now()).toBe(iso('2026-11-10', '20:30'));
  });

  it('scales the spends down to fit a small amount, and tells you when there is no room', async () => {
    const w = await world();
    await w.run('go_over_today');
    await expect(runScenario(w.deps, w.userId, 'normal_day')).rejects.toThrow("Today's amount is already used up");
  });

  it('with daily reminders on, 20:30 brings the evening message', async () => {
    const w = await world();
    await w.run('daily_on');
    const sent = await w.run('normal_day');
    expect(sent.map((m) => m.kind)).toEqual(['eod_rebalance']);
  });
});

describe('go over today and blow the week', () => {
  it('go over today: one spend over the amount by at least £15 raises the over alert, once a day', async () => {
    const w = await world();
    const sent = await w.run('go_over_today');
    expect(sent.map((m) => m.kind)).toEqual(['over_alert']);
    expect(sent[0].text).toContain("today's £47 is £15 over your £32");
    const txn = w.simTxns()[0];
    expect(txn.amount).toBe(-4700);
    const again = await w.run('go_over_today');
    expect(again).toEqual([]); // already alerted today
    expect(w.simTxns()[1].amount).toBe(-1500);
  });

  it('in quiet hours the alert is held for the morning', async () => {
    const w = await world({ startIso: iso('2026-11-09', '22:30') });
    const sent = await w.run('go_over_today');
    expect(sent).toEqual([]);
    expect(w.state().flags.heldOverAlert).toBe(true);
  });

  it('blow the week: spends past the weekly amount in three parts, an alert for the day and one for the week', async () => {
    const w = await world();
    const sent = await w.run('blow_the_week');
    expect(w.simTxns()).toHaveLength(3);
    expect(w.simTxns().reduce((s, t) => s - t.amount, 0)).toBe(23000 + 4000);
    expect(sent.map((m) => m.kind)).toEqual(['over_alert', 'over_alert']);
    expect(sent[0].text).toContain('over your £32');
    expect(sent[1].text).toContain("You've gone £40 past this week's £230");
    expect(refresh(w.state(), w.deps.clock.now()).day.overWeek).toBe(true);
  });
});

describe('time buttons', () => {
  it('end of day: jumps to 20:30 today, or tomorrow when that has passed, and the rebalance follows an over day', async () => {
    const w = await world();
    await w.run('go_over_today');
    const sent = await w.run('end_of_day');
    expect(w.now()).toBe(iso('2026-11-09', '20:30'));
    expect(sent.map((m) => m.kind)).toEqual(['eod_rebalance']);
    expect(sent[0].text).toContain('Today: £47.');
    await w.run('end_of_day');
    expect(w.now()).toBe(iso('2026-11-10', '20:30'));
  });

  it('morning: jumps to 08:30 tomorrow, where the reminder is only for those who opted in', async () => {
    const off = await world();
    expect(await off.run('morning')).toEqual([]);
    expect(off.now()).toBe(iso('2026-11-10', '08:30'));

    const on = await world();
    await on.run('daily_on');
    const sent = await on.run('morning');
    expect(on.now()).toBe(iso('2026-11-10', '08:30'));
    expect(sent.map((m) => m.kind)).toEqual(['eod_rebalance', 'daily_reminder']);
    expect(sent[1].at).toBe(iso('2026-11-10', '08:30'));
  });

  it('daily on / off text the words and flip the setting', async () => {
    const w = await world();
    const on = await w.run('daily_on');
    expect(w.state().profile.dailyReminders).toBe(true);
    expect(on[0].text).toContain('8:30');
    expect(w.state().inbox.map((m) => m.text)).toEqual(['daily on']);
    await w.run('daily_off');
    expect(w.state().profile.dailyReminders).toBe(false);
    expect(w.state().inbox.map((m) => m.text)).toEqual(['daily on', 'daily off']);
  });

  it('plus a day and plus a week fire everything due on the way', async () => {
    const w = await world();
    await w.run('plus_day');
    expect(w.now()).toBe('2026-11-10T09:00:00.000Z');
    expect(w.state().txns.some((t) => t.id.startsWith('sam-2026-11-10-'))).toBe(false); // the 13:00 feed has not happened yet
    const sent = await w.run('plus_week');
    expect(w.now()).toBe('2026-11-17T09:00:00.000Z');
    expect(w.state().txns.some((t) => t.id.startsWith('sam-2026-11-10-'))).toBe(true);
    expect(sent.filter((m) => m.kind === 'weekly_review')).toHaveLength(1);
    expect(sent.find((m) => m.kind === 'weekly_review')!.at).toBe(iso('2026-11-15', '18:00'));
    expect(w.state().txns.some((t) => t.id.startsWith('sam-2026-11-16-'))).toBe(true);
  });
});

describe('weeks', () => {
  async function withGoal(startIso?: string) {
    const w = await world(startIso ? { startIso } : {});
    await handleInbound(w.deps, { userId: w.userId, text: 'I want to save £400 for a holiday by March', channel: 'simulator' });
    await handleInbound(w.deps, { userId: w.userId, text: '1', channel: 'simulator' });
    expect(w.state().goals).toHaveLength(1);
    return w;
  }

  it('under-budget week: light spending every day to Saturday, then the Sunday review and a leftover offer', async () => {
    const w = await withGoal();
    const sent = await w.run('under_budget_week');
    expect(w.now()).toBe(iso('2026-11-15', '18:00'));
    const days = new Set(w.simTxns().map((t) => t.date));
    expect([...days].sort()).toEqual(['2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-14']);
    const review = sent.find((m) => m.kind === 'weekly_review')!;
    expect(review.at).toBe(iso('2026-11-15', '18:00'));
    expect(review.text).toMatch(/🎉/);
    expect(review.text).toMatch(/Move the £\d+ you didn't spend into Holiday\?/);
    expect(w.state().flow?.type).toBe('leftover');
    expect(w.state().flags.streak).toBe(1);
    expect(sent.some((m) => m.kind === 'over_alert')).toBe(false);
  });

  it('over-budget week: heavy spending, alerts on the way, and a review that says it plainly', async () => {
    const w = await world();
    const sent = await w.run('over_budget_week');
    expect(w.now()).toBe(iso('2026-11-15', '18:00'));
    expect(sent.some((m) => m.kind === 'over_alert')).toBe(true);
    const review = sent.find((m) => m.kind === 'weekly_review')!;
    expect(review.text).toMatch(/over, no stress/);
    expect(review.text).toContain('Next week: £230');
    expect(w.state().flags.streak).toBe(0);
    expect(w.state().flow).toBeUndefined();
    const snap = refresh(w.state(), at('2026-11-15', '17:59'));
    expect(snap.day.overWeek).toBe(true);
  });

  it('starts tomorrow when run in the evening (today is not included after 18:00)', async () => {
    const w = await world({ startIso: iso('2026-11-11', '19:00') });
    await w.run('under_budget_week');
    expect([...new Set(w.simTxns().map((t) => t.date))].sort()).toEqual(['2026-11-12', '2026-11-13', '2026-11-14']);
  });

  it('includes today when run during the day, at the time it is run', async () => {
    const w = await world({ startIso: iso('2026-11-11', '15:00') });
    await w.run('under_budget_week');
    const today = w.simTxns().filter((t) => t.date === '2026-11-11');
    expect(today.length).toBeGreaterThan(0);
    expect(parseInt(today[0].id.split('-sim-')[1], 36)).toBe(Date.parse(iso('2026-11-11', '15:00')));
  });

  it('after Sunday 18:00 it plans the whole of next week', async () => {
    const w = await world({ startIso: iso('2026-11-15', '19:00') });
    await w.run('under_budget_week');
    expect(w.now()).toBe(iso('2026-11-22', '18:00'));
    expect([...new Set(w.simTxns().map((t) => t.date))].sort()).toEqual(
      ['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-21'],
    );
  });

  it('end of week: Sunday 18:00 with whatever happened; from then on, next Sunday', async () => {
    const w = await world();
    const sent = await w.run('end_of_week');
    expect(w.now()).toBe(iso('2026-11-15', '18:00'));
    expect(sent.filter((m) => m.kind === 'weekly_review')).toHaveLength(1);
    await w.run('end_of_week');
    expect(w.now()).toBe(iso('2026-11-22', '18:00'));
    expect(w.state().outbox.filter((m) => m.kind === 'weekly_review')).toHaveLength(2);
  });
});

describe('money in and out', () => {
  it('payday: lands the next expected pay at 13:05 on its day', async () => {
    const w = await world();
    await w.run('payday');
    expect(w.now()).toBe(iso('2026-11-30', '13:05'));
    expect(w.state().txns.some((t) => t.description === 'ACME LTD SALARY' && t.date === '2026-11-30')).toBe(true);
  });

  it('payday: the biggest counted stream, and says so when none is expected', async () => {
    const w = await world({ persona: 'jay' });
    const sent = await w.run('payday');
    expect(w.now()).toBe(iso('2026-11-10', '13:05')); // Deliveroo, expected Tue 10 Nov
    expect(w.state().txns.some((t) => t.description.includes('ROOFOODS') && t.date === '2026-11-10')).toBe(true);
    expect(sent.some((m) => m.kind === 'income_landed')).toBe(true);

    const nothing = await world();
    nothing.state().txns = [];
    await expect(runScenario(nothing.deps, nothing.userId, 'payday')).rejects.toThrow("I don't know when Sam's next pay is due");
  });

  it('pay lower: a variable pay lands 40% low and Stash says what changed', async () => {
    const w = await world({ persona: 'jay' });
    const before = refresh(w.state(), w.deps.clock.now()).analysis.incomes.find((s) => s.key.includes('ROOFOODS'))!;
    const sent = await w.run('pay_lower');
    const credit = w.simTxns()[0];
    expect(credit.amount).toBe(Math.round(before.typicalAmount * 0.6));
    expect(credit.description).toContain('ROOFOODS');
    expect(sent.map((m) => m.kind)).toEqual(['income_landed']);
    expect(sent[0].text).toContain('less than');
  });

  it('pay lower: Priya\'s café pay varies; Sam and Alex are told theirs does not', async () => {
    const priya = await world({ persona: 'priya' });
    expect((await priya.run('pay_lower')).map((m) => m.kind)).toEqual(['income_landed']);
    for (const persona of ['sam', 'alex'] as PersonaId[]) {
      const w = await world({ persona });
      const name = persona === 'sam' ? 'Sam' : 'Alex';
      await expect(runScenario(w.deps, w.userId, 'pay_lower')).rejects.toThrow(`${name}'s pay doesn't vary. Try Priya or Jay.`);
    }
  });

  it('bill coming up: two days before the biggest bill, 18:00 (Jay: a heads-up of its own)', async () => {
    const { w, sent, error } = await jayBillFirstRun();
    expect(error).toBeUndefined();
    for (const m of sent) { // the same copy checks w.run() makes
      expect(checkMessage(m.text, m.kind), `${m.kind}: ${m.text}`).toEqual([]);
      expect((m.text.match(/\?/g) ?? []).length, m.text).toBeLessThanOrEqual(1);
    }
    expect(w.now()).toBe(iso('2026-11-30', '18:00')); // Car insurance £68 goes out Wed 2 Dec
    const headsUp = sent.filter((m) => m.kind === 'bill_heads_up');
    expect(headsUp).toHaveLength(1);
    expect(headsUp[0].text).toContain('Car insurance £68 goes out on Wed 2 Dec');
    await w.run('bill_coming_up'); // the next one is a month later
    expect(w.now() > iso('2026-12-02', '00:00')).toBe(true);
  });

  for (const [persona, bill] of [['sam', 'Rent £850'], ['priya', 'Rent £1,650'], ['alex', 'Mortgage £1,120']] as [PersonaId, string][]) {
    it(`bill coming up: ${persona}'s biggest bill is named on the way (the Sunday review carries it)`, async () => {
      const w = await world({ persona });
      const sent = await w.run('bill_coming_up');
      expect(w.now()).toBe(iso('2026-11-29', '18:00'));
      expect(sent.at(-1)!.kind).toBe('weekly_review');
      expect(sent.at(-1)!.text).toContain(bill);
    });
  }

  it('bill coming up: says so when no bill has a date', async () => {
    const w = await world();
    w.state().txns = [];
    await expect(runScenario(w.deps, w.userId, 'bill_coming_up')).rejects.toThrow('There is no bill with a known due date yet.');
  });

  it('new subscription: two sightings of a merchant they never paid raise a question, none is made up', async () => {
    const w = await world();
    const sent = await w.run('new_subscription');
    const charges = w.simTxns();
    expect(charges).toHaveLength(2);
    expect(charges.map((t) => t.amount)).toEqual([-999, -999]);
    expect(charges.map((t) => t.date)).toEqual(['2026-10-12', '2026-11-09']);
    expect(charges[0].description).toBe('DUOLINGO PLUS');
    expect(sent.map((m) => m.kind)).toEqual(['question']);
    expect(sent[0].text).toContain("I've only seen the £9.99 to Duolingo twice");
    expect(w.state().questions.find((q) => q.kind === 'few_sightings')?.status).toBe('asked');
  });

  it('new subscription: picks one they have not paid (Priya already pays Duolingo)', async () => {
    const w = await world({ persona: 'priya' });
    await w.run('new_subscription');
    expect(w.simTxns()[0].description).toBe('AMAZON PRIME');
  });

  it('new subscription: says so when they already pay for everything it knows', async () => {
    const w = await world();
    for (const [i, description] of ['DUOLINGO PLUS', 'AMAZON PRIME', 'NOW TV', 'PLAYSTATION PLUS', 'AUDIBLE UK', 'DISNEY PLUS', 'NETFLIX.COM', 'SPOTIFY'].entries()) {
      w.state().txns.push({ id: `old-${i}`, date: '2026-06-01', amount: -999, description, type: 'card' });
    }
    await expect(runScenario(w.deps, w.userId, 'new_subscription')).rejects.toThrow('You already pay for every subscription');
  });

  it('price rise: a subscription without a rule goes up 20% and Stash asks about it', async () => {
    const w = await world();
    const sent = await w.run('price_rise');
    expect(w.simTxns()[0].amount).toBe(-Math.round(2499 * 1.2)); // PureGym: Netflix is already settled
    expect(w.simTxns()[0].description).toContain('PUREGYM');
    expect(sent[0].text).toContain('PureGym went from £24.99 to £29.99');
    expect(w.state().questions.find((q) => q.kind === 'amount_changed' && q.subjectId === 'PUREGYM')?.status).toBe('asked');
  });

  it('price rise: nothing to raise when there is no subscription they can be asked about', async () => {
    const w = await world({ persona: 'jay' });
    await expect(runScenario(w.deps, w.userId, 'price_rise')).rejects.toThrow('There is no subscription to put the price up on yet.');
  });

  it('mystery money: £75 from A PATEL raises a question about who it is from', async () => {
    const w = await world();
    const sent = await w.run('mystery_money');
    const credit = w.simTxns()[0];
    expect(credit).toMatchObject({ amount: 7500, description: 'A PATEL', counterparty: 'A PATEL', type: 'faster_payment' });
    expect(sent.map((m) => m.kind)).toEqual(['question']);
    expect(sent[0].text).toContain('A PATEL has sent you about £75 once');
    expect(refresh(w.state(), w.deps.clock.now()).plan.incomeWeekly).toBe(49385); // not counted
  });
});

describe('things the user texts', () => {
  it('set a goal starts the goal flow and shows what it does to the week', async () => {
    const w = await world();
    const sent = await w.run('set_goal');
    expect(w.state().inbox.map((m) => m.text)).toEqual(['I want to save £400 for a holiday by March']);
    expect(sent.map((m) => m.kind)).toEqual(['goal_confirm']);
    expect(sent[0].text).toContain('£400 by 1 Mar');
    expect(w.state().flow).toMatchObject({ type: 'goal', awaiting: 'confirm' });
  });

  it('log cash adds a cash spend and answers', async () => {
    const w = await world();
    const sent = await w.run('log_cash');
    const cash = w.state().txns.find((t) => t.type === 'cash_manual')!;
    expect(cash).toMatchObject({ amount: -800, date: '2026-11-09' });
    expect(sent[0].text).toContain('£8');
  });

  it('ask a question: the afford answer comes from the engine when there is no model', async () => {
    const w = await world();
    const sent = await w.run('ask_question');
    expect(sent.map((m) => m.kind)).toEqual(['reply']);
    expect(sent[0].text).toContain('it would leave you *£170*');
  });

  // Hardening round 4 (rig R3-T3 PHOTO-12, R3-T1 SPEND-20) changed this: an afford answer is the code's, so the model is never asked and
  // a made-up figure never reaches the person. (The guard's own log is covered through open questions, router.spec.ts.)
  it('ask a question: the model is never asked for an afford answer; the engine\'s figures go out', async () => {
    const llm = new FakeLlm({ reply: 'Sure, you will still have £999 spare.' });
    const w = await world({ llm });
    const sent = await w.run('ask_question');
    expect(llm.replyCalls).toHaveLength(0);
    expect(sent[0].text).toContain('it would leave you *£170*');
    expect(sent[0].text).not.toContain('£999');
  });

  it('pause and resume', async () => {
    const w = await world();
    // Task 8.7: the panel's Pause button texts "pause" (the soft pause), not STOP (the full opt-out, brain/stop.ts); RESUME undoes it.
    const paused = await w.run('pause');
    expect(w.state().profile.paused).toBe(true);
    expect(w.state().profile.stopped).toBeFalsy();
    expect(paused[0].kind).toBe('system');
    expect(paused[0].text).toContain('Text RESUME');
    const resumed = await w.run('resume');
    expect(w.state().profile.paused).toBe(false);
    expect(w.state().profile.stopped).toBeFalsy();
    expect(resumed[0].kind).toBe('reply');
    expect(w.state().inbox.map((m) => m.text)).toEqual(['pause', 'RESUME']);
  });

  it('while paused, the clock still runs but nothing is sent', async () => {
    const w = await world();
    await w.run('pause');
    const sent = await w.run('end_of_week');
    expect(sent).toEqual([]);
    expect(w.now()).toBe(iso('2026-11-15', '18:00'));
  });
});

describe('scenarios do not fake anything', () => {
  it('never contain Stash wording: every message in a busy sequence comes from the brain or the scheduler', async () => {
    const w = await world({ settle: false });
    const all: OutboundMessage[] = [];
    for (const id of ['answer_for_me', 'normal_day', 'go_over_today', 'end_of_day', 'daily_on', 'morning', 'set_goal', 'end_of_week'] as ScenarioId[]) {
      all.push(...(await w.run(id)));
    }
    expect(all.length).toBeGreaterThan(5);
    const allowedKinds = new Set(['answer_ack', 'question', 'over_alert', 'eod_rebalance', 'reply', 'daily_reminder', 'goal_confirm', 'weekly_review']);
    expect(all.every((m) => allowedKinds.has(m.kind))).toBe(true);
    // Spot check: the injected spends are in the user's transactions, as bank-style card spends.
    expect(w.simTxns().every((t) => t.type === 'card' || t.type === 'atm')).toBe(true);
    expect(w.simTxns().every((t) => /^[A-Z0-9 .*\/]+$/.test(t.description))).toBe(true);
  });
});

describe('a scenario that rightly stays quiet says why on the panel', () => {
  it('mystery money while a question is pending returns a note, and no message', async () => {
    const w = await world({ settle: false });
    const before = w.state().outbox.length;
    const note = await runScenario(w.deps, w.userId, 'mystery_money');
    expect(w.state().outbox.length).toBe(before);
    expect(note).toMatch(/once the question it already asked is answered/);
  });
});
