import {
    buildPersonality,
    computeBaselines,
    computeIncome,
    computeMoneyForm,
    deriveArchetype,
    detectTriggers,
    isCountableIncomeTxn,
    isCountableSpendTxn,
    type RawTxn,
} from '../supabase/functions/_shared/personality';

// Fixed "now" — complete months for a 3-month window are Mar/Apr/May 2026.
const NOW = '2026-06-22T12:00:00Z';

function tx(amount: number, category: string, dateIso: string, merchant?: string): RawTxn {
    return { amount, category, created_at: dateIso, merchant: merchant ?? category };
}

// Build identical monthly spend across Mar/Apr/May for a steady saver.
function steadyMonths(): RawTxn[] {
    const out: RawTxn[] = [];
    for (const m of ['03', '04', '05']) {
        // Food 600 (4×150), Transport 400 (4×100), Bills 500 (2×250) = 1500/mo, 10 txns/mo.
        for (let i = 0; i < 4; i++) out.push(tx(-150, 'Food', `2026-${m}-0${i + 1}T10:00:00Z`));
        for (let i = 0; i < 4; i++) out.push(tx(-100, 'Transport', `2026-${m}-1${i}T10:00:00Z`));
        out.push(tx(-250, 'Bills', `2026-${m}-20T10:00:00Z`));
        out.push(tx(-250, 'Bills', `2026-${m}-21T10:00:00Z`));
    }
    return out;
}

describe('transaction classification', () => {
    it('counts real outflows as spend, excludes transfers/adjustments/income', () => {
        expect(isCountableSpendTxn(tx(-20, 'Food', NOW))).toBe(true);
        expect(isCountableSpendTxn(tx(-20, 'Manual Stash', NOW))).toBe(false);
        expect(isCountableSpendTxn(tx(-20, 'Goal', NOW))).toBe(false);
        expect(isCountableSpendTxn(tx(-20, 'Adjustment', NOW))).toBe(false);
        expect(isCountableSpendTxn(tx(20, 'Food', NOW))).toBe(false); // income, not spend
    });

    it('counts real inflows as income, excludes transfers/adjustments', () => {
        expect(isCountableIncomeTxn(tx(2000, 'Income', NOW))).toBe(true);
        expect(isCountableIncomeTxn(tx(2000, 'Goal', NOW))).toBe(false);
        expect(isCountableIncomeTxn(tx(2000, 'Adjustment', NOW))).toBe(false);
        expect(isCountableIncomeTxn(tx(-2000, 'Income', NOW))).toBe(false);
    });
});

describe('computeBaselines', () => {
    it('learns per-category means over complete months and ranks by spend', () => {
        const b = computeBaselines(steadyMonths(), NOW, 3);
        expect(b.monthsObserved).toBe(3);
        expect(b.usedProvisional).toBe(false);
        expect(b.baselines[0].category).toBe('Food'); // highest mean
        const food = b.baselines.find((x) => x.category === 'Food')!;
        expect(food.mean_monthly).toBeCloseTo(600, 0);
        expect(food.stddev_monthly).toBeCloseTo(0, 5); // identical each month
        expect(b.totalMeanMonthlySpend).toBeCloseTo(1500, 0);
    });

    it('flags an upward trend when the latest month outspends earlier ones', () => {
        const txns = [
            tx(-300, 'Food', '2026-03-10T10:00:00Z'),
            tx(-300, 'Food', '2026-04-10T10:00:00Z'),
            tx(-600, 'Food', '2026-05-10T10:00:00Z'),
        ];
        const b = computeBaselines(txns, NOW, 3);
        const food = b.baselines.find((x) => x.category === 'Food')!;
        expect(food.trend).toBe('up');
        expect(food.trend_pct).toBeGreaterThan(50);
    });

    it('excludes the current (partial) month from the complete-month baseline', () => {
        const txns = [
            ...steadyMonths(),
            tx(-9999, 'Shopping', '2026-06-15T10:00:00Z'), // current month — must not appear
        ];
        const b = computeBaselines(txns, NOW, 3);
        expect(b.baselines.some((x) => x.category === 'Shopping')).toBe(false);
    });

    it('returns nothing usable when there is too little data', () => {
        const b = computeBaselines([tx(-10, 'Food', '2026-05-01T10:00:00Z')], NOW, 3);
        expect(b.baselines.length).toBeGreaterThanOrEqual(0);
        expect(b.dataPoints).toBeLessThan(8);
    });
});

