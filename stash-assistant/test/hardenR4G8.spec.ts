// Hardening round 4, item 8 (rig R3-T3 PLAN-3, exact text): "how's food" with no budget by category in use is answered for THIS week,
// from the records (the model answered "Food's £196 this month so far, £126 less than before."). The same days last week may follow.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';
import { refresh } from '../src/brain/context';
import { spentByPlanCategory } from '../src/engine/categoryPlan';
import { obligationTxnIds } from '../src/engine/analyse';
import { FakeLlm } from '../src/brain/llm';

afterEach(() => vi.unstubAllEnvs());

describe('R4 item 8: how\'s food with no plan', () => {
  it('PLAN-3: "how\'s food" says this week\'s food so far, never the month, and no model is asked', async () => {
    const llm = new FakeLlm({ classify: null, reply: () => "Food's £196 this month so far, £126 less than before." });
    const w = await chat({ persona: 'alex', switches: [...DEMO_SWITCHES, 'CATEGORY_PLAN_ENABLED'], llm });
    expect(w.s().categoryPlan).toBeUndefined();
    const snap = refresh(w.s(), w.clock.now());
    const only = { targets: [{ category: 'Food', weeklyMinor: 0 }] } as never;
    const week = spentByPlanCategory(only, snap.analysis.txns, obligationTxnIds(snap.analysis), snap.plan.countFrom, snap.today, snap.analysis.rules).get('Food') ?? 0;
    const out = (await w.say("how's food")).join('\n');
    expect(out).toMatch(/^£[\d,.]+ on food so far this week\./);
    expect(Number(/^£([\d,.]+)/.exec(out)![1].replace(/,/g, ''))).toBeCloseTo(week / 100, 2);
    expect(out).not.toMatch(/this month/);
    expect(llm.replyCalls ?? []).toHaveLength(0);
  });
});
