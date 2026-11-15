// Run 8 task 18.2: small plan changes without asking, behind PLAN_AUTO_ENABLED (with CATEGORY_PLAN_ENABLED=1). engine/planSuggest.ts
// (smallPlanChange, autoMaxChange, autoChangeAllowed), brain/planTurn.ts (reviewAutoChange, planAutoTurn, readAutoSentence), the Sunday
// review's prompt in scheduler.ts and the router's one hook before its own undo.
// Scheduler runs: demo persona Sam (£230 week; plan Food £52, Transport £32, Shopping £26, everything else £120 with £84 spare), the plan
// saved Wed 11 Nov 2026, then simulated weeks (Sundays 15 Nov to 20 Dec) with the everyday spending of each week written in (as
// test/planSuggest.spec.ts does).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { addDays, createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { checkMessage, LIMITS } from '../src/copy/format';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { advanceTo } from '../src/scheduler/scheduler';
import { planAutoOn, readAutoSentence } from '../src/brain/planTurn';
import {
  applyPlanSuggestion, AUTO_BLOCK_DAYS, autoChangeAllowed, autoMaxChange, planLimit, smallPlanChange, suggestPlanChange, SUGGEST_SNOOZE_YES_DAYS,
} from '../src/engine/planSuggest';
import { EVERYTHING_ELSE } from '../src/engine/categoryPlan';
import { withCurrency } from '../src/money';
import * as planCopy from '../src/copy/plan';
import { signUp } from './support/signUp';
import type { Category, CategoryPlan, CurrencyCode, Deps, IsoDay, OutboundKind, OutboundMessage, PlanCategory, PlanSuggestion, Txn } from '../src/types';

afterEach(() => vi.unstubAllEnvs());
const gbp = <T>(fn: () => T): T => withCurrency('GBP', fn);
const sumOf = (p: CategoryPlan) => p.targets.reduce((s, t) => s + t.weeklyMinor, 0);

// ---- the engine, on its own -----------------------------------------------------------------------------------------------------

function planOf(currency: CurrencyCode, weeklyFigure: number, targets: [PlanCategory, number][], spareMinor?: number): CategoryPlan {
  return {
    status: 'ready', currency, weeklyFigure, builtDay: '2026-11-09', basis: { weeks: 12, fromDay: '2026-08-17', toDay: '2026-11-08' },
    targets: targets.map(([category, weeklyMinor]) => ({ category, weeklyMinor })), ...(spareMinor ? { spareMinor } : {}),
  };
}
const plan20 = planOf('GBP', 20_000, [['Food', 6000], ['Transport', 3000], ['Shopping', 3000], [EVERYTHING_ELSE, 8000]], 4000);
function sug(p: CategoryPlan, o: Partial<PlanSuggestion> & Pick<PlanSuggestion, 'reason' | 'changeMinor'>): PlanSuggestion {
  const old = o.category ? planLimit(p, o.category) : p.weeklyFigure;
  const up = o.reason === 'over_target' || o.reason === 'repeat_shop';
  return {
    id: 'x', currency: p.currency, weekStart: '2026-11-30', at: '2026-12-06T18:00:00.000Z', oldTargetMinor: old,
    newTargetMinor: o.reason === 'income_or_bills_changed' ? p.weeklyFigure + o.changeMinor : up ? old + o.changeMinor : old - o.changeMinor, ...o,
  };
}