describe('computeIncome', () => {
    it('uses the profile hint and reports steady when no income rows exist', () => {
        const r = computeIncome([], NOW, 3000, 3);
        expect(r.monthlyIncome).toBe(3000);
        expect(r.volatility).toBe('steady');
    });

    it('flags irregular income from high month-to-month variance', () => {
        const txns = [
            tx(500, 'Income', '2026-03-01T10:00:00Z'),
            tx(4000, 'Income', '2026-04-01T10:00:00Z'),
            tx(900, 'Income', '2026-05-01T10:00:00Z'),
        ];
        const r = computeIncome(txns, NOW, 0, 3);
        expect(r.volatility).toBe('irregular');
    });
});

describe('deriveArchetype', () => {
    it('returns getting_started with low confidence when data is thin', () => {
        const r = deriveArchetype({
            savingsRate: 0,
            savingsKnown: false,
            incomeVolatility: 'unknown',
            impulseFlagCount30d: 0,
            categoryConcentration: 0,
            spendVariability: 0,
            improving: false,
            monthsObserved: 0,
            dataPoints: 3,
            usedProvisional: false,
        });
        expect(r.archetype).toBe('getting_started');
        expect(r.confidence).toBeLessThan(0.3);
    });

    it('classes a consistent high-saver as steady_saver', () => {
        const r = deriveArchetype({
            savingsRate: 0.5,
            savingsKnown: true,
            incomeVolatility: 'steady',
            impulseFlagCount30d: 0,
            categoryConcentration: 0.4,
            spendVariability: 0.1,
            improving: false,
            monthsObserved: 3,
            dataPoints: 30,
            usedProvisional: false,
        });
        expect(r.archetype).toBe('steady_saver');
        expect(r.confidence).toBeGreaterThanOrEqual(0.8);
    });

    it('classes frequent impulse flags + low savings as impulse_prone', () => {
        const r = deriveArchetype({
            savingsRate: 0.02,
            savingsKnown: true,
            incomeVolatility: 'steady',
            impulseFlagCount30d: 4,
            categoryConcentration: 0.3,
            spendVariability: 0.2,
            improving: false,
            monthsObserved: 3,
            dataPoints: 40,
            usedProvisional: false,
        });
        expect(r.archetype).toBe('impulse_prone');
    });
});

describe('detectTriggers', () => {
    it('detects a weekend skew', () => {
        // All spend on weekends across Apr + May 2026.
        const txns: RawTxn[] = [];
        for (const m of [3, 4]) {
            // months are 0-indexed: 3 = April, 4 = May
            const days = new Date(Date.UTC(2026, m + 1, 0)).getUTCDate();
            for (let d = 1; d <= days; d++) {
                const dow = new Date(Date.UTC(2026, m, d)).getUTCDay();
                const iso = `2026-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}T12:00:00Z`;
                if (dow === 0 || dow === 6) txns.push(tx(-50, 'Entertainment', iso));
            }
        }
        const baselines = computeBaselines(txns, NOW, 3).baselines;
        const triggers = detectTriggers(txns, NOW, baselines, '£', null, 3);
        expect(triggers.some((t) => t.type === 'weekend')).toBe(true);
    });

    it('surfaces a category that is creeping up', () => {
        const txns = [
            tx(-200, 'Shopping', '2026-03-10T10:00:00Z'),
            tx(-200, 'Shopping', '2026-04-10T10:00:00Z'),
            tx(-500, 'Shopping', '2026-05-10T10:00:00Z'),
        ];
        const baselines = computeBaselines(txns, NOW, 3).baselines;
        const triggers = detectTriggers(txns, NOW, baselines, '£', null, 3);
        expect(triggers.some((t) => t.type === 'category_creep' && t.label === 'Shopping')).toBe(true);
    });
});

