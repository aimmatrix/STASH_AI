let mockLanguage = 'en';
let mockRevision = 1;
jest.mock('../lib/languageService', () => ({
    captureLanguageRequest: async () => ({ code: mockLanguage, accountId: 'user', revision: mockRevision }),
    assertLanguageRequestCurrent: (request: { revision: number }) => { if (request.revision !== mockRevision) { const error = new Error('superseded'); error.name = 'AbortError'; throw error; } },
}));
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
import { invokeAuthedFunction } from '../lib/functionAuth';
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


it('localizes the deterministic Dutch forecast, parses comma money, and preserves the canonical prompt and verdict enum', async () => {
    mockLanguage = 'nl';
    jest.useFakeTimers(); jest.setSystemTime(new Date(2026, 9, 14, 12));
    (invokeAuthedFunction as jest.Mock).mockResolvedValueOnce({ data: { result: JSON.stringify({ is_affordable: true, ai_whisper: 'Yes, but… een synthetische tip.' }) }, error: null });
    try {
        const result = await simulatePurchase('user', 'Wat als ik morgen GBP 20,50 aan eten uitgeef?');
        expect(result.projection).toMatchObject({ purchase_amount: 20.5, wallet_after_purchase: 79.5 });
        expect(result.projection?.scenario_label).toContain('15 okt');
        expect(result.impact_summary).toContain('20,50');
        expect(result.impact_summary).toContain('Dit is een saldoprognose, niet je dagbudget.');
        expect(result.impact_summary).not.toContain('spendable cash');
        expect(result.affordability_status).toBe('yes_but');
        expect(result.ai_whisper).toBe('een synthetische tip.');
        const body = (invokeAuthedFunction as jest.Mock).mock.calls.at(-1)![1].body;
        expect(body.payload.prompt).toContain('£20.50'); // canonical protocol; display locale never rewrites prompt amounts
    } finally { mockLanguage = 'en'; jest.useRealTimers(); }
});

it('rejects context from an old session before it can reach the provider', async () => {
    let finish!: (value: unknown) => void;
    mockBillSchedule.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const calls = (invokeAuthedFunction as jest.Mock).mock.calls.length;
    const work = simulatePurchase('user', 'What if I spend GBP 20 tomorrow?');
    const rejected = expect(work).rejects.toMatchObject({ name: 'AbortError' });
    for (let i = 0; i < 30 && !finish; i++) await Promise.resolve();
    expect(finish).toBeDefined();
    mockRevision++;
    finish({ subscriptions: [], obligations: [], planned: [] });
    await rejected;
    expect(invokeAuthedFunction).toHaveBeenCalledTimes(calls);
});
