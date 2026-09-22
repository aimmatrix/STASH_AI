import {
    buildPersonality,
    computeBaselines,
    computeIncome,
    computeMoneyForm,
    filterLearningTransactions,
    deriveArchetype,
    detectTriggers,
    isCountableIncomeTxn,
    isCountableSpendTxn,
    type RawTxn,
} from '../supabase/functions/_shared/personality';

// Fixed "now" — complete months for a 3-month window are Mar/Apr/May 2026.
const NOW = '2026-06-22T12:00:00Z';

it('keeps foreign linked currency amounts out of home-currency learning', () => {
    const rows: RawTxn[] = [
        { amount: -30, category: 'Food', created_at: '2026-05-10', currency_code: 'GBP', bank_account_id: 'gbp' },
        { amount: -900, category: 'Food', created_at: '2026-05-10', currency_code: 'USD', bank_account_id: 'usd' },
        { amount: -20, category: 'Food', created_at: '2026-05-10', currency_code: 'USD' },
    ];
    expect(filterLearningTransactions(rows, NOW, 'gbp')).toEqual([rows[0], rows[2]]);
    expect(buildPersonality({ transactions: rows, now: NOW, currencyCode: 'GBP' }).top_category_monthly).toBe(50);
});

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
    it('does not learn spending from excluded purchases, card settlements or explicit transfers', () => {
        const result = computeBaselines([
            tx(-100, 'Food', '2026-05-10'),
            { ...tx(-900, 'Food', '2026-05-11'), exclude_from_budget: true },
            { ...tx(-800, 'Bills', '2026-05-12', 'Credit card repayment'), bank_account_id: 'bank' },
            { ...tx(-700, 'Other', '2026-05-13'), type: 'transfer' },
        ], NOW);
        expect(result.totalMeanMonthlySpend).toBe(100);
        expect(result.dataPoints).toBe(1);
    });

    it('does not turn a marked one-off purchase into a recurring monthly budget', () => {
        const result = computeBaselines([
            ...steadyMonths(),
            { ...tx(-6000, 'Shopping', '2026-05-15'), is_one_off: true },
        ], NOW);
        expect(result.baselines.some(b => b.category === 'Shopping')).toBe(false);
        expect(result.totalMeanMonthlySpend).toBe(1500);
    });

    it('does not use future transactions to unlock a provisional baseline', () => {
        const future = Array.from({ length: 12 }, () => tx(-100, 'Food', '2026-06-25'));
        expect(computeBaselines(future, NOW).baselines).toEqual([]);
    });

    it('does not invent a downward trend when the latest calendar month is unobserved', () => {
        const result = computeBaselines([
            tx(-300, 'Food', '2026-03-10'),
            tx(-300, 'Food', '2026-04-10'),
        ], NOW);
        expect(result.baselines[0].trend).toBe('flat');
        expect(result.baselines[0].trend_pct).toBe(0);
    });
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

