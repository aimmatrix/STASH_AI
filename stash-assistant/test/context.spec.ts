import { describe, expect, it } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender, recordInbound } from '../src/transport/outbox';
import { signUp } from './support/signUp';
import { allowedNumbers, buildChatContext, buildView, recomputePlan, refresh } from '../src/brain/context';
import { extractNumbers } from '../src/brain/guard';
import type { Deps, Goal, Txn } from '../src/types';

async function sam(startIso = '2026-11-09T09:00:00Z') {
  const store = createStore();
  const clock = createClock(startIso);
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  return { store, clock, deps, state: store.require(userId), userId };
}

function goal(weekly: number): Goal {
  return {
    id: 'g1', name: 'Holiday', target: 40000, saved: 0, targetDate: '2027-03-01', weeklyContribution: weekly,
    status: 'active', createdAt: '2026-11-09T09:00:00.000Z',
  };
}

describe('refresh', () => {
  it('returns the snapshot and stores analysis, questions and plan on the state', async () => {
    const { state, clock } = await sam();
    const snap = refresh(state, clock.now());
    expect(snap.today).toBe('2026-11-09');
    expect(snap.plan.budget).toBe(23000);
    expect(snap.day.allowanceToday).toBe(3200);
    expect(snap.day.remainingWeek).toBe(23000);
    expect(snap.usualWeek).toBeGreaterThan(0);
    expect(state.analysis).toBe(snap.analysis);
    expect(state.plan).toBe(snap.plan);
    expect(state.questions).toBe(snap.analysis.questions);
  });

  it("keeps the week's plan fixed within the week, even when inputs change", async () => {
    const { state, clock } = await sam();
    const first = refresh(state, clock.now()).plan;
    state.goals.push(goal(2500)); // would change a fresh plan
    clock.set('2026-11-12T09:00:00Z'); // Thursday, same week
    const again = refresh(state, clock.now());
    expect(again.plan).toBe(first);
    expect(again.plan.budget).toBe(23000);
    expect(again.day.daysLeftIncludingToday).toBe(4);
  });

  it('plans a new week on Monday, picking up goals and not prorating', async () => {
    const { state, clock } = await sam('2026-11-11T10:00:00Z'); // joined on a Wednesday
    expect(state.plan?.prorated).toBe(true);
    state.goals.push(goal(2500));
    clock.set('2026-11-16T09:00:00Z');
    const snap = refresh(state, clock.now());
    expect(snap.plan.weekStart).toBe('2026-11-16');
    expect(snap.plan.prorated).toBe(false);
    expect(snap.plan.goalsWeekly).toBe(2500);
    expect(snap.plan.budget).toBeLessThan(23000);
  });

  it('counts a logged cash spend against today', async () => {
    const { state, clock } = await sam();
    const cash: Txn = { id: 'c1', date: '2026-11-09', amount: -1200, description: 'LUNCH', type: 'cash_manual', category: 'Food' };
    state.txns.push(cash);
    const snap = refresh(state, clock.now());
    expect(snap.day.spentToday).toBe(1200);
    expect(snap.day.remainingWeek).toBe(21800);
  });

  it('carries question statuses across refreshes', async () => {
    const { state, clock } = await sam();
    expect(state.questions.filter((q) => q.status === 'asked')).toHaveLength(1);
    refresh(state, clock.now());
    refresh(state, clock.now());
    expect(state.questions.filter((q) => q.status === 'asked')).toHaveLength(1);
  });
});

describe('recomputePlan', () => {
  it('re-plans this week now and reports before and after', async () => {
    const { state, clock } = await sam();
    state.goals.push(goal(2500));
    const r = recomputePlan(state, clock.now());
    expect(r.before).toBe(23000);
    expect(r.after).toBe(20500);
    expect(r.snapshot.plan).toBe(state.plan);
    expect(state.plan?.goalsWeekly).toBe(2500);
    expect(r.snapshot.day.remainingWeek).toBe(20500);
  });

  it('keeps proration when the user joined mid-week', async () => {
    const { state, clock } = await sam('2026-11-11T10:00:00Z');
    state.goals.push(goal(2500));
    const r = recomputePlan(state, clock.now());
    expect(r.before).toBe(16400);
    expect(r.after).toBe(14600); // floor to the pound of £205 x 5/7
    expect(r.snapshot.plan.prorated).toBe(true);
    expect(r.snapshot.plan.countFrom).toBe('2026-11-11');
  });

  it('after an answer rule the figure changes', async () => {
    const { state, clock } = await sam();
    state.rules = [...state.rules, { key: 'J SMITH', meaning: 'income' }];
    const r = recomputePlan(state, clock.now());
    expect(r.after).toBeGreaterThan(r.before);
  });

  it('no change gives equal before and after', async () => {
    const { state, clock } = await sam();
    const r = recomputePlan(state, clock.now());
    expect(r.after).toBe(r.before);
  });
});

