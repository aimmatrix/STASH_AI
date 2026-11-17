// Hardening C2 (MON-7, MON-8, MON-10; live 8.2 and 8.3): goal sentences, the £0 week, and the join-week figure.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { goalConfirm, goalTakesWholeWeek } from '../src/copy/messages';
import { weekStatus } from '../src/copy/replies';
import { chat } from './support/chat';
import type { DayState, GoalProposal, WeekPlan } from '../src/types';

afterEach(() => vi.unstubAllEnvs());

describe('C2: goals', () => {
  it('live 8.3: a goal over two years is said in years', async () => {
    const w = await chat();
    await w.say('save £100000 for a house');
    const out = (await w.say('SKIP')).join('\n');
    expect(out).toMatch(/takes about \d+ years/);
    expect(out).not.toMatch(/\d{3,} weeks/);
  });
  it('MON-8: a goal that takes the whole week has no "Yes, start it", and a yes does not start it', async () => {
    const w = await chat();
    const out = (await w.say('save £5000 for a car by tomorrow')).join('\n');
    expect(out).toMatch(/That takes your whole weekly amount/);
    expect(out).not.toMatch(/1 Yes, start it/);
    await w.say('yes');
    expect(w.s().goals).toEqual([]);
    await w.say('2');
    expect(w.s().goals.map((g) => g.name)).toEqual(['Car']);
  });
  it('goalTakesWholeWeek', () => {
    const p = { budgetBefore: 23000, budgetAfter: 0 } as GoalProposal;
    expect(goalTakesWholeWeek(p)).toBe(true);
    expect(goalConfirm({ ...p, name: 'Car', target: 500000, saved: 0, weeklyContribution: 500000, weeks: 1, suggested: false, targetDate: '2026-11-11', tooTight: true })).not.toMatch(/Yes, start it/);
  });
});

describe('C2: weekly figures', () => {
  it('live 8.2: in the week they joined the status says it counts from joining, so it is not a second weekly amount', () => {
    const plan = { available: 16400, budget: 23000, prorated: true } as WeekPlan;
    const day = { spentBeforeToday: 0, spentToday: 0, remainingWeek: 16400, daysLeftIncludingToday: 5 } as DayState;
    expect(weekStatus({ plan, day })).toMatch(/^\*£0 of £164 spent\* since you joined this week\./);
  });
  it('MON-10: a £0 week with nothing spent is explained', () => {
    const plan = { available: 0, budget: 0, prorated: false } as WeekPlan;
    const day = { spentBeforeToday: 0, spentToday: 0, remainingWeek: 0, daysLeftIncludingToday: 5 } as DayState;
    const out = weekStatus({ plan, day });
    expect(out).toMatch(/your bills come to more than I can see coming in/);
    expect(out).not.toMatch(/used all|all of this week's amount/);
  });
});
