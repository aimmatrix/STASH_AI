// Golden fixtures: the projection arithmetic must not change. Assertions outside
// the 'new contract fields' block must pass on the base commit as well.
jest.mock('expo-calendar', () => ({}));
// The simulator rejects a request whose account or language changed; the tests
// run as account 'u' in English.
jest.mock('../lib/languageService', () => ({
    captureLanguageRequest: async () => ({ code: 'en', accountId: 'u', revision: 0 }),
    assertLanguageRequestCurrent: () => {},
}));
let mockProfile: any;
let mockAccounts: any[];
jest.mock('../lib/supabase', () => ({ supabase: { from: (table: string) => {
    const result = { data: table === 'profiles' ? mockProfile : table === 'bank_accounts' ? mockAccounts : [], error: null };
    const query: any = { select: () => query, eq: () => query, neq: () => query, is: () => query, limit: () => query, order: () => Promise.resolve(result), single: () => Promise.resolve(result), then: (done: any) => Promise.resolve(result).then(done) };
    return query;
} } }));
const mockBillSchedule = jest.fn();
jest.mock('../lib/billScheduleStore', () => ({ fetchBillSchedule: (...args: any[]) => mockBillSchedule(...args) }));
const mockInvoke = jest.fn();
jest.mock('../lib/functionAuth', () => ({ invokeAuthedFunction: (...args: any[]) => mockInvoke(...args) }));
import { SimulationNeedsBalanceError, fetchUserFinancialContext, simulatePurchase } from '../lib/simulator';
import { calculateHypotheticalProjection } from '../lib/simulationProjection';

const bill = (total_amount: number, next_due_date: string) => ({ name: 'Bill', total_amount, currency_code: 'GBP', frequency: 'monthly', next_due_date, is_active: true });
function setup(wallet: number, bills: any[] = [], accounts: any[] = []) {
    mockProfile = { manual_wallet_balance: wallet, wallet_balance: wallet, monthly_income: 1000, currency_symbol: '£', currency_code: 'GBP' };
    mockAccounts = accounts;
    mockBillSchedule.mockResolvedValue({ subscriptions: [], planned: [], obligations: bills });
}

beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 8, 7, 12)); // 7 Sep 2026 12:00 local
    mockInvoke.mockReset();
    mockInvoke.mockResolvedValue({ data: { result: JSON.stringify({ is_affordable: true, ai_whisper: 'Yes — fine.' }) }, error: null });
});
afterEach(() => jest.useRealTimers());

describe('simulatePurchase golden projections', () => {
    it('sufficient funds today', async () => {
        setup(1000);
        const r = await simulatePurchase('u', 'If I spend £100 today');
        expect(r.projection).toMatchObject({ purchase_amount: 100, wallet_after_purchase: 900, safe_to_spend_after_purchase: 900, unfunded_amount: 0, obligation_shortfall: 0, bills_reserved: 0, hypothetical_income: 0 });
        expect(r.is_affordable).toBe(true);
    });
    it('insufficient cash leaves an unfunded amount', async () => {
        setup(50);
        const r = await simulatePurchase('u', 'If I spend £200 today');
        expect(r.projection).toMatchObject({ purchase_amount: 200, wallet_after_purchase: -150, safe_to_spend_after_purchase: -150, unfunded_amount: 150, obligation_shortfall: 150, bills_reserved: 0 });
        expect(r.is_affordable).toBe(false);
    });
    it('cash ok but bills cause a shortfall', async () => {
        setup(200, [bill(150, '2026-09-10')]);
        const r = await simulatePurchase('u', 'If I spend £100 today');
        expect(r.projection).toMatchObject({ purchase_amount: 100, wallet_after_purchase: 100, safe_to_spend_after_purchase: -50, unfunded_amount: 0, obligation_shortfall: 50, bills_reserved: 150 });
        expect(r.is_affordable).toBe(false);
    });
    it('income before the spend is counted', async () => {
        setup(100);
        const r = await simulatePurchase('u', 'If I get £30 and I buy something for £75 how will that affect me');
        expect(r.projection).toMatchObject({ purchase_amount: 75, hypothetical_income: 30, wallet_after_purchase: 55, safe_to_spend_after_purchase: 55, unfunded_amount: 0, obligation_shortfall: 0 });
        expect(r.is_affordable).toBe(true);
    });
    it('income after the spend is not counted', async () => {
        setup(100);
        const r = await simulatePurchase('u', 'If I buy something for £75 today and then get £30 next week');
        expect(r.projection).toMatchObject({ purchase_amount: 75, hypothetical_income: 0, wallet_after_purchase: 25, safe_to_spend_after_purchase: 25 });
    });
    it('a date beyond 30 days extends the bill horizon', async () => {
        setup(100, [bill(20, '2026-09-10')]);
        const r = await simulatePurchase('u', 'If I spend £5 in two months');
        expect(r.projection).toMatchObject({ purchase_amount: 5, bills_reserved: 40, wallet_after_purchase: 95, safe_to_spend_after_purchase: 55, obligation_shortfall: 0 });
    });
    it('decimal amount is exact', async () => {
        setup(100.25);
        const r = await simulatePurchase('u', 'If I spend £12.50 today');
        expect(r.projection!.purchase_amount).toBe(12.5);
        expect(r.projection!.wallet_after_purchase).toBeCloseTo(87.75, 10);
        expect(r.projection!.safe_to_spend_after_purchase).toBeCloseTo(87.75, 10);
        expect(r.projection!.unfunded_amount).toBe(0);
    });
    it('large amount 99,999,999', async () => {
        setup(50);
        const r = await simulatePurchase('u', 'If I spend £99,999,999 today');
        expect(r.projection).toMatchObject({ purchase_amount: 99999999, wallet_after_purchase: -99999949, unfunded_amount: 99999949, obligation_shortfall: 99999949 });
        expect(r.is_affordable).toBe(false);
    });
    it('a known zero balance (empty linked current account) still forecasts from 0', async () => {
        setup(0, [], [{ account_type: 'TRANSACTION', balance_minor: 0, currency: 'GBP' }]);
        const r = await simulatePurchase('u', 'If I spend £10 today');
        expect(r.projection).toMatchObject({ purchase_amount: 10, wallet_after_purchase: -10, unfunded_amount: 10 });
    });
    it('missing amount returns the null-projection path without calling the model', async () => {
        setup(1000);
        const r = await simulatePurchase('u', 'Can I afford a new phone?');
        expect(r.projection).toBeNull();
        expect(r.is_affordable).toBe(false);
        expect(r.impact_summary).toContain('Add a purchase price');
        expect(mockInvoke).not.toHaveBeenCalled();
    });
});

