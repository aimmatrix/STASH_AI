/**
 * Money and continuity invariants the seven-day journey depends on
 * (ACCEPTANCE F08/M04/M07/A17/A18; DECISIONS D4 and D8).
 *
 * F08 is the isolated reserve check, run through the canonical engine
 * (lib/safeToSpend.deriveSafeToSpend), not a second formula: £400 confirmed,
 * one unpaid £100 bill; after the actual payment £300 and no reserve for that
 * occurrence — at every point of the charge-day handoff, including the window
 * where the payment is logged but the bill row has not advanced yet (the
 * double-deduction fixed on 23 Oct 2026).
 */
import { deriveSafeToSpend, type SafeToSpendProfile, type SafeToSpendSubscription } from '../lib/safeToSpend';
import { countAccessBlocked, enqueue, flushQueue, getQueue, type OfflineTransaction } from '../lib/offlineQueue';
import { txnExternalIdForLocalId } from '../lib/txnIdempotency';

// jest.mock calls below are hoisted above these imports by babel-jest.
// paydayLogic (via lib/safeToSpend → utils/payCycle) loads expo-calendar at import.
jest.mock('expo-calendar', () => ({
    getCalendarsAsync: jest.fn(),
    createEventAsync: jest.fn(),
    requestCalendarPermissionsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

const asyncStore: Record<string, string> = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn((k: string) => Promise.resolve(asyncStore[k] ?? null)),
        setItem: jest.fn((k: string, v: string) => { asyncStore[k] = v; return Promise.resolve(); }),
        removeItem: jest.fn((k: string) => { delete asyncStore[k]; return Promise.resolve(); }),
        multiRemove: jest.fn((keys: string[]) => { for (const k of keys) delete asyncStore[k]; return Promise.resolve(); }),
    },
}));
jest.mock('@react-native-community/netinfo', () => ({ __esModule: true, default: { addEventListener: jest.fn(() => jest.fn()) } }));
jest.mock('../lib/posthog', () => ({ posthog: { capture: jest.fn() } }));
jest.mock('../lib/roundupSweep', () => ({ __esModule: true, maybeSweepRoundup: jest.fn(() => Promise.resolve(null)) }));


const stretch: SafeToSpendProfile = { pay_frequency: 'ondemand', monthly_income: 0, stretch_horizon_days: 10 };
const rent = (next: string): SafeToSpendSubscription[] => [
    { amount: 100, cycle: 'monthly', billing_day: 26, next_billing_date: next, merchant: 'Rent' },
];
const payment = [{ amount: -100, merchant: 'Rent', category: 'Bills', created_at: '2026-10-26T09:00:00Z' }];

describe('F08 reserve invariant through the canonical engine', () => {
    test('before payment: £400 − £100 reserved = £300 to spread', () => {
        const r = deriveSafeToSpend({ profile: stretch, transactions: [], totalLocked: 0, walletBalance: 400,
            now: new Date('2026-10-23T12:00:00Z'), subscriptions: rent('2026-10-26') });
        expect(r.upcomingBillsReserve).toBeCloseTo(100, 6);
        expect(r.dailyAllowance).toBeCloseTo(300 / 10, 6);
    });

    test('M04 payment logged on the due day, bill row NOT yet advanced: reserve released once, £300 not £200', () => {
        const r = deriveSafeToSpend({ profile: stretch, transactions: payment, totalLocked: 0, walletBalance: 300,
            now: new Date('2026-10-26T12:00:00Z'), subscriptions: rent('2026-10-26') });
        expect(r.upcomingBillsReserve).toBeCloseTo(0, 6);
        expect(r.todaySubscriptionCharges).toBeCloseTo(100, 6);
        expect(r.todaySpending).toBeCloseTo(0, 6); // the bill is not today's impulse spend
        expect(r.dailyAllowance).toBeCloseTo(300 / 10, 6);
    });

    test('payment logged and the bill advanced: still exactly £300, no second debit', () => {
        const r = deriveSafeToSpend({ profile: stretch, transactions: payment, totalLocked: 0, walletBalance: 300,
            now: new Date('2026-10-26T12:00:00Z'), subscriptions: rent('2026-11-26') });
        expect(r.upcomingBillsReserve).toBeCloseTo(0, 6);
        expect(r.dailyAllowance).toBeCloseTo(300 / 10, 6);
    });

    test('an UNPAID bill due today is still reserved (no posted charge = nothing settled)', () => {
        const r = deriveSafeToSpend({ profile: stretch, transactions: [], totalLocked: 0, walletBalance: 400,
            now: new Date('2026-10-26T12:00:00Z'), subscriptions: rent('2026-10-26') });
        expect(r.upcomingBillsReserve).toBeCloseTo(100, 6);
    });

    test('a purchase at the same merchant that is not the bill (wrong day) does not release the reserve', () => {
        const r = deriveSafeToSpend({ profile: stretch, totalLocked: 0, walletBalance: 380,
            transactions: [{ amount: -20, merchant: 'Rent', category: 'Bills', created_at: '2026-10-21T09:00:00Z' }],
            now: new Date('2026-10-21T12:00:00Z'), subscriptions: rent('2026-10-26') });
        expect(r.upcomingBillsReserve).toBeCloseTo(100, 6);
    });

    test('budget mode, same handoff window: the posted bill is not also reserved', () => {
        const monthly: SafeToSpendProfile = { pay_frequency: 'monthly', base_pay_day: 1, monthly_income: 1000, monthly_budget: 600 } as SafeToSpendProfile;
        const subs = rent('2026-10-26');
        const before = deriveSafeToSpend({ profile: monthly, transactions: [], totalLocked: 0, walletBalance: 600,
            now: new Date('2026-10-26T07:00:00Z'), subscriptions: subs });
        const after = deriveSafeToSpend({ profile: monthly, transactions: payment, totalLocked: 0, walletBalance: 500,
            now: new Date('2026-10-26T12:00:00Z'), subscriptions: subs });
        expect(before.upcomingBillsReserve).toBeCloseTo(100, 6);
        expect(after.upcomingBillsReserve).toBeCloseTo(0, 6);
        // The bill moved from "reserved" to "spent before today": the allowance does not drop by it twice.
        expect(after.dailyAllowance).toBeCloseTo(before.dailyAllowance, 6);
    });
});