describe('the engine: what is small', () => {
  it('the limit is the larger of 10% of the week and £10 / ₦20,000', () => {
    expect(autoMaxChange(10_000, 'GBP')).toBe(1000); // £100 week: 10% is £10, the floor
    expect(autoMaxChange(5_000, 'GBP')).toBe(1000); // £50 week: the floor
    expect(autoMaxChange(23_000, 'GBP')).toBe(2300); // £230 week: £23
    expect(autoMaxChange(10_000_000, 'NGN')).toBe(2_000_000); // ₦100,000 week: 10% is ₦10,000, the floor ₦20,000 wins
    expect(autoMaxChange(30_000_000, 'NGN')).toBe(3_000_000); // ₦300,000 week: ₦30,000
  });

  it('a move between two categories up to the limit is small; one penny over, a rebuild, or a cut inside everything else asks', () => {
    // £200 week: the limit is £20.
    expect(smallPlanChange(plan20, sug(plan20, { reason: 'over_target', category: 'Food', fromCategory: 'Shopping', changeMinor: 2000 }))).not.toBeNull();
    expect(smallPlanChange(plan20, sug(plan20, { reason: 'over_target', category: 'Food', fromCategory: 'Shopping', changeMinor: 2001 }))).toBeNull();
    expect(smallPlanChange(plan20, sug(plan20, { reason: 'repeat_shop', category: 'Food', changeMinor: 1000, shop: 'Aldi' }))).not.toBeNull();
    expect(smallPlanChange(plan20, sug(plan20, { reason: 'under_target', category: 'Transport', changeMinor: 1000 }))).not.toBeNull();
    expect(smallPlanChange(plan20, sug(plan20, { reason: 'income_or_bills_changed', changeMinor: 500 }))).toBeNull();
    expect(smallPlanChange(plan20, sug(plan20, { reason: 'under_target', category: EVERYTHING_ELSE, changeMinor: 500 }))).toBeNull();
    // A plan changed since the suggestion was made (the category's limit is not the one it read): not applied at all.
    expect(smallPlanChange(plan20, { ...sug(plan20, { reason: 'over_target', category: 'Food', fromCategory: 'Shopping', changeMinor: 500 }), oldTargetMinor: 5900 })).toBeNull();
  });

  it('naira limits: ₦20,000 on a ₦100,000 week is made, ₦20,001 asks', () => {
    const ngn = planOf('NGN', 10_000_000, [['Food', 4_000_000], ['Transport', 2_500_000], [EVERYTHING_ELSE, 3_500_000]]);
    const at = (change: number) => smallPlanChange(ngn, sug(ngn, { reason: 'over_target', category: 'Food', fromCategory: 'Transport', changeMinor: change }));
    const made = at(2_000_000)!;
    expect(made.targets.map((t) => [t.category, t.weeklyMinor])).toEqual([['Food', 6_000_000], ['Transport', 500_000], [EVERYTHING_ELSE, 3_500_000]]);
    expect(at(2_000_100)).toBeNull();
    // The pound floor is never read for naira: ₦1,500 is far under ₦20,000 and is small; £10 worth of kobo means nothing here.
    expect(at(150_000)).not.toBeNull();
  });

  it('totals never change: every small change, over a sweep of plans and suggestions, keeps the weekly figure and the targets\' sum', () => {
    let made = 0;
    for (const figure of [5_000, 20_000, 23_000, 61_700]) {
      const food = Math.round(figure * 0.3);
      const transport = Math.round(figure * 0.15);
      const p = planOf('GBP', figure, [['Food', food], ['Transport', transport], ['Shopping', 1500], [EVERYTHING_ELSE, figure - food - transport - 1500]], 700);
      for (const change of [1, 99, 500, 1000, 1500, 2300, 4000, 9000]) {
        for (const s of [
          sug(p, { reason: 'over_target', category: 'Food', fromCategory: 'Transport', changeMinor: change }),
          sug(p, { reason: 'over_target', category: 'Transport', fromCategory: 'Shopping', changeMinor: change }),
          sug(p, { reason: 'repeat_shop', category: 'Food', changeMinor: change, shop: 'Tesco' }),
          sug(p, { reason: 'under_target', category: 'Food', changeMinor: change }),
          sug(p, { reason: 'under_target', category: 'Shopping', changeMinor: change }),
        ]) {
          const after = smallPlanChange(p, s);
          if (!after) continue;
          made += 1;
          expect(after.weeklyFigure).toBe(p.weeklyFigure);
          expect(sumOf(after)).toBe(sumOf(p));
          expect(sumOf(after)).toBe(after.weeklyFigure);
          expect(after.targets.every((t) => t.weeklyMinor >= 0)).toBe(true);
          expect(s.changeMinor).toBeLessThanOrEqual(autoMaxChange(p.weeklyFigure, 'GBP'));
          expect(after).toEqual(applyPlanSuggestion(p, s)); // the same change a yes makes, nothing more
        }
      }
    }
    expect(made).toBeGreaterThan(20);
  });

  it('rework 1: a candidate touching a resting category is passed over and the next one comes; with nothing passed over, as before', () => {
    const mondays = ['2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30'];
    const spend = { Food: 7000, Transport: 2000, Shopping: 2800, Entertainment: 3800 };
    const input = (skip?: PlanCategory[]) => ({
      plan: plan20, txns: mondays.flatMap((m) => weekTxns(m, spend)), obligationTxnIds: new Set<string>(), today: '2026-12-06',
      weeklyFigure: 20_000, at: '2026-12-06T18:00:00.000Z', ...(skip ? { skipCategories: new Set(skip) } : {}),
    });
    expect(suggestPlanChange(input())).toMatchObject({ reason: 'over_target', category: 'Food', fromCategory: 'Transport', changeMinor: 1000 });
    expect(suggestPlanChange(input([]))).toEqual(suggestPlanChange(input()));
    expect(suggestPlanChange(input(['Food']))).toMatchObject({ reason: 'under_target', category: 'Transport', changeMinor: 1000 });
    expect(suggestPlanChange(input(['Food', 'Transport']))).toBeNull();
  });

  it('one a week; off for good; a category blocked by an undo for 28 days', () => {
    const cats: PlanCategory[] = ['Shopping', 'Food'];
    expect(autoChangeAllowed(undefined, cats, '2026-12-06')).toBe(true);
    expect(autoChangeAllowed({ last: { day: '2026-12-06' } }, cats, '2026-12-06')).toBe(false);
    expect(autoChangeAllowed({ last: { day: '2026-12-06' } }, cats, '2026-12-12')).toBe(false);
    expect(autoChangeAllowed({ last: { day: '2026-12-06' } }, cats, '2026-12-13')).toBe(true);
    expect(autoChangeAllowed({ off: true }, cats, '2027-06-01')).toBe(false);
    const blockedUntil = { Food: addDays('2026-12-06', AUTO_BLOCK_DAYS) };
    expect(autoChangeAllowed({ blockedUntil }, cats, '2027-01-02')).toBe(false);
    expect(autoChangeAllowed({ blockedUntil }, cats, '2027-01-03')).toBe(true);
    expect(autoChangeAllowed({ blockedUntil }, ['Transport', EVERYTHING_ELSE], '2026-12-13')).toBe(true);
  });
});