describe('calculateHypotheticalProjection', () => {
    it('positive baseline', () => {
        expect(calculateHypotheticalProjection(500, 300, 100)).toEqual({ purchase_amount: 100, wallet_after_purchase: 400, safe_to_spend_after_purchase: 200, unfunded_amount: 0, obligation_shortfall: 0 });
    });
    it('shortfall only after bills', () => {
        expect(calculateHypotheticalProjection(500, 50, 100)).toEqual({ purchase_amount: 100, wallet_after_purchase: 400, safe_to_spend_after_purchase: -50, unfunded_amount: 0, obligation_shortfall: 50 });
    });
    it('negative baseline', () => {
        expect(calculateHypotheticalProjection(-40, -90, 10)).toEqual({ purchase_amount: 10, wallet_after_purchase: -50, safe_to_spend_after_purchase: -100, unfunded_amount: 50, obligation_shortfall: 100 });
    });
    it('zero baseline and decimal', () => {
        const p = calculateHypotheticalProjection(0, 0, 0.1);
        expect(p.wallet_after_purchase).toBeCloseTo(-0.1, 10);
        expect(p.unfunded_amount).toBeCloseTo(0.1, 10);
    });
});

describe('new contract fields', () => {
    it('fetchUserFinancialContext reports wallet_known', async () => {
        setup(100);
        expect(await fetchUserFinancialContext('u')).toMatchObject({ wallet_balance: 100, wallet_known: true });
        setup(0);
        expect(await fetchUserFinancialContext('u')).toMatchObject({ wallet_balance: 0, wallet_known: false });
        setup(0, [], [{ account_type: 'TRANSACTION', balance_minor: 0, currency: 'GBP' }]);
        expect(await fetchUserFinancialContext('u')).toMatchObject({ wallet_balance: 0, wallet_known: true });
    });
    it('rejects with SimulationNeedsBalanceError and never calls the model when no balance is recorded', async () => {
        setup(0);
        const err = await simulatePurchase('u', 'If I spend £100 today').catch(e => e);
        expect(err).toBeInstanceOf(SimulationNeedsBalanceError);
        expect(err.code).toBe('needs_balance');
        expect(err.message).toBe('Add your current balance first so the forecast starts from real numbers.');
        expect(mockInvoke).not.toHaveBeenCalled();
    });
    it('exposes baseline_cash, bills_through and scenario_date (local dates)', async () => {
        setup(1000);
        const today = (await simulatePurchase('u', 'If I spend £100 today')).projection!;
        expect(today.baseline_cash).toBe(1000);
        expect(today.scenario_date).toBe('2026-09-07');
        expect(today.bills_through).toBe('2026-10-07');
    });
    it('bills_through follows a scenario beyond 30 days', async () => {
        setup(100, [bill(20, '2026-09-10')]);
        const p = (await simulatePurchase('u', 'If I spend £5 in two months')).projection!;
        expect(p.baseline_cash).toBe(100);
        expect(p.scenario_date).toBe('2026-11-06');
        expect(p.bills_through).toBe('2026-11-06');
    });
    it('baseline_cash excludes hypothetical income', async () => {
        setup(100);
        const p = (await simulatePurchase('u', 'If I get £30 and I buy something for £75')).projection!;
        expect(p.baseline_cash).toBe(100);
        expect(p.hypothetical_income).toBe(30);
    });
});
