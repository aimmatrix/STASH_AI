// Task 12.3: automatic suggestions for a saved category plan (engine/planSuggest.ts, brain/planTurn.ts, the Sunday review's prompt in
// scheduler.ts, the router's "any suggestions" hook and plan_suggest flow). CATEGORY_PLAN_ENABLED=1 unless a test says otherwise.
// Scheduler runs: demo persona Sam (£230 week; plan Food £52, Transport £32, Shopping £26, everything else £120 with £84 spare), the plan
// saved Wed 11 Nov 2026, then six simulated weeks (Sundays 15 Nov to 20 Dec) with the everyday spending of each week written in.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { addDays, createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { checkMessage, LIMITS } from '../src/copy/format';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { advanceTo } from '../src/scheduler/scheduler';
import { readSuggestSentence } from '../src/brain/planTurn';
import {
  applyPlanSuggestion, mattersMin, planLimit, snoozeUntil, suggestionAllowed, suggestPlanChange, SUGGEST_SNOOZE_NO_DAYS,
  SUGGEST_SNOOZE_YES_DAYS, type PlanSuggestInput,
} from '../src/engine/planSuggest';
import { EVERYTHING_ELSE } from '../src/engine/categoryPlan';
import { withCurrency } from '../src/money';
import * as planCopy from '../src/copy/plan';
import { signUp } from './support/signUp';
import type { Category, CategoryPlan, Deps, Goal, IsoDay, PlanSuggestion, Txn } from '../src/types';

const FLAG = 'CATEGORY_PLAN_ENABLED';
afterEach(() => vi.unstubAllEnvs());
const gbp = <T>(fn: () => T): T => withCurrency('GBP', fn);
const sumOf = (p: CategoryPlan) => p.targets.reduce((s, t) => s + t.weeklyMinor, 0);

// ---- the engine, on its own -----------------------------------------------------------------------------------------------------

/** Shops rotate week by week, so a week's spending is not itself a repeat-shop habit (the repeat-shop cases build their own). */
const DESC: Partial<Record<Category, string[]>> = {
  Food: ['SAINSBURYS S/MKTS', 'ASDA STORES', 'WAITROSE', 'MORRISONS', 'CO-OP GROUP', 'ICELAND FOODS', 'M&S SIMPLY FOOD'],
  Transport: ['TFL TRAVEL CH', 'TRAINLINE', 'UBER TRIP', 'SHELL GARAGE', 'NATIONAL EXPRESS', 'BOLT RIDE', 'ADDISON LEE'],
  Shopping: ['AMAZON.CO.UK*X1', 'ARGOS', 'PRIMARK', 'ZARA', 'JOHN LEWIS', 'BOOTS', 'IKEA LTD'],
  Entertainment: ['ODEON CINEMAS', 'VUE CINEMAS', 'TICKETMASTER', 'BOWLPLEX', 'CINEWORLD', 'NATIONAL TRUST', 'HOLLYWOOD BOWL'],
};
/** One week's everyday spending, paid on the Tuesday of the week starting `monday`. */
function weekTxns(monday: IsoDay, spend: Partial<Record<Category, number>>, prefix = 'w'): Txn[] {
  const k = Math.round((Date.parse(monday) - Date.parse('2026-08-03')) / (7 * 86_400_000));
  return Object.entries(spend).filter(([, a]) => (a ?? 0) > 0).map(([c, a]) => {
    const names = DESC[c as Category] ?? ['SHOP'];
    return { id: `${prefix}-${monday}-${c}`, date: addDays(monday, 1), amount: -(a as number), description: names[((k % names.length) + names.length) % names.length], type: 'card', category: c as Category };
  });
}
const MONDAYS = ['2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30'];
const plan20: CategoryPlan = {
  status: 'ready', currency: 'GBP', weeklyFigure: 20_000, builtDay: '2026-11-09', basis: { weeks: 12, fromDay: '2026-08-17', toDay: '2026-11-08' },
  targets: [
    { category: 'Food', weeklyMinor: 6000 }, { category: 'Transport', weeklyMinor: 3000 }, { category: 'Shopping', weeklyMinor: 3000 },
    { category: EVERYTHING_ELSE, weeklyMinor: 8000 },
  ],
  spareMinor: 4000,
};
const STEADY = { Food: 5800, Transport: 2900, Shopping: 2800, Entertainment: 3800 };
function input(weeks: Partial<Record<Category, number>>[], o: Partial<PlanSuggestInput> = {}): PlanSuggestInput {
  return {
    plan: plan20, txns: weeks.flatMap((w, k) => weekTxns(MONDAYS[k], w)), obligationTxnIds: new Set(), today: '2026-12-06',
    weeklyFigure: 20_000, at: '2026-12-06T18:00:00.000Z', ...o,
  };
}