// ---- the words and the sentences ----------------------------------------------------------------------------------------------------

describe('the words', () => {
  it('the review line is the brief\'s, a statement with no question; the other lines pass the message checks', () => {
    expect(gbp(() => planCopy.autoChangeLine({ from: 'Entertainment', to: 'Food', change: 600 })))
      .toBe('I moved £6 a week from Entertainment to Food, to match what you spend. Say undo to put it back.');
    expect(gbp(() => planCopy.autoChangeLine({ from: 'Food', to: EVERYTHING_ELSE, change: 1200 })))
      .toBe('I moved £12 a week from Food to everything else, to match what you spend. Say undo to put it back.');
    for (const text of [
      gbp(() => planCopy.autoChangeLine({ from: EVERYTHING_ELSE, to: 'Food', change: 2300 })), planCopy.autoUndone(['Shopping', 'Food']),
      planCopy.autoUndoTooLate(), planCopy.autoOff(), planCopy.autoOn(),
    ]) {
      expect(checkMessage(text, 'reply'), text).toEqual([]);
      expect(text).not.toContain('?');
    }
  });
});

describe('the off and on sentences, and their near-misses', () => {
  const today = '2026-12-06';
  it('reads the off and on phrases whole', () => {
    for (const t of ['Stop changing my budget', 'stop changing my budget please', 'ok stop changing my budget!', 'stop changing my budget by category',
      'stop changing my budget without asking', 'stop adjusting the budget', "don't change my budget without asking me", 'do not change my budget automatically',
      'stop changing my plan', 'no stop changing my budget', 'No, stop changing my budget', 'stop changing my budget lol', 'stop changing my plan haha']) {
      expect(readAutoSentence(t, today), t).toBe('off');
    }
    for (const t of ['You can change my budget', 'you can change my budget again', 'ok you can change my budget', 'you can adjust my budget by category',
      'start changing my budget again', 'you can change my budget now', 'you can change my plan again']) {
      expect(readAutoSentence(t, today), t).toBe('on');
    }
    for (const t of ['undo', 'Undo that', 'undo it', 'take that back']) expect(readAutoSentence(t, today), t).toBe('undo');
    for (const t of ['undo the budget change', 'undo the change to my budget', 'put my budget back', 'reverse that plan change']) expect(readAutoSentence(t, today), t).toBe('undo_named');
  });

  it('near-misses are not read (the router reads them as before)', () => {
    for (const t of ['can you change my budget', 'can you change my budget?', "you can't change my budget", 'you cant change my budget', 'change my budget',
      'stop changing my budget by £5', 'stop changing my budget to 200', 'you can change my budget to £200', "don't change my budget",
      'stop', 'stop changing', 'stop spending', 'I need to stop changing my budget so much', 'my budget keeps changing', 'you can change my goal',
      'undo the one before', 'undo the £12 lunch', 'build my budget from my spending', '', "no don't stop changing my budget", "you can't change my plan",
      'you cannot change my budget now', 'can you change my plan', 'stop changing my plans for friday', 'lol stop changing my budget']) {
      expect(readAutoSentence(t, today), t).toBeNull();
    }
  });

  it('the switch is on only for exactly "1" (with the plan flag on)', () => {
    expect(planAutoOn({ CATEGORY_PLAN_ENABLED: '1', PLAN_AUTO_ENABLED: '1' })).toBe(true);
    for (const v of [undefined, '', '0', 'true', ' 1', '1 ', 'yes', 'on']) {
      expect(planAutoOn({ CATEGORY_PLAN_ENABLED: '1', PLAN_AUTO_ENABLED: v }), String(v)).toBe(false);
    }
    expect(planAutoOn({ PLAN_AUTO_ENABLED: '1' })).toBe(false); // needs the budget by category itself
  });
});