describe('A17/A18 offline queue under the pilot', () => {
    const USER = 'user-1';
    const row = (localId: string, extra: Partial<OfflineTransaction> = {}): OfflineTransaction => ({
        localId, user_id: USER, amount: -12, merchant: 'Cafe', category: 'Food', type: 'expense',
        created_at: '2026-10-29T10:00:00.000Z', queued_at: '2026-10-29T10:00:00.000Z', ...extra,
    });
    const ACCESS_REQUIRED = { error: { code: 'PT402', message: 'access_required' } };

    /** Insert refuses with PT402 until the key is bound to an admission (like the database trigger). */
    function pilotServer(opts: { admissionOpen: boolean }) {
        const bound = new Set<string>();
        const inserted: string[] = [];
        const rpc = jest.fn((fn: string, args: Record<string, unknown>) => {
            if (fn === 'register_admitted_writes') {
                const ids = args.p_external_ids as string[];
                if (!opts.admissionOpen) return Promise.resolve({ data: { status: 'expired', admitted: [], refused: ids }, error: null });
                ids.forEach(i => bound.add(i));
                return Promise.resolve({ data: { status: 'ok', admitted: ids, refused: [] }, error: null });
            }
            return Promise.resolve({ data: null, error: null });
        });
        const client = {
            auth: { getUser: () => Promise.resolve({ data: { user: { id: USER } } }) },
            from: () => ({
                insert: (payload: Record<string, unknown>) => {
                    const key = String(payload.external_id);
                    if (!bound.has(key)) return Promise.resolve(ACCESS_REQUIRED);
                    if (inserted.includes(key)) return Promise.resolve({ error: { code: '23505', message: 'duplicate key value violates unique constraint "idx_transactions_user_external_id"' } });
                    inserted.push(key);
                    return Promise.resolve({ error: null });
                },
            }),
            rpc,
        };
        return { client, rpc, inserted, bound };
    }

    beforeEach(() => { for (const k of Object.keys(asyncStore)) delete asyncStore[k]; });

    test('a row created under the free-week lease completes exactly once after the end', async () => {
        await enqueue(row('a', { access_admission_id: 'lease-1' }), { silent: true });
        const srv = pilotServer({ admissionOpen: true });
        const res = await flushQueue(srv.client, undefined, { ignoreBackoff: true });
        expect(res.synced).toBe(1);
        expect(srv.inserted).toEqual([txnExternalIdForLocalId('a')]);
        expect(srv.rpc).toHaveBeenCalledWith('register_admitted_writes', { p_admission: 'lease-1', p_external_ids: [txnExternalIdForLocalId('a')] });
        expect(await getQueue()).toHaveLength(0);
    });

    test('a refused row with no open admission is KEPT, not parked or dropped, and skipped by ordinary flushes', async () => {
        await enqueue(row('b'), { silent: true });
        const srv = pilotServer({ admissionOpen: false });
        await flushQueue(srv.client, undefined, { ignoreBackoff: true });
        const q = await getQueue();
        expect(q).toHaveLength(1);
        expect(q[0].access_blocked_at).toBeTruthy();
        expect(q[0].attempts ?? 0).toBe(0); // no retry budget burned
        expect(await countAccessBlocked(USER)).toBe(1);
        const calls = srv.rpc.mock.calls.length;
        await flushQueue(srv.client, undefined, { ignoreBackoff: true });
        expect(srv.rpc.mock.calls.length).toBe(calls); // not retried
    });

    test('when access returns, kept rows go up on the access flush', async () => {
        await enqueue(row('c'), { silent: true });
        await flushQueue(pilotServer({ admissionOpen: false }).client, undefined, { ignoreBackoff: true });
        // Subscribed now: the server accepts the insert without an admission.
        const accepting = {
            auth: { getUser: () => Promise.resolve({ data: { user: { id: USER } } }) },
            from: () => ({ insert: () => Promise.resolve({ error: null }) }),
            rpc: jest.fn(() => Promise.resolve({ error: null })),
        };
        const res = await flushQueue(accepting, undefined, { retryAccessBlocked: true, ignoreBackoff: true });
        expect(res.synced).toBe(1);
        expect(await getQueue()).toHaveLength(0);
    });
});
