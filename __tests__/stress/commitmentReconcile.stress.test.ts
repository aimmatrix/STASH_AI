/**
 * __tests__/stress/commitmentReconcile.stress.test.ts
 *
 * Stress tests for the commitment inventory and the budget's commitment planning:
 *   lib/commitmentInventory.ts   reconcileCommitments, subscriptionCommitments,
 *                                allocatePotFunding, commitmentOccurrences,
 *                                normalizeCadence, commitmentKey
 *   lib/budgetInputs.ts          collectCommitments, steadyMonthlyOf, planCommitments,
 *                                budgetCommittedMonthly, budgetCommitmentsFromInputs
 *
 * Spec: docs/reviews/build-from-spending-review-and-proposal-2026-10-30.md and the
 * DELIBERATE decisions in build-from-spending-implementation-handoff-2026-10-30.md.
 * Every expectation is written from the spec, not from what the code happens to do.
 * A test that fails on purpose carries a `// FINDING n:` comment above it. A test
 * marked `// QUESTION:` pins current behaviour that may be harmful but is arguably
 * deliberate. Deterministic only: the random cases use a seeded mulberry32.
 */

import { CATEGORIES } from '../../constants/Categories';
import { roundMoney } from '../../constants/Currencies';
import {
    budgetCommitmentsFromInputs,
    budgetCommittedMonthly,
    buildPaymentWindow,
    collectCommitments,
    planCommitments,
    steadyMonthlyOf,
    type BudgetBuildInputs,
    type BudgetSubscriptionRow,
} from '../../lib/budgetInputs';
import {
    allocatePotFunding,
    commitmentKey,
    commitmentOccurrences,
    fetchCommitmentRates,
    foreignCurrencies,
    normalizeCadence,
    rawCommitmentOccurrences,
    reconcileCommitments,
    subscriptionCommitments,
    withSubscriptionFunding,
    type Commitment,
    type CommitmentCadence,
    type CommitmentSources,
    type InventorySubscriptionRow,
    type ObligationRow,
    type PotRow,
    type RecurringPaymentRow,
} from '../../lib/commitmentInventory';
import { planBudgetFromSpending } from '../../lib/budgetPlan';
import type { PlannedCashflow } from '../../lib/plannedCashflows';

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

// ─── Fixtures ────────────────────────────────────────────────────────────────

// Friday 30 October 2026, local noon.
const NOW = new Date(2026, 9, 30, 12, 0, 0);
const TODAY = new Date(2026, 9, 30);

const isoOf = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** 'YYYY-MM-DD' for today + offset days. */
const day = (offset: number) => isoOf(new Date(2026, 9, 30 + offset));
/** A Date for today + offset days (midnight). */
const dateOf = (offset: number) => new Date(2026, 9, 30 + offset);

const sources = (over: Partial<CommitmentSources> = {}): CommitmentSources => ({
    recurring: [], obligations: [], pots: [], planned: [], ...over,
});

let seq = 0;
const sub = (over: Partial<BudgetSubscriptionRow> & { name: string; amount: unknown }): BudgetSubscriptionRow => ({
    id: `s${++seq}`, merchant: over.name, cycle: 'monthly', billing_day: null, next_billing_date: day(8),
    is_active: true, is_sample: false, currency_code: null, is_bnpl: false, category: 'Subscriptions',
    ...over,
} as BudgetSubscriptionRow);

const ob = (over: Partial<ObligationRow> & { name: string; total_amount: unknown }): ObligationRow => ({
    id: `o${++seq}`, currency_code: 'GBP', frequency: 'monthly', next_due_date: day(8), is_active: true,
    associated_pot_id: null, ...over,
} as ObligationRow);

const rec = (over: Partial<RecurringPaymentRow> & { name: string | null; amount: unknown }): RecurringPaymentRow => ({
    id: `r${++seq}`, frequency: 'monthly', next_due_date: day(8), currency_code: null, source: 'manual', is_bnpl: false,
    ...over,
} as RecurringPaymentRow);

const planned = (over: Partial<PlannedCashflow> & { label: string; amount: unknown }): PlannedCashflow => ({
    id: `p${++seq}`, direction: 'expense', source: 'bill', currency_code: 'GBP', due_date: day(8), status: 'planned',
    ...over,
} as PlannedCashflow);

function makeInputs(over: {
    subscriptions?: BudgetSubscriptionRow[];
    obligations?: ObligationRow[];
    recurring?: RecurringPaymentRow[];
    pots?: PotRow[];
    planned?: PlannedCashflow[];
    rates?: [string, number][];
    homeCurrency?: string;
    payday?: string | null;
    cash?: number | null;
} = {}): BudgetBuildInputs {
    return {
        now: NOW,
        homeCurrency: over.homeCurrency ?? 'GBP',
        transactions: [],
        historyStart: new Date(Date.UTC(2025, 9, 1)).toISOString(),
        subscriptions: over.subscriptions ?? [],
        sources: sources({
            recurring: over.recurring ?? [], obligations: over.obligations ?? [],
            pots: over.pots ?? [], planned: over.planned ?? [],
        }),
        rates: new Map(over.rates ?? []),
        ratesCheckedAt: over.rates?.length ? NOW.toISOString() : null,
        cash: over.cash ?? null,
        payday: over.payday ?? null,
    };
}