// ---- six simulated weeks --------------------------------------------------------------------------------------------------------------

const DESC: Partial<Record<Category, string[]>> = {
  Food: ['SAINSBURYS S/MKTS', 'ASDA STORES', 'WAITROSE', 'MORRISONS', 'CO-OP GROUP', 'ICELAND FOODS', 'M&S SIMPLY FOOD'],
  Transport: ['TFL TRAVEL CH', 'TRAINLINE', 'UBER TRIP', 'SHELL GARAGE', 'NATIONAL EXPRESS', 'BOLT RIDE', 'ADDISON LEE'],
  Shopping: ['AMAZON.CO.UK*X1', 'ARGOS', 'PRIMARK', 'ZARA', 'JOHN LEWIS', 'BOOTS', 'IKEA LTD'],
  Entertainment: ['ODEON CINEMAS', 'VUE CINEMAS', 'TICKETMASTER', 'BOWLPLEX', 'CINEWORLD', 'NATIONAL TRUST', 'HOLLYWOOD BOWL'],
};
function weekTxns(monday: IsoDay, spend: Partial<Record<Category, number>>, prefix = 'w'): Txn[] {
  const k = Math.round((Date.parse(monday) - Date.parse('2026-08-03')) / (7 * 86_400_000));
  return Object.entries(spend).filter(([, a]) => (a ?? 0) > 0).map(([c, a]) => {
    const names = DESC[c as Category] ?? ['SHOP'];
    return { id: `${prefix}-${monday}-${c}`, date: addDays(monday, 1), amount: -(a as number), description: names[((k % names.length) + names.length) % names.length], type: 'card', category: c as Category };
  });
}
const SUNDAYS = ['2026-11-15', '2026-11-22', '2026-11-29', '2026-12-06', '2026-12-13', '2026-12-20'];
const SAM_STEADY = { Food: 5000, Transport: 3000, Shopping: 2500, Entertainment: 3400 };
/** Food over by 15% in 3 of 4 weeks, Shopping under: the suggestion is Food +£13 from Shopping (£13 <= £23, 10% of £230: small). */
const OVER = { ...SAM_STEADY, Food: 6500, Shopping: 1200 };
/** Food far over and nobody under: +£28 from everything else (over £23: it asks). */
const FAR_OVER = { ...SAM_STEADY, Food: 8000 };
const LINE = 'I moved £13 a week from Shopping to Food, to match what you spend. Say undo to put it back.';

async function world(auto: string | null = '1') {
  vi.stubEnv('CATEGORY_PLAN_ENABLED', '1');
  if (auto !== null) vi.stubEnv('PLAN_AUTO_ENABLED', auto);
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const rec = createRecordingSender(store, clock);
  /** Rework 1: while true, the provider refuses every message (delivery status 'refused', as Twilio saying no). */
  const refusing = { on: false };
  const send = async (userId: string, kind: OutboundKind, text: string): Promise<OutboundMessage> => {
    const m = await rec(userId, kind, text);
    return refusing.on ? { ...m, delivery: { channel: 'whatsapp', ok: false, status: 'refused' } } : m;
  };
  const deps: Deps = { store, clock, llm: null, send };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  refresh(st, clock.now());
  store.put(st);
  clock.set(londonAt('2026-11-11', '12:00').toISOString());
  const s = () => store.require(userId);
  const say = async (text: string) => handleInbound(deps, { userId, text, channel: 'simulator' });
  await say('build my budget from my spending');
  await say('yes');
  const edit = (fn: (st: ReturnType<typeof s>) => void) => { const st2 = s(); fn(st2); store.put(st2); };
  /** Week k: its spending on the Tuesday, then the clock runs to that Sunday 18:30. Returns the review sent. */
  const week = async (k: number, spend: Partial<Record<Category, number>>, before?: () => void) => {
    const monday = addDays(SUNDAYS[k], -6);
    if (k > 0) await advanceTo(deps, londonAt(addDays(monday, 1), '12:00'), { everyday: false });
    edit((st2) => { st2.txns.push(...weekTxns(monday, spend, 'sim')); });
    await advanceTo(deps, londonAt(SUNDAYS[k], '17:00'), { everyday: false });
    before?.();
    await advanceTo(deps, londonAt(SUNDAYS[k], '18:30'), { everyday: false });
    return s().outbox.filter((m) => m.kind === 'weekly_review' && m.at.startsWith(SUNDAYS[k])).at(-1)?.text;
  };
  const at = (day: IsoDay, time: string) => clock.set(londonAt(day, time).toISOString());
  return { store, clock, deps, userId, s, say, week, edit, at, refusing };
}
type W = Awaited<ReturnType<typeof world>>;

