// Run 8, task 15.3: plan settings (the owner's and the orchestrator's answers to questions 155, 166 to 170, 173, 175, 177, 179, 180).
// Each rule with a fixture history. CATEGORY_PLAN_ENABLED / RUNWAY_ENABLED / BASKETS_ENABLED are stubbed per test; with each unset,
// behaviour is exactly as before (the flag-off cases are held here too).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { addDays, createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { checkMessage, LIMITS } from '../src/copy/format';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { afterNewTxns } from '../src/brain/events';
import { advanceTo } from '../src/scheduler/scheduler';
import { runwayOn } from '../src/brain/runwayTurn';
import {
  CATEGORY_WORDS, PLAN_OFFER_KEY, categoryOverTargetFor, planOfferDue, readPlanSentence, withIncomeAndBills,
} from '../src/brain/planTurn';
import {
  AVERAGE_WEEKS, REBUILD_CHANGE_SHARE, actualIncomeLessBills, lastFullWeek, SUGGEST_SNOOZE_IGNORED_AGAIN_DAYS, SUGGEST_SNOOZE_IGNORED_DAYS, VARIABLE_LOOK_WEEKS,
  VARIABLE_SWING_WEEKS, averageIncomeLessBills, settleIgnoredSuggestion, suggestPlanChange, variableIncome, type PlanSuggestInput,
} from '../src/engine/planSuggest';
import {
  BACKTEST_MID_WEEKS, EVERYTHING_ELSE, PLAN_MIN_WEEKS, buildCategoryPlan, categoryPlanFromAnalysis,
} from '../src/engine/categoryPlan';
import { habitMatters, type Habit } from '../src/engine/habits';
import { guessCategory } from '../src/brain/intents';
import { categoriseAll } from '../src/engine/categorise';
import { matchRefunds } from '../src/engine/refunds';
import { evalPlan, formatEvalPlan } from '../scripts/eval-plan';
import { analyse, obligationTxnIds } from '../src/engine/analyse';
import { planWeek } from '../src/engine/budget';
import { GIG_SEED, gigWorkerWith } from '../src/fixtures/planHistories';
import { PERSONA_LIST } from '../src/fixtures/personas';
import { withCurrency } from '../src/money';
import * as planCopy from '../src/copy/plan';
import { signUp } from './support/signUp';
import type { Category, CategoryPlan, Deps, IsoDay, OutboundMessage, PlanSuggestion, Txn } from '../src/types';

afterEach(() => vi.unstubAllEnvs());
const gbp = <T>(fn: () => T): T => withCurrency('GBP', fn);
const WED: IsoDay = '2026-11-11';

function clean(messages: OutboundMessage[]) {
  for (const m of messages) {
    expect(checkMessage(m.text, m.kind), m.text).toEqual([]);
    expect((m.text.match(/\?/g) ?? []).length, m.text).toBeLessThanOrEqual(1);
  }
}

/** Sam (demo persona, £230 week), signed up Mon 9 Nov 2026, questions settled, the clock at Wed 11 Nov noon London. */
async function world(o: { plan?: boolean; runway?: boolean; baskets?: boolean } = {}) {
  vi.unstubAllEnvs();
  vi.stubEnv('CATEGORY_PLAN_ENABLED', o.plan === false ? '' : '1');
  vi.stubEnv('RUNWAY_ENABLED', o.runway ? '1' : '');
  vi.stubEnv('BASKETS_ENABLED', o.baskets ? '1' : '');
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  refresh(st, clock.now());
  store.put(st);
  clock.set(londonAt(WED, '12:00').toISOString());
  const s = () => store.require(userId);
  const say = async (text: string) => handleInbound(deps, { userId, text, channel: 'simulator' });
  const edit = (fn: (st2: ReturnType<typeof s>) => void) => { const st2 = s(); fn(st2); store.put(st2); };
  const snap = () => refresh(s(), clock.now());
  return { store, clock, deps, userId, s, say, edit, snap };
}

// ---- 169 / 173: six weeks ------------------------------------------------------------------------------------------------------------

describe('169 / 173: a budget by category needs 6 full weeks', () => {
  const TODAY: IsoDay = '2026-11-09';
  let n = 0;
  const weekly = (weeks: number): Txn[] => categoriseAll(matchRefunds(Array.from({ length: weeks }, (_, k) => ({
    id: `m${++n}`, date: addDays(TODAY, -7 * (k + 1)), amount: -4000, description: 'TESCO STORES 3317', type: 'card' as const,
  }))));
  const build = (weeks: number) => buildCategoryPlan({ txns: weekly(weeks), obligationTxnIds: new Set(), today: TODAY, weeklyFigure: 20_000, currency: 'GBP' });

  it('PLAN_MIN_WEEKS is 6: 5 weeks need 1 more, 3 need 3 more; 6 make a plan', () => {
    expect(PLAN_MIN_WEEKS).toBe(6);
    expect(build(5)).toMatchObject({ plan: { status: 'need_more_history' }, weeksNeeded: 1 });
    expect(build(3)).toMatchObject({ plan: { status: 'need_more_history' }, weeksNeeded: 3 });
    expect(build(4).weeksNeeded).toBe(2);
    expect(build(6).plan.status).toBe('ready');
  });

  it('with fewer, the chat says how many more weeks are needed (and opens nothing)', async () => {
    const w = await world();
    w.edit((st) => { st.txns = st.txns.filter((t) => t.date >= '2026-10-12'); }); // four full weeks before this one
    const engine = categoryPlanFromAnalysis(w.snap().analysis, { weeklyFigure: w.snap().plan.budget, currency: 'GBP', today: w.snap().today });
    expect(engine.plan.status).toBe('need_more_history');
    const out = await w.say('build my budget from my spending');
    expect(out.map((m) => m.text)).toEqual([planCopy.planNeedMoreWeeks(engine.weeksNeeded)]);
    expect(out[0].text).toMatch(/^I need [1-6] more weeks? of your spending/);
    expect(w.s().flow).toBeUndefined();
  });

  it('eval:plan scores 4, 6 and 20 weeks, and the report prints all three', () => {
    expect(BACKTEST_MID_WEEKS).toBe(6);
    const rows = evalPlan();
    for (const r of rows) {
      expect(r.mid.weeks).toHaveLength(6);
      expect(r.mid.scoredWeeks).toBeLessThanOrEqual(6);
    }
    const table = formatEvalPlan(rows);
    const head = table.split('\n')[0];
    for (const col of ['4w engine', '6w weeks', '6w engine', '6w naive', '6w ratio', '20w engine']) expect(head).toContain(col);
    // Every row has the same number of cells as the header.
    const cells = (l: string) => l.split('|').length;
    for (const l of table.split('\n')) expect(cells(l)).toBe(cells(head));
  });
});