/** The budget's view of the inputs plus the payment window the planner would show. */
function analyse(inputs: BudgetBuildInputs) {
    const r = budgetCommitmentsFromInputs(inputs);
    const window = buildPaymentWindow({
        commitments: r.commitments, funding: r.inventory.funding, now: NOW, until: r.windowEnd,
        untilIsPayday: r.untilIsPayday, cash: inputs.cash, essentialMonthly: 0, homeCurrency: inputs.homeCurrency,
    });
    return { ...r, window };
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const named = <T extends { name: string }>(rows: T[], name: string) => rows.filter(r => commitmentKey(r.name) === commitmentKey(name));
const money = (n: number, code = 'GBP') => roundMoney(n, code);

function reconcile(src: Partial<CommitmentSources>, subs: InventorySubscriptionRow[] = [], opts: { home?: string; rates?: [string, number][] } = {}) {
    return reconcileCommitments(sources(src), subs, {
        homeCurrency: opts.home ?? 'GBP', rates: new Map(opts.rates ?? []), now: NOW,
    });
}

// Seeded PRNG so any failure reproduces.
function mulberry32(seed: number) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// ─── 1. One bill in two, three or four places ────────────────────────────────

describe('the same bill entered in several places counts once', () => {
    const NETFLIX = 10.99;
    const places = {
        S: () => sub({ id: 'sub1', name: 'Netflix', amount: NETFLIX, next_billing_date: day(8) }),
        R: () => rec({ id: 'rec1', name: 'Netflix', amount: NETFLIX, source: 'ai_detected', next_due_date: day(8) }),
        O: () => ob({ id: 'obl1', name: 'Netflix', total_amount: NETFLIX, next_due_date: day(8) }),
        P: () => planned({ id: 'pln1', label: 'Netflix', amount: NETFLIX, due_date: day(8) }),
    };

    const build = (keys: string[]) => makeInputs({
        subscriptions: keys.includes('S') ? [places.S()] : [],
        recurring: keys.includes('R') ? [places.R()] : [],
        obligations: keys.includes('O') ? [places.O()] : [],
        planned: keys.includes('P') ? [places.P()] : [],
    });

    it('subscription + recurring ai_detected + obligation + planned: one Netflix, £10.99 a month, one charge in the window', () => {
        const r = analyse(build(['S', 'R', 'O', 'P']));
        expect(named(r.commitments, 'Netflix')).toHaveLength(1);
        expect(r.committedMonthly.Subscriptions).toBe(NETFLIX);
        expect(r.window.items.filter(i => commitmentKey(i.name) === 'netflix')).toHaveLength(1);
        expect(r.window.billsDue).toBe(NETFLIX);
        expect(r.unresolved).toEqual([]);
    });

    // Every non-empty subset of the four places (15). A bank-import companion alone
    // never reserves (deliberate: the subscription holds the schedule).
    const subsets: string[][] = [];
    for (let mask = 1; mask < 16; mask++) subsets.push(['S', 'R', 'O', 'P'].filter((_, i) => mask & (1 << i)));
    it.each(subsets.map(s => [s.join('+'), s]))('places %s: the window holds exactly one £10.99 charge, or none for a companion alone', (_label, keys) => {
        const r = analyse(build(keys as string[]));
        const countable = (keys as string[]).some(k => k !== 'R');
        expect(r.window.billsDue).toBe(countable ? NETFLIX : 0);
        expect(r.window.items.filter(i => i.amount > 0)).toHaveLength(countable ? 1 : 0);
        // Over a whole year a monthly bill is 12 charges, never 24 or 36.
        const year = commitmentOccurrences(r.commitments, r.inventory.funding, TODAY, dateOf(366));
        const monthlyCharges = year.filter(o => o.amount === NETFLIX).length;
        const hasRecurringSchedule = (keys as string[]).some(k => k === 'S' || k === 'O');
        expect(monthlyCharges).toBeLessThanOrEqual(hasRecurringSchedule ? 13 : 1);
        expect(monthlyCharges).toBeGreaterThanOrEqual(hasRecurringSchedule ? 12 : (keys as string[]).includes('P') ? 1 : 0);
    });

    it('a manual standalone recurring row replaces the companion in the same four-place spread: still once', () => {
        const r = analyse(makeInputs({
            subscriptions: [places.S()],
            recurring: [rec({ name: 'Netflix', amount: NETFLIX, source: 'manual' })],
            obligations: [places.O()],
            planned: [places.P()],
        }));
        expect(named(r.commitments, 'Netflix')).toHaveLength(1);
        expect(r.window.billsDue).toBe(NETFLIX);
    });

    it('without a subscription the user\'s own copies still collapse: obligation + manual recurring + planned = one bill', () => {
        const r = analyse(makeInputs({
            obligations: [places.O()],
            recurring: [rec({ name: 'Netflix', amount: NETFLIX, source: 'manual' })],
            planned: [places.P()],
        }));
        expect(named(r.commitments, 'Netflix')).toHaveLength(1);
        expect(r.committedMonthly.Bills).toBe(NETFLIX);
        expect(r.window.billsDue).toBe(NETFLIX);
    });

    it('name case, spacing and trailing punctuation do not hide a duplicate', () => {
        const variants = ['NETFLIX', '  netflix  ', 'Netflix!', '"Netflix"', 'Netflix 🎬', '  Netflix.  ', 'net flix'.replace(' ', '')];
        for (const v of variants) {
            const inv = reconcile({ obligations: [ob({ name: v, total_amount: NETFLIX, next_due_date: day(8) })] }, [sub({ name: 'Netflix', amount: NETFLIX })]);
            expect(inv.commitments).toHaveLength(0);
            expect(inv.excluded.map(e => e.reason)).toEqual(['duplicate_of_subscription']);
        }
    });

    // FINDING 1: commitmentKey strips every non a-z0-9 character, so a bill named in
    // Arabic, Cyrillic or Chinese has the key '' and is never recognised as a copy.
    // The app ships Arabic (ar) so these names are realistic. Both copies are reserved.
    it.each([['الإيجار'], ['Аренда'], ['家賃'], ['🏠']])('a bill named "%s" entered as an obligation and a manual recurring row is one bill', (name) => {
        const inv = reconcile({
            obligations: [ob({ name, total_amount: 500 })],
            recurring: [rec({ name, amount: 500 })],
        });
        expect(inv.commitments).toHaveLength(1);
    });

    // FINDING 1 (same cause): a non-Latin subscription and a manual recurring row of the same name.
    it('a non-Latin subscription name is still recognised as the shadow of a standalone recurring row', () => {
        const inv = reconcile({ recurring: [rec({ name: 'نتفليكس', amount: 10.99 })] }, [sub({ name: 'نتفليكس', amount: 10.99 })]);
        expect(inv.commitments).toHaveLength(0);
    });

    it('a different amount under the same name stays separate: Netflix £10.99 + Netflix £20 obligation = £30.99 a month', () => {
        const r = analyse(makeInputs({
            subscriptions: [places.S()],
            obligations: [ob({ name: 'Netflix', total_amount: 20 })],
        }));
        expect(named(r.commitments, 'Netflix')).toHaveLength(2);
        expect(money(sum(r.commitments.map(c => c.monthly)))).toBe(30.99);
    });

    it('a different cadence under the same name and amount stays separate (monthly £100 + yearly £100)', () => {
        const r = analyse(makeInputs({
            subscriptions: [sub({ name: 'Insurance', amount: 100, category: 'Bills' })],
            obligations: [ob({ name: 'Insurance', total_amount: 100, frequency: 'yearly', next_due_date: day(200) })],
        }));
        expect(named(r.commitments, 'Insurance')).toHaveLength(2);
    });

    it('weekly vs monthly under one name and amount stay separate between the user\'s own tables', () => {
        const inv = reconcile({
            obligations: [ob({ name: 'Gym', total_amount: 30, frequency: 'monthly' })],
            recurring: [rec({ name: 'Gym', amount: 30, frequency: 'weekly' })],
        });
        expect(inv.commitments.map(c => c.id).sort()).toHaveLength(2);
    });

    it('an obligation and a planned one-off with the same name and amount but 4+ days apart are two different payments', () => {
        const inv = reconcile({
            obligations: [ob({ name: 'Rent', total_amount: 500, next_due_date: day(2) })],
            planned: [planned({ label: 'Rent', amount: 500, due_date: day(6) })],
        });
        expect(inv.commitments).toHaveLength(2);
    });

    it('a planned one-off 3 days either side of the obligation date is the same payment', () => {
        for (const off of [-3, -1, 0, 2, 3]) {
            const inv = reconcile({
                obligations: [ob({ name: 'Rent', total_amount: 500, next_due_date: day(5) })],
                planned: [planned({ label: 'Rent', amount: 500, due_date: day(5 + off) })],
            });
            expect(inv.commitments.map(c => c.source)).toEqual(['obligation']);
        }
    });

    it('amounts that differ by under a penny are the same bill', () => {
        const same = reconcile({ obligations: [ob({ name: 'Water', total_amount: 40 })], recurring: [rec({ name: 'Water', amount: 40.004 })] });
        expect(same.commitments).toHaveLength(1);
    });

    // FINDING 4: the duplicate rule is `Math.abs(a - b) >= 0.01` on raw floats, so whether a
    // ONE-penny difference counts as "different" depends on float noise: 40.01 - 40 is
    // 0.00999999999999801 (merged) but 100.01 - 100 is 0.010000000000005116 (kept apart).
    // Exactly one penny apart must behave the same whichever bill it is.
    it.each([[40, 40.01], [10.99, 11], [100, 100.01], [0.1, 0.11], [250.5, 250.51], [19.99, 20], [5, 5.01]])(
        'bills £%s and £%s (one penny apart) are treated alike: all merged or all kept apart',
        (a, b) => {
            const penny = reconcile({ obligations: [ob({ name: 'Water', total_amount: a })], recurring: [rec({ name: 'Water', amount: b })] });
            const reference = reconcile({ obligations: [ob({ name: 'Water', total_amount: 100 })], recurring: [rec({ name: 'Water', amount: 100.01 })] });
            expect(penny.commitments.length).toBe(reference.commitments.length);
        },
    );

    // QUESTION 1, answered by the 31 Oct code review: a standalone recurring row that only
    // shares a subscription's NAME is not proven to be it. At another amount both are
    // reserved and the pair is listed to check; at the same amount it is still a shadow.
    it('a manual recurring row with the subscription\'s name but another amount is kept and listed', () => {
        const inv = reconcile({ recurring: [rec({ name: 'Netflix', amount: 120, frequency: 'yearly' })] }, [sub({ name: 'Netflix', amount: 10.99 })]);
        expect(inv.commitments).toHaveLength(1);
        expect(inv.possibleDuplicates).toHaveLength(1);
        const same = reconcile({ recurring: [rec({ name: 'Netflix', amount: 10.99 })] }, [sub({ name: 'Netflix', amount: 10.99 })]);
        expect(same.commitments).toHaveLength(0);
        expect(same.excluded).toEqual([expect.objectContaining({ reason: 'subscription_companion' })]);
    });

    // QUESTION 2: two obligations with the same name, amount and cadence are never
    // merged (same source skips the duplicate rule); a double-typed obligation counts twice.
    it('QUESTION: two identical obligations are both reserved', () => {
        const inv = reconcile({ obligations: [ob({ name: 'Rent', total_amount: 500 }), ob({ name: 'Rent', total_amount: 500 })] });
        expect(inv.commitments).toHaveLength(2);
    });

    // QUESTION 3: a bank-import companion or BNPL badge row with NO matching subscription
    // row (a webhook-only Stash Pro row, a failed subscription upsert) is excluded, so the
    // bill is absent from the plan with no warning. Header of commitmentInventory.ts says deliberate.
    it('QUESTION: a stash_pro / ai_detected / BNPL companion with no subscription row reserves nothing', () => {
        const inv = reconcile({
            recurring: [
                rec({ name: 'Stash AI Pro', amount: 3.99, source: 'stash_pro' }),
                rec({ name: 'Gym', amount: 30, source: 'ai_detected' }),
                rec({ name: 'Klarna', amount: 25, source: 'manual', is_bnpl: true }),
            ],
        });
        expect(inv.commitments).toHaveLength(0);
        expect(inv.excluded.map(e => e.reason)).toEqual(['subscription_companion', 'subscription_companion', 'subscription_companion']);
    });

    it('£120 obligation + £30 Bills subscription are £150 of Bills; a third £25 bill makes £175', () => {
        const base = {
            obligations: [ob({ name: 'Council tax', total_amount: 120 })],
            subscriptions: [sub({ name: 'Broadband', amount: 30, category: 'Bills' })],
        };
        expect(analyse(makeInputs(base)).committedMonthly.Bills).toBe(150);
        const three = analyse(makeInputs({ ...base, recurring: [rec({ name: 'Water bill', amount: 25 })] }));
        expect(three.committedMonthly.Bills).toBe(175);
    });

    it('£120 and £30 in Bills stay £150 when the £30 is also typed as an obligation and a recurring row', () => {
        const r = analyse(makeInputs({
            obligations: [ob({ name: 'Council tax', total_amount: 120 }), ob({ name: 'Broadband', total_amount: 30 })],
            subscriptions: [sub({ name: 'Broadband', amount: 30, category: 'Bills' })],
            recurring: [rec({ name: 'Broadband', amount: 30, source: 'ai_detected' })],
        }));
        expect(r.committedMonthly.Bills).toBe(150);
    });

    it('a pot linked to an obligation that is a duplicate of a subscription now funds the surviving subscription, once', () => {
        const r = analyse(makeInputs({
            subscriptions: [sub({ id: 'ins', name: 'Car insurance', amount: 400, cycle: 'yearly', next_billing_date: day(10), category: 'Bills' })],
            obligations: [ob({ name: 'Car insurance', total_amount: 400, frequency: 'yearly', next_due_date: day(10), associated_pot_id: 'pot1' })],
            pots: [{ id: 'pot1', amount_locked: 300 }],
        }));
        expect(named(r.commitments, 'Car insurance')).toHaveLength(1);
        expect(r.window.items).toEqual([expect.objectContaining({ name: 'Car insurance', amount: 100, funded: 300 })]);
    });
});

// ─── 2. Cadences ─────────────────────────────────────────────────────────────

describe('every cadence spelling gives a sensible steady monthly amount', () => {
    const cases: [string | null | undefined, CommitmentCadence][] = [
        ['weekly', 'weekly'], ['Weekly', 'weekly'], ['WEEKLY', 'weekly'],
        ['biweekly', 'biweekly'], ['bi-weekly', 'biweekly'], ['Bi Weekly', 'biweekly'], ['bi_weekly', 'biweekly'],
        ['fortnightly', 'biweekly'], ['Fortnightly', 'biweekly'],
        ['monthly', 'monthly'], ['Monthly', 'monthly'], ['MONTHLY', 'monthly'],
        ['quarterly', 'quarterly'], ['Quarterly', 'quarterly'],
        ['semi_annual', 'semi_annual'], ['semi-annual', 'semi_annual'], ['Semi Annual', 'semi_annual'],
        ['semiannual', 'semi_annual'], ['half-yearly', 'semi_annual'], ['half yearly', 'semi_annual'],
        ['yearly', 'yearly'], ['Yearly', 'yearly'], ['annual', 'yearly'], ['Annual', 'yearly'], ['annually', 'yearly'],
    ];
    it.each(cases)('normalizeCadence(%j) = %s', (input, expected) => {
        expect(normalizeCadence(input, 'once')).toBe(expected);
    });

    it('null, undefined and empty take the table\'s fallback', () => {
        for (const v of [null, undefined, '']) {
            expect(normalizeCadence(v, 'monthly')).toBe('monthly');
            expect(normalizeCadence(v, 'once')).toBe('once');
        }
    });

    it('garbage is a single payment, never a crash', () => {
        for (const v of ['every blue moon', '???', '🙂', 'NaN', '0', '12', 'null', 'undefined']) {
            expect(normalizeCadence(v, 'monthly')).toBe('once');
        }
    });

    // FINDING 2: surrounding whitespace is not trimmed before the space-to-underscore
    // replacement, so ' monthly ' becomes '_monthly_' and falls through to 'once'.
    // recurring_payments.frequency has no CHECK constraint; a bill written as 'Monthly '
    // is then planned as a single payment (steady monthly £0).
    it.each([[' monthly '], ['monthly '], [' Yearly'], ['weekly\n'], ['\tquarterly'], ['  semi-annual  ']])('normalizeCadence(%j) ignores surrounding whitespace', (input) => {
        expect(normalizeCadence(input, 'once')).not.toBe('once');
    });

    it('steadyMonthlyOf: £100 is a believable average month for every cadence (within 0.5% of amount × periods ÷ 12)', () => {
        const per: [CommitmentCadence, number][] = [
            ['weekly', 52 / 12], ['biweekly', 26 / 12], ['monthly', 1], ['quarterly', 1 / 3], ['semi_annual', 1 / 6], ['yearly', 1 / 12],
        ];
        for (const [cadence, factor] of per) {
            const got = steadyMonthlyOf({ amount: 100, cadence });
            expect(Math.abs(got - 100 * factor)).toBeLessThanOrEqual(100 * factor * 0.005);
        }
        expect(steadyMonthlyOf({ amount: 100, cadence: 'once' })).toBe(0);
    });

    it('steadyMonthlyOf scales linearly and never goes negative or NaN for plain positive amounts', () => {
        const cadences: CommitmentCadence[] = ['once', 'weekly', 'biweekly', 'monthly', 'quarterly', 'semi_annual', 'yearly'];
        for (const cadence of cadences) {
            for (const amount of [0.01, 1, 9.99, 1234.56, 1e6]) {
                const v = steadyMonthlyOf({ amount, cadence });
                expect(Number.isFinite(v)).toBe(true);
                expect(v).toBeGreaterThanOrEqual(0);
                expect(steadyMonthlyOf({ amount: amount * 2, cadence })).toBeCloseTo(v * 2, 6);
            }
        }
    });

    it('each cadence through the whole pipeline (obligation, £120, due next week): yearly £10, half-yearly £20, quarterly £40, monthly £120', () => {
        const run = (frequency: string, due = day(200)) =>
            analyse(makeInputs({ obligations: [ob({ name: 'Insurance', total_amount: 120, frequency, next_due_date: due })] })).commitments[0];
        expect(run('monthly', day(8)).steadyMonthly).toBe(120);
        expect(run('quarterly').steadyMonthly).toBe(40);
        expect(run('semi_annual').steadyMonthly).toBe(20);
        expect(run('yearly').steadyMonthly).toBe(10);
        expect(run('weekly', day(8)).steadyMonthly).toBeCloseTo(520, 0);
    });

    it('planCommitments is pure: same commitments in, same plan out, inputs untouched, original order kept', () => {
        const subs = [sub({ id: 'a', name: 'Gym', amount: 30 }), sub({ id: 'b', name: 'Insurance', amount: 240, cycle: 'yearly', next_billing_date: day(100) })];
        const c = collectCommitments(subs, sources({ obligations: [ob({ name: 'Rent', total_amount: 800 })] }), { homeCurrency: 'GBP', rates: new Map(), now: NOW });
        const ctx = { now: NOW, windowEnd: dateOf(30), funding: {}, homeCurrency: 'GBP', subscriptionCategories: c.subscriptionCategories, originals: c.originals, matches: [] };
        const before = JSON.stringify(c.commitments);
        const one = planCommitments(c.commitments, ctx);
        const two = planCommitments(c.commitments, ctx);
        expect(JSON.stringify(c.commitments)).toBe(before);
        expect(JSON.stringify(one)).toBe(JSON.stringify(two));
        expect(one.map(x => x.id)).toEqual(c.commitments.map(x => x.id));
        expect(one.map(x => x.category)).toEqual(['Subscriptions', 'Subscriptions', 'Housing']);
    });

    it('a one-off (planned expense) is a single payment: no steady monthly amount', () => {
        const c = analyse(makeInputs({ planned: [planned({ label: 'Deposit', amount: 600, due_date: day(8) })] })).commitments[0];
        expect(c.steadyMonthly).toBe(0);
        expect(c.cadence).toBe('once');
    });

    it('a one-off due after the window is saved toward from today (not 0, not the whole amount every month)', () => {
        // Payday in 20 days; the £600 one-off is due in 91 days (about 3 months): about £200 a month.
        const c = analyse(makeInputs({ payday: day(20), planned: [planned({ label: 'Deposit', amount: 600, due_date: day(91) })] })).commitments[0];
        expect(c.monthly).toBeGreaterThan(150);
        expect(c.monthly).toBeLessThan(250);
    });

    it('a one-off due inside the window is the window\'s, never also planned monthly', () => {
        const r = analyse(makeInputs({ payday: day(20), planned: [planned({ label: 'Deposit', amount: 600, due_date: day(10) })] }));
        expect(r.commitments[0].monthly).toBe(0);
        expect(r.window.billsDue).toBe(600);
    });

    it('a one-off due within a few days past payday is not spread thinner than the full amount', () => {
        const c = analyse(makeInputs({ payday: day(20), planned: [planned({ label: 'Fee', amount: 300, due_date: day(22) })] })).commitments[0];
        expect(c.monthly).toBe(300);
    });
});

// ─── 3. Stash Pro, BNPL and finite plans ─────────────────────────────────────

describe('Stash Pro and finite BNPL plans', () => {
    it('Stash Pro as a subscription plus its stash_pro companion row: one bill of £3.99, the companion is excluded', () => {
        const subs = [sub({ id: 'pro', name: 'Stash AI Pro', amount: 3.99, next_billing_date: day(5) })];
        const companion = rec({ name: 'Stash AI Pro', amount: 3.99, source: 'stash_pro', next_due_date: day(5) });
        const r = analyse(makeInputs({ subscriptions: subs, recurring: [companion] }));
        expect(named(r.commitments, 'Stash AI Pro')).toHaveLength(1);
        expect(r.committedMonthly.Subscriptions).toBe(3.99);
        expect(r.inventory.excluded).toEqual([{ id: `recurring_payment:${companion.id}`, reason: 'subscription_companion' }]);
    });

    it('Stash Pro billed in USD: converted once at the rate, the original amount is kept, the USD companion adds nothing', () => {
        const r = analyse(makeInputs({
            subscriptions: [sub({ id: 'pro', name: 'Stash AI Pro', amount: 4.99, currency_code: 'USD' })],
            recurring: [rec({ name: 'Stash AI Pro', amount: 4.99, currency_code: 'USD', source: 'stash_pro' })],
            rates: [['USD', 0.8]],
        }));
        expect(r.commitments).toHaveLength(1);
        expect(r.commitments[0].amount).toBe(3.99);
        expect(r.commitments[0].original).toEqual({ currency: 'USD', amount: 4.99, rate: 0.8 });
        expect(r.unresolved).toEqual([]);
    });

    it('Stash Pro in USD with no rate is named once as unresolved, never priced at 0 or 4.99', () => {
        const r = analyse(makeInputs({
            subscriptions: [sub({ id: 'pro', name: 'Stash AI Pro', amount: 4.99, currency_code: 'USD' })],
            recurring: [rec({ name: 'Stash AI Pro', amount: 4.99, currency_code: 'USD', source: 'stash_pro' })],
        }));
        expect(r.commitments).toHaveLength(0);
        expect(r.unresolved).toEqual([expect.objectContaining({ name: 'Stash AI Pro', reason: 'needs_exchange_rate', currency: 'USD' })]);
        expect(r.unresolved).toHaveLength(1);
    });

    it('Stash Pro yearly £44.99 is £3.75 a month and one charge inside a window that holds its renewal', () => {
        const r = analyse(makeInputs({ subscriptions: [sub({ name: 'Stash AI Pro', amount: 44.99, cycle: 'yearly', next_billing_date: day(12) })] }));
        expect(r.commitments[0].monthly).toBe(3.75);
        expect(r.window.billsDue).toBe(44.99);
    });

    it('a Stash Pro subscription with no currency tag (the fallback price) is read in the home currency', () => {
        const r = analyse(makeInputs({ homeCurrency: 'NGN', subscriptions: [sub({ name: 'Stash AI Pro', amount: 4999, currency_code: null })] }));
        expect(r.commitments[0].amount).toBe(4999);
    });

    describe.each([
        // [paid, count, left]
        [0, 4, 4], [1, 4, 3], [2, 4, 2], [3, 4, 1], [4, 4, 0], [5, 4, 0],
    ])('weekly £50 BNPL, %i of %i paid (%i left)', (paid, count, left) => {
        const row = () => sub({ id: 'k', name: 'Klarna Sofa', amount: 50, cycle: 'weekly', next_billing_date: day(3), is_bnpl: true, bnpl_installment_count: count, bnpl_installments_paid: paid });

        it('only what is left to pay is ever planned', () => {
            const r = analyse(makeInputs({ subscriptions: [row()] }));
            if (left === 0) { expect(r.commitments).toHaveLength(0); return; }
            expect(r.commitments).toHaveLength(1);
            expect(r.commitments[0].monthly).toBeLessThanOrEqual(50 * left + 0.005);
            expect(r.commitments[0].monthly).toBe(Math.min(216.5, 50 * left));
            expect(r.commitments[0].remaining).toBe(left);
        });

        it('across a year exactly `left` instalments fall due, none after the last', () => {
            const occ = commitmentOccurrences(subscriptionCommitments([row()], 'GBP').commitments, {}, TODAY, dateOf(366));
            expect(occ).toHaveLength(left);
            expect(sum(occ.map(o => o.amount))).toBe(50 * left);
        });

        it('the payment window never holds more than what is left', () => {
            const r = analyse(makeInputs({ subscriptions: [row()] }));
            expect(r.window.billsDue).toBeLessThanOrEqual(50 * left);
        });
    });

    it('BNPL counts and paid-so-far can be numeric strings or null paid (read as 0)', () => {
        const asStrings = subscriptionCommitments([sub({ name: 'K', amount: '25', is_bnpl: true, bnpl_installment_count: '3' as unknown as number, bnpl_installments_paid: '1' as unknown as number })], 'GBP').commitments;
        expect(asStrings[0].remaining).toBe(2);
        expect(asStrings[0].amount).toBe(25);
        const nullPaid = subscriptionCommitments([sub({ name: 'K', amount: 25, is_bnpl: true, bnpl_installment_count: 3, bnpl_installments_paid: null })], 'GBP').commitments;
        expect(nullPaid[0].remaining).toBe(3);
    });

    it('an ended BNPL plan (inactive, all paid) is gone from the plan and the window', () => {
        const r = analyse(makeInputs({ subscriptions: [sub({ name: 'Klarna', amount: 40, cycle: 'monthly', is_active: false, is_bnpl: true, bnpl_installment_count: 3, bnpl_installments_paid: 3 })] }));
        expect(r.commitments).toHaveLength(0);
        expect(r.window.billsDue).toBe(0);
    });

    it('a BNPL plan\'s open-ended badge row in recurring_payments never adds a second, endless bill', () => {
        const r = analyse(makeInputs({
            subscriptions: [sub({ name: 'Klarna Shoes', amount: 25, cycle: 'weekly', next_billing_date: day(3), is_bnpl: true, bnpl_installment_count: 4, bnpl_installments_paid: 3 })],
            recurring: [rec({ name: 'Klarna Shoes', amount: 25, frequency: 'weekly', next_due_date: day(3), is_bnpl: true })],
        }));
        expect(r.commitments).toHaveLength(1);
        expect(r.commitments[0].monthly).toBe(25);
        expect(r.window.billsDue).toBe(25);
    });

    it('a monthly BNPL with 3 left is £3 × amount in total, never a 4th month', () => {
        const subs = [sub({ name: 'Argos', amount: 40, cycle: 'monthly', next_billing_date: day(5), is_bnpl: true, bnpl_installment_count: 6, bnpl_installments_paid: 3 })];
        const occ = commitmentOccurrences(subscriptionCommitments(subs, 'GBP').commitments, {}, TODAY, dateOf(366));
        expect(occ.map(o => o.due)).toEqual([day(5), '2026-12-04', '2027-01-04']);
        const r = analyse(makeInputs({ subscriptions: subs }));
        expect(r.commitments[0].endsOn).toBe('2027-01-04');
    });

    // FINDING 3: planCommitments walks occurrences only to a 366-day horizon, then reports
    // `endsOn` as the LAST occurrence it saw, so any plan with more than a year left shows a
    // wrong end date in "How this was worked out" (budgetPlan.ts evidenceCommitmentEnds).
    it('a monthly BNPL with 24 instalments left ends 23 months after its next one, not at the 12-month horizon', () => {
        const subs = [sub({ name: 'Sofa plan', amount: 40, cycle: 'monthly', billing_day: 5, next_billing_date: '2026-11-05', is_bnpl: true, bnpl_installment_count: 24, bnpl_installments_paid: 0 })];
        const r = analyse(makeInputs({ subscriptions: subs }));
        expect(r.commitments[0].remaining).toBe(24);
        expect(r.commitments[0].endsOn).toBe('2028-10-05');
    });

    // FINDING 3 (same cause), weekly.
    it('a weekly BNPL with 60 instalments left ends 59 weeks after its next one', () => {
        const subs = [sub({ name: 'Bike plan', amount: 10, cycle: 'weekly', next_billing_date: day(3), is_bnpl: true, bnpl_installment_count: 60, bnpl_installments_paid: 0 })];
        const r = analyse(makeInputs({ subscriptions: subs }));
        expect(r.commitments[0].endsOn).toBe(isoOf(new Date(2026, 9, 33 + 59 * 7)));
    });

    it('a long finite plan still plans one steady month, not the whole remaining total', () => {
        const r = analyse(makeInputs({ subscriptions: [sub({ name: 'Sofa plan', amount: 40, cycle: 'monthly', is_bnpl: true, bnpl_installment_count: 24, bnpl_installments_paid: 0 })] }));
        expect(r.commitments[0].monthly).toBe(40);
    });

    it('a planned one-off carries its own due date as the end', () => {
        const r = analyse(makeInputs({ planned: [planned({ label: 'Deposit', amount: 600, due_date: day(40) })] }));
        expect(r.commitments[0].endsOn).toBe(day(40));
    });

    it('BNPL whose next instalment date is stale (not advanced) counts the remaining from today, not from the stale date', () => {
        const subs = [sub({ name: 'K', amount: 20, cycle: 'weekly', next_billing_date: day(-30), is_bnpl: true, bnpl_installment_count: 4, bnpl_installments_paid: 2 })];
        const occ = commitmentOccurrences(subscriptionCommitments(subs, 'GBP').commitments, {}, TODAY, dateOf(366));
        expect(occ).toHaveLength(2);
    });

    // QUESTION 10: an unpaid-overdue rule plus a cadence that lands exactly on today reserves the bill twice
    // today (the held overdue occurrence AND today's own). Nothing advances obligation dates on payment, so
    // a rent paid on time last month and anchored exactly one month back shows £1,000 due today for £500 rent.
    it('QUESTION: a monthly obligation anchored exactly one month back is due twice today', () => {
        const inv = reconcile({ obligations: [ob({ name: 'Rent', total_amount: 500, frequency: 'monthly', next_due_date: '2026-09-30' })] });
        const dues = commitmentOccurrences(inv.commitments, inv.funding, TODAY, dateOf(10)).map(o => o.due);
        expect(dues).toEqual(['2026-10-30', '2026-10-30']);
    });

    // QUESTION 4: is_bnpl with a NULL instalment count (the column allows NULL) is read as
    // "0 instalments, all paid" because Number(null) is a finite 0, so the plan vanishes.
    // The safe-to-spend engine has the same rule (parity), and the app's writers always set
    // a positive count, so this is only reachable with hand-edited rows.
    it('QUESTION: is_bnpl with a null instalment count is treated as finished', () => {
        const got = subscriptionCommitments([sub({ name: 'K', amount: 20, is_bnpl: true, bnpl_installment_count: null })], 'GBP');
        expect(got.commitments).toHaveLength(0);
    });
});

// ─── 4. Pots ─────────────────────────────────────────────────────────────────

describe('sinking-fund pots are spent once, earliest occurrence first', () => {
    const FROM = TODAY;
    const UNTIL = dateOf(60);
    const occ = (src: Partial<CommitmentSources>, subs: InventorySubscriptionRow[] = [], home = 'GBP', until = UNTIL) => {
        const inv = reconcile(src, subs, { home });
        return { inv, occ: commitmentOccurrences(inv.commitments, inv.funding, FROM, until, home) };
    };
    const yearly400 = (pot: string | null = 'pot1') => ob({ id: 'ins', name: 'Car insurance', total_amount: 400, frequency: 'yearly', next_due_date: day(15), associated_pot_id: pot });

    it('partial funding: £400 bill, £300 in the pot, £100 still to find (and the £300 shown as funded)', () => {
        const { occ: o } = occ({ obligations: [yearly400()], pots: [{ id: 'pot1', amount_locked: 300 }] });
        expect(o).toEqual([expect.objectContaining({ amount: 100, funded: 300 })]);
    });

    it('exact funding: nothing left to find', () => {
        const { occ: o } = occ({ obligations: [yearly400()], pots: [{ id: 'pot1', amount_locked: 400 }] });
        expect(o).toEqual([]);
        const raw = allocatePotFunding(rawCommitmentOccurrences(reconcile({ obligations: [yearly400()] }).commitments, FROM, UNTIL), { pot1: 400 });
        expect(raw).toEqual([expect.objectContaining({ amount: 0, funded: 400 })]);
    });

    it('over-funding: funded is capped at the bill, never above it', () => {
        const raw = allocatePotFunding(rawCommitmentOccurrences(reconcile({ obligations: [yearly400()] }).commitments, FROM, UNTIL), { pot1: 1000 });
        expect(raw).toEqual([expect.objectContaining({ amount: 0, funded: 400 })]);
    });

    it('a pot shared by two bills is spent once: £180 across £150 (due sooner) and £60', () => {
        const src = {
            obligations: [
                ob({ id: 'late', name: 'Water', total_amount: 60, frequency: 'quarterly', next_due_date: day(20), associated_pot_id: 'pot1' }),
                ob({ id: 'early', name: 'Council tax', total_amount: 150, frequency: 'yearly', next_due_date: day(5), associated_pot_id: 'pot1' }),
            ],
            pots: [{ id: 'pot1', amount_locked: 180 }],
        };
        const { occ: o } = occ(src);
        const byName = Object.fromEntries(o.map(x => [x.name, x]));
        expect(byName['Council tax']).toBeUndefined(); // fully covered
        expect(byName.Water).toEqual(expect.objectContaining({ amount: 30, funded: 30 }));
        // Reversed list order gives the same answer: earliest first, not list order.
        const reversed = occ({ ...src, obligations: [...src.obligations].reverse() }).occ;
        expect(reversed).toEqual(o);
    });

    it('funded across all occurrences of all bills never exceeds the pot balance', () => {
        const src = {
            obligations: [
                ob({ name: 'A', total_amount: 150, frequency: 'monthly', next_due_date: day(5), associated_pot_id: 'pot1' }),
                ob({ name: 'B', total_amount: 40, frequency: 'weekly', next_due_date: day(2), associated_pot_id: 'pot1' }),
            ],
            pots: [{ id: 'pot1', amount_locked: 330.55 }],
        };
        const inv = reconcile(src);
        const all = allocatePotFunding(rawCommitmentOccurrences(inv.commitments, FROM, UNTIL), inv.funding);
        expect(sum(all.map(x => x.funded))).toBeCloseTo(330.55, 2);
        for (const x of all) {
            expect(x.amount).toBeGreaterThanOrEqual(0);
            expect(x.funded).toBeGreaterThanOrEqual(0);
        }
    });

    it('ties on the same due date are funded in list order, deterministically', () => {
        const mk = (order: string[]) => reconcile({
            obligations: order.map(n => ob({ id: n, name: n, total_amount: 100, frequency: 'yearly', next_due_date: day(5), associated_pot_id: 'pot1' })),
            pots: [{ id: 'pot1', amount_locked: 100 }],
        });
        const ab = commitmentOccurrences(mk(['A', 'B']).commitments, { pot1: 100 }, FROM, UNTIL).map(o => o.name);
        const ba = commitmentOccurrences(mk(['B', 'A']).commitments, { pot1: 100 }, FROM, UNTIL).map(o => o.name);
        expect(ab).toEqual(['B']);
        expect(ba).toEqual(['A']);
        // Same input twice: same answer.
        expect(commitmentOccurrences(mk(['A', 'B']).commitments, { pot1: 100 }, FROM, UNTIL).map(o => o.name)).toEqual(ab);
    });

    it('a monthly bill drains its pot over successive months and no further', () => {
        const { occ: o } = occ({ obligations: [ob({ name: 'Rent', total_amount: 500, frequency: 'monthly', next_due_date: day(2), associated_pot_id: 'pot1' })], pots: [{ id: 'pot1', amount_locked: 700 }] });
        // Nov 1 is fully funded (£500 of £700, dropped); Dec 1 has the last £200 and £300 to find.
        expect(o.map(x => [x.amount, x.funded])).toEqual([[300, 200]]);
    });

    it.each([
        ['negative', -50], ['null', null], ['zero', 0], ['NaN', NaN], ['text', 'abc'], ['undefined', undefined],
    ])('a pot with %s amount_locked funds nothing and breaks nothing', (_label, locked) => {
        const inv = reconcile({ obligations: [yearly400()], pots: [{ id: 'pot1', amount_locked: locked as never }] });
        expect(inv.funding).toEqual({});
        const o = commitmentOccurrences(inv.commitments, inv.funding, FROM, UNTIL);
        expect(o).toEqual([expect.objectContaining({ amount: 400, funded: 0 })]);
    });

    it('a pot balance given as a numeric string is read as a number', () => {
        const inv = reconcile({ obligations: [yearly400()], pots: [{ id: 'pot1', amount_locked: '300.50' }] });
        expect(inv.funding).toEqual({ pot1: 300.5 });
    });

    it('a bill linked to a pot that does not exist (deleted) is unfunded, not an error', () => {
        const { occ: o } = occ({ obligations: [yearly400('ghost')], pots: [{ id: 'pot1', amount_locked: 999 }] });
        expect(o).toEqual([expect.objectContaining({ amount: 400, funded: 0 })]);
    });

    it('a pot is never double-subtracted: funded + amount equals the gross bill on every occurrence', () => {
        const inv = reconcile({
            obligations: [ob({ name: 'Rent', total_amount: 500, frequency: 'monthly', next_due_date: day(1), associated_pot_id: 'pot1' })],
            pots: [{ id: 'pot1', amount_locked: 1234.56 }],
        });
        const gross = rawCommitmentOccurrences(inv.commitments, FROM, dateOf(366));
        const net = allocatePotFunding(gross, inv.funding);
        net.forEach((n, i) => expect(money(n.amount + n.funded)).toBe(gross[i].amount));
        expect(money(sum(net.map(n => n.funded)))).toBe(1234.56);
    });

    it('allocatePotFunding does not mutate its inputs', () => {
        const items = [{ amount: 100, funded: 0, due: '2026-11-01', potId: 'p' }];
        const frozen = Object.freeze(items.map(i => Object.freeze({ ...i })));
        const funding = Object.freeze({ p: 40 });
        const out = allocatePotFunding(frozen, funding);
        expect(out[0]).toEqual({ amount: 60, funded: 40, due: '2026-11-01', potId: 'p' });
        expect(frozen[0].amount).toBe(100);
        expect(funding.p).toBe(40);
    });

    it('a pot shared by a subscription (via its dropped duplicate obligation) and another obligation is spent once', () => {
        const subs = [sub({ id: 'ins', name: 'Car insurance', amount: 400, cycle: 'yearly', next_billing_date: day(5) })];
        const src = {
            obligations: [
                ob({ name: 'Car insurance', total_amount: 400, frequency: 'yearly', next_due_date: day(5), associated_pot_id: 'pot1' }),
                ob({ name: 'MOT', total_amount: 100, frequency: 'yearly', next_due_date: day(20), associated_pot_id: 'pot1' }),
            ],
            pots: [{ id: 'pot1', amount_locked: 450 }],
        };
        const inv = reconcile(src, subs);
        expect(inv.subscriptionFunding).toEqual({ 'subscription:ins': 'pot1' });
        const all = [...withSubscriptionFunding(subscriptionCommitments(subs, 'GBP').commitments, inv), ...inv.commitments];
        const o = commitmentOccurrences(all, inv.funding, FROM, UNTIL);
        // £450 across £400 (day 5) then £100 (day 20): insurance covered, MOT £50 short.
        expect(o).toEqual([expect.objectContaining({ name: 'MOT', amount: 50, funded: 50 })]);
    });

    it('the review example end to end: £1,200 annual, £900 reserved, due next week: £300 in the window, £100 ongoing', () => {
        const r = analyse(makeInputs({
            obligations: [ob({ name: 'Annual premium', total_amount: 1200, frequency: 'yearly', next_due_date: day(7), associated_pot_id: 'pot1' })],
            pots: [{ id: 'pot1', amount_locked: 900 }],
        }));
        expect(r.window.items).toEqual([expect.objectContaining({ amount: 300, funded: 900 })]);
        expect(r.window.billsDue).toBe(300);
        expect(r.window.potFunded).toBe(900);
        expect(r.commitments[0].steadyMonthly).toBe(100);
        expect(r.commitments[0].monthly).toBe(100);
    });

    it('the same bill due after the window: the catch-up is net of the pot (£300 over about 2 months, not £1,200)', () => {
        const r = analyse(makeInputs({
            payday: day(25),
            obligations: [ob({ name: 'Annual premium', total_amount: 1200, frequency: 'yearly', next_due_date: day(60), associated_pot_id: 'pot1' })],
            pots: [{ id: 'pot1', amount_locked: 900 }],
        }));
        // Calendar months from 30 Oct to 29 Dec: 1 + 29/30.
        const catchUp = money(300 / (1 + 29 / 30));
        expect(r.commitments[0].monthly).toBe(catchUp);
        expect(r.window.billsDue).toBe(0);
    });

    it('two irregular bills outside the window share one pot: the earlier one is covered, the later catches up on what is left', () => {
        const r = analyse(makeInputs({
            payday: day(25),
            obligations: [
                ob({ id: 'A', name: 'Boiler cover', total_amount: 400, frequency: 'yearly', next_due_date: day(60), associated_pot_id: 'pot1' }),
                ob({ id: 'B', name: 'Car insurance', total_amount: 400, frequency: 'yearly', next_due_date: day(90), associated_pot_id: 'pot1' }),
            ],
            pots: [{ id: 'pot1', amount_locked: 500 }],
        }));
        const a = r.commitments.find(c => c.name === 'Boiler cover')!;
        const b = r.commitments.find(c => c.name === 'Car insurance')!;
        expect(a.monthly).toBe(money(400 / 12));                   // fully covered: ordinary monthly share only
        expect(b.monthly).toBe(money(Math.max(400 / 12, 300 / (2 + 29 / 31)))); // £300 still to find by 28 Jan (calendar months)
    });

    it('a fully funded annual bill still plans its ordinary £100 a month (the pot is for THIS renewal)', () => {
        const r = analyse(makeInputs({
            payday: day(25),
            obligations: [ob({ name: 'Annual premium', total_amount: 1200, frequency: 'yearly', next_due_date: day(60), associated_pot_id: 'pot1' })],
            pots: [{ id: 'pot1', amount_locked: 1200 }],
        }));
        expect(r.commitments[0].monthly).toBe(100);
    });

    it('OMR pots keep baisa: a 12.345 bill with 2.001 in the pot leaves 10.344', () => {
        const inv = reconcile({
            obligations: [ob({ name: 'Water', total_amount: 12.345, currency_code: 'OMR', next_due_date: day(3), associated_pot_id: 'pot1' })],
            pots: [{ id: 'pot1', amount_locked: 2.001 }],
        }, [], { home: 'OMR' });
        const o = commitmentOccurrences(inv.commitments, inv.funding, FROM, dateOf(20), 'OMR');
        expect(o).toEqual([expect.objectContaining({ amount: 10.344, funded: 2.001 })]);
    });

    it('lower-case home currency codes round in the right minor unit', () => {
        const inv = reconcile({
            obligations: [ob({ name: 'Water', total_amount: 12.345, next_due_date: day(3), associated_pot_id: 'pot1' })],
            pots: [{ id: 'pot1', amount_locked: 2.001 }],
        }, [], { home: 'omr' });
        const o = commitmentOccurrences(inv.commitments, inv.funding, FROM, dateOf(20), 'omr');
        expect(o).toEqual([expect.objectContaining({ amount: 10.344, funded: 2.001 })]);
    });
});

// ─── 5. Currency ─────────────────────────────────────────────────────────────

describe('currency: storage contract, rates and minor units', () => {
    it('an obligation is read in the home currency whatever its tag (the currency switch rescales amounts and keeps the tag)', () => {
        for (const tag of ['GBP', 'USD', 'EUR', null, '', 'usd']) {
            const inv = reconcile({ obligations: [ob({ name: 'Rent', total_amount: 1000, currency_code: tag })] }, [], { rates: [['USD', 0.8], ['EUR', 0.86]] });
            expect(inv.commitments[0].amount).toBe(1000);
            expect(inv.excluded).toEqual([]);
        }
    });

    it('a pot is also read in the home currency whatever its tag', () => {
        const inv = reconcile({ obligations: [ob({ name: 'X', total_amount: 100, associated_pot_id: 'p' })], pots: [{ id: 'p', amount_locked: 50, currency_code: 'EUR' }] }, [], { rates: [['EUR', 0.86]] });
        expect(inv.funding).toEqual({ p: 50 });
    });

    it('a foreign subscription with a rate is converted and rounded to pence: €20 × 0.8537 = £17.07', () => {
        const [c] = subscriptionCommitments([sub({ name: 'Streaming', amount: 20, currency_code: 'EUR' })], 'GBP', new Map([['EUR', 0.8537]])).commitments;
        expect(c.amount).toBe(17.07);
    });

    it('lower-case currency codes on rows and home are understood', () => {
        const [c] = subscriptionCommitments([sub({ name: 'Streaming', amount: 20, currency_code: 'eur' })], 'gbp', new Map([['EUR', 0.5]])).commitments;
        expect(c.amount).toBe(10);
        const same = subscriptionCommitments([sub({ name: 'Local', amount: 20, currency_code: 'gbp' })], 'GBP').commitments;
        expect(same[0].amount).toBe(20);
    });

    it('a foreign subscription with no rate is named, not dropped and not priced at its raw number', () => {
        const got = subscriptionCommitments([sub({ id: 'eur', name: 'Streaming', amount: 20, currency_code: 'EUR' })], 'GBP');
        expect(got.commitments).toEqual([]);
        expect(got.unconverted).toEqual(['subscription:eur']);
    });

    it.each([[0], [-1], [NaN], [Infinity]])('a rate of %s is not a rate: the bill is unresolved', (rate) => {
        const got = subscriptionCommitments([sub({ id: 'eur', name: 'Streaming', amount: 20, currency_code: 'EUR' })], 'GBP', new Map([['EUR', rate]]));
        expect(got.commitments).toEqual([]);
        expect(got.unconverted).toEqual(['subscription:eur']);
    });

    it('a foreign legacy recurring row converts; without a rate it is excluded as needing one (and named by collectCommitments)', () => {
        const row = rec({ id: 'dom', name: 'Domain', amount: 10, currency_code: 'USD', frequency: 'yearly', next_due_date: day(20) });
        const withRate = reconcile({ recurring: [row] }, [], { rates: [['USD', 0.8]] });
        expect(withRate.commitments[0].amount).toBe(8);
        const c = collectCommitments([], sources({ recurring: [row] }), { homeCurrency: 'GBP', rates: new Map(), now: NOW });
        expect(c.unresolved).toEqual([{ id: 'recurring_payment:dom', name: 'Domain', reason: 'needs_exchange_rate', currency: 'USD' }]);
        expect(c.commitments).toEqual([]);
    });

    it('GBP and EUR round converted amounts to 2 decimals', () => {
        for (const home of ['GBP', 'EUR', 'USD']) {
            const [c] = subscriptionCommitments([sub({ name: 'X', amount: 9.99, currency_code: 'JPY' })], home, new Map([['JPY', 0.0057321]])).commitments;
            expect(c.amount).toBe(0.06); // 0.05726... → 0.06
        }
        const [d] = subscriptionCommitments([sub({ name: 'X', amount: 100, currency_code: 'NGN' })], 'GBP', new Map([['NGN', 0.000512]])).commitments;
        expect(d.amount).toBe(0.05);
    });

    it('OMR rounds converted amounts to 3 decimals (baisa)', () => {
        const [c] = subscriptionCommitments([sub({ name: 'X', amount: 4.99, currency_code: 'GBP' })], 'OMR', new Map([['GBP', 0.4937]])).commitments;
        expect(c.amount).toBe(2.464);
    });

    it('OMR monthly planning amounts keep 3 decimals through the whole pipeline', () => {
        const r = analyse(makeInputs({
            homeCurrency: 'OMR',
            obligations: [ob({ name: 'Water', total_amount: 12.345 }), ob({ name: 'Insurance', total_amount: 100.001, frequency: 'yearly', next_due_date: day(400) })],
        }));
        const byName = Object.fromEntries(r.commitments.map(c => [c.name, c]));
        expect(byName.Water.monthly).toBe(12.345);
        expect(byName.Insurance.monthly).toBe(8.333);
        expect(r.committedMonthly.Bills).toBe(20.678);
    });

    it('GBP monthly planning amounts round to pence: £100.001 a year is £8.33', () => {
        const r = analyse(makeInputs({ obligations: [ob({ name: 'Insurance', total_amount: 100.001, frequency: 'yearly', next_due_date: day(400) })] }));
        expect(r.commitments[0].monthly).toBe(8.33);
    });

    it('a subscription with an empty-string currency tag is the home currency', () => {
        const [c] = subscriptionCommitments([sub({ name: 'X', amount: 5, currency_code: '' })], 'GBP').commitments;
        expect(c.amount).toBe(5);
    });

    it('a planned expense is not converted: it is in the plan currency or it is not counted', () => {
        const inv = reconcile({ planned: [planned({ label: 'Deposit', amount: 500, currency_code: 'GBP', due_date: day(5) })] });
        expect(inv.commitments[0].amount).toBe(500);
    });

    // FINDING 5: pendingCashflows requires currency_code === home, so a planned expense whose
    // tag differs (the currency switch's Convert does not touch planned_cashflows, see
    // context/CurrencyContext.tsx) is excluded as 'not_pending' - indistinguishable from a paid
    // or cancelled one - and collectCommitments never names it. The bill disappears with no
    // "needs checking" and validated stays true.
    it.each([['USD'], ['EUR']])('a pending planned expense tagged %s is converted, or named as unresolved, never silently dropped', (tag) => {
        const r = collectCommitments([], sources({ planned: [planned({ label: 'Deposit', amount: 500, currency_code: tag, due_date: day(5) })] }), {
            homeCurrency: 'GBP', rates: new Map([['USD', 0.8], ['EUR', 0.86]]), now: NOW,
        });
        expect(r.commitments.length + r.unresolved.length).toBe(1);
    });
});

// ─── 6. Bad rows ─────────────────────────────────────────────────────────────

describe('bad rows never crash and never sneak in as a bill', () => {
    const junkAmounts: [string, unknown][] = [['zero', 0], ['negative', -10], ['NaN', NaN], ['null', null], ['undefined', undefined], ['text', 'abc'], ['empty string', ''], ['Infinity', Infinity]];

    it.each(junkAmounts)('a subscription with %s amount is not a bill and is not an error', (_l, amount) => {
        const r = collectCommitments([sub({ name: 'X', amount: amount as never })], sources(), { homeCurrency: 'GBP', rates: new Map(), now: NOW });
        expect(r.commitments).toEqual([]);
    });

    it.each(junkAmounts.filter(([l]) => l !== 'Infinity'))('an obligation with %s amount is excluded as invalid and does not crash', (_l, amount) => {
        const inv = reconcile({ obligations: [ob({ name: 'X', total_amount: amount as never })] });
        expect(inv.commitments).toEqual([]);
        expect(inv.excluded.map(e => e.reason)).toEqual(['invalid']);
    });

    it.each(junkAmounts.filter(([l]) => !['negative', 'Infinity'].includes(l)))('a recurring row with %s amount is excluded as invalid', (_l, amount) => {
        const inv = reconcile({ recurring: [rec({ name: 'X', amount: amount as never })] });
        expect(inv.commitments).toEqual([]);
        expect(inv.excluded.map(e => e.reason)).toEqual(['invalid']);
    });

    it('numeric strings are numbers: "12.50"', () => {
        const r = collectCommitments(
            [sub({ name: 'A', amount: '12.50' })],
            sources({ obligations: [ob({ name: 'B', total_amount: '99.99' })], recurring: [rec({ name: 'C', amount: '7' })], planned: [planned({ label: 'D', amount: '30' as never })] }),
            { homeCurrency: 'GBP', rates: new Map(), now: NOW },
        );
        expect(r.commitments.map(c => [c.name, c.amount]).sort()).toEqual([['A', 12.5], ['B', 99.99], ['C', 7], ['D', 30]]);
    });

    // FINDING 6: handoff says collectCommitments names "each unconvertible or undated bill".
    // A subscription with a real amount but no (or an impossible) next_billing_date is dropped
    // by subscriptionCommitments without a trace, so the plan stays `validated` with the bill missing.
    it.each([[null], [undefined], ['not-a-date'], ['2026-02-31'], ['']])('an active subscription with next_billing_date %j is named as unresolved, not silently absent', (date) => {
        const r = collectCommitments([sub({ id: 'nodate', name: 'Gym', amount: 30, next_billing_date: date as never })], sources(), { homeCurrency: 'GBP', rates: new Map(), now: NOW });
        expect(r.commitments).toEqual([]);
        expect(r.unresolved).toEqual([expect.objectContaining({ id: 'subscription:nodate', name: 'Gym' })]);
    });

    // FINDING 6 (consequence): with the bill missing and unnamed, the planner still claims it is validated.
    it('a plan with an undated subscription is not marked validated', () => {
        const plan = planBudgetFromSpending({
            inputs: makeInputs({ subscriptions: [sub({ name: 'Gym', amount: 30, next_billing_date: null as never })] }),
            currentBudgets: {}, monthlyIncome: 3000, monthlyGoalsNeed: 0, currencySymbol: '£', categories: CATEGORIES.map(c => c.name),
        });
        expect(plan.validated).toBe(false);
    });

    it.each([[null], ['nope']])('an obligation / recurring row with a real amount and due date %j is named as unresolved (invalid)', (date) => {
        const r = collectCommitments([], sources({
            obligations: [ob({ id: 'o', name: 'Rent', total_amount: 500, next_due_date: date as never })],
            recurring: [rec({ id: 'r', name: 'Gym', amount: 30, next_due_date: date as never })],
        }), { homeCurrency: 'GBP', rates: new Map(), now: NOW });
        expect(r.unresolved.map(u => [u.id, u.reason]).sort()).toEqual([['obligation:o', 'invalid'], ['recurring_payment:r', 'invalid']]);
    });

    it('a £0 bill without a date is not worth naming', () => {
        const r = collectCommitments([], sources({ obligations: [ob({ name: 'Rent', total_amount: 0, next_due_date: null as never })] }), { homeCurrency: 'GBP', rates: new Map(), now: NOW });
        expect(r.unresolved).toEqual([]);
    });

    it('inactive and sample subscriptions, inactive obligations, cancelled and recorded planned rows are all ignored', () => {
        const r = collectCommitments(
            [sub({ name: 'Old', amount: 5, is_active: false }), sub({ name: 'Demo', amount: 5, is_sample: true })],
            sources({
                obligations: [ob({ name: 'Gone', total_amount: 50, is_active: false })],
                planned: [planned({ label: 'C', amount: 5, status: 'cancelled' }), planned({ label: 'R', amount: 5, status: 'recorded', transaction_id: 't1' })],
            }),
            { homeCurrency: 'GBP', rates: new Map(), now: NOW },
        );
        expect(r.commitments).toEqual([]);
        expect(r.unresolved).toEqual([]);
        expect(r.inventory.excluded.map(e => e.reason).sort()).toEqual(['inactive', 'not_pending', 'not_pending']);
    });

    it('an income-direction planned row is never a bill', () => {
        const inv = reconcile({ planned: [planned({ label: 'Wages', amount: 1000, direction: 'income' })] });
        expect(inv.commitments).toEqual([]);
    });

    it('an overdue unpaid planned expense is held once, today, not skipped', () => {
        const inv = reconcile({ planned: [planned({ label: 'Deposit', amount: 80, due_date: day(-20) })] });
        const o = commitmentOccurrences(inv.commitments, inv.funding, TODAY, dateOf(30));
        expect(o).toEqual([expect.objectContaining({ amount: 80, due: day(0) })]);
    });

    // QUESTION 5: a planned expense with a NULL amount (the type allows it) is silently skipped as 'invalid'
    // and not named, unlike an obligation/recurring row with a real amount and no date.
    it('QUESTION: a planned expense with a null amount is not named', () => {
        const r = collectCommitments([], sources({ planned: [planned({ label: 'Fee', amount: null })] }), { homeCurrency: 'GBP', rates: new Map(), now: NOW });
        expect(r.commitments).toEqual([]);
        expect(r.unresolved).toEqual([]);
    });

    // QUESTION 6: only subscriptions drop negative amounts; recurring and planned rows take
    // Math.abs, so a -£15 recurring row reserves £15.
    it('QUESTION: a negative recurring or planned amount is read as its absolute value', () => {
        const inv = reconcile({ recurring: [rec({ name: 'Gym', amount: -15 })], planned: [planned({ label: 'Fee', amount: -20, due_date: day(5) })] });
        expect(inv.commitments.map(c => c.amount).sort()).toEqual([15, 20]);
    });

    it('Savings-category subscriptions are money put aside, not a bill: excluded in any case and spelling', () => {
        for (const category of ['Savings', 'savings', 'SAVINGS', '  Savings  ']) {
            const r = analyse(makeInputs({ subscriptions: [sub({ name: 'Pot top-up', amount: 100, category })] }));
            expect(r.commitments).toEqual([]);
            expect(r.committedMonthly).toEqual({});
            expect(r.window.billsDue).toBe(0);
        }
    });

    it('a null/blank subscription category falls back to Subscriptions', () => {
        for (const category of [null, undefined, '']) {
            const r = analyse(makeInputs({ subscriptions: [sub({ name: 'Spotify', amount: 10, category: category as never })] }));
            expect(r.commitments[0].category).toBe('Subscriptions');
        }
    });

    // FINDING 7: a Savings-category subscription is excluded from the plan, yet if it is in a
    // foreign currency with no rate it is still reported as an unresolved bill. That flips
    // `validated` to false and removes every "fits" claim over a row the plan does not use.
    it('an excluded Savings subscription in a currency with no rate does not block validation', () => {
        const r = collectCommitments([sub({ name: 'ISA top-up', amount: 100, category: 'Savings', currency_code: 'EUR' })], sources(), { homeCurrency: 'GBP', rates: new Map(), now: NOW });
        expect(r.commitments).toEqual([]);
        expect(r.unresolved).toEqual([]);
    });

    it('names with odd case, punctuation, emoji and whitespace are carried through trimmed and never crash', () => {
        const names = ['  Rent  ', 'RENT!!!', '🏠 Rent 🏠', 'Rent\n', "O'Brien & Sons (Ltd.)", '日本語', 'a'.repeat(5000), '', '   ', '\u0000', '-'];
        const r = collectCommitments(
            names.map((n, i) => sub({ id: `s${i}`, name: n, amount: 5 + i })),
            sources({ obligations: names.map((n, i) => ob({ id: `o${i}`, name: n, total_amount: 7 + i })), recurring: names.map((n, i) => rec({ id: `r${i}`, name: n, amount: 9 + i })) }),
            { homeCurrency: 'GBP', rates: new Map(), now: NOW },
        );
        expect(r.commitments.length).toBeGreaterThan(0);
        expect(r.commitments.every(c => c.name === c.name.trim())).toBe(true);
    });

    it('commitmentKey: case, spacing and edge punctuation only', () => {
        expect(commitmentKey('  Netflix  ')).toBe('netflix');
        expect(commitmentKey('NETFLIX!!')).toBe('netflix');
        expect(commitmentKey('Net  flix')).toBe('net flix');
        expect(commitmentKey('"Disney+"')).toBe('disney');
        expect(commitmentKey(null)).toBe('');
        expect(commitmentKey(undefined)).toBe('');
        // A symbols-only name is its own key (so two "🏠" bills are one bill).
        expect(commitmentKey('🏠')).toBe('🏠');
        expect(commitmentKey('Rent 🏠')).toBe('rent');
    });

    it('a null name is carried as an empty string and is never equal to another null name (no false merge)', () => {
        const inv = reconcile({
            obligations: [ob({ name: null as never, total_amount: 50 })],
            recurring: [rec({ name: null, amount: 50 })],
        });
        expect(inv.commitments).toHaveLength(2);
    });

    it('rows missing every optional field still reconcile', () => {
        const inv = reconcileCommitments(
            { recurring: [{ id: 'r', name: 'X', amount: 5, next_due_date: day(3) }], obligations: [{ id: 'o', name: 'Y', total_amount: 5, next_due_date: day(3) }], pots: [{ id: 'p', amount_locked: 1 }], planned: [] },
            [{ amount: 5, next_billing_date: day(3) }],
            { homeCurrency: 'GBP', now: NOW },
        );
        expect(inv.commitments).toHaveLength(2);
    });

    it('a subscription row with no id gets a stable index-based id', () => {
        const rows = [{ name: 'A', amount: 5, next_billing_date: day(3) }, { name: 'B', amount: 6, next_billing_date: day(4) }];
        const got = subscriptionCommitments(rows, 'GBP').commitments.map(c => c.id);
        expect(got).toEqual(['subscription:0', 'subscription:1']);
    });

    it('a Date object as the billing date works the same as the string', () => {
        const a = subscriptionCommitments([sub({ name: 'A', amount: 5, next_billing_date: dateOf(3) })], 'GBP').commitments[0];
        const b = subscriptionCommitments([sub({ name: 'A', amount: 5, next_billing_date: day(3) })], 'GBP').commitments[0];
        expect(a.nextDue).toBe(b.nextDue);
    });

    it('an ISO timestamp as a due date keeps its calendar day', () => {
        const inv = reconcile({ obligations: [ob({ name: 'Rent', total_amount: 500, next_due_date: '2026-11-03T00:00:00.000Z' })] });
        expect(inv.commitments[0].nextDue).toBe('2026-11-03');
    });

    it('billing_day 0, negative, 99 or text falls back to the due date\'s day; 31 is capped', () => {
        for (const bd of [0, -4, 'x', null]) {
            const [c] = subscriptionCommitments([sub({ name: 'A', amount: 5, billing_day: bd as never, next_billing_date: '2026-11-17' })], 'GBP').commitments;
            expect(c.billingDay).toBe(17);
        }
        expect(subscriptionCommitments([sub({ name: 'A', amount: 5, billing_day: 99, next_billing_date: '2026-11-17' })], 'GBP').commitments[0].billingDay).toBe(31);
    });

    it('an unknown subscription cycle is monthly (the engine rule), including a quarterly string', () => {
        // QUESTION 7: 'quarterly'/'semi_annual' are not subscription cycles, so such a row bills as MONTHLY (the engine rule).
        for (const cycle of ['quarterly', 'daily', 'banana', null, undefined, '']) {
            const [c] = subscriptionCommitments([sub({ name: 'A', amount: 5, cycle: cycle as never })], 'GBP').commitments;
            expect(c.cadence).toBe('monthly');
        }
    });
});

// ─── 6b. Walking cadences, rate helpers, consumers ───────────────────────────

describe('walking every cadence over a year', () => {
    // Anchors on each of the next 31 days, so every billing day 1-31 is exercised and none is overdue.
    const anchors = Array.from({ length: 31 }, (_, i) => i);
    const walk = (cadence: CommitmentCadence, anchorOffset: number) => {
        const inv = reconcile({ obligations: [ob({ name: 'Bill', total_amount: 100, frequency: cadence, next_due_date: day(anchorOffset) })] });
        return commitmentOccurrences(inv.commitments, inv.funding, TODAY, dateOf(366)).map(o => o.due);
    };

    it.each([
        ['weekly', 7], ['biweekly', 14],
    ] as [CommitmentCadence, number][])('%s: exactly the charges that fit in a 366-day window, for an anchor on each of the next 31 days', (cadence, period) => {
        for (const anchor of anchors) {
            const dues = walk(cadence, anchor);
            expect(dues.length).toBe(Math.floor((365 - anchor) / period) + 1);
            expect(dues[0]).toBe(day(anchor));
            expect([...dues].sort()).toEqual(dues);
        }
    });

    it.each([
        ['monthly', 12, 13], ['quarterly', 4, 5], ['semi_annual', 2, 3], ['yearly', 1, 2],
    ] as [CommitmentCadence, number, number][])('%s: between %i and %i charges in a 366-day window for every billing day', (cadence, lo, hi) => {
        for (const anchor of anchors) {
            const dues = walk(cadence, anchor);
            expect(dues.length).toBeGreaterThanOrEqual(lo);
            expect(dues.length).toBeLessThanOrEqual(hi);
            expect([...dues].sort()).toEqual(dues);
            expect(new Set(dues).size).toBe(dues.length);
        }
    });

    it('a month-end bill keeps its day: Jan 31 monthly lands on the last day of short months and back on the 31st', () => {
        const inv = reconcile({ obligations: [ob({ name: 'Rent', total_amount: 500, frequency: 'monthly', next_due_date: '2026-10-31' })] });
        const dues = commitmentOccurrences(inv.commitments, inv.funding, TODAY, dateOf(366)).map(o => o.due);
        expect(dues.slice(0, 6)).toEqual(['2026-10-31', '2026-11-30', '2026-12-31', '2027-01-31', '2027-02-28', '2027-03-31']);
    });

    it('a leap-day yearly bill lands on 28 Feb in a common year and 29 Feb in the next leap year', () => {
        const inv = reconcile({ obligations: [ob({ name: 'Annual', total_amount: 100, frequency: 'yearly', next_due_date: '2028-02-29' })] });
        const dues = commitmentOccurrences(inv.commitments, inv.funding, new Date(2028, 0, 1), new Date(2033, 0, 1)).map(o => o.due);
        expect(dues[0]).toBe('2028-02-29');
        expect(dues[1]).toBe('2029-02-28');
        // The anchor day is kept (29), so a leap year returns to the 29th.
        expect(dues.includes('2032-02-29')).toBe(true);
    });

    it('an overdue unpaid bill is held once on today, then follows its cadence', () => {
        const inv = reconcile({ obligations: [ob({ name: 'Phone', total_amount: 20, frequency: 'monthly', next_due_date: '2026-03-12' })] });
        const dues = commitmentOccurrences(inv.commitments, inv.funding, TODAY, dateOf(60)).map(o => o.due);
        expect(dues).toEqual(['2026-10-30', '2026-11-12', '2026-12-12'].filter(d => d < day(60)));
    });

    it('a bill dated today is due today, a bill dated on the exclusive end is not in the window', () => {
        const inv = reconcile({ obligations: [ob({ name: 'A', total_amount: 5, frequency: 'yearly', next_due_date: day(0) }), ob({ name: 'B', total_amount: 5, frequency: 'yearly', next_due_date: day(10) })] });
        expect(commitmentOccurrences(inv.commitments, inv.funding, TODAY, dateOf(10)).map(o => o.name)).toEqual(['A']);
        expect(commitmentOccurrences(inv.commitments, inv.funding, TODAY, dateOf(11)).map(o => o.name)).toEqual(['A', 'B']);
        expect(commitmentOccurrences(inv.commitments, inv.funding, TODAY, TODAY)).toEqual([]);
    });
});

describe('exchange-rate helpers', () => {
    it('foreignCurrencies: unique, upper-case, never the home currency, blank codes ignored', () => {
        const codes = foreignCurrencies(
            sources({ recurring: [rec({ name: 'a', amount: 1, currency_code: 'usd' }), rec({ name: 'b', amount: 1, currency_code: 'USD' }), rec({ name: 'c', amount: 1, currency_code: 'gbp' }), rec({ name: 'd', amount: 1, currency_code: '' }), rec({ name: 'e', amount: 1, currency_code: null })] }),
            'GBP', [sub({ name: 's', amount: 1, currency_code: 'eur' })],
        );
        expect(codes.sort()).toEqual(['EUR', 'USD']);
    });

    it('fetchCommitmentRates: a rate that throws, is null, zero, negative or NaN is simply absent', async () => {
        const table: Record<string, () => Promise<number | null>> = {
            AAA: async () => 0.5, BBB: async () => { throw new Error('offline'); }, CCC: async () => null,
            DDD: async () => 0, EEE: async () => -2, FFF: async () => NaN, GGG: async () => Infinity,
        };
        const rates = await fetchCommitmentRates(Object.keys(table), 'GBP', async (from) => table[from]());
        expect([...rates.entries()]).toEqual([['AAA', 0.5]]);
    });
});

describe('consumers of the shared allocation', () => {
    // FINDING 8: the handoff says pot allocations round in the home currency's minor unit so OMR
    // keeps baisa, but the safe-to-spend engine calls allocatePotFunding(items, funding) without the
    // currency (lib/safeToSpend.ts:728), and usePlanWeek calls commitmentOccurrences without it
    // (hooks/usePlanWeek.ts:288). The default is GBP, so an OMR user's pot-funded bill is cut to pence.
    it('safe-to-spend keeps baisa on a pot-funded OMR bill', () => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { deriveSafeToSpend } = require('../../lib/safeToSpend');
        const inventory = reconcile({
            obligations: [ob({ name: 'Water', total_amount: 12.345, currency_code: 'OMR', frequency: 'monthly', next_due_date: day(3), associated_pot_id: 'pot1' })],
            pots: [{ id: 'pot1', amount_locked: 2.001 }],
        }, [], { home: 'OMR' });
        const result = deriveSafeToSpend({
            profile: { monthly_income: 500, monthly_budget: 300, currency_code: 'OMR', pay_frequency: 'monthly', pay_day: 19, next_payday: day(20), working_days_only: false, stretch_horizon_days: 30, manual_wallet_balance: 400 },
            transactions: [], totalLocked: 0, walletBalance: 400, now: NOW, homeCurrency: 'OMR', subscriptions: [], commitments: inventory,
        });
        expect(result.upcomingBills).toEqual([{ name: 'Water', amount: 10.344, due: day(3) }]);
    });

    it('for a GBP household the currency argument changes nothing (the default is GBP)', () => {
        const inv = reconcile({ obligations: [yearlyBill('pot1')], pots: [{ id: 'pot1', amount_locked: 300.555 }] });
        const a = commitmentOccurrences(inv.commitments, inv.funding, TODAY, dateOf(60));
        const b = commitmentOccurrences(inv.commitments, inv.funding, TODAY, dateOf(60), 'GBP');
        expect(a).toEqual(b);
    });
});

