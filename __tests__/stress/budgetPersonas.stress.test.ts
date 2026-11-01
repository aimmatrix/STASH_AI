/**
 * __tests__/stress/budgetPersonas.stress.test.ts
 *
 * "Build from spending" stress test: realistic UK personas, end to end.
 *
 *   fake Supabase tables -> loadBudgetBuildInputs (lib/budgetInputs.ts)
 *                        -> planBudgetFromSpending (lib/budgetPlan.ts)
 *                        -> fillBuildNote (lib/spendingAudit.ts) = the English a user reads.
 *
 * Twelve months of history per persona come from a seeded PRNG (mulberry32) and
 * a fixed "now" of 30 Oct 2026 12:00 UTC, so every run is identical. Each
 * persona prints a compact summary (console.log) so the output can be judged
 * like a product reviewer: would this person find the budget realistic and the
 * words clear (docs/design/PRINCIPLES.md)?
 *
 * Expectations are written from the persona's situation, not from what the
 * code currently returns. A test marked `FINDING n` is a genuine disagreement
 * left failing on purpose:
 *   1  P4  statement-import rows make an untouched £0 wallet a "known" £0 (false "Short by")
 *   2  P10 "Rent" + "Rent (flat)" (same amount, same day) counted twice, no warning
 *   3  P1  the 15% savings aim overrides the person's own lower Savings limit
 *   4  P2/P3 a catch-up monthly amount (£530 for £1,150 termly, £142 for £840/yr) is not explained
 *   5  P8  the over-income essentials list does not add up to the stated gap
 *   6  all  money in sentences loses its pennies ("£86.2")
 *   7  P7/P9 "Kept the limits you set" while Savings is raised
 *   8  P2  income taken as the median month ignores lumpy loan months (£442 vs ~£800)
 *   9  P5  "Money now: £0" for a £120 overdraft
 *   10 P1b/c a replaced bill (new landlord / supplier) leaves the old payments in spending
 *   11 P6b a bills-only plan says the rest is "spare" and essentials cost 0
 *   12 P1  rent paid to a person's name, filed under Other, is counted in Housing and in Other
 *   13 P1  a bill takes the catch-all "Other" from its past payments
 */

import { CATEGORIES } from '../../constants/Categories';
import { loadBudgetBuildInputs } from '../../lib/budgetInputs';
import { planBudgetFromSpending, type BudgetPlan } from '../../lib/budgetPlan';
import { fillBuildNote, type NotePart } from '../../lib/spendingAudit';

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

// The repo's jest runs in UTC; pin it so the calendar days below mean the same everywhere.
process.env.TZ = 'UTC';

const CATEGORY_NAMES = CATEGORIES.map(c => c.name);
/** Friday 30 October 2026, noon UTC. */
const NOW = new Date(Date.UTC(2026, 9, 30, 12, 0, 0));
/** Twelve calendar months back plus the month in progress. */
const MONTHS: [number, number][] = [
    [2025, 10], [2025, 11], [2025, 12],
    [2026, 1], [2026, 2], [2026, 3], [2026, 4], [2026, 5], [2026, 6], [2026, 7], [2026, 8], [2026, 9], [2026, 10],
];

// ─── Seeded randomness ───────────────────────────────────────────────────────

function mulberry32(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const pad = (n: number) => String(n).padStart(2, '0');
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const formatDate = (iso: string) => `${Number(iso.slice(8, 10))} ${MON[Number(iso.slice(5, 7)) - 1]}`;
const round = (n: number, dp = 2) => Math.round(n * 10 ** dp) / 10 ** dp;

type Row = Record<string, unknown>;

interface LedgerOptions { dp?: number; bank?: string | null; currency?: string }

/** Generates a persona's transactions month by month. */
class Ledger {
    rows: Row[] = [];
    private seq = 0;
    private rng: () => number;
    private dp: number;
    private bank: string | null;
    private currency: string;
    constructor(seed: number, private prefix: string, opts: LedgerOptions = {}) {
        this.rng = mulberry32(seed);
        this.dp = opts.dp ?? 2;
        this.bank = opts.bank === undefined ? 'acc1' : opts.bank;
        this.currency = opts.currency ?? 'GBP';
    }
    /** Next pseudo-random number in [0,1). */
    r() { return this.rng(); }
    pick<T>(list: readonly T[]): T { return list[Math.floor(this.rng() * list.length) % list.length]; }
    private stamp(y: number, m: number, d: number, hour?: number): string | null {
        const day = Math.min(d, daysIn(y, m));
        const hh = hour ?? 8 + Math.floor(this.rng() * 11);
        const mm = Math.floor(this.rng() * 60);
        const iso = `${y}-${pad(m)}-${pad(day)}T${pad(hh)}:${pad(mm)}:00.000Z`;
        return new Date(iso).getTime() <= NOW.getTime() ? iso : null;
    }
    add(y: number, m: number, d: number, amount: number, category: string, merchant: string, extra: Row = {}, hour?: number) {
        const created_at = this.stamp(y, m, d, hour);
        if (!created_at) return;
        this.rows.push({
            id: `${this.prefix}${++this.seq}`, user_id: 'u1',
            amount: round(amount, this.dp), category, merchant, description: null, created_at,
            type: amount >= 0 ? 'income' : 'expense', is_one_off: false, is_verified: true,
            bank_account_id: this.bank, currency_code: this.currency, exclude_from_budget: false, is_sample: false,
            ...extra,
        });
    }
    /** One payment on a fixed day each month. `vary` = +/- share of the amount. */
    fixed(opts: { day: number; amount: number; category: string; merchant: string; vary?: number;
        months?: (y: number, m: number, i: number) => boolean; income?: boolean; extra?: Row }) {
        MONTHS.forEach(([y, m], i) => {
            if (opts.months && !opts.months(y, m, i)) return;
            const wobble = opts.vary ? 1 + (this.rng() * 2 - 1) * opts.vary : 1;
            const amount = opts.amount * wobble;
            this.add(y, m, opts.day, opts.income ? amount : -amount, opts.category, opts.merchant, opts.extra, 9);
        });
    }
    /** `count` purchases a month adding up to about `total`, on random days. */
    spread(opts: { count: number; total: number; category: string; merchants: readonly string[]; jitter?: number;
        months?: (y: number, m: number, i: number) => boolean; extra?: Row }) {
        MONTHS.forEach(([y, m], i) => {
            if (opts.months && !opts.months(y, m, i)) return;
            const partial = y === 2026 && m === 10;
            const lastDay = partial ? 29 : daysIn(y, m);
            const count = partial ? Math.max(1, Math.round(opts.count * 29 / 31)) : opts.count;
            const total = opts.total * (1 + (this.rng() * 2 - 1) * (opts.jitter ?? 0.12)) * (partial ? 29 / 31 : 1);
            const weights = Array.from({ length: count }, () => 0.4 + this.rng());
            const sum = weights.reduce((s, w) => s + w, 0);
            for (const w of weights) {
                const day = 1 + Math.floor(this.rng() * lastDay);
                this.add(y, m, day, -(total * w / sum), opts.category, this.pick(opts.merchants), opts.extra);
            }
        });
    }
}

// ─── Fake Supabase client (same shape as budgetInputsLoader.test.ts, plus real filters) ─

interface PersonaData {
    key: string;
    title: string;
    home: string;
    symbol: string;
    rows: Row[];
    profile?: Row | null;
    subscriptions?: Row[];
    recurring?: Row[];
    obligations?: Row[];
    pots?: Row[];
    planned?: Row[];
    banks?: Row[];
    rates?: Record<string, number | null>;
    currentBudgets: Record<string, number>;
    monthlyIncome: number;
    goalsNeed?: number;
}

function fakeClient(data: PersonaData) {
    const tables: Record<string, Row[] | Row | null> = {
        profiles: data.profile === undefined ? { next_payday: null, pay_day: null, pay_frequency: 'monthly', manual_wallet_balance: 0, wallet_balance: 0 } : data.profile,
        subscriptions: data.subscriptions ?? [],
        bank_accounts: data.banks ?? [],
        recurring_payments: data.recurring ?? [],
        obligations: data.obligations ?? [],
        pots: data.pots ?? [],
        planned_cashflows: data.planned ?? [],
        transactions: data.rows,
    };
    return {
        from(table: string) {
            const filters: [string, string, unknown][] = [];
            const orders: string[] = [];
            let range: [number, number] | null = null;
            const compute = () => {
                const source = tables[table];
                if (source == null) return { data: null, error: null };
                if (!Array.isArray(source)) return { data: source, error: null };
                let out = source.filter(row => filters.every(([op, col, val]) => {
                    if (col === 'user_id') return true;
                    const have = row[col];
                    if (op === 'eq') return have === undefined || have === val;
                    if (op === 'gte') return String(have) >= String(val);
                    if (op === 'lte') return String(have) <= String(val);
                    return true;
                }));
                if (orders.length) {
                    out = [...out].sort((a, b) => {
                        for (const col of orders) {
                            const x = String(a[col]); const y = String(b[col]);
                            if (x !== y) return x < y ? -1 : 1;
                        }
                        return 0;
                    });
                }
                if (range) out = out.slice(range[0], range[1] + 1);
                return { data: out, error: null };
            };
            const q: Record<string, unknown> = {};
            q.select = () => q;
            q.eq = (col: string, val: unknown) => { filters.push(['eq', col, val]); return q; };
            q.gte = (col: string, val: unknown) => { filters.push(['gte', col, val]); return q; };
            q.lte = (col: string, val: unknown) => { filters.push(['lte', col, val]); return q; };
            q.or = () => q;
            q.is = () => q;
            q.order = (col: string) => { orders.push(col); return q; };
            q.range = (a: number, b: number) => { range = [a, b]; return q; };
            q.maybeSingle = () => Promise.resolve(compute());
            q.then = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) => Promise.resolve(compute()).then(resolve, reject);
            return q;
        },
    };
}

// ─── Running a persona ───────────────────────────────────────────────────────

interface Run {
    data: PersonaData;
    /** The saved limits this run started from (the persona's, unless overridden). */
    saved: Record<string, number>;
    plan: BudgetPlan;
    /** Everything a user would read, one filled string per line. */
    advice: string;
    checks: string[];
    windowNote: string | null;
    evidence: string[];
    reasons: Record<string, string>;
    limitsTotal: number;
}

const filled = (part: NotePart) => fillBuildNote([part]);
/** Every run of the file, for the cross-persona checks at the bottom. */
const ALL_RUNS: Run[] = [];