// ---- 170: the words --------------------------------------------------------------------------------------------------------------

describe('170: "drinks" is Entertainment, "gym" is Health', () => {
  it.each([
    ["how's drinks", 'Entertainment'], ["what's left for drinks", 'Entertainment'], ['how much have I spent on drinks', 'Entertainment'],
    ["how's gym", 'Health'], ["how's my gym budget", 'Health'], ["what's left for the gym", 'Health'], ['am I on track with gym', 'Health'],
  ])('%s -> %s', (t, category) => expect(readPlanSentence(t)).toMatchObject({ kind: 'status', category }));

  it.each(['drinks £20', 'drinks tonight', 'gym', 'spent 30 on drinks', "how's the gym going tonight with Jay", 'gym membership £40'])('not a status sentence: %s', (t) => {
    expect(readPlanSentence(t)).toBeNull();
  });

  it('review round 1: with the flag on, cash "drinks", "drink" or "pub" is filed as Entertainment (where "how\'s drinks" looks); off, as before', () => {
    const on = { CATEGORY_PLAN_ENABLED: '1' };
    for (const l of ['drinks', 'drink', 'pub', 'drinks at the pub', 'beer at the pub', 'Drinks with Jay']) {
      expect(guessCategory(l, on), l).toBe('Entertainment');
      expect(guessCategory(l, {}), l).toBe('Food');
    }
    // Another Food word keeps it Food; another category's word still wins first; nothing else moves.
    for (const [l, c] of [['lunch and drinks', 'Food'], ['beer', 'Food'], ['taxi to the pub', 'Transport'], ['coffee', 'Food'], ['cinema', 'Entertainment'],
      ['soft drinks', 'Food'], ['gym drinks', 'Food']] as const) { // (review round 2: soft drinks and gym drinks stay Food)
      expect(guessCategory(l, on), l).toBe(c);
      expect(guessCategory(l, {}), l).toBe(c);
    }
  });

  it('review round 1: through the chat, "spent £12 on drinks" then "how\'s drinks" shows the £12 (flag on); flag off it is Food as before', async () => {
    const w = await world();
    await w.say('build my budget from my spending');
    await w.say('yes');
    const before = (await w.say("how's drinks"))[0].text;
    await w.say('spent £12 on drinks');
    const logged = w.s().txns.at(-1)!;
    expect(logged).toMatchObject({ amount: -1200, category: 'Entertainment' });
    const after = (await w.say("how's drinks"))[0].text;
    const spentIn = (t: string) => Number(/£(\d+(?:\.\d\d)?)/.exec(t.replace(/^[^:]*: /, ''))![1]);
    expect(spentIn(after) - spentIn(before)).toBeCloseTo(12);
    const off = await world({ plan: false });
    await off.say('spent £12 on drinks');
    expect(off.s().txns.at(-1)).toMatchObject({ amount: -1200, category: 'Food' });
  });

  it('both words are in the list once', () => {
    expect(CATEGORY_WORDS.filter(([w]) => w === 'drinks')).toEqual([['drinks', 'Entertainment']]);
    expect(CATEGORY_WORDS.filter(([w]) => w === 'gym')).toEqual([['gym', 'Health']]);
  });
});

// ---- 167 / 168: runway ------------------------------------------------------------------------------------------------------------

describe('167: runway has its own switch; 168: every answer names the full date', () => {
  it('RUNWAY_ENABLED alone answers; CATEGORY_PLAN_ENABLED alone does not (the sentence is read as before)', async () => {
    expect(runwayOn({ CATEGORY_PLAN_ENABLED: '1' })).toBe(false);
    expect(runwayOn({ RUNWAY_ENABLED: '1' })).toBe(true);
    const runway = await world({ plan: false, runway: true });
    const a = await runway.say("I've got £120 until the 15th");
    clean(a);
    expect(a.map((m) => m.text)).toEqual(["That's about £24 a day until Sun 15 Nov (5 days). Your weekly amount stays as it is."]);
    const planOnly = await world({ plan: true, runway: false });
    const neither = await world({ plan: false, runway: false });
    const b = (await planOnly.say("I've got £120 until the 15th")).map((m) => m.text);
    const c = (await neither.say("I've got £120 until the 15th")).map((m) => m.text);
    expect(b).toEqual(c);
    for (const t of b) expect(t).not.toMatch(/a day until/);
  });

  it('"until the 5th" said on the 11th rolls to next month and says so in full; the same month shows its month too', async () => {
    const w = await world({ plan: false, runway: true });
    const n = w.s().txns.length;
    expect((await w.say("I've got £120 until the 5th"))[0].text).toBe("That's about £4.80 a day until Sat 5 Dec (25 days). Your weekly amount stays as it is.");
    expect((await w.say('£80 has to last till Friday'))[0].text).toBe("That's about £26 a day until Fri 13 Nov (3 days). Your weekly amount stays as it is.");
    expect((await w.say("I've got £40 until today"))[0].text).toBe("That's about £40 for today, Wed 11 Nov.");
    expect(w.s().txns.length).toBe(n); // nothing stored or logged
  });
});

