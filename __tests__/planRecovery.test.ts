const mockUpsert = jest.fn();
const mockRead = jest.fn();
const mockLocal = jest.fn();
const mockCache = jest.fn();
jest.mock('../lib/supabase', () => ({ supabase: { from: () => ({
 select: () => ({ eq: () => ({ maybeSingle: mockRead }) }), upsert: mockUpsert,
}) } }));
jest.mock('../lib/plan/planHome', () => ({ readPlanHome: () => mockLocal(), markPlanHome: (m: unknown) => mockCache(m) }));
import { recoverPlanHome, savePlanHomeToServer } from '../lib/plan/planRecovery';
const marker = { userId: 'owner', endDate: '2026-10-05', dateMode: 'target' as const, paymentsMode: 'none' as const, savedAt: '2026-09-08T00:00:00Z' };
beforeEach(() => { jest.clearAllMocks(); mockLocal.mockResolvedValue(null); mockRead.mockResolvedValue({ data: null, error: null }); mockUpsert.mockResolvedValue({ error: null }); });
test('recovers the plan on a fresh device', async () => {
 mockRead.mockResolvedValue({ data: { end_date: marker.endDate, date_mode: marker.dateMode, payments_mode: marker.paymentsMode, saved_at: marker.savedAt }, error: null });
 expect(await recoverPlanHome('owner')).toEqual(marker);
 expect(mockCache).toHaveBeenCalledWith(marker);
});
test('does not migrate another account’s local marker', async () => {
 mockLocal.mockResolvedValue({ ...marker, userId: 'other' });
 expect(await recoverPlanHome('owner')).toBeNull();expect(mockUpsert).not.toHaveBeenCalled();
});
test('migrates the old owned marker without overwriting a competing server write', async () => {
 mockLocal.mockResolvedValue(marker);expect(await recoverPlanHome('owner')).toEqual(marker);
 expect(mockUpsert).toHaveBeenCalledWith(expect.objectContaining({ user_id: 'owner' }), { onConflict: 'user_id', ignoreDuplicates: true });
});
test('server read failure does not turn into a stale overwrite', async () => {
 mockLocal.mockResolvedValue(marker);mockRead.mockResolvedValue({ data: null, error: new Error('offline') });
 await expect(recoverPlanHome('owner')).rejects.toThrow('offline');expect(mockUpsert).not.toHaveBeenCalled();
});
test('failed server write does not mark a plan as saved locally', async () => {
 mockUpsert.mockResolvedValue({ error: new Error('offline') });
 await expect(savePlanHomeToServer(marker)).rejects.toThrow('offline');expect(mockCache).not.toHaveBeenCalled();
});

test('saves and recovers the protected amount on another device', async () => {
 await savePlanHomeToServer({ ...marker, protectedAmount: 600 });
 expect(mockUpsert).toHaveBeenCalledWith(expect.objectContaining({ protected_amount: 600 }), { onConflict: 'user_id' });
 mockRead.mockResolvedValue({ data: { end_date: marker.endDate, date_mode: marker.dateMode, payments_mode: marker.paymentsMode, saved_at: marker.savedAt, protected_amount: '600.00' }, error: null });
 expect(await recoverPlanHome('owner')).toEqual({ ...marker, protectedAmount: 600 });
});
