/**
 * Atlas debt + overdraft awareness.
 *
 * `getAtlasResponse` serialises two sections the model reasons about money it
 * OWES from: `debts` (pots rows with goal_type='debt_payoff', MAJOR units) and
 * `overdrafts` (bank_accounts rows, MINOR units). The two scales must never be
 * mixed, so the assertions below pin the exact formatting path each side uses.
 */

jest.mock('../lib/functionAuth', () => ({
    invokeAuthedFunction: jest.fn(),
}));

jest.mock('../lib/financialPersonality', () => ({
    getAtlasPersonalityContext: jest.fn(async () => null),
}));

// formatBalance lives in the TrueLayer module, whose unused auth helpers pull
// Expo native linking modules at import time. Keep the real formatter while
// replacing only those native edges for this Node test.
jest.mock('expo-linking', () => ({ createURL: jest.fn(() => 'stashai://') }));
jest.mock('expo-web-browser', () => ({
    openAuthSessionAsync: jest.fn(),
    maybeCompleteAuthSession: jest.fn(),
}));
jest.mock('../lib/supabase', () => ({
    supabase: { functions: { invoke: jest.fn() }, from: jest.fn() },
}));
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import { invokeAuthedFunction } from '../lib/functionAuth';
import { getAtlasResponse, type AtlasFinancialContext } from '../lib/gemini_v2';
import { formatBalance } from '../lib/banking/trueLayer';

const invokeMock = invokeAuthedFunction as jest.MockedFunction<typeof invokeAuthedFunction>;

function baseContext(): AtlasFinancialContext {
    return {
        user_name: 'Amina',
        wallet_balance: 1200,
        monthly_income: 3000,
        currency_symbol: '£',
        currency_code: 'GBP',
        region: 'GB',
        safe_to_spend_today: 42,
        true_safe_to_spend: 42,
        spent_this_month: 800,
        total_locked_in_pots: 250,
        upcoming_obligations_total: 0,
        pots: [],
        goals: [],
        upcoming_obligations: [],
        all_obligations: [],
        financial_personality: null,
    };
}

/** Run one turn and return the parsed contextJSON handed to the model. */
async function contextSentToModel(context: AtlasFinancialContext) {
    await getAtlasResponse([], context, 'What should I pay off first?');
    const request = invokeMock.mock.calls[0][1] as {
        body: { payload: { contextJSON: string } };
    };
    return {
        parsed: JSON.parse(request.body.payload.contextJSON),
        serialized: request.body.payload.contextJSON,
    };
}

