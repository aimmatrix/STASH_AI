// Task 12.2: the budget by category in the chat (brain/planTurn.ts, copy/plan.ts) through the real router, plus the 13.2 runway hook.
// CATEGORY_PLAN_ENABLED=1 unless a test says otherwise. Demo persona Sam (no linked bank, £230 week), Wed 11 Nov 2026 at noon London.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { checkMessage, LIMITS } from '../src/copy/format';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { afterNewTxns } from '../src/brain/events';
import { advanceTo } from '../src/scheduler/scheduler';
import {
  CATEGORY_WORDS, PLAN_TOP_CATEGORIES, limitOf, overAlertCategory, planOn, planTurn, proposalLines, readBackPlan, readPlanSentence, reviewPlanOf,
  withIncomeAndBills,
  spareThisWeek, weekPlanOf,
} from '../src/brain/planTurn';
import { categoryPlanFromAnalysis, EVERYTHING_ELSE, spentByPlanCategory } from '../src/engine/categoryPlan';
import { obligationTxnIds } from '../src/engine/analyse';
import { planForWeek, weekReview } from '../src/engine/week';
import { tomorrowDaily } from '../src/engine/day';
import { formatMoney, withCurrency } from '../src/money';
import * as copy from '../src/copy/messages';
import * as planCopy from '../src/copy/plan';
import * as runwayCopy from '../src/copy/runway';
import { signUp } from './support/signUp';
import type { CategoryPlan, Deps, OutboundMessage, PlanCategory, Pence, Txn, WeekReview } from '../src/types';

const WED = '2026-11-11';
const FLAG = 'CATEGORY_PLAN_ENABLED';

afterEach(() => vi.unstubAllEnvs());