describe('the engine: which change, and only when it matters', () => {
  it('a steady person: nothing to suggest', () => {
    expect(suggestPlanChange(input([STEADY, STEADY, STEADY, STEADY]))).toBeNull();
  });

  it('over by 15% in 3 of 4 weeks: raise it by its usual overrun, paid by the category that ran under', () => {
    const over = { ...STEADY, Food: 7200, Shopping: 1200 };
    const s = suggestPlanChange(input([over, over, STEADY, over]))!;
    expect(s).toMatchObject({ reason: 'over_target', category: 'Food', fromCategory: 'Shopping', oldTargetMinor: 6000, newTargetMinor: 7200, changeMinor: 1200, weekStart: '2026-11-30' });
    // 2 of 4 weeks over is not enough; 3 weeks of 14% over is not enough.
    expect(suggestPlanChange(input([over, STEADY, STEADY, over]))?.reason).not.toBe('over_target');
    const near = { ...STEADY, Food: 6840 };
    expect(suggestPlanChange(input([near, near, near, near]))).toBeNull();
  });

  it('no category ran under: it comes out of everything else (its spare first), never more than it can give', () => {
    const over = { ...STEADY, Food: 7200 };
    const s = suggestPlanChange(input([over, over, over, over]))!;
    expect(s).toMatchObject({ reason: 'over_target', category: 'Food', changeMinor: 1200 });
    expect(s.fromCategory).toBeUndefined();
    const applied = applyPlanSuggestion(plan20, s)!;
    expect(applied.targets.map((t) => [t.category, t.weeklyMinor])).toEqual([['Food', 7200], ['Transport', 3000], ['Shopping', 3000], [EVERYTHING_ELSE, 6800]]);
    expect(applied.spareMinor).toBe(2800);
    expect(sumOf(applied)).toBe(20_000);
    // With no spare and everything else used up, nothing pays: nothing is suggested.
    const tight: CategoryPlan = { ...plan20, spareMinor: undefined };
    const full = { ...over, Entertainment: 8000 };
    expect(suggestPlanChange(input([full, full, full, full], { plan: tight }))).toBeNull();
  });

  it('under by 25% for all 4 weeks: lower it to its highest week, the cut becomes spare and is offered to the first active goal', () => {
    const low = { ...STEADY, Transport: 1500 };
    const goals: Goal[] = [{ id: 'g1', name: 'Holiday', target: 100_000, saved: 0, weeklyContribution: 0, status: 'active', createdAt: '2026-11-01T00:00:00Z' }];
    const s = suggestPlanChange(input([low, { ...low, Transport: 1800 }, low, low], { goals }))!;
    expect(s).toMatchObject({ reason: 'under_target', category: 'Transport', goalId: 'g1', oldTargetMinor: 3000, newTargetMinor: 1800, changeMinor: 1200 });
    const applied = applyPlanSuggestion(plan20, s)!;
    expect(planLimit(applied, 'Transport')).toBe(1800);
    expect(applied.spareMinor).toBe(5200);
    expect(planLimit(applied, EVERYTHING_ELSE)).toBe(planLimit(plan20, EVERYTHING_ELSE)); // only the spare grew
    expect(sumOf(applied)).toBe(20_000);
    // 3 weeks under and one at target: no.
    expect(suggestPlanChange(input([low, low, low, STEADY]))).toBeNull();
  });

  it('everything else is judged without its spare: £40 used of an £80 target holding £40 spare is not "under"', () => {
    const ee = { ...STEADY, Entertainment: 3900 };
    expect(suggestPlanChange(input([ee, ee, ee, ee]))).toBeNull();
    const eeLow = { ...STEADY, Entertainment: 2000 };
    const s = suggestPlanChange(input([eeLow, eeLow, eeLow, eeLow]))!;
    expect(s).toMatchObject({ reason: 'under_target', category: EVERYTHING_ELSE, oldTargetMinor: 4000, newTargetMinor: 2000, changeMinor: 2000 });
    const applied = applyPlanSuggestion(plan20, s)!;
    expect(applied.targets.find((t) => t.category === EVERYTHING_ELSE)!.weeklyMinor).toBe(8000);
    expect(applied.spareMinor).toBe(6000);
    expect(sumOf(applied)).toBe(20_000);
  });

  it('only when it matters: a change under the larger of 5% of the week and the floor is not offered', () => {
    expect(mattersMin(20_000, 'GBP')).toBe(1000);
    expect(mattersMin(4_000, 'GBP')).toBe(500);
    expect(mattersMin(400_000_000, 'NGN')).toBe(20_000_000);
    const small = { ...STEADY, Food: 6950, Shopping: 1200 }; // over by 15.8%, overrun £9.50 -> £10 raise: exactly the bar
    expect(suggestPlanChange(input([small, small, small, small]))?.changeMinor).toBe(1000);
    // Everything else can give only £5 (no spare, its own part £5 under): a £5 raise is under the bar, so nothing.
    const noSpare: CategoryPlan = { ...plan20, spareMinor: undefined };
    const capped = { ...STEADY, Food: 7200, Entertainment: 7500 };
    expect(suggestPlanChange(input([capped, capped, capped, capped], { plan: noSpare }))).toBeNull();
    // A cut of £8 (Transport £22 of £30, under by 26%) is under the bar too.
    const lowish = { ...STEADY, Transport: 2200 };
    expect(suggestPlanChange(input([lowish, lowish, lowish, lowish]))).toBeNull();
  });

  it('fewer than 4 complete weeks since the plan: no over or under suggestion; a week with no data at all is not "under"', () => {
    const low = { ...STEADY, Transport: 1500 };
    expect(suggestPlanChange(input([low, low, low, low], { today: '2026-12-05' }))).toBeNull(); // the 4th week is not over yet
    expect(suggestPlanChange(input([low, {}, low, low]))).toBeNull();
  });

  it('the weekly figure moved 10% or more: a rebuild (the rebuilt plan must be ready); under 10%: nothing', () => {
    const history: Txn[] = [];
    for (let k = 12; k >= 1; k--) history.push(...weekTxns(addDays('2026-11-09', -7 * k), STEADY, 'h'));
    const steady = input([STEADY, STEADY, STEADY, STEADY]);
    const txns = [...history, ...steady.txns];
    expect(suggestPlanChange({ ...steady, txns, weeklyFigure: 22_000 })).toMatchObject({ reason: 'income_or_bills_changed', oldTargetMinor: 20_000, newTargetMinor: 22_000, changeMinor: 2000 });
    expect(suggestPlanChange({ ...steady, txns, weeklyFigure: 17_500 })).toMatchObject({ reason: 'income_or_bills_changed', newTargetMinor: 17_500 });
    expect(suggestPlanChange({ ...steady, txns, weeklyFigure: 21_900 })).toBeNull();
    // Not enough to rebuild from: not offered.
    expect(suggestPlanChange({ ...steady, txns: steady.txns.slice(0, 4), weeklyFigure: 22_000, today: '2026-11-15' })).toBeNull();
  });

  it('a repeat shop that now costs more than a tenth of the week, dearer than when the plan was built: raise its category', () => {
    const p: CategoryPlan = { ...plan20, weeklyFigure: 15_000, targets: [
      { category: 'Food', weeklyMinor: 5000 }, { category: 'Transport', weeklyMinor: 2000 }, { category: 'Shopping', weeklyMinor: 2000 },
      { category: EVERYTHING_ELSE, weeklyMinor: 6000 }], spareMinor: 3000 };
    const tesco = (day: IsoDay, pence: number, id: string): Txn => ({ id, date: day, amount: -pence, description: 'TESCO STORES 3317', type: 'card', category: 'Food' });
    const txns: Txn[] = [];
    for (let k = 9; k >= 1; k--) txns.push(tesco(addDays('2026-11-07', -7 * (k - 1)), k % 2 ? 3350 : 3450, `old${k}`));
    MONDAYS.forEach((m, k) => {
      txns.push(tesco(addDays(m, 5), k % 2 ? 4150 : 4250, `new${k}`));
      txns.push(...weekTxns(m, { Food: 1600, Transport: 1900, Shopping: 500, Entertainment: 2900 }));
    });
    const s = suggestPlanChange({ plan: p, txns, obligationTxnIds: new Set(), today: '2026-12-06', weeklyFigure: 15_000, at: '2026-12-06T18:00:00.000Z' })!;
    // The rise (about £8.06 a week, up to £9) is capped at Food's usual overrun (£8): the plan already held part of the shop.
    expect(s).toMatchObject({ reason: 'repeat_shop', category: 'Food', fromCategory: 'Shopping', shop: 'Tesco', oldTargetMinor: 5000, newTargetMinor: 5800, changeMinor: 800 });
    expect(sumOf(applyPlanSuggestion(p, s)!)).toBe(15_000);
    // The same shop at the same price as before the plan: nothing.
    const same = txns.map((t) => (t.id.startsWith('new') ? { ...t, amount: t.id.endsWith('1') || t.id.endsWith('3') ? -3350 : -3450 } : t));
    expect(suggestPlanChange({ plan: p, txns: same, obligationTxnIds: new Set(), today: '2026-12-06', weeklyFigure: 15_000, at: 'x' })?.reason).not.toBe('repeat_shop');
  });

  it('applying keeps the targets summing to the weekly figure exactly; a plan changed since the offer is not touched', () => {
    const over = { ...STEADY, Food: 7200, Shopping: 1200 };
    const s = suggestPlanChange(input([over, over, over, over]))!;
    const applied = applyPlanSuggestion(plan20, s)!;
    expect(sumOf(applied)).toBe(applied.weeklyFigure);
    expect(applied.targets.every((t) => t.weeklyMinor >= 0)).toBe(true);
    expect(applied.targets.at(-1)!.category).toBe(EVERYTHING_ELSE);
    const moved: CategoryPlan = { ...plan20, targets: plan20.targets.map((t) => (t.category === 'Food' ? { ...t, weeklyMinor: 6100 } : t.category === EVERYTHING_ELSE ? { ...t, weeklyMinor: 7900 } : t)) };
    expect(applyPlanSuggestion(moved, s)).toBeNull();
    const poorPayer: CategoryPlan = { ...plan20, targets: plan20.targets.map((t) => (t.category === 'Shopping' ? { ...t, weeklyMinor: 1000 } : t.category === EVERYTHING_ELSE ? { ...t, weeklyMinor: 10_000 } : t)) };
    expect(applyPlanSuggestion(poorPayer, s)).toBeNull();
    expect(applyPlanSuggestion(plan20, { ...s, reason: 'income_or_bills_changed' })).toBeNull();
    // Deterministic.
    expect(suggestPlanChange(input([over, over, over, over]))).toEqual(s);
  });

  it('snoozes: none before the snooze day, one a week; a new snooze never shortens a longer one', () => {
    expect(suggestionAllowed({}, '2026-12-06')).toBe(true);
    expect(suggestionAllowed({ suggestSnoozedUntil: '2026-12-20' }, '2026-12-19')).toBe(false);
    expect(suggestionAllowed({ suggestSnoozedUntil: '2026-12-20' }, '2026-12-20')).toBe(true);
    expect(suggestionAllowed({ lastSuggestWeek: '2026-11-30' }, '2026-12-06')).toBe(false);
    expect(suggestionAllowed({ lastSuggestWeek: '2026-11-30' }, '2026-12-07')).toBe(true);
    expect(snoozeUntil(undefined, '2026-12-06', SUGGEST_SNOOZE_NO_DAYS)).toBe('2026-12-20');
    expect(snoozeUntil('2027-01-03', '2026-12-06', SUGGEST_SNOOZE_NO_DAYS)).toBe('2027-01-03');
    expect(snoozeUntil('2026-12-20', '2026-12-06', SUGGEST_SNOOZE_YES_DAYS)).toBe('2027-01-03');
  });
});