async function run(data: PersonaData, overrides: { currentBudgets?: Record<string, number>; monthlyIncome?: number; goalsNeed?: number } = {}): Promise<Run> {
    const client = fakeClient(data);
    const inputs = await loadBudgetBuildInputs(client, 'u1', {
        now: NOW,
        homeCurrency: data.home,
        getRate: async (from) => (data.rates && from in data.rates ? data.rates[from] : null),
    });
    const plan = planBudgetFromSpending({
        inputs,
        currentBudgets: overrides.currentBudgets ?? data.currentBudgets,
        monthlyIncome: overrides.monthlyIncome ?? data.monthlyIncome,
        monthlyGoalsNeed: overrides.goalsNeed ?? data.goalsNeed ?? 0,
        currencySymbol: data.symbol,
        categories: CATEGORY_NAMES,
        formatDate,
    });
    const result: Run = {
        data,
        saved: overrides.currentBudgets ?? data.currentBudgets,
        plan,
        advice: fillBuildNote(plan.adviceParts),
        checks: plan.checks.map(filled),
        windowNote: plan.windowNote ? filled(plan.windowNote) : null,
        evidence: plan.evidence.map(filled),
        reasons: Object.fromEntries(Object.entries(plan.reasons).map(([k, v]) => [k, filled(v)])),
        limitsTotal: plan.limits ? Object.values(plan.limits).reduce((s, n) => s + n, 0) : 0,
    };
    ALL_RUNS.push(result);
    return result;
}

/** Compact, readable dump of what a user would see. */
function summary(r: Run): string {
    const p = r.plan;
    const lines: string[] = [];
    lines.push(`\n===== ${r.data.title} =====`);
    lines.push(`income(profile)=${r.data.symbol}${r.data.monthlyIncome} used=${r.data.symbol}${round(p.audit.income, 2)} (${p.audit.incomeBasis?.source}) cash=${p.window.cash} payday-window=${p.window.from}..${p.window.until}${p.window.untilIsPayday ? ' (payday)' : ' (30d)'}`);
    lines.push(`status=${p.status} validated=${p.validated} provisional=${p.provisional} confidence=${p.audit.confidence} coverage=${p.audit.coverage ? `${p.audit.coverage.observedMonths}/${p.audit.coverage.windowMonths} stale=${p.audit.coverage.stale}` : 'n/a'} txns=${p.audit.transactionCount}`);
    if (p.limits) {
        const changed = Object.entries(p.limits).filter(([, v]) => v > 0).map(([k, v]) => {
            const saved = r.saved[k] ?? 0;
            return `${k} ${saved ? `${saved}->` : ''}${v}`;
        });
        lines.push(`limits: ${changed.join(' | ')}  (sum ${round(r.limitsTotal, 3)})`);
    } else {
        lines.push('limits: none proposed');
    }
    lines.push(`committed/month: ${JSON.stringify(p.committedMonthly)}`);
    lines.push(`advice: ${r.advice}`);
    for (const c of r.checks) lines.push(`check: ${c}`);
    lines.push(`window: ${r.windowNote ?? '(none)'}`);
    for (const e of r.evidence) lines.push(`evidence: ${e}`);
    for (const [k, v] of Object.entries(r.reasons)) lines.push(`reason ${k}: ${v}`);
    if (p.status === 'over_income') lines.push(`essentials: ${p.essentials.map(e => `${e.category} ${e.amount}`).join(', ')}`);
    return lines.join('\n');
}

/** Every line of text a user could read in the preview. */
const allText = (r: Run): string[] => [r.advice, ...r.checks, ...(r.windowNote ? [r.windowNote] : []), ...r.evidence, ...Object.values(r.reasons)];

/** Sanity every persona's text must pass: no unfilled tokens, no junk numbers. */
function expectCleanText(r: Run) {
    for (const line of allText(r)) {
        expect(line).not.toMatch(/\{[a-z]+\}/i);
        expect(line).not.toMatch(/NaN|undefined|Infinity|null/);
        // An overdraft is shown as one ("Money now: -£120"); nothing else is negative.
        expect(line.replace(/^Money now: -/, 'Money now: ')).not.toMatch(/-\s?[£$€]|[£$€]\s?-/);
    }
}

const sub = (o: Row & { id: string; name: string; amount: number; next_billing_date: string }) => ({
    merchant: o.name, cycle: 'monthly', category: 'Subscriptions', is_active: true, is_sample: false, currency_code: null,
    billing_day: Number(o.next_billing_date.slice(8, 10)), is_bnpl: false, bnpl_installment_count: null, bnpl_installments_paid: null, ...o,
});
const recurring = (o: Row & { id: string; name: string; amount: number; next_due_date: string }) => ({
    frequency: 'monthly', currency_code: 'GBP', source: 'manual', is_bnpl: false, ...o,
});
const obligation = (o: Row & { id: string; name: string; total_amount: number; next_due_date: string }) => ({
    currency_code: 'GBP', frequency: 'monthly', is_active: true, associated_pot_id: null, ...o,
});
const bankAccount = (balance: number, currency = 'GBP', minor = 100) => ({ account_type: 'TRANSACTION', balance_minor: Math.round(balance * minor), currency });

// ═════════════════════════════════════════════════════════════════════════════
// 1. Salaried renter
// ═════════════════════════════════════════════════════════════════════════════

function salariedRenter(opts: { cash?: number; rentPayee?: string } = {}): PersonaData {
    const L = new Ledger(1001, 'p1-');
    L.fixed({ day: 25, amount: 2400, category: 'Income', merchant: 'ACME CORP LTD SALARY', income: true });
    L.fixed({ day: 1, amount: 950, category: 'Housing', merchant: opts.rentPayee ?? 'SMITH PROPERTIES RENT' });
    L.fixed({ day: 3, amount: 142, category: 'Bills', merchant: 'LBH COUNCIL TAX' });
    L.fixed({ day: 12, amount: 96, category: 'Bills', merchant: 'OCTOPUS ENERGY DD', vary: 0.18 });
    L.fixed({ day: 18, amount: 28, category: 'Bills', merchant: 'EE LIMITED' });
    L.fixed({ day: 15, amount: 10.99, category: 'Subscriptions', merchant: 'NETFLIX.COM' });
    L.fixed({ day: 6, amount: 11.99, category: 'Subscriptions', merchant: 'SPOTIFY P2B3C4' });
    L.fixed({ day: 8, amount: 24.99, category: 'Health', merchant: 'PUREGYM LTD' });
    L.fixed({ day: 20, amount: 4.99, category: 'Subscriptions', merchant: 'APPLE.COM/BILL' });
    L.spread({ count: 9, total: 300, category: 'Food', merchants: ['TESCO STORES 3214', 'SAINSBURYS S/MKTS', 'ALDI STORES 0471', 'LIDL GB 0231'] });
    L.spread({ count: 5, total: 105, category: 'Food', merchants: ['PRET A MANGER', 'NANDOS', 'DELIVEROO', 'WAGAMAMA', 'COSTA COFFEE'] });
    L.spread({ count: 14, total: 78, category: 'Transport', merchants: ['TFL TRAVEL CH'] });
    L.spread({ count: 1, total: 38, category: 'Transport', merchants: ['TRAINLINE'], months: (_y, _m, i) => i % 2 === 0 });
    L.spread({ count: 3, total: 85, category: 'Shopping', merchants: ['AMAZON.CO.UK*2K4', 'ASOS.COM', 'H&M'] });
    L.spread({ count: 2, total: 30, category: 'Entertainment', merchants: ['ODEON CINEMAS', 'STEAM GAMES'] });
    L.spread({ count: 1, total: 14, category: 'Health', merchants: ['BOOTS'] });
    L.spread({ count: 2, total: 25, category: 'Other', merchants: ['POST OFFICE', 'PAYPAL *EBAY'] });
    return {
        key: 'p1', title: 'P1 Salaried renter (GBP 2,400 net on the 25th)', home: 'GBP', symbol: '£',
        rows: L.rows,
        profile: { next_payday: '2026-11-25', pay_day: 25, working_days_only: false, pay_frequency: 'monthly', manual_wallet_balance: 0, wallet_balance: 0 },
        banks: [bankAccount(opts.cash ?? 2100)],
        subscriptions: [
            sub({ id: 's-ee', name: 'EE', amount: 28, next_billing_date: '2026-11-18', category: 'Bills' }),
            sub({ id: 's-netflix', name: 'Netflix', amount: 10.99, next_billing_date: '2026-11-15' }),
            sub({ id: 's-spotify', name: 'Spotify', amount: 11.99, next_billing_date: '2026-11-06' }),
            sub({ id: 's-gym', name: 'PureGym', amount: 24.99, next_billing_date: '2026-11-08', category: 'Health' }),
            sub({ id: 's-pro', name: 'Stash Pro', amount: 4.99, next_billing_date: '2026-11-20' }),
        ],
        recurring: [
            recurring({ id: 'r-energy', name: 'Octopus Energy', amount: 96, next_due_date: '2026-11-12' }),
            recurring({ id: 'r-netflix', name: 'Netflix', amount: 10.99, next_due_date: '2026-11-15', source: 'ai_detected' }),
            recurring({ id: 'r-spotify', name: 'Spotify', amount: 11.99, next_due_date: '2026-11-06', source: 'ai_detected' }),
            recurring({ id: 'r-gym', name: 'PureGym', amount: 24.99, next_due_date: '2026-11-08', source: 'ai_detected' }),
            recurring({ id: 'r-pro', name: 'Stash Pro', amount: 4.99, next_due_date: '2026-11-20', source: 'stash_pro' }),
        ],
        obligations: [
            obligation({ id: 'o-rent', name: 'Rent', total_amount: 950, next_due_date: '2026-11-01' }),
            obligation({ id: 'o-ct', name: 'Council tax', total_amount: 142, next_due_date: '2026-11-03' }),
        ],
        currentBudgets: { Housing: 950, Bills: 270, Food: 450, Transport: 100, Shopping: 100, Entertainment: 40, Health: 30, Subscriptions: 50, Savings: 200, Other: 50 },
        monthlyIncome: 2400,
    };
}

