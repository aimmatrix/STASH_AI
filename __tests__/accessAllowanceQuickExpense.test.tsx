/**
 * __tests__/accessAllowanceQuickExpense.test.tsx
 *
 * Quick Expense for an expired member on the free weekly allowance (DECISIONS D26), with the REAL offline queue and
 * a small fake server, like quickExpenseDurableSave.test.tsx:
 *   - the form: one quiet line above the amount ("3 of 5 free expenses left this week"), the scan / receipt / speak
 *     cards stay but are locked (a lock, "needs Stash Pro", a tap opens the membership screen), "Split this with others"
 *     is gone, and nothing else on the form moves;
 *   - the allowance off (an older server, switch off, not expired): the form is exactly as it was;
 *   - Save asks the 'manualExpense' door; a refused door saves nothing;
 *   - a saved free expense is counted once, and the toast event carries how many are left;
 *   - a server refusal with the hint allowance_used keeps the row on the phone, says when the free ones come back, and
 *     hands the reason to the membership screen; the plain refusal keeps its old words;
 *   - a free expense is TAGGED in the offline queue (allowance_save), offline and as the write-ahead copy of an online
 *     save, so the free count (server's number minus the tagged rows waiting) already agrees for the next Save and after
 *     a restart; a save that is not on the allowance is never tagged;
 *   - a row taken back after the insert (the balance step failed) reads the count again, past a read already under way,
 *     because the server gives the slot back for a delete within 10 minutes.
 */
process.env.TZ = 'Europe/London';

import React from 'react';
import { Alert, DeviceEventEmitter, TextInput as RNTextInput } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QuickExpenseModal } from '../components/QuickExpenseModal';
import { EXPENSE_LOGGED_EVENT, type ExpenseLoggedEvent } from '../lib/expenseLoggedEvents';
import { __resetExpenseJourneysForTests } from '../lib/expenseJourney';
import { countQueuedAllowanceUses, getQueue } from '../lib/offlineQueue';
import { OFFLINE_QUEUE_CHANGED_EVENT } from '../lib/offlineEvents';
import { setQuickExpensePrefill } from '../lib/quickExpensePrefill';
import { fetchRecentMerchants } from '../lib/recentMerchants';
import { resetPolicyViolations } from '../lib/analyticsPolicy';

const mockPush = jest.fn();
const mockScanRefresh = jest.fn(async () => {});
let mockUuidN = 0;

jest.mock('react-native-get-random-values', () => ({}));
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
    openGlobalPaywall: () => true,
    useProStatus: () => ({ openPaywall: jest.fn() }),
}));
// An expired member: no Pro, no free scan left.
jest.mock('../hooks/useScanAccess', () => ({
    useScanAccess: () => ({ loading: false, isPro: false, freeLeft: 0, canScan: false, refresh: mockScanRefresh }),
}));
jest.mock('../lib/scanAllowance', () => ({ readCachedScanAllowance: async () => null }));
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
    return { ...actual, fetchRecentMerchants: jest.fn(async () => []), rememberRecentMerchant: jest.fn(() => []) };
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
jest.mock('../modules/expense-dictation', () => ({ ExpenseDictation: {} }));

// The access context this sheet reads. The real provider has its own tests (accessAllowanceProvider.test.tsx).
const MONDAY = Date.parse('2026-10-26T00:00:00Z');
type MockAccess = {
    phase: string;
    state: { enforcementEnabled: boolean } | null;
    grant: { startedAt: number } | null;
    expiredAllowance: { enabled: boolean; perWeek: number; applies: boolean; usedThisWeek: number; remaining: number; resetsAt: number } | null;
    requireAccess: jest.Mock;
    noteAllowanceUsed: jest.Mock;
    handleServerRefusal: jest.Mock;
    refresh: jest.Mock;
    refreshAfterChange: jest.Mock;
};
let mockAccess: MockAccess;
const expiredWith = (over: Partial<NonNullable<MockAccess['expiredAllowance']>> | null): MockAccess => ({
    phase: 'expired',
    state: { enforcementEnabled: true },
    grant: { startedAt: Date.parse('2026-10-09T09:00:00Z') },
    expiredAllowance: over === null ? null : { enabled: true, perWeek: 5, applies: true, usedThisWeek: 2, remaining: 3, resetsAt: MONDAY, ...over },
    requireAccess: jest.fn(() => true),
    noteAllowanceUsed: jest.fn(() => 2),
    handleServerRefusal: jest.fn(),
    refresh: jest.fn(async () => {}),
    refreshAfterChange: jest.fn(async () => {}),
});
jest.mock('../context/accessValue', () => ({ useAccess: () => mockAccess }));