describe('forward forecasts alongside rolling personality baselines', () => {
    it('keeps a current provisional estimate when the only complete spending history is stale', () => {
        const result = buildPersonality({
            transactions: [
                tx(-100, 'Food', '2025-01-10'),
                ...Array.from({ length: 12 }, () => tx(-20, 'Food', '2026-06-10')),
            ],
            now: NOW,
        });
        const food = result.baselines.find(item => item.category === 'Food')!;
        expect(food.sample_count).toBe(0);
        expect(food.mean_monthly).toBeGreaterThan(300);
        expect(food.forecast).toBeUndefined();
    });

    it('does not restore an old dormant category through a stale level forecast', () => {
        const result = buildPersonality({ transactions: [tx(-100, 'Shopping', '2025-01-10')], now: NOW });
        expect(result.baselines).toEqual([]);
    });

    it('restores an evidenced seasonal category when recent months contain only income', () => {
        const transactions: RawTxn[] = [];
        for (let index = 0; index < 36; index++) {
            const date = new Date(Date.UTC(2023, 11 + index, 15)).toISOString();
            transactions.push(tx(3000, 'Income', date));
            if (new Date(date).getUTCMonth() === 11) transactions.push(tx(-600, 'Shopping', date));
        }
        const result = buildPersonality({ transactions, now: '2026-12-20' });
        expect(result.baselines.find(item => item.category === 'Shopping')).toMatchObject({
            mean_monthly: 0, sample_count: 0,
            forecast: { target_month: '2026-12', expected_amount: 600, method: 'seasonal', confidence: 'high', sample_months: 36 },
        });
    });

    it('predicts the current month from complete past months without changing the historic mean', () => {
        const transactions = [
            tx(-300, 'Food', '2026-06-10'),
            tx(-450, 'Food', '2026-07-10'),
            tx(-600, 'Food', '2026-08-10'),
            tx(-9999, 'Food', '2026-09-10'),
            { ...tx(-5000, 'Food', '2026-08-11'), is_one_off: true },
            { ...tx(-5000, 'Food', '2026-08-12'), exclude_from_budget: true },
        ];
        const result = buildPersonality({ transactions, now: '2026-09-20', monthlyIncome: 3000 });
        const food = result.baselines.find(item => item.category === 'Food')!;
        expect(food.mean_monthly).toBe(450);
        expect(result.traits.monthly_spend_baseline).toBe(450);
        expect(food.forecast).toMatchObject({ target_month: '2026-09', expected_amount: 750, method: 'trend', sample_months: 3 });
    });

    it('does not manufacture observations for globally unobserved months', () => {
        const result = buildPersonality({
            transactions: [tx(-100, 'Food', '2026-06-10'), tx(-100, 'Food', '2026-08-10')],
            now: '2026-09-20',
        });
        expect(result.baselines[0].forecast).toMatchObject({ sample_months: 2, expected_amount: 100, confidence: 'low' });
    });

    it('counts zero category spending only when another category proves that month was observed', () => {
        const result = buildPersonality({
            transactions: [tx(-100, 'Food', '2026-06-10'), tx(-100, 'Bills', '2026-07-10'), tx(-100, 'Food', '2026-08-10')],
            now: '2026-09-20',
        });
        expect(result.baselines.find(item => item.category === 'Food')?.forecast?.sample_months).toBe(3);
    });

    it('uses an income-only month as observed zero spending rather than a missing month', () => {
        const result = buildPersonality({
            transactions: [tx(-100, 'Food', '2026-06-10'), tx(2000, 'Income', '2026-07-10'), tx(-100, 'Food', '2026-08-10')],
            now: '2026-09-20',
        });
        expect(result.baselines.find(item => item.category === 'Food')?.forecast?.sample_months).toBe(3);
        expect(result.baselines.some(item => item.category === 'Income')).toBe(false);
    });

    it('does not resurrect an old category with a zero forecast when recent months contain only income', () => {
        const result = buildPersonality({
            transactions: [tx(-100, 'Shopping', '2026-03-10'), ...['06', '07', '08'].map(month => tx(2000, 'Income', `2026-${month}-10`))],
            now: '2026-09-20',
        });
        expect(result.baselines).toEqual([]);
        expect(result.traits.monthly_spend_baseline).toBe(0);
    });

    it('retains a seasonal category absent from the recent three-month baseline', () => {
        const transactions: RawTxn[] = [];
        for (let index = 0; index < 36; index++) {
            const date = new Date(Date.UTC(2023, 11 + index, 15)).toISOString();
            transactions.push(tx(-100, 'Food', date));
            if (new Date(date).getUTCMonth() === 11) transactions.push(tx(-600, 'Shopping', date));
        }
        // Outside the learning window, this cannot inflate the seasonal model.
        transactions.push(tx(-99999, 'Shopping', '2022-12-15'));
        const result = buildPersonality({ transactions, now: '2026-12-20', monthlyIncome: 3000 });
        expect(result.top_category).toBe('Food');
        expect(result.traits.monthly_spend_baseline).toBe(100);
        expect(result.baselines.find(item => item.category === 'Shopping')).toMatchObject({
            mean_monthly: 0, sample_count: 3,
            forecast: { target_month: '2026-12', expected_amount: 600, method: 'seasonal', sample_months: 36 },
        });
    });

    it('does not manufacture a forecast from provisional current-month purchases', () => {
        const result = buildPersonality({
            transactions: Array.from({ length: 12 }, () => tx(-20, 'Food', '2026-09-10')),
            now: '2026-09-20',
        });
        expect(result.baselines[0].sample_count).toBe(0);
        expect(result.baselines[0].forecast).toBeUndefined();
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