function cleanReview(text: string | undefined) {
  expect(text).toBeDefined();
  expect(text!.length).toBeLessThanOrEqual(LIMITS.weekly_review);
  expect(checkMessage(text!, 'weekly_review'), text).toEqual([]);
  expect((text!.match(/\?/g) ?? []).length, text).toBeLessThanOrEqual(1);
}
/** Weeks 0 to 3 (week 1 steady), the plan as it stood just before the 4th review; returns that review. */
async function toFourth(w: W, spend: Partial<Record<Category, number>> = OVER, before?: () => void) {
  let plan: CategoryPlan | undefined;
  let review: string | undefined;
  for (let k = 0; k < 4; k++) {
    review = await w.week(k, k === 1 ? SAM_STEADY : spend, k === 3 ? () => { before?.(); plan = structuredClone(w.s().categoryPlan!); } : undefined);
    cleanReview(review);
  }
  return { review: review!, plan: plan! };
}
const texts = (out: { text: string }[]) => out.map((m) => m.text);

describe('the Sunday review makes a small change and says so', () => {
  it('applied in the review in one line, no question; totals unchanged; no offer waits (never counted as ignored); one undo puts it back exactly', async () => {
    const w = await world();
    const { review, plan: before } = await toFourth(w);
    expect(review.endsWith(`\n\n${LINE}`), review).toBe(true);
    expect(review).not.toContain('?');
    const after = w.s().categoryPlan!;
    expect(after.targets.map((t) => [t.category, t.weeklyMinor])).toEqual([['Food', 6500], ['Transport', 3200], ['Shopping', 1300], [EVERYTHING_ELSE, 12_000]]);
    expect(after.weeklyFigure).toBe(before.weeklyFigure);
    expect(sumOf(after)).toBe(sumOf(before));
    expect(after.spareMinor).toBe(before.spareMinor);
    expect(after.lastSuggestWeek).toBe('2026-11-30');
    expect(after.suggestSnoozedUntil).toBe(addDays('2026-12-06', SUGGEST_SNOOZE_YES_DAYS));
    expect(after.suggestOfferedDay).toBeUndefined();
    expect(w.s().flow?.type).not.toBe('plan_suggest');
    expect(w.s().planAuto?.last).toMatchObject({ day: '2026-12-06', categories: ['Shopping', 'Food'], changeMinor: 1300, before, after });

    w.at('2026-12-08', '09:00');
    const out = await w.say('undo');
    expect(texts(out)).toEqual(['Put your budget by category back as it was. I\'ll leave Shopping and Food alone for the next 4 weeks.']);
    expect(w.s().categoryPlan).toEqual(before); // exact: deep-equal to the plan just before the change
    expect(JSON.stringify(w.s().categoryPlan)).toBe(JSON.stringify(before));
    expect(w.s().planAuto?.last?.undone).toBe(true);
    expect(w.s().planAuto?.blockedUntil).toEqual({ Shopping: addDays('2026-12-08', AUTO_BLOCK_DAYS), Food: addDays('2026-12-08', AUTO_BLOCK_DAYS) });

    // A second "undo" is the router's again (the change is already put back): nothing about the plan, the plan as it is.
    const again = await w.say('undo');
    expect(texts(again).join(' ')).not.toContain('budget by category back');
    expect(w.s().categoryPlan).toEqual(before);

    // The 28-day block: Food keeps going over, but the same change is neither made nor asked at the next two reviews.
    for (const k of [4, 5]) {
      const r = await w.week(k, OVER);
      cleanReview(r);
      expect(r).not.toMatch(/I moved|Raise|Lower/);
      expect(w.s().flow?.type).not.toBe('plan_suggest');
      expect(w.s().categoryPlan!.targets).toEqual(before.targets);
    }
  });

  it('a change bigger than the limit still asks, byte-identical to the switch unset; nothing changes without a yes', async () => {
    const w = await world();
    const { review, plan: before } = await toFourth(w, FAR_OVER);
    const off = await world(null);
    const { review: asked } = await toFourth(off, FAR_OVER);
    expect(review).toBe(asked);
    expect(review).toMatch(/Raise it to £80, with £28 from everything else\?$/);
    expect(w.s().flow?.type).toBe('plan_suggest');
    expect(w.s().categoryPlan!.targets).toEqual(before.targets);
    expect(w.s().planAuto).toBeUndefined();
  });

  it('undo after 7 days is refused honestly and nothing changes; later a bare "undo" is the router\'s as before', async () => {
    const w = await world();
    await toFourth(w);
    const changed = structuredClone(w.s().categoryPlan!);
    w.at('2026-12-14', '09:00'); // 8 days on
    expect(texts(await w.say('undo'))).toEqual([planCopy.autoUndoTooLate()]);
    expect(w.s().categoryPlan).toEqual(changed);
    expect(w.s().planAuto?.last?.undone).toBeUndefined();
    w.at('2026-12-25', '09:00'); // 19 days on: a bare undo is read as before; the named one still says why
    const bare = texts(await w.say('undo'));
    expect(bare.join(' ')).not.toContain('budget by category');
    expect(texts(await w.say('undo the budget change'))).toEqual([planCopy.autoUndoTooLate()]);
    expect(w.s().categoryPlan!.targets).toEqual(changed.targets);
  });

  it('a newer change of the router\'s is what a bare "undo" means; "undo the budget change" still names this one', async () => {
    const w = await world();
    const { plan: before } = await toFourth(w);
    w.at('2026-12-07', '12:00');
    await w.say('spent 5 on coffee');
    const out = texts(await w.say('undo'));
    expect(out.join(' ')).not.toContain('budget by category back');
    expect(w.s().categoryPlan!.targets).not.toEqual(before.targets); // the plan change stays
    expect(texts(await w.say('undo the budget change'))[0]).toContain('back as it was');
    expect(w.s().categoryPlan).toEqual(before);
  });

  it('a plan changed since is left as it is on undo', async () => {
    const w = await world();
    await toFourth(w);
    w.edit((st) => { st.categoryPlan!.targets[0].weeklyMinor += 100; st.categoryPlan!.targets[3].weeklyMinor -= 100; });
    const now = structuredClone(w.s().categoryPlan!);
    w.at('2026-12-07', '12:00');
    expect(texts(await w.say('undo'))).toEqual([planCopy.planChangedSince()]);
    expect(w.s().categoryPlan).toEqual(now);
  });

  it('"stop changing my budget": the change is asked instead (as with the switch unset); "you can change my budget" turns it back on', async () => {
    const w = await world();
    w.at('2026-11-12', '12:00');
    expect(texts(await w.say('stop changing my budget'))).toEqual([planCopy.autoOff()]);
    expect(w.s().planAuto).toEqual({ off: true });
    const { review } = await toFourth(w);
    expect(review).toMatch(/Raise it to £65, with £13 from Shopping\?$/);
    expect(w.s().flow?.type).toBe('plan_suggest');
    w.at('2026-12-06', '18:40');
    await w.say('no'); // rests suggestions 14 days, as before
    expect(texts(await w.say('you can change my budget'))).toEqual([planCopy.autoOn()]);
    expect(w.s().planAuto?.off).toBeUndefined();
    // Back on: once the no's rest is over (the 14th day), the small change is made, not asked.
    await w.week(4, OVER);
    const r = await w.week(5, OVER);
    cleanReview(r);
    expect(r!.endsWith(`\n\n${LINE}`), r).toBe(true);
  });

  it('rework 1 (B1): a refused review changes nothing (plan, planAuto, snoozes), so the change is made the next Sunday, when it goes', async () => {
    const w = await world();
    const { review, plan: before } = await toFourth(w, OVER, () => { w.refusing.on = true; });
    expect(review.endsWith(`\n\n${LINE}`)).toBe(true); // the review that was refused carried the line...
    expect(w.s().categoryPlan).toEqual(before); // ...but nothing changed: not the targets, not the snoozes, not lastSuggestWeek
    expect(w.s().planAuto).toBeUndefined();
    w.refusing.on = false;
    const next = await w.week(4, OVER);
    cleanReview(next);
    expect(next!.endsWith(`\n\n${LINE}`), next).toBe(true);
    expect(planLimit(w.s().categoryPlan!, 'Food')).toBe(6500);
    expect(w.s().planAuto?.last?.day).toBe('2026-12-13');
  });

  it('rework 1: the undo window is the person\'s own day and time 7 days on, across both clock changes', async () => {
    const w = await world();
    await toFourth(w);
    const move = (made: Date) => w.edit((st) => { st.planAuto!.last!.at = made.toISOString(); st.planAuto!.last!.day = made.toISOString().slice(0, 10); });
    // Spring forward (Sun 28 Mar 2027): 7 days on at 18:30 BST is under 7 x 24 hours (6d 23h 30m), but past 18:00 on the 7th day: too late.
    move(londonAt('2027-03-22', '18:00'));
    w.at('2027-03-29', '18:30');
    expect(texts(await w.say('undo the budget change'))).toEqual([planCopy.autoUndoTooLate()]);
    w.at('2027-03-29', '17:50');
    expect(texts(await w.say('undo the budget change'))[0]).toContain('back as it was');
    // Fall back (Sun 31 Oct 2027): 7 days on at 18:00 GMT is 7 x 24 hours and one more, still inside the window by the person's clock.
    const w2 = await world();
    const { plan: before } = await toFourth(w2);
    w2.edit((st) => { st.planAuto!.last!.at = londonAt('2027-10-24', '18:00').toISOString(); st.planAuto!.last!.day = '2027-10-24'; });
    w2.at('2027-10-31', '18:00');
    expect(texts(await w2.say('undo the budget change'))[0]).toContain('back as it was');
    expect(w2.s().categoryPlan).toEqual(before);
  });

  it('rework 1: an offer made after the change does not stop the undo; the targets go back exactly and the newer offer\'s bookkeeping stays', async () => {
    const w = await world();
    const { plan: before } = await toFourth(w);
    w.edit((st) => { st.categoryPlan!.suggestOfferedDay = '2026-12-07'; st.categoryPlan!.lastSuggestWeek = '2026-12-07'; });
    w.at('2026-12-07', '12:00');
    expect(texts(await w.say('undo'))[0]).toContain('back as it was');
    const plan = w.s().categoryPlan!;
    expect(plan.targets).toEqual(before.targets);
    expect(plan.spareMinor).toBe(before.spareMinor);
    expect(plan.weeklyFigure).toBe(before.weeklyFigure);
    expect(plan.suggestOfferedDay).toBe('2026-12-07');
    expect(plan.lastSuggestWeek).toBe('2026-12-07');
    expect(plan.suggestSnoozedUntil).toBe(before.suggestSnoozedUntil); // unchanged since the change: put back as it was
  });

  it('rework 1: while Food and Shopping rest after an undo, another change worth making still comes', async () => {
    const w = await world();
    const under = { ...OVER, Transport: 2000 }; // Transport well under its £32 every week but the steady week 1
    const { review } = await toFourth(w, under);
    expect(review.endsWith(`\n\n${LINE}`)).toBe(true);
    w.at('2026-12-07', '12:00');
    await w.say('undo');
    // Food keeps running over (resting: passed over); once Transport is under for 4 weeks it is lowered automatically (£12 to everything else).
    for (const k of [4, 5]) await w.week(k, under);
    const r = w.s().outbox.filter((m) => m.kind === 'weekly_review' && m.at >= londonAt('2026-12-13', '00:00').toISOString()).map((m) => m.text);
    expect(r).toHaveLength(2);
    expect(r.some((t) => t.includes('Raise') || t.includes('from Shopping to Food'))).toBe(false);
    const last = w.s().planAuto!.last!;
    expect(last.undone).toBeUndefined();
    expect(last.categories).toEqual(['Transport', EVERYTHING_ELSE]);
    expect(r.at(-1)).toContain(gbp(() => planCopy.autoChangeLine({ from: 'Transport', to: EVERYTHING_ELSE, change: last.changeMinor })));
  });

  it('a leftover offer stays the review\'s one prompt, after the change\'s line', async () => {
    const w = await world();
    const goal = () => w.edit((st) => { if (!st.goals.length) st.goals.push({ id: 'g1', name: 'Holiday', target: 100_000, saved: 0, weeklyContribution: 0, status: 'active', createdAt: w.clock.now().toISOString() }); });
    goal();
    const under = { ...OVER, Entertainment: 1000 }; // a week well under the £230: the leftover offer is due
    const { review } = await toFourth(w, under);
    expect(review).toContain(`\n\n${LINE}\n\nMove the `);
    expect(review).toMatch(/\n1 Yes\n2 Keep it$/);
    expect(w.s().flow?.type).toBe('leftover');
    expect(w.s().planAuto?.last?.changeMinor).toBe(1300);
  });
});