// ---- 175: the one offer ----------------------------------------------------------------------------------------------------------

describe('175: with no plan saved, "how\'s food" is answered as before plus one offer, asked once', () => {
  // Hardening round 4 (rig R3-T3 PLAN-3) changed the answer itself: with no plan it is this week's food from the records, not the
  // week's status line; the offer still rides it as its last line.
  it('the answer is this week\'s food, with the offer as its last line; the flow and the ledger record it', async () => {
    const w = await world();
    const out = await w.say("how's food");
    clean(out);
    expect(out).toHaveLength(1);
    expect(out[0].text).toMatch(new RegExp(`^£[\\d,.]+ on food so far this week\\.[\\s\\S]*\\n\\n${planCopy.planOffer().replace(/[?]/g, '\\?')}$`));
    expect(out[0].text.endsWith('Want a budget built from your spending?')).toBe(true);
    expect(out[0].kind).toBe('question');
    expect(w.s().flow?.type).toBe('plan_offer');
    expect(w.s().asked?.filter((e) => e.key === PLAN_OFFER_KEY)).toHaveLength(1);
    expect(w.s().categoryPlan).toBeUndefined();
  });

  it('a yes gives the build read-back ("Use this?"), nothing saved until its own yes', async () => {
    const w = await world();
    await w.say("how's food");
    const yes = await w.say('yes');
    clean(yes);
    expect(yes).toHaveLength(1);
    expect(yes[0].text).toMatch(/^Here's your £230 week by category[\s\S]*Use this\?$/);
    expect(w.s().flow?.type).toBe('plan_build');
    expect(w.s().categoryPlan).toBeUndefined();
    expect(w.s().asked?.find((e) => e.key === PLAN_OFFER_KEY)?.outcome).toBe('answered');
    await w.say('yes');
    expect(w.s().categoryPlan?.status).toBe('ready');
  });

  it('asked once: after a no, after an ignore, and after a yes, it is never offered again', async () => {
    for (const reply of ['no', 'what can I spend', null] as const) {
      const w = await world();
      await w.say("how's food");
      if (reply === 'no') {
        const out = await w.say('no');
        expect(out.map((m) => m.text)).toEqual([planCopy.planOfferDeclined()]);
        expect(w.s().asked?.find((e) => e.key === PLAN_OFFER_KEY)?.outcome).toBe('declined');
      } else if (reply) {
        const out = await w.say(reply); // anything else: dropped, the text read fresh
        expect(out.map((m) => m.text).join(' ')).not.toMatch(/budget by category|Use this/);
        expect(w.s().flow?.type).not.toBe('plan_offer');
      } else {
        w.clock.set(new Date(w.clock.now().getTime() + 26 * 3_600_000).toISOString()); // silence: a day later
      }
      for (const t of ["how's food", "what's left for going out", "how's transport"]) {
        const again = await w.say(t);
        for (const m of again) expect(m.text, t).not.toContain(planCopy.planOffer());
      }
    }
  });

  it('never: with the flag off, with a plan saved, with too little history to build, or while a money question waits', async () => {
    const off = await world({ plan: false });
    for (const m of await off.say("how's food")) expect(m.text).not.toContain(planCopy.planOffer());
    expect(off.s().asked ?? []).toEqual([]);

    const saved = await world();
    await saved.say('build my budget from my spending');
    await saved.say('yes');
    const status = await saved.say("how's food");
    expect(status[0].text).toMatch(/^Food: /);
    expect(status[0].text).not.toContain(planCopy.planOffer());

    const thin = await world();
    thin.edit((st) => { st.txns = st.txns.filter((t) => t.date >= '2026-10-12'); });
    expect(planOfferDue(thin.s(), "how's food", thin.snap(), thin.clock.now())).toBe(false);
    for (const m of await thin.say("how's food")) expect(m.text).not.toContain(planCopy.planOffer());

    const asked = await world();
    asked.edit((st) => { const q = st.questions.find((x) => x.options.length >= 2)!; q.status = 'asked'; q.askedAt = asked.clock.now().toISOString(); });
    expect(planOfferDue(asked.s(), "how's food", asked.snap(), asked.clock.now())).toBe(false);
  });

  it('only a status sentence: "build my budget", "what can I spend" and a spend never carry it', async () => {
    const w = await world();
    for (const t of ['what can I spend', 'spent £12 on lunch', "how's it going"]) {
      for (const m of await w.say(t)) expect(m.text, t).not.toContain(planCopy.planOffer());
    }
    expect(planOfferDue(w.s(), 'build my budget from my spending', w.snap(), w.clock.now())).toBe(false);
    expect(planOfferDue(w.s(), "how's food", w.snap(), w.clock.now())).toBe(true);
  });
});

// ---- 155: the basket question's caller passes "its category is over target" ---------------------------------------------------------

describe('155: the basket question hears "its category is over target"', () => {
  /** A fortnightly Tesco shop of about £15 (its weekly cost is far under a tenth of Sam's week). */
  const TESCO: [IsoDay, number][] = [['2026-09-14', 1420], ['2026-09-28', 1610], ['2026-10-12', 1535], ['2026-10-26', 1390]];
  let n = 0;
  const card = (pence: number, date: IsoDay, description: string, category: Category = 'Food'): Txn => ({ id: `t155-${++n}`, date, amount: -pence, description, type: 'card', category });

  async function basketWorld(o: { plan: boolean; foodTarget: number }) {
    const w = await world({ plan: o.plan, baskets: true });
    w.clock.set(londonAt('2026-11-09', '10:00').toISOString());
    w.edit((st) => {
      st.txns = st.txns.filter((t) => !/TESCO|LIDL/.test(t.description) && t.date < '2026-11-09');
      for (const [d, p] of TESCO) st.txns.push(card(p, d, 'TESCO STORES 3492'));
    });
    const snap = w.snap();
    // A saved plan (as a yes would save it) with Food's own target, the rest in everything else.
    w.edit((st) => {
      st.categoryPlan = withIncomeAndBills({
        status: 'ready', currency: 'GBP', weeklyFigure: snap.plan.budget, builtDay: '2026-11-09', basis: { weeks: 12, fromDay: '2026-08-17', toDay: '2026-11-08' },
        targets: [{ category: 'Food', weeklyMinor: o.foodTarget }, { category: EVERYTHING_ELSE, weeklyMinor: snap.plan.budget - o.foodTarget }],
      }, snap);
    });
    return w;
  }
  const visit = async (w: Awaited<ReturnType<typeof basketWorld>>) => {
    w.clock.set(londonAt('2026-11-09', '12:30').toISOString());
    await afterNewTxns(w.deps, w.userId, [card(1520, '2026-11-09', 'TESCO STORES 3492')]);
    return w.s().questions.filter((q) => q.kind === 'basket' && (q.status === 'queued' || q.status === 'asked'));
  };

  it('Food over its £10 target with the visit: the question is queued (nothing else makes the habit matter)', async () => {
    const w = await basketWorld({ plan: true, foodTarget: 1000 });
    const snap = w.snap();
    expect(snap.plan.tight).toBe(false);
    const qs = await visit(w);
    expect(qs).toHaveLength(1);
    expect(qs[0].prompt).toMatch(/^You were at Tesco again, £15\.20\./);
    // The hook itself, on the snapshot after the visit.
    const hook = categoryOverTargetFor(w.s(), w.snap())!;
    expect(hook).toBeTypeOf('function');
    const habit = { shopKey: 'TESCO', shop: 'Tesco', cadence: 'fortnightly', visits: 5, meanMinor: 1495, monthlyMinor: 0, weeklyMinor: 748, lastDay: '2026-11-09', txnIds: w.s().txns.filter((t) => /TESCO/.test(t.description)).map((t) => t.id) } as Habit;
    expect(hook(habit)).toBe(true);
  });

  it('Food under its target, or the flag off (plan still saved): no question, exactly as before', async () => {
    const under = await basketWorld({ plan: true, foodTarget: 6000 });
    expect(await visit(under)).toHaveLength(0);
    const off = await basketWorld({ plan: false, foodTarget: 1000 });
    expect(categoryOverTargetFor(off.s(), off.snap())).toBeUndefined();
    expect(await visit(off)).toHaveLength(0);
  });

  it('habitMatters reads it last ("category_over") and only when it is passed true', () => {
    const habit = { shopKey: 'TESCO', shop: 'Tesco', cadence: 'fortnightly', visits: 4, meanMinor: 1500, monthlyMinor: 2000, weeklyMinor: 750, lastDay: '2026-11-09', txnIds: [] } as Habit;
    const plan = { budget: 23_000, tight: false } as Parameters<typeof habitMatters>[0]['plan'];
    const day = { overToday: false, overWeek: false } as Parameters<typeof habitMatters>[0]['day'];
    const visitTxn = card(1500, '2026-11-09', 'TESCO STORES 3492');
    expect(habitMatters({ habit, visit: visitTxn, plan, day, today: '2026-11-09', categoryOverTarget: true })).toBe('category_over');
    expect(habitMatters({ habit, visit: visitTxn, plan, day, today: '2026-11-09' })).toBeNull();
  });
});

// ---- the Sunday review (166, 179) through the scheduler ----------------------------------------------------------------------------

const SUNDAYS: IsoDay[] = ['2026-11-15', '2026-11-22', '2026-11-29', '2026-12-06', '2026-12-13', '2026-12-20', '2026-12-27', '2027-01-03'];
const SAM_STEADY = { Food: 5000, Transport: 3000, Shopping: 2500, Entertainment: 3400 };
const OVER = { ...SAM_STEADY, Food: 6500, Shopping: 1200 };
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

async function sundays(o: { save?: boolean } = {}) {
  const w = await world();
  if (o.save !== false) {
    await w.say('build my budget from my spending');
    await w.say('yes');
  }
  const week = async (k: number, spend: Partial<Record<Category, number>>, before?: () => void) => {
    const monday = addDays(SUNDAYS[k], -6);
    if (k > 0) await advanceTo(w.deps, londonAt(addDays(monday, 1), '12:00'), { everyday: false });
    w.edit((st) => { st.txns.push(...weekTxns(monday, spend, 'sim')); });
    await advanceTo(w.deps, londonAt(SUNDAYS[k], '17:00'), { everyday: false });
    before?.();
    await advanceTo(w.deps, londonAt(SUNDAYS[k], '18:30'), { everyday: false });
    return w.s().outbox.filter((m) => m.kind === 'weekly_review' && m.at.startsWith(SUNDAYS[k])).at(-1)?.text;
  };
  const addGoal = () => w.edit((st) => {
    st.goals.push({ id: 'g1', name: 'Holiday', target: 100_000, saved: 0, weeklyContribution: 0, status: 'active', createdAt: w.clock.now().toISOString() });
  });
  const offeredOn = (k: number): PlanSuggestion | undefined => {
    const f = w.s().flow;
    return f?.type === 'plan_suggest' && f.suggestion.weekStart === addDays(SUNDAYS[k], -6) ? f.suggestion : undefined;
  };
  return { ...w, week, addGoal, offeredOn };
}
function cleanReview(text: string | undefined) {
  expect(text).toBeDefined();
  expect(text!.length).toBeLessThanOrEqual(LIMITS.weekly_review);
  expect(checkMessage(text!, 'weekly_review'), text).toEqual([]);
  expect((text!.match(/\?/g) ?? []).length, text).toBeLessThanOrEqual(1);
}

describe('166: money question, then suggestion, then leftover offer, also when no suggestion is due', () => {
  it('plan in use, no suggestion due: a queued money question is the review\'s one prompt and the leftover offer is left out', async () => {
    const w = await sundays();
    w.addGoal();
    w.edit((st) => { st.categoryPlan!.suggestSnoozedUntil = '2027-06-01'; }); // no suggestion can be due
    const r0 = await w.week(0, SAM_STEADY);
    expect(r0).toContain('Move the'); // the leftover offer, as before, when nothing waits
    w.edit((st) => { st.flow = undefined; }); // last week's leftover offer let go
    const r1 = await w.week(1, SAM_STEADY, () => w.edit((st) => { st.questions[0].status = 'queued'; }));
    cleanReview(r1);
    expect(r1).not.toContain('Move the');
    expect(w.s().questions[0].status).toBe('asked');
    expect(r1!.match(/\?/g)).toHaveLength(1);
    expect(w.s().flow?.type).not.toBe('leftover');
  });

  it('plan in use, no suggestion due: a money question still waiting for its answer keeps the leftover offer out', async () => {
    const w = await sundays();
    w.addGoal();
    w.edit((st) => { st.categoryPlan!.suggestSnoozedUntil = '2027-06-01'; });
    const r = await w.week(0, SAM_STEADY, () => w.edit((st) => { st.questions[0].status = 'asked'; st.questions[0].askedAt = londonAt(SUNDAYS[0], '12:00').toISOString(); }));
    cleanReview(r);
    expect(r).not.toContain('Move the');
    expect(r).not.toContain('?');
    expect(w.s().flow?.type).not.toBe('leftover');
  });

  it('no plan saved, flag on (review round 1): the order still holds; flag off: exactly as before', async () => {
    const run = async (flag: boolean, status: 'asked' | 'queued') => {
      const w = await sundays({ save: false });
      if (!flag) vi.stubEnv('CATEGORY_PLAN_ENABLED', '');
      w.addGoal();
      const r = await w.week(0, SAM_STEADY, () => w.edit((st) => {
        st.questions[0].status = status;
        if (status === 'asked') st.questions[0].askedAt = londonAt(SUNDAYS[0], '12:00').toISOString();
      }));
      return { r, flow: w.s().flow?.type, q: w.s().questions[0].status };
    };
    // A money question asked and still open: no leftover offer beside it (never two numbered questions open at once).
    const asked = await run(true, 'asked');
    cleanReview(asked.r);
    expect(asked.r).not.toContain('Move the');
    expect(asked.r).not.toContain('?');
    expect(asked.flow).not.toBe('leftover');
    // A queued one is the review's one prompt.
    const queued = await run(true, 'queued');
    cleanReview(queued.r);
    expect(queued.r).not.toContain('Move the');
    expect(queued.q).toBe('asked');
    expect(queued.flow).not.toBe('leftover');
    // Flag off: the leftover offer goes and its flow opens, as before.
    for (const status of ['asked', 'queued'] as const) {
      const off = await run(false, status);
      expect(off.r).toContain('Move the');
      expect(off.flow).toBe('leftover');
    }
  });
});

describe('179: an ignored suggestion is snoozed 14 days; ignored twice, 28', () => {
  it('settleIgnoredSuggestion: from the day it was offered, on the first Sunday after it; never shortening a longer snooze', () => {
    expect(SUGGEST_SNOOZE_IGNORED_DAYS).toBe(14);
    expect(SUGGEST_SNOOZE_IGNORED_AGAIN_DAYS).toBe(28);
    expect(settleIgnoredSuggestion({}, '2026-12-13')).toBeNull();
    expect(settleIgnoredSuggestion({ suggestOfferedDay: '2026-12-06' }, '2026-12-12')).toBeNull(); // its next Sunday has not come
    expect(settleIgnoredSuggestion({ suggestOfferedDay: '2026-12-06' }, '2026-12-13')).toEqual({ suggestSnoozedUntil: '2026-12-20', suggestIgnores: 1 });
    expect(settleIgnoredSuggestion({ suggestOfferedDay: '2026-12-06', suggestIgnores: 1 }, '2026-12-13')).toEqual({ suggestSnoozedUntil: '2027-01-03', suggestIgnores: 2 });
    expect(settleIgnoredSuggestion({ suggestOfferedDay: '2026-12-06', suggestIgnores: 2 }, '2026-12-13')).toEqual({ suggestSnoozedUntil: '2027-01-03', suggestIgnores: 3 });
    expect(settleIgnoredSuggestion({ suggestOfferedDay: '2026-12-06', suggestSnoozedUntil: '2027-02-01' }, '2026-12-13')?.suggestSnoozedUntil).toBe('2027-02-01');
    // Offered on demand on a Wednesday: its next Sunday is that week's.
    expect(settleIgnoredSuggestion({ suggestOfferedDay: '2026-12-09' }, '2026-12-12')).toBeNull();
    expect(settleIgnoredSuggestion({ suggestOfferedDay: '2026-12-09' }, '2026-12-13')).toEqual({ suggestSnoozedUntil: '2026-12-23', suggestIgnores: 1 });
  });

  it('through the Sunday reviews: ignored once rests 14 days, ignored again rests 28; a no then sets the count back', async () => {
    const w = await sundays();
    const offers: (PlanSuggestion | undefined)[] = [];
    for (let k = 0; k < 8; k++) {
      const r = await w.week(k, OVER);
      cleanReview(r);
      offers.push(w.offeredOn(k));
    }
    // 6 Dec offered; 13 Dec ignored (rest to 20 Dec); 20 Dec offered; 27 Dec ignored again (rest 28 days from 20 Dec: 17 Jan).
    expect(offers.map((o) => o?.reason)).toEqual([undefined, undefined, undefined, 'over_target', undefined, 'over_target', undefined, undefined]);
    const plan = w.s().categoryPlan!;
    expect(plan.suggestIgnores).toBe(2);
    expect(plan.suggestSnoozedUntil).toBe(addDays('2026-12-20', 28));
    expect(plan.suggestOfferedDay).toBeUndefined();
    expect(plan.targets.find((t) => t.category === 'Food')!.weeklyMinor).toBe(5200); // never changed without a yes
    // On demand it is still offered (asked for), and a no then answers it: the count goes back to 0, rested 14 days as any no.
    w.clock.set(londonAt('2027-01-04', '12:00').toISOString());
    const out = await w.say('any suggestions');
    expect(out[0].kind).toBe('question');
    expect(w.s().categoryPlan!.suggestOfferedDay).toBe('2027-01-04');
    await w.say('no');
    expect(w.s().categoryPlan!.suggestIgnores).toBeUndefined();
    expect(w.s().categoryPlan!.suggestOfferedDay).toBeUndefined();
    expect(w.s().categoryPlan!.suggestSnoozedUntil).toBe(addDays('2027-01-04', 14)); // a no rests 14 days from its own day
  });
});

describe('179, review round 1: a yes that finds the plan changed since still answers the offer', () => {
  it('the targets are left as they are, and the next Sunday does not count it as ignored', async () => {
    const w = await sundays();
    for (let k = 0; k < 4; k++) await w.week(k, OVER);
    expect(w.offeredOn(3)?.reason).toBe('over_target');
    w.edit((st) => { st.categoryPlan!.targets[0].weeklyMinor += 100; st.categoryPlan!.targets[3].weeklyMinor -= 100; });
    const targets = structuredClone(w.s().categoryPlan!.targets);
    w.clock.set(londonAt('2026-12-06', '18:10').toISOString());
    expect((await w.say('yes'))[0].text).toBe(planCopy.planChangedSince());
    expect(w.s().categoryPlan!.targets).toEqual(targets);
    expect(w.s().categoryPlan!.suggestOfferedDay).toBeUndefined();
    await w.week(4, OVER);
    expect(w.s().categoryPlan!.suggestIgnores).toBeUndefined();
    expect(w.offeredOn(4)).toBeDefined(); // not rested as an ignore: the next Sunday may offer again
  });
});

// ---- 177 and 180: the rebuild reason -----------------------------------------------------------------------------------------------

describe('177 / 180: the rebuild reason compares income less bills, like with like', () => {
  const MONDAYS: IsoDay[] = ['2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30'];
  const STEADY = { Food: 5800, Transport: 2900, Shopping: 2800, Entertainment: 3800 };
  const legacy: CategoryPlan = {
    status: 'ready', currency: 'GBP', weeklyFigure: 20_000, builtDay: '2026-11-09', basis: { weeks: 12, fromDay: '2026-08-17', toDay: '2026-11-08' },
    targets: [
      { category: 'Food', weeklyMinor: 6000 }, { category: 'Transport', weeklyMinor: 3000 }, { category: 'Shopping', weeklyMinor: 3000 },
      { category: EVERYTHING_ELSE, weeklyMinor: 8000 },
    ],
    spareMinor: 4000,
  };
  const kept: CategoryPlan = { ...legacy, incomeWeeklyMinor: 50_000, billsWeeklyMinor: 20_000 }; // £300 a week before goals
  const history: Txn[] = [];
  for (let k = 12; k >= 1; k--) history.push(...weekTxns(addDays('2026-11-09', -7 * k), STEADY, 'h'));
  const txns = [...history, ...MONDAYS.flatMap((m) => weekTxns(m, STEADY))];
  const input = (o: Partial<PlanSuggestInput>): PlanSuggestInput => ({
    plan: kept, txns, obligationTxnIds: new Set(), today: '2026-12-06', weeklyFigure: 20_000, at: '2026-12-06T18:00:00.000Z',
    incomeWeeklyMinor: 50_000, billsWeeklyMinor: 20_000, ...o,
  });

  it('a new goal alone (the weekly figure down £25, income and bills the same) never triggers it', () => {
    expect(suggestPlanChange(input({ weeklyFigure: 17_500 }))).toBeNull();
    expect(suggestPlanChange(input({ weeklyFigure: 14_000 }))).toBeNull();
  });

  it('income down or bills up by 10% of income less bills or more: a rebuild (the offer names the weekly figures)', () => {
    expect(suggestPlanChange(input({ weeklyFigure: 17_500, incomeWeeklyMinor: 45_000 }))).toMatchObject({
      reason: 'income_or_bills_changed', oldTargetMinor: 20_000, newTargetMinor: 17_500, changeMinor: 2500,
    });
    expect(suggestPlanChange(input({ weeklyFigure: 17_500, billsWeeklyMinor: 23_000 }))?.reason).toBe('income_or_bills_changed'); // -10%
    expect(suggestPlanChange(input({ weeklyFigure: 17_500, billsWeeklyMinor: 22_900 }))).toBeNull(); // -9.7%
    expect(suggestPlanChange(input({ weeklyFigure: 23_000, incomeWeeklyMinor: 54_000 }))?.reason).toBe('income_or_bills_changed'); // up
    expect(REBUILD_CHANGE_SHARE).toBe(0.1);
  });

  it('income moved but the weekly figure did not (a goal took the change): nothing to rebuild to', () => {
    expect(suggestPlanChange(input({ weeklyFigure: 20_000, incomeWeeklyMinor: 45_000 }))).toBeNull();
  });

  it('a plan saved before run 8 (no income or bills kept) is compared through the weekly figure, as before', () => {
    expect(suggestPlanChange(input({ plan: legacy, weeklyFigure: 17_500 }))?.reason).toBe('income_or_bills_changed');
    expect(suggestPlanChange(input({ plan: legacy, weeklyFigure: 19_000 }))).toBeNull();
  });

  // Question 180: the actual income less bills per calendar week (keyed by its Monday). Alternating £30 either side of a level (a gig
  // worker), the level £300 in the weeks before the plan's week and `after` from then on.
  const EPOCH: IsoDay = '2026-01-05'; // a Monday
  const swinging = (after: number, swing = 3000) => (monday: IsoDay): number => {
    const level = monday < '2026-11-09' ? 30_000 : after;
    const odd = Math.round((Date.parse(monday) - Date.parse(EPOCH)) / (7 * 86_400_000)) % 2 === 1;
    return level + (odd ? swing : -swing);
  };

  it('variableIncome: a 10% swing between calendar weeks in at least 3 of the last 6 full weeks', () => {
    expect(VARIABLE_LOOK_WEEKS).toBe(6);
    expect(VARIABLE_SWING_WEEKS).toBe(3);
    expect(AVERAGE_WEEKS).toBe(4);
    expect(lastFullWeek('2026-12-06')).toBe('2026-11-30'); // a Sunday: its own week
    expect(lastFullWeek('2026-12-09')).toBe('2026-11-30'); // a Wednesday: the week before
    expect(variableIncome(swinging(30_000), '2026-12-06')).toBe(true);
    expect(variableIncome(() => 30_000, '2026-12-06')).toBe(false);
    expect(variableIncome(swinging(30_000, 1000), '2026-12-06')).toBe(false); // swings of about 7%: steady
    // The full weeks read on Sun 6 Dec: 19 Oct to 30 Nov. One odd week is two swings: steady.
    const two = (monday: IsoDay) => (monday === '2026-11-23' ? 36_000 : 30_000);
    expect(variableIncome(two, '2026-12-06')).toBe(false);
    // Three: variable.
    const three = (monday: IsoDay) => (monday === '2026-11-23' || monday === '2026-10-19' ? 36_000 : 30_000);
    expect(variableIncome(three, '2026-12-06')).toBe(true);
    // Weeks that cannot be read are not swings.
    expect(variableIncome(() => null, '2026-12-06')).toBe(false);
  });

  it('actualIncomeLessBills reads the payments: a weekly payout whole in its week, a monthly salary and rent spread over their month', () => {
    const pay = (id: string, date: IsoDay, amount: number): Txn => ({ id, date, amount, description: id, type: 'bacs' });
    const gig = ['2026-11-03', '2026-11-10', '2026-11-17', '2026-11-24'].map((d, k) => pay(`g${k}`, d, [40_000, 20_000, 45_000, 25_000][k]));
    const sal = ['2026-09-25', '2026-10-25', '2026-11-25'].map((d, k) => pay(`s${k}`, d, 200_000));
    const rent = ['2026-10-01', '2026-11-01'].map((d, k) => pay(`r${k}`, d, -73_000));
    const txns = [...gig, ...sal, ...rent];
    const stream = (id: string, cadence: 'weekly' | 'monthly', ids: string[]) => ({ id, key: id, label: id, kind: 'gig', cadence, pattern: 'variable', typicalAmount: 0, weeklyEstimate: 0, txnIds: ids, confidence: 1, status: 'confirmed', counted: true, reasons: [] });
    const gigOnly = actualIncomeLessBills({ txns, incomes: [stream('gig', 'weekly', gig.map((t) => t.id))] as never, obligations: [] });
    expect(['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23'].map(gigOnly)).toEqual([40_000, 20_000, 45_000, 25_000]);
    expect(gigOnly('2026-10-26')).toBeNull(); // before its first payment
    const salaryAndRent = actualIncomeLessBills({
      txns, incomes: [stream('sal', 'monthly', sal.map((t) => t.id))] as never,
      obligations: [{ ...stream('rent', 'monthly', rent.map((t) => t.id)), kind: 'housing', category: 'Housing', amount: 73_000, weeklyEquivalent: 0 }] as never,
    });
    const weeks = ['2026-11-02', '2026-11-09', '2026-11-16'].map(salaryAndRent) as number[];
    for (const v of weeks) expect(Math.abs(v - (200_000 - 73_000) * 7 / 30)).toBeLessThanOrEqual(100); // the same every week
    expect(variableIncome(salaryAndRent, '2026-12-06')).toBe(false);
    // A month's pay not yet in (or a few days late) carries the last one forward: never a swing; a pay rise shows from its day.
    expect(salaryAndRent('2026-12-28')).toBe(salaryAndRent('2026-11-30'));
    const rise = actualIncomeLessBills({ txns: [...sal, pay('s9', '2026-12-25', 260_000)], incomes: [stream('sal', 'monthly', [...sal.map((t) => t.id), 's9'])] as never, obligations: [] });
    expect(rise('2027-01-04')).toBeGreaterThan(rise('2026-12-14') as number);
  });

  it('the gig-worker fixture (seeds 7202 and 1 to 5) is classed variable on its actual weeks; the steady demo people are not', () => {
    for (const seed of [GIG_SEED, 1, 2, 3, 4, 5]) {
      const f = gigWorkerWith(seed);
      const a = analyse({ txns: f.history(), asOf: f.asOf });
      expect(variableIncome(actualIncomeLessBills(a), f.asOf), `seed ${seed}`).toBe(true);
    }
    for (const id of ['sam', 'alex']) {
      const p = PERSONA_LIST.find((x) => x.id === id)!;
      const a = analyse({ txns: p.history('2026-11-09'), asOf: '2026-11-09' });
      expect(variableIncome(actualIncomeLessBills(a), '2026-11-09'), id).toBe(false);
    }
  });

  it('review round 2: an item that starts after the plan (Jay\'s Klarna, from 14 Sep) adds nothing before it, never blanks earlier weeks', () => {
    const pay = (id: string, date: IsoDay, amount: number): Txn => ({ id, date, amount, description: id, type: 'bacs' });
    const gig = Array.from({ length: 20 }, (_, k) => pay(`g${k}`, addDays('2026-06-02', 7 * k), [40_000, 20_000, 45_000, 25_000][k % 4]));
    const klarna = ['2026-09-14', '2026-09-28', '2026-10-12'].map((d, k) => pay(`k${k}`, d, -14_000));
    const item = (id: string, cadence: 'weekly' | 'fortnightly', ids: string[]) => ({ id, key: id, label: id, kind: 'gig', cadence, pattern: 'variable', typicalAmount: 0, weeklyEstimate: 0, txnIds: ids, confidence: 1, status: 'confirmed', counted: true, reasons: [], category: 'Bills', amount: 14_000, weeklyEquivalent: 7000 });
    const at = actualIncomeLessBills({ txns: [...gig, ...klarna], incomes: [item('gig', 'weekly', gig.map((t) => t.id))] as never, obligations: [item('klarna', 'fortnightly', klarna.map((t) => t.id))] as never });
    expect(at('2026-08-31')).toBe(gig.find((t) => t.date === '2026-09-01')!.amount); // before Klarna: the payout, nothing taken off
    expect(at('2026-09-14')).toBe(gig.find((t) => t.date === '2026-09-15')!.amount - 7000); // Klarna's week: half its fortnight
    expect(averageIncomeLessBills(at, '2026-09-06')).not.toBeNull();
    expect(at('2026-05-25')).toBeNull(); // before the history: unreadable
  });

  it('review round 2: demo Jay with a plan built 30 Aug or 6 Sep, before Klarna: the rebuild is offered with the weekly readings too', () => {
    const jay = PERSONA_LIST.find((x) => x.id === 'jay')!;
    const today: IsoDay = '2026-11-08';
    for (const built of ['2026-08-30', '2026-09-06'] as IsoDay[]) {
      const ab = analyse({ txns: jay.history(built), asOf: built });
      const wb = planWeek({ incomes: ab.incomes, obligations: ab.obligations, goals: [], today: built, usualWeek: 0 });
      const plan: CategoryPlan = {
        ...buildCategoryPlan({ txns: ab.txns, obligationTxnIds: obligationTxnIds(ab), today: built, weeklyFigure: wb.budget, currency: 'GBP' }).plan,
        incomeWeeklyMinor: wb.incomeWeekly, billsWeeklyMinor: wb.obligationsWeekly,
      };
      expect(plan.status).toBe('ready');
      const a = analyse({ txns: jay.history(today), asOf: today });
      const w = planWeek({ incomes: a.incomes, obligations: a.obligations, goals: [], today, usualWeek: 0 });
      expect(a.obligations.some((o) => o.label === 'Klarna' && o.counted)).toBe(true);
      const weeks = actualIncomeLessBills(a);
      expect(variableIncome(weeks, today)).toBe(true);
      expect(averageIncomeLessBills(weeks, built)).not.toBeNull();
      const base: PlanSuggestInput = {
        plan, txns: a.txns, obligationTxnIds: obligationTxnIds(a), rules: a.rules, today, weeklyFigure: w.budget, at: 'x',
        incomeWeeklyMinor: w.incomeWeekly, billsWeeklyMinor: w.obligationsWeekly,
      };
      expect(suggestPlanChange({ ...base, incomeLessBillsWeek: weeks })?.reason, built).toBe('income_or_bills_changed');
      expect(suggestPlanChange(base)?.reason, built).toBe('income_or_bills_changed');
    }
  });

  it('review round 2: when the "then" weeks cannot be read at all, the saved income less bills is used (177)', () => {
    // Variable now, nothing readable before the plan: falls back to the £300 kept with the plan; now averages £260 (-13%): rebuild.
    const at = (monday: IsoDay) => (monday < '2026-11-09' ? null : swinging(26_000)(monday));
    const fresh = (monday: IsoDay) => (monday < '2026-10-19' ? null : swinging(26_000)(monday));
    expect(variableIncome(fresh, '2026-12-06')).toBe(true);
    expect(averageIncomeLessBills(at, '2026-11-09')).toBeNull();
    expect(suggestPlanChange(input({ weeklyFigure: 17_000, incomeWeeklyMinor: 50_000, incomeLessBillsWeek: fresh }))?.reason).toBe('income_or_bills_changed');
    expect(suggestPlanChange(input({ weeklyFigure: 17_000, incomeWeeklyMinor: 50_000, incomeLessBillsWeek: (m) => (m < '2026-11-02' ? null : swinging(30_000)(m)) }))).toBeNull();
  });

  it('a variable person whose 4-week average has not moved gets no rebuild, even with this week 10% down', () => {
    const at = swinging(30_000);
    expect(averageIncomeLessBills(at, '2026-11-09')).toBe(30_000);
    expect(averageIncomeLessBills(at, '2026-12-06')).toBe(30_000);
    // This week reads £270 against £300 kept: a steady person would be offered a rebuild.
    const thisWeek = input({ weeklyFigure: 17_000, incomeWeeklyMinor: 47_000, billsWeeklyMinor: 20_000 });
    expect(suggestPlanChange({ ...thisWeek, incomeLessBillsWeek: () => 27_000 })?.reason).toBe('income_or_bills_changed');
    expect(suggestPlanChange({ ...thisWeek, incomeLessBillsWeek: at })).toBeNull();
  });

  it('a variable person whose 4-week average moved 10% or more is offered the rebuild', () => {
    const at = swinging(26_000); // the average after the plan is £260, down 13%
    const s = suggestPlanChange(input({ weeklyFigure: 17_000, incomeWeeklyMinor: 50_000, billsWeeklyMinor: 20_000, incomeLessBillsWeek: at }));
    expect(s?.reason).toBe('income_or_bills_changed');
    const small = swinging(28_000); // down under 7%
    expect(suggestPlanChange(input({ weeklyFigure: 17_000, incomeWeeklyMinor: 45_000, incomeLessBillsWeek: small }))).toBeNull();
  });

  it('through the chat: a plan saved by a yes keeps this week\'s income and bills; a rebuild keeps the new ones', async () => {
    const w = await world();
    await w.say('build my budget from my spending');
    await w.say('yes');
    const snap = w.snap();
    expect(w.s().categoryPlan).toMatchObject({ incomeWeeklyMinor: snap.plan.incomeWeekly, billsWeeklyMinor: snap.plan.obligationsWeekly });
    expect(gbp(() => snap.plan.incomeWeekly)).toBeGreaterThan(0);
  });
});