function yearlyBill(pot: string | null) {
    return ob({ name: 'Car insurance', total_amount: 400, frequency: 'yearly', next_due_date: day(15), associated_pot_id: pot });
}

describe('a dropped subscription must not take a valid copy with it', () => {
    // FINDING 6 (variant): activeSubKeys is built from every active subscription row, including
    // one that subscriptionCommitments then drops (no usable date). A manual recurring row with
    // the same name and a good date is dropped as its "shadow", so the bill is in neither list.
    it('an undated subscription plus a dated manual recurring row of the same name: the bill is counted or named', () => {
        const r = collectCommitments(
            [sub({ id: 'g', name: 'Gym', amount: 30, next_billing_date: null as never })],
            sources({ recurring: [rec({ name: 'Gym', amount: 30, source: 'manual' })] }),
            { homeCurrency: 'GBP', rates: new Map(), now: NOW },
        );
        expect(r.commitments.length + r.unresolved.length).toBeGreaterThanOrEqual(1);
    });

    // FINDING 6 (variant): same through an unconvertible subscription is fine (it is named), so the
    // gap is only for subscriptions the walk drops silently.
    it('a foreign subscription with no rate keeps its manual recurring twin out of the count but is itself named', () => {
        const r = collectCommitments(
            [sub({ id: 'g', name: 'Gym', amount: 30, currency_code: 'EUR' })],
            sources({ recurring: [rec({ name: 'Gym', amount: 30, source: 'manual' })] }),
            { homeCurrency: 'GBP', rates: new Map(), now: NOW },
        );
        expect(r.unresolved).toEqual([expect.objectContaining({ id: 'subscription:g', reason: 'needs_exchange_rate' })]);
    });
});