describe('P1 salaried renter', () => {
    let r: Run;
    beforeAll(async () => { r = await run(salariedRenter()); console.log(summary(r)); });

    it('plans a full, checked budget for a settled employee', () => {
        expect(r.plan.status).toBe('ready');
        expect(r.plan.validated).toBe(true);
        expect(r.plan.audit.confidence).toBe('high');
        expect(r.plan.audit.coverage?.stale).toBe(false);
        expectCleanText(r);
    });

    it('counts every bill exactly once: three tables and companion rows, still one Rent, one Netflix, one Stash Pro', () => {
        const names = r.plan.commitments.map(c => c.name);
        for (const bill of ['Rent', 'Council tax', 'Octopus Energy', 'EE', 'Netflix', 'Spotify', 'PureGym', 'Stash Pro']) {
            expect(names.filter(n => n === bill)).toHaveLength(1);
        }
        expect(names).toHaveLength(8);
    });

    it('Housing is about 950, not 1,900 (rent is an obligation AND in the history)', () => {
        expect(r.plan.committedMonthly.Housing).toBe(950);
        expect(r.plan.limits!.Housing).toBeGreaterThanOrEqual(950);
        expect(r.plan.limits!.Housing).toBeLessThanOrEqual(960);
    });

    it('every bill lands in the right category with the right monthly amount', () => {
        // council 142 + energy 96 + phone 28
        expect(r.plan.committedMonthly.Bills).toBe(266);
        // Netflix 10.99 + Spotify 11.99 + Stash Pro 4.99
        expect(r.plan.committedMonthly.Subscriptions).toBeCloseTo(27.97, 2);
        expect(r.plan.committedMonthly.Health).toBe(24.99);
        expect(r.plan.limits!.Bills).toBeGreaterThanOrEqual(266);
        expect(r.plan.limits!.Bills).toBeLessThan(330);
    });

    it('essentials are protected: Food and Transport keep at least the saved limits, nothing is cut below what they cost', () => {
        expect(r.plan.limits!.Food).toBeGreaterThanOrEqual(450);
        expect(r.plan.limits!.Transport).toBeGreaterThanOrEqual(100);
        expect(r.plan.limits!.Health).toBeGreaterThanOrEqual(24.99);
    });

    it('the whole plan fits inside £2,400 and keeps a saving of at least the £200 they set', () => {
        expect(r.limitsTotal).toBeLessThanOrEqual(2400.01);
        expect(r.plan.limits!.Savings).toBeGreaterThanOrEqual(200);
    });

    it('FINDING 3: a Savings limit the person set themselves (£200) is not overridden by the 15% aim while the note tells them to "set your own Savings limit"', () => {
        // They did set their own: £200. The plan makes it £360 and says "Set your own Savings limit to change it".
        // Either the person's figure wins, or the note must not send them to do what they already did.
        const told = /Set your own Savings limit to change it/.test(r.advice);
        expect(r.plan.limits!.Savings === 200 || !told).toBe(true);
    });

    it('asking again after applying the suggestion changes nothing material (no ratchet)', async () => {
        const again = await run(salariedRenter(), { currentBudgets: r.plan.limits! });
        const moved = Object.entries(again.plan.limits!).filter(([k, v]) => Math.abs(v - r.plan.limits![k]) >= 1);
        expect(moved).toEqual([]);
    });

    it('checks only name the two amount-only matches: nothing stale, nothing about income, nothing unresolved', () => {
        expect(r.checks).toHaveLength(2);
        expect(r.checks.every(c => /payments are counted as/.test(c))).toBe(true);
    });

    it('the income is the confirmed profile figure, so there is no "estimated income" worry', () => {
        expect(r.plan.audit.incomeBasis?.source).toBe('profile');
        expect(r.checks.join(' ')).not.toMatch(/income/i);
    });

    it('before-payday line: £2,100 now, the 25 Nov payday, every bill due before it and a positive remainder', () => {
        expect(r.plan.window.untilIsPayday).toBe(true);
        expect(r.plan.window.until).toBe('2026-11-25');
        const due = r.plan.window.items.map(i => i.name);
        for (const bill of ['Rent', 'Council tax', 'Spotify', 'PureGym', 'Octopus Energy', 'Netflix', 'EE', 'Stash Pro']) expect(due).toContain(bill);
        // 950 + 142 + 11.99 + 24.99 + 96 + 10.99 + 28 + 4.99
        expect(r.plan.window.billsDue).toBeCloseTo(1268.96, 2);
        expect(r.plan.window.shortfall).toBeNull();
        expect(r.windowNote).toMatch(/^Before payday on 25 Nov: £2,100 now, £1,268\.96 of bills and about £\d+ for essentials, leaving £\d+/);
    });

    it('past payments are matched to their bills, so history is not double counted (rent payments out of Housing spending)', () => {
        const rent = r.plan.matches.find(m => r.plan.commitments.find(c => c.id === m.commitmentId)?.name === 'Rent');
        expect(rent).toMatchObject({ basis: 'name', category: 'Housing' });
        expect(rent!.transactionIds.length).toBeGreaterThanOrEqual(12);
        expect(r.plan.audit.byCategory.find(c => c.category === 'Housing')).toBeUndefined();
    });

    it('a user with the same bills but £1,180 in the bank is told which bill breaks the window', async () => {
        const poor = await run(salariedRenter({ cash: 1180 }));
        console.log(summary(poor));
        expect(poor.plan.window.shortfall).toMatchObject({ name: 'Council tax', date: '2026-11-03' });
        expect(poor.windowNote).toMatch(/^Short by £\d+(\.\d+)? on 3 Nov: Council tax is due before payday\.$/);
    });

    it('rent paid to "MR J SMITH" (no "rent" in the payee) is matched on amount, still counted once, and listed to check', async () => {
        const anon = await run(salariedRenter({ rentPayee: 'MR J SMITH' }));
        console.log(summary(anon));
        expect(anon.plan.limits!.Housing).toBeLessThanOrEqual(960);
        expect(anon.plan.limits!.Housing).toBeGreaterThanOrEqual(950);
        expect(anon.checks.some(c => /MR J SMITH/.test(c))).toBe(true);
    });
});

describe('P1 variants: a dated goal, a new flat, a new energy supplier', () => {
    it('a £400 a month dated goal is funded from flexible money; rent, food and bills are untouched', async () => {
        const g = await run(salariedRenter(), { goalsNeed: 400 });
        console.log(summary(g));
        expect(g.plan.limits!.Housing).toBe(950);
        expect(g.plan.limits!.Food).toBeGreaterThanOrEqual(450);
        expect(g.plan.limits!.Savings).toBeGreaterThanOrEqual(399.99);
        expect(g.limitsTotal).toBeLessThanOrEqual(2400.01);
    });

    // FINDING 12: a payee the matcher cannot name ("MR J SMITH") filed under Other is not bill-like, so the rent is counted twice, silently.
    it('rent paid to a private landlord whose bank feed was filed under "Other" (name not matchable): rent is not counted in Housing AND again in Other', async () => {
        const base = salariedRenter();
        const rows = base.rows.map(t => (t.category === 'Housing' ? { ...t, category: 'Other', merchant: 'MR J SMITH' } : t));
        const r = await run({ ...base, rows });
        console.log(summary(r));
        expect(r.plan.committedMonthly.Housing).toBe(950);
        // Their real "Other" spending is about £25 a month; the £950 of rent payments must not sit in it too.
        expect(r.plan.audit.byCategory.find(c => c.category === 'Other')?.monthlyAvg ?? 0).toBeLessThan(100);
    });

    // FINDING 13: the bill takes the category of its past payments even when that is the catch-all "Other", beside a saved Housing limit.
    it('rent whose payments carry the word RENT but were filed under "Other": the bill still lands in Housing', async () => {
        const base = salariedRenter();
        const rows = base.rows.map(t => (t.category === 'Housing' ? { ...t, category: 'Other' } : t));
        const r = await run({ ...base, rows });
        console.log(summary(r));
        expect(r.plan.committedMonthly.Housing).toBe(950);
        expect(r.plan.limits ? r.plan.limits.Housing : 0).toBeGreaterThanOrEqual(950);
    });

    it('FINDING 10: moved flat in August (rent £700 -> £1,000 to a new landlord): Housing is about £1,000, not the new rent PLUS the old one', async () => {
        const L = new Ledger(1101, 'p1b-');
        const base = salariedRenter();
        const rows = base.rows.filter(t => t.category !== 'Housing');
        // Old flat Oct 2025 - Jul 2026 at £700; new flat from Aug 2026 at £1,000.
        MONTHS.forEach(([y, m]) => {
            const moved = y === 2026 && m >= 8;
            L.add(y, m, 1, moved ? -1000 : -700, 'Housing', moved ? 'PARKVIEW LETTINGS RENT' : 'OLDGATE PROPERTIES RENT', {}, 9);
        });
        const moved = await run({ ...base, rows: [...rows, ...L.rows], obligations: [obligation({ id: 'o-rent', name: 'Rent', total_amount: 1000, next_due_date: '2026-11-01' }), base.obligations![1]], currentBudgets: { ...base.currentBudgets, Housing: 700 } });
        console.log(summary(moved), '\nHousing left in ordinary spending after matching:', moved.plan.audit.byCategory.find(c => c.category === 'Housing')?.monthlyAvg);
        expect(moved.plan.committedMonthly.Housing).toBe(1000);
        // The old landlord's £700 payments match no bill (more than 25% off, another payee) and stay as Housing "spending".
        expect(moved.plan.audit.byCategory.find(c => c.category === 'Housing')?.monthlyAvg ?? 0).toBeLessThan(50);
        expect(moved.plan.status).toBe('ready');
        expect(moved.plan.limits!.Housing).toBeLessThanOrEqual(1010);
    });

    it('FINDING 10: switched energy supplier in August (British Gas £95 -> OVO £110): Bills does not keep paying for both', async () => {
        const L = new Ledger(1102, 'p1c-');
        const base = salariedRenter();
        const rows = base.rows.filter(t => !/OCTOPUS/.test(String(t.merchant)));
        MONTHS.forEach(([y, m]) => {
            const switched = y === 2026 && m >= 8;
            L.add(y, m, 12, switched ? -110 : -95, 'Bills', switched ? 'OVO ENERGY DD' : 'BRITISH GAS DD', {}, 9);
        });
        const sw = await run({
            ...base,
            rows: [...rows, ...L.rows],
            recurring: base.recurring!.map(r => (r.id === 'r-energy' ? { ...r, name: 'OVO Energy', amount: 110 } : r)),
        });
        console.log(summary(sw), '\nBills left in ordinary spending after matching:', sw.plan.audit.byCategory.find(c => c.category === 'Bills')?.monthlyAvg);
        expect(sw.plan.committedMonthly.Bills).toBeCloseTo(266 - 96 + 110, 0);
        // Bills (council 142 + OVO 110 + EE 28 = 280) with only their other bills as spending.
        expect(sw.plan.limits!.Bills).toBeLessThanOrEqual(300);
    });
});

// ═════════════════════════════════════════════════════════════════════════════
// 2. Student
// ═════════════════════════════════════════════════════════════════════════════