describe('the words', () => {
  const base = { oldTargetMinor: 5200, newTargetMinor: 6500, changeMinor: 1300, weeks: 4 };
  it('each prompt is one question, kind and plain, every figure the suggestion\'s', () => {
    gbp(() => {
      const texts = [
        planCopy.suggestionPrompt({ ...base, reason: 'over_target', category: 'Food', fromCategory: 'Shopping' }),
        planCopy.suggestionPrompt({ ...base, reason: 'over_target', category: 'Food' }),
        planCopy.suggestionPrompt({ ...base, reason: 'repeat_shop', category: 'Food', shop: 'Tesco' }),
        planCopy.suggestionPrompt({ reason: 'under_target', category: 'Food', oldTargetMinor: 5200, newTargetMinor: 2500, changeMinor: 2700, weeks: 4, goalName: 'Holiday' }),
        planCopy.suggestionPrompt({ reason: 'income_or_bills_changed', oldTargetMinor: 23_000, newTargetMinor: 19_000, changeMinor: 4000, weeks: 4 }),
        planCopy.suggestionRaised({ category: 'Food', from: 5200, to: 6500, change: 1300, payer: { category: 'Shopping', from: 2600, to: 1300 } }),
        planCopy.suggestionRaised({ category: 'Food', from: 5200, to: 6500, change: 1300 }),
        planCopy.suggestionLowered({ category: 'Food', from: 5200, to: 2500, change: 2700 }),
        planCopy.suggestionRebuilt({ from: 23_000, to: 19_000 }),
        planCopy.suggestionKept(), planCopy.suggestionNone(), planCopy.suggestionCannotRebuild(),
      ];
      expect(texts[0]).toBe('Food has gone past its £52 weekly target in most of the last 4 weeks. Raise it to £65, with £13 from Shopping?');
      expect(texts[1]).toBe('Food has gone past its £52 weekly target in most of the last 4 weeks. Raise it to £65, with £13 from everything else?');
      expect(texts[3]).toBe('Food has come in well under its £52 weekly target for 4 weeks. Lower it to £25, leaving £27 a week spare for Holiday?');
      expect(texts[4]).toBe('Your week is now £190, down from £230 when I built your budget by category. Rebuild it from your spending?');
      expect(texts[5]).toBe('Done, Food goes from £52 to £65 a week, and Shopping from £26 to £13.');
      expect(texts[8]).toBe('Done, your budget by category now fits your £190 week (it was £230).');
      for (const [n, t] of texts.entries()) {
        expect(checkMessage(t, 'reply'), t).toEqual([]);
        expect((t.match(/\?/g) ?? []).length, t).toBe(n < 5 ? 1 : 0);
      }
    });
  });
});

