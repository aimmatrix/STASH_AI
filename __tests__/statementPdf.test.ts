import {
    buildAnalystNote,
    buildCategoryNote,
    buildStatementHtml,
    escapeHtml,
    formatMoney,
    topCategories,
    topMerchants,
    type StatementData,
} from '../lib/statementPdf';

describe('formatMoney', () => {
    it('formats positive amounts with thousands separators', () => {
        expect(formatMoney(8067.81, '£')).toBe('£8,067.81');
    });

    it('puts the minus sign before the symbol', () => {
        expect(formatMoney(-428.31, '£')).toBe('-£428.31');
    });

    it('adds an explicit plus only when asked and positive', () => {
        expect(formatMoney(808.45, '£', { sign: true })).toBe('+£808.45');
        expect(formatMoney(-808.45, '£', { sign: true })).toBe('-£808.45');
        expect(formatMoney(0, '£', { sign: true })).toBe('£0.00');
    });
});

describe('buildAnalystNote', () => {
    it('reports a surplus when inflows exceed outflows', () => {
        const note = buildAnalystNote(3214.8, 2406.35, '£');
        expect(note).toContain('Surplus of £808.45');
    });

    it('reports overspend when outflows exceed inflows', () => {
        const note = buildAnalystNote(100, 350.5, '£');
        expect(note).toContain('exceeded inflows by £250.50');
    });

    it('falls back to a balanced message near zero', () => {
        expect(buildAnalystNote(100, 100, '£')).toContain('balanced');
    });
});

describe('topCategories', () => {
    it('aggregates outflows by category with shares, ignoring income', () => {
        const rows = [
            { amount: -30, category: 'Groceries' },
            { amount: -20, category: 'Groceries' },
            { amount: -150, category: 'Rent' },
            { amount: 500, category: 'Income' },
            { amount: -0, category: 'Noise' },
        ];
        const cats = topCategories(rows);
        expect(cats).toEqual([
            { name: 'Rent', amount: 150, share: 0.75 },
            { name: 'Groceries', amount: 50, share: 0.25 },
        ]);
    });

    it('caps at the limit and buckets missing categories as Other', () => {
        const rows = Array.from({ length: 8 }, (_, i) => ({ amount: -(i + 1), category: `C${i}` }));
        rows.push({ amount: -50, category: null as any });
        const cats = topCategories(rows, 3);
        expect(cats).toHaveLength(3);
        expect(cats[0].name).toBe('Other');
    });
});