const USER = 'u1';
const server = {
    rows: new Map<string, Record<string, unknown>>(),
    /** The persisted queue as it stood when the live insert reached the server (the write-ahead copy). */
    queueAtInsert: [] as Awaited<ReturnType<typeof getQueue>>,
    liveInserts: 0,
    walletDeltas: [] as number[],
    insertError: null as null | { code?: string; message: string; hint?: string; details?: string },
    /** Runs when the live insert reaches the server (before it answers). */
    onInsert: null as null | (() => Promise<void>),
    rpcError: null as null | { message: string },
};
const resetServer = () => {
    server.rows.clear();
    server.queueAtInsert = [];
    server.liveInserts = 0;
    server.walletDeltas = [];
    server.insertError = null;
    server.onInsert = null;
    server.rpcError = null;
};
function makeSupabase() {
    return {
        auth: { getUser: async () => ({ data: { user: { id: USER } } }) },
        from: jest.fn(() => ({
            insert: (payload: Record<string, unknown>) => ({
                select: () => ({
                    single: async () => {
                        server.liveInserts += 1;
                        server.queueAtInsert = await getQueue();
                        await server.onInsert?.();
                        if (server.insertError) return { data: null, error: server.insertError };
                        const id = `row-${server.rows.size + 1}`;
                        server.rows.set(String(payload.external_id), { ...payload, id });
                        return { data: { id }, error: null };
                    },
                }),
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

const { supabase } = jest.requireMock('../lib/supabase') as { supabase: Record<string, unknown> };
let alertSpy: jest.SpyInstance;
let logged: ExpenseLoggedEvent[];
let loggedSub: { remove: () => void };

beforeEach(async () => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockUuidN = 0;
    mockIsOnline = true;
    resetServer();
    await AsyncStorage.clear();
    __resetExpenseJourneysForTests();
    resetPolicyViolations();
    setQuickExpensePrefill(null);
    (fetchRecentMerchants as jest.Mock).mockResolvedValue([{ merchant: 'Costa Coffee', category: 'Food', amount: 2.9 }]);
    Object.assign(supabase, makeSupabase());
    alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mockAccess = expiredWith({});
    logged = [];
    loggedSub = DeviceEventEmitter.addListener(EXPENSE_LOGGED_EVENT, (e: ExpenseLoggedEvent) => logged.push(e));
});

afterEach(() => {
    loggedSub.remove();
    alertSpy.mockRestore();
    for (const key of ['from', 'rpc', 'auth']) delete supabase[key];
    jest.useRealTimers();
});

const open = async () => {
    render(<QuickExpenseModal visible onClose={jest.fn()} />);
    await screen.findByText('Costa Coffee');
};
const fill = () => {
    const inputs = screen.UNSAFE_getAllByType(RNTextInput);
    fireEvent.changeText(inputs.find((i) => i.props.keyboardType === 'decimal-pad')!, '4.50');
    fireEvent.changeText(inputs.find((i) => i.props.keyboardType !== 'decimal-pad')!, 'Greggs');
};
const pressSave = async () => {
    await act(async () => { fireEvent.press(screen.getByRole('button', { name: /^Save expense( offline)?$/ })); });
    await act(async () => { jest.advanceTimersByTime(5000); });
};
const queuedIds = async () => (await getQueue()).map((row) => row.localId);

describe('the form with the allowance on', () => {
    it('says how many free expenses are left, once, above the amount', async () => {
        await open();
        expect(screen.getByTestId('expense-allowance-line').props.children).toBe('3 of 5 free expenses left this week');
    });

    it('the last one reads in the singular for a weekly number of 1, and used up says when they come back', async () => {
        mockAccess = expiredWith({ perWeek: 1, remaining: 1, usedThisWeek: 0 });
        const view = render(<QuickExpenseModal visible onClose={jest.fn()} />);
        await act(async () => {});
        expect(screen.getByTestId('expense-allowance-line').props.children).toBe('1 free expense left this week');
        mockAccess = expiredWith({ remaining: 0, usedThisWeek: 5 });
        view.rerender(<QuickExpenseModal visible onClose={jest.fn()} />);
        expect(screen.getByTestId('expense-allowance-line').props.children).toBe("You've used this week's free expenses. More on Monday.");
    });

    it('no row of locked cards: one quiet "Scan or speak it with Pro" link, which opens the membership screen instead of starting anything', async () => {
        await open();
        expect(screen.queryByText('Scan transactions')).toBeNull();
        expect(screen.queryByText('Scan receipt')).toBeNull();
        expect(screen.queryByText('Speak it')).toBeNull();
        mockAccess.requireAccess.mockClear();
        fireEvent.press(screen.getByTestId('expense-locked-link'));
        expect(mockAccess.requireAccess).toHaveBeenCalledWith('premium', 'quick_expense_scan');
        expect(mockPush).not.toHaveBeenCalled();
        const { useReceiptExpense } = jest.requireMock('../hooks/useReceiptExpense');
        expect(useReceiptExpense().run).not.toHaveBeenCalled();
    });

    it('draws a dot per free expense this week', async () => {
        await open();
        const dots = screen.getByTestId('expense-allowance-dots', { includeHiddenElements: true });
        expect(dots.props.children).toHaveLength(5);
    });

    it('"Split this with others" is not offered, and the quiet "Screenshot it with Pro" link is not needed', async () => {
        await open();
        expect(screen.queryByLabelText('Split this with others')).toBeNull();
        expect(screen.queryByText('Tired of typing? Screenshot it with Pro')).toBeNull();
        // The rest of the form is as it was: category and day rows, one Save button.
        expect(screen.getByLabelText('Change category')).toBeTruthy();
        expect(screen.getByLabelText('Change day')).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Save expense' })).toBeTruthy();
    });

    it('opening the sheet reads the count fresh while online, and not offline', async () => {
        await open();
        expect(mockAccess.refresh).toHaveBeenCalledTimes(1);
        mockAccess = expiredWith({});
        mockIsOnline = false;
        await open();
        expect(mockAccess.refresh).not.toHaveBeenCalled();
    });
});

describe('the form with the allowance off is exactly as it was', () => {
    const offStates: [string, () => MockAccess][] = [
        ['an older server (no allowance)', () => expiredWith(null)],
        ['the switch off', () => expiredWith({ enabled: false, applies: false, remaining: 0 })],
        ['enforcement off', () => ({ ...expiredWith({}), state: { enforcementEnabled: false } })],
        ['an active member', () => ({ ...expiredWith({ applies: false, remaining: 0 }), phase: 'active' })],
    ];

    it.each(offStates)('%s: no line, no lock, the scan link and the split row as before', async (_name, build) => {
        mockAccess = build();
        await open();
        expect(screen.queryByTestId('expense-allowance-line')).toBeNull();
        expect(screen.queryByTestId('expense-card-lock')).toBeNull();
        expect(screen.getByLabelText('Split this with others')).toBeTruthy();
        expect(screen.getByText('Tired of typing? Screenshot it with Pro')).toBeTruthy();
        expect(mockAccess.refresh).not.toHaveBeenCalled();
    });
});

describe('Save', () => {
    it('asks the manualExpense door (never coreWrite), then saves, counts one free expense and puts the count on the toast', async () => {
        await open();
        fill();
        await pressSave();
        await waitFor(() => expect(server.rows.size).toBe(1));
        expect(mockAccess.requireAccess).toHaveBeenCalledWith('manualExpense', 'quick_expense');
        expect(mockAccess.requireAccess).not.toHaveBeenCalledWith('coreWrite', expect.anything());
        await waitFor(() => expect(mockAccess.noteAllowanceUsed).toHaveBeenCalledTimes(1));
        expect(mockAccess.noteAllowanceUsed).toHaveBeenCalledWith();
        await waitFor(() => expect(logged).toHaveLength(1));
        expect(logged[0]).toMatchObject({ amount: 4.5, allowanceRemaining: 2 });
        expect(await queuedIds()).toEqual([]);
        expect(mockAccess.refreshAfterChange).not.toHaveBeenCalled();
    });

    it('the write-ahead copy of an online free expense is tagged while its save runs (a crash leaves a counted orphan), and gone once saved', async () => {
        await open();
        fill();
        await pressSave();
        await waitFor(() => expect(server.rows.size).toBe(1));
        expect(server.queueAtInsert).toHaveLength(1);
        expect(server.queueAtInsert[0]).toMatchObject({ localId: 'op-1', type: 'expense', allowance_save: true });
        expect(await countQueuedAllowanceUses(USER)).toBe(0);
    });

    it('a save that is not on the allowance is counted nowhere and the toast has no allowance in it', async () => {
        mockAccess = { ...expiredWith({ applies: false, remaining: 0 }), phase: 'active' };
        await open();
        fill();
        await pressSave();
        await waitFor(() => expect(logged).toHaveLength(1));
        expect(mockAccess.noteAllowanceUsed).not.toHaveBeenCalled();
        expect('allowanceRemaining' in logged[0]).toBe(false);
        // Nothing about the allowance reaches the queue either: the count must never include an ordinary expense.
        expect(server.queueAtInsert).toHaveLength(1);
        expect('allowance_save' in server.queueAtInsert[0]).toBe(false);
    });

    it('a refused door saves nothing and queues nothing; the draft stays', async () => {
        mockAccess.requireAccess.mockReturnValue(false);
        await open();
        fill();
        await pressSave();
        expect(server.liveInserts).toBe(0);
        expect(await queuedIds()).toEqual([]);
        expect(mockAccess.noteAllowanceUsed).not.toHaveBeenCalled();
        expect(screen.UNSAFE_getAllByType(RNTextInput).find((i) => i.props.keyboardType === 'decimal-pad')!.props.value).toBe('4.50');
    });

    it('a server refusal with the hint allowance_used keeps the row, says when the free expenses come back, and passes the reason on', async () => {
        server.insertError = { code: 'PT402', message: 'access_required', hint: 'allowance_used' };
        await open();
        fill();
        await pressSave();
        await waitFor(() => expect(alertSpy).toHaveBeenCalled());
        expect(alertSpy).toHaveBeenCalledWith(
            'Kept on your phone',
            'Greggs is saved on this phone. It will be added when your free expenses come back on Monday.',
        );
        expect(mockAccess.handleServerRefusal).toHaveBeenCalledWith('quick_expense_refused', { allowanceUsed: true });
        expect(await queuedIds()).toEqual(['op-1']);
        // Kept AND tagged: it is the first in line for the next week's slots, so it stays counted.
        expect((await getQueue())[0]).toMatchObject({ allowance_save: true });
        await waitFor(async () => expect(await countQueuedAllowanceUses(USER)).toBe(1));
        expect(server.rows.size).toBe(0);
        expect(mockAccess.noteAllowanceUsed).not.toHaveBeenCalled();
        expect(logged).toEqual([]);
    });

    it('the plain refusal (today\'s hint) keeps its old words and its old call', async () => {
        server.insertError = { code: 'PT402', message: 'access_required', hint: 'Subscribe to Stash Pro to add new records.' };
        await open();
        fill();
        await pressSave();
        await waitFor(() => expect(alertSpy).toHaveBeenCalled());
        expect(alertSpy).toHaveBeenCalledWith(
            'Kept on your phone',
            'Greggs is saved on this phone and will be added to your records when your Stash Pro access is active.',
        );
        expect(mockAccess.handleServerRefusal).toHaveBeenCalledTimes(1);
        expect(mockAccess.handleServerRefusal.mock.calls[0]).toEqual(['quick_expense_refused']);
    });

    it('offline, the free expense is queued TAGGED (that is what the count subtracts), with no admission (an expired member has none)', async () => {
        mockIsOnline = false;
        await open();
        fill();
        await pressSave();
        await waitFor(async () => expect(await queuedIds()).toEqual(['op-1']));
        // Not counted down by hand any more: the persisted queue carries it, so a restart offline agrees too.
        expect(mockAccess.noteAllowanceUsed).not.toHaveBeenCalled();
        const [row] = await getQueue();
        expect(row.access_admission_id).toBeUndefined();
        expect(row).toMatchObject({ type: 'expense', amount: -4.5, allowance_save: true });
        expect(await countQueuedAllowanceUses(USER)).toBe(1);
        expect(server.liveInserts).toBe(0);
    });

    it('offline, a save that is not on the allowance is queued untagged', async () => {
        mockAccess = { ...expiredWith({ applies: false, remaining: 0 }), phase: 'active' };
        mockIsOnline = false;
        await open();
        fill();
        await pressSave();
        await waitFor(async () => expect(await queuedIds()).toEqual(['op-1']));
        const [row] = await getQueue();
        expect('allowance_save' in row).toBe(false);
        expect(await countQueuedAllowanceUses(USER)).toBe(0);
    });

    it('the network failing in the 3.5 s before the app notices keeps the row queued and tagged (the count follows, no hand counting)', async () => {
        server.insertError = { message: 'Network request failed' };
        await open();
        fill();
        await pressSave();
        await waitFor(async () => expect(await queuedIds()).toEqual(['op-1']));
        expect((await getQueue())[0]).toMatchObject({ allowance_save: true });
        await waitFor(async () => expect(await countQueuedAllowanceUses(USER)).toBe(1));
        expect(mockAccess.noteAllowanceUsed).not.toHaveBeenCalled();
    });

    it('while an online free expense is being saved its write-ahead copy is not counted, and the release asks for a recount', async () => {
        const changed = jest.fn();
        const sub = DeviceEventEmitter.addListener(OFFLINE_QUEUE_CHANGED_EVENT, changed);
        let heldCount = -1;
        server.onInsert = async () => { heldCount = await countQueuedAllowanceUses(USER); };
        await open();
        fill();
        await pressSave();
        await waitFor(() => expect(server.rows.size).toBe(1));
        await waitFor(() => expect(changed).toHaveBeenCalled());
        sub.remove();
        // Held by its own live save at the moment of the insert: the save counts it itself once the server has it.
        expect(heldCount).toBe(0);
    });

    it('an insert the server already had (23505, a lost response) reads the count: that attempt took the slot without this tail counting it', async () => {
        server.insertError = { code: '23505', message: 'duplicate key value violates unique constraint "idx_transactions_user_external_id"' };
        await open();
        fill();
        await pressSave();
        await waitFor(() => expect(mockAccess.refresh).toHaveBeenCalledTimes(2));
        expect(mockAccess.noteAllowanceUsed).not.toHaveBeenCalled();
        expect(await queuedIds()).toEqual([]);
    });

    it('a row taken back because the balance step failed reads the count again, past a read under way: the slot comes back within 10 minutes', async () => {
        server.rpcError = { message: 'wallet down' };
        await open();
        fill();
        await pressSave();
        await waitFor(() => expect(alertSpy).toHaveBeenCalled());
        await waitFor(() => expect(mockAccess.refreshAfterChange).toHaveBeenCalledTimes(1));
        // The open's own read is the only plain one: a plain read could join one that began before the delete.
        expect(mockAccess.refresh).toHaveBeenCalledTimes(1);
        expect(mockAccess.noteAllowanceUsed).not.toHaveBeenCalled();
        expect(server.rows.size).toBe(0);
        // Taken back for good, so nothing stays queued to be counted.
        expect(await queuedIds()).toEqual([]);
        expect(await countQueuedAllowanceUses(USER)).toBe(0);
    });

    it('a save that is not on the allowance never asks the access state anything after a rollback', async () => {
        mockAccess = { ...expiredWith({ applies: false, remaining: 0 }), phase: 'active' };
        server.rpcError = { message: 'wallet down' };
        await open();
        fill();
        await pressSave();
        await waitFor(() => expect(alertSpy).toHaveBeenCalled());
        expect(mockAccess.refreshAfterChange).not.toHaveBeenCalled();
        expect(mockAccess.refresh).not.toHaveBeenCalled();
    });
});