describe('"any suggestions" sentences', () => {
  it.each(['any suggestions?', 'Any suggestions for my budget', 'do you have any suggestions', 'got any ideas for my budget', 'how can I improve my budget', 'would you change anything in my plan', 'ok any suggestions thanks'])('reads %s', (t) => {
    expect(readSuggestSentence(t)).toBe(true);
  });
  it.each(['any suggestions for dinner', 'any ideas', 'spent 12 on suggestions', 'any suggestions for £50', 'suggestions', 'how can I improve my credit score'])('not %s', (t) => {
    expect(readSuggestSentence(t)).toBe(false);
  });
});

// ---- six simulated weeks through the scheduler ---------------------------------------------------------------------------------

const SUNDAYS = ['2026-11-15', '2026-11-22', '2026-11-29', '2026-12-06', '2026-12-13', '2026-12-20'];
/** Sam's plan: Food £52, Transport £32, Shopping £26, everything else £120 of which £84 spare (its own part £36). */
const SAM_STEADY = { Food: 5000, Transport: 3000, Shopping: 2500, Entertainment: 3400 };

async function world(o: { flag?: '1' | null; save?: boolean } = {}) {
  vi.stubEnv(FLAG, '1');
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  refresh(st, clock.now());
  store.put(st);
  clock.set(londonAt('2026-11-11', '12:00').toISOString());
  const s = () => store.require(userId);
  const say = async (text: string) => handleInbound(deps, { userId, text, channel: 'simulator' });
  if (o.save !== false) {
    await say('build my budget from my spending');
    await say('yes');
  }
  if (o.flag === null) vi.stubEnv(FLAG, '');
  const edit = (fn: (st: ReturnType<typeof s>) => void) => { const st2 = s(); fn(st2); store.put(st2); };
  /** Week k (0-5): its spending lands on the Tuesday (noon), then the clock runs to that Sunday 18:30. Returns the review sent. */
  const week = async (k: number, spend: Partial<Record<Category, number>>, before?: () => void) => {
    const monday = addDays(SUNDAYS[k], -6);
    if (k > 0) await advanceTo(deps, londonAt(addDays(monday, 1), '12:00'), { everyday: false });
    edit((st2) => { st2.txns.push(...weekTxns(monday, spend, 'sim')); });
    await advanceTo(deps, londonAt(SUNDAYS[k], '17:00'), { everyday: false });
    before?.();
    await advanceTo(deps, londonAt(SUNDAYS[k], '18:30'), { everyday: false });
    return s().outbox.filter((m) => m.kind === 'weekly_review' && m.at.startsWith(SUNDAYS[k])).at(-1)?.text;
  };
  const addGoal = (weekly: number) => edit((st2) => {
    st2.goals.push({ id: 'g1', name: 'Holiday', target: 100_000, saved: 0, weeklyContribution: weekly, status: 'active', createdAt: clock.now().toISOString() });
  });
  return { store, clock, deps, userId, s, say, week, edit, addGoal };
}
type W = Awaited<ReturnType<typeof world>>;