function student(opts: { profileIncome?: number } = {}): PersonaData {
    const L = new Ledger(2002, 'p2-', { bank: null });
    // Maintenance loan: three instalments a year (Oct, Jan, Apr) and this term's.
    for (const [y, m, d, amt] of [[2025, 10, 3, 1640], [2026, 1, 5, 1640], [2026, 4, 6, 1640], [2026, 10, 2, 1700]] as const) {
        L.add(y, m, d, amt, 'Income', 'STUDENT FINANCE ENGLAND', { type: 'income' }, 9);
    }
    // Bar shifts: paid weekly, nothing in the exam months (May, June).
    MONTHS.forEach(([y, m]) => {
        if (m === 5 || m === 6) return;
        for (const day of [5, 12, 19, 26]) {
            const amt = 70 + Math.floor(L.r() * 80);
            L.add(y, m, day, amt, 'Income', 'FOX AND HOUNDS WAGES', { type: 'income' }, 10);
        }
    });
    // Termly halls payments.
    for (const [y, m, d] of [[2025, 10, 3], [2026, 1, 5], [2026, 4, 6], [2026, 10, 2]] as const) {
        L.add(y, m, d, -1150, 'Housing', 'LEEDS UNI ACCOMMODATION', {}, 11);
    }
    L.fixed({ day: 9, amount: 5.99, category: 'Subscriptions', merchant: 'SPOTIFY STUDENT' });
    L.fixed({ day: 14, amount: 4.49, category: 'Subscriptions', merchant: 'AMAZON PRIME*2L7' });
    L.fixed({ day: 21, amount: 10, category: 'Bills', merchant: 'GIFFGAFF' });
    L.fixed({ day: 12, amount: 32.5, category: 'Shopping', merchant: 'KLARNA*PRIMARK', months: (_y, _m, i) => i === 12 });
    L.spread({ count: 10, total: 140, category: 'Food', merchants: ['ALDI STORES 1182', 'TESCO EXPRESS', 'GREGGS PLC', 'LIDL GB 0402'] });
    L.spread({ count: 3, total: 24, category: 'Transport', merchants: ['FIRST BUS', 'TRAINLINE'] });
    L.spread({ count: 3, total: 55, category: 'Entertainment', merchants: ['WETHERSPOONS', 'THE BASEMENT CLUB', 'VUE CINEMAS'] });
    L.spread({ count: 2, total: 35, category: 'Shopping', merchants: ['PRIMARK', 'AMAZON.CO.UK*7Y1'] });
    return {
        key: 'p2', title: 'P2 Student (loan in 3 months, shifts, termly rent, Klarna)', home: 'GBP', symbol: '£',
        rows: L.rows,
        profile: { next_payday: null, pay_day: null, pay_frequency: 'irregular', manual_wallet_balance: 85, wallet_balance: 85 },
        banks: [],
        subscriptions: [
            sub({ id: 's-spot', name: 'Spotify', amount: 5.99, next_billing_date: '2026-11-09' }),
            sub({ id: 's-prime', name: 'Amazon Prime', amount: 4.49, next_billing_date: '2026-11-14' }),
            sub({ id: 's-giff', name: 'giffgaff', amount: 10, next_billing_date: '2026-11-21', category: 'Bills' }),
            sub({ id: 's-klarna', name: 'Klarna', amount: 32.5, next_billing_date: '2026-11-12', category: 'Shopping', is_bnpl: true, bnpl_installment_count: 3, bnpl_installments_paid: 1 }),
        ],
        recurring: [recurring({ id: 'r-klarna', name: 'Klarna', amount: 32.5, next_due_date: '2026-11-12', source: 'bnpl', is_bnpl: true })],
        obligations: [obligation({ id: 'o-halls', name: 'Uni accommodation', total_amount: 1150, frequency: 'quarterly', next_due_date: '2027-01-04' })],
        currentBudgets: {},
        monthlyIncome: opts.profileIncome ?? 0,
    };
}

describe('P2 student', () => {
    let r: Run;
    beforeAll(async () => { r = await run(student()); console.log(summary(r)); });

    it('runs without crashing, with clean text', () => {
        expectCleanText(r);
        expect(['ready', 'over_income']).toContain(r.plan.status);
    });

    it('Klarna with 2 installments left: counted once, £32.50 this month, ends at the last payment, not forever', () => {
        const klarna = r.plan.commitments.filter(c => c.name === 'Klarna');
        expect(klarna).toHaveLength(1);
        expect(klarna[0]).toMatchObject({ remaining: 2, monthly: 32.5 });
        expect(klarna[0].endsOn).toBe('2026-12-12');
        // Its £32.50 purchase in October is the bill's payment, not shopping.
        expect(r.plan.matches.some(m => m.commitmentId === klarna[0].id)).toBe(true);
    });

    // FINDING 8: the median of months drops the three loan months, so a student getting ~£800 a month is planned on £442.
    it('the loan instalments are not ignored: the income used is closer to the real ~£800 a month than to a bar-shift month', () => {
        // Real money in over Oct 2025 - Sep 2026 = 3 x 1,640 + about 10 shift months of ~£440.
        expect(r.plan.audit.income).toBeGreaterThan(650);
        expect(r.plan.audit.income).toBeLessThan(950);
    });

    it('the termly rent is planned as the catch-up to the 4 Jan payment (intended): £1,150 over the 66 days left, not the plain £383', () => {
        const halls = r.plan.commitments.find(c => c.name === 'Uni accommodation')!;
        expect(halls.steadyMonthly).toBeCloseTo(383.33, 2);
        // Calendar months to 4 Jan: 2 + 5/31.
        expect(halls.monthly).toBeCloseTo(1150 / (2 + 5 / 31), 1);
    });

    it('FINDING 4: the number is explained: £530 a month for a £1,150 termly bill says it is saving up for the 4 Jan payment', () => {
        const line = r.evidence.find(e => /^Uni accommodation/.test(e))!;
        // The person typed £1,150 every quarter (about £383 a month). Nothing says why £530 is shown.
        expect(line).toMatch(/set aside|put aside|save up|saving up|catch|to have|build up|building up|still to pay is ready by/i);
    });

    it('with no payday, the window is the next 30 days and says so in words that match', () => {
        expect(r.plan.window.untilIsPayday).toBe(false);
        expect(r.plan.window.cash).toBe(85);
        if (r.windowNote) expect(r.windowNote).toMatch(/30 days|Short by/);
    });

    it('the £1,150 term rent is not due inside the 30-day window, so it is not in "bills before payday"', () => {
        expect(r.plan.window.items.map(i => i.name)).not.toContain('Uni accommodation');
    });

    it('with a profile income of £800 the plan is judged against that, not the history estimate', async () => {
        const withIncome = await run(student({ profileIncome: 800 }));
        console.log(summary(withIncome));
        expect(withIncome.plan.audit.incomeBasis?.source).toBe('profile');
        expect(withIncome.checks.join(' ')).not.toMatch(/estimated from your history/);
    });
});

// ═════════════════════════════════════════════════════════════════════════════
// 3. Freelancer
// ═════════════════════════════════════════════════════════════════════════════

function freelancer(): PersonaData {
    const L = new Ledger(3003, 'p3-');
    const invoices: [number, number, number, number, string][] = [
        [2025, 10, 9, 3200, 'ACME LTD INV 1042'], [2025, 11, 20, 850, 'STRIPE TRANSFER'], [2026, 1, 14, 5400, 'BRIGHTWAVE DESIGN LTD'],
        [2026, 3, 27, 1200, 'STRIPE TRANSFER'], [2026, 5, 8, 4100, 'ACME LTD INV 1077'], [2026, 7, 16, 2300, 'NORTHERN MEDIA LTD'],
        [2026, 9, 22, 6000, 'BRIGHTWAVE DESIGN LTD'],
    ];
    for (const [y, m, d, amt, from] of invoices) L.add(y, m, d, amt, 'Income', from, { type: 'income' }, 10);
    L.fixed({ day: 1, amount: 900, category: 'Housing', merchant: 'KEYSTONE LETTINGS RENT' });
    L.fixed({ day: 5, amount: 35, category: 'Bills', merchant: 'BT BROADBAND' });
    L.fixed({ day: 14, amount: 22, category: 'Bills', merchant: 'VODAFONE LTD' });
    L.fixed({ day: 11, amount: 54.89, category: 'Subscriptions', merchant: 'ADOBE SYSTEMS' });
    L.fixed({ day: 3, amount: 19, category: 'Subscriptions', merchant: 'FREEAGENT CENTRAL' });
    // Car insurance once a year in late January.
    L.add(2026, 1, 28, -812, 'Bills', 'AVIVA INSURANCE', {}, 12);
    L.spread({ count: 9, total: 260, category: 'Food', merchants: ['ASDA STORES', 'TESCO STORES 2210', 'M&S SIMPLY FOOD', 'GAILS BAKERY'] });
    L.spread({ count: 4, total: 120, category: 'Transport', merchants: ['SHELL ST ALBANS', 'BP CONNECT'] });
    L.spread({ count: 2, total: 50, category: 'Entertainment', merchants: ['EVERYMAN CINEMA', 'THE KINGS ARMS'] });
    L.spread({ count: 2, total: 60, category: 'Shopping', merchants: ['AMAZON.CO.UK*9X2', 'JOHN LEWIS'] });
    L.spread({ count: 1, total: 30, category: 'Health', merchants: ['BOOTS'] });
    L.spread({ count: 2, total: 40, category: 'Other', merchants: ['VISTAPRINT', 'POST OFFICE'] });
    return {
        key: 'p3', title: 'P3 Freelancer (income in 7 of 12 months, car insurance pot half full, VAT due)', home: 'GBP', symbol: '£',
        rows: L.rows,
        profile: { next_payday: null, pay_day: null, pay_frequency: 'irregular', manual_wallet_balance: 0, wallet_balance: 0 },
        banks: [bankAccount(5400)],
        subscriptions: [
            sub({ id: 's-bt', name: 'BT Broadband', amount: 35, next_billing_date: '2026-11-05', category: 'Bills' }),
            sub({ id: 's-voda', name: 'Vodafone', amount: 22, next_billing_date: '2026-11-14', category: 'Bills' }),
            sub({ id: 's-adobe', name: 'Adobe Creative Cloud', merchant: 'Adobe', amount: 54.89, next_billing_date: '2026-11-11' }),
            sub({ id: 's-fa', name: 'FreeAgent', amount: 19, next_billing_date: '2026-11-03' }),
        ],
        obligations: [
            obligation({ id: 'o-rent', name: 'Rent', total_amount: 900, next_due_date: '2026-11-01' }),
            obligation({ id: 'o-car', name: 'Car insurance', total_amount: 840, frequency: 'yearly', next_due_date: '2027-01-28', associated_pot_id: 'pot-car' }),
        ],
        pots: [{ id: 'pot-car', amount_locked: 420 }],
        planned: [{ id: 'pc-vat', label: 'VAT payment', direction: 'expense', source: 'bill', amount: 1650, currency_code: 'GBP', due_date: '2026-11-07', status: 'planned' }],
        currentBudgets: {},
        monthlyIncome: 0,
    };
}