// ─── 7. Seeded random inputs: invariants ─────────────────────────────────────

interface Scenario {
    subscriptions: BudgetSubscriptionRow[];
    obligations: ObligationRow[];
    recurring: RecurringPaymentRow[];
    pots: PotRow[];
    planned: PlannedCashflow[];
    rates: [string, number][];
}

const NAME_POOL = ['Netflix', 'netflix ', 'Rent', 'RENT!', 'Gym', 'Spotify', 'Water bill', 'Council tax', 'Phone', 'Broadband',
    'Klarna Sofa', 'Disney+', 'Car insurance', 'MOT', '🏠 Flat', 'Stash AI Pro', 'Gym membership', 'Boiler cover', 'Nursery', 'Student loan'];
const VALID_AMOUNTS = [4.99, 9.99, 10.99, 10.99, 15, 30, 30, 45.5, 120, 500, 1000, 1234.56, 3.333, '12.50'];
const JUNK_AMOUNTS = [0, -5, NaN, null, 'abc'];
const SUB_CYCLES = ['weekly', 'biweekly', 'monthly', 'monthly', 'monthly', 'yearly', 'quarterly', null];
const FREQS = ['weekly', 'monthly', 'monthly', 'quarterly', 'semi_annual', 'yearly', 'biweekly', 'Fortnightly', 'annual', null, 'garbage'];
const DUE_OFFSETS = [-60, -3, 0, 1, 8, 8, 20, 45, 200, 380];

