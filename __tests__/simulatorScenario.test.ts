jest.mock('expo-calendar', () => ({}));
const mockProfile = { manual_wallet_balance: 0, wallet_balance: 9000, monthly_income: 1000, currency_symbol: '£', currency_code: 'GBP' };
const mockAccounts = [{ account_type: 'TRANSACTION', balance_minor: 10000, currency: 'GBP' }, { account_type: 'SAVINGS', balance_minor: 60000, currency: 'GBP' }, { account_type: 'CREDIT_CARD', balance_minor: 30000, currency: 'GBP' }];
jest.mock('../lib/supabase', () => ({ supabase: { from: (table: string) => {
    const result = { data: table === 'profiles' ? mockProfile : table === 'bank_accounts' ? mockAccounts : table === 'pots' ? [{ id: 'pot', name: 'Emergency', amount_locked: 500 }] : [], error: null };
    const query: any = { select: () => query, eq: () => query, neq: () => query, order: () => Promise.resolve(result), single: () => Promise.resolve(result), then: (done: any) => Promise.resolve(result).then(done) };
    return query;
} } }));
const mockBillSchedule = jest.fn().mockResolvedValue({ subscriptions: [], obligations: [], planned: [] });
jest.mock('../lib/billScheduleStore', () => ({ fetchBillSchedule: (...args: any[]) => mockBillSchedule(...args) }));
jest.mock('../lib/functionAuth', () => ({ invokeAuthedFunction: jest.fn().mockResolvedValue({ data: { result: JSON.stringify({ is_affordable: true, ai_whisper: 'Yes — your savings stay separate.' }) }, error: null }) }));
import { fetchUserFinancialContext, simulatePurchase } from '../lib/simulator';
it('uses zero manual balance and current-account cash without adding savings or credit', async () => {
    expect((await fetchUserFinancialContext('user')).wallet_balance).toBe(100);
});
it('honours the complete screenshot question and shows income separately', async () => {
    const result = await simulatePurchase('user', 'If I get £30 and I buy something for £75 how will that affect me');
    expect(result.projection).toMatchObject({ purchase_amount: 75, hypothetical_income: 30, wallet_after_purchase: 55, safe_to_spend_after_purchase: 55 });
    expect(result.impact_summary).toContain('not your daily allowance');
    expect(result.impact_summary).toContain('Savings pots, goal savings and credit limits are kept separate');
});

it('reserves recurring bills through a future horizon instead of considering only today', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 8, 7, 12));
    mockBillSchedule.mockResolvedValueOnce({ subscriptions: [], planned: [], obligations: [{ name: 'Bill', total_amount: 20, currency_code: 'GBP', frequency: 'monthly', next_due_date: '2026-09-10', is_active: true }] });
    try {
        const result = await simulatePurchase('user', 'If I spend £5 in two months');
        expect(result.projection?.bills_reserved).toBe(40);
        expect(result.projection?.safe_to_spend_after_purchase).toBe(55);
    } finally { jest.useRealTimers(); }
});