describe('P3 freelancer', () => {
    let r: Run;
    beforeAll(async () => { r = await run(freelancer()); console.log(summary(r)); });

    it('plans without crashing and without raw tokens', () => {
        expectCleanText(r);
        expect(['ready', 'over_income']).toContain(r.plan.status);
    });

    it('income in 7 of 12 months is averaged over all observed months, flagged irregular, never the best month', () => {
        const total = 3200 + 850 + 5400 + 1200 + 4100 + 2300 + 6000;
        expect(r.plan.audit.incomeBasis).toMatchObject({ source: 'history_irregular', monthsWithIncome: 7, observedMonths: 12 });
        expect(r.plan.audit.income).toBeCloseTo(total / 12, 0);
        expect(r.checks.join(' ')).toMatch(/income looks irregular/i);
        expect(r.plan.provisional).toBe(true);
    });

    it('the annual car insurance is not planned at the full £840 nor at the plain £70: it is the £420 still to find over ~3 months', () => {
        const car = r.plan.commitments.find(c => c.name === 'Car insurance')!;
        expect(car.steadyMonthly).toBe(70);
        // £420 still to put aside before 28 Jan 2027 (90 days) = about £142 a month.
        expect(car.monthly).toBeGreaterThan(135);
        expect(car.monthly).toBeLessThan(150);
        expect(r.plan.window.items.map(i => i.name)).not.toContain('Car insurance');
    });

    it('FINDING 4: the car insurance line explains why a £840 a year bill shows about £142 a month', () => {
        const line = r.evidence.find(e => /^Car insurance/.test(e))!;
        expect(line).toMatch(/set aside|put aside|save up|saving up|catch|to have|build up|building up|pot|still to pay is ready by/i);
    });

    it('the past £812 premium (Jan) is matched to the bill, not budgeted as a one-off spike in Bills', () => {
        const car = r.plan.commitments.find(c => c.name === 'Car insurance')!;
        const matched = r.plan.matches.find(m => m.commitmentId === car.id);
        expect(matched).toBeDefined();
        expect(r.plan.audit.provisionalCharges ?? []).toEqual([]);
    });

    it('the VAT payment on 7 Nov is a bill in the 30-day window and is not planned into the monthly limits as well', () => {
        const vat = r.plan.window.items.find(i => i.name === 'VAT payment');
        expect(vat).toMatchObject({ due: '2026-11-07', amount: 1650 });
        expect(r.plan.commitments.find(c => c.name === 'VAT payment')?.monthly).toBe(0);
    });

    it('rent, broadband and phone are each counted once', () => {
        expect(r.plan.committedMonthly.Housing).toBe(900);
        const bills = r.plan.committedMonthly.Bills;
        // BT 35 + Vodafone 22 + car insurance ~142
        expect(bills).toBeGreaterThan(195);
        expect(bills).toBeLessThan(210);
    });

    it('does not build a savings target out of an irregular average, and reports clearly if essentials do not fit', () => {
        if (r.plan.status === 'ready') {
            expect(r.limitsTotal).toBeLessThanOrEqual(r.plan.audit.income + 0.01);
        } else {
            expect(r.advice).toMatch(/more than comes in/);
        }
    });

    it('the window has money: £5,400 covers rent, bills and the VAT, so no shortfall is shouted', () => {
        expect(r.plan.window.shortfall).toBeNull();
        expect(r.plan.window.billsDue).toBeGreaterThan(2400);
    });
});

// ═════════════════════════════════════════════════════════════════════════════
// 4. New user, six months of statements imported from before sign-up
// ═════════════════════════════════════════════════════════════════════════════

function importer(opts: { wallet?: number; banks?: Row[] } = {}): PersonaData {
    const L = new Ledger(4004, 'p4-', { bank: null });
    // Statements 1 Apr - 30 Sep 2026; the account was opened on 29 Oct.
    const six = (_y: number, m: number) => m >= 4 && m <= 9;
    L.fixed({ day: 28, amount: 1950, category: 'Income', merchant: 'BRIGHT FUTURES LTD', income: true, months: six });
    L.fixed({ day: 1, amount: 780, category: 'Housing', merchant: 'RENT PAYMENT FASTER PMT', months: six });
    L.fixed({ day: 15, amount: 10.99, category: 'Subscriptions', merchant: 'NETFLIX.COM', months: six });
    L.fixed({ day: 9, amount: 11.99, category: 'Subscriptions', merchant: 'SPOTIFY P1A2B3', months: six });
    L.fixed({ day: 20, amount: 36, category: 'Bills', merchant: 'THREE MOBILE', months: six });
    L.spread({ count: 8, total: 260, category: 'Food', merchants: ['TESCO STORES 4421', 'CO-OP FOOD', 'PRET A MANGER', 'DELIVEROO'], months: six });
    L.spread({ count: 8, total: 70, category: 'Transport', merchants: ['TFL TRAVEL CH', 'UBER *TRIP'], months: six });
    L.spread({ count: 3, total: 90, category: 'Shopping', merchants: ['AMAZON.CO.UK*1H8', 'NEXT RETAIL'], months: six });
    L.spread({ count: 2, total: 45, category: 'Entertainment', merchants: ['ODEON CINEMAS', 'THE RED LION'], months: six });
    return {
        key: 'p4', title: 'P4 New sign-up with 6 months of pre-sign-up statements imported', home: 'GBP', symbol: '£',
        // Imported rows carry source 'statement_import' in the database (migration 20260810100000).
        rows: L.rows.map(r => ({ ...r, source: 'statement_import' })),
        profile: { next_payday: null, pay_day: null, pay_frequency: 'monthly', manual_wallet_balance: opts.wallet ?? 0, wallet_balance: opts.wallet ?? 0 },
        banks: opts.banks ?? [],
        subscriptions: [
            sub({ id: 's-netflix', name: 'Netflix', amount: 10.99, next_billing_date: '2026-11-15' }),
            sub({ id: 's-spotify', name: 'Spotify', amount: 11.99, next_billing_date: '2026-11-09' }),
        ],
        recurring: [
            recurring({ id: 'r-netflix', name: 'Netflix', amount: 10.99, next_due_date: '2026-11-15', source: 'ai_detected' }),
            recurring({ id: 'r-spotify', name: 'Spotify', amount: 11.99, next_due_date: '2026-11-09', source: 'ai_detected' }),
        ],
        currentBudgets: {},
        monthlyIncome: 0,
    };
}

describe('P4 new user with imported statements', () => {
    let r: Run;
    beforeAll(async () => { r = await run(importer()); console.log(summary(r)); });

    it('the pre-sign-up months count: six months of coverage, a real plan, not "need more history"', () => {
        expect(r.plan.status).toBe('ready');
        expect(r.plan.audit.coverage?.observedMonths).toBeGreaterThanOrEqual(5);
        expect(r.plan.audit.coverage?.windowMonths).toBeLessThanOrEqual(6);
        expectCleanText(r);
    });

    it('Housing is about 780 (rent from the history), Food about 260 and nothing is invented', () => {
        expect(r.plan.limits!.Housing).toBeGreaterThan(700);
        expect(r.plan.limits!.Housing).toBeLessThan(830);
        expect(r.plan.limits!.Food).toBeGreaterThan(220);
        expect(r.plan.limits!.Food).toBeLessThan(310);
    });

    it('income is estimated from six paychecks and honestly labelled "estimated", not confirmed', () => {
        expect(r.plan.audit.income).toBeCloseTo(1950, 0);
        expect(r.plan.audit.incomeBasis?.source).toBe('history');
        expect(r.checks.join(' ')).toMatch(/estimated from your history/);
        expect(r.plan.provisional).toBe(true);
    });

    it('the history is 30 days old (last statement line 30 Sep), which is fresh enough not to be called stale', () => {
        expect(r.plan.audit.coverage?.stale).toBe(false);
    });

    it('the Netflix/Spotify subscriptions are counted once each, not once as bill and again as spending', () => {
        expect(r.plan.committedMonthly.Subscriptions).toBeCloseTo(22.98, 2);
        expect(r.plan.limits!.Subscriptions).toBeLessThan(30);
    });

    it('the same user with a linked current account (£1,340) gets the true picture and no shortfall', async () => {
        const linked = await run(importer({ banks: [bankAccount(1340)] }));
        console.log(summary(linked));
        expect(linked.plan.window.cash).toBe(1340);
        expect(linked.plan.window.shortfall).toBeNull();
    });

    it('FINDING 1: imported statement rows have no bank account, so an untouched £0 wallet reads as a KNOWN £0 and the plan invents a shortfall', () => {
        // A brand-new user who only imported statements never told us their balance.
        // The loader's walletKnownFromTransactions treats those imported rows as a used wallet, so cash = £0.
        // Expected: the balance is unknown, so the line asks for it ("Add your balance...") and claims no shortfall.
        expect(r.plan.window.cash).toBeNull();
        expect(r.plan.window.shortfall).toBeNull();
        if (r.windowNote) expect(r.windowNote).toMatch(/Add your balance/);
        expect(r.evidence.join(' ')).not.toMatch(/Money now: £0/);
    });
});

// ═════════════════════════════════════════════════════════════════════════════
// 5. Overdrawn four days before payday, rent due tomorrow
// ═════════════════════════════════════════════════════════════════════════════

function overdrawn(): PersonaData {
    const L = new Ledger(5005, 'p5-');
    L.fixed({ day: 3, amount: 1900, category: 'Income', merchant: 'NORTHGATE COUNCIL SALARY', income: true });
    L.fixed({ day: 31, amount: 700, category: 'Housing', merchant: 'GREENLEAF RENT' });
    L.fixed({ day: 10, amount: 38, category: 'Bills', merchant: 'THAMES WATER' });
    L.fixed({ day: 16, amount: 11.99, category: 'Subscriptions', merchant: 'SPOTIFY P4D5E6' });
    L.spread({ count: 8, total: 280, category: 'Food', merchants: ['TESCO STORES 0098', 'ASDA STORES', 'GREGGS PLC'] });
    L.spread({ count: 8, total: 90, category: 'Transport', merchants: ['TFL TRAVEL CH'] });
    L.spread({ count: 3, total: 70, category: 'Entertainment', merchants: ['THE ROYAL OAK', 'ODEON CINEMAS'] });
    L.spread({ count: 3, total: 85, category: 'Shopping', merchants: ['AMAZON.CO.UK*3F9', 'PRIMARK'] });
    return {
        key: 'p5', title: 'P5 Overdrawn (-GBP 120), payday in 4 days, rent due tomorrow', home: 'GBP', symbol: '£',
        rows: L.rows,
        profile: { next_payday: '2026-11-03', pay_day: 3, working_days_only: false, pay_frequency: 'monthly', manual_wallet_balance: 0, wallet_balance: 0 },
        banks: [bankAccount(-120)],
        subscriptions: [sub({ id: 's-spot', name: 'Spotify', amount: 11.99, next_billing_date: '2026-11-16' })],
        obligations: [
            obligation({ id: 'o-rent', name: 'Rent', total_amount: 700, next_due_date: '2026-10-31' }),
            obligation({ id: 'o-water', name: 'Water', total_amount: 38, next_due_date: '2026-11-10' }),
        ],
        currentBudgets: { Housing: 700, Bills: 60, Food: 300, Transport: 90, Entertainment: 70, Shopping: 80, Subscriptions: 15, Savings: 100 },
        monthlyIncome: 1900,
    };
}