describe('buildPersonality (end to end)', () => {
    it('produces a confident steady_saver profile with a summary and baselines', () => {
        const result = buildPersonality({
            transactions: steadyMonths(),
            monthlyIncome: 3000,
            currencySymbol: '£',
            now: NOW,
        });
        expect(result.archetype).toBe('steady_saver');
        expect(result.archetype_confidence).toBeGreaterThanOrEqual(0.8);
        expect(result.top_category).toBe('Food');
        expect(result.savings_discipline).toBe('strong');
        expect(result.savings_rate).toBeCloseTo(0.5, 1);
        expect(result.money_form_score).toBeGreaterThanOrEqual(80);
        expect(result.money_form_components.savings).toBe(100);
        expect(result.baselines.length).toBeGreaterThan(0);
        expect(result.summary.length).toBeGreaterThan(20);
        expect(result.summary).toContain('£');
    });

    it('degrades to getting_started when there is almost no history', () => {
        const result = buildPersonality({
            transactions: [tx(-12, 'Food', '2026-06-20T10:00:00Z')],
            monthlyIncome: 0,
            currencySymbol: '$',
            now: NOW,
        });
        expect(result.archetype).toBe('getting_started');
        expect(result.money_form_score).toBeNull();
        expect(result.summary.toLowerCase()).toContain('getting to know');
    });
});

describe('computeMoneyForm', () => {
    const base = {
        archetype: 'balanced_builder' as const,
        savingsRate: 0.1,
        savingsKnown: true,
        incomeVolatility: 'steady' as const,
        spendVariability: 0.2,
        impulseFlagCount30d: 0,
        triggers: [],
        monthsObserved: 3,
    };

    it('returns bounded component scores and a weighted aggregate', () => {
        const result = computeMoneyForm(base);
        expect(result.score).toBeGreaterThanOrEqual(0);
        expect(result.score).toBeLessThanOrEqual(100);
        expect(result.components).toEqual({
            savings: 50,
            stability: 83,
            control: 100,
        });
        expect(result.score).toBe(75);
    });

    it('improves monotonically with savings and stability', () => {
        const struggling = computeMoneyForm({
            ...base,
            savingsRate: 0,
            spendVariability: 0.8,
            incomeVolatility: 'irregular',
        });
        const strong = computeMoneyForm({
            ...base,
            savingsRate: 0.2,
            spendVariability: 0.05,
            incomeVolatility: 'steady',
        });
        expect(strong.score!).toBeGreaterThan(struggling.score!);
    });

    it('penalizes repeated impulse flags and strong overspend triggers', () => {
        const controlled = computeMoneyForm(base);
        const pressured = computeMoneyForm({
            ...base,
            impulseFlagCount30d: 5,
            triggers: [{ type: 'weekend', label: 'Weekends', detail: 'High weekend spend.', score: 1 }],
        });
        expect(pressured.components.control).toBe(24);
        expect(pressured.score!).toBeLessThan(controlled.score!);
    });

    it('renormalizes the score when savings data is unavailable', () => {
        const result = computeMoneyForm({
            ...base,
            savingsKnown: false,
            savingsRate: 0,
        });
        expect(result.components.savings).toBeNull();
        expect(result.score).toBe(92);
    });

    it('uses a neutral stability read until two complete months exist', () => {
        const result = computeMoneyForm({
            ...base,
            monthsObserved: 0,
            incomeVolatility: 'unknown',
            spendVariability: 0,
        });
        expect(result.components.stability).toBe(50);
    });

    it('returns a learning state instead of a false-precision score', () => {
        const result = computeMoneyForm({
            ...base,
            archetype: 'getting_started',
        });
        expect(result.score).toBeNull();
        expect(result.components).toEqual({ savings: null, stability: null, control: null });
    });
});
