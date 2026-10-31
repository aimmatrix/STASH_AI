/**
 * __tests__/stress/budgetBuilder.stress.test.ts
 *
 * Stress tests for "Build from spending" and Rebalance (review
 * docs/reviews/build-from-spending-review-and-proposal-2026-10-30.md, handoff
 * docs/reviews/build-from-spending-implementation-handoff-2026-10-30.md).
 *
 * Code under test: lib/spendingAudit.ts buildBudgetFromAudit, lib/budgetPlan.ts
 * planBudgetFromSpending, lib/budgetRestructure.ts buildRestructureProposal,
 * lib/budgetInputs.ts personalGoalsMonthlyNeed.
 *
 * Every test asserts what the SPEC says should be true, not what the code does.
 * A test left failing carries a `// FINDING n:` comment above it. Synthetic
 * values only; seeded PRNG (mulberry32), so every run is identical.
 */

import { CATEGORIES } from '../../constants/Categories';
import { currencyMinorUnitFactor, roundMoney } from '../../constants/Currencies';
import { budgetCommitmentsFromInputs, personalGoalsMonthlyNeed, type BudgetBuildInputs } from '../../lib/budgetInputs';
import { BUDGET_PLAN_NOTES, planBudgetFromSpending, type BudgetPlan } from '../../lib/budgetPlan';
import { buildRestructureProposal, computeMonthlyGoalContribution, fillReasonPart, obligationBudgetCategory } from '../../lib/budgetRestructure';
import type { ObligationRow } from '../../lib/commitmentInventory';
import {
    auditSpending,
    BUILD_FROM_SPENDING_NOTES,
    buildBudgetFromAudit,
    commitmentCategoryFromName,
    fillBuildNote,
    type AuditTransaction,
    type NotePart,
} from '../../lib/spendingAudit';

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

// ─── Seeded randomness ───────────────────────────────────────────────────────