/** One reproducible household of bills. `junk` mixes in bad rows; `badSubDates` also drops subscription dates. */
function scenario(seed: number, opts: { junk?: boolean; badSubDates?: boolean; size?: number } = {}): Scenario {
    const rnd = mulberry32(seed * 7919 + 13);
    const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
    const chance = (p: number) => rnd() < p;
    const amount = () => (opts.junk && chance(0.12) ? pick(JUNK_AMOUNTS) : pick(VALID_AMOUNTS));
    const date = () => day(pick(DUE_OFFSETS));
    const size = opts.size ?? 1 + Math.floor(rnd() * 5);
    const out: Scenario = { subscriptions: [], obligations: [], recurring: [], pots: [], planned: [], rates: [['USD', 0.8]] };
    if (chance(0.5)) out.rates.push(['EUR', 0.86]);
    for (let i = 0; i < size; i++) {
        const bnpl = chance(0.2);
        const count = 1 + Math.floor(rnd() * 8);
        out.subscriptions.push({
            id: `S${seed}-${i}`, name: pick(NAME_POOL), merchant: null, amount: amount(), cycle: pick(SUB_CYCLES), billing_day: chance(0.5) ? null : 1 + Math.floor(rnd() * 31),
            next_billing_date: opts.badSubDates && chance(0.15) ? pick([null, 'bad', '']) : date(),
            is_active: !(opts.junk && chance(0.1)), is_sample: opts.junk ? chance(0.05) : false,
            currency_code: pick([null, null, null, 'GBP', 'USD', 'EUR', 'eur']), category: pick(['Subscriptions', 'Bills', 'Entertainment', 'Savings', null, 'Health']),
            is_bnpl: bnpl, bnpl_installment_count: bnpl ? count : null, bnpl_installments_paid: bnpl ? Math.floor(rnd() * (count + 1)) : 0,
        } as BudgetSubscriptionRow);
        const s = out.subscriptions[i];
        s.merchant = chance(0.5) ? s.name : null;
    }
    for (let i = 0; i < size; i++) {
        if (chance(0.7)) out.obligations.push({
            id: `O${seed}-${i}`, name: pick(NAME_POOL), total_amount: amount() as never, currency_code: pick(['GBP', 'USD', null]), frequency: pick(FREQS),
            next_due_date: date(), is_active: !(opts.junk && chance(0.1)), associated_pot_id: chance(0.4) ? pick(['pot1', 'pot2', 'pot3', 'ghost']) : null,
        });
        if (chance(0.5)) out.recurring.push({
            id: `R${seed}-${i}`, name: pick(NAME_POOL), amount: amount() as never, frequency: pick(FREQS), next_due_date: date(),
            currency_code: pick([null, null, 'USD', 'EUR']), source: pick(['manual', 'ai_detected', 'stash_pro', null]), is_bnpl: chance(0.1),
        });
        if (chance(0.4)) out.planned.push({
            id: `P${seed}-${i}`, label: pick(NAME_POOL), amount: amount() as never, direction: chance(0.1) ? 'income' : 'expense', source: 'bill',
            currency_code: chance(0.9) ? 'GBP' : 'USD', due_date: date(), status: pick(['planned', 'planned', 'planned', 'cancelled', 'recorded']),
            transaction_id: null, origin_key: null,
        } as PlannedCashflow);
    }
    for (const id of ['pot1', 'pot2', 'pot3']) if (chance(0.6)) out.pots.push({ id, amount_locked: pick([0, 50, 300, 1000, -10, null, '75.5']) as never });
    return out;
}