describe('Atlas debts + overdrafts context', () => {
    beforeEach(() => {
        invokeMock.mockReset();
        invokeMock.mockResolvedValue({
            data: { result: '{"type":"chat","text_reply":"All good."}' },
            error: null,
        } as never);
    });

    it('aggregates debts in MAJOR units and weights the average APR by balance', async () => {
        const { parsed } = await contextSentToModel({
            ...baseContext(),
            debts: [
                { name: 'Barclaycard', amount_locked: 2000, interest_rate: 24, minimum_payment: 50, strategy: 'avalanche' },
                { name: 'Car loan', amount_locked: 1000, interest_rate: 12, minimum_payment: 25, strategy: 'avalanche' },
                { name: 'Family loan', amount_locked: 500, interest_rate: null, minimum_payment: 10, strategy: 'avalanche' },
            ],
        });

        expect(parsed.debts.total_debt).toBe('£3500.00');
        expect(parsed.debts.total_minimum_payments).toBe('£85.00');
        // (2000×24 + 1000×12) / 3000 — the un-rated £500 is excluded from BOTH
        // sides of the ratio rather than counted as 0%.
        expect(parsed.debts.weighted_avg_apr).toBe(20);
        expect(parsed.debts.strategy).toBe('avalanche');
        expect(parsed.debts.count).toBe(3);
        // Highest APR first, unknown APR last.
        expect(parsed.debts.debts.map((d: { name: string }) => d.name)).toEqual([
            'Barclaycard', 'Car loan', 'Family loan',
        ]);
        expect(parsed.debts.debts[0]).toEqual({
            name: 'Barclaycard',
            balance: '£2000.00',
            apr_pct: 24,
            minimum_payment: '£50.00',
            // Simple APR/12, matching debtProjection: 2000 × 24% ÷ 12 = £40.
            est_monthly_interest: '£40.00',
        });
        expect(parsed.debts.debts[2].apr_pct).toBeNull();
        // No rate → no invented interest figure.
        expect(parsed.debts.debts[2].est_monthly_interest).toBeNull();
    });

    it('reports no APR and no strategy when the debts do not agree on one', async () => {
        const { parsed } = await contextSentToModel({
            ...baseContext(),
            debts: [
                { name: 'Overdraft plan', amount_locked: 300, interest_rate: null, minimum_payment: null, strategy: 'snowball' },
                { name: 'Klarna', amount_locked: 120, interest_rate: null, minimum_payment: null, strategy: 'avalanche' },
            ],
        });

        expect(parsed.debts.weighted_avg_apr).toBeNull();
        expect(parsed.debts.strategy).toBeNull();
        expect(parsed.debts.total_minimum_payments).toBe('£0.00');
        expect(parsed.debts.debts[0].minimum_payment).toBeNull();
    });

    it('emits empty debt and overdraft sections when the user has neither', async () => {
        const { parsed } = await contextSentToModel(baseContext());

        expect(parsed.debts).toEqual({
            total_debt: '£0.00',
            total_minimum_payments: '£0.00',
            weighted_avg_apr: null,
            strategy: null,
            count: 0,
            debts: [],
        });
        expect(parsed.overdrafts).toEqual({
            total_overdrawn: '£0.00',
            total_excludes_foreign_currency_accounts: false,
            accounts: [],
        });
    });

    it('converts overdraft amounts from MINOR units and only lists relevant accounts', async () => {
        const { parsed, serialized } = await contextSentToModel({
            ...baseContext(),
            cash_accounts: [
                {
                    id: 'acct-arranged', name: 'Monzo Current', account_type: 'TRANSACTION',
                    institution: 'Monzo', is_manual: false, last4: '9876',
                    balance_minor: -25000, currency: 'GBP', overdraft_minor: 50000, apr: 39.9,
                },
                {
                    id: 'acct-beyond', name: 'Barclays Current', account_type: 'TRANSACTION',
                    institution: 'Barclays', is_manual: false, last4: '1122',
                    balance_minor: -60000, currency: 'GBP', overdraft_minor: 50000, apr: null,
                },
                {
                    id: 'acct-facility-unused', name: 'Starling Current', account_type: 'TRANSACTION',
                    institution: 'Starling', is_manual: false, last4: '3344',
                    balance_minor: 30000, currency: 'GBP', overdraft_minor: 20000, apr: 35,
                },
                {
                    id: 'acct-savings', name: 'Chase Savings', account_type: 'SAVINGS',
                    institution: 'Chase', is_manual: false, last4: '5566',
                    balance_minor: 120000, currency: 'GBP', overdraft_minor: null, apr: null,
                },
            ],
        });

        // The in-credit savings account has no facility, so it is not an overdraft row.
        expect(parsed.overdrafts.accounts.map((a: { name: string }) => a.name)).toEqual([
            'Monzo Current', 'Barclays Current', 'Starling Current',
        ]);
        // £250 + £600 overdrawn; the unused facility contributes nothing.
        expect(parsed.overdrafts.total_overdrawn).toBe('£850.00');

        expect(parsed.overdrafts.accounts[0]).toEqual({
            name: 'Monzo Current',
            balance: formatBalance(-25000, 'GBP'),
            overdraft_limit: formatBalance(50000, 'GBP'),
            overdraft_used: formatBalance(25000, 'GBP'),
            overdraft_remaining: formatBalance(25000, 'GBP'),
            ear_pct: 39.9,
            // Compound EAR via lib/overdraftCost — the SAME number the debt
            // tile shows: 25000 × ((1.399)^(1/12) − 1) = 709 minor = £7.09.
            // An APR/12 regression here would print £8.31.
            est_monthly_cost: formatBalance(709, 'GBP'),
        });
        // Past the arranged limit — headroom stays negative rather than being
        // clamped, so Atlas can see the unarranged portion.
        expect(parsed.overdrafts.accounts[1].overdraft_remaining).toBe(formatBalance(-10000, 'GBP'));
        expect(parsed.overdrafts.accounts[1].ear_pct).toBeNull();
        // Unknown rate → no invented cost.
        expect(parsed.overdrafts.accounts[1].est_monthly_cost).toBeNull();
        // In credit: nothing used, full facility available.
        expect(parsed.overdrafts.accounts[2].overdraft_used).toBeNull();
        expect(parsed.overdrafts.accounts[2].overdraft_remaining).toBe(formatBalance(20000, 'GBP'));

        // Same privacy contract as the other account sections.
        expect(serialized).not.toContain('9876');
        expect(serialized).not.toContain('acct-arranged');
        expect(parsed.overdrafts.accounts[0]).not.toHaveProperty('last4');
    });

    it('formats each overdraft in the account own currency, not the display symbol', async () => {
        const { parsed } = await contextSentToModel({
            ...baseContext(),
            cash_accounts: [{
                id: 'acct-usd', name: 'Chase Checking', account_type: 'TRANSACTION',
                institution: 'Chase', is_manual: false, last4: null,
                balance_minor: -15000, currency: 'USD', overdraft_minor: 20000, apr: null,
            }],
        });

        expect(parsed.overdrafts.accounts[0].balance).toBe(formatBalance(-15000, 'USD'));
        expect(parsed.overdrafts.accounts[0].overdraft_used).toBe(formatBalance(15000, 'USD'));
        // Review fix: the display-currency total must EXCLUDE the USD row (minor
        // units across currencies don't share a scale) and say so via the flag —
        // never silently print the 1:1 sum ("£150.00" here would be the bug).
        expect(parsed.overdrafts.total_overdrawn).toBe('£0.00');
        expect(parsed.overdrafts.total_excludes_foreign_currency_accounts).toBe(true);
    });

    it('excludes a negative SAVINGS balance — a data quirk is not an overdraft', async () => {
        const { parsed } = await contextSentToModel({
            ...baseContext(),
            cash_accounts: [{
                id: 'acct-sav', name: 'Rainy Day', account_type: 'SAVINGS',
                institution: null, is_manual: true, last4: null,
                balance_minor: -5000, currency: 'GBP', overdraft_minor: null, apr: null,
            }],
        });
        expect(parsed.overdrafts.accounts).toEqual([]);
        expect(parsed.overdrafts.total_overdrawn).toBe('£0.00');
    });
});
