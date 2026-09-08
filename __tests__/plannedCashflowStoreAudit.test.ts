const mockUpsert = jest.fn().mockResolvedValue({ error: null });
jest.mock('../lib/supabase', () => ({ supabase: { from: () => ({ upsert: (...args: unknown[]) => mockUpsert(...args) }) } }));
import { savePlannedCashflow } from '../lib/plannedCashflowStore';
import type { PlannedCashflow } from '../lib/plannedCashflows';
const row: PlannedCashflow = { id: 'p1', label: 'Rent', direction: 'expense', source: 'rent', amount: 200, currency_code: 'GBP', due_date: '2026-09-08', status: 'recorded', transaction_id: 'tx1' };
beforeEach(() => mockUpsert.mockClear());
test('editing a recorded money date preserves its transaction', async () => {
    await savePlannedCashflow('u', { ...row, label: 'Term rent' });
    expect(mockUpsert.mock.calls[0][0]).toMatchObject({ status: 'recorded', transaction_id: 'tx1' });
});
test.each(['planned', 'cancelled'] as const)('a %s date cannot retain a stale recorded-transaction link', async (status) => {
    await savePlannedCashflow('u', { ...row, status });
    expect(mockUpsert.mock.calls[0][0]).toMatchObject({ status, transaction_id: null });
});