const offered = (w: W): PlanSuggestion | undefined => (w.s().flow?.type === 'plan_suggest' ? (w.s().flow as { suggestion: PlanSuggestion }).suggestion : undefined);
/** The suggestion offered in week k's review (an unanswered one from an earlier week does not count). */
const offeredOn = (w: W, k: number): PlanSuggestion | undefined => {
  const o = offered(w);
  return o && o.weekStart === addDays(SUNDAYS[k], -6) ? o : undefined;
};
function cleanReview(text: string | undefined) {
  expect(text).toBeDefined();
  expect(text!.length).toBeLessThanOrEqual(LIMITS.weekly_review);
  expect(checkMessage(text!, 'weekly_review'), text).toEqual([]);
  expect((text!.match(/\?/g) ?? []).length, text).toBeLessThanOrEqual(1);
}
async function sixWeeks(w: W, spend: (k: number) => Partial<Record<Category, number>>) {
  const reviews: (string | undefined)[] = [];
  const offers: (PlanSuggestion | undefined)[] = [];
  for (let k = 0; k < 6; k++) {
    reviews.push(await w.week(k, spend(k)));
    offers.push(offeredOn(w, k));
    cleanReview(reviews[k]);
  }
  return { reviews, offers };
}

describe('six simulated weeks through the Sunday review', () => {
  it('a steady person: no suggestion in six weeks, nothing marked offered', async () => {
    const w = await world();
    const { offers, reviews } = await sixWeeks(w, () => SAM_STEADY);
    expect(offers.every((x) => x === undefined)).toBe(true);
    expect(w.s().categoryPlan!.lastSuggestWeek).toBeUndefined();
    for (const r of reviews) expect(r).not.toMatch(/Raise|Lower|Rebuild/);
  });

  it('over its target by 15% in 3 of 4 weeks: offered on the 4th Sunday as the review\'s one prompt; a yes applies it and rests them 28 days', async () => {
    const w = await world();
    const over = { ...SAM_STEADY, Food: 6500, Shopping: 1200 };
    const reviews: (string | undefined)[] = [];
    for (let k = 0; k < 4; k++) {
      reviews.push(await w.week(k, k === 1 ? SAM_STEADY : over));
      cleanReview(reviews[k]);
      if (k < 3) expect(offeredOn(w, k)).toBeUndefined();
    }
    const s = offeredOn(w, 3)!;
    expect(s).toMatchObject({ reason: 'over_target', category: 'Food', fromCategory: 'Shopping', oldTargetMinor: 5200, newTargetMinor: 6500, changeMinor: 1300 });
    expect(reviews[3]!.endsWith('\n\nFood has gone past its £52 weekly target in most of the last 4 weeks. Raise it to £65, with £13 from Shopping?')).toBe(true);
    expect(w.s().categoryPlan!.lastSuggestWeek).toBe('2026-11-30');
    w.clock.set(londonAt('2026-12-06', '18:10').toISOString());
    const out = await w.say('yes');
    expect(out.map((m) => m.text)).toEqual(['Done, Food goes from £52 to £65 a week, and Shopping from £26 to £13.']);
    const plan = w.s().categoryPlan!;
    expect(sumOf(plan)).toBe(plan.weeklyFigure);
    expect(plan.targets.map((t) => [t.category, t.weeklyMinor])).toEqual([['Food', 6500], ['Transport', 3200], ['Shopping', 1300], [EVERYTHING_ELSE, 12_000]]);
    expect(plan.suggestSnoozedUntil).toBe(addDays('2026-12-06', SUGGEST_SNOOZE_YES_DAYS));
    expect(w.s().undo?.at(-1)?.change).toMatchObject({ kind: 'category_plan', saved: plan });
    // Rested 28 days: weeks 5 and 6 carry no suggestion even though Food keeps going over.
    for (const k of [4, 5]) {
      const r = await w.week(k, { ...SAM_STEADY, Food: 9000 });
      cleanReview(r);
      expect(offeredOn(w, k)).toBeUndefined();
    }
  });

  it('run 8 (question 179): a suggestion not answered by the next Sunday is snoozed 14 days from its day, so it comes again on the 14th day', async () => {
    // (Run 7 offered it again every Sunday; question 179 changes that default under the flag.)
    const w = await world();
    const { offers } = await sixWeeks(w, () => ({ ...SAM_STEADY, Food: 6500, Shopping: 1200 }));
    expect(offers.map((o) => o?.reason)).toEqual([undefined, undefined, undefined, 'over_target', undefined, 'over_target']);
    expect(w.s().categoryPlan!.lastSuggestWeek).toBe('2026-12-14');
    expect(w.s().categoryPlan!.suggestIgnores).toBe(1);
    expect(w.s().categoryPlan!.suggestOfferedDay).toBe('2026-12-20');
    expect(w.s().categoryPlan!.targets.find((t) => t.category === 'Food')!.weeklyMinor).toBe(5200); // never changed without a yes
  });

  it('a no is respected for 14 days: nothing the next Sunday, offered again on the 14th day; the plan never changes without a yes', async () => {
    const w = await world();
    const before = structuredClone(w.s().categoryPlan!);
    const over = { ...SAM_STEADY, Food: 6500, Shopping: 1200 };
    for (let k = 0; k < 4; k++) await w.week(k, over);
    expect(offered(w)?.reason).toBe('over_target');
    w.clock.set(londonAt('2026-12-06', '18:10').toISOString());
    const out = await w.say('no');
    expect(out[0].text).toBe(planCopy.suggestionKept());
    expect(w.s().categoryPlan!.suggestSnoozedUntil).toBe('2026-12-20');
    const { suggestSnoozedUntil: _a, lastSuggestWeek: _b, ...targetsNow } = w.s().categoryPlan!;
    expect(targetsNow).toEqual(before);
    const r13 = await w.week(4, over);
    expect(offered(w)).toBeUndefined();
    expect(r13).not.toContain('Raise');
    const r20 = await w.week(5, over);
    expect(offered(w)?.reason).toBe('over_target');
    expect(r20).toContain('Raise it to');
  });

  it('nobody ran under: it comes out of everything else', async () => {
    const w = await world();
    const { offers, reviews } = await sixWeeks(w, () => ({ ...SAM_STEADY, Food: 6500 }));
    expect(offers[3]).toMatchObject({ reason: 'over_target', category: 'Food', changeMinor: 1300 });
    expect(offers[3]!.fromCategory).toBeUndefined();
    expect(reviews[3]).toContain('Raise it to £65, with £13 from everything else?');
    w.clock.set(londonAt('2026-12-20', '18:10').toISOString());
    await w.say('yes');
    const plan = w.s().categoryPlan!;
    expect(planLimit(plan, 'Food')).toBe(6500);
    expect(plan.targets.find((t) => t.category === EVERYTHING_ELSE)!.weeklyMinor).toBe(10_700);
    expect(plan.spareMinor).toBe(7100);
    expect(sumOf(plan)).toBe(plan.weeklyFigure);
  });

  it('under its target by 25% for 4 weeks: lowered on a yes, the spare offered to the goal in words; the leftover offer gives way', async () => {
    const w = await world();
    w.addGoal(0); // an active goal: the review would otherwise end with the leftover offer
    const { offers, reviews } = await sixWeeks(w, () => ({ ...SAM_STEADY, Food: 2500 }));
    expect(reviews[2]).toContain('Move the');
    expect(offers[3]).toMatchObject({ reason: 'under_target', category: 'Food', goalId: 'g1', oldTargetMinor: 5200, newTargetMinor: 2500, changeMinor: 2700 });
    expect(reviews[3]).toContain('Food has come in well under its £52 weekly target for 4 weeks. Lower it to £25, leaving £27 a week spare for Holiday?');
    expect(reviews[3]).not.toContain('Move the');
    expect(w.s().flow?.type).toBe('plan_suggest');
    w.clock.set(londonAt('2026-12-20', '18:10').toISOString());
    const out = await w.say('yes');
    expect(out[0].text).toBe(gbp(() => planCopy.suggestionLowered({ category: 'Food', from: 5200, to: 2500, change: 2700 })));
    const plan = w.s().categoryPlan!;
    expect(planLimit(plan, 'Food')).toBe(2500);
    expect(plan.spareMinor).toBe(8400 + 2700);
    expect(sumOf(plan)).toBe(plan.weeklyFigure);
    expect(w.s().goals[0].saved).toBe(0); // no money moved, only the plan
  });

  it('run 8 (question 177): a new goal alone (£40 a week) never triggers a rebuild; income less bills down 10% or more does: applied on a yes in the read-back shape; undo puts it back', async () => {
    // (Run 7 offered the rebuild on week 2 for the goal alone; question 177 changes that default under the flag.)
    const w = await world();
    expect(w.s().categoryPlan!.incomeWeeklyMinor).toBeGreaterThan(0); // saved with the plan
    const reviews: (string | undefined)[] = [];
    const offers: (PlanSuggestion | undefined)[] = [];
    for (let k = 0; k < 6; k++) {
      if (k === 1) { await w.week(k, SAM_STEADY).then((r) => { reviews.push(r); offers.push(offeredOn(w, k)); }); w.addGoal(4000); continue; }
      // Week 3: as if the plan had been saved when the income was £100 a week higher (income less bills now down well over 10%).
      const before = k === 3 ? () => w.edit((st) => { st.categoryPlan!.incomeWeeklyMinor! += 10_000; }) : undefined;
      reviews.push(await w.week(k, SAM_STEADY, before));
      offers.push(offeredOn(w, k));
      cleanReview(reviews.at(-1));
      if (offers[k]) break;
    }
    const k = offers.findIndex((x) => x !== undefined);
    expect(k).toBe(3); // weeks 1 and 2 had the goal and the lower weekly figure, but the same income and bills: nothing
    expect(offers[k]).toMatchObject({ reason: 'income_or_bills_changed', oldTargetMinor: 23_000, newTargetMinor: 19_000 });
    expect(reviews[k]).toContain('Your week is now £190, down from £230 when I built your budget by category. Rebuild it from your spending?');
    expect(reviews[k]).not.toContain('Move the');
    const old = structuredClone(w.s().categoryPlan!);
    w.clock.set(londonAt(SUNDAYS[k], '18:10').toISOString());
    const out = await w.say('yes');
    expect(out[0].text).toBe(gbp(() => planCopy.suggestionRebuilt({ from: 23_000, to: 19_000 })));
    const plan = w.s().categoryPlan!;
    expect(plan.weeklyFigure).toBe(19_000);
    expect(sumOf(plan)).toBe(19_000);
    expect(plan.targets.filter((t) => t.category !== EVERYTHING_ELSE).length).toBeLessThanOrEqual(3);
    expect(plan.targets.at(-1)!.category).toBe(EVERYTHING_ELSE);
    const undo = await w.say('undo');
    expect(undo[0].text).toBe(planCopy.undonePlan(true));
    const back = w.s().categoryPlan!;
    // (run 8, question 179: the yes answered the offer, so the plan put back has no offer waiting: it is never counted as ignored)
    expect(back.suggestOfferedDay).toBeUndefined();
    expect({ ...back, suggestSnoozedUntil: undefined }).toEqual({ ...old, suggestSnoozedUntil: undefined, suggestOfferedDay: undefined });
    expect(back.suggestSnoozedUntil).toBe(addDays(SUNDAYS[k], SUGGEST_SNOOZE_NO_DAYS)); // an undone yes rests like a no
  });

  it('a repeat shop that now costs more than a tenth of the week: its category raised, the shop named', async () => {
    const w = await world();
    const aldi = (k: number): Txn => ({ id: `aldi-${k}`, date: addDays(SUNDAYS[k], -1), amount: -(k % 2 ? 2950 : 3050), description: 'ALDI STORES 4411', type: 'card', category: 'Food' });
    const reviews: (string | undefined)[] = [];
    const offers: (PlanSuggestion | undefined)[] = [];
    for (let k = 0; k < 6; k++) {
      reviews.push(await w.week(k, { Food: 3500, Transport: 0, Shopping: 2500, Entertainment: 3400 }, () => w.edit((st) => { st.txns.push(aldi(k)); })));
      offers.push(offeredOn(w, k));
      cleanReview(reviews[k]);
    }
    const k = offers.findIndex((x) => x !== undefined);
    expect(k).toBe(3);
    // A new £30 weekly shop; the raise is Food's usual overrun (£13), never the whole shop (the plan already held part of it).
    expect(offers[k]).toMatchObject({ reason: 'repeat_shop', category: 'Food', shop: 'Aldi', fromCategory: 'Transport', oldTargetMinor: 5200, newTargetMinor: 6500, changeMinor: 1300 });
    expect(reviews[k]).toContain('Your Aldi shop costs more than when I built your budget by category. Raise Food to');
  });

  it('a queued money question goes first: the review carries it (not the suggestion, not the leftover offer); the suggestion comes the week after', async () => {
    const w = await world();
    w.addGoal(0);
    const over = { ...SAM_STEADY, Food: 6500, Shopping: 1200 };
    for (let k = 0; k < 3; k++) await w.week(k, over);
    const r = await w.week(3, over, () => w.edit((st) => { st.questions[0].status = 'queued'; }));
    cleanReview(r);
    expect(offered(w)).toBeUndefined();
    expect(r).not.toContain('Raise');
    expect(r).not.toContain('Move the');
    expect(w.s().questions[0].status).toBe('asked');
    expect(r!.match(/\?/g)).toHaveLength(1);
    w.edit((st) => { st.questions[0].status = 'answered'; });
    await w.week(4, over);
    expect(offered(w)?.reason).toBe('over_target');
  });

  it('a question already waiting for its answer: no suggestion, the review exactly as without one', async () => {
    const run = async (rested: boolean) => {
      const w = await world();
      if (rested) w.edit((st) => { st.categoryPlan!.suggestSnoozedUntil = '2027-06-01'; }); // the same review with no suggestion possible
      w.addGoal(0);
      const over = { ...SAM_STEADY, Food: 6500, Shopping: 1200 };
      for (let k = 0; k < 3; k++) await w.week(k, over);
      const r = await w.week(3, over, () => w.edit((st) => { st.questions[0].status = 'asked'; st.questions[0].askedAt = londonAt('2026-12-06', '12:00').toISOString(); }));
      return { w, r };
    };
    const on = await run(false);
    const off = await run(true);
    expect(offered(on.w)).toBeUndefined();
    expect(on.r).toBe(off.r);
  });

  it('flag off (plan saved while on) or no plan saved: every review and every message byte-identical over six weeks', async () => {
    const over = (k: number) => (k < 4 ? { ...SAM_STEADY, Food: 6500, Shopping: 1200 } : { ...SAM_STEADY, Food: 2500 });
    const texts = async (o: { flag?: '1' | null; save?: boolean }) => {
      const w = await world(o);
      w.addGoal(0);
      await sixWeeks(w, over);
      const out = w.s().outbox.filter((m) => m.at >= londonAt('2026-11-12', '00:00').toISOString()).map((m) => `${m.kind}|${m.text}`);
      return { w, out };
    };
    const noPlan = await texts({ save: false });
    const flagOff = await texts({ flag: null });
    expect(noPlan.out.length).toBeGreaterThan(5);
    expect(flagOff.out).toEqual(noPlan.out);
    expect(noPlan.w.s().flow?.type).not.toBe('plan_suggest');
  });
});