describe('with the switch unset, "0", "true" or " 1": every change still asks, byte-identical', () => {
  it('six weeks of reviews and the new sentences give exactly the messages of the switch unset; nothing is stored', async () => {
    const run = async (auto: string | null) => {
      const w = await world(auto);
      await toFourth(w);
      w.at('2026-12-06', '18:40');
      for (const t of ['stop changing my budget', 'you can change my budget', 'undo the budget change', 'undo']) await w.say(t);
      await w.week(4, OVER);
      await w.week(5, OVER);
      return { w, out: w.s().outbox.map((m) => `${m.kind}|${m.text}`), plan: w.s().categoryPlan };
    };
    const unset = await run(null);
    expect(unset.out.some((t) => t.includes('Raise it to £65, with £13 from Shopping?'))).toBe(true);
    expect(unset.out.some((t) => t.includes('I moved'))).toBe(false);
    expect(unset.w.s().planAuto).toBeUndefined();
    for (const v of ['0', 'true', ' 1']) {
      const other = await run(v);
      expect(other.out, v).toEqual(unset.out);
      expect(other.plan, v).toEqual(unset.plan);
      expect(other.w.s().planAuto, v).toBeUndefined();
    }
  }, 120_000);
});

// ---- run 9 task 20.1 (R1): a bare "undo" only undoes the last thing -----------------------------------------------------------------
// The router's rule (brain/lastThing.ts isLastTurn): the automatic change is "that" only while nothing from them and nothing from Stash
// came after the review that made it. Otherwise the router reads "undo" as before; naming the budget still reaches it for 7 days.