async function world(o: { flag?: '1' | null; persona?: 'sam' | 'alex' | 'priya' | 'jay'; llm?: Deps['llm']; /** sign up at this instant (default Mon 9 Nov) */ start?: string } = {}) {
  if (o.flag !== null) vi.stubEnv(FLAG, o.flag ?? '1');
  // Run 8, question 167: the runway hook has its own switch now; this file's worlds keep it on exactly when the plan flag is on (as in run 7).
  vi.stubEnv('RUNWAY_ENABLED', o.flag === null ? '' : (o.flag ?? '1'));
  const store = createStore();
  const clock = createClock(o.start ?? '2026-11-09T09:00:00Z');
  const deps: Deps = { store, clock, llm: o.llm ?? null, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: o.persona ?? 'sam', consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  refresh(st, clock.now());
  store.put(st);
  clock.set(londonAt(WED, '12:00').toISOString());
  const s = () => store.require(userId);
  const say = async (text: string) => handleInbound(deps, { userId, text, channel: 'simulator' });
  const snap = () => refresh(s(), clock.now());
  const later = (minutes: number) => clock.set(new Date(clock.now().getTime() + minutes * 60_000).toISOString());
  return { store, clock, deps, userId, s, say, snap, later };
}
type World = Awaited<ReturnType<typeof world>>;

/** The engine's plan for this person now (what the read-back must show and a yes must save). */
const enginePlan = (w: World) => {
  const snap = w.snap();
  return categoryPlanFromAnalysis(snap.analysis, { weeklyFigure: snap.plan.budget, currency: 'GBP', today: snap.today });
};
/** The engine's spending this week per plan category. */
const engineSpent = (w: World, plan: CategoryPlan): Map<PlanCategory, Pence> => {
  const snap = w.snap();
  return spentByPlanCategory(plan, snap.analysis.txns, obligationTxnIds(snap.analysis), snap.plan.countFrom, snap.today, snap.analysis.rules);
};
const gbp = <T>(fn: () => T): T => withCurrency('GBP', fn);
/** Every money figure in a text ('£52', '£1,200', '£8.40'). */
const figures = (text: string): string[] => text.match(/£\d[\d,]*(?:\.\d{2})?/g) ?? [];
/** Asserts every money figure in `text` is one of `allowed` (engine figures, formatted as the copy formats them). */
function onlyEngineFigures(text: string, allowed: Pence[]) {
  const ok = new Set(gbp(() => allowed.map((p) => formatMoney(p))));
  for (const f of figures(text)) expect(ok.has(f), `${f} in: ${text}`).toBe(true);
}
function clean(messages: OutboundMessage[]) {
  for (const m of messages) {
    expect(checkMessage(m.text, m.kind), m.text).toEqual([]);
    expect((m.text.match(/\?/g) ?? []).length, m.text).toBeLessThanOrEqual(1);
  }
}
async function savePlan(w: World): Promise<CategoryPlan> {
  const out = await w.say('build my budget from my spending');
  expect(out[0].text).toMatch(/Use this\?$/);
  const yes = await w.say('yes');
  expect(yes[0].text).toMatch(/^Done/);
  return w.s().categoryPlan as CategoryPlan;
}

// ---------------------------------------------------------------------------------------------------------------------------------

describe('the flag', () => {
  it('is on only when CATEGORY_PLAN_ENABLED is exactly "1"', () => {
    for (const v of [undefined, '', '0', 'true', 'yes', ' 1']) expect(planOn({ [FLAG]: v })).toBe(false);
    expect(planOn({ [FLAG]: '1' })).toBe(true);
  });

  it('unset: planTurn reads nothing and changes nothing', async () => {
    const w = await world({ flag: null });
    w.snap();
    const before = structuredClone(w.s());
    const said: string[] = [];
    for (const t of ['build my budget from my spending', "how's food"]) {
      expect(await planTurn(w.s(), t, { snap: w.snap(), now: w.clock.now(), say: async (_k, x) => { said.push(x); } })).toBe(false);
    }
    expect(said).toEqual([]);
    expect(w.s()).toEqual(before);
  });

  it('unset: the plan sentences get the same replies as before, nothing saved, and a saved plan is not used', async () => {
    const w = await world({ flag: null });
    for (const t of ['build my budget from my spending', 'budget by category', "how's food", 'yes']) {
      const out = await w.say(t);
      for (const m of out) expect(m.text, t).not.toMatch(/by category|Use this|target/);
    }
    expect(w.s().categoryPlan).toBeUndefined();
    // A plan saved while the flag was on is not read once it is off: "how's food" is answered as before.
    const on = await world();
    await savePlan(on);
    vi.unstubAllEnvs();
    const off = await world({ flag: null });
    const a = (await on.say("how's food")).map((m) => m.text);
    const b = (await off.say("how's food")).map((m) => m.text);
    expect(a).toEqual(b);
    expect(reviewPlanOf(on.s())).toBeUndefined();
  });

  it('on with NO plan saved: every existing reply is byte-identical to the flag being off (run 8: bar the one plan offer)', async () => {
    const texts = [
      "what's left for going out", "how's it going", 'what can I spend', 'how am I doing', 'spent £12 on lunch', 'food was £12',
      'how much have I spent on food', "how's food", 'what bills are coming up', 'how am I doing on transport', 'spent £120 until 6pm',
      'paid £30 till friday', 'undo',
    ];
    const off = await world({ flag: null });
    const outOff: string[][] = [];
    for (const t of texts) outOff.push((await off.say(t)).map((m) => m.text));
    vi.unstubAllEnvs();
    const on = await world();
    const outOn: string[][] = [];
    for (const t of texts) outOn.push((await on.say(t)).map((m) => m.text));
    // Run 8, question 175 (changes a default under the flag): the first category sentence ("what's left for going out") carries the one
    // offer as its last line. Hardening round 4 (rig R3-T3 PLAN-3) changed the rest of this: a category sentence with no plan is
    // answered for this week from the records ("£24 on food so far this week."), never the model's month. Every other reply is
    // byte-identical.
    const category = [0, 6, 7, 9];
    for (const [i, out] of outOn.entries()) {
      if (!category.includes(i)) { expect(out, texts[i]).toEqual(outOff[i]); continue; }
      expect(out, texts[i]).toHaveLength(1);
      expect(out[0], texts[i]).toMatch(/^£[\d,.]+ on (?:entertainment|food|transport) so far this week\./);
      expect(out[0].endsWith(planCopy.planOffer()), texts[i]).toBe(i === 0);
    }
    expect(on.s().txns).toEqual(off.s().txns);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------

describe('the sentence table', () => {
  const BUILD = [
    'build my budget from my spending', 'Build my budget from my spending please', 'budget by category', 'a budget by category',
    'where should my money go', 'Where should my money go each week?', 'make me a budget by category', 'can you build my budget',
    'create a budget from my spending', 'split my budget by category', 'my category budgets', 'set budgets for each category',
    'give me a budget per category', 'plan my spending by category', 'build me a budget based on my spending',
    'how should I split my budget', 'hey stash, build my budget', 'work out a budget from what I spend',
  ];
  const STATUS: [string, PlanCategory][] = [
    ["how's food", 'Food'], ['hows food', 'Food'], ['How is my food budget going?', 'Food'], ["what's left for going out", 'Entertainment'],
    ['what is left for groceries', 'Food'], ['how much is left for eating out', 'Food'], ['how am I doing on transport', 'Transport'],
    ['how much have I spent on shopping', 'Shopping'], ['how much have i got left for fun', 'Entertainment'], ["how's travel looking", 'Transport'],
    ['am I on track with food', 'Food'], ['what have I got left for takeaways this week', 'Food'], ["how's my health spending", 'Health'],
    ["how's everything else", EVERYTHING_ELSE], ['how much money do i have left for clothes', 'Shopping'], ["how's subscriptions", 'Subscriptions'],
  ];
  const NEITHER = [
    'build a shed', 'food was £12', "how's it going", "how's things", "how's my week", 'what can I spend', "what's left",
    "what's left for the week", "what's left for today", 'my budget', "what's my budget", 'where did my money go', 'budget £50 for food',
    'make a budget for christmas', 'build my savings', 'spent £12 on food', "how's food at tesco", "how's mum", "how's my rent",
    'how much have I spent', 'food', 'going out tonight', 'how much is left for food £20', 'set my budget to £200', 'I need to build my budget',
    'how was food', "how's the weather", 'budget', 'groceries £30', "what's left for bills",
  ];

  it('at least 10 of each kind', () => {
    expect(BUILD.length).toBeGreaterThanOrEqual(10);
    expect(STATUS.length).toBeGreaterThanOrEqual(10);
    expect(NEITHER.length).toBeGreaterThanOrEqual(20);
  });
  it.each(BUILD)('build: %s', (t) => expect(readPlanSentence(t)).toEqual({ kind: 'build' }));
  it.each(STATUS)('status: %s -> %s', (t, category) => expect(readPlanSentence(t)).toMatchObject({ kind: 'status', category }));
  it.each(NEITHER)('neither: %s', (t) => expect(readPlanSentence(t)).toBeNull());

  it('every category word reads back as its category ("how\'s <word>")', () => {
    for (const [word, category] of CATEGORY_WORDS) expect(readPlanSentence(`how's ${word}`), word).toMatchObject({ kind: 'status', category });
  });

  it('through the router with a plan saved: "food was £12" and "spent £12 on food" still log a spend; "how\'s it going" is the week', async () => {
    const w = await savePlanWorld();
    const before = w.snap().day.spentToday;
    const a = await w.say('food was £12');
    expect(a[0].text).toMatch(/^Got it, £12/);
    const b = await w.say('spent £12 on food');
    expect(b[0].text).toMatch(/^Got it, £12/);
    expect(w.snap().day.spentToday).toBe(before + 2400);
    const c = await w.say("how's it going");
    const snap = w.snap();
    expect(c[0].text).toBe(gbp(() => copy.weekStatus({ day: snap.day, plan: snap.plan })));
    const d = await w.say('build a shed');
    for (const m of d) expect(m.text).not.toMatch(/by category|Use this/);
    expect(w.s().flow?.type).not.toBe('plan_build');
  });
});

async function savePlanWorld(o: Parameters<typeof world>[0] = {}) {
  const w = await world(o);
  await savePlan(w);
  return w;
}

// ---------------------------------------------------------------------------------------------------------------------------------

describe('"build my budget from my spending"', () => {
  it('reads back the engine\'s top three and everything else, one line each, then "Use this?"; nothing saved yet', async () => {
    const w = await world();
    const engine = enginePlan(w);
    expect(engine.plan.status).toBe('ready');
    const out = await w.say('build my budget from my spending');
    clean(out);
    expect(out).toHaveLength(1);
    const text = out[0].text;
    expect(text).toBe(gbp(() => planCopy.planProposal(proposalLines(readBackPlan(engine.plan)))));
    const lines = text.split('\n');
    expect(lines).toHaveLength(1 + PLAN_TOP_CATEGORIES + 1 + 1);
    const named = engine.plan.targets.filter((t) => t.category !== EVERYTHING_ELSE).slice(0, PLAN_TOP_CATEGORIES);
    named.forEach((t, k) => expect(lines[1 + k]).toBe(`${t.category}: ${gbp(() => formatMoney(t.weeklyMinor))}`));
    const rest = engine.plan.weeklyFigure - named.reduce((s, t) => s + t.weeklyMinor, 0);
    expect(lines[4]).toBe(`Everything else: ${gbp(() => formatMoney(rest))} (${gbp(() => formatMoney(engine.plan.spareMinor as Pence))} of it spare)`);
    expect(lines[5]).toBe('Use this?');
    // Every figure is the engine's: the weekly figure, the targets, the rest (weekly figure less the three) and the spare.
    onlyEngineFigures(text, [engine.plan.weeklyFigure, ...engine.plan.targets.map((t) => t.weeklyMinor), rest, engine.plan.spareMinor ?? 0]);
    expect(w.s().categoryPlan).toBeUndefined();
    expect(w.s().flow).toMatchObject({ type: 'plan_build', proposal: readBackPlan(engine.plan) });
  });

  it('a yes saves exactly what was read back: the engine\'s top three and one everything else (built day, basis), one undo entry', async () => {
    const w = await world();
    const engine = enginePlan(w);
    await w.say('budget by category');
    const out = await w.say('yes');
    clean(out);
    expect(out[0].text).toBe('Done, I\'ll use that. Ask "how\'s food" any time to see where it stands.');
    // Run 8, question 177: what is saved also keeps this week's income and bills (the read-back's figures are unchanged).
    const shown = withIncomeAndBills(readBackPlan(engine.plan), w.snap());
    expect(shown.incomeWeeklyMinor).toBe(w.snap().plan.incomeWeekly);
    expect(shown.billsWeeklyMinor).toBe(w.snap().plan.obligationsWeekly);
    expect(w.s().categoryPlan).toEqual(shown);
    expect(w.s().categoryPlan!.targets.map((t) => t.category)).toEqual(['Food', 'Transport', 'Shopping', EVERYTHING_ELSE]);
    expect(w.s().categoryPlan!.spareMinor).toBe(engine.plan.spareMinor);
    expect(w.s().categoryPlan).toMatchObject({ builtDay: WED, basis: engine.plan.basis, status: 'ready' });
    expect(w.s().categoryPlan!.targets.reduce((s, t) => s + t.weeklyMinor, 0)).toBe(engine.plan.weeklyFigure);
    expect(w.s().flow).toBeUndefined();
    expect(w.s().undo?.at(-1)?.change).toEqual({ kind: 'category_plan', before: null, saved: shown });
  });

  it('"1" is a yes; a no or "2" saves nothing', async () => {
    const a = await world();
    await a.say('where should my money go');
    await a.say('1');
    expect(a.s().categoryPlan).toBeDefined();
    for (const no of ['no', '2']) {
      const w = await world();
      await w.say('where should my money go');
      const out = await w.say(no);
      expect(out[0].text).toBe(planCopy.planKept());
      expect(w.s().categoryPlan).toBeUndefined();
      expect(w.s().flow).toBeUndefined();
    }
  });

  it('anything else drops the read-back and is read fresh: a spend is logged, nothing saved', async () => {
    const w = await world();
    await w.say('build my budget from my spending');
    const before = w.snap().day.spentToday;
    const out = await w.say('spent £5 on coffee');
    expect(out[0].text).toMatch(/^Got it, £5/);
    expect(w.snap().day.spentToday).toBe(before + 500);
    expect(w.s().categoryPlan).toBeUndefined();
    expect(w.s().flow?.type).not.toBe('plan_build');
    await w.say('yes'); // the read-back is gone: this yes saves nothing
    expect(w.s().categoryPlan).toBeUndefined();
  });

// (Owner test, 21 Nov 2026, brain/shelf.ts: a late answer to the question that is still the last thing said answers it, up to SHELF_KEEP_MS.)
  it('a bare yes after OPEN_QUESTION_MS, nothing said since, still answers the read-back', async () => {
    const w = await world();
    await w.say('build my budget from my spending');
    w.later(31);
    await w.say('yes');
    expect(w.s().categoryPlan).toBeDefined();
  });

  it('a yes with the flag switched off since saves nothing (the flow is dropped as before)', async () => {
    const w = await world();
    await w.say('build my budget from my spending');
    vi.stubEnv(FLAG, '');
    await w.say('yes');
    expect(w.s().categoryPlan).toBeUndefined();
    expect(w.s().flow).toBeUndefined();
  });

  it('never asks a model: an llm that throws is never called for a plan sentence', async () => {
    const llm = { classify: vi.fn(async () => { throw new Error('no model'); }), reply: vi.fn(async () => { throw new Error('no model'); }) };
    const w = await world({ llm });
    await w.say('build my budget from my spending');
    await w.say('yes');
    await w.say("how's food");
    await w.say("what's left for going out");
    expect(llm.classify).not.toHaveBeenCalled();
    expect(llm.reply).not.toHaveBeenCalled();
  });

  it('every demo person: the read-back is the engine\'s, within the limits, one question', async () => {
    for (const persona of ['sam', 'priya', 'jay', 'alex'] as const) {
      const w = await world({ persona });
      const engine = enginePlan(w);
      const out = await w.say('build my budget from my spending');
      clean(out);
      if (engine.plan.status === 'ready') expect(out[0].text).toBe(gbp(() => planCopy.planProposal(proposalLines(readBackPlan(engine.plan)))));
    }
  });
});

describe('not enough history, no history, over', () => {
  /** Sam's history cut to the last `weeks` full weeks (a week with any payment, pay too, counts as a week of history). */
  const keepWeeks = (w: World, weeks: number) => {
    const st = w.s();
    const from = londonAt('2026-11-09', '00:00').toISOString().slice(0, 10);
    const cut = new Date(Date.parse(`${from}T00:00:00Z`) - weeks * 7 * 86_400_000).toISOString().slice(0, 10);
    st.txns = st.txns.filter((t) => t.date >= cut);
    w.store.put(st);
  };

  it('need_more_history: one line saying how many more weeks (the engine\'s weeksNeeded), nothing opened', async () => {
    const w = await world();
    keepWeeks(w, 2);
    const engine = enginePlan(w);
    expect(engine.plan.status).toBe('need_more_history');
    const out = await w.say('build my budget from my spending');
    clean(out);
    expect(out[0].text).toBe(planCopy.planNeedMoreWeeks(engine.weeksNeeded));
    expect(out[0].text).toContain(`${engine.weeksNeeded} more weeks`);
    expect(w.s().flow).toBeUndefined();
  });

  it('no_history: one line, nothing opened', async () => {
    const w = await world();
    const st = w.s();
    st.txns = st.txns.filter((t) => t.amount > 0);
    w.store.put(st);
    expect(enginePlan(w).plan.status).toBe('no_history');
    const out = await w.say('budget by category');
    expect(out[0].text).toBe(planCopy.planNoHistory());
    expect(w.s().flow).toBeUndefined();
  });

  it('over: said plainly with the engine\'s amount over and weekly figure, no targets, nothing opened', async () => {
    const w = await world();
    // A goal that takes most of the week: the usual spending no longer fits even after trims.
    await w.say('save £5000 for a car by 1 Jan');
    // (Hardening C2: a goal taking the whole week is no longer started by a yes; "2" takes the later date the proposal offers, which
    // still leaves the week too tight for the usual spending.)
    await w.say('yes');
    if (w.s().goals.length === 0) await w.say('2');
    const engine = enginePlan(w);
    expect(engine.plan.status).toBe('over');
    const out = await w.say('build my budget from my spending');
    clean(out);
    expect(out[0].text).toBe(gbp(() => planCopy.planOver({ overBy: engine.overByMinor, weeklyFigure: engine.plan.weeklyFigure })));
    onlyEngineFigures(out[0].text, [engine.overByMinor, engine.plan.weeklyFigure]);
    expect(w.s().flow?.type).not.toBe('plan_build');
    expect(w.s().categoryPlan).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------

describe('"how\'s food": a category this week against its saved target', () => {
  it('names the engine\'s spending and the saved target; left, then over', async () => {
    const w = await savePlanWorld();
    const plan = w.s().categoryPlan!;
    await w.say('spent £20 on groceries');
    let out = await w.say("how's food");
    clean(out);
    let spent = engineSpent(w, plan).get('Food')!;
    const target = plan.targets.find((t) => t.category === 'Food')!.weeklyMinor;
    expect(spent).toBe(2000);
    expect(out[0].text).toBe(gbp(() => planCopy.categoryStatus({ category: 'Food', spent, limit: target })));
    expect(out[0].text).toBe(`Food: £20 of ${gbp(() => formatMoney(target))} this week, ${gbp(() => formatMoney(target - 2000))} left.`);
    await w.say('spent £45 on a takeaway');
    out = await w.say('what is left for food');
    spent = engineSpent(w, plan).get('Food')!;
    expect(spent).toBe(6500);
    // (R8-4, 23 Nov 2026: £13 over a £52 target is more than a fifth of it, so the figure is said plainly, with no "No stress".)
    expect(out[0].text).toBe(`Food: £65 of ${gbp(() => formatMoney(target))} this week, ${gbp(() => formatMoney(6500 - target))} over.`);
    onlyEngineFigures(out[0].text, [spent, target, spent - target]);
  });

  it('everything else: the spare is not part of its limit, and is named on its own', async () => {
    const w = await savePlanWorld();
    const plan = w.s().categoryPlan!;
    expect(plan.spareMinor).toBeGreaterThan(0);
    const ee = plan.targets.find((t) => t.category === EVERYTHING_ELSE)!.weeklyMinor;
    const limit = ee - plan.spareMinor!;
    expect(limitOf(plan, EVERYTHING_ELSE)).toBe(limit);
    const out = await w.say("how's everything else");
    expect(out[0].text).toBe(gbp(() => planCopy.categoryStatus({ category: EVERYTHING_ELSE, spent: 0, limit, spare: plan.spareMinor })));
    expect(figures(out[0].text)).not.toContain(gbp(() => formatMoney(ee)));
  });

  it('a category with no target of its own is answered as part of everything else', async () => {
    const w = await savePlanWorld();
    const plan = w.s().categoryPlan!;
    expect(plan.targets.some((t) => t.category === 'Subscriptions')).toBe(false);
    const out = await w.say("how's subscriptions");
    expect(out[0].text).toMatch(/^Subscriptions is part of everything else: £0 of /);
    onlyEngineFigures(out[0].text, [0, limitOf(plan, EVERYTHING_ELSE), plan.spareMinor ?? 0]);
  });

  it('"what can I spend" is still the day\'s figure, "how am I doing" the week\'s', async () => {
    const w = await savePlanWorld();
    const a = await w.say('what can I spend');
    expect(a[0].text).toBe(gbp(() => copy.spendToday({ day: w.snap().day })));
    const b = await w.say('how am I doing');
    const snap = w.snap();
    expect(b[0].text).toBe(gbp(() => copy.weekStatus({ day: snap.day, plan: snap.plan })));
  });

  it('a saved plan in the other currency is never used', async () => {
    const w = await savePlanWorld();
    const st = w.s();
    st.categoryPlan = { ...st.categoryPlan!, currency: 'NGN' };
    w.store.put(st);
    expect(reviewPlanOf(w.s())).toBeUndefined();
    const out = await w.say("how's food");
    expect(out[0].text).not.toMatch(/^Food:/);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------

describe('undo', () => {
  it('"undo" right after the yes removes the plan', async () => {
    const w = await savePlanWorld();
    const out = await w.say('undo');
    expect(out[0].text).toBe(planCopy.undonePlan(false));
    expect(w.s().categoryPlan).toBeUndefined();
    expect('categoryPlan' in w.s()).toBe(false);
  });

  it('a rebuilt plan: undo puts the earlier one back exactly', async () => {
    const w = await savePlanWorld();
    // (16 Nov 2026: a rebuild equal to the saved plan is shown as saved and not re-saved, so the saved one is made to differ first)
    const st0 = w.s();
    st0.categoryPlan!.targets[0].weeklyMinor -= 100;
    st0.categoryPlan!.targets[st0.categoryPlan!.targets.length - 1].weeklyMinor += 100;
    w.store.put(st0);
    const first = structuredClone(w.s().categoryPlan!);
    await w.say('spent £30 on groceries');
    w.clock.set(londonAt('2026-11-12', '12:00').toISOString()); // a day on: built day differs
    await w.say('build my budget from my spending');
    await w.say('yes');
    expect(w.s().categoryPlan!.builtDay).toBe('2026-11-12');
    const out = await w.say('undo');
    expect(out[0].text).toBe(planCopy.undonePlan(true));
    expect(w.s().categoryPlan).toEqual(first);
  });

  it('a plan changed since it was saved is left as it is', async () => {
    const w = await savePlanWorld();
    const st = w.s();
    st.categoryPlan = { ...st.categoryPlan!, lastSuggestWeek: '2026-11-09' };
    w.store.put(st);
    const changed = structuredClone(st.categoryPlan);
    const out = await w.say('undo');
    expect(out[0].text).toBe(planCopy.planChangedSince());
    expect(w.s().categoryPlan).toEqual(changed);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------

describe('the Sunday review', () => {
  const review = (o: Partial<WeekReview> = {}): WeekReview => ({
    weekStart: '2026-11-09', weekEnd: '2026-11-15', budget: 23000, spent: 15000, left: 8000, underBudget: true, streak: 3,
    topCategory: { category: 'Food', spent: 6000, usual: 5000, diff: 1000 },
    next: { budget: 23000 } as WeekReview['next'],
    billsNextWeek: [{ label: 'A very long bill name for a phone contract', amount: 4500, due: '2026-11-17' }, { label: 'Another long bill name here', amount: 3000, due: '2026-11-18' }],
    goalProgress: [{ goalId: 'g1', name: 'A holiday to somewhere far away and sunny', saved: 40000, target: 150000 }, { goalId: 'g2', name: 'Emergency fund for a rainy day', saved: 10000, target: 100000 }],
    leftoverOffer: { amount: 8000, goalId: 'g1', goalName: 'A holiday to somewhere far away and sunny' },
    ...o,
  });

  it('weekReview carries the top category\'s own target only with a ready plan that gives it one', () => {
    const plan = { status: 'ready', currency: 'GBP', weeklyFigure: 23000, targets: [{ category: 'Food', weeklyMinor: 5200 }, { category: EVERYTHING_ELSE, weeklyMinor: 17800 }] } as CategoryPlan;
    const base = {
      plan: { countFrom: '2026-11-09', weekStart: '2026-11-09', weekEnd: '2026-11-15', available: 23000 } as never, obligationTxnIds: new Set<string>(),
      usualByCategory: { Food: 5000 }, priorStreak: 0, nextPlan: { budget: 23000, billsThisWeek: [] } as never, goals: [],
    };
    const food: Txn[] = [{ id: 'a', date: '2026-11-10', amount: -6000, description: 'TESCO', type: 'card', category: 'Food' }];
    expect(weekReview({ ...base, txns: food }).topCategory).toEqual({ category: 'Food', spent: 6000, usual: 5000, diff: 1000 });
    expect(weekReview({ ...base, txns: food, categoryPlan: plan }).topCategory).toEqual({ category: 'Food', spent: 6000, usual: 5000, diff: 1000, target: 5200 });
    expect(weekReview({ ...base, txns: food, categoryPlan: { ...plan, status: 'over' } }).topCategory?.target).toBeUndefined();
    const health: Txn[] = [{ id: 'b', date: '2026-11-10', amount: -6000, description: 'BOOTS', type: 'card', category: 'Health' }];
    expect(weekReview({ ...base, txns: health, categoryPlan: plan }).topCategory?.target).toBeUndefined(); // in everything else: as before
  });

  it('the line compares with the target (more, under, about), every figure the engine\'s', () => {
    gbp(() => {
      expect(planCopy.reviewTargetLine({ category: 'Food', spent: 6000, target: 5200 })).toBe('Food was £60, £8 more than its £52 target.');
      expect(planCopy.reviewTargetLine({ category: 'Food', spent: 4000, target: 5200 })).toBe('Food was £40, £12 under its £52 target.');
      expect(planCopy.reviewTargetLine({ category: 'Food', spent: 5300, target: 5200 })).toBe('Food was £53, about its £52 target.');
      const text = copy.weeklyReview(review({ topCategory: { category: 'Food', spent: 6000, usual: 5000, diff: 1000, target: 5200 } }));
      expect(text).toContain('Food was £60, £8 more than its £52 target.');
      expect(text).not.toContain('than usual');
    });
  });

  it('stays inside 700 characters whatever the figures (long names, two bills, two goals, the offer)', () => {
    gbp(() => {
      for (const spent of [1, 999, 6000, 123_456, 9_999_999]) {
        for (const target of [100, 5200, 999_999]) {
          const text = copy.weeklyReview(review({ topCategory: { category: 'Entertainment', spent, usual: 0, diff: spent, target } }));
          expect(text.length).toBeLessThanOrEqual(LIMITS.weekly_review);
          expect(checkMessage(text, 'weekly_review')).toEqual([]);
        }
      }
    });
  });

  it('without a target the review is byte-identical to before', () => {
    gbp(() => {
      const r = review();
      expect(copy.weeklyReview(r)).toContain('Food was £60, £10 more than usual.');
    });
  });

  it('through the scheduler: with a plan saved the Sunday line compares with the target; with none, or the flag off, it is as before', async () => {
    const run = async (o: { flag: '1' | null; save: boolean }) => {
      const w = await world(); // saved while on; `flag: null` switches it off before Sunday
      if (o.save) await savePlan(w);
      await w.say('spent £60 on groceries');
      if (o.flag === null) vi.stubEnv(FLAG, '');
      await advanceTo(w.deps, londonAt('2026-11-15', '18:00'), { everyday: false });
      const reviews = w.s().outbox.filter((m) => m.kind === 'weekly_review');
      vi.unstubAllEnvs();
      return { w, text: reviews.at(-1)!.text };
    };
    const planned = await run({ flag: '1', save: true });
    const target = planned.w.s().categoryPlan!.targets.find((t) => t.category === 'Food')!.weeklyMinor;
    expect(planned.text).toContain(gbp(() => planCopy.reviewTargetLine({ category: 'Food', spent: 6000, target })));
    expect(planned.text.length).toBeLessThanOrEqual(LIMITS.weekly_review);
    const none = await run({ flag: '1', save: false });
    const off = await run({ flag: null, save: true });
    expect(none.text).toMatch(/Food was £60, .* usual\.|Food was £60, about usual\./);
    expect(off.text).toBe(none.text);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------

describe('the over-the-day alert names the category that tipped it', () => {
  const tesco = (id: string, pence: number): Txn => ({ id, date: WED, amount: -pence, description: 'TESCO STORES 3317', type: 'card', category: 'Food' });

  it('with a plan saved: one more line, with the engine\'s spending and the saved target; no new message', async () => {
    const w = await savePlanWorld();
    const plan = w.s().categoryPlan!;
    const sent = await afterNewTxns(w.deps, w.userId, [tesco('bank_t1', 9000)]);
    expect(sent.map((m) => m.kind)).toEqual(['over_alert']);
    clean(sent);
    const after = w.snap();
    const spent = engineSpent(w, plan).get('Food')!;
    const target = plan.targets.find((t) => t.category === 'Food')!.weeklyMinor;
    const base = gbp(() => copy.overAlert({ day: after.day, tomorrow: tomorrowDaily(after.plan, after.day) }));
    expect(sent[0].text).toBe(`${base}\n${gbp(() => planCopy.overAlertCategoryLine({ category: 'Food', spent, limit: target }))}`);
    expect(overAlertCategory(w.s(), after, [tesco('bank_t1', 9000)])).toEqual({ category: 'Food', spent, limit: target });
  });

  it('with no plan saved (flag on or off) the alert is exactly as before', async () => {
    for (const flag of ['1', null] as const) {
      const w = await world({ flag });
      const sent = await afterNewTxns(w.deps, w.userId, [tesco('bank_t2', 9000)]);
      const after = w.snap();
      expect(sent[0].text).toBe(gbp(() => copy.overAlert({ day: after.day, tomorrow: tomorrowDaily(after.plan, after.day) })));
      vi.unstubAllEnvs();
    }
  });

  it('a payment counted in everything else is not named', async () => {
    const w = await savePlanWorld();
    const sub: Txn = { id: 'bank_t3', date: WED, amount: -9000, description: 'SOME SHOP', type: 'card', category: 'Subscriptions' };
    const sent = await afterNewTxns(w.deps, w.userId, [sub]);
    const after = w.snap();
    expect(sent[0].text).toBe(gbp(() => copy.overAlert({ day: after.day, tomorrow: tomorrowDaily(after.plan, after.day) })));
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------

describe('the runway hook (task 13.2) through the router', () => {
  const txnCount = (w: World) => w.s().txns.length;

  it('flag on: "I\'ve got £120 until the 15th" answers with the engine\'s figure and logs nothing', async () => {
    const w = await world();
    const n = txnCount(w);
    const spentBefore = w.snap().day.spentToday;
    const out = await w.say("I've got £120 until the 15th");
    clean(out);
    expect(out[0].text).toBe("That's about £24 a day until Sun 15 Nov (5 days). Your weekly amount stays as it is.");
    expect(txnCount(w)).toBe(n);
    expect(w.snap().day.spentToday).toBe(spentBefore);
    expect(w.s().flow).toBeUndefined();
  });

  it('flag on: a bare "£120 until Friday" / "£150 till the 15th" is a runway, not a £120 spend', async () => {
    const w = await world();
    const n = txnCount(w);
    expect((await w.say('£120 until Friday'))[0].text).toBe("That's about £40 a day until Fri 13 Nov (3 days). Your weekly amount stays as it is.");
    expect((await w.say('£150 till the 15th'))[0].text).toBe("That's about £30 a day until Sun 15 Nov (5 days). Your weekly amount stays as it is.");
    expect((await w.say('only £60 until tomorrow'))[0].text).toBe("That's about £30 a day until Thu 12 Nov (2 days). Your weekly amount stays as it is.");
    expect(txnCount(w)).toBe(n);
  });

  it('flag on: a bare amount whose day is today\'s weekday asks (nothing logged); a past day asks', async () => {
    const w = await world();
    const n = txnCount(w);
    const a = await w.say('£120 until Wednesday');
    expect(a[0].text).toBe(gbp(() => runwayCopy.runwayAskDate(12000)));
    expect(a[0].kind).toBe('question');
    const b = await w.say('£120 until 3 Nov');
    expect(b[0].text).toBe(gbp(() => runwayCopy.runwayAskPast(12000)));
    expect(txnCount(w)).toBe(n);
  });

  it('flag on: a sentence with a spending word stays a spend, logged as before', async () => {
    for (const t of ['spent £120 until friday', 'paid £30 till friday', 'bought a coat £120 until friday']) {
      vi.unstubAllEnvs();
      const off = await world({ flag: null });
      const offOut = (await off.say(t)).map((m) => m.text);
      vi.unstubAllEnvs();
      const on = await world();
      const onOut = (await on.say(t)).map((m) => m.text);
      expect(onOut, t).toEqual(offOut);
      expect(on.s().txns, t).toEqual(off.s().txns);
    }
    const w = await world();
    const before = w.snap().day.spentToday;
    await w.say('spent £120 until friday');
    expect(w.snap().day.spentToday).toBe(before + 12000);
  });

  it('flag on: a bare amount with a tail that is not a day reads exactly as before ("£20 until 6pm")', async () => {
    for (const t of ['£20 until 6pm', '£5 till payday', '£12 till 5']) {
      vi.unstubAllEnvs();
      const off = await world({ flag: null });
      const offOut = (await off.say(t)).map((m) => m.text);
      vi.unstubAllEnvs();
      const on = await world();
      expect((await on.say(t)).map((m) => m.text), t).toEqual(offOut);
      expect(on.s().txns, t).toEqual(off.s().txns);
    }
  });

  it('flag off: "£120 until Friday" and "I\'ve got £120 until the 15th" are read exactly as before (no runway line)', async () => {
    const w = await world({ flag: null });
    for (const t of ['£120 until Friday', "I've got £120 until the 15th"]) {
      const out = await w.say(t);
      for (const m of out) expect(m.text, t).not.toMatch(/a day until/);
    }
  });

  // Hardening round 4 (item 1) changed this: an open flow takes only a plain answer to what it asked. "I've got £120 until the 15th" is
  // not an answer to "How much do you want to save?": it gets the runway answer, the goal is never given £120, and it is offered again.
  it('an open goal never takes the runway sentence as its amount: the runway answers, the goal waits and is offered again', async () => {
    const w = await world();
    await w.say('I want to save for a holiday');
    expect(w.s().flow?.type).toBe('goal');
    const out = await w.say("I've got £120 until the 15th");
    expect(out[0].text).toMatch(/a day until/);
    expect(out.at(-1)!.text).toBe('Still setting up the Holiday goal: how much? Or reply CANCEL.');
    expect(w.s().flow).toMatchObject({ type: 'goal', awaiting: 'target', draft: { name: 'Holiday' } });
    expect((w.s().flow as { draft: { target?: number } }).draft.target).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// Rework round 1
// ---------------------------------------------------------------------------------------------------------------------------------

/** Every "£x of £y this week" limit quoted in a text. */
const limitsQuoted = (text: string): string[] => [...text.matchAll(/of (£\d[\d,]*(?:\.\d{2})?) this week/g)].map((m) => m[1]);
const STATUS_ASKS = ["how's food", "how's transport", "how's shopping", "what's left for going out", "how's health", "how's subscriptions", "how's everything else", "how's other"];

describe('finding 3: a yes saves exactly what was read back; no reply quotes a target that was not read back', () => {
  it('Sam: everything else answers against £36 (the read-back\'s £120 less its £84 spare); Entertainment is part of everything else', async () => {
    const w = await savePlanWorld();
    const out = await w.say("how's everything else");
    expect(out[0].text).toBe('Everything else: £0 of £36 this week, £36 left. Your week also has £84 spare.');
    expect((await w.say("what's left for going out"))[0].text).toBe('Entertainment is part of everything else: £0 of £36 this week, £36 left. Your week also has £84 spare.');
  });

  it('Alex: everything else answers against £63, the read-back\'s figure', async () => {
    const w = await world({ persona: 'alex' });
    const read = (await w.say('build my budget from my spending'))[0].text;
    expect(read).toContain('Everything else: £63');
    await w.say('yes');
    expect((await w.say("how's everything else"))[0].text).toBe('Everything else: £0 of £63 this week, £63 left.');
  });

  it('every demo person: every limit any status reply quotes is a figure the read-back showed (or everything else less its named spare)', async () => {
    for (const persona of ['sam', 'priya', 'jay', 'alex'] as const) {
      const w = await world({ persona });
      const proposal = (await w.say('build my budget from my spending'))[0].text;
      await w.say('yes');
      const plan = w.s().categoryPlan!;
      const shown = new Set(figures(proposal));
      const ok = new Set([...plan.targets.filter((t) => t.category !== EVERYTHING_ELSE).map((t) => gbp(() => formatMoney(t.weeklyMinor))),
        gbp(() => formatMoney(limitOf(plan, EVERYTHING_ELSE)))]);
      for (const t of plan.targets.filter((x) => x.category !== EVERYTHING_ELSE)) expect(shown.has(gbp(() => formatMoney(t.weeklyMinor))), persona).toBe(true);
      expect(plan.targets.length).toBeLessThanOrEqual(PLAN_TOP_CATEGORIES + 1);
      for (const ask of STATUS_ASKS) {
        const out = await w.say(ask);
        for (const l of limitsQuoted(out[0].text)) expect(ok.has(l), `${persona} ${ask}: ${out[0].text}`).toBe(true);
      }
    }
  });
});

describe('finding 1: the spare said is only what this week really has free', () => {
  it('after £150 of groceries and £60 of clothes (£20 left in the week) no spare is said, never £84', async () => {
    const w = await savePlanWorld();
    await w.say('spent £150 on groceries');
    await w.say('spent £60 on clothes');
    expect(w.snap().day.remainingWeek).toBe(2000);
    const out = await w.say("how's everything else");
    clean(out);
    expect(out[0].text).toBe('Everything else: £0 of £36 this week, £36 left.');
    expect(out[0].text).not.toMatch(/£84|spare/);
  });

  it('a category over its target uses up spare: £100 on transport leaves £16 of the £84', async () => {
    const w = await savePlanWorld();
    await w.say('spent £100 on a train');
    const snap = w.snap();
    const plan = w.s().categoryPlan!;
    // Left in the week £130; still kept back: Food £52, Shopping £26, everything else's own £36 (Transport is used up) = £114.
    expect(snap.day.remainingWeek).toBe(13000);
    expect(spareThisWeek(plan, engineSpent(w, plan), snap.day.remainingWeek)).toBe(1600);
    expect((await w.say("how's everything else"))[0].text).toBe('Everything else: £0 of £36 this week, £36 left. Your week also has £16 spare.');
  });

  it('never more than the plan\'s own spare, never below nothing', () => {
    const plan = { status: 'ready', currency: 'GBP', weeklyFigure: 23000, spareMinor: 8400, targets: [
      { category: 'Food', weeklyMinor: 5200 }, { category: EVERYTHING_ELSE, weeklyMinor: 17800 }] } as CategoryPlan;
    expect(spareThisWeek(plan, new Map(), 999_999)).toBe(8400);
    expect(spareThisWeek(plan, new Map(), 0)).toBe(0);
    expect(spareThisWeek(plan, new Map(), -5000)).toBe(0);
  });
});

describe('finding 2: a week whose figure is not the plan\'s scales every target to it', () => {
  it('planForWeek: unchanged for the same figure; undefined for none; else whole units summing exactly to the week', () => {
    const plan = { status: 'ready', currency: 'GBP', weeklyFigure: 23000, spareMinor: 8400, builtDay: WED, basis: { weeks: 12, fromDay: WED, toDay: WED },
      targets: [{ category: 'Food', weeklyMinor: 5200 }, { category: 'Transport', weeklyMinor: 3200 }, { category: 'Shopping', weeklyMinor: 2600 },
        { category: EVERYTHING_ELSE, weeklyMinor: 12000 }] } as CategoryPlan;
    expect(planForWeek(plan, 23000)).toBe(plan);
    expect(planForWeek(plan, 0)).toBeUndefined();
    expect(planForWeek({ ...plan, status: 'over' }, 16400)).toBeUndefined();
    for (const week of [100, 4999, 16428, 16400, 19950, 46000, 1_000_000]) {
      const p = planForWeek(plan, week)!;
      expect(p.targets.reduce((s, t) => s + t.weeklyMinor, 0), String(week)).toBe(week);
      for (const t of p.targets.filter((x) => x.category !== EVERYTHING_ELSE)) {
        expect(t.weeklyMinor % 100).toBe(0);
        expect(t.weeklyMinor).toBeLessThanOrEqual(Math.floor((plan.targets.find((x) => x.category === t.category)!.weeklyMinor * week) / 23000));
      }
      expect(limitOf(p, EVERYTHING_ELSE)).toBeGreaterThanOrEqual(0);
    }
    const part = planForWeek(plan, 16428)!; // Wed to Sun of a £230 week
    expect(part.targets.map((t) => [t.category, t.weeklyMinor])).toEqual([['Food', 3700], ['Transport', 2200], ['Shopping', 1800], [EVERYTHING_ELSE, 8728]]);
    expect(part.spareMinor).toBe(8728 - 2500); // everything else's own £36 scaled down to £25; the rest is spare
  });

  it('joined on a Wednesday: status, everything else, the over alert and the Sunday review use this week\'s targets, never £52', async () => {
    const w = await world({ start: '2026-11-11T09:00:00Z' });
    const snap = w.snap();
    expect(snap.plan.available).toBeLessThan(snap.plan.budget);
    await savePlan(w);
    const saved = w.s().categoryPlan!;
    expect(saved.targets.find((t) => t.category === 'Food')!.weeklyMinor).toBe(5200);
    const week = planForWeek(saved, snap.plan.available)!;
    expect(weekPlanOf(w.s(), w.snap())).toEqual(week);
    const food = week.targets.find((t) => t.category === 'Food')!.weeklyMinor;
    expect(food).toBeLessThan(5200);

    await w.say('spent £20 on groceries');
    const status = (await w.say("how's food"))[0].text;
    // (Round 5, rig R4-T3 food figure: a part week also says the full week's target, £52, in the same line.)
    expect(status).toBe(gbp(() => planCopy.categoryStatus({ category: 'Food', spent: 2000, limit: food, fullWeek: 5200 })));
    expect(status).toMatch(/\(a part week\), £52 in a full week/);
    expect(status.replace('£52 in a full week', '')).not.toContain('£52');

    const ee = (await w.say("how's everything else"))[0].text;
    expect(ee).not.toContain('£84');
    const after = w.snap();
    const spare = spareThisWeek(week, engineSpent(w, week), after.day.remainingWeek);
    expect(spare).toBeLessThanOrEqual(week.spareMinor ?? 0);
    // (Round 5: the part week's full-week figure, everything else's own £36, is said beside it.)
    expect(ee).toBe(gbp(() => planCopy.categoryStatus({ category: EVERYTHING_ELSE, spent: 0, limit: limitOf(week, EVERYTHING_ELSE), ...(spare > 0 ? { spare } : {}), fullWeek: limitOf(saved, EVERYTHING_ELSE) })));

    const sent = await afterNewTxns(w.deps, w.userId, [{ id: 'bank_p1', date: WED, amount: -9000, description: 'TESCO STORES 3317', type: 'card', category: 'Food' }]);
    expect(sent[0].kind).toBe('over_alert');
    expect(sent[0].text.split('\n').at(-1)).toBe(gbp(() => planCopy.overAlertCategoryLine({ category: 'Food', spent: 11000, limit: food })));

    await advanceTo(w.deps, londonAt('2026-11-15', '18:00'), { everyday: false });
    const review = w.s().outbox.filter((m) => m.kind === 'weekly_review').at(-1)!.text;
    expect(review).toContain(gbp(() => planCopy.reviewTargetLine({ category: 'Food', spent: 11000, target: food })));
    expect(review).not.toContain('£52 target');
  });

  it('a later week with a different figure: "how\'s food" is against the target scaled to that week', async () => {
    const w = await savePlanWorld();
    const saved = structuredClone(w.s().categoryPlan!);
    w.clock.set(londonAt('2026-11-16', '12:00').toISOString());
    await w.say('save £500 for a holiday by 1 March');
    await w.say('yes');
    const snap = w.snap();
    expect(snap.plan.available).not.toBe(saved.weeklyFigure);
    const week = planForWeek(saved, snap.plan.available)!;
    const food = week.targets.find((t) => t.category === 'Food')!.weeklyMinor;
    expect(food).not.toBe(5200);
    expect((await w.say("how's food"))[0].text).toBe(gbp(() => planCopy.categoryStatus({ category: 'Food', spent: 0, limit: food })));
  });
});

describe('owner test, 16 Nov 2026: Other is never a named line; a saved budget is shown as saved', () => {
  it('"Other" is folded into Everything else', () => {
    const plan = { weeklyFigure: 63000, currency: 'GBP', builtDay: '2026-11-16', basis: { weeks: 12 }, status: 'ready', spareMinor: 6900,
      targets: [{ category: 'Other', weeklyMinor: 24200 }, { category: 'Food', weeklyMinor: 9400 }, { category: 'Shopping', weeklyMinor: 5900 },
        { category: 'Transport', weeklyMinor: 4000 }, { category: 'Everything else', weeklyMinor: 19500 }] } as never;
    const shown = readBackPlan(plan);
    expect(shown.targets.map((t) => t.category)).toEqual(['Food', 'Shopping', 'Transport', 'Everything else']);
    expect(shown.targets.reduce((sum, t) => sum + t.weeklyMinor, 0)).toBe(63000);
  });

  it('asking again with the same budget saved shows it as saved, with no "Use this?"', async () => {
    const w = await savePlanWorld();
    const out = await w.say('where should my money go');
    expect(out[0].text).toMatch(/^Your £\d+ week by category, as saved:/);
    expect(out[0].text).toMatch(/nothing to change\.$/);
    expect(out[0].text).not.toMatch(/Use this/);
    expect(w.s().flow).toBeUndefined();
  });
});
