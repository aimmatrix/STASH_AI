/**
 * useCatchUpStatus: inert with the flag off or signed out; with it on, today and
 * the week follow what is recorded, a different login never sees the previous
 * account's check-ins, and effects are keyed on the user id, not the user object.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { useCatchUpStatus } from '../lib/catchUp/useCatchUpStatus';
import { createHarness, type Harness } from './helpers/catchUpFakes';

let mockFlag = true;
jest.mock('../lib/featureFlags', () => ({ isCatchUpPilotEnabled: () => mockFlag }));

let mockUser: { id: string } | null = null;
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: mockUser }) }));

jest.mock('@react-native-community/netinfo', () => ({
    __esModule: true,
    default: { addEventListener: jest.fn(() => () => undefined) },
}));

// The real supabase client is never created: the hook is handed the stand-in server.
let mockDeps: unknown;
jest.mock('../lib/catchUp/runtime', () => ({ get runtimeDeps() { return mockDeps; } }));

const A = 'aaaaaaaa-0000-4000-8000-000000000001';
const B = 'bbbbbbbb-0000-4000-8000-000000000002';
const SCOPE = { v: 1 as const, all_tracked: true };

let h: Harness;
beforeEach(async () => {
    await AsyncStorage.clear();
    mockFlag = true;
    mockUser = { id: A };
    h = createHarness(A);
    // Real clock and the default (AsyncStorage) storage, like the app.
    mockDeps = { ...h.deps, now: () => new Date(), timeZone: undefined, storage: undefined };
});

const selects = () => h.server.calls.filter(c => c.op === 'select').length;

it('flag off: inert. Nothing is read, sent or stored, and writes are refused', async () => {
    mockFlag = false;
    const { result } = renderHook(() => useCatchUpStatus());
    expect(result.current.enabled).toBe(false);
    expect(result.current.today.status).toBe('none');
    expect(result.current.pendingCount).toBe(0);
    const r = await result.current.recordCatchUp({ kind: 'expense_save' });
    expect(r).toEqual({ ok: false, reason: 'disabled' });
    expect(await result.current.undoCatchUp('catchup:whatever')).toEqual({ ok: false, found: false, synced: false });
    expect(h.server.calls).toHaveLength(0);
    expect(await AsyncStorage.getAllKeys()).toEqual([]);
});

it('signed out: inert even with the flag on', async () => {
    mockUser = null;
    const { result } = renderHook(() => useCatchUpStatus());
    expect(result.current.enabled).toBe(false);
    expect(await result.current.recordCatchUp({ kind: 'up_to_date' })).toEqual({ ok: false, reason: 'disabled' });
    expect(h.server.calls).toHaveLength(0);
});

it('records, shows today and the week, and undoes', async () => {
    const { result } = renderHook(() => useCatchUpStatus());
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.today.status).toBe('none');
    expect(result.current.week.days).toHaveLength(7);

    let recorded: Awaited<ReturnType<typeof result.current.recordCatchUp>> | undefined;
    await act(async () => { recorded = await result.current.recordCatchUp({ kind: 'reviewed_import', operationId: 'catchup:hook-1' }); });
    expect(recorded).toMatchObject({ ok: true, synced: true });
    await waitFor(() => expect(result.current.today).toMatchObject({ status: 'checked_in', kind: 'reviewed_import' }));
    expect(result.current.week.completedCount).toBe(1);
    expect(result.current.week.habitMet).toBe(true);
    expect(result.current.creditedDayCount).toBe(1);

    await act(async () => { await result.current.undoCatchUp('catchup:hook-1'); });
    await waitFor(() => expect(result.current.today.status).toBe('none'));
    expect(result.current.week.completedCount).toBe(0);
});

it('no-spend shows as no_spend and exposes the declared date for the guide', async () => {
    const { result } = renderHook(() => useCatchUpStatus());
    await waitFor(() => expect(result.current.ready).toBe(true));
    await act(async () => { await result.current.recordCatchUp({ kind: 'no_spend', scope: SCOPE }); });
    await waitFor(() => expect(result.current.today.status).toBe('no_spend'));
    expect(result.current.declaredNoSpendDates).toHaveLength(1);

    await act(async () => { await result.current.supersedeNoSpendForDate(result.current.declaredNoSpendDates[0]); });
    await waitFor(() => expect(result.current.declaredNoSpendDates).toEqual([]));
    expect(result.current.today).toMatchObject({ status: 'checked_in', noSpendSuperseded: true });
});

it('offline: queued today with a pending count, until it syncs', async () => {
    const { result } = renderHook(() => useCatchUpStatus());
    await waitFor(() => expect(result.current.ready).toBe(true));
    h.server.failNext.push({ code: '', message: 'TypeError: Network request failed' });
    await act(async () => { await result.current.recordCatchUp({ kind: 'expense_save', operationId: 'catchup:hook-off' }); });
    await waitFor(() => expect(result.current.today.status).toBe('queued'));
    expect(result.current.pendingCount).toBe(1);
    await act(async () => { await result.current.refresh(); });
    await waitFor(() => expect(result.current.today.status).toBe('checked_in'));
    expect(result.current.pendingCount).toBe(0);
});

it('a different login never sees the previous account’s check-ins, not even for one render', async () => {
    const { result, rerender } = renderHook(() => useCatchUpStatus());
    await waitFor(() => expect(result.current.ready).toBe(true));
    await act(async () => { await result.current.recordCatchUp({ kind: 'expense_save', operationId: 'catchup:hook-a' }); });
    await waitFor(() => expect(result.current.today.status).toBe('checked_in'));

    h.server.uid = B;
    mockUser = { id: B };
    rerender({});
    // The very render after the switch: none of A's state.
    expect(result.current.today.status).toBe('none');
    expect(result.current.week.completedCount).toBe(0);
    expect(result.current.ready).toBe(false);
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.today.status).toBe('none');
    expect(result.current.creditedDayCount).toBe(0);
});

it('effects are keyed on the user id: a re-issued user object (token refresh) reloads nothing', async () => {
    const { result, rerender } = renderHook(() => useCatchUpStatus());
    await waitFor(() => expect(result.current.ready).toBe(true));
    await waitFor(() => expect(selects()).toBeGreaterThan(0));
    const before = selects();
    for (let i = 0; i < 3; i++) {
        mockUser = { id: A }; // a NEW object, same id
        rerender({});
    }
    await act(async () => { await Promise.resolve(); });
    expect(selects()).toBe(before);
    expect(result.current.ready).toBe(true);
});

it('known spending (Siri, another device, the bank) ends a standing no-spend on display and lists it to be ended for real', async () => {
    const { result, rerender } = renderHook(({ known }: { known?: ReadonlySet<string> }) => useCatchUpStatus({ knownSpendDates: known }), { initialProps: {} as { known?: ReadonlySet<string> } });
    await waitFor(() => expect(result.current.ready).toBe(true));
    await act(async () => { await result.current.recordCatchUp({ kind: 'no_spend', scope: SCOPE }); });
    await waitFor(() => expect(result.current.today.status).toBe('no_spend'));
    const [date] = result.current.declaredNoSpendDates;
    expect(result.current.endedBySpendingDates).toEqual([]);

    rerender({ known: new Set([date]) });
    expect(result.current.today).toMatchObject({ status: 'checked_in', noSpendSuperseded: true });
    expect(result.current.declaredNoSpendDates).toEqual([]);
    expect(result.current.endedBySpendingDates).toEqual([date]);
    expect(result.current.creditedDayCount).toBe(1); // the day keeps its credit

    // Ending it for real removes it from the list; nothing was recorded by the spending itself.
    await act(async () => { await result.current.supersedeNoSpendForDate(date); });
    await waitFor(() => expect(result.current.endedBySpendingDates).toEqual([]));
    expect(h.server.rows.filter(r => r.kind !== 'no_spend')).toHaveLength(0);
});