describe('allowedNumbers', () => {
  it('has the headline figures in house format and to the penny', async () => {
    const { state, clock } = await sam();
    const snap = refresh(state, clock.now());
    const nums = allowedNumbers(snap, state.goals);
    for (const want of ['£230', '£32', '£850', '£118', '£12.99', '£2,140']) expect(nums, want).toContain(want);
  });

  it("includes goals, the extra figures and the weeks to a goal", async () => {
    const { state, clock } = await sam();
    state.goals.push(goal(2500));
    const snap = refresh(state, clock.now());
    const nums = allowedNumbers(snap, state.goals, ['£170']);
    expect(nums).toContain('£400');
    expect(nums).toContain('£25');
    expect(nums).toContain('£170');
    expect(nums).toContain('16'); // weeks until 1 Mar
  });

  it('every entry is a number the guard can read', async () => {
    const { state, clock } = await sam();
    const nums = allowedNumbers(refresh(state, clock.now()), state.goals);
    for (const n of nums) expect(extractNumbers(n).length, n).toBeGreaterThan(0);
  });
});

describe('buildChatContext', () => {
  it('carries the profile, plan, day, goals, the pending question and allowed numbers', async () => {
    const { state, clock } = await sam();
    state.goals.push(goal(2500));
    const snap = refresh(state, clock.now());
    const ctx = buildChatContext(state, snap, ['£170']);
    expect(ctx.profile.name).toBe('Sam');
    expect(ctx.week).toBe(snap.plan);
    expect(ctx.day).toBe(snap.day);
    expect(ctx.goals).toHaveLength(1);
    expect(ctx.pendingQuestion?.status).toBe('asked');
    expect(ctx.allowedNumbers).toContain('£170');
    expect(ctx.allowedNumbers).toContain('£230');
  });

  it('has no pendingQuestion key when nothing is waiting', async () => {
    const { state, clock } = await sam();
    for (const q of state.questions) q.status = 'answered';
    const ctx = buildChatContext(state, refresh(state, clock.now()));
    expect('pendingQuestion' in ctx).toBe(false);
  });

  // Quality push (17 Nov 2026): no longer the last 8: every recent turn up to THREAD_MODEL_TURNS, each with when it was said.
  it('recent is the chat, oldest first, in the order it happened, each turn with when it was said', async () => {
    const { state, clock, deps, userId } = await sam();
    for (let i = 0; i < 6; i++) {
      recordInbound(deps.store, clock, userId, `user ${i}`, 'simulator');
      await deps.send(userId, 'reply', `stash ${i}`);
    }
    const ctx = buildChatContext(state, refresh(state, clock.now()));
    const texts = ctx.recent.map((r) => r.text);
    expect(texts.slice(-12)).toEqual(Array.from({ length: 6 }, (_, i) => [`user ${i}`, `stash ${i}`]).flat());
    expect(ctx.recent.at(-1)).toEqual({ from: 'stash', text: 'stash 5', when: 'today 09:00' });
    expect(ctx.recent.at(-2)).toEqual({ from: 'user', text: 'user 5', when: 'today 09:00' });
  });
});

describe('buildView', () => {
  it('has everything the panel shows except the whatsapp block', async () => {
    const { state, clock } = await sam();
    state.goals.push(goal(2500));
    const view = buildView(state, clock.now());
    expect(view).not.toHaveProperty('whatsapp');
    expect(view.profile.name).toBe('Sam');
    expect(view.today).toBe('2026-11-09');
    expect(view.now).toBe('2026-11-09T09:00:00.000Z');
    expect(view.plan.weekStart).toBe('2026-11-09');
    expect(view.day.date).toBe('2026-11-09');
    expect(view.tomorrow).toMatchObject({ days: 6 });
    expect(view.usualWeek).toBeGreaterThan(0);
    expect(view.incomes.length).toBeGreaterThan(0);
    expect(view.obligations.length).toBeGreaterThan(0);
    expect(view.spending.length).toBeGreaterThan(0);
    expect(view.questions.length).toBe(2);
    expect(view.goals).toHaveLength(1);
    expect(view.rules).toEqual([]);
    expect(view.guardLog).toEqual([]);
    expect(view.flags.onboardingQuestionsAsked).toBe(1);
    expect('flow' in view).toBe(false);
  });

  it('shows the active flow', async () => {
    const { state, clock } = await sam();
    state.flow = { type: 'leftover', amount: 3200, goalId: 'g1' };
    expect(buildView(state, clock.now()).flow).toEqual({ type: 'leftover', amount: 3200, goalId: 'g1' });
  });

  it('tomorrow is null on the last day of the week', async () => {
    const { state, clock } = await sam();
    clock.set('2026-11-15T12:00:00Z');
    expect(buildView(state, clock.now()).tomorrow).toBeNull();
  });
});