describe('run 9 task 20.1: a bare "undo" after something else leaves the automatic change alone', () => {
  const changedTargets = [['Food', 6500], ['Transport', 3200], ['Shopping', 1300], [EVERYTHING_ELSE, 12_000]];
  const targetsOf = (w: W) => w.s().categoryPlan!.targets.map((t) => [t.category, t.weeklyMinor]);
  const untouched = (w: W, out: string[]) => {
    expect(out.join(' ')).not.toContain('budget by category back');
    expect(targetsOf(w)).toEqual(changedTargets);
    expect(w.s().planAuto?.last?.undone).toBeUndefined();
    expect(w.s().planAuto?.blockedUntil).toBeUndefined(); // no category frozen
  };

  it('repro 1: an event saved, then "undo": the budget is not put back and nothing is frozen; the event stays', async () => {
    const w = await world();
    await toFourth(w);
    w.at('2026-12-07', '12:00');
    await w.say('going out for drinks on friday');
    const memories = structuredClone(w.s().memories ?? []);
    expect(memories.length).toBeGreaterThan(0);
    untouched(w, texts(await w.say('undo')));
    expect(w.s().memories ?? []).toEqual(memories);
  });

  it('repro 2: three days on, "what can i spend today", then "undo": the budget is not put back', async () => {
    const w = await world();
    await toFourth(w);
    w.at('2026-12-09', '09:00');
    await w.say('what can i spend today');
    untouched(w, texts(await w.say('undo')));
  });

  it('"undo" straight after the review still puts it back', async () => {
    const w = await world();
    const { plan: before } = await toFourth(w);
    w.at('2026-12-06', '19:00');
    expect(texts(await w.say('undo'))[0]).toContain('back as it was');
    expect(w.s().categoryPlan).toEqual(before);
  });

  it('day 5, after other texts: "undo the budget change" and "put my budget back" still name it', async () => {
    for (const named of ['undo the budget change', 'put my budget back']) {
      const w = await world();
      const { plan: before } = await toFourth(w);
      w.at('2026-12-09', '09:00');
      await w.say('what can i spend today');
      w.at('2026-12-11', '09:00');
      expect(texts(await w.say(named))[0], named).toContain('back as it was');
      expect(w.s().categoryPlan, named).toEqual(before);
    }
  });

  it('a message from Stash after the review: a bare "undo" is the router\'s', async () => {
    const w = await world();
    await toFourth(w);
    w.edit((st) => { st.outbox.push({ id: 'out_x', userId: st.profile.userId, kind: 'reply', text: 'Hi', at: londonAt('2026-12-07', '08:30').toISOString() }); });
    w.at('2026-12-07', '12:00');
    untouched(w, texts(await w.say('undo')));
  });

  it('FAIL-SAFE: a change saved without its turn (before this fix): a bare "undo" is the router\'s; the named one still works', async () => {
    const w = await world();
    const { plan: before } = await toFourth(w);
    w.edit((st) => { delete (st.planAuto!.last as { turn?: unknown }).turn; });
    w.at('2026-12-07', '12:00');
    untouched(w, texts(await w.say('undo')));
    expect(texts(await w.say('undo the budget change'))[0]).toContain('back as it was');
    expect(w.s().categoryPlan).toEqual(before);
  });
});