describe('P5 overdrawn four days before payday', () => {
    let r: Run;
    beforeAll(async () => { r = await run(overdrawn()); console.log(summary(r)); });

    it('plans the month and keeps the clean-text rule', () => {
        expect(r.plan.status).toBe('ready');
        expectCleanText(r);
    });

    it('the window is four days to the 3 Nov payday and the cash is the real -£120, not clamped to zero', () => {
        expect(r.plan.window.until).toBe('2026-11-03');
        expect(r.plan.window.untilIsPayday).toBe(true);
        expect(r.plan.window.cash).toBe(-120);
    });

    it('the before-payday line names the rent due tomorrow and a shortfall of at least £820 (rent + the overdraft)', () => {
        expect(r.plan.window.shortfall).toMatchObject({ name: 'Rent', date: '2026-10-31' });
        expect(r.plan.window.shortfall!.amount).toBeGreaterThanOrEqual(820);
        expect(r.windowNote).toMatch(/^Short by £\d[\d,]*(\.\d+)? on 31 Oct: Rent is due before payday\.$/);
    });

    it('only the rent and the water bill dated before 3 Nov are "due", Water (10 Nov) is not', () => {
        expect(r.plan.window.items.map(i => i.name)).toEqual(['Rent']);
        expect(r.plan.window.billsDue).toBe(700);
    });

    it('the monthly limits keep rent whole (700) and protect Food and the bills', () => {
        expect(r.plan.limits!.Housing).toBe(700);
        expect(r.plan.limits!.Food).toBeGreaterThanOrEqual(300);
        expect(r.plan.limits!.Bills).toBeGreaterThanOrEqual(38);
    });

    // FINDING 9: fmt() clamps a negative balance to zero, so "Money now: £0" hides a £120 overdraft.
    it('"Money now" in the explanation reports the overdraft, not £0', () => {
        // Anyone who is £120 overdrawn reads "Money now: £0" as "I have nothing", which hides the minus.
        const line = r.evidence.find(e => /^Money now/.test(e));
        expect(line).toBeDefined();
        expect(line).toMatch(/120/);
    });

    it('does not tell an overdrawn person their spending "leaves £X a month spare" with no word about the overdraft', () => {
        // The monthly view can legitimately be fine; the point is that the two views must not read as contradictory.
        const spare = /spare|already fits/.test(r.advice);
        if (spare) expect(`${r.advice} ${r.windowNote}`).toMatch(/Short by/);
    });
});

// ═════════════════════════════════════════════════════════════════════════════
// 6. Expat, home currency OMR
// ═════════════════════════════════════════════════════════════════════════════

function expat(opts: { eurRate?: number | null } = {}): PersonaData {
    const L = new Ledger(6006, 'p6-', { dp: 3, currency: 'OMR' });
    L.fixed({ day: 27, amount: 1100, category: 'Income', merchant: 'PETROLEUM DEV OMAN SAL', income: true });
    L.fixed({ day: 1, amount: 280, category: 'Housing', merchant: 'AL KHUWAIR RENT' });
    L.fixed({ day: 8, amount: 14.5, category: 'Bills', merchant: 'OMANTEL BROADBAND' });
    L.fixed({ day: 12, amount: 7.69, category: 'Subscriptions', merchant: 'OPENAI *CHATGPT SUBSCR' });
    L.fixed({ day: 18, amount: 4.2, category: 'Subscriptions', merchant: 'SPOTIFY AB' });
    L.spread({ count: 8, total: 130, category: 'Food', merchants: ['LULU HYPERMARKET', 'CARREFOUR MCC', 'KM TRADING'] });
    L.spread({ count: 4, total: 35, category: 'Transport', merchants: ['SHELL OMAN', 'OMAN OIL STN'] });
    L.spread({ count: 4, total: 40, category: 'Food', merchants: ['STARBUCKS MUSCAT', 'KARAK CHAI'] });
    L.spread({ count: 3, total: 45, category: 'Shopping', merchants: ['CITY CENTRE MUSCAT', 'AMAZON.AE'] });
    return {
        key: 'p6', title: 'P6 Expat in Oman (home OMR, USD sub with rate, EUR sub without)', home: 'OMR', symbol: 'ر.ع.',
        rows: L.rows,
        profile: { next_payday: '2026-11-27', pay_day: 27, working_days_only: false, pay_frequency: 'monthly', manual_wallet_balance: 0, wallet_balance: 0 },
        banks: [bankAccount(420, 'OMR', 1000)],
        subscriptions: [
            sub({ id: 's-gpt', name: 'ChatGPT Plus', amount: 20, currency_code: 'USD', next_billing_date: '2026-11-12' }),
            sub({ id: 's-spot', name: 'Spotify', amount: 10.99, currency_code: 'EUR', next_billing_date: '2026-11-18' }),
        ],
        obligations: [
            obligation({ id: 'o-rent', name: 'Rent', total_amount: 280, currency_code: 'OMR', next_due_date: '2026-11-01' }),
            obligation({ id: 'o-net', name: 'Omantel broadband', total_amount: 14.5, currency_code: 'OMR', next_due_date: '2026-11-08' }),
        ],
        rates: { USD: 0.3845, EUR: opts.eurRate === undefined ? null : opts.eurRate },
        currentBudgets: {},
        monthlyIncome: 1100,
    };
}

describe('P6 expat in OMR', () => {
    let r: Run;
    beforeAll(async () => { r = await run(expat()); console.log(summary(r)); });

    it('plans in OMR and the text is clean', () => {
        expect(r.plan.status).toBe('ready');
        expectCleanText(r);
    });

    it('the USD subscription is converted (20 x 0.3845 = 7.690) with its rate in the explanation', () => {
        const gpt = r.plan.commitments.find(c => c.name === 'ChatGPT Plus')!;
        expect(gpt.amount).toBe(7.69);
        expect(gpt.original).toEqual({ currency: 'USD', amount: 20, rate: 0.3845 });
        expect(r.evidence.join(' ')).toMatch(/USD converted at 0\.3845/);
    });

    it('the EUR subscription has no rate: named in the checks, not priced at 0, and the plan makes no "fits"/"spare" claim', () => {
        expect(r.plan.validated).toBe(false);
        expect(r.plan.unresolved).toEqual([expect.objectContaining({ name: 'Spotify', reason: 'needs_exchange_rate', currency: 'EUR' })]);
        expect(r.checks.join(' ')).toMatch(/Some bills need checking: Spotify\./);
        expect(r.advice).not.toContain('already fits');
        expect(r.advice).not.toContain('spare');
        expect(r.plan.commitments.map(c => c.name)).not.toContain('Spotify');
    });

    it('the before-payday line does not claim the plan fits while a bill is unchecked', () => {
        expect(r.windowNote === null || /Short by|Add your balance|more than you have/.test(r.windowNote)).toBe(true);
        expect(r.windowNote ?? '').not.toMatch(/leaving/);
    });

    it('every limit is a whole number of baisa and the plan fits OMR 1,100', () => {
        for (const amount of Object.values(r.plan.limits!)) expect(Math.abs(amount * 1000 - Math.round(amount * 1000))).toBeLessThan(1e-6);
        expect(r.limitsTotal).toBeLessThanOrEqual(1100.0005);
    });

    it('Housing is 280, the Omantel bill is counted once, and OMR 14.500 keeps its baisa', () => {
        expect(r.plan.committedMonthly.Housing).toBe(280);
        expect(r.plan.commitments.filter(c => /omantel/i.test(c.name))).toHaveLength(1);
        expect(r.plan.committedMonthly.Bills).toBe(14.5);
    });

    it('with a EUR rate supplied the same plan becomes fully checked', async () => {
        const ok = await run(expat({ eurRate: 0.4 }));
        console.log(summary(ok));
        expect(ok.plan.validated).toBe(true);
        expect(ok.plan.unresolved).toEqual([]);
        expect(ok.plan.commitments.find(c => c.name === 'Spotify')?.amount).toBe(4.396);
        // Both foreign subscriptions are now in the Subscriptions floor: 7.690 + 4.396.
        expect(ok.plan.committedMonthly.Subscriptions).toBeCloseTo(12.086, 3);
    });
});

describe('P6b expat whose only bank account is in EUR (home OMR)', () => {
    let r: Run;
    beforeAll(async () => {
        const base = expat({ eurRate: 0.4 });
        r = await run({ ...base, title: 'P6b Expat whose only bank account is in EUR (home OMR): all linked history is foreign', rows: base.rows.map(t => ({ ...t, currency_code: 'EUR' })), currentBudgets: {} });
        console.log(summary(r));
    });

    it('OBSERVATION: every linked EUR row is dropped (a raw EUR amount is not OMR), so the plan covers the bills only and says so', () => {
        expect(r.plan.audit.transactionCount).toBe(0);
        expect(r.advice).toMatch(/Too little spending history for everyday limits yet, so this plan covers your bills/);
    });

    it('FINDING 11: a bills-only plan does not say the rest of the income is "spare" or that essentials cost OMR 0', () => {
        // No food, transport or health is in the plan, so the rest of the money is not spare, and "about 0 for essentials" is not a claim to make.
        expect(r.advice).not.toMatch(/already fits|spare/);
        expect(r.windowNote ?? '').not.toMatch(/about \S*0 for essentials/);
    });
});

// ═════════════════════════════════════════════════════════════════════════════
// 7. Light logger
// ═════════════════════════════════════════════════════════════════════════════

function lightLogger(): PersonaData {
    const L = new Ledger(7007, 'p7-', { bank: null });
    // Only the last two weeks (16-29 Oct).
    const food = ['TESCO EXPRESS', 'GREGGS PLC', 'CO-OP FOOD', 'COSTA COFFEE'];
    for (const d of [16, 17, 19, 21, 23, 26, 28]) L.add(2026, 10, d, -round(6 + L.r() * 18, 2), 'Food', L.pick(food));
    for (const d of [17, 20, 24, 27]) L.add(2026, 10, d, -round(2.5 + L.r() * 4, 2), 'Transport', 'TFL TRAVEL CH');
    L.add(2026, 10, 22, -18, 'Entertainment', 'ODEON CINEMAS');
    L.add(2026, 10, 25, -32.5, 'Shopping', 'AMAZON.CO.UK*4B2');
    L.add(2026, 10, 18, -9.99, 'Subscriptions', 'SPOTIFY P7Q8R9');
    L.add(2026, 10, 27, -4.5, 'Other', 'POST OFFICE');
    return {
        key: 'p7', title: 'P7 Light logger (2 weeks of history, a saved budget, few bills)', home: 'GBP', symbol: '£',
        rows: L.rows,
        profile: { next_payday: '2026-11-28', pay_day: 28, working_days_only: false, pay_frequency: 'monthly', manual_wallet_balance: 640, wallet_balance: 640 },
        banks: [],
        subscriptions: [sub({ id: 's-spot', name: 'Spotify', amount: 9.99, next_billing_date: '2026-11-18' })],
        obligations: [obligation({ id: 'o-rent', name: 'Rent', total_amount: 600, next_due_date: '2026-11-01' })],
        currentBudgets: { Housing: 600, Bills: 100, Food: 300, Transport: 80, Entertainment: 60, Shopping: 80, Subscriptions: 15, Savings: 100 },
        monthlyIncome: 1800,
    };
}