function mulberry32(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
class Rng {
    private next: () => number;
    constructor(readonly seed: number) { this.next = mulberry32(seed); }
    float(lo = 0, hi = 1) { return lo + this.next() * (hi - lo); }
    int(lo: number, hi: number) { return lo + Math.floor(this.next() * (hi - lo + 1)); }
    chance(p: number) { return this.next() < p; }
    pick<T>(items: readonly T[]): T { return items[Math.floor(this.next() * items.length)]; }
    money(lo: number, hi: number) { return Math.round(this.float(lo, hi) * 100) / 100; }
    shuffle<T>(items: readonly T[]): T[] {
        const out = [...items];
        for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(this.next() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
        return out;
    }
}

// ─── Fixtures ────────────────────────────────────────────────────────────────

const CATEGORY_NAMES = CATEGORIES.map(c => c.name);
const NEEDS = ['Housing', 'Bills', 'Transport', 'Health', 'Food'];
const WANTS = CATEGORY_NAMES.filter(c => !NEEDS.includes(c) && c !== 'Savings');
// Friday 30 October 2026, noon.
const NOW = new Date(2026, 9, 30, 12, 0, 0);
const day = (offset: number) => {
    const d = new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() + offset);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
let seq = 0;
const spend = (date: string, category: string, amount: number, merchant: string, extra: Partial<AuditTransaction> = {}): AuditTransaction => ({
    id: `t${++seq}`, amount: -amount, category, merchant, created_at: `${date}T12:00:00.000Z`, type: 'expense', ...extra,
});
const credit = (date: string, amount: number, merchant: string): AuditTransaction => ({
    id: `t${++seq}`, amount, category: 'Income', merchant, created_at: `${date}T12:00:00.000Z`, type: 'income',
});

/** Steady monthly spend per category, Jul-Sep, from the 1st (no partial-month scaling, not stale, 18 purchases a category). */
function steady(cats: Record<string, number>, months = ['07', '08', '09']): AuditTransaction[] {
    const rows: AuditTransaction[] = [];
    for (const m of months) for (const [c, total] of Object.entries(cats)) {
        for (const d of [1, 5, 9, 13, 17, 21]) rows.push(spend(`2026-${m}-${String(d).padStart(2, '0')}`, c, total / 6, `${c} shop`));
    }
    return rows;
}

function makeInputs(over: {
    transactions?: AuditTransaction[];
    subscriptions?: any[];
    obligations?: ObligationRow[];
    recurring?: any[];
    pots?: any[];
    planned?: any[];
    rates?: [string, number][];
    cash?: number | null;
    payday?: string | null;
    homeCurrency?: string;
} = {}): BudgetBuildInputs {
    return {
        now: NOW,
        homeCurrency: over.homeCurrency ?? 'GBP',
        transactions: over.transactions ?? [],
        historyStart: new Date(Date.UTC(2025, 9, 1)).toISOString(),
        subscriptions: over.subscriptions ?? [],
        sources: {
            recurring: over.recurring ?? [],
            obligations: over.obligations ?? [],
            pots: over.pots ?? [],
            planned: over.planned ?? [],
        },
        rates: new Map(over.rates ?? []),
        ratesCheckedAt: over.rates?.length ? NOW.toISOString() : null,
        cash: over.cash ?? null,
        payday: over.payday ?? null,
    };
}
const obligation = (over: Partial<ObligationRow> & { id: string; name: string; total_amount: number }): ObligationRow => ({
    currency_code: 'GBP', frequency: 'monthly', next_due_date: day(12), is_active: true, associated_pot_id: null, ...over,
});
const subscription = (over: Record<string, unknown> & { id: string; name: string; amount: number }) => ({
    merchant: over.name, cycle: 'monthly', category: 'Subscriptions', next_billing_date: day(8), is_active: true,
    is_sample: false, currency_code: null, ...over,
});

interface PlanOpts { currentBudgets?: Record<string, number>; monthlyIncome?: number | null; monthlyGoalsNeed?: number; sym?: string }
function plan(inputs: BudgetBuildInputs, o: PlanOpts = {}): BudgetPlan {
    return planBudgetFromSpending({
        inputs,
        currentBudgets: o.currentBudgets ?? {},
        monthlyIncome: o.monthlyIncome === undefined ? 3000 : (o.monthlyIncome as number),
        monthlyGoalsNeed: o.monthlyGoalsNeed ?? 0,
        currencySymbol: o.sym ?? '£',
        categories: CATEGORY_NAMES,
    });
}
const texts = (parts: readonly { text: string }[]) => parts.map(p => p.text);
const sum = (values: Iterable<number>) => { let s = 0; for (const v of values) s += v; return s; };
const N = BUDGET_PLAN_NOTES;
const B = BUILD_FROM_SPENDING_NOTES;

/** Every sentence a plan can show, after the tokens are filled. */
function allSentences(p: BudgetPlan): { where: string; text: string }[] {
    const out: { where: string; text: string }[] = [];
    const add = (where: string, parts: NotePart[]) => parts.forEach((part, i) => out.push({ where: `${where}[${i}]`, text: fillBuildNote([part]) }));
    add('adviceParts', p.adviceParts);
    add('checks', p.checks);
    if (p.windowNote) add('windowNote', [p.windowNote]);
    add('evidence', p.evidence);
    for (const [category, part] of Object.entries(p.reasons)) add(`reasons.${category}`, [part]);
    return out;
}
const BAD_TEXT = /\{[^}]*\}|NaN|undefined|Infinity|-\s?[£€$]|-OMR/;
const MINOR_EPS = 1e-6;
const isMinor = (n: number, ccy: string) => Math.abs(n * currencyMinorUnitFactor(ccy) - Math.round(n * currencyMinorUnitFactor(ccy))) < MINOR_EPS;

// ─── Scenario generator (Build) ──────────────────────────────────────────────

interface Scenario {
    seed: number;
    ccy: 'GBP' | 'EUR' | 'OMR';
    sym: string;
    inputs: BudgetBuildInputs;
    opts: Required<Pick<PlanOpts, 'currentBudgets' | 'monthlyGoalsNeed'>> & { monthlyIncome: number };
}

function genScenario(seed: number): Scenario {
    const rng = new Rng(seed);
    const ccy = rng.pick(['GBP', 'GBP', 'GBP', 'EUR', 'OMR'] as const);
    const k = ccy === 'OMR' ? 0.4 : 1;
    const sym = ccy === 'GBP' ? '£' : ccy === 'EUR' ? '€' : 'OMR ';
    const transactions: AuditTransaction[] = [];
    const months = rng.pick([[], ['09'], ['08', '09'], ['07', '08', '09'], ['05', '06', '07', '08', '09'], ['06', '07', '08', '09', '10'], ['01', '02', '03']]);
    const cats = ['Food', 'Transport', 'Housing', 'Bills', 'Health', 'Shopping', 'Entertainment', 'Subscriptions', 'Other'];
    for (const m of months) {
        for (const c of cats) {
            if (!rng.chance(0.6)) continue;
            const count = c === 'Housing' ? 1 : rng.int(1, 7);
            for (let i = 0; i < count; i++) {
                const amount = c === 'Housing' ? rng.money(300, 1400) * k : rng.money(3, 120) * k;
                transactions.push(spend(`2026-${m}-${String(rng.int(1, 28)).padStart(2, '0')}`, c, Math.max(0.01, amount), c === 'Housing' ? 'Landlord' : `${c} merchant ${i % 3}`));
            }
        }
        if (rng.chance(0.4)) transactions.push(credit(`2026-${m}-25`, rng.money(1000, 4000) * k, 'Employer'));
    }
    const obligations: ObligationRow[] = [];
    const bills = ['Rent', 'Council tax', 'Car insurance', 'Phone contract', 'Gym', 'Mortgage', 'Loan payment'];
    for (let i = 0, n = rng.int(0, 3); i < n; i++) {
        obligations.push(obligation({
            id: `o${i}`, name: bills[rng.int(0, bills.length - 1)] + (i ? ` ${i}` : ''),
            total_amount: rng.money(20, 1200) * k, frequency: rng.pick(['monthly', 'monthly', 'yearly', 'quarterly', 'weekly']),
            next_due_date: day(rng.int(-5, 60)),
        }));
    }
    const rates: [string, number][] = [];
    if (rng.chance(0.7)) rates.push(['EUR', 0.86], ['USD', 0.79], ['GBP', 1], ['OMR', 1.9]);
    const subscriptions: any[] = [];
    for (let i = 0, n = rng.int(0, 3); i < n; i++) {
        subscriptions.push(subscription({
            id: `s${i}`, name: `Service ${i}`, amount: rng.money(2, 60) * k, cycle: rng.pick(['monthly', 'monthly', 'weekly', 'yearly']),
            category: rng.pick(['Subscriptions', 'Subscriptions', 'Bills', 'Entertainment', 'Health']),
            currency_code: rng.pick([null, null, 'EUR', 'USD']), next_billing_date: day(rng.int(1, 28)),
        }));
    }
    const currentBudgets: Record<string, number> = {};
    if (rng.chance(0.7)) for (const c of CATEGORY_NAMES) if (rng.chance(0.5)) currentBudgets[c] = rng.money(10, c === 'Housing' ? 1500 : 500) * k;
    const monthlyIncome = rng.chance(0.08) ? 0 : rng.money(500, 6000) * k;
    const monthlyGoalsNeed = rng.chance(0.5) ? 0 : rng.float(10, 1500) * k;
    const inputs = makeInputs({
        transactions, obligations, subscriptions, rates, homeCurrency: ccy,
        cash: rng.chance(0.5) ? rng.money(0, 4000) * k : null, payday: rng.chance(0.6) ? day(rng.int(1, 28)) : null,
    });
    return { seed, ccy, sym, inputs, opts: { currentBudgets, monthlyIncome, monthlyGoalsNeed } };
}

const SCENARIO_COUNT = 400;
const SCENARIOS = Array.from({ length: SCENARIO_COUNT }, (_, i) => genScenario(1000 + i));
const planOf = (s: Scenario) => plan(s.inputs, { ...s.opts, sym: s.sym });
interface Outcome { s: Scenario; p?: BudgetPlan; error?: unknown }
let OUTCOMES: Outcome[] = [];
beforeAll(() => {
    OUTCOMES = SCENARIOS.map((s): Outcome => {
        try { return { s, p: planOf(s) }; } catch (error) { return { s, error }; }
    });
});

/** Run `fn` over every outcome that produced a plan; return the first violations. */
function violations(fn: (o: Outcome & { p: BudgetPlan }) => string | null, limit = 6): string[] {
    const bad: string[] = [];
    for (const o of OUTCOMES) {
        if (!o.p) continue;
        const v = fn(o as Outcome & { p: BudgetPlan });
        if (v) bad.push(`seed=${o.s.seed} ${o.s.ccy} income=${o.s.opts.monthlyIncome} :: ${v}`);
        if (bad.length >= limit) break;
    }
    return bad;
}
const saved = (s: Scenario, category: string) => Math.max(0, Number(s.opts.currentBudgets[category]) || 0);

// ═════════════════════════════════════════════════════════════════════════════
// 1. Invariants over seeded random realistic inputs
// ═════════════════════════════════════════════════════════════════════════════

describe('invariants over 400 seeded random scenarios', () => {
    it('the scenarios cover every status (the generator is not degenerate)', () => {
        const seen = new Set(OUTCOMES.filter(o => o.p).map(o => o.p!.status));
        expect([...seen].sort()).toEqual(['need_more_history', 'no_history', 'over_income', 'ready']);
        expect(OUTCOMES.filter(o => o.p?.status === 'ready').length).toBeGreaterThan(80);
        expect(OUTCOMES.filter(o => o.p?.status === 'over_income').length).toBeGreaterThan(20);
    });

    it('never throws', () => {
        expect(OUTCOMES.filter(o => o.error).map(o => `seed=${o.s.seed} ${String((o.error as Error)?.stack ?? o.error).slice(0, 300)}`).slice(0, 5)).toEqual([]);
    });

    it('no limit is NaN, Infinity or negative, and a ready plan has exactly the editor\'s categories', () => {
        expect(violations(({ p }) => {
            if (!p.limits) return null;
            if (JSON.stringify(Object.keys(p.limits)) !== JSON.stringify(CATEGORY_NAMES)) return `keys ${Object.keys(p.limits)}`;
            const bad = Object.entries(p.limits).filter(([, v]) => !Number.isFinite(v) || v < 0);
            return bad.length ? `bad limits ${JSON.stringify(bad)}` : null;
        })).toEqual([]);
    });

    it('a ready plan never plans more than comes in (total limits including Savings <= income)', () => {
        expect(violations(({ p }) => {
            if (p.status !== 'ready' || !p.limits || p.audit.income <= 0) return null;
            const total = sum(Object.values(p.limits));
            return total > p.audit.income + 0.01 + 1e-9 ? `total ${total} > income ${p.audit.income}` : null;
        })).toEqual([]);
    });

    it('a ready plan that is validated is within income too (the case the editor shows as "fits")', () => {
        expect(violations(({ p }) => {
            if (p.status !== 'ready' || !p.validated || !p.limits || p.audit.income <= 0) return null;
            return sum(Object.values(p.limits)) > p.audit.income + 0.01 + 1e-9 ? 'validated plan over income' : null;
        })).toEqual([]);
    });

    it('a category\'s limit is never below the bills committed to it', () => {
        expect(violations(({ p }) => {
            if (p.status !== 'ready' || !p.limits) return null;
            const bad = Object.entries(p.committedMonthly).filter(([c, amount]) => (p.limits![c] ?? 0) + 1e-9 < amount);
            return bad.length ? `limit below committed: ${JSON.stringify(bad.map(([c, a]) => [c, a, p.limits![c]]))}` : null;
        })).toEqual([]);
    });

    it('saved essential (needs) limits never shrink', () => {
        expect(violations(({ s, p }) => {
            if (p.status !== 'ready' || !p.limits) return null;
            const bad = NEEDS.filter(c => saved(s, c) > 0
                && Math.round(p.limits![c] * currencyMinorUnitFactor(s.ccy)) < Math.round(saved(s, c) * currencyMinorUnitFactor(s.ccy)));
            return bad.length ? `shrunk ${JSON.stringify(bad.map(c => [c, saved(s, c), p.limits![c]]))}` : null;
        })).toEqual([]);
    });

    it('when essentials + bills cannot fit income the status is over_income, never a quietly cut plan', () => {
        // Independent lower bound on what must be planned: each needs category at
        // least its saved limit or its bills, each wants category at least its bills.
        expect(violations(({ s, p }) => {
            const income = p.audit.income;
            if (income <= 0 || p.status === 'no_history' || p.status === 'need_more_history') return null;
            const floor = sum(NEEDS.map(c => Math.max(saved(s, c), p.committedMonthly[c] ?? 0)))
                + sum(WANTS.map(c => p.committedMonthly[c] ?? 0));
            if (floor > income + 0.02) return p.status === 'over_income' ? null : `floor ${floor} > income ${income} but status ${p.status}`;
            return null;
        })).toEqual([]);
    });

    it('over_income: limits are null, the essentials are listed and add up to something', () => {
        expect(violations(({ p }) => {
            if (p.status !== 'over_income') return null;
            if (p.limits !== null) return 'limits not null';
            if (p.essentials.length === 0) return 'no essentials listed';
            // Needs, plus the bills inside flexible lines (FINDING 1): everything that cannot move.
            if (p.essentials.some(e => !(e.amount > 0))) return `odd essentials ${JSON.stringify(p.essentials)}`;
            const sorted = [...p.essentials].sort((a, b) => b.amount - a.amount);
            if (JSON.stringify(sorted) !== JSON.stringify(p.essentials)) return 'essentials not biggest first';
            return null;
        })).toEqual([]);
    });

    // FINDING 1 (medium, property form): over_income lists only the needs bucket, so a committed
    // Subscriptions/Entertainment/Other bill that is part of the gap is missing from "Essentials and
    // bills in this plan"; the listed lines then add up to LESS than income. See the explicit case in
    // 'essentials and saved limits'.
    it('over_income: the listed essentials account for the gap the note announces', () => {
        expect(violations(({ p }) => {
            if (p.status !== 'over_income' || p.audit.income <= 0) return null;
            const listed = sum(p.essentials.map(e => e.amount));
            return listed <= p.audit.income + 0.01 ? `listed ${listed} does not exceed income ${p.audit.income} (committed ${JSON.stringify(p.committedMonthly)})` : null;
        })).toEqual([]);
    });

    it('goals that do not fit are reported as a goal gap, and nothing flexible is left uncut while they are short', () => {
        expect(violations(({ s, p }) => {
            if (p.status !== 'ready' || !p.limits || p.audit.income <= 0) return null;
            const need = s.opts.monthlyGoalsNeed;
            const short = need - p.limits.Savings;
            const hasGap = texts(p.adviceParts).includes(B.goalGap);
            if (short > 0.52 && !hasGap) return `goals short by ${short.toFixed(2)} but no goalGap note`;
            if (hasGap && short < 0.4) return `goalGap shown but only ${short.toFixed(2)} short`;
            if (short > 0.52) {
                // goals come before flexible spending: any want above its bills is still there
                const flexLeft = sum(WANTS.map(c => Math.max(0, p.limits![c] - (p.committedMonthly[c] ?? 0))));
                if (flexLeft > 0.05) return `goal short by ${short.toFixed(2)} yet ${flexLeft.toFixed(2)} of flexible spending remains`;
            }
            return null;
        })).toEqual([]);
    });

    it('validated is false exactly when a required bill is unresolved, and then no sentence claims the plan fits', () => {
        expect(violations(({ p }) => {
            if (p.validated !== (p.unresolved.length === 0)) return 'validated mismatch';
            if (!p.validated) {
                const t = texts(p.adviceParts);
                if (t.includes(B.fits) || t.includes(B.spare)) return 'claims fits/spare while a bill is unresolved';
                if (p.windowNote && [N.windowFits, N.windowFits30, N.windowTight, N.windowTight30].includes(p.windowNote.text as never)) {
                    return 'window note claims fit while a bill is unresolved';
                }
            }
            return null;
        })).toEqual([]);
    });

    it('every sentence, after the tokens are filled, has no leftover {token}, NaN, undefined, Infinity or "-£"', () => {
        expect(violations(({ p }) => {
            const bad = allSentences(p).filter(x => BAD_TEXT.test(x.text));
            return bad.length ? `${bad[0].where}: ${bad[0].text}` : null;
        })).toEqual([]);
    });

    it('limits are whole minor units of the home currency (2 decimals GBP/EUR, 3 for OMR)', () => {
        expect(violations(({ s, p }) => {
            if (!p.limits) return null;
            const bad = Object.entries(p.limits).filter(([, v]) => !isMinor(v, s.ccy));
            return bad.length ? `not minor units: ${JSON.stringify(bad)}` : null;
        })).toEqual([]);
    });

    it('is deterministic: the same input gives a deep-equal plan, with reasons and checks in the same order', () => {
        const bad: string[] = [];
        for (const o of OUTCOMES.slice(0, 150)) {
            if (!o.p) continue;
            const again = planOf(o.s);
            if (JSON.stringify(again) !== JSON.stringify(o.p)) bad.push(`seed=${o.s.seed}`);
            expect(Object.keys(again.reasons)).toEqual(Object.keys(o.p.reasons));
            expect(texts(again.checks)).toEqual(texts(o.p.checks));
        }
        expect(bad).toEqual([]);
    });

    it('does not depend on the order the unordered queries return rows (subscriptions, bills); transactions keep the loader\'s (created_at, id) order', () => {
        const bad: string[] = [];
        for (const o of OUTCOMES.slice(0, 200)) {
            if (!o.p) continue;
            const rng = new Rng(o.s.seed ^ 0x5bd1e995);
            const i = o.s.inputs;
            const shuffled: BudgetBuildInputs = {
                ...i,
                subscriptions: rng.shuffle(i.subscriptions),
                sources: { ...i.sources, obligations: rng.shuffle(i.sources.obligations) },
            };
            const q = plan(shuffled, { ...o.s.opts, sym: o.s.sym });
            if (q.status !== o.p.status || JSON.stringify(q.limits) !== JSON.stringify(o.p.limits)) {
                bad.push(`seed=${o.s.seed} ${o.p.status}/${q.status} ${JSON.stringify(o.p.limits)} vs ${JSON.stringify(q.limits)}`);
            }
        }
        expect(bad.slice(0, 5)).toEqual([]);
    });

    it('the property results are not vacuous: many scenarios have bills, goals and saved plans', () => {
        const ready = OUTCOMES.filter(o => o.p?.status === 'ready');
        expect(ready.filter(o => o.p!.commitments.length > 0).length).toBeGreaterThan(30);
        expect(ready.filter(o => o.s.opts.monthlyGoalsNeed > 0).length).toBeGreaterThan(30);
        expect(ready.filter(o => Object.keys(o.s.opts.currentBudgets).length > 0).length).toBeGreaterThan(30);
    });
});

// ═════════════════════════════════════════════════════════════════════════════
// 2. Income edges
// ═════════════════════════════════════════════════════════════════════════════

describe('income edges', () => {
    const base = () => makeInputs({
        transactions: steady({ Food: 300, Shopping: 200 }),
        obligations: [obligation({ id: 'o1', name: 'Rent', total_amount: 900 })],
    });

    it.each([[0], [null], [-500], [NaN], [Number.NEGATIVE_INFINITY]])('income %p: no crash, no invented savings, finite limits, the note asks for income', (income) => {
        const p = plan(base(), { monthlyIncome: income as number });
        expect(p.status).toBe('ready');
        expect(Object.values(p.limits!).every(v => Number.isFinite(v) && v >= 0)).toBe(true);
        expect(p.limits!.Savings).toBe(0);
        expect(texts(p.adviceParts)).toContain(B.noIncome);
        expect(allSentences(p).filter(x => BAD_TEXT.test(x.text))).toEqual([]);
    });

    it('income smaller than the bills alone: over income, no limits, the gap is exactly bills - income', () => {
        const p = plan(makeInputs({ obligations: [obligation({ id: 'o1', name: 'Rent', total_amount: 900 })] }), { monthlyIncome: 600 });
        expect(p.status).toBe('over_income');
        expect(p.limits).toBeNull();
        expect(p.essentials).toEqual([{ category: 'Housing', amount: 900 }]);
        const note = fillBuildNote(p.adviceParts);
        expect(note).toContain('about £300 more than comes in');
    });

    it('income equal to the needs exactly: ready, nothing left for wants or savings, total == income', () => {
        const p = plan(base(), { monthlyIncome: 1200, currentBudgets: { Housing: 900, Food: 300 } });
        expect(p.status).toBe('ready');
        expect(p.limits!.Housing).toBe(900);
        expect(p.limits!.Food).toBe(300);
        expect(p.limits!.Shopping).toBe(0);
        expect(p.limits!.Savings).toBe(0);
        expect(sum(Object.values(p.limits!))).toBeCloseTo(1200, 6);
    });

    it('income equal to needs plus a committed want: the committed want keeps every penny (no rounding penny taken off bills)', () => {
        const p = plan(makeInputs({
            transactions: steady({ Food: 300 }),
            obligations: [obligation({ id: 'o1', name: 'Rent', total_amount: 900 })],
            subscriptions: [subscription({ id: 's1', name: 'Streamly', amount: 12.34 })],
        }), { monthlyIncome: 1212.34, currentBudgets: { Housing: 900, Food: 300 } });
        expect(p.status).toBe('ready');
        expect(p.limits!.Subscriptions).toBe(12.34);
        expect(p.limits!.Housing).toBe(900);
        expect(p.limits!.Food).toBe(300);
    });

    it('history-estimated income (profile income 0) is used, flagged as an estimate and still bounds the plan', () => {
        const rows = steady({ Food: 300, Shopping: 200 });
        for (const m of ['07', '08', '09']) rows.push(credit(`2026-${m}-25`, 2400, 'Employer'));
        const p = plan(makeInputs({ transactions: rows }), { monthlyIncome: 0 });
        expect(p.audit.incomeBasis?.source).toBe('history');
        expect(texts(p.checks)).toContain(N.incomeEstimated);
        expect(sum(Object.values(p.limits!))).toBeLessThanOrEqual(2400 + 0.01);
    });
});

// ═════════════════════════════════════════════════════════════════════════════
// 3. Goals
// ═════════════════════════════════════════════════════════════════════════════

describe('goals', () => {
    const base = () => makeInputs({ transactions: steady({ Housing: 1000, Shopping: 300, Entertainment: 200 }) });

    it('no goal: the generic aim applies and no goal-gap or deep-cut sentence appears', () => {
        const p = plan(base(), { monthlyIncome: 3000, monthlyGoalsNeed: 0 });
        expect(texts(p.adviceParts)).not.toContain(B.goalGap);
        expect(texts(p.adviceParts)).not.toContain(B.deepCut);
        expect(p.limits!.Savings).toBe(450);
    });

    it('a huge goal: essentials stay, flexible spending is gone, savings are what is left, the gap is reported', () => {
        const p = plan(base(), { monthlyIncome: 3000, monthlyGoalsNeed: 1e9 });
        expect(p.status).toBe('ready');
        expect(p.limits!.Housing).toBe(1000);
        expect(p.limits!.Shopping).toBe(0);
        expect(p.limits!.Entertainment).toBe(0);
        expect(p.limits!.Savings).toBe(2000);
        expect(texts(p.adviceParts)).toContain(B.goalGap);
        expect(allSentences(p).filter(x => BAD_TEXT.test(x.text))).toEqual([]);
    });

    it.each([[Infinity], [NaN]])('a goal need of %p does not leak into the sentences or the limits', (need) => {
        const p = plan(base(), { monthlyIncome: 3000, monthlyGoalsNeed: need });
        expect(Object.values(p.limits!).every(Number.isFinite)).toBe(true);
        expect(allSentences(p).filter(x => BAD_TEXT.test(x.text))).toEqual([]);
    });

    it('many tiny goals add up: 500 goals of 1p a month are a £5 goal need', async () => {
        const goals = Array.from({ length: 500 }, () => ({ target_amount: 0.01 * 12, current_amount: 0, target_date: '2027-10-30', currency_code: 'GBP' }));
        const need = await personalGoalsMonthlyNeed(goals, 'GBP', NOW.toISOString(), async (a) => ({ converted: a }));
        expect(need).toBeGreaterThan(4.5);
        expect(need).toBeLessThan(5.5);
    });

    it('shared goals are left out of the personal need (personal ones still count)', async () => {
        const goals = [
            { target_amount: 1200, current_amount: 0, target_date: '2027-10-30', currency_code: 'GBP', is_shared: true },
            { target_amount: 1200, current_amount: 0, target_date: '2027-10-30', currency_code: 'GBP', is_shared: false },
            { target_amount: 1200, current_amount: 0, target_date: '2027-10-30', currency_code: 'GBP' },
        ];
        const convert = jest.fn(async (a: number) => ({ converted: a }));
        const both = await personalGoalsMonthlyNeed(goals, 'GBP', NOW.toISOString(), convert);
        const personalOnly = await personalGoalsMonthlyNeed(goals.slice(1), 'GBP', NOW.toISOString(), convert);
        expect(both).toBeCloseTo(personalOnly, 9);
        expect(await personalGoalsMonthlyNeed([goals[0]], 'GBP', NOW.toISOString(), convert)).toBe(0);
        expect(convert).not.toHaveBeenCalled();
    });

    it('a shared goal in a foreign currency with no rate is not converted, so it cannot fail the build', async () => {
        const convert = jest.fn(async () => null);
        const need = await personalGoalsMonthlyNeed(
            [{ target_amount: 1000, current_amount: 0, target_date: '2027-10-30', currency_code: 'USD', is_shared: true }],
            'GBP', NOW.toISOString(), convert,
        );
        expect(need).toBe(0);
        expect(convert).not.toHaveBeenCalled();
    });

    it('a goal whose currency cannot be converted rejects (the need is unknown, not zero)', async () => {
        await expect(personalGoalsMonthlyNeed(
            [{ target_amount: 1000, current_amount: 0, target_date: '2027-10-30', currency_code: 'EUR' }],
            'GBP', NOW.toISOString(), async () => null,
        )).rejects.toThrow(/convert/i);
    });

    it('a conversion that throws propagates, even when another goal converted fine', async () => {
        const goals = [
            { target_amount: 1000, current_amount: 0, target_date: '2027-10-30', currency_code: 'EUR' },
            { target_amount: 1000, current_amount: 0, target_date: '2027-10-30', currency_code: 'USD' },
        ];
        await expect(personalGoalsMonthlyNeed(goals, 'GBP', NOW.toISOString(), async (a, from) => {
            if (from === 'USD') throw new Error('network');
            return { converted: a * 0.86 };
        })).rejects.toThrow('network');
    });

    it('a foreign goal already complete or past its date needs nothing, so it is never converted', async () => {
        const convert = jest.fn(async () => null);
        const need = await personalGoalsMonthlyNeed([
            { target_amount: 1000, current_amount: 1000, target_date: '2027-10-30', currency_code: 'EUR' },
            { target_amount: 1000, current_amount: 0, target_date: '2026-01-01', currency_code: 'EUR' },
            { target_amount: 1000, current_amount: 0, target_date: null, currency_code: 'EUR' },
        ], 'GBP', NOW.toISOString(), convert);
        expect(need).toBe(0);
        expect(convert).not.toHaveBeenCalled();
    });

    it('goal and home currency codes are compared case-insensitively and converted once, at the monthly amount', async () => {
        const convert = jest.fn(async (a: number) => ({ converted: a * 0.5 }));
        const need = await personalGoalsMonthlyNeed(
            [{ target_amount: 1200, current_amount: 0, target_date: '2027-10-30', currency_code: 'eur' },
                { target_amount: 1200, current_amount: 0, target_date: '2027-10-30', currency_code: 'gbp' }],
            'gbp', NOW.toISOString(), convert,
        );
        expect(convert).toHaveBeenCalledTimes(1);
        expect(convert).toHaveBeenCalledWith(expect.any(Number), 'EUR', 'GBP');
        const monthly = computeMonthlyGoalContribution({ target_amount: 1200, current_amount: 0, target_date: '2027-10-30' }, NOW.toISOString());
        expect(need).toBeCloseTo(monthly * 0.5 + monthly, 9);
    });

    // FINDING 2 (medium): computeMonthlyGoalContribution divides by a fraction of a month, so £600
    // left, due in 10 days, is a £1,860 "monthly need". The plan then funds £1,500 of Savings for a
    // £600 goal and wipes out Shopping and Entertainment (see the plan-level test below).
    it('a goal due within weeks never needs more per month than is left to save', async () => {
        const goals = [{ target_amount: 600, current_amount: 0, target_date: day(10), currency_code: 'GBP' }];
        const need = await personalGoalsMonthlyNeed(goals, 'GBP', NOW.toISOString(), async (a) => ({ converted: a }));
        expect(need).toBeLessThanOrEqual(600 + 1e-9);
    });

    it('a goal due tomorrow is still at most what is left', () => {
        const need = computeMonthlyGoalContribution({ target_amount: 500, current_amount: 100, target_date: day(1) }, NOW.toISOString());
        expect(need).toBeLessThanOrEqual(400 + 1e-9);
    });

    it('a £600 goal due in 10 days does not plan more Savings than the goal needs, and keeps wants it can afford', async () => {
        const goals = [{ target_amount: 600, current_amount: 0, target_date: day(10), currency_code: 'GBP' }];
        const need = await personalGoalsMonthlyNeed(goals, 'GBP', NOW.toISOString(), async (a) => ({ converted: a }));
        const p = plan(base(), { monthlyIncome: 2500, monthlyGoalsNeed: need });
        expect(p.limits!.Savings).toBeLessThanOrEqual(600 + 1e-9);
        expect(p.limits!.Shopping + p.limits!.Entertainment).toBeGreaterThan(0);
    });

    it('goal need grows smoothly with the deadline: monthly need never rises when the deadline moves later', () => {
        const goal = (offset: number) => computeMonthlyGoalContribution({ target_amount: 1200, current_amount: 0, target_date: day(offset) }, NOW.toISOString());
        const needs = Array.from({ length: 200 }, (_, i) => goal(i + 1));
        const rises = needs.map((n, i) => (i > 0 && n > needs[i - 1] + 1e-9 ? `day ${i + 1}: ${needs[i - 1]} -> ${n}` : null)).filter(Boolean);
        expect(rises).toEqual([]);
    });
});

// ═════════════════════════════════════════════════════════════════════════════
// 4. Savings aim, user Savings limits and the notes about them
// ═════════════════════════════════════════════════════════════════════════════

describe('savings', () => {
    const base = () => makeInputs({ transactions: steady({ Food: 300, Shopping: 200 }) });

    it('with no Savings limit and room to spare the aim is 15% of income', () => {
        const p = plan(base(), { monthlyIncome: 3000, currentBudgets: { Food: 300, Shopping: 200 } });
        expect(p.limits!.Savings).toBe(450);
    });

    it('a Savings limit above the aim and above any goal is kept', () => {
        const p = plan(base(), { monthlyIncome: 3000, currentBudgets: { Food: 300, Shopping: 200, Savings: 900 } });
        expect(p.limits!.Savings).toBe(900);
    });

    // FINDING 3 (medium): the note says "Saving 15% is a starting aim, not a rule. Set your own
    // Savings limit to change it." but the aim is a floor: buildBudgetFromAudit uses
    // max(income * aim, goals, saved Savings), so a user's £100 becomes £450 and they cannot go lower.
    // The review: "user preferences and realistic constraints taking precedence".
    it('a Savings limit the user set BELOW the aim takes precedence over the 15% aim', () => {
        const p = plan(base(), { monthlyIncome: 3000, currentBudgets: { Food: 300, Shopping: 200, Savings: 100 } });
        expect(p.limits!.Savings).toBeLessThanOrEqual(100);
    });

    // Same finding, in its harmful form: Shopping is trimmed to fund a savings figure the user lowered.
    it('a user Savings limit below the aim is not overridden even when it forces a cut elsewhere', () => {
        // income 1500, Food 600, Shopping 800: the 15% aim (225) would cost Shopping 125; the user's £50 costs nothing.
        const p = plan(makeInputs({ transactions: steady({ Food: 600, Shopping: 800 }) }), { monthlyIncome: 1500, currentBudgets: { Food: 600, Shopping: 800, Savings: 50 } });
        expect(p.limits!.Shopping).toBeGreaterThanOrEqual(800 - 1e-9);
    });

    it('savingsAimPct option sets the aim and the note names that percentage', () => {
        // Food 600 + Shopping 800 on £1,500: a 20% aim (300) needs a 200 cut of Shopping (a 25% step).
        const audit = auditSpending(steady({ Food: 600, Shopping: 800 }), { monthlyIncome: 1500, analysisStart: '2025-10-01T00:00:00Z', analysisEnd: NOW.toISOString() });
        const b = buildBudgetFromAudit(audit, { currencySymbol: '£', savingsAimPct: 0.2 });
        expect(b.savings.amount).toBe(300);
        const aim = b.adviceParts.find(x => x.text === B.savingsAim);
        expect(aim?.tokens?.['{pct}']).toBe('20');
        expect(fillBuildNote([aim!])).toBe('Saving 20% is a starting aim, not a rule. Set your own Savings limit to change it.');
    });

    it('savingsAimPct 0 means no aim: no invented savings and no aim sentence', () => {
        const audit = auditSpending(steady({ Food: 600, Shopping: 600 }), { monthlyIncome: 3000, analysisStart: '2025-10-01T00:00:00Z', analysisEnd: NOW.toISOString() });
        const b = buildBudgetFromAudit(audit, { currencySymbol: '£', savingsAimPct: 0 });
        expect(b.savings.amount).toBe(0);
        expect(b.adviceParts.map(x => x.text)).not.toContain(B.savingsAim);
    });

    it.each([[-1], [NaN], [5], [Infinity]])('savingsAimPct %p is clamped: finite money, never more than income', (aim) => {
        const audit = auditSpending(steady({ Food: 600, Shopping: 600 }), { monthlyIncome: 3000, analysisStart: '2025-10-01T00:00:00Z', analysisEnd: NOW.toISOString() });
        const b = buildBudgetFromAudit(audit, { currencySymbol: '£', savingsAimPct: aim });
        expect(Number.isFinite(b.savings.amount)).toBe(true);
        expect(b.needs.amount + b.wants.amount + b.savings.amount).toBeLessThanOrEqual(3000 + 0.01);
        expect(BAD_TEXT.test(b.advice)).toBe(false);
    });

    it('the aim sentence appears when a cut is made to reach the aim, and says the aim percentage', () => {
        const p = plan(makeInputs({ transactions: steady({ Food: 600, Shopping: 800 }) }), { monthlyIncome: 1500, currentBudgets: {} });
        expect(texts(p.adviceParts)).toContain(B.savingsAim);
        const aim = p.adviceParts.find(x => x.text === B.savingsAim)!;
        expect(aim.tokens?.['{pct}']).toBe('15');
    });

    it('the aim sentence does not appear when a goal, not the aim, sets the savings', () => {
        const p = plan(makeInputs({ transactions: steady({ Food: 600, Shopping: 800 }) }), { monthlyIncome: 1500, currentBudgets: {}, monthlyGoalsNeed: 300 });
        expect(texts(p.adviceParts)).not.toContain(B.savingsAim);
    });

    // FINDING 4 (medium): income cannot fund the saved £500 Savings line, the plan drops it to
    // £200, yet the note reads "Kept the limits you set. Your spending already fits with £200 saved".
    it('a Savings limit the plan has to lower to fit income is not described as "kept"', () => {
        const p = plan(makeInputs({
            transactions: steady({ Food: 300 }),
            obligations: [obligation({ id: 'o1', name: 'Rent', total_amount: 1500 })],
        }), { monthlyIncome: 2000, currentBudgets: { Housing: 1500, Food: 300, Savings: 500 } });
        expect(p.status).toBe('ready');
        expect(p.limits!.Savings).toBe(200);
        expect(texts(p.adviceParts)).not.toContain(B.keptLimits);
    });

    // FINDING 5 (medium): Savings £500 -> £0 (income exactly covers the essentials) shows no per-line
    // reason, and the note says "Kept the limits you set ... fits with £0 saved (0%)".
    it('a Savings limit cut to nothing has a reason, not silence', () => {
        const p = plan(makeInputs({
            transactions: steady({ Food: 300 }),
            obligations: [obligation({ id: 'o1', name: 'Rent', total_amount: 1500 })],
        }), { monthlyIncome: 1800, currentBudgets: { Housing: 1500, Food: 300, Savings: 500 } });
        expect(p.limits!.Savings).toBe(0);
        expect(p.reasons.Savings).toBeDefined();
    });

    // FINDING 6 (low): Savings £500 -> £200 is explained as "Sets aside £200 a month for savings and
    // goals", which reads like a rise.
    it('a reduced Savings line has a reason that says it is lower, not "Sets aside"', () => {
        const p = plan(makeInputs({
            transactions: steady({ Food: 300 }),
            obligations: [obligation({ id: 'o1', name: 'Rent', total_amount: 1500 })],
        }), { monthlyIncome: 2000, currentBudgets: { Housing: 1500, Food: 300, Savings: 500 } });
        expect(p.limits!.Savings).toBe(200);
        expect(p.reasons.Savings?.text).not.toBe(N.reasonSavings);
    });

    it('savings never exceed what is left after spending (rounding cannot plan savings income cannot fund)', () => {
        for (const income of [1000.01, 1000.5, 1033.33, 1999.99, 2500.005]) {
            const p = plan(makeInputs({ transactions: steady({ Food: 333.33, Shopping: 222.22 }) }), { monthlyIncome: income, monthlyGoalsNeed: 400 });
            if (p.limits) expect(sum(Object.values(p.limits))).toBeLessThanOrEqual(roundMoney(income, 'GBP') + 0.01 + 1e-9);
        }
    });
});

// ═════════════════════════════════════════════════════════════════════════════
// 5. The deep-cut note (a want cut by more than 25% to fund goals/savings)
// ═════════════════════════════════════════════════════════════════════════════

describe('deep cut note', () => {
    // Housing 1000 (tracked), Shopping 600 (tracked), income 2000, no saved plan.
    // Room after needs: 1000. A goal of g forces a Shopping cut of g - 400.
    const cutPlan = (cutPct: number, extra: { saved?: Record<string, number> } = {}) => {
        const goal = 400 + 600 * cutPct;
        return { goal, p: plan(makeInputs({ transactions: steady({ Housing: 1000, Shopping: 600 }) }), { monthlyIncome: 2000, monthlyGoalsNeed: goal, currentBudgets: extra.saved ?? {} }) };
    };

    it('24.9% -> no note', () => {
        const { p } = cutPlan(0.249);
        expect(p.limits!.Shopping).toBeCloseTo(450.6, 2);
        expect(texts(p.adviceParts)).not.toContain(B.deepCut);
    });

    it('exactly 25% -> no note (the rule is "more than 25%")', () => {
        const { p } = cutPlan(0.25);
        expect(p.limits!.Shopping).toBe(450);
        expect(texts(p.adviceParts)).not.toContain(B.deepCut);
    });

    // FINDING 7 (low): buildBudgetFromAudit skips a cut unless it exceeds MAX_GRADUAL_CUT_PCT + 0.005
    // (lib/spendingAudit.ts, `<= MAX_GRADUAL_CUT_PCT + 0.005`), so cuts of 25.01%-25.5% are never
    // named; the handoff says "any want cut by more than 25% ... is named".
    it('25.1% -> named', () => {
        const { p } = cutPlan(0.251);
        expect(p.limits!.Shopping).toBeCloseTo(449.4, 2);
        expect(texts(p.adviceParts)).toContain(B.deepCut);
    });

    it('26% -> named, with the category, the percentage and both amounts', () => {
        const { p } = cutPlan(0.26);
        const part = p.adviceParts.find(x => x.text === B.deepCut)!;
        expect(part).toBeDefined();
        expect(fillBuildNote([part])).toBe('To fund your goals and savings, Shopping drops by 26% (£600 → £444). If that is not realistic, move a goal date or lower a target.');
    });

    it('the percentage in the note is the real cut of the named category', () => {
        const { p } = cutPlan(0.4);
        const part = p.adviceParts.find(x => x.text === B.deepCut)!;
        expect(part.tokens?.['{pct}']).toBe('40');
        expect(part.sourceTokens?.['{category}']).toBe('Shopping');
    });

    it('a cut that only fits income (no goal, no savings aim) is not a deep-cut note', () => {
        // income 1400, Housing 1000, Shopping 600: wants must lose 200 (33%) just to fit income
        const p = plan(makeInputs({ transactions: steady({ Housing: 1000, Shopping: 600 }) }), { monthlyIncome: 1400 });
        expect(p.limits!.Shopping).toBe(400);
        expect(texts(p.adviceParts)).not.toContain(B.deepCut);
    });

    it('the deepest cut is the one named when two wants are cut by different amounts', () => {
        // Entertainment has £150 of bills inside its £300, so only its £150 flex is cut: a smaller share of the whole.
        const p = plan(makeInputs({
            transactions: steady({ Housing: 1000, Shopping: 300 }),
            subscriptions: [subscription({ id: 's1', name: 'Cinema club', amount: 150, category: 'Entertainment' })],
        }), { monthlyIncome: 2000, monthlyGoalsNeed: 700 });
        const part = p.adviceParts.find(x => x.text === B.deepCut);
        expect(part?.sourceTokens?.['{category}']).toBe('Shopping');
        expect(p.limits!.Entertainment).toBeGreaterThanOrEqual(150);
    });

    it('with a saved plan, a deep cut to a logged want is named too', () => {
        const { p } = cutPlan(0.4, { saved: { Housing: 1000, Shopping: 600 } });
        expect(texts(p.adviceParts)).toContain(B.deepCut);
    });

    it('the deep-cut note never names an essential (essentials never give way)', () => {
        const { p } = cutPlan(0.4);
        const part = p.adviceParts.find(x => x.text === B.deepCut)!;
        expect(NEEDS).not.toContain(part.sourceTokens?.['{category}']);
    });
});

// ═════════════════════════════════════════════════════════════════════════════
// 6. Essentials, saved limits, categories with no history, custom categories
// ═════════════════════════════════════════════════════════════════════════════

describe('essentials and saved limits', () => {
    it('saved Food and Transport with nothing logged are kept at any goal size', () => {
        for (const goal of [0, 100, 600, 5000, 1e7]) {
            const p = plan(makeInputs({ transactions: steady({ Housing: 800, Shopping: 300 }) }), {
                monthlyIncome: 2000, monthlyGoalsNeed: goal, currentBudgets: { Housing: 800, Food: 250, Transport: 80, Shopping: 300 },
            });
            expect(p.status).toBe('ready');
            expect(p.limits!.Food).toBe(250);
            expect(p.limits!.Transport).toBe(80);
            expect(p.limits!.Housing).toBe(800);
        }
    });

    it('saved Health is kept like the other fixed essentials, even with low-confidence history', () => {
        const p = plan(makeInputs({ transactions: [spend('2026-09-03', 'Health', 5, 'Chemist')] }), {
            monthlyIncome: 2000, currentBudgets: { Health: 120, Food: 200 },
        });
        expect(p.limits!.Health).toBeGreaterThanOrEqual(120);
        expect(p.limits!.Food).toBeGreaterThanOrEqual(200);
    });

    it('an essential that cannot fit income is reported, not cut: saved Food £300 + rent £1,000 on £1,200 with a £200 goal', () => {
        const p = plan(makeInputs({ transactions: steady({ Shopping: 100 }), obligations: [obligation({ id: 'o1', name: 'Rent', total_amount: 1000 })] }), {
            monthlyIncome: 1200, currentBudgets: { Housing: 1000, Food: 300, Shopping: 100 }, monthlyGoalsNeed: 200,
        });
        expect(p.status).toBe('over_income');
        expect(p.limits).toBeNull();
        expect(p.essentials).toEqual([{ category: 'Housing', amount: 1000 }, { category: 'Food', amount: 300 }]);
    });

    // FINDING 1 (medium): income £500, rent £400, a £200 subscription. The note says £100 more than
    // comes in, but the list under it ("Essentials and bills in this plan") shows only Housing £400,
    // which is less than income: the Subscriptions bill is in the gap but not in the list
    // (lib/budgetPlan.ts builds `essentials` from budget.needs.breakdown only).
    it('a committed subscription counts toward the shortfall list, so the listed items add up to the gap', () => {
        const p = plan(makeInputs({
            obligations: [obligation({ id: 'o1', name: 'Rent', total_amount: 400 })],
            subscriptions: [subscription({ id: 's1', name: 'Gym app', amount: 200 })],
        }), { monthlyIncome: 500 });
        expect(p.status).toBe('over_income');
        expect(sum(p.essentials.map(e => e.amount))).toBeGreaterThan(500);
    });

    it('saved wants with no history are kept (a saved Other £2,500 and Entertainment £100 survive when income allows)', () => {
        const p = plan(makeInputs({ transactions: steady({ Food: 300 }) }), {
            monthlyIncome: 6000, currentBudgets: { Food: 300, Other: 2500, Entertainment: 100 },
        });
        expect(p.limits!.Other).toBe(2500);
        expect(p.limits!.Entertainment).toBe(100);
    });

    it('saved wants with no history give way to fit income, logged spending only takes the gradual savings step', () => {
        // income 1500: Food 300 stays; wants 1400 against 1200 room -> Other (unlogged) gives 200 to fit;
        // the 15% aim (225) then asks Shopping (logged) for its gradual 25% step (100). Nothing else moves.
        const p = plan(makeInputs({ transactions: steady({ Food: 300, Shopping: 400 }) }), {
            monthlyIncome: 1500, currentBudgets: { Food: 300, Shopping: 400, Other: 1000 },
        });
        expect(p.status).toBe('ready');
        expect(p.limits!.Food).toBe(300);
        expect(p.limits!.Other).toBe(800);
        expect(p.limits!.Shopping).toBe(300);
        expect(p.limits!.Savings).toBe(100);
        expect(sum(Object.values(p.limits!))).toBeLessThanOrEqual(1500 + 0.01);
    });

    // FINDING 8 (medium): the reason for a saved limit with NOTHING logged against it says "Below your
    // usual spending, to make room for savings and goals" although it was cut only so the plan fits income
    // and there is no usual spending (lib/budgetPlan.ts reasonsFor compares with `saved` as well as `usual`).
    it('a saved limit with nothing logged that is cut to fit income is not explained as "below your usual spending"', () => {
        const p = plan(makeInputs({ transactions: steady({ Food: 300 }) }), {
            monthlyIncome: 1300, monthlyGoalsNeed: 0, currentBudgets: { Food: 300, Other: 1500 },
        });
        expect(p.limits!.Other).toBeLessThan(1500);
        expect(p.audit.byCategory.find(c => c.category === 'Other')).toBeUndefined(); // nothing logged
        expect(p.reasons.Other).toBeDefined();
        expect(p.reasons.Other.text).not.toBe(N.reasonCutSavings);
        expect(p.reasons.Other.text).not.toBe(N.reasonCutIncome); // "Below your usual spending" needs a usual spend
    });

    it('a saved limit of 0 is an unset category, not a plan to spend nothing', () => {
        const p = plan(makeInputs({ transactions: steady({ Food: 300, Shopping: 200 }) }), {
            monthlyIncome: 4000, currentBudgets: { Food: 0, Shopping: 0, Transport: 0 },
        });
        expect(p.limits!.Food).toBe(300);
        expect(p.limits!.Shopping).toBe(200);
    });

    it('freeform category names in history land in a canonical category and the plan stays sane', () => {
        const rows = [
            ...steady({ Groceries: 300, Pets: 60, 'Eating out': 90 }),
            ...steady({ Rent: 700 }),
        ];
        const p = plan(makeInputs({ transactions: rows }), { monthlyIncome: 3000 });
        expect(p.status).toBe('ready');
        expect(Object.keys(p.limits!)).toEqual(CATEGORY_NAMES);
        expect(p.limits!.Food).toBeGreaterThanOrEqual(390 - 1e-6); // Groceries + Eating out
        expect(p.limits!.Housing).toBeGreaterThanOrEqual(700 - 1e-6);
        expect(Object.values(p.limits!).every(v => Number.isFinite(v) && v >= 0)).toBe(true);
    });

    it('a saved plan keyed by a freeform name still protects that money (Pets £80 is kept somewhere, not dropped)', () => {
        const p = plan(makeInputs({ transactions: steady({ Food: 300 }) }), { monthlyIncome: 3000, currentBudgets: { Food: 300, Pets: 80 } as Record<string, number> });
        expect(sum(Object.values(p.limits!)) - p.limits!.Savings).toBeGreaterThanOrEqual(380 - 1e-6);
    });

    it('savings logged as spending count as the savings the person already does', () => {
        const p = plan(makeInputs({ transactions: steady({ Food: 300, Savings: 400 }) }), { monthlyIncome: 3000 });
        expect(p.limits!.Savings).toBeGreaterThanOrEqual(400);
    });

    it('a bill with no history: the bills-only plan covers it and invents no everyday limits', () => {
        const p = plan(makeInputs({ obligations: [obligation({ id: 'o1', name: 'Rent', total_amount: 700 })], subscriptions: [subscription({ id: 's1', name: 'Streamly', amount: 10 })] }), { monthlyIncome: 2000 });
        expect(p.status).toBe('ready');
        expect(p.limits!.Housing).toBe(700);
        expect(p.limits!.Subscriptions).toBe(10);
        for (const c of ['Food', 'Transport', 'Shopping', 'Entertainment', 'Other']) expect(p.limits![c]).toBe(0);
        expect(p.adviceParts[0].text).toBe(N.billsOnly);
        expect(p.provisional).toBe(true);
    });

    it('the bills-only plan still reports a goal that does not fit', () => {
        const p = plan(makeInputs({ obligations: [obligation({ id: 'o1', name: 'Rent', total_amount: 1900 })] }), { monthlyIncome: 2000, monthlyGoalsNeed: 800 });
        expect(p.status).toBe('ready');
        expect(texts(p.adviceParts)).toContain(B.goalGap);
    });

    it('an unresolved foreign bill removes every "fits" claim but not the goal gap', () => {
        const p = plan(makeInputs({
            transactions: steady({ Food: 300 }),
            subscriptions: [subscription({ id: 's1', name: 'Streaming', amount: 20, currency_code: 'EUR' })],
        }), { monthlyIncome: 1000, monthlyGoalsNeed: 900 });
        expect(p.validated).toBe(false);
        expect(texts(p.adviceParts)).not.toContain(B.fits);
        expect(texts(p.adviceParts)).toContain(B.goalGap);
        expect(texts(p.checks)).toContain(N.needsChecking);
    });
});

// ═════════════════════════════════════════════════════════════════════════════
// 7. Currency rounding
// ═════════════════════════════════════════════════════════════════════════════

describe('currency rounding', () => {
    const rounded = (ccy: string, amounts: Record<string, number>) => {
        const k = ccy === 'OMR' ? 0.4 : 1;
        return plan(makeInputs({
            homeCurrency: ccy,
            transactions: steady(Object.fromEntries(Object.entries(amounts).map(([c, a]) => [c, a * k]))),
            subscriptions: [subscription({ id: 's1', name: 'Thirds', amount: 1 / 3, cycle: 'monthly' })],
        }), { monthlyIncome: 2000 * k, sym: ccy === 'GBP' ? '£' : ccy === 'EUR' ? '€' : 'OMR ' });
    };

    it.each(['GBP', 'EUR', 'OMR'])('%s: every limit is a whole minor unit and the limits add up to the plan', (ccy) => {
        const p = rounded(ccy, { Food: 333.33, Shopping: 111.11, Transport: 77.77, Entertainment: 44.44 });
        expect(p.status).toBe('ready');
        for (const v of Object.values(p.limits!)) expect(isMinor(v, ccy)).toBe(true);
        expect(isMinor(sum(Object.values(p.limits!)), ccy)).toBe(true);
    });

    it('a 1/3 subscription is one third rounded to the currency, in 2 decimals for GBP/EUR and 3 for OMR', () => {
        expect(rounded('GBP', { Food: 300 }).committedMonthly.Subscriptions).toBe(0.33);
        expect(rounded('EUR', { Food: 300 }).committedMonthly.Subscriptions).toBe(0.33);
        expect(rounded('OMR', { Food: 300 }).committedMonthly.Subscriptions).toBe(0.333);
    });

    it('amounts of 0.005 round half up to the minor unit and never to a negative or NaN', () => {
        const p = plan(makeInputs({ subscriptions: [subscription({ id: 's1', name: 'Tiny', amount: 0.005 })], obligations: [obligation({ id: 'o1', name: 'Tiny bill', total_amount: 0.005 })] }), { monthlyIncome: 1000 });
        expect(Object.values(p.limits!).every(v => Number.isFinite(v) && v >= 0 && isMinor(v, 'GBP'))).toBe(true);
        expect(p.committedMonthly.Subscriptions).toBe(0.01);
        expect(allSentences(p).filter(x => BAD_TEXT.test(x.text))).toEqual([]);
    });

    it('a transaction of 0.005 does not break the history or the limits', () => {
        const rows = [...steady({ Food: 300 }), ...['07', '08', '09'].map(m => spend(`2026-${m}-02`, 'Shopping', 0.005, 'Penny shop'))];
        const p = plan(makeInputs({ transactions: rows }), { monthlyIncome: 2000 });
        expect(p.status).toBe('ready');
        expect(Object.values(p.limits!).every(v => Number.isFinite(v) && isMinor(v, 'GBP'))).toBe(true);
    });

    it('OMR keeps baisa in the sentences (OMR 5.343, not 5.34)', () => {
        const p = plan(makeInputs({
            homeCurrency: 'OMR', transactions: steady({ Food: 120 }),
            subscriptions: [subscription({ id: 's1', name: 'Gym app', amount: 1.234, cycle: 'weekly' })],
        }), { monthlyIncome: 400, sym: 'OMR ' });
        expect(p.committedMonthly.Subscriptions).toBe(5.343);
        const evidence = fillBuildNote(p.evidence);
        expect(evidence).toContain('OMR 5.343');
    });

    // FINDING 9 (low, cosmetic): lib/budgetPlan.ts and lib/spendingAudit.ts format money with
    // roundMoney(n).toLocaleString(), which drops trailing zeros ("£549.4", "£12.5").
    it('money in the sentences carries the currency\'s decimals: £549.40, not £549.4', () => {
        const p = plan(makeInputs({ transactions: steady({ Housing: 1000, Shopping: 600 }) }), { monthlyIncome: 2000, monthlyGoalsNeed: 549.4 });
        const sentences = allSentences(p).map(x => x.text).join(' | ');
        expect(sentences).toMatch(/£549\.40/);
        expect(sentences).not.toMatch(/£\d[\d,]*\.\d(?!\d)/);
    });

    it('the rounding penny rule: needs + wants + savings never exceeds income by rounding, in any currency', () => {
        for (const ccy of ['GBP', 'EUR', 'OMR']) {
            const f = currencyMinorUnitFactor(ccy);
            for (let i = 0; i < 40; i++) {
                const rng = new Rng(77 + i);
                const income = Math.round(rng.float(900, 2500) * f) / f;
                const p = plan(makeInputs({
                    homeCurrency: ccy,
                    transactions: steady({ Food: rng.float(100, 500), Shopping: rng.float(50, 400), Transport: rng.float(20, 120) }),
                }), { monthlyIncome: income, monthlyGoalsNeed: rng.float(0, 600), sym: '' });
                if (p.limits) expect(sum(Object.values(p.limits))).toBeLessThanOrEqual(income + 0.01 + 1e-9);
            }
        }
    });
});

// ═════════════════════════════════════════════════════════════════════════════
// 8. Notes: wording and tokens
// ═════════════════════════════════════════════════════════════════════════════

describe('notes', () => {
    it('every plan note source used by the planner exists in the note tables (no undefined text)', () => {
        const known = new Set<string>([...Object.values(B), ...Object.values(N)]);
        const bad = OUTCOMES.flatMap(o => o.p ? [
            ...o.p.adviceParts, ...o.p.checks, ...o.p.evidence, ...(o.p.windowNote ? [o.p.windowNote] : []), ...Object.values(o.p.reasons),
        ].filter(part => !known.has(part.text)).map(part => `seed=${o.s.seed} ${part.text}`) : []);
        expect(bad.slice(0, 5)).toEqual([]);
    });

    it('every token in a note source is supplied by the plan (no placeholder is left for the user to read)', () => {
        const bad = OUTCOMES.flatMap(o => o.p ? allSentences(o.p).filter(x => /\{[a-zA-Z]+\}/.test(x.text)).map(x => `seed=${o.s.seed} ${x.where}: ${x.text}`) : []);
        expect(bad.slice(0, 5)).toEqual([]);
    });

    it('over income names the gap in the home currency and never a negative', () => {
        const p = plan(makeInputs({ obligations: [obligation({ id: 'o1', name: 'Rent', total_amount: 1234.56 })] }), { monthlyIncome: 1000 });
        expect(fillBuildNote(p.adviceParts)).toContain('£234.56');
        expect(fillBuildNote(p.adviceParts)).not.toMatch(/-\s?£/);
    });

    it('the unresolved-rate check lists every unresolved bill name', () => {
        const p = plan(makeInputs({
            subscriptions: [subscription({ id: 's1', name: 'A', amount: 5, currency_code: 'EUR' }), subscription({ id: 's2', name: 'B', amount: 5, currency_code: 'USD' })],
            transactions: steady({ Food: 200 }),
        }), { monthlyIncome: 2000 });
        expect(fillBuildNote(p.checks)).toContain('Some bills need checking: A, B.');
    });
});

// ═════════════════════════════════════════════════════════════════════════════
// 9. Build vs Rebalance
// ═════════════════════════════════════════════════════════════════════════════

/** Rebalance for the same inputs: baselines = the audit Build made, same bills, same goals. */
function rebalanceOf(p: BudgetPlan, s: { currentBudgets: Record<string, number>; monthlyIncome: number; monthlyGoalsNeed: number; ccy?: string; sym?: string }) {
    return buildRestructureProposal({
        baselines: p.audit.byCategory.map(c => ({ category: c.category, mean_monthly: c.monthlyAvg, sample_count: Math.max(3, p.audit.monthsCovered) })),
        currentBudgets: s.currentBudgets,
        monthlyIncome: s.monthlyIncome,
        monthlyGoalsNeed: s.monthlyGoalsNeed,
        committedMonthly: p.committedMonthly,
        currencySymbol: s.sym ?? '£',
        currencyCode: s.ccy ?? 'GBP',
        now: NOW.toISOString(),
    });
}

describe('Build vs Rebalance', () => {
    const HISTORY_CATS = ['Food', 'Transport', 'Shopping', 'Entertainment', 'Other'];
    function genCompare(seed: number) {
        const rng = new Rng(seed);
        const spendMap: Record<string, number> = {};
        for (const c of HISTORY_CATS) if (rng.chance(0.7)) spendMap[c] = rng.money(40, 600);
        if (Object.keys(spendMap).length === 0) spendMap.Food = 250;
        const obligations: ObligationRow[] = [obligation({ id: 'o1', name: 'Rent', total_amount: rng.money(300, 1500), next_due_date: day(rng.int(1, 25)) })];
        if (rng.chance(0.5)) obligations.push(obligation({ id: 'o2', name: 'Council tax', total_amount: rng.money(60, 200), next_due_date: day(rng.int(1, 25)) }));
        const subscriptions: any[] = [];
        if (rng.chance(0.5)) subscriptions.push(subscription({ id: 's1', name: 'Streamly', amount: rng.money(5, 40) }));
        if (rng.chance(0.4)) subscriptions.push(subscription({ id: 's2', name: 'Fitness app', amount: rng.money(10, 60), category: 'Health' }));
        const currentBudgets: Record<string, number> = {};
        if (rng.chance(0.65)) for (const c of CATEGORY_NAMES) if (rng.chance(0.45)) currentBudgets[c] = rng.money(20, c === 'Housing' ? 1600 : 600);
        const monthlyIncome = rng.money(900, 6000);
        const monthlyGoalsNeed = rng.chance(0.5) ? 0 : rng.float(30, 1500);
        const p = plan(makeInputs({ transactions: steady(spendMap), obligations, subscriptions }), { monthlyIncome, monthlyGoalsNeed, currentBudgets });
        return { p, currentBudgets, monthlyIncome, monthlyGoalsNeed };
    }

    it('same income, bills, history and goals: both give every category the same limit (to the penny)', () => {
        const diffs: string[] = [];
        let compared = 0;
        for (let seed = 1; seed <= 300; seed++) {
            const c = genCompare(seed);
            if (c.p.audit.confidence !== 'high' || c.p.status === 'no_history' || c.p.status === 'need_more_history') continue;
            compared++;
            const r = rebalanceOf(c.p, c);
            if (c.p.status === 'over_income') {
                if (!r.overIncome) diffs.push(`seed=${seed}: Build over_income, Rebalance not`);
                continue;
            }
            if (r.overIncome) { diffs.push(`seed=${seed}: Rebalance over income, Build ready`); continue; }
            for (const cat of CATEGORY_NAMES) {
                const a = c.p.limits![cat] ?? 0;
                const b = r.proposedLimits[cat] ?? 0;
                if (Math.abs(a - b) > 0.011) diffs.push(`seed=${seed} ${cat}: Build ${a} vs Rebalance ${b}`);
            }
        }
        expect(compared).toBeGreaterThan(150);
        expect(diffs.slice(0, 8)).toEqual([]);
    });

    it('both protect saved essentials at every goal size and both leave the goal gap to the report', () => {
        const base = { currentBudgets: { Housing: 600, Food: 300, Shopping: 100, Transport: 3 }, monthlyIncome: 1000 };
        for (const goal of [0, 100, 300, 900, 100000]) {
            const p = plan(makeInputs({ transactions: steady({ Shopping: 100 }), obligations: [obligation({ id: 'o1', name: 'Rent', total_amount: 600 })] }), { ...base, monthlyGoalsNeed: goal });
            const r = rebalanceOf(p, { ...base, monthlyGoalsNeed: goal });
            for (const c of NEEDS) {
                const savedLimit = (base.currentBudgets as Record<string, number>)[c] ?? 0;
                expect(p.limits![c]).toBeGreaterThanOrEqual(savedLimit);
                expect(r.proposedLimits[c] ?? 0).toBeGreaterThanOrEqual(savedLimit);
            }
            expect(r.proposedSavings).toBeCloseTo(p.limits!.Savings, 2);
            const buildGap = texts(p.adviceParts).includes(B.goalGap);
            expect(r.goalsCovered).toBe(!buildGap);
        }
    });

    it('both say "over income" for the same essentials, and neither cuts them', () => {
        const base = { currentBudgets: { Housing: 1000, Food: 300 }, monthlyIncome: 1200, monthlyGoalsNeed: 200 };
        const p = plan(makeInputs({ transactions: steady({ Shopping: 100 }), obligations: [obligation({ id: 'o1', name: 'Rent', total_amount: 1000 })] }), base);
        const r = rebalanceOf(p, base);
        expect(p.status).toBe('over_income');
        expect(r.overIncome).toBe(true);
        expect(r.proposedLimits.Housing).toBeGreaterThanOrEqual(1000);
        expect(r.proposedLimits.Food).toBeGreaterThanOrEqual(300);
    });

    // FINDING 10 (medium): the handoff says "Rebalance ... Any cut over 25% is named". buildRestructureProposal
    // calls buildBudgetFromAudit but only keeps its limits: the deepCut sentence (and every adviceParts
    // sentence) is thrown away, and reasonParts only carries the generic "Some limits are below what you
    // usually spend".
    it('Rebalance names a cut deeper than 25% that funds a goal, as the handoff says it does', () => {
        const base = { currentBudgets: { Housing: 1000, Shopping: 600 }, monthlyIncome: 2000, monthlyGoalsNeed: 700 };
        const p = plan(makeInputs({ transactions: steady({ Housing: 1000, Shopping: 600 }) }), base);
        expect(texts(p.adviceParts)).toContain(B.deepCut); // Build names it
        const r = rebalanceOf(p, base);
        expect(r.proposedLimits.Shopping).toBeLessThan(600 * 0.75);
        const said = r.reasonParts.map(x => fillReasonPart(x)).join(' ');
        expect(said).toMatch(/Shopping/);
    });

    it('Rebalance funds a goal bigger than 25% of income in full from flexible money', () => {
        const base = { currentBudgets: { Housing: 800, Shopping: 900 }, monthlyIncome: 2000, monthlyGoalsNeed: 700 };
        const r = buildRestructureProposal({
            baselines: [{ category: 'Housing', mean_monthly: 800, sample_count: 6 }, { category: 'Shopping', mean_monthly: 900, sample_count: 6 }],
            ...base, currencySymbol: '£', currencyCode: 'GBP', now: NOW.toISOString(),
        });
        expect(r.proposedSavings).toBeGreaterThanOrEqual(700 - 0.01);
        expect(r.proposedLimits.Housing).toBe(800);
        expect(r.goalsCovered).toBe(true);
    });

    // Follows FINDING 2 into Rebalance, where the 25%-of-income cap that used to contain it is gone.
    it('Rebalance with an urgent goal does not plan more savings than the goal needs', () => {
        const goal = { target_amount: 600, current_amount: 0, target_date: day(10) };
        const need = computeMonthlyGoalContribution(goal, NOW.toISOString());
        const r = buildRestructureProposal({
            baselines: [{ category: 'Housing', mean_monthly: 1000, sample_count: 6 }, { category: 'Shopping', mean_monthly: 300, sample_count: 6 }, { category: 'Entertainment', mean_monthly: 200, sample_count: 6 }],
            currentBudgets: { Housing: 1000, Shopping: 300, Entertainment: 200 }, monthlyIncome: 2500, monthlyGoalsNeed: need,
            currencySymbol: '£', currencyCode: 'GBP', now: NOW.toISOString(),
        });
        expect(r.proposedSavings).toBeLessThanOrEqual(600 + 0.01);
    });

    it('Rebalance results are finite and non-negative, and essentials and bills are never below saved, over seeded random inputs', () => {
        const bad: string[] = [];
        for (let seed = 1; seed <= 300; seed++) {
            const rng = new Rng(9000 + seed);
            const baselines = CATEGORY_NAMES.filter(() => rng.chance(0.6)).map(category => ({ category, mean_monthly: rng.money(5, 900), sample_count: rng.int(0, 8) }));
            const currentBudgets: Record<string, number> = {};
            for (const c of CATEGORY_NAMES) if (rng.chance(0.5)) currentBudgets[c] = rng.money(0, 800);
            const committedMonthly: Record<string, number> = {};
            for (const c of ['Housing', 'Bills', 'Subscriptions', 'Health']) if (rng.chance(0.4)) committedMonthly[c] = rng.money(10, 700);
            const income = rng.chance(0.1) ? 0 : rng.money(600, 5000);
            const r = buildRestructureProposal({ baselines, currentBudgets, monthlyIncome: income, monthlyGoalsNeed: rng.chance(0.5) ? 0 : rng.float(10, 1500), committedMonthly, currencySymbol: '£', currencyCode: 'GBP', now: NOW.toISOString() });
            const lim = Object.entries(r.proposedLimits);
            if (lim.some(([, v]) => !Number.isFinite(v) || v < 0)) bad.push(`seed=${seed} bad limit ${JSON.stringify(lim)}`);
            if (!Number.isFinite(r.spendableTotal) || !Number.isFinite(r.proposedSavings)) bad.push(`seed=${seed} totals`);
            if (BAD_TEXT.test(r.reason)) bad.push(`seed=${seed} reason ${r.reason}`);
            if (r.proposals.length > 0) {
                for (const c of NEEDS) {
                    if ((currentBudgets[c] ?? 0) > 0 && (r.proposedLimits[c] ?? 0) + 0.011 < currentBudgets[c]) bad.push(`seed=${seed} ${c} saved ${currentBudgets[c]} -> ${r.proposedLimits[c]}`);
                }
                for (const [c, amount] of Object.entries(committedMonthly)) {
                    if ((r.proposedLimits[c] ?? 0) + 0.011 < amount) bad.push(`seed=${seed} ${c} bill ${amount} -> ${r.proposedLimits[c]}`);
                }
                if (income > 0 && r.proposedSavings + r.spendableTotal > income + 0.011 && !r.overIncome) bad.push(`seed=${seed} over income but not flagged`);
            }
        }
        expect(bad.slice(0, 8)).toEqual([]);
    });

    it('an unmatched bill is added on top of spending in Build and only floors it in Rebalance (documented difference)', () => {
        // Handoff outstanding #8. Energy Co (unmatched, ordinary Bills spending £80) + a £120 Council tax bill:
        // Build 200, Rebalance max(80, 120) = 120. Pinned so a change to either side is noticed.
        const base = { currentBudgets: {}, monthlyIncome: 3000, monthlyGoalsNeed: 0 };
        const rows = ['07', '08', '09'].map(m => spend(`2026-${m}-05`, 'Bills', 80, 'Energy Co'));
        const p = plan(makeInputs({ transactions: [...steady({ Food: 300 }), ...rows], obligations: [obligation({ id: 'o1', name: 'Council tax', total_amount: 120 })] }), base);
        const r = rebalanceOf(p, base);
        expect(p.limits!.Bills).toBe(200);
        expect(r.proposedLimits.Bills).toBe(120);
    });
});

// ═════════════════════════════════════════════════════════════════════════════
// 10. buildBudgetFromAudit directly
// ═════════════════════════════════════════════════════════════════════════════

describe('buildBudgetFromAudit directly', () => {
    const auditOf = (rows: AuditTransaction[], income: number) => auditSpending(rows, { monthlyIncome: income, currencySymbol: '£', analysisStart: '2025-10-01T00:00:00Z', analysisEnd: NOW.toISOString() });

    it('without commitmentsSeparateFromSpending a commitment is a floor under spending (the legacy contract)', () => {
        const b = buildBudgetFromAudit(auditOf(steady({ Bills: 100 }), 2000), { currencySymbol: '£', committedMonthly: { Bills: 120 } });
        expect(b.needs.breakdown.find(l => l.category === 'Bills')?.amount).toBe(120);
        const added = buildBudgetFromAudit(auditOf(steady({ Bills: 100 }), 2000), { currencySymbol: '£', committedMonthly: { Bills: 120 }, commitmentsSeparateFromSpending: true });
        expect(added.needs.breakdown.find(l => l.category === 'Bills')?.amount).toBe(220);
    });

    it('a negative or non-numeric committed amount, saved limit or goal need is ignored, not propagated', () => {
        const b = buildBudgetFromAudit(auditOf(steady({ Food: 300 }), 2000), {
            currencySymbol: '£',
            committedMonthly: { Bills: -50, Housing: 'x' as unknown as number, Savings: 40 },
            currentBudgets: { Food: -20, Shopping: NaN, Other: 'abc' as unknown as number },
            monthlyGoalsNeed: -100,
        });
        for (const section of [b.needs, b.wants, b.savings]) {
            expect(Number.isFinite(section.amount)).toBe(true);
            for (const line of section.breakdown) expect(line.amount).toBeGreaterThan(0);
        }
        expect(BAD_TEXT.test(b.advice)).toBe(false);
    });

    it('a Savings commitment is not planned as a bill (money put aside is not spent)', () => {
        const b = buildBudgetFromAudit(auditOf(steady({ Food: 300 }), 2000), { currencySymbol: '£', committedMonthly: { Savings: 500 }, commitmentsSeparateFromSpending: true });
        expect(b.savings.amount).toBeLessThan(500);
    });

    it('is deterministic: two calls give the identical budget and note order', () => {
        const audit = auditOf(steady({ Food: 300, Shopping: 600, Housing: 900 }), 1800);
        const opts = { currencySymbol: '£', monthlyGoalsNeed: 500, currentBudgets: { Housing: 900 }, keepSavedLimits: true, commitmentsSeparateFromSpending: true } as const;
        expect(JSON.stringify(buildBudgetFromAudit(audit, opts))).toBe(JSON.stringify(buildBudgetFromAudit(audit, opts)));
    });

    it('does not mutate the audit it is given', () => {
        const audit = auditOf(steady({ Food: 300, Shopping: 600, Housing: 900 }), 1800);
        const before = JSON.stringify(audit);
        buildBudgetFromAudit(audit, { currencySymbol: '£', monthlyGoalsNeed: 500, keepSavedLimits: true });
        expect(JSON.stringify(audit)).toBe(before);
    });

    it('budgetCommitmentsFromInputs gives the same committed totals as the plan (one source of bills)', () => {
        for (const o of OUTCOMES.slice(0, 60)) {
            if (!o.p) continue;
            expect(budgetCommitmentsFromInputs(o.s.inputs).committedMonthly).toEqual(o.p.committedMonthly);
        }
    });
});


// ═════════════════════════════════════════════════════════════════════════════
// 11. More properties: monotonicity, scale, stability, reasons, categories
// ═════════════════════════════════════════════════════════════════════════════

describe('monotonicity and scale over the seeded scenarios', () => {
    const ready = () => OUTCOMES.filter(o => o.p?.status === 'ready' && o.p.limits && o.s.opts.monthlyIncome > 0);
    const k = (s: Scenario) => (s.ccy === 'OMR' ? 0.4 : 1);

    it('more income never lowers any limit (needs, wants or Savings)', () => {
        const bad: string[] = [];
        for (const o of ready()) {
            const richer = plan(o.s.inputs, { ...o.s.opts, sym: o.s.sym, monthlyIncome: o.s.opts.monthlyIncome + 500 * k(o.s) });
            if (richer.status !== 'ready') { bad.push(`seed=${o.s.seed} became ${richer.status}`); continue; }
            const lower = CATEGORY_NAMES.filter(c => richer.limits![c] + 0.011 < o.p!.limits![c]);
            if (lower.length) bad.push(`seed=${o.s.seed} ${lower.map(c => `${c} ${o.p!.limits![c]}->${richer.limits![c]}`).join(' ')}`);
        }
        expect(ready().length).toBeGreaterThan(100);
        expect(bad.slice(0, 5)).toEqual([]);
    });

    it('a bigger goal never changes an essential, never lowers Savings and never raises a want', () => {
        const bad: string[] = [];
        for (const o of ready()) {
            const more = plan(o.s.inputs, { ...o.s.opts, sym: o.s.sym, monthlyGoalsNeed: o.s.opts.monthlyGoalsNeed + 200 * k(o.s) });
            if (more.status !== 'ready') { bad.push(`seed=${o.s.seed} became ${more.status}`); continue; }
            for (const c of CATEGORY_NAMES) {
                const a = o.p!.limits![c];
                const b = more.limits![c];
                const wrong = c === 'Savings' ? b + 0.011 < a : NEEDS.includes(c) ? Math.abs(a - b) > 0.011 : b > a + 0.011;
                if (wrong) bad.push(`seed=${o.s.seed} ${c} ${a}->${b}`);
            }
        }
        expect(bad.slice(0, 5)).toEqual([]);
    });

    it('ten times the money gives ten times the limits (no hard-coded amount in the planner)', () => {
        const bad: string[] = [];
        const f = 10;
        for (const o of ready().filter(x => x.s.ccy === 'GBP')) {
            const i = o.s.inputs;
            const scaled: BudgetBuildInputs = {
                ...i,
                transactions: i.transactions.map(t => ({ ...t, amount: Number(t.amount) * f })),
                subscriptions: i.subscriptions.map(x => ({ ...x, amount: Number(x.amount) * f })),
                sources: { ...i.sources, obligations: i.sources.obligations.map(x => ({ ...x, total_amount: Number(x.total_amount) * f })) },
                cash: i.cash == null ? null : i.cash * f,
            };
            const q = plan(scaled, {
                sym: o.s.sym, monthlyIncome: o.s.opts.monthlyIncome * f, monthlyGoalsNeed: o.s.opts.monthlyGoalsNeed * f,
                currentBudgets: Object.fromEntries(Object.entries(o.s.opts.currentBudgets).map(([c, v]) => [c, v * f])),
            });
            if (q.status !== o.p!.status) { bad.push(`seed=${o.s.seed} status ${o.p!.status}->${q.status}`); continue; }
            for (const c of CATEGORY_NAMES) if (Math.abs(q.limits![c] - o.p!.limits![c] * f) > 0.2 * f) bad.push(`seed=${o.s.seed} ${c} ${o.p!.limits![c] * f} vs ${q.limits![c]}`);
        }
        expect(bad.slice(0, 5)).toEqual([]);
    });

    it('every limit that moves from the saved plan by half a unit or more has a reason', () => {
        expect(violations(({ s, p }) => {
            if (p.status !== 'ready' || !p.limits) return null;
            const missing = CATEGORY_NAMES.filter(c => Math.abs(p.limits![c] - saved(s, c)) >= 0.5 && !p.reasons[c]);
            return missing.length ? `no reason for ${missing.map(c => `${c} ${saved(s, c)}->${p.limits![c]}`).join(', ')}` : null;
        })).toEqual([]);
    });

    it('a reason that names a bill amount names the real committed amount for that category', () => {
        expect(violations(({ p }) => {
            const bad = Object.entries(p.reasons).filter(([c, r]) => r.text === N.reasonCommitted && Number(r.tokens?.['{amount}']?.replace(/[^0-9.]/g, '')) > 0
                && Math.abs(Number(r.tokens!['{amount}'].replace(/[^0-9.]/g, '')) - (p.committedMonthly[c] ?? 0)) > 0.011 + 0.005 * (p.committedMonthly[c] ?? 0));
            return bad.length ? `reason amount differs from committed: ${JSON.stringify(bad)}` : null;
        })).toEqual([]);
    });
});

describe('Build: repeated presses', () => {
    // FINDING 11 (medium): the bills-only gate ("Too little spending history for everyday limits yet")
    // is `!hasSufficientData && !hasExistingPlan`. Saving the bills-only plan makes the user "have a plan",
    // so the next press builds everyday limits from the same too-little history (Food £300, Shopping
    // £200 from one month) and the note says "Kept the limits you set".
    it('after the bills-only plan is saved, a second press does not invent the everyday limits the first refused to guess', () => {
        const inputs = makeInputs({
            transactions: steady({ Food: 300, Shopping: 200 }, ['09']),
            obligations: [obligation({ id: 'o1', name: 'Rent', total_amount: 700 })],
        });
        const first = plan(inputs, { monthlyIncome: 2000 });
        expect(first.adviceParts[0].text).toBe(N.billsOnly);
        const second = plan(inputs, { monthlyIncome: 2000, currentBudgets: first.limits! });
        expect(second.limits).toEqual(first.limits);
    });

    it('a high-confidence press on a saved plan is stable once nothing is left to cut (a second press changes nothing)', () => {
        const inputs = makeInputs({ transactions: steady({ Food: 300, Shopping: 200 }) });
        const first = plan(inputs, { monthlyIncome: 3000, currentBudgets: { Food: 300, Shopping: 200 } });
        const second = plan(inputs, { monthlyIncome: 3000, currentBudgets: first.limits! });
        expect(second.limits).toEqual(first.limits);
        expect(second.status).toBe('ready');
    });

    it('no changes: a saved plan that already matches usual spending, with room to spare and the aim reached, changes nothing', () => {
        const inputs = makeInputs({ transactions: steady({ Food: 300, Shopping: 200 }) });
        const savedPlan = { Food: 300, Shopping: 200, Savings: 450 };
        const p = plan(inputs, { monthlyIncome: 3000, currentBudgets: savedPlan });
        const changed = CATEGORY_NAMES.filter(c => Math.abs(p.limits![c] - ((savedPlan as Record<string, number>)[c] ?? 0)) > 0.005);
        expect(changed).toEqual([]);
        expect(p.reasons).toEqual({});
    });
});

describe('commitment categories by name', () => {
    // FINDING 12 (low): commitmentCategoryFromName defers to canonicalizeBudgetCategory, whose Housing
    // keyword `rent` has no word boundary, so "Current account fee" or "Parents allowance" are filed under
    // Housing. Rebalance's old rule (`\b(rent|mortgage)\b`) filed them under Bills.
    it.each([['Current account fee'], ['Parents allowance'], ['Parent loan top-up']])('%s is a Bills line, not Housing', (name) => {
        expect(commitmentCategoryFromName(name)).toBe('Bills');
        expect(obligationBudgetCategory(name)).toBe('Bills');
    });

    it.each([['Rent', 'Housing'], ['Flat rent', 'Housing'], ['Mortgage', 'Housing'], ['Ground rent', 'Housing'], ['Council tax', 'Bills'], ['Brent Council tax', 'Bills'], ['Home insurance', 'Bills'], ['Student loan', 'Bills'], ['', 'Bills']])('%p -> %s', (name, expected) => {
        expect(commitmentCategoryFromName(name)).toBe(expected);
    });

    it('null and undefined bill names fall back to Bills', () => {
        expect(commitmentCategoryFromName(null)).toBe('Bills');
        expect(commitmentCategoryFromName(undefined)).toBe('Bills');
    });
});

describe('hand-built scenarios for the note kinds the random scenarios rarely reach', () => {
    const clean = (p: BudgetPlan) => allSentences(p).filter(x => BAD_TEXT.test(x.text));

    it('one purchase and nothing else: need_more_history (singular), no leftover tokens', () => {
        const p = plan(makeInputs({ transactions: [spend('2026-10-20', 'Food', 12, 'Cafe')] }));
        expect(p.status).toBe('need_more_history');
        expect(p.limits).toBeNull();
        expect(texts(p.adviceParts)).toEqual([B.needMoreHistoryOne]);
    });

    it('five purchases: need_more_history names the count', () => {
        const rows = [1, 2, 3, 4, 5].map(d => spend(`2026-10-0${d}`, 'Food', 10, 'Cafe'));
        const p = plan(makeInputs({ transactions: rows }));
        expect(p.status).toBe('need_more_history');
        expect(fillBuildNote(p.adviceParts)).toContain('5 tracked purchases');
        expect(clean(p)).toEqual([]);
    });

    it('nothing at all: no_history', () => {
        const p = plan(makeInputs());
        expect(p.status).toBe('no_history');
        expect(p.limits).toBeNull();
        expect(p.essentials).toEqual([]);
    });

    it('a bill with an amount but no due date is named, not planned', () => {
        const p = plan(makeInputs({
            transactions: steady({ Food: 300 }),
            obligations: [obligation({ id: 'o1', name: 'Dentist plan', total_amount: 25, next_due_date: null })],
        }), { monthlyIncome: 2000 });
        expect(texts(p.checks)).toContain(N.noDueDate);
        expect(fillBuildNote(p.checks)).toContain('Dentist plan has no due date');
        expect(p.validated).toBe(false);
        expect(clean(p)).toEqual([]);
    });

    it('a lone large Bills payment is spread over a year and asked about', () => {
        const rows = [...steady({ Food: 300 }), spend('2026-09-14', 'Bills', 480, 'Annual licence')];
        const p = plan(makeInputs({ transactions: rows }), { monthlyIncome: 3000 });
        expect(texts(p.checks)).toContain(N.spreadBill);
        expect(clean(p)).toEqual([]);
    });

    it('cash that exactly covers the bills and essentials says there is no flexible money left', () => {
        const base = makeInputs({ transactions: steady({ Food: 300 }), obligations: [obligation({ id: 'o1', name: 'Rent', total_amount: 600, next_due_date: day(3) })], payday: day(20), cash: 0 });
        const probe = plan(base, { monthlyIncome: 3000, currentBudgets: { Food: 300 } });
        const need = probe.window.billsDue + probe.window.essentials;
        const p = plan({ ...base, cash: need }, { monthlyIncome: 3000, currentBudgets: { Food: 300 } });
        expect(p.windowNote?.text).toBe(N.windowTight);
        expect(clean(p)).toEqual([]);
    });

    it('a last BNPL payment is described with its end date', () => {
        const bnpl = subscription({ id: 'k1', name: 'Klarna', amount: 50, cycle: 'weekly', next_billing_date: day(3), is_bnpl: true, bnpl_installment_count: 4, bnpl_installments_paid: 3 });
        const p = plan(makeInputs({ transactions: steady({ Food: 300 }), subscriptions: [bnpl] }), { monthlyIncome: 3000 });
        expect(texts(p.evidence)).toContain(N.evidenceCommitmentEnds);
        expect(clean(p)).toEqual([]);
    });

    it('payments matched by name are listed as such in the evidence', () => {
        const gym = ['07', '08', '09'].map(m => spend(`2026-${m}-06`, 'Health', 30, 'PureGym'));
        const p = plan(makeInputs({ transactions: [...steady({ Food: 300 }), ...gym], obligations: [obligation({ id: 'o1', name: 'PureGym membership', total_amount: 30 })] }), { monthlyIncome: 3000 });
        expect(texts(p.evidence)).toContain(N.evidenceMatched);
        expect(clean(p)).toEqual([]);
    });

    it('a limit nudged by under half a unit says it was kept', () => {
        const rows = steady({ Food: 300.3 });
        const p = plan(makeInputs({ transactions: rows }), { monthlyIncome: 3000, currentBudgets: { Food: 300 } });
        expect(p.limits!.Food).toBeCloseTo(300.3, 2);
        expect(p.reasons.Food?.text).toBe(N.reasonKept);
        expect(clean(p)).toEqual([]);
    });
});

describe('Build vs Rebalance: where they disagree on purpose', () => {
    // QUESTION (not asserted as a bug): a new user with one month of history and a rent bill.
    // The editor says "Too little spending history for everyday limits yet" and plans the bill only;
    // the dashboard Rebalance card (Pro) proposes Food £300 and Shopping £200 from the same month
    // ("Your budget is ready"). Pinned so a change to either side is noticed.
    it('thin history, no saved plan: Build covers bills only, Rebalance proposes everyday limits', () => {
        const inputs = makeInputs({ transactions: steady({ Food: 300, Shopping: 200 }, ['09']), obligations: [obligation({ id: 'o1', name: 'Rent', total_amount: 700 })] });
        const base = { currentBudgets: {}, monthlyIncome: 2000, monthlyGoalsNeed: 0 };
        const p = plan(inputs, base);
        const r = buildRestructureProposal({
            baselines: [{ category: 'Food', mean_monthly: 300, sample_count: 1 }, { category: 'Shopping', mean_monthly: 200, sample_count: 1 }],
            ...base, committedMonthly: p.committedMonthly, currencySymbol: '£', currencyCode: 'GBP', now: NOW.toISOString(),
        });
        expect(p.limits!.Food).toBe(0);
        expect(r.proposedLimits.Food).toBe(300);
    });

    it('same inputs at every confidence level (low, medium, high) and with a saved plan: identical limits in Build and Rebalance', () => {
        const diffs: string[] = [];
        let compared = 0;
        for (let seed = 1; seed <= 300; seed++) {
            const rng = new Rng(seed * 7 + 3);
            const months = rng.pick([['09'], ['08', '09'], ['07', '08', '09'], ['01', '02', '03']]);
            const spendMap: Record<string, number> = {};
            for (const c of ['Food', 'Transport', 'Shopping', 'Entertainment', 'Other']) if (rng.chance(0.7)) spendMap[c] = rng.money(40, 600);
            if (Object.keys(spendMap).length === 0) spendMap.Food = 250;
            const currentBudgets: Record<string, number> = {};
            for (const c of CATEGORY_NAMES) if (rng.chance(0.5)) currentBudgets[c] = rng.money(20, 600);
            if (Object.keys(currentBudgets).length === 0) currentBudgets.Food = 100;
            const monthlyIncome = rng.money(900, 6000);
            const monthlyGoalsNeed = rng.chance(0.5) ? 0 : rng.float(30, 1500);
            const p = plan(makeInputs({ transactions: steady(spendMap, months), obligations: [obligation({ id: 'o1', name: 'Rent', total_amount: rng.money(300, 1200) })] }), { monthlyIncome, monthlyGoalsNeed, currentBudgets });
            if (p.status !== 'ready' && p.status !== 'over_income') continue;
            compared++;
            const sampleCount = p.audit.confidence === 'low' ? 1 : p.audit.confidence === 'medium' ? 2 : 4;
            const r = buildRestructureProposal({
                baselines: p.audit.byCategory.map(c => ({ category: c.category, mean_monthly: c.monthlyAvg, sample_count: sampleCount })),
                currentBudgets, monthlyIncome, monthlyGoalsNeed, committedMonthly: p.committedMonthly, currencySymbol: '£', currencyCode: 'GBP', now: NOW.toISOString(),
            });
            if (p.status === 'over_income') { if (!r.overIncome) diffs.push(`seed=${seed} Build over, Rebalance not`); continue; }
            if (r.overIncome) { diffs.push(`seed=${seed} Rebalance over, Build ready`); continue; }
            for (const cat of CATEGORY_NAMES) {
                const a = p.limits![cat];
                const b = r.proposedLimits[cat] ?? 0;
                if (Math.abs(a - b) > 0.011) diffs.push(`seed=${seed} ${p.audit.confidence} ${cat}: Build ${a} vs Rebalance ${b}`);
            }
        }
        expect(compared).toBeGreaterThan(200);
        expect(diffs.slice(0, 5)).toEqual([]);
    });
});

describe('questions pinned (current behaviour, not asserted to be wrong)', () => {
    // QUESTION: the handoff says the obligations RPC's due-date catch-up rule now applies to every
    // irregular bill. A £1,200 yearly bill with no pot, due 20 days out, is planned at £1,200 this month,
    // so a £2,400 earner with £950 rent and £400 food is told they are £150 over income and gets no
    // limits; at 35 days the plan is Bills £1,043 / Savings £0 / Shopping £6; at 120 days Bills £304.
    // The review's proposal reads "alongside the ongoing monthly planning amount" (£100) with the
    // gap shown in the payment window. Pinned so a change either way is noticed.
    it('a yearly £1,200 bill with no pot: the monthly plan swings with its due date', () => {
        const at = (dueIn: number) => plan(makeInputs({
            transactions: steady({ Food: 400, Shopping: 150 }),
            obligations: [obligation({ id: 'o1', name: 'Rent', total_amount: 950, next_due_date: day(2) }), obligation({ id: 'o2', name: 'Car insurance', total_amount: 1200, frequency: 'yearly', next_due_date: day(dueIn) })],
            payday: day(12), cash: 1500,
        }), { monthlyIncome: 2400 });
        // Calendar months since the stress review (30 Oct → 4 Dec is 1 + 4/30), so 35 days out is
        // over income too; the question for the owner is in the handoff.
        expect(at(20).status).toBe('over_income');
        expect(at(35).status).toBe('over_income');
        expect(at(120).limits!.Bills).toBeCloseTo(1200 / (3 + 28 / 29), 2);
        expect(at(300).limits!.Bills).toBeCloseTo(1200 / (9 + 27 / 31), 2);
        expect(at(300).commitments.find(c => c.name === 'Car insurance')!.steadyMonthly).toBe(100);
    });

    // QUESTION: the same "£0.01 tolerance" lets needs exceed income by a penny and still be "ready".
    it('needs a penny over income are still planned (tolerance of 0.01 in the over-income check)', () => {
        const p = plan(makeInputs({ transactions: steady({ Food: 300 }), obligations: [obligation({ id: 'o1', name: 'Rent', total_amount: 900 })] }), { monthlyIncome: 1199.99, currentBudgets: { Housing: 900, Food: 300 } });
        expect(p.status).toBe('ready');
        expect(sum(Object.values(p.limits!))).toBeCloseTo(1200, 6);
    });

    // QUESTION: a goal past its date with money still to find contributes nothing, so it vanishes from
    // the plan instead of showing as a shortfall (computeMonthlyGoalContribution: "0 if overdue").
    it('an overdue unfinished goal needs nothing', async () => {
        const need = await personalGoalsMonthlyNeed([{ target_amount: 1000, current_amount: 100, target_date: '2026-09-01', currency_code: 'GBP' }], 'GBP', NOW.toISOString(), async (a) => ({ converted: a }));
        expect(need).toBe(0);
    });

    // QUESTION: on low-confidence history every press moves a limit 25% closer to the sparse observation
    // (Food saved £81.27 with £302.51 logged: £136.58, then £178.06, ...). Not idempotent by design.
    it('low confidence: repeated presses keep moving a limit toward the sparse observation', () => {
        const inputs = makeInputs({ transactions: steady({ Food: 300 }, ['09']) });
        let budgets: Record<string, number> = { Food: 80 };
        const seen: number[] = [];
        for (let i = 0; i < 3; i++) {
            const p = plan(inputs, { monthlyIncome: 3000, currentBudgets: budgets });
            seen.push(p.limits!.Food);
            budgets = { ...budgets, Food: p.limits!.Food };
        }
        expect(p0(seen)).toEqual([135, 176.25, 207.19]);
    });

    // The "needs moved" branch of buildBudgetFromAudit can no longer run (essentials never give way),
    // so the committedStays sentence is unreachable.
    it('the "committed stays" sentence never appears', () => {
        const seen = OUTCOMES.some(o => o.p && texts(o.p.adviceParts).includes(B.committedStays));
        expect(seen).toBe(false);
    });
});
const p0 = (xs: number[]) => xs.map(x => Math.round(x * 100) / 100);
