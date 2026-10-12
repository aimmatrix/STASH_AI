/**
 * Quick Expense online save is write-ahead (components/QuickExpenseModal.tsx):
 * the expense is in the offline queue BEFORE "Saved" shows, the insert runs in the
 * background, and the row leaves the queue only once the server has it.
 *
 * Unlike quickExpenseModal.test.tsx these tests run the REAL offline queue (over
 * the AsyncStorage mock), the REAL single-flight guard and the REAL idempotency
 * helpers against a small fake server that enforces the unique external_id index.
 * What they pin is the user outcome: how many rows exist, and what is still queued.
 */
import React from 'react';
import { Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QuickExpenseModal } from '../components/QuickExpenseModal';
import { __resetExpenseJourneysForTests } from '../lib/expenseJourney';
import { flushQueue, getQueue } from '../lib/offlineQueue';
import { setQuickExpensePrefill } from '../lib/quickExpensePrefill';
import { fetchRecentMerchants } from '../lib/recentMerchants';
import { resetPolicyViolations } from '../lib/analyticsPolicy';

const mockPush = jest.fn();
const mockOpenGlobalPaywall = jest.fn((_key?: string) => true);
const mockOpenPaywall = jest.fn();
const mockScanRefresh = jest.fn(async () => {});
const mockScanAccess = { loading: false, isPro: true, freeLeft: null as number | null, canScan: true };
const mockCachedAllowance: { remaining: number; cap: number; fetchedAt: string } | null = null;
const mockReadCachedAllowance = jest.fn(async (_userId: string) => mockCachedAllowance);
let mockUuidN = 0;

jest.mock('react-native-get-random-values', () => ({}));
// Real uuids, so each open gets a live expense journey (lib/expenseJourney.ts).
jest.mock('expo-crypto', () => ({ randomUUID: () => jest.requireActual('crypto').randomUUID() }));
jest.mock('expo-haptics', () => ({
    selectionAsync: jest.fn(() => Promise.resolve()),
    notificationAsync: jest.fn(() => Promise.resolve()),
    NotificationFeedbackType: { Success: 'success' },
}));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/TextInput', () => ({ TextInput: jest.requireActual('react-native').TextInput }));
jest.mock('../components/FeatureNudgeCard', () => ({ FeatureNudgeCard: () => null }));
jest.mock('../components/animations/ReceiptScanBeam', () => ({ ReceiptScanBeam: () => null }));
jest.mock('../hooks/useReceiptExpense', () => {
    const receipt = { status: 'idle', runId: 0, run: jest.fn(), reset: jest.fn() };
    return { useReceiptExpense: () => receipt };
});
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1', created_at: '2026-01-01T00:00:00Z' } }) }));
jest.mock('../context/ProStatusContext', () => ({
    openGlobalPaywall: (key?: string) => mockOpenGlobalPaywall(key),
    useProStatus: () => ({ openPaywall: (key?: string) => mockOpenPaywall(key) }),
}));
jest.mock('../hooks/useScanAccess', () => ({ useScanAccess: () => ({ ...mockScanAccess, refresh: mockScanRefresh }) }));
jest.mock('../lib/scanAllowance', () => ({ readCachedScanAllowance: (userId: string) => mockReadCachedAllowance(userId) }));
jest.mock('../context/CurrencyContext', () => ({ useCurrency: () => ({ currencySymbol: '£', currencyCode: 'GBP' }) }));
let mockIsOnline = true;
jest.mock('../context/NetworkContext', () => ({ useNetwork: () => ({ isOnline: mockIsOnline, refreshPendingCount: jest.fn() }) }));
jest.mock('../hooks/useFeatureNudge', () => ({ useFeatureNudge: () => ({ visible: false, markActed: jest.fn(), dismiss: jest.fn() }) }));
jest.mock('../lib/accountOptions', () => ({ fetchBankAccountOptions: jest.fn(async () => []), accountDisplayLabel: (a: { name: string }) => a.name }));
jest.mock('../lib/featureNudges', () => ({ NUDGE_KEYS: { scanScreenshots: 'scan' } }));
jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../lib/notificationService', () => ({ cancelDailyCheckInReminder: jest.fn(async () => {}) }));
jest.mock('../lib/loggingReminder', () => ({ cancelTodaysLoggingReminder: jest.fn(async () => {}) }));
jest.mock('../lib/subscriptionDetector', () => ({ confirmSubscription: jest.fn(async () => true) }));
jest.mock('../lib/subscriptionBilling', () => ({ advanceSubscriptionIfMatch: jest.fn(async () => {}) }));
jest.mock('../lib/solonTrigger', () => ({ evaluateTransactionForSolon: jest.fn(async () => {}) }));
jest.mock('../lib/cache/persistentCache', () => ({ invalidate: jest.fn(async () => {}), buildKey: (...p: string[]) => p.join(':') }));