describe('"any suggestions" in the chat', () => {
  it('nothing worth changing: one line; no plan or the flag off: routed exactly as before', async () => {
    const w = await world();
    const out = await w.say('any suggestions?');
    expect(out.map((m) => m.text)).toEqual([planCopy.suggestionNone()]);
    expect(w.s().flow).toBeUndefined();
    const none = await world({ save: false });
    const off = await world({ flag: null });
    const a = await none.say('any suggestions?');
    const b = await off.say('any suggestions?');
    expect(a.map((m) => m.text)).toEqual(b.map((m) => m.text));
    expect(a.map((m) => m.text)).not.toEqual([planCopy.suggestionNone()]);
  });

  it('asks for one on demand (even in a rested week), opens the flow; no rests it and nothing changes', async () => {
    const w = await world();
    const over = { ...SAM_STEADY, Food: 6500, Shopping: 1200 };
    for (let k = 0; k < 4; k++) await w.week(k, over);
    w.clock.set(londonAt('2026-12-06', '18:10').toISOString());
    await w.say('no');
    w.clock.set(londonAt('2026-12-08', '12:00').toISOString());
    const plan = structuredClone(w.s().categoryPlan!);
    const out = await w.say('any suggestions for my budget');
    expect(out).toHaveLength(1);
    expect(out[0].kind).toBe('question');
    expect(out[0].text).toContain('Raise it to');
    expect(offered(w)?.reason).toBe('over_target');
    const no = await w.say('no');
    expect(no[0].text).toBe(planCopy.suggestionKept());
    expect(w.s().categoryPlan!.targets).toEqual(plan.targets);
  });

  it('anything else drops the suggestion and the text is read fresh: nothing changes', async () => {
    const w = await world();
    const over = { ...SAM_STEADY, Food: 6500, Shopping: 1200 };
    for (let k = 0; k < 4; k++) await w.week(k, over);
    const plan = structuredClone(w.s().categoryPlan!);
    w.clock.set(londonAt('2026-12-06', '18:10').toISOString());
    await w.say('how is food');
    expect(w.s().flow).toBeUndefined();
    await w.say('yes');
    expect(w.s().categoryPlan!.targets).toEqual(plan.targets);
  });

  it('rework: "any suggestions" while a numbered money question waits opens nothing; "1" then answers that question, the plan unchanged', async () => {
    const w = await world();
    const over = { ...SAM_STEADY, Food: 6500, Shopping: 1200 };
    for (let k = 0; k < 4; k++) await w.week(k, over);
    w.edit((st) => { st.flow = undefined; }); // the Sunday offer was let go
    const plan = structuredClone(w.s().categoryPlan!);
    w.clock.set(londonAt('2026-12-07', '10:00').toISOString());
    const qid = w.s().questions.find((q) => q.options.length >= 2)!.id;
    w.edit((st) => { const q = st.questions.find((x) => x.id === qid)!; q.status = 'asked'; q.askedAt = w.clock.now().toISOString(); });
    w.clock.set(londonAt('2026-12-07', '10:05').toISOString());
    const out = await w.say('any suggestions');
    expect(out.map((m) => m.text)).toEqual([planCopy.suggestionAfterQuestion()]);
    expect(w.s().flow?.type).not.toBe('plan_suggest');
    await w.say('1');
    const q = w.s().questions.find((x) => x.id === qid)!;
    expect(q.status).toBe('answered');
    expect(w.s().categoryPlan).toEqual(plan);
    // With the question answered, the same sentence gets a suggestion (here a rebuild: the answer "part of my income" raised the week).
    const again = await w.say('any suggestions');
    expect(again[0].kind).toBe('question');
    expect(again[0].text).toMatch(/Rebuild it from your spending\?$|Raise it to/);
    expect(w.s().flow?.type).toBe('plan_suggest');
  });

  it('rework: a bare "1" or "2" never answers a suggestion (it shows no numbered options): the flow is dropped and nothing changes', async () => {
    for (const reply of ['1', '2']) {
      const w = await world();
      const over = { ...SAM_STEADY, Food: 6500, Shopping: 1200 };
      for (let k = 0; k < 4; k++) await w.week(k, over);
      expect(offered(w)?.reason).toBe('over_target');
      const plan = structuredClone(w.s().categoryPlan!);
      w.clock.set(londonAt('2026-12-06', '18:10').toISOString());
      const out = await w.say(reply);
      expect(out.map((m) => m.text)).not.toContain(planCopy.suggestionKept());
      expect(out.some((m) => m.text.startsWith('Done'))).toBe(false);
      expect(w.s().flow?.type).not.toBe('plan_suggest');
      expect(w.s().categoryPlan).toEqual(plan);
    }
  });

  it('a yes on a plan changed since the offer leaves it as it is', async () => {
    const w = await world();
    const over = { ...SAM_STEADY, Food: 6500, Shopping: 1200 };
    for (let k = 0; k < 4; k++) await w.week(k, over);
    w.edit((st) => { st.categoryPlan!.targets[0].weeklyMinor += 100; st.categoryPlan!.targets[3].weeklyMinor -= 100; });
    const plan = structuredClone(w.s().categoryPlan!);
    w.clock.set(londonAt('2026-12-06', '18:10').toISOString());
    const out = await w.say('yes');
    expect(out[0].text).toBe(planCopy.planChangedSince());
    // Run 8, question 179 (review round 1): the yes still answers the offer (no waiting offer is left to count as ignored); the plan's
    // targets and everything else are exactly as they were.
    expect(w.s().categoryPlan!.suggestOfferedDay).toBeUndefined();
    expect(w.s().categoryPlan).toEqual({ ...plan, suggestOfferedDay: undefined });
  });
});