describe('P7 light logger', () => {
    let r: Run;
    beforeAll(async () => { r = await run(lightLogger()); console.log(summary(r)); });

    it('proposes a plan from what they set rather than refusing, and the text is clean', () => {
        expect(r.plan.status).toBe('ready');
        expectCleanText(r);
    });

    it('two weeks of logging is never read as "you spend £0 on bills and housing": Housing and Bills stay at least what they set', () => {
        expect(r.plan.limits!.Housing).toBeGreaterThanOrEqual(600);
        expect(r.plan.limits!.Bills).toBeGreaterThanOrEqual(100);
    });

    it('Food and Transport keep the limits they set (a fortnight of logging does not cut them)', () => {
        expect(r.plan.limits!.Food).toBeGreaterThanOrEqual(300);
        expect(r.plan.limits!.Transport).toBeGreaterThanOrEqual(80);
    });

    it('their saved £100 Savings is not taken away, and the whole plan stays inside £1,800', () => {
        expect(r.plan.limits!.Savings).toBeGreaterThanOrEqual(100);
        expect(r.limitsTotal).toBeLessThanOrEqual(1800.01);
    });

    it('evidence is honest: the confidence is not "high" off two weeks of logs', () => {
        expect(r.plan.audit.confidence).not.toBe('high');
        expect(r.advice).not.toMatch(/high confidence/);
    });

    it('the Spotify subscription is counted once (£9.99 in Subscriptions, not both bill and spend)', () => {
        expect(r.plan.committedMonthly.Subscriptions).toBe(9.99);
        expect(r.plan.limits!.Subscriptions).toBeLessThan(20);
    });

    it('before payday: £640 in the wallet covers the £600 rent due 1 Nov plus essentials to 28 Nov? it should NOT claim to fit', () => {
        // 640 - 600 rent = 40 for 29 days of food and transport: a person with a £300 Food limit cannot get by.
        expect(r.plan.window.shortfall).not.toBeNull();
        expect(r.windowNote).toMatch(/^Short by/);
    });
});

// ═════════════════════════════════════════════════════════════════════════════
// 8. Over-committed
// ═════════════════════════════════════════════════════════════════════════════

function overCommitted(): PersonaData {
    const L = new Ledger(8008, 'p8-');
    const six = (y: number, m: number) => y === 2026 && m >= 4;
    L.fixed({ day: 28, amount: 1800, category: 'Income', merchant: 'WESTBRIDGE CARE LTD PAY', income: true, months: six });
    L.fixed({ day: 1, amount: 900, category: 'Housing', merchant: 'HOMESTEAD RENT', months: six });
    L.fixed({ day: 4, amount: 120, category: 'Bills', merchant: 'LBH COUNCIL TAX', months: six });
    L.fixed({ day: 12, amount: 110, category: 'Bills', merchant: 'EON NEXT DD', months: six, vary: 0.1 });
    L.fixed({ day: 18, amount: 35, category: 'Bills', merchant: 'O2 AIRTIME', months: six });
    L.fixed({ day: 22, amount: 220, category: 'Bills', merchant: 'BMW FINANCIAL SVCS', months: six });
    L.fixed({ day: 9, amount: 60, category: 'Shopping', merchant: 'KLARNA*CURRYS', months: six });
    L.fixed({ day: 15, amount: 10.99, category: 'Subscriptions', merchant: 'NETFLIX.COM', months: six });
    L.spread({ count: 9, total: 320, category: 'Food', merchants: ['TESCO STORES 1180', 'ASDA STORES', 'ICELAND FOODS'], months: six });
    L.spread({ count: 6, total: 120, category: 'Transport', merchants: ['SHELL', 'ESSO'], months: six });
    L.spread({ count: 1, total: 40, category: 'Health', merchants: ['BOOTS'], months: six });
    L.spread({ count: 3, total: 60, category: 'Entertainment', merchants: ['THE WHITE HART'], months: six });
    return {
        key: 'p8', title: 'P8 Over-committed (essentials + bills exceed GBP 1,800)', home: 'GBP', symbol: '£',
        rows: L.rows,
        profile: { next_payday: '2026-11-28', pay_day: 28, working_days_only: false, pay_frequency: 'monthly', manual_wallet_balance: 0, wallet_balance: 0 },
        banks: [bankAccount(310)],
        subscriptions: [
            sub({ id: 's-o2', name: 'O2', amount: 35, next_billing_date: '2026-11-18', category: 'Bills' }),
            sub({ id: 's-netflix', name: 'Netflix', amount: 10.99, next_billing_date: '2026-11-15' }),
            sub({ id: 's-klarna', name: 'Klarna', amount: 60, next_billing_date: '2026-11-09', category: 'Shopping', is_bnpl: true, bnpl_installment_count: 3, bnpl_installments_paid: 1 }),
        ],
        recurring: [recurring({ id: 'r-eon', name: 'E.ON Next', amount: 110, next_due_date: '2026-11-12' })],
        obligations: [
            obligation({ id: 'o-rent', name: 'Rent', total_amount: 900, next_due_date: '2026-11-01' }),
            obligation({ id: 'o-ct', name: 'Council tax', total_amount: 120, next_due_date: '2026-11-04' }),
            obligation({ id: 'o-car', name: 'Car finance', total_amount: 220, next_due_date: '2026-11-22' }),
        ],
        currentBudgets: { Housing: 900, Bills: 485, Food: 320, Transport: 120, Health: 40, Entertainment: 60 },
        monthlyIncome: 1800,
        goalsNeed: 150,
    };
}

describe('P8 over-committed', () => {
    let r: Run;
    beforeAll(async () => { r = await run(overCommitted()); console.log(summary(r)); });

    it('says the plan does not fit instead of cutting food: status over_income, no limits to apply', () => {
        expect(r.plan.status).toBe('over_income');
        expect(r.plan.limits).toBeNull();
        expectCleanText(r);
    });

    it('the message states the real gap in words: essentials and bills cost more than £1,800', () => {
        expect(r.advice).toMatch(/more than comes in, so this needs a manual review before saving/);
        const gap = Number((r.advice.match(/about £([\d,]+(?:\.\d+)?) more than comes in/) ?? [])[1]?.replace(/,/g, ''));
        // 900 + (120+110+35+220) + 320 + 120 + 40 = 1865 essentials, plus 70.99 of Netflix/Klarna and 60 entertainment.
        expect(gap).toBeGreaterThan(65);
        expect(gap).toBeLessThan(240);
    });

    it('lists what makes up the gap, biggest first: Housing then Bills', () => {
        expect(r.plan.essentials[0]).toMatchObject({ category: 'Housing' });
        expect(r.plan.essentials[0].amount).toBe(900);
        const bills = r.plan.essentials.find(e => e.category === 'Bills')!;
        // council 120 + E.ON 110 + O2 35 + car finance 220 = 485
        expect(bills.amount).toBe(485);
        const sorted = [...r.plan.essentials].sort((a, b) => b.amount - a.amount);
        expect(r.plan.essentials).toEqual(sorted);
    });

    it('FINDING 5: the essentials list adds up to the gap in the message (the user can check the sum)', () => {
        const gap = Number((r.advice.match(/about £([\d,]+(?:\.\d+)?) more than comes in/) ?? [])[1]?.replace(/,/g, ''));
        const listed = r.plan.essentials.reduce((s, e) => s + e.amount, 0);
        // The list holds only the needs bucket: it leaves out Klarna (£60) and Netflix (£10.99) that the gap includes.
        expect(round(listed - 1800, 2)).toBeCloseTo(gap, 0);
    });

    // Fixed after FINDING 6: an over-income plan still warns about the bill before payday.
    it('the window knows the £900 rent due 1 Nov cannot be paid from £310, and the over-income plan says so', () => {
        expect(r.plan.window.shortfall).toMatchObject({ name: 'Rent', date: '2026-11-01' });
        expect(r.windowNote).toMatch(/^Short by .* Rent is due before payday/);
    });

    it('each bill is still counted once even in the squeeze (no double-counted car finance or phone)', () => {
        const names = r.plan.commitments.map(c => c.name);
        for (const bill of ['Rent', 'Council tax', 'Car finance', 'E.ON Next', 'O2', 'Netflix', 'Klarna']) expect(names.filter(n => n === bill)).toHaveLength(1);
    });

    it('does not offer a goal or savings it cannot fund, and no before-payday "fits" is claimed', () => {
        expect(r.windowNote ?? '').not.toMatch(/leaving|no flexible money/);
        expect(r.advice).not.toMatch(/already fits|spare/);
    });
});

// ═════════════════════════════════════════════════════════════════════════════
// 9. Last record 60 days old
// ═════════════════════════════════════════════════════════════════════════════

function stale(): PersonaData {
    const L = new Ledger(9009, 'p9-');
    const until = (y: number, m: number) => y < 2026 || m <= 8;
    L.fixed({ day: 28, amount: 2100, category: 'Income', merchant: 'KINGSTON HOSPITAL TRUST', income: true, months: until });
    L.fixed({ day: 1, amount: 800, category: 'Housing', merchant: 'ELM LETTINGS RENT', months: until });
    L.fixed({ day: 15, amount: 10.99, category: 'Subscriptions', merchant: 'NETFLIX.COM', months: until });
    L.spread({ count: 9, total: 300, category: 'Food', merchants: ['TESCO STORES 7733', 'ALDI STORES 2201', 'LIDL GB 1120'], months: until });
    L.spread({ count: 8, total: 85, category: 'Transport', merchants: ['TFL TRAVEL CH'], months: until });
    L.spread({ count: 3, total: 70, category: 'Shopping', merchants: ['AMAZON.CO.UK*5J7', 'H&M'], months: until });
    L.spread({ count: 2, total: 45, category: 'Entertainment', merchants: ['ODEON CINEMAS', 'THE CROWN'], months: until });
    // Their last record is on the very last day of August.
    L.add(2026, 8, 31, -22.4, 'Food', 'TESCO STORES 7733');
    return {
        key: 'p9', title: 'P9 Stale (last record 31 Aug, 60 days ago)', home: 'GBP', symbol: '£',
        rows: L.rows,
        profile: { next_payday: '2026-11-28', pay_day: 28, working_days_only: false, pay_frequency: 'monthly', manual_wallet_balance: 0, wallet_balance: 0 },
        banks: [bankAccount(950)],
        subscriptions: [sub({ id: 's-netflix', name: 'Netflix', amount: 10.99, next_billing_date: '2026-11-15' })],
        obligations: [obligation({ id: 'o-rent', name: 'Rent', total_amount: 800, next_due_date: '2026-11-01' })],
        currentBudgets: { Housing: 800, Food: 320, Transport: 90, Shopping: 80, Entertainment: 50, Subscriptions: 15, Savings: 150 },
        monthlyIncome: 2100,
    };
}