jest.mock('../hooks/useProOffer', () => ({ useProOffer: () => null }));
jest.mock('react-native-safe-area-context', () => ({
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../lib/loggingStreak', () => ({ bumpLoggingStreak: jest.fn(async () => {}) }));
jest.mock('../lib/referral', () => ({ claimReferrerRewardOnce: jest.fn(async () => {}) }));
jest.mock('../lib/reviewMoments', () => ({ noteExpenseLoggedForReview: jest.fn() }));
jest.mock('../lib/roundupSweep', () => ({ maybeSweepRoundup: jest.fn(async () => {}) }));
jest.mock('../lib/walletName', () => ({ getWalletDisplayName: () => 'Wallet', useWalletDisplayName: () => null }));
jest.mock('../lib/merchantCategoryCache', () => ({ getCachedCategory: jest.fn(async () => null), cacheCategory: jest.fn(async () => {}) }));
jest.mock('../lib/recentMerchants', () => {
    const actual = jest.requireActual('../lib/recentMerchants');
    return {
        ...actual,
        fetchRecentMerchants: jest.fn(async () => []),
        rememberRecentMerchant: jest.fn(() => []),
    };
});

jest.mock('uuid', () => ({ v4: () => `op-${++mockUuidN}` }));
jest.mock('@react-native-community/netinfo', () => ({ __esModule: true, default: { addEventListener: jest.fn(), fetch: jest.fn() } }));
jest.mock('../lib/posthog', () => ({ posthog: { capture: jest.fn() } }));
jest.mock('../lib/analytics', () => ({
    Analytics: {
        transactionLogged: jest.fn(),
        quickExpenseRecentChipTapped: jest.fn(),
        quickExpenseCategorySuggested: jest.fn(),
        logSheetScanTapped: jest.fn(),
        scanUpsellTapped: jest.fn(),
        logSheetOpened: jest.fn(),
        proGateViewed: jest.fn(),
    },
    track: jest.fn(),
    markActivatedOnce: jest.fn(async () => {}),
}));
jest.mock('../modules/expense-dictation', () => ({ ExpenseDictation: null }));


const USER = 'u1';
const EXTERNAL_ID = 'local:op-1';
const DUPLICATE_ERROR = {
    code: '23505',
    message: 'duplicate key value violates unique constraint "idx_transactions_user_external_id"',
};

/** A fake server: the unique (user_id, external_id) index, the wallet, and knobs to break it. */
const server = {
    rows: new Map<string, Record<string, unknown>>(),
    /** Every insert the MODAL sent (the select().single() form), including ones still pending. */
    liveInserts: 0,
    /** Every insert the FLUSH sent (the bare awaited form). */
    flushInserts: 0,
    walletDeltas: [] as number[],
    insertError: null as null | { code?: string; message: string },
    rpcError: null as null | { message: string },
    /** The modal's insert waits on this before answering (never resolves = the app is killed). */
    gate: null as null | Promise<void>,
    /** Runs when the modal's insert reaches the server, before it answers. */
    onLiveInsert: null as null | (() => Promise<void>),
};
const resetServer = () => {
    server.rows.clear();
    server.liveInserts = 0;
    server.flushInserts = 0;
    server.walletDeltas = [];
    server.insertError = null;
    server.rpcError = null;
    server.gate = null;
    server.onLiveInsert = null;
};

function answerInsert(payload: Record<string, unknown>) {
    if (server.insertError) return { data: null, error: server.insertError };
    const key = String(payload.external_id);
    if (server.rows.has(key)) return { data: null, error: DUPLICATE_ERROR };
    const id = `row-${server.rows.size + 1}`;
    server.rows.set(key, { ...payload, id });
    return { data: { id }, error: null };
}

/** supabase.from('transactions'): the modal reads .select().single(); the flush awaits the insert directly. */
function makeSupabase() {
    return {
        auth: { getUser: async () => ({ data: { user: { id: USER } } }) },
        from: jest.fn(() => ({
            insert: (payload: Record<string, unknown>) => ({
                select: () => ({
                    single: async () => {
                        server.liveInserts += 1;
                        await server.onLiveInsert?.();
                        if (server.gate) await server.gate;
                        return answerInsert(payload);
                    },
                }),
                then: (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) => {
                    server.flushInserts += 1;
                    return Promise.resolve({ error: answerInsert(payload).error }).then(resolve, reject);
                },
            }),
            delete: () => {
                let rowId = '';
                const chain = {
                    eq: (column: string, value: string) => {
                        if (column === 'id') rowId = value;
                        if (column !== 'user_id') return chain;
                        for (const [key, row] of server.rows) if (row.id === rowId) server.rows.delete(key);
                        return Promise.resolve({ error: null });
                    },
                };
                return chain;
            },
        })),
        rpc: jest.fn(async (name: string, args: { p_delta?: number }) => {
            if (server.rpcError) return { error: server.rpcError };
            if (name === 'adjust_wallet_balance') server.walletDeltas.push(Number(args.p_delta));
            return { error: null };
        }),
    };
}

const RECENTS = [{ merchant: 'Costa Coffee', category: 'Food', amount: 2.9 }];
const { track } = jest.requireMock('../lib/analytics') as { track: jest.Mock };
const { supabase } = jest.requireMock('../lib/supabase') as { supabase: Record<string, unknown> };
let alertSpy: jest.SpyInstance;
let onClose: jest.Mock;

const queuedIds = async () => (await getQueue()).map((row) => row.localId);
const resolvedEvents = () => track.mock.calls.filter(([name]) => name === 'offline_record_resolved').map(([, props]) => props);

beforeEach(async () => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockUuidN = 0;
    resetServer();
    await AsyncStorage.clear();
    __resetExpenseJourneysForTests();
    resetPolicyViolations();
    setQuickExpensePrefill(null);
    (fetchRecentMerchants as jest.Mock).mockResolvedValue(RECENTS);
    Object.assign(supabase, makeSupabase());
    alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    onClose = jest.fn();
});

afterEach(() => {
    alertSpy.mockRestore();
    for (const key of ['from', 'rpc', 'auth']) delete supabase[key];
    jest.useRealTimers();
});

async function openAndFill() {
    render(<QuickExpenseModal visible onClose={onClose} />);
    await screen.findByText('Costa Coffee');
    const amount = screen.UNSAFE_getAllByType(require('react-native').TextInput).find((i) => i.props.keyboardType === 'decimal-pad')!;
    fireEvent.changeText(amount, '4.50');
    const name = screen.UNSAFE_getAllByType(require('react-native').TextInput).find((i) => i.props.keyboardType !== 'decimal-pad')!;
    fireEvent.changeText(name, 'Greggs');
}
const saveButton = () => screen.getByRole('button', { name: 'Save expense' });
const pressSave = async () => {
    await act(async () => { fireEvent.press(saveButton()); });
    await act(async () => { jest.advanceTimersByTime(5000); });
};

describe('Quick Expense online save is write-ahead', () => {
    it('server insert succeeds: the row is queued BEFORE the insert, then dequeued, and there is exactly one row', async () => {
        let queueWhenInsertArrived: string[] = [];
        server.onLiveInsert = async () => { queueWhenInsertArrived = await queuedIds(); };
        await openAndFill();
        await pressSave();
        await waitFor(() => expect(server.rows.size).toBe(1));
        await waitFor(async () => expect(await queuedIds()).toEqual([]));

        expect(queueWhenInsertArrived).toEqual(['op-1']);
        expect(server.liveInserts).toBe(1);
        expect(server.rows.get(EXTERNAL_ID)).toMatchObject({ user_id: USER, amount: -4.5, merchant: 'Greggs', external_id: EXTERNAL_ID });
        expect(server.walletDeltas).toEqual([-4.5]);
        expect(alertSpy).not.toHaveBeenCalled();
        expect(onClose).toHaveBeenCalled();
    });

    it('success keeps the journey server_confirmed and sends no offline_record_resolved (nothing to double count)', async () => {
        await openAndFill();
        await pressSave();
        await waitFor(async () => expect(await queuedIds()).toEqual([]));
        await waitFor(() => expect(track.mock.calls.some(([name]) => name === 'expense_journey_ended')).toBe(true));

        const ended = track.mock.calls.filter(([name]) => name === 'expense_journey_ended').pop()![1];
        expect(ended).toMatchObject({ outcome: 'saved', persistence: 'server_confirmed', items_queued: 0 });
        expect(resolvedEvents()).toEqual([]);
    });

    it('the write-ahead row carries the same item shape as the offline path, with the new origin', async () => {
        server.gate = new Promise<void>(() => {});
        await openAndFill();
        await pressSave();
        await waitFor(async () => expect(await queuedIds()).toEqual(['op-1']));

        const [row] = await getQueue();
        expect(row).toMatchObject({
            localId: 'op-1', user_id: USER, amount: -4.5, merchant: 'Greggs', category: 'Food', type: 'expense',
            analytics: { origin: 'qe_write_ahead', input_method: 'typed' },
        });
        expect(typeof row.created_at).toBe('string');
        expect(typeof row.queued_at).toBe('string');
    });

    it('insert fails with a transient error: the row stays queued and the user is told NOT to add it again', async () => {
        server.insertError = { code: 'XX000', message: 'internal error' };
        await openAndFill();
        await pressSave();
        await waitFor(() => expect(alertSpy).toHaveBeenCalled());

        expect(alertSpy).toHaveBeenCalledWith(
            'Saved on your phone',
            'Greggs will finish saving when the connection is back. No need to add it again.',
        );
        expect(alertSpy.mock.calls.flat().join(' ')).not.toMatch(/retry/i);
        expect(await queuedIds()).toEqual(['op-1']);
        expect(server.rows.size).toBe(0);
        expect(server.walletDeltas).toEqual([]);

        // The existing flush completes it later: one row, one debit, queue empty.
        server.insertError = null;
        const result = await flushQueue(supabase, undefined, { ignoreBackoff: true, trigger: 'banner_retry' });
        expect(result).toMatchObject({ synced: 1, failed: 0 });
        expect(server.rows.size).toBe(1);
        expect(server.walletDeltas).toEqual([-4.5]);
        expect(await queuedIds()).toEqual([]);
    });

    it('a permanent refusal takes the queued copy off and asks for a retry (nothing to sync, no duplicate later)', async () => {
        server.insertError = { code: '23514', message: 'check constraint' };
        await openAndFill();
        await pressSave();
        await waitFor(() => expect(alertSpy).toHaveBeenCalled());

        expect(alertSpy).toHaveBeenCalledWith(
            "Couldn't save expense",
            expect.stringMatching(/^Greggs \(£4\.50?\) failed to save\. Tap Quick Expense to retry\.$/),
        );
        expect(await queuedIds()).toEqual([]);
    });

    it('a failed dequeue after a successful save cannot debit twice: the replay only dequeues', async () => {
        const offlineQueue = require('../lib/offlineQueue');
        const spy = jest.spyOn(offlineQueue, 'dequeue').mockRejectedValueOnce(new Error('disk full'));
        await openAndFill();
        await pressSave();
        await waitFor(() => expect(server.rows.size).toBe(1));
        await waitFor(() => expect(spy).toHaveBeenCalled());
        spy.mockRestore();
        expect(await queuedIds()).toEqual(['op-1']);
        const [row] = await getQueue();
        expect(row.skipWalletAdjust).toBe(true);

        const result = await flushQueue(supabase, undefined, { ignoreBackoff: true, trigger: 'banner_retry' });
        expect(result).toMatchObject({ synced: 1, failed: 0 });
        expect(server.rows.size).toBe(1);
        expect(server.walletDeltas).toEqual([-4.5]);
        expect(await queuedIds()).toEqual([]);
    });

    it('a network failure on a wallet expense stays queued silently (no alert), as the old fallback did', async () => {
        server.insertError = { message: 'Network request failed' };
        await openAndFill();
        await pressSave();
        await waitFor(() => expect(track.mock.calls.some(([name]) => name === 'expense_journey_ended')).toBe(true));

        expect(alertSpy).not.toHaveBeenCalled();
        expect(await queuedIds()).toEqual(['op-1']);
        const ended = track.mock.calls.filter(([name]) => name === 'expense_journey_ended').pop()![1];
        expect(ended).toMatchObject({ outcome: 'saved', persistence: 'local_queued', net_fallback: true });
    });

    it('simulated kill after "Saved": the row is still queued, the sheet is closed, and the next launch completes it once', async () => {
        server.gate = new Promise<void>(() => {}); // the insert never answers: the process dies here
        await openAndFill();
        await pressSave();
        await waitFor(() => expect(onClose).toHaveBeenCalled()); // "Saved" showed and the sheet closed

        expect(await queuedIds()).toEqual(['op-1']);
        expect(server.rows.size).toBe(0);

        // A new process: module state (the live-save hold) is gone, AsyncStorage survives.
        let relaunchedTrack!: jest.Mock;
        let relaunched!: typeof import('../lib/offlineQueue');
        jest.isolateModules(() => {
            jest.doMock('@react-native-async-storage/async-storage', () => AsyncStorage);
            relaunched = require('../lib/offlineQueue');
            relaunchedTrack = (require('../lib/analytics') as { track: jest.Mock }).track;
        });
        const result = await relaunched.flushQueue(supabase, undefined, { trigger: 'netinfo' });

        expect(result).toMatchObject({ synced: 1, failed: 0, parked: 0 });
        expect(server.flushInserts).toBe(1);
        expect(server.rows.size).toBe(1);
        expect(server.rows.get(EXTERNAL_ID)).toMatchObject({ amount: -4.5, merchant: 'Greggs' });
        expect(server.walletDeltas).toEqual([-4.5]);
        expect(await queuedIds()).toEqual([]);
        // The measurement layer sees the recovery once, tied to the journey by qk/journey_id.
        const resolved = relaunchedTrack.mock.calls.filter(([name]) => name === 'offline_record_resolved');
        expect(resolved).toHaveLength(1);
        expect(resolved[0][1]).toMatchObject({ origin: 'qe_write_ahead', resolution: 'synced', record_kind: 'expense', trigger: 'netinfo' });
        jest.dontMock('@react-native-async-storage/async-storage');
    });

    it('simulated kill AFTER the insert landed (response lost): the next launch finds it already on the server, one row', async () => {
        server.gate = new Promise<void>(() => {});
        await openAndFill();
        await pressSave();
        await waitFor(() => expect(onClose).toHaveBeenCalled());
        // The insert actually committed on the server; the app died before hearing back.
        server.rows.set(EXTERNAL_ID, { id: 'row-1', external_id: EXTERNAL_ID, amount: -4.5 });

        let relaunched!: typeof import('../lib/offlineQueue');
        jest.isolateModules(() => {
            jest.doMock('@react-native-async-storage/async-storage', () => AsyncStorage);
            relaunched = require('../lib/offlineQueue');
        });
        const result = await relaunched.flushQueue(supabase, undefined, { trigger: 'netinfo' });

        expect(result).toMatchObject({ synced: 1, failed: 0, parked: 0 });
        expect(server.rows.size).toBe(1);
        expect(await queuedIds()).toEqual([]);
        jest.dontMock('@react-native-async-storage/async-storage');
    });

    it('a flush that runs while the live insert is still in flight leaves the row alone: no second insert, one debit', async () => {
        let release!: () => void;
        server.gate = new Promise<void>((resolve) => { release = resolve; });
        await openAndFill();
        await pressSave();
        await waitFor(async () => expect(await queuedIds()).toEqual(['op-1']));
        expect(server.liveInserts).toBe(1);

        const during = await flushQueue(supabase, undefined, { ignoreBackoff: true, trigger: 'netinfo' });
        expect(during).toMatchObject({ synced: 0, failed: 0, parked: 0 });
        expect(server.flushInserts).toBe(0);

        await act(async () => { release(); });
        await waitFor(async () => expect(await queuedIds()).toEqual([]));
        expect(server.rows.size).toBe(1);
        expect(server.walletDeltas).toEqual([-4.5]);
        expect(resolvedEvents()).toEqual([]);
    });

    it('double tap on Save: one queued row, one insert, one row, one debit', async () => {
        let queueWhenInsertArrived: string[] = [];
        server.onLiveInsert = async () => { queueWhenInsertArrived = await queuedIds(); };
        await openAndFill();
        await act(async () => {
            fireEvent.press(saveButton());
            fireEvent.press(saveButton());
        });
        await act(async () => { jest.advanceTimersByTime(5000); });
        await waitFor(() => expect(server.rows.size).toBe(1));
        await waitFor(async () => expect(await queuedIds()).toEqual([]));

        expect(queueWhenInsertArrived).toEqual(['op-1']);
        expect(server.liveInserts).toBe(1);
        expect(server.walletDeltas).toEqual([-4.5]);
        expect(mockUuidN).toBe(1);
    });

    it('a lost-response 23505 from the server means "already on server": dequeued, no second debit, no alert', async () => {
        server.insertError = DUPLICATE_ERROR;
        await openAndFill();
        await pressSave();
        await waitFor(async () => expect(await queuedIds()).toEqual([]));

        expect(alertSpy).not.toHaveBeenCalled();
        expect(server.walletDeltas).toEqual([]);
    });

    it('a failed balance debit rolls the row back and does not leave a copy to resurrect it', async () => {
        server.rpcError = { message: 'debit failed' };
        await openAndFill();
        await pressSave();
        await waitFor(() => expect(alertSpy).toHaveBeenCalled());

        expect(alertSpy).toHaveBeenCalledWith("Couldn't save expense", 'Saving Greggs failed. Tap Quick Expense to retry.');
        expect(server.rows.size).toBe(0);
        expect(await queuedIds()).toEqual([]);
    });

    it('when the local write fails the save carries on as before write-ahead (the server still gets it)', async () => {
        const setItem = AsyncStorage.setItem as jest.Mock;
        const real = setItem.getMockImplementation();
        let refused = false;
        // Only the queue's own write fails (the journey store writes to AsyncStorage too).
        setItem.mockImplementation(async (key: string, value: string) => {
            if (key === '@stashai_offline_queue' && !refused) {
                refused = true;
                throw new Error('disk full');
            }
            return real?.(key, value);
        });
        let queueWhenInsertArrived: string[] | null = null;
        server.onLiveInsert = async () => { queueWhenInsertArrived = await queuedIds(); };
        try {
            await openAndFill();
            await pressSave();
            await waitFor(() => expect(server.rows.size).toBe(1));
            expect(refused).toBe(true);
            expect(queueWhenInsertArrived).toEqual([]); // nothing was durable ahead of it this time
            expect(server.walletDeltas).toEqual([-4.5]);
            expect(alertSpy).not.toHaveBeenCalled();
            expect(await queuedIds()).toEqual([]);
        } finally {
            setItem.mockImplementation(real);
        }
    });
});