describe('buildStatementHtml', () => {
    const baseData: StatementData = {
        ownerName: 'Amelia Okafor',
        periodLabel: 'June 2026',
        titleLines: ['June', '2026'],
        statementRef: 'ST-2026-06',
        generatedOn: '12 June 2026',
        currencySymbol: '£',
        totalLiquidity: 8067.81,
        netPosition: 808.45,
        dailySafeToSpend: 29.2,
        daysUntilPayday: 16,
        cycleProgress: 0.4,
        accounts: [
            { name: 'Main Checking', last4: '4492', kind: 'TRANSACTION', balance: 4281.0, dailySafeToSpend: 14.2 },
            { name: 'Savings Reserve', last4: '0019', kind: 'SAVINGS', balance: 3780.81, dailySafeToSpend: 8.95 },
            { name: 'Amex Gold', last4: '1002', kind: 'CREDIT_CARD', balance: -428.31, dailySafeToSpend: 6.05 },
        ],
        inflows: 3214.8,
        outflows: 2406.35,
        categories: [{ name: 'Rent', amount: 950, share: 0.395 }],
        subscriptions: [{ name: 'Netflix', monthlyAmount: 10.99 }],
        subscriptionsMonthlyTotal: 50.96,
        transactions: [
            { date: '2026-06-10T12:00:00Z', description: 'Tesco', category: 'Groceries', amount: -23.47 },
            { date: '2026-06-01T09:00:00Z', description: 'Salary', category: 'Income', amount: 3214.8 },
        ],
    };

    it('renders the three statement sections with key figures', () => {
        const html = buildStatementHtml(baseData);
        expect(html).toContain('STASH AI PRIVATE BANKING');
        expect(html).toContain('£8,067.81');
        expect(html).toContain('+£808.45');
        expect(html).toContain('£29.20');
        expect(html).toContain('16 DAYS UNTIL PAYDAY');
        expect(html).toContain('·· 4492');
        expect(html).toContain('-£428.31');
        expect(html).toContain('ANALYST NOTE');
        expect(html).toContain('FINANCIAL DYNAMICS');
        expect(html).toContain('TRANSACTIONS · 2 RECORDS');
        expect(html).toContain('CONFIDENTIAL — PREPARED FOR AMELIA OKAFOR');
    });

    it('shows the stretch horizon when there is no payday', () => {
        const html = buildStatementHtml({
            ...baseData,
            daysUntilPayday: null,
            stretchHorizonDays: 45,
        });
        expect(html).toContain('45-DAY HORIZON');
        expect(html).not.toContain('UNTIL PAYDAY');
    });

    it('prints a dash, never a figure, when the hero\'s allowance is unavailable (Runway read failed)', () => {
        const html = buildStatementHtml({ ...baseData, dailySafeToSpend: null });
        expect(html).not.toContain('£29.20');
        expect(html).toMatch(/cover-sts-value">—<span/);
        expect(html).toMatch(/sts-amount">— <span class="avail">AVAILABLE TODAY/);
    });

    it('prints the WEEK as the safe to spend when the hero headlines the week', () => {
        const html = buildStatementHtml({ ...baseData, weeklySafeToSpend: 160 });
        expect(html).toContain('WEEKLY SAFE SPEND');
        expect(html).toContain('WEEKLY SAFE TO SPEND');
        expect(html).toMatch(/cover-sts-value">£160\.00<span class="per-day"> \/week/);
        expect(html).toMatch(/sts-amount">£160\.00 <span class="avail">LEFT THIS WEEK/);
        expect(html).not.toContain('DAILY SAFE');
        expect(html).not.toContain('AVAILABLE TODAY');
    });

    it('an overspent week prints a negative figure and says "over"', () => {
        const html = buildStatementHtml({ ...baseData, weeklySafeToSpend: -24.6 });
        expect(html).toMatch(/cover-sts-value">-£24\.60<span/);
        expect(html).toMatch(/sts-amount">-£24\.60 <span class="avail">OVER THIS WEEK/);
    });

    it('without a weekly figure (a Runway hero) it stays the daily statement', () => {
        const html = buildStatementHtml(baseData);
        expect(html).toContain('DAILY SAFE SPEND');
        expect(html).toMatch(/cover-sts-value">£29\.20<span class="per-day"> \/day/);
        expect(html).not.toContain('WEEKLY SAFE');
    });

    it('escapes user-controlled strings', () => {
        const html = buildStatementHtml({
            ...baseData,
            ownerName: 'Eve <script>alert(1)</script>',
            accounts: [{ name: 'A<b>&"x', kind: 'WALLET', balance: 1 }],
            transactions: [{ date: '2026-06-10T12:00:00Z', description: '<img src=x>', category: 'O<k', amount: -1 }],
        });
        expect(html).not.toContain('<script>alert');
        expect(html).not.toContain('<img src=x>');
        expect(html).toContain('A&lt;b&gt;&amp;&quot;x');
    });

    it('escapeHtml covers the four metacharacters', () => {
        expect(escapeHtml('<a href="x">&')).toBe('&lt;a href=&quot;x&quot;&gt;&amp;');
    });
});

// ── Shared fixture reused across new suites ────────────────────────────────

const baseData: StatementData = {
    ownerName: 'Amelia Okafor',
    periodLabel: 'June 2026',
    titleLines: ['June', '2026'],
    statementRef: 'ST-2026-06',
    generatedOn: '12 June 2026',
    currencySymbol: '£',
    totalLiquidity: 8067.81,
    netPosition: 808.45,
    dailySafeToSpend: 29.2,
    daysUntilPayday: 16,
    cycleProgress: 0.4,
    accounts: [
        { name: 'Main Checking', last4: '4492', kind: 'TRANSACTION', balance: 4281.0 },
    ],
    inflows: 3214.8,
    outflows: 2406.35,
    categories: [{ name: 'Rent', amount: 950, share: 0.395 }],
    subscriptions: [{ name: 'Netflix', monthlyAmount: 10.99 }],
    subscriptionsMonthlyTotal: 50.96,
    transactions: [
        { date: '2026-06-10T12:00:00Z', description: 'Tesco', category: 'Groceries', amount: -23.47 },
        { date: '2026-06-01T09:00:00Z', description: 'Salary', category: 'Income', amount: 3214.8 },
    ],
};

// ── topMerchants ───────────────────────────────────────────────────────────

describe('topMerchants', () => {
    const rows = [
        { amount: -50, merchant: 'Tesco', description: 'Tesco' },
        { amount: -30, merchant: 'Tesco', description: 'Tesco' },
        { amount: -20, merchant: 'Amazon', description: 'Amazon order' },
        { amount: 500, merchant: 'Employer', description: 'Salary' },   // income — ignored
        { amount: -0, merchant: 'Noise', description: 'Noise' },         // zero — ignored
        { amount: -10, merchant: null, description: 'Corner shop' },
        { amount: -5, merchant: null, description: null },                // blank → 'Other'
    ];

    it('aggregates outflows by merchant, ignoring income and zero rows', () => {
        const result = topMerchants(rows);
        const names = result.map(r => r.name);
        expect(names).toContain('Tesco');
        expect(names).toContain('Amazon');
        // No income row
        expect(names).not.toContain('Employer');
    });

    it('sums multiple rows for the same merchant', () => {
        const result = topMerchants(rows);
        const tesco = result.find(r => r.name === 'Tesco');
        expect(tesco?.amount).toBeCloseTo(80);
    });

    it('share fractions sum to 1 across all returned rows', () => {
        const result = topMerchants(rows);
        const sum = result.reduce((acc, r) => acc + r.share, 0);
        expect(sum).toBeCloseTo(1);
    });

    it('respects the limit param (default 5)', () => {
        const manyRows = Array.from({ length: 10 }, (_, i) => ({
            amount: -(i + 1),
            merchant: `Shop${i}`,
            description: `Shop${i}`,
        }));
        const result = topMerchants(manyRows);
        expect(result).toHaveLength(5);
    });

    it('respects a custom limit', () => {
        const manyRows = Array.from({ length: 10 }, (_, i) => ({
            amount: -(i + 1),
            merchant: `Shop${i}`,
            description: null,
        }));
        expect(topMerchants(manyRows, 3)).toHaveLength(3);
    });

    it('falls back to description when merchant is null', () => {
        const result = topMerchants(rows);
        expect(result.map(r => r.name)).toContain('Corner shop');
    });

    it('falls back to "Other" when both merchant and description are null/blank', () => {
        const result = topMerchants(rows);
        expect(result.map(r => r.name)).toContain('Other');
    });

    it('returns an empty array when all amounts are non-negative', () => {
        const noOutflows = [{ amount: 100, merchant: 'Salary', description: 'Salary' }];
        expect(topMerchants(noOutflows)).toHaveLength(0);
    });
});

// ── buildCategoryNote ──────────────────────────────────────────────────────

describe('buildCategoryNote', () => {
    it('contains the formatted total', () => {
        const note = buildCategoryNote(235.5, 'Groceries', '£');
        expect(note).toContain('£235.50');
    });

    it('contains the category name', () => {
        const note = buildCategoryNote(235.5, 'Groceries', '£');
        expect(note).toContain('Groceries');
    });

    it('works with a different currency symbol', () => {
        const note = buildCategoryNote(100, 'Transport', '€');
        expect(note).toContain('€100.00');
        expect(note).toContain('Transport');
    });
});

// ── buildStatementHtml — filtered mode ────────────────────────────────────

describe('buildStatementHtml filtered mode', () => {
    const filteredData: StatementData = {
        ...baseData,
        categoryFilter: 'Groceries',
        transactions: [
            { date: '2026-06-10T12:00:00Z', description: 'Tesco', category: 'Groceries', amount: -23.47 },
            { date: '2026-06-05T14:00:00Z', description: 'Waitrose', category: 'Groceries', amount: -41.00 },
        ],
    };

    it('contains the uppercase category stamp "· GROCERIES"', () => {
        const html = buildStatementHtml(filteredData);
        expect(html).toContain('· GROCERIES');
    });

    it('contains the heading "WHERE IT WENT"', () => {
        const html = buildStatementHtml(filteredData);
        expect(html).toContain('WHERE IT WENT');
    });

    it('does NOT contain "CATEGORY WEIGHTS"', () => {
        const html = buildStatementHtml(filteredData);
        expect(html).not.toContain('CATEGORY WEIGHTS');
    });

    it('does NOT contain the SUBSCRIPTIONS column heading', () => {
        const html = buildStatementHtml(filteredData);
        // The subscriptions dyn-col is suppressed in filtered mode
        expect(html).not.toContain('>SUBSCRIPTIONS<');
    });
});

describe('buildStatementHtml unfiltered mode', () => {
    it('contains "CATEGORY WEIGHTS" when categoryFilter is absent', () => {
        const html = buildStatementHtml(baseData);
        expect(html).toContain('CATEGORY WEIGHTS');
    });

    it('contains the SUBSCRIPTIONS column heading when categoryFilter is absent', () => {
        const html = buildStatementHtml(baseData);
        expect(html).toContain('SUBSCRIPTIONS');
    });
});