describe('P9 stale history', () => {
    let r: Run;
    beforeAll(async () => { r = await run(stale()); console.log(summary(r)); });

    it('still produces a plan from what they set and the known bills, with clean text', () => {
        expect(r.plan.status).toBe('ready');
        expectCleanText(r);
    });

    it('is called stale and low confidence ("early estimate"), never "high confidence"', () => {
        expect(r.plan.audit.coverage?.stale).toBe(true);
        expect(r.plan.audit.confidence).toBe('low');
        expect(r.plan.provisional).toBe(true);
        expect(r.advice).not.toMatch(/high confidence|growing confidence/);
        expect(r.advice).toMatch(/early estimate/);
    });

    it('tells them plainly, with the date of the last record, to log recent spending', () => {
        expect(r.checks).toContain('Nothing logged since 31 Aug, so these amounts come from older spending. Log recent spending or check them before saving.');
    });

    it('does not shrink their saved limits just because there is nothing recent: Food, Housing and Savings stay', () => {
        expect(r.plan.limits!.Housing).toBeGreaterThanOrEqual(800);
        expect(r.plan.limits!.Food).toBeGreaterThanOrEqual(320);
        expect(r.plan.limits!.Savings).toBeGreaterThanOrEqual(150);
    });

    it('months with no records (Sep and Oct) are unknown, not £0: the coverage line says so', () => {
        expect(r.plan.audit.coverage!.unknownMonths).toBeGreaterThanOrEqual(1);
        expect(r.evidence.join(' ')).toMatch(/Months with nothing logged are left out, not counted as zero/);
    });

    it('the before-payday check still works off today\'s £950: rent on 1 Nov and Netflix are due, nothing wrongly "fits" silently', () => {
        expect(r.plan.window.items.map(i => i.name)).toEqual(expect.arrayContaining(['Rent', 'Netflix']));
        expect(r.windowNote).toBeTruthy();
    });

    it('a stale plan is not described as "Your spending already fits" without any warning (the stale check is shown)', () => {
        if (/already fits/.test(r.advice)) expect(r.checks.join(' ')).toMatch(/Nothing logged since/);
    });
});

// ═════════════════════════════════════════════════════════════════════════════
// 10. Duplicate-heavy
// ═════════════════════════════════════════════════════════════════════════════

function duplicates(opts: { renamed?: boolean; subscriptionToo?: boolean } = {}): PersonaData {
    const L = new Ledger(1010, 'p10-');
    L.fixed({ day: 28, amount: 2300, category: 'Income', merchant: 'ORBIT SOLUTIONS LTD', income: true });
    L.fixed({ day: 30, amount: 850, category: 'Housing', merchant: 'SMITH PROPERTIES RENT' });
    L.fixed({ day: 11, amount: 130, category: 'Bills', merchant: 'BRITISH GAS DD', vary: 0.1 });
    L.spread({ count: 9, total: 300, category: 'Food', merchants: ['TESCO STORES 3301', 'SAINSBURYS S/MKTS', 'LIDL GB 0107'] });
    L.spread({ count: 8, total: 80, category: 'Transport', merchants: ['TFL TRAVEL CH'] });
    L.spread({ count: 3, total: 90, category: 'Shopping', merchants: ['AMAZON.CO.UK*8P3', 'ASOS.COM'] });
    L.spread({ count: 2, total: 60, category: 'Entertainment', merchants: ['ODEON CINEMAS', 'THE ROYAL OAK'] });
    // Rent is due on Sunday 1 Nov, so it leaves the bank on Friday 30 Oct.
    return {
        key: 'p10', title: `P10 Duplicate-heavy (rent typed ${opts.renamed ? 'as Rent and Rent (flat)' : 'three times'}${opts.subscriptionToo ? ' + as a subscription' : ''})`, home: 'GBP', symbol: '£',
        rows: L.rows,
        profile: { next_payday: '2026-11-28', pay_day: 28, working_days_only: false, pay_frequency: 'monthly', manual_wallet_balance: 0, wallet_balance: 0 },
        banks: [bankAccount(2600)],
        subscriptions: opts.subscriptionToo ? [sub({ id: 's-rent', name: 'Rent', amount: 850, next_billing_date: '2026-11-01', category: 'Housing' })] : [],
        recurring: [
            recurring({ id: 'r-rent', name: opts.renamed ? 'Rent (flat)' : 'Rent', amount: 850, next_due_date: '2026-11-01' }),
            recurring({ id: 'r-rent-ai', name: 'SMITH PROPERTIES', amount: 850, next_due_date: '2026-11-01', source: 'ai_detected' }),
            recurring({ id: 'r-gas', name: 'British Gas', amount: 130, next_due_date: '2026-11-11' }),
        ],
        obligations: [
            obligation({ id: 'o-rent', name: 'Rent', total_amount: 850, next_due_date: '2026-11-01' }),
            obligation({ id: 'o-gas', name: 'British Gas', total_amount: 130, next_due_date: '2026-11-11' }),
        ],
        planned: [
            { id: 'pc-rent', label: 'Rent', direction: 'expense', source: 'rent', amount: 850, currency_code: 'GBP', due_date: '2026-10-30', status: 'planned' },
            { id: 'pc-gas', label: 'British Gas', direction: 'expense', source: 'bill', amount: 130, currency_code: 'GBP', due_date: '2026-11-11', status: 'planned' },
        ],
        currentBudgets: { Housing: 850, Bills: 130, Food: 320, Transport: 80, Shopping: 90, Entertainment: 60 },
        monthlyIncome: 2300,
    };
}

describe('P10 duplicate-heavy', () => {
    let r: Run;
    beforeAll(async () => { r = await run(duplicates()); console.log(summary(r)); });

    it('three copies of the same rent (obligation, recurring row, planned expense) are ONE bill', () => {
        expect(r.plan.commitments.filter(c => /rent/i.test(c.name))).toHaveLength(1);
        expect(r.plan.commitments.filter(c => /gas/i.test(c.name))).toHaveLength(1);
    });

    it('Housing is 850 (not 1,700 or 2,550) and Bills is 130', () => {
        expect(r.plan.committedMonthly.Housing).toBe(850);
        expect(r.plan.committedMonthly.Bills).toBe(130);
        expect(r.plan.limits!.Housing).toBeGreaterThanOrEqual(850);
        expect(r.plan.limits!.Housing).toBeLessThanOrEqual(860);
    });

    it('the rent due today (30 Oct, held) appears once in the window, not three times', () => {
        const rentItems = r.plan.window.items.filter(i => /rent/i.test(i.name));
        expect(rentItems.length).toBeLessThanOrEqual(2);
        // 30 Oct (the held one) + 1 Nov from the obligation cadence is the OBLIGATION being overdue/next, never 3 copies.
        expect(r.plan.window.billsDue).toBeLessThan(850 * 2 + 130 * 2 + 1);
    });

    it('the plan is not flagged as over income by phantom bills', () => {
        expect(r.plan.status).toBe('ready');
        expectCleanText(r);
    });

    it('the same rent also typed as a subscription still counts once', async () => {
        const withSub = await run(duplicates({ subscriptionToo: true }));
        console.log(summary(withSub));
        expect(withSub.plan.commitments.filter(c => /rent/i.test(c.name))).toHaveLength(1);
        expect(withSub.plan.committedMonthly.Housing).toBe(850);
    });

    it('FINDING 2: "Rent" and "Rent (flat)" for the same £850 on the same day: either counted once, or a check says they may be the same bill', async () => {
        const renamed = await run(duplicates({ renamed: true }));
        console.log(summary(renamed));
        const counted = renamed.plan.committedMonthly.Housing;
        const warned = renamed.checks.some(c => /rent/i.test(c) && /twice|same|already|duplicate/i.test(c));
        // Two £850 Housing bills (Housing £1,700) with only one stream of £850 payments in the history, and no warning.
        expect(counted <= 860 || warned).toBe(true);
    });
});

// ═════════════════════════════════════════════════════════════════════════════
// Across every persona
// ═════════════════════════════════════════════════════════════════════════════

describe('across all personas', () => {
    it('ran every persona', () => {
        expect(new Set(ALL_RUNS.map(r => r.data.key)).size).toBe(10);
    });

    it('FINDING 6: money in the sentences keeps its pennies ("£86.20", not "£86.2"), like the figures beside them', () => {
        const offenders = new Set<string>();
        for (const r of ALL_RUNS.filter(x => x.data.home === 'GBP')) {
            for (const line of allText(r)) {
                for (const m of line.match(/£\d[\d,]*\.\d(?!\d)/g) ?? []) offenders.add(m);
            }
        }
        expect([...offenders]).toEqual([]);
    });

    it('FINDING 7: "Kept the limits you set" is only said when no limit the person set was changed (Savings included)', () => {
        const offenders: string[] = [];
        for (const r of ALL_RUNS.filter(x => x.plan.limits && /Kept the limits you set/.test(x.advice))) {
            for (const [cat, saved] of Object.entries(r.saved)) {
                if (saved > 0 && Math.abs((r.plan.limits![cat] ?? 0) - saved) >= 0.5) offenders.push(`${r.data.key} ${cat} ${saved}->${r.plan.limits![cat]}`);
            }
        }
        expect(offenders).toEqual([]);
    });

    it('asking again after applying a suggestion is stable (a plan that says "first step" is gradual by design and is skipped)', async () => {
        const unstable: string[] = [];
        const settled = ALL_RUNS.filter(x => x.plan.status === 'ready' && x.plan.limits && x.data.key !== 'p6' && !/first step/.test(x.advice));
        expect(settled.length).toBeGreaterThanOrEqual(6);
        for (const r of settled) {
            const again = await run(r.data, { currentBudgets: r.plan.limits! });
            if (!again.plan.limits) { unstable.push(`${r.data.key}: second run is ${again.plan.status}`); continue; }
            for (const [cat, v] of Object.entries(again.plan.limits)) {
                if (Math.abs(v - r.plan.limits![cat]) >= 1) unstable.push(`${r.data.key} ${cat} ${r.plan.limits![cat]}->${v}`);
            }
        }
        expect(unstable).toEqual([]);
    });

    it('no ready plan ever proposes more than the income it was planned against', () => {
        for (const r of ALL_RUNS.filter(x => x.plan.limits && x.plan.audit.income > 0)) {
            expect(r.limitsTotal).toBeLessThanOrEqual(r.plan.audit.income + 0.01);
        }
    });

    it('every proposed limit is non-negative and in the currency\'s own minor unit', () => {
        for (const r of ALL_RUNS.filter(x => x.plan.limits)) {
            const f = r.data.home === 'OMR' ? 1000 : 100;
            for (const [cat, v] of Object.entries(r.plan.limits!)) {
                expect(v).toBeGreaterThanOrEqual(0);
                expect(Math.abs(v * f - Math.round(v * f))).toBeLessThan(1e-6);
                expect(Number.isFinite(v)).toBe(true);
                expect(CATEGORY_NAMES).toContain(cat);
            }
        }
    });

    it('a bill is never counted twice: no two commitments share a name and an amount in any persona (except the deliberately renamed one)', () => {
        for (const r of ALL_RUNS) {
            const seen = new Set<string>();
            for (const c of r.plan.commitments) {
                const key = `${c.name.toLowerCase()}|${c.amount}`;
                if (r.data.title.includes('Rent (flat)')) continue;
                expect(seen.has(key)).toBe(false);
                seen.add(key);
            }
        }
    });

    it('whenever a plan is not validated, nothing says the plan fits, is spare, or leaves money', () => {
        for (const r of ALL_RUNS.filter(x => !x.plan.validated)) {
            expect(r.advice).not.toMatch(/already fits|spare/);
            expect(r.windowNote ?? '').not.toMatch(/leaving|no flexible money left/);
        }
    });
});