const toInputs = (s: Scenario, extra: { payday?: string | null; cash?: number | null } = {}): BudgetBuildInputs =>
    makeInputs({ subscriptions: s.subscriptions, obligations: s.obligations, recurring: s.recurring, pots: s.pots, planned: s.planned, rates: s.rates, ...extra });

const SEEDS = Array.from({ length: 400 }, (_, i) => i + 1);

/** Run `check` for every seed and fail with the first few offenders (seed + message). */
function forEachSeed(opts: { junk?: boolean; badSubDates?: boolean }, check: (s: Scenario, seed: number) => string | null) {
    const bad: string[] = [];
    for (const seed of SEEDS) {
        const msg = check(scenario(seed, opts), seed);
        if (msg) bad.push(`seed ${seed}: ${msg}`);
    }
    expect(bad.slice(0, 5)).toEqual([]);
}

const shuffled = <T,>(xs: T[], rnd: () => number): T[] => {
    const a = [...xs];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
};

const fingerprint = (inputs: BudgetBuildInputs) => {
    const r = analyse(inputs);
    return {
        commitments: r.commitments.map(c => [c.id, c.amount, c.monthly, c.steadyMonthly, c.category, c.cadence, c.endsOn]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
        committed: Object.entries(r.committedMonthly).sort(([a], [b]) => a.localeCompare(b)),
        unresolved: r.unresolved.map(u => [u.id, u.reason]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
        excluded: r.inventory.excluded.map(e => [e.id, e.reason]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
        window: { billsDue: r.window.billsDue, potFunded: r.window.potFunded, items: r.window.items.length },
    };
};

describe('invariants over 400 seeded random households', () => {
    it('same input gives the same output (run twice from fresh copies)', () => {
        forEachSeed({ junk: true, badSubDates: true }, (s, seed) => {
            const a = JSON.stringify(fingerprint(toInputs(s)));
            const b = JSON.stringify(fingerprint(toInputs(scenario(seed, { junk: true, badSubDates: true }))));
            return a === b ? null : 'outputs differ';
        });
    });

    it('does not mutate the rows it is given', () => {
        forEachSeed({ junk: true, badSubDates: true }, (s) => {
            const before = JSON.stringify(s);
            analyse(toInputs(s));
            return JSON.stringify(s) === before ? null : 'input rows were changed';
        });
    });

    it('never throws on bad rows (zero, negative, NaN, null, text, missing dates, unknown cadences)', () => {
        forEachSeed({ junk: true, badSubDates: true }, (s) => {
            try { analyse(toInputs(s)); return null; } catch (e) { return String(e); }
        });
    });

    it('shuffling the row order within each table gives the same commitments, totals and window', () => {
        forEachSeed({ junk: false }, (s, seed) => {
            const rnd = mulberry32(seed);
            const base = JSON.stringify(fingerprint(toInputs(s)));
            const mixed: Scenario = {
                ...s,
                subscriptions: shuffled(s.subscriptions, rnd), obligations: shuffled(s.obligations, rnd),
                recurring: shuffled(s.recurring, rnd), pots: shuffled(s.pots, rnd), planned: shuffled(s.planned, rnd),
            };
            return JSON.stringify(fingerprint(toInputs(mixed))) === base ? null : 'row order changed the result';
        });
    });

    it('shuffling also holds with junk rows mixed in', () => {
        forEachSeed({ junk: true }, (s, seed) => {
            const rnd = mulberry32(seed + 1000);
            const base = JSON.stringify(fingerprint(toInputs(s)));
            const mixed: Scenario = { ...s, subscriptions: shuffled(s.subscriptions, rnd), obligations: shuffled(s.obligations, rnd), recurring: shuffled(s.recurring, rnd), planned: shuffled(s.planned, rnd) };
            return JSON.stringify(fingerprint(toInputs(mixed))) === base ? null : 'row order changed the result';
        });
    });

    it('every monthly figure is finite and never negative; committed monthly is too', () => {
        forEachSeed({ junk: true, badSubDates: true }, (s) => {
            const r = analyse(toInputs(s));
            for (const c of r.commitments) {
                for (const v of [c.amount, c.monthly, c.steadyMonthly]) if (!Number.isFinite(v) || v < 0) return `${c.id} has ${v}`;
            }
            for (const [k, v] of Object.entries(r.committedMonthly)) if (!Number.isFinite(v) || v < 0) return `${k} committed ${v}`;
            for (const v of [r.window.billsDue, r.window.potFunded, r.window.essentials]) if (!Number.isFinite(v) || v < 0) return `window ${v}`;
            return null;
        });
    });

    it('per-category committed sums equal the total of the commitments\' monthly amounts (Savings aside)', () => {
        forEachSeed({ junk: true }, (s) => {
            const r = analyse(toInputs(s));
            const total = sum(r.commitments.filter(c => c.monthly > 0 && c.category !== 'Savings').map(c => c.monthly));
            const byCategory = sum(Object.values(r.committedMonthly));
            if (Math.abs(total - byCategory) > 0.005) return `by category ${byCategory} vs total ${total}`;
            // And the pure helper agrees with the pipeline.
            const again = budgetCommittedMonthly(r.commitments, 'GBP');
            return JSON.stringify(again) === JSON.stringify(r.committedMonthly) ? null : 'helper disagrees';
        });
    });

    it('every non-subscription source row ends up exactly once: a commitment or an exclusion', () => {
        forEachSeed({ junk: true, badSubDates: true }, (s) => {
            const r = analyse(toInputs(s));
            const placed = [...r.inventory.commitments.map(c => c.id), ...r.inventory.excluded.map(e => e.id)];
            const dupes = placed.filter((id, i) => placed.indexOf(id) !== i);
            if (dupes.length) return `placed twice: ${dupes.join(',')}`;
            const expected = [
                ...s.recurring.map(x => `recurring_payment:${x.id}`),
                ...s.obligations.map(x => `obligation:${x.id}`),
                ...s.planned.filter(x => x.direction === 'expense').map(x => `planned_cashflow:${x.id}`),
            ];
            const missing = expected.filter(id => !placed.includes(id));
            const extra = placed.filter(id => !expected.includes(id));
            return missing.length || extra.length ? `missing ${missing.join(',')} extra ${extra.join(',')}` : null;
        });
    });

    it('every active subscription with a real amount is a commitment, deliberately set aside (Savings), or named as unresolved', () => {
        forEachSeed({ junk: true }, (s) => {
            const r = analyse(toInputs(s));
            const have = new Set(r.commitments.map(c => c.id));
            const unresolved = new Set(r.unresolved.map(u => u.id));
            for (let i = 0; i < s.subscriptions.length; i++) {
                const row = s.subscriptions[i];
                const id = `subscription:${row.id}`;
                const raw = Number(row.amount);
                if (row.is_active === false || row.is_sample === true || !Number.isFinite(raw) || raw <= 0) {
                    if (have.has(id)) return `${id} should not be a bill`;
                    continue;
                }
                const left = row.is_bnpl === true && Number.isFinite(Number(row.bnpl_installment_count))
                    ? Math.max(0, Number(row.bnpl_installment_count) - (Number(row.bnpl_installments_paid) || 0)) : Infinity;
                if (left <= 0) { if (have.has(id)) return `${id} is a finished BNPL plan yet reserved`; continue; }
                const savings = String(row.category ?? '').trim().toLowerCase() === 'savings';
                if (savings && have.has(id)) return `${id} is Savings yet reserved`;
                if (!savings && !have.has(id) && !unresolved.has(id)) return `${id} vanished`;
                if (have.has(id) && unresolved.has(id)) return `${id} is both a bill and unresolved`;
            }
            return null;
        });
    });

    // Code review 2026-10-31, finding 1: an exact copy is due within a few days too.
    it('no exact copy survives across different tables (same name, amount, cadence and date)', () => {
        forEachSeed({ junk: false }, (s) => {
            const r = analyse(toInputs(s));
            const list = r.commitments;
            for (let i = 0; i < list.length; i++) {
                for (let j = i + 1; j < list.length; j++) {
                    const a = list[i], b = list[j];
                    if (a.source === b.source) continue;
                    const key = commitmentKey(a.name);
                    if (!key || key !== commitmentKey(b.name) || Math.abs(a.amount - b.amount) >= 0.005) continue;
                    const bothRecurring = a.cadence !== 'once' && b.cadence !== 'once';
                    const gap = Math.abs((new Date(a.nextDue).getTime() - new Date(b.nextDue).getTime()) / 86_400_000);
                    if (gap <= 3 && (!bothRecurring || a.cadence === b.cadence)) {
                        return `${a.id} and ${b.id} are the same bill "${a.name}" £${a.amount}`;
                    }
                }
            }
            return null;
        });
    });

    it('a finite plan never plans more than is left to pay, and falls due no more often than it has instalments left', () => {
        forEachSeed({ junk: false }, (s) => {
            const r = analyse(toInputs(s));
            for (const c of r.commitments) {
                if (!Number.isFinite(c.remaining)) continue;
                if (c.monthly > c.amount * c.remaining + 0.005) return `${c.id} plans ${c.monthly} > ${c.amount} × ${c.remaining}`;
                const occ = rawCommitmentOccurrences([c], TODAY, dateOf(366)).length;
                if (occ > c.remaining) return `${c.id} falls due ${occ} times with ${c.remaining} left`;
            }
            return null;
        });
    });

    it('the monthly plan sits between the steady average and the full bill', () => {
        forEachSeed({ junk: false }, (s) => {
            const r = analyse(toInputs(s));
            for (const c of r.commitments) {
                const finite = Number.isFinite(c.remaining);
                const floor = finite ? Math.min(c.steadyMonthly, c.amount * c.remaining) : c.steadyMonthly;
                if (c.monthly < floor - 0.011) return `${c.id} plans ${c.monthly} < steady ${floor}`;
                if (c.monthly > Math.max(c.steadyMonthly, c.amount) + 0.011) return `${c.id} plans ${c.monthly} > bill ${c.amount}`;
            }
            return null;
        });
    });

    it('pots: funded + still-to-find equals the gross bill; no pot pays out more than it holds', () => {
        forEachSeed({ junk: true }, (s) => {
            const r = analyse(toInputs(s));
            const gross = rawCommitmentOccurrences(r.commitments, TODAY, dateOf(366));
            const net = allocatePotFunding(gross, r.inventory.funding);
            const paid: Record<string, number> = {};
            for (let i = 0; i < net.length; i++) {
                const n = net[i];
                if (Math.abs(n.amount + n.funded - gross[i].amount) > 0.011) return `occurrence ${i} does not add up`;
                if (n.amount < 0 || n.funded < 0) return `occurrence ${i} went negative`;
                if (n.potId) paid[n.potId] = (paid[n.potId] ?? 0) + n.funded;
            }
            for (const [pot, v] of Object.entries(paid)) {
                if (v > (r.inventory.funding[pot] ?? 0) + 0.011 * net.length) return `pot ${pot} paid ${v} of ${r.inventory.funding[pot] ?? 0}`;
            }
            return null;
        });
    });

    it('the payment window adds up and is in date order', () => {
        forEachSeed({ junk: true }, (s) => {
            const r = analyse(toInputs(s, { payday: day(14), cash: 500 }));
            const w = r.window;
            if (Math.abs(sum(w.items.map(i => i.amount)) - w.billsDue) > 0.011) return 'billsDue is not the sum of items';
            if (Math.abs(sum(w.items.map(i => i.funded)) - w.potFunded) > 0.011) return 'potFunded is not the sum of items';
            for (let i = 1; i < w.items.length; i++) if (w.items[i - 1].due > w.items[i].due) return 'items out of order';
            if (w.items.some(i => i.due < w.from || i.due >= w.until)) return 'an item falls outside the window';
            if (w.cash != null && w.left != null && Math.abs(w.left - (w.cash - w.billsDue - w.essentials)) > 0.011) return 'left does not add up';
            return null;
        });
    });

    it('a window that ends later never holds less than a shorter one', () => {
        forEachSeed({ junk: false }, (s) => {
            const r = analyse(toInputs(s));
            const total = (days: number) => sum(commitmentOccurrences(r.commitments, r.inventory.funding, TODAY, dateOf(days)).map(o => o.amount));
            return total(30) <= total(60) + 0.011 && total(60) <= total(120) + 0.011 ? null : 'a longer window held less';
        });
    });

    it('a bill needing a missing rate is never also a priced commitment', () => {
        forEachSeed({ junk: true }, (s) => {
            const noEur = { ...s, rates: s.rates.filter(([c]) => c !== 'EUR') };
            const r = analyse(toInputs(noEur));
            const ids = new Set(r.commitments.map(c => c.id));
            for (const u of r.unresolved) if (ids.has(u.id)) return `${u.id} is unresolved and priced`;
            for (const row of [...s.subscriptions, ...s.recurring]) {
                const cur = String(row.currency_code ?? '').toUpperCase();
                if (cur !== 'EUR') continue;
                const id = 'cadence' in row || 'merchant' in row ? `subscription:${row.id}` : `recurring_payment:${row.id}`;
                if (ids.has(id)) return `${id} priced in EUR without a EUR rate`;
            }
            return null;
        });
    });

    it('currency invariance: a home-currency-only household is unchanged by the rates available', () => {
        forEachSeed({ junk: false }, (s) => {
            const homeOnly: Scenario = {
                ...s,
                subscriptions: s.subscriptions.map(x => ({ ...x, currency_code: null })),
                recurring: s.recurring.map(x => ({ ...x, currency_code: null })),
                planned: s.planned.map(x => ({ ...x, currency_code: 'GBP' })),
            };
            const a = JSON.stringify(fingerprint(toInputs({ ...homeOnly, rates: [] })));
            const b = JSON.stringify(fingerprint(toInputs({ ...homeOnly, rates: [['USD', 0.5], ['EUR', 3]] })));
            return a === b ? null : 'rates changed a home-currency household';
        });
    });

    it('scaling every amount by 10 scales every monthly planning amount by 10 (money is linear)', () => {
        forEachSeed({ junk: false }, (s) => {
            const scale = (n: unknown) => Number(n) * 10;
            const big: Scenario = {
                ...s,
                subscriptions: s.subscriptions.map(x => ({ ...x, amount: scale(x.amount) })),
                obligations: s.obligations.map(x => ({ ...x, total_amount: scale(x.total_amount) })),
                recurring: s.recurring.map(x => ({ ...x, amount: scale(x.amount) })),
                planned: s.planned.map(x => ({ ...x, amount: scale(x.amount) })),
                pots: s.pots.map(x => ({ ...x, amount_locked: x.amount_locked == null ? null : scale(x.amount_locked) })),
            };
            const a = analyse(toInputs(s));
            const b = analyse(toInputs(big));
            if (a.commitments.length !== b.commitments.length) return 'commitment count changed with scale';
            for (const c of a.commitments) {
                const d = b.commitments.find(x => x.id === c.id);
                if (!d) return `${c.id} missing when scaled`;
                // Converted amounts are rounded to the penny before a weekly × 4.33, so allow a few pence of rounding.
                if (Math.abs(d.monthly - c.monthly * 10) > 0.3) return `${c.id}: ${c.monthly} × 10 != ${d.monthly}`;
            }
            return null;
        });
    });
});

// ─── 8. Scale ────────────────────────────────────────────────────────────────

describe('scale', () => {
    function bigHousehold(n: number): Scenario {
        const big = scenario(1, { size: 1 });
        const rnd = mulberry32(99);
        const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
        const names = Array.from({ length: Math.ceil(n / 2) }, (_, i) => `Bill number ${i}`);
        const out: Scenario = { subscriptions: [], obligations: [], recurring: [], pots: [{ id: 'pot1', amount_locked: 5000 }], planned: [], rates: [['USD', 0.8]] };
        for (let i = 0; i < n; i++) {
            const kind = i % 4;
            const name = pick(names);
            const amt = 5 + Math.floor(rnd() * 400);
            if (kind === 0) out.subscriptions.push({ ...big.subscriptions[0], id: `bs${i}`, name, merchant: name, amount: amt, cycle: pick(['weekly', 'monthly', 'yearly']), is_bnpl: false, is_active: true, is_sample: false, currency_code: null, category: 'Subscriptions', next_billing_date: day(-5 + Math.floor(rnd() * 60)) });
            else if (kind === 1) out.obligations.push({ id: `bo${i}`, name, total_amount: amt, currency_code: 'GBP', frequency: pick(['weekly', 'monthly', 'quarterly', 'yearly']), next_due_date: day(Math.floor(rnd() * 90)), is_active: true, associated_pot_id: i % 8 === 1 ? 'pot1' : null });
            else if (kind === 2) out.recurring.push({ id: `br${i}`, name, amount: amt, frequency: pick(['weekly', 'monthly', 'yearly']), next_due_date: day(Math.floor(rnd() * 60)), currency_code: null, source: 'manual', is_bnpl: false });
            else out.planned.push({ id: `bp${i}`, label: name, amount: amt, direction: 'expense', source: 'bill', currency_code: 'GBP', due_date: day(Math.floor(rnd() * 120)), status: 'planned' } as PlannedCashflow);
        }
        return out;
    }

    it.each([[500], [1000], [2000]])('%i commitments reconcile, plan and window in good time', (n) => {
        const s = bigHousehold(n);
        const t0 = Date.now();
        const r = analyse(toInputs(s, { payday: day(20), cash: 1000 }));
        const ms = Date.now() - t0;
        // Reported in the stress run; a generous ceiling so a slow CI box does not flake.
        console.log(`scale: ${n} rows → ${r.commitments.length} commitments in ${ms} ms`);
        expect(r.commitments.length).toBeGreaterThan(n * 0.5);
        expect(ms).toBeLessThan(10_000);
        expect(Number.isFinite(sum(Object.values(r.committedMonthly)))).toBe(true);
    });

    it('reconcileCommitments alone on 5,000 rows stays under 15 s', () => {
        const s = bigHousehold(5000);
        const t0 = Date.now();
        const inv = reconcile({ obligations: s.obligations, recurring: s.recurring, planned: s.planned, pots: s.pots }, s.subscriptions);
        const ms = Date.now() - t0;
        console.log(`scale: reconcile 5000 rows → ${inv.commitments.length} commitments in ${ms} ms`);
        expect(ms).toBeLessThan(15_000);
    });

    it('a yearly walk over 600 weekly bills (31k occurrences) finishes quickly', () => {
        const weekly: Commitment[] = Array.from({ length: 600 }, (_, i) => ({
            id: `obligation:w${i}`, source: 'obligation' as const, name: `Weekly ${i}`, amount: 10 + (i % 90), cadence: 'weekly' as const,
            nextDue: day(i % 28), billingDay: 1, remaining: Infinity, holdOverdue: true, fundingPotId: i % 5 === 0 ? 'pot1' : null,
        }));
        const t0 = Date.now();
        const occ = commitmentOccurrences(weekly, { pot1: 5000 }, TODAY, dateOf(366));
        const ms = Date.now() - t0;
        console.log(`scale: ${weekly.length} weekly bills → ${occ.length} occurrences in ${ms} ms`);
        expect(ms).toBeLessThan(5_000);
    });
});

// ─── 9. More properties: copies are a no-op, distinct bills never merge ───────

describe('reconciliation properties', () => {
    const grossOf = (inputs: BudgetBuildInputs) => {
        const r = analyse(inputs);
        return JSON.stringify({
            committed: Object.entries(r.committedMonthly).sort(([a], [b]) => a.localeCompare(b)),
            window: r.window.billsDue,
            funded: r.window.potFunded,
            unresolved: r.unresolved.map(u => u.id).sort(),
            monthlyTotal: money(sum(r.commitments.map(c => c.monthly))),
        });
    };

    it('typing an obligation in again as a manual recurring row, with the same name, amount and cadence, changes nothing', () => {
        forEachSeed({ junk: false }, (s) => {
            const copies: RecurringPaymentRow[] = s.obligations
                .filter(o => o.is_active !== false && Number(o.total_amount) > 0)
                .map((o, i) => ({ id: `copy-r${i}`, name: o.name, amount: Number(o.total_amount), frequency: o.frequency, next_due_date: o.next_due_date, currency_code: null, source: 'manual', is_bnpl: false }));
            const base = grossOf(toInputs(s));
            const withCopies = grossOf(toInputs({ ...s, recurring: [...s.recurring, ...copies] }));
            return base === withCopies ? null : 'a recurring copy changed the totals';
        });
    });

    it('typing an obligation in again as a planned one-off on its due date changes nothing', () => {
        forEachSeed({ junk: false }, (s) => {
            const copies: PlannedCashflow[] = s.obligations
                .filter(o => o.is_active !== false && Number(o.total_amount) > 0)
                .map((o, i) => ({ id: `copy-p${i}`, label: String(o.name), amount: Number(o.total_amount), direction: 'expense', source: 'bill', currency_code: 'GBP', due_date: String(o.next_due_date), status: 'planned' } as PlannedCashflow));
            const base = grossOf(toInputs(s));
            const withCopies = grossOf(toInputs({ ...s, planned: [...s.planned, ...copies] }));
            return base === withCopies ? null : 'a planned copy changed the totals';
        });
    });

    it('a bank-import companion row next to any subscription changes nothing', () => {
        forEachSeed({ junk: false }, (s) => {
            const copies: RecurringPaymentRow[] = s.subscriptions.map((x, i) => ({
                id: `copy-c${i}`, name: String(x.merchant ?? x.name), amount: Number(x.amount) || 0, frequency: String(x.cycle ?? 'monthly'),
                next_due_date: String(x.next_billing_date), currency_code: x.currency_code ?? null, source: 'ai_detected', is_bnpl: false,
            }));
            const base = grossOf(toInputs(s));
            const withCopies = grossOf(toInputs({ ...s, recurring: [...s.recurring, ...copies] }));
            return base === withCopies ? null : 'a companion row changed the totals';
        });
    });

    it('distinct bills sharing a name never merge: obligation + recurring + planned with amounts £1+ apart are all kept', () => {
        const rnd = mulberry32(4242);
        for (let i = 0; i < 300; i++) {
            const a = 10 + Math.floor(rnd() * 500);
            const amounts = [a, a + 1 + Math.floor(rnd() * 50), a + 100 + Math.floor(rnd() * 50)];
            const cadences = ['monthly', 'weekly', 'yearly', 'quarterly'];
            const inv = reconcile({
                obligations: [ob({ name: 'Flat', total_amount: amounts[0], frequency: cadences[Math.floor(rnd() * 4)] })],
                recurring: [rec({ name: 'Flat', amount: amounts[1], frequency: cadences[Math.floor(rnd() * 4)] })],
                planned: [planned({ label: 'Flat', amount: amounts[2], due_date: day(8) })],
            });
            expect(inv.commitments).toHaveLength(3);
        }
    });

    // Code review 2026-10-31, finding 1: the same name, amount and cadence merge
    // only when the dates agree; on other days both are reserved and listed.
    it('a same-named copy merges only within a few days; otherwise both stay, listed for review', () => {
        const rnd = mulberry32(777);
        for (let i = 0; i < 300; i++) {
            const amount = Math.round((5 + rnd() * 900) * 100) / 100;
            const freq = ['monthly', 'weekly', 'yearly', 'quarterly', 'semi_annual'][Math.floor(rnd() * 5)];
            const [d1, d2] = [Math.floor(rnd() * 60), Math.floor(rnd() * 60)];
            const inv = reconcile({
                obligations: [ob({ name: 'Bill', total_amount: amount, frequency: freq, next_due_date: day(d1) })],
                recurring: [rec({ name: 'bill', amount, frequency: freq, next_due_date: day(d2) })],
            });
            if (Math.abs(d1 - d2) <= 3) {
                expect(inv.commitments.map(c => c.source)).toEqual(['obligation']);
                expect(inv.possibleDuplicates).toEqual([]);
            } else {
                expect(inv.commitments.map(c => c.source).sort()).toEqual(['obligation', 'recurring_payment']);
                expect(inv.possibleDuplicates).toHaveLength(1);
            }
        }
    });

    it('each reconcile result is partitioned: no id is both a commitment and excluded, none appears twice', () => {
        forEachSeed({ junk: true, badSubDates: true }, (s) => {
            const inv = reconcileCommitments(
                sources({ recurring: s.recurring, obligations: s.obligations, pots: s.pots, planned: s.planned }), s.subscriptions,
                { homeCurrency: 'GBP', rates: new Map(s.rates), now: NOW },
            );
            const ids = [...inv.commitments.map(c => c.id), ...inv.excluded.map(e => e.id)];
            return new Set(ids).size === ids.length ? null : 'an id appears twice';
        });
    });

    // QUESTION 9: commitmentCategoryFromName only returns Housing or Bills, so a planned one-off such as
    // a holiday or a birthday party is saved toward inside "Bills" (£3,000 over 10 months = about £300 a month).
    it('QUESTION: a far-off planned "Holiday" is planned monthly inside Bills', () => {
        const r = analyse(makeInputs({ payday: day(20), planned: [planned({ label: 'Holiday', amount: 3000, due_date: day(300), source: 'other' })] }));
        expect(r.commitments[0].category).toBe('Bills');
        expect(r.committedMonthly.Bills).toBeGreaterThan(250);
    });
});

// ─── 10. Daylight-saving clocks ──────────────────────────────────────────────
//
// Jest here runs in the host time zone (Europe/London on this machine, so the 28 Mar 2027 change
// falls inside the year walked). process.env.TZ cannot be switched inside a Jest worker, so other
// zones are exercised from outside: TZ=America/New_York npx jest <this file> (and Pacific/Auckland,
// Australia/Lord_Howe), which the report records.

describe('calendar walking is stable across clock changes', () => {
    const ymd = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));

    it('weekly and month-end bills step whole calendar days with no skips or repeats over a year that crosses clock changes', () => {
        const from = new Date(2026, 9, 30);
        const until = new Date(2027, 10, 30);
        const weekly: Commitment = { id: 'obligation:w', source: 'obligation', name: 'W', amount: 10, cadence: 'weekly', nextDue: '2026-10-30', billingDay: 30, remaining: Infinity, holdOverdue: true, fundingPotId: null };
        const monthly: Commitment = { ...weekly, id: 'obligation:m', name: 'M', cadence: 'monthly', nextDue: '2026-10-31', billingDay: 31 };
        const w = rawCommitmentOccurrences([weekly], from, until).map(o => o.due);
        const m = rawCommitmentOccurrences([monthly], from, until).map(o => o.due);
        for (let i = 1; i < w.length; i++) expect((ymd(w[i]) - ymd(w[i - 1])) / 86_400_000).toBe(7);
        expect(w.length).toBe(Math.floor((Date.UTC(2027, 10, 30) - Date.UTC(2026, 9, 30) - 1) / (7 * 86_400_000)) + 1);
        expect(m).toHaveLength(13);
        expect(m.slice(0, 6)).toEqual(['2026-10-31', '2026-11-30', '2026-12-31', '2027-01-31', '2027-02-28', '2027-03-31']);
    });

    it.each([
        ['UK clocks go back (25 Oct 2026)', new Date(2026, 9, 23, 12), new Date(2026, 9, 27)],
        ['US clocks go back (1 Nov 2026)', new Date(2026, 9, 30, 12), new Date(2026, 10, 3)],
        ['US clocks go forward (14 Mar 2027)', new Date(2027, 2, 12, 12), new Date(2027, 2, 16)],
        ['UK clocks go forward (28 Mar 2027)', new Date(2027, 2, 26, 12), new Date(2027, 2, 30)],
    ])('%s: four calendar days are four days of essentials', (_label, now, until) => {
        const r = buildPaymentWindow({
            commitments: [], funding: {}, now, until, untilIsPayday: true, cash: 100, essentialMonthly: 304.4, homeCurrency: 'GBP',
        });
        // £304.40 a month is £10 a day over 30.44 days.
        expect(r.essentials).toBe(40);
        expect(r.from).toBe(isoOf(new Date(now.getFullYear(), now.getMonth(), now.getDate())));
    });

    it('a weekly bill due the Saturday before the clocks change is still due 7 days later', () => {
        const occ = rawCommitmentOccurrences(
            [{ id: 'obligation:w', source: 'obligation', name: 'W', amount: 10, cadence: 'weekly', nextDue: '2027-03-27', billingDay: 27, remaining: Infinity, holdOverdue: true, fundingPotId: null }],
            new Date(2027, 2, 20), new Date(2027, 3, 12),
        ).map(o => o.due);
        expect(occ).toEqual(['2027-03-27', '2027-04-03', '2027-04-10']);
    });
});
