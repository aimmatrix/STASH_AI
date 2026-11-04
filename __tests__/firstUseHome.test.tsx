/**
 * Home's vNext first-use task: the card's one job per state
 * (components/plan/FirstMoneyActionCard.tsx) and who gets it and when
 * (hooks/useFirstUse.ts). Every non-vNext account must get `eligible: false`.
 */

import React from 'react';
import { act, fireEvent, render, renderHook, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('@react-navigation/native', () => ({
    useFocusEffect: (fn: () => void) => { const React = jest.requireActual('react'); React.useEffect(fn, [fn]); },
}));
let mockAsk: 'ask' | 'settings' | 'on' = 'ask';
jest.mock('../components/dashboard/RemindersOffBanner', () => ({ readNotificationAsk: async () => mockAsk }));
let mockStoredReminder: unknown = null;
jest.mock('../lib/loggingReminder', () => ({ loadLoggingReminder: async () => mockStoredReminder }));
const mockAnalytics: Record<string, jest.Mock> = {};
jest.mock('../lib/analytics', () => ({ Analytics: new Proxy({}, { get: (_t, key: string) => (mockAnalytics[key] ??= jest.fn()) }) }));

import { FirstMoneyActionCard, type FirstMoneyActionCardProps } from '../components/plan/FirstMoneyActionCard';
import { useFirstUse, type UseFirstUseInput } from '../hooks/useFirstUse';
import { countLoggedSince, readFirstUse, updateFirstUse } from '../lib/plan/firstUse';
import { markPlanHome } from '../lib/plan/planHome';

const noop = () => undefined;
const card = (over: Partial<FirstMoneyActionCardProps>) => render(
    <FirstMoneyActionCard
        mode="scan" savedNotice={false} action={null} freeScansLabel={null}
        reminderAsk="ask" reminderAnswered={null} reminderTimeLabel={null}
        onScan={jest.fn()} onManual={jest.fn()} onSeeScanAccess={jest.fn()}
        onSetReminder={jest.fn()} onReminderNotNow={jest.fn()} onOpenSettings={jest.fn()} onDismiss={jest.fn()}
        {...over}
    />,
);

describe('FirstMoneyActionCard', () => {
    it('scan: the scan is the task, the allowance is stated, manual entry is the quiet alternative', () => {
        const onScan = jest.fn();
        const onManual = jest.fn();
        const ui = card({ savedNotice: true, freeScansLabel: '3 free scans left', onScan, onManual });
        expect(ui.getByTestId('first-use-plan-saved')).toBeTruthy();
        // The outcome leads (H3): the number stays true; the detail says what to add and how.
        expect(ui.getByText('Keep your number true')).toBeTruthy();
        expect(ui.getByText('Add today\'s spending: screenshot your bank app\'s list, or type it in.')).toBeTruthy();
        expect(ui.getByText('3 free scans left')).toBeTruthy();
        fireEvent.press(ui.getByTestId('first-use-scan'));
        fireEvent.press(ui.getByTestId('first-use-manual'));
        expect(onScan).toHaveBeenCalledTimes(1);
        expect(onManual).toHaveBeenCalledTimes(1);
    });

    it('checking: no free-scan promise before access is known', () => {
        const ui = card({ mode: 'checking', freeScansLabel: '3 free scans left' });
        expect(ui.getByText('Checking your scans…')).toBeTruthy();
        expect(ui.queryByText('3 free scans left')).toBeNull();
    });

    it('offline: manual entry, and why the scan is not offered', () => {
        const ui = card({ mode: 'manual_offline' });
        expect(ui.getByText(/Scanning needs internet/)).toBeTruthy();
        expect(ui.queryByTestId('first-use-scan')).toBeNull();
        expect(ui.getByTestId('first-use-manual')).toBeTruthy();
    });

    it('no scans left: manual entry, and scan access before any picking', () => {
        const onSeeScanAccess = jest.fn();
        const ui = card({ mode: 'manual_no_scans', onSeeScanAccess });
        fireEvent.press(ui.getByTestId('first-use-scan-access'));
        expect(onSeeScanAccess).toHaveBeenCalled();
        expect(ui.queryByTestId('first-use-scan')).toBeNull();
    });

    it('done: no count headline (the toast said it); the history sentence when it matters, then the reminder question', () => {
        const ui = card({ mode: 'done', action: { kind: 'scan', count: 3, alreadyCounted: 3, balanceAfter: 500, at: '' } });
        expect(ui.queryByText('3 expenses saved.')).toBeNull();
        expect(ui.getByText('They were already in your balance, so your plan is unchanged.')).toBeTruthy();
        expect(ui.getByText('Want a reminder to check your money?')).toBeTruthy();
        expect(ui.getByTestId('first-use-reminder')).toBeTruthy();
    });

    it('done: an existing reminder or opt-out is never asked about again', () => {
        const ui = card({ mode: 'done', action: { kind: 'manual', count: 1, alreadyCounted: 0, balanceAfter: null, at: '' }, reminderAsk: 'none' });
        expect(ui.queryByText('1 expense saved.')).toBeNull();
        expect(ui.queryByText('Want a reminder to check your money?')).toBeNull();
    });

    it('a set reminder is confirmed with its time; a refusal points to Settings', () => {
        const action = { kind: 'manual' as const, count: 2, alreadyCounted: 0, balanceAfter: null, at: '' };
        expect(card({ mode: 'done', action, reminderAnswered: 'set', reminderTimeLabel: '8:30 pm' }).getByText('Reminder set for 8:30 pm.')).toBeTruthy();
        expect(card({ mode: 'done', action, reminderAnswered: 'denied' }).getByText('Open Settings')).toBeTruthy();
    });
});

/* ------------------------------------------------------------------ hook */

const READY = { status: 'ready' as const, flow: 'vnext' as const, kind: 'estimate' as const, daily: 20, billsUnknown: false, estimatedBills: false };
// Two hours after the plan was saved (seedMarker): inside the first day, so the task card leads.
const NOW = Date.parse('2026-10-23T12:00:00Z');
const base = (over: Partial<UseFirstUseInput> = {}): UseFirstUseInput => ({
    userId: 'u1', plan: READY, isOnline: true, scan: { loading: false, canScan: true }, loggedSince: 0, now: () => NOW, ...over,
});

async function seedMarker(over: Record<string, unknown> = {}) {
    await markPlanHome({ userId: 'u1', endDate: '2026-11-02', dateMode: 'date', savedAt: '2026-10-23T10:00:00.000Z', flow: 'vnext', ...over });
}

beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    mockAsk = 'ask';
    mockStoredReminder = null;
});

describe('useFirstUse', () => {
    it('a vNext plan with no spending gets the scan task, with the one-shot "Plan saved."', async () => {
        await seedMarker();
        await updateFirstUse('u1', { savedNoticePending: true });
        const { result } = renderHook(() => useFirstUse(base()));
        await waitFor(() => expect(result.current.eligible).toBe(true));
        expect(result.current.mode).toBe('scan');
        expect(result.current.savedNotice).toBe(true);
        await waitFor(async () => expect((await readFirstUse('u1')).savedNoticePending).toBeUndefined());
        expect(mockAnalytics.onboardingStepViewed).toHaveBeenCalledWith(expect.objectContaining({ step: 'home', plan_result: 'positive', bills_state: 'known' }));
    });

    it('any other plan, or no plan, is never eligible', async () => {
        await seedMarker({ flow: undefined });
        const { result } = renderHook(() => useFirstUse(base({ plan: { ...READY, flow: null } })));
        await waitFor(() => expect(result.current.eligible).toBe(false));
        const other = renderHook(() => useFirstUse(base({ userId: 'someone-else' })));
        await waitFor(() => expect(other.result.current.eligible).toBe(false));
    });

    it('waits (unknown) while the plan loads, and offers nothing for an expired or failed plan', async () => {
        await seedMarker();
        const loading = renderHook(() => useFirstUse(base({ plan: { ...READY, status: 'loading' } })));
        await waitFor(() => expect(loading.result.current.eligible).toBe('unknown'));
        const expired = renderHook(() => useFirstUse(base({ plan: { ...READY, status: 'expired' } })));
        await waitFor(() => expect(expired.result.current.eligible).toBe(false));
        const failed = renderHook(() => useFirstUse(base({ plan: { ...READY, status: 'error' } })));
        await waitFor(() => expect(failed.result.current.eligible).toBe(false));
    });

    it('offline on a cold start (the plan read failed) the card still offers typing an expense', async () => {
        await seedMarker();
        const { result } = renderHook(() => useFirstUse(base({ isOnline: false, plan: { ...READY, status: 'error' } })));
        await waitFor(() => expect(result.current.eligible).toBe(true));
        expect(result.current.mode).toBe('manual_offline');
    });

    it('offline and no-scan states pick manual entry', async () => {
        await seedMarker();
        const offline = renderHook(() => useFirstUse(base({ isOnline: false })));
        await waitFor(() => expect(offline.result.current.mode).toBe('manual_offline'));
        const none = renderHook(() => useFirstUse(base({ scan: { loading: false, canScan: false } })));
        await waitFor(() => expect(none.result.current.mode).toBe('manual_no_scans'));
        const checking = renderHook(() => useFirstUse(base({ scan: { loading: true, canScan: false } })));
        await waitFor(() => expect(checking.result.current.mode).toBe('checking'));
    });

    // F1: after prepare succeeds but start fails (phase not_started, enforcement on) scan access reads "cannot scan", and
    // the card used to fall into manual_no_scans - "You've used your free scans" - to someone whose scans were about
    // to be included, next to a start banner that says the opposite.
    describe('the free-Pro start comes first (F1)', () => {
        it('holds the card (unknown, never true) while the pilot has the account eligible or not started', async () => {
            await seedMarker();
            const { result, rerender } = renderHook((p: UseFirstUseInput) => useFirstUse(p), {
                initialProps: base({ scan: { loading: false, canScan: false, pilotMember: true }, pilotHold: true }),
            });
            await waitFor(() => expect(result.current.reminderAsk).toBe('ask'));
            expect(result.current.eligible).toBe('unknown');
            // The start worked: the member can scan, the phase is active, the hold is off.
            rerender(base({ scan: { loading: false, canScan: true, pilotMember: true }, pilotHold: false }));
            await waitFor(() => expect(result.current.eligible).toBe(true));
            expect(result.current.mode).toBe('scan');
        });

        it('a pilot member who cannot scan is never shown the out-of-free-scans card, held or not', async () => {
            await seedMarker();
            const { result } = renderHook(() => useFirstUse(base({ scan: { loading: false, canScan: false, pilotMember: true }, pilotHold: false })));
            await waitFor(() => expect(result.current.reminderAsk).toBe('ask'));
            expect(result.current.mode).toBe('manual_no_scans');
            expect(result.current.eligible).toBe(false);
            // The same scan state for an account the pilot does not have is the ordinary card.
            const legacy = renderHook(() => useFirstUse(base({ scan: { loading: false, canScan: false } })));
            await waitFor(() => expect(legacy.result.current.eligible).toBe(true));
            expect(legacy.result.current.mode).toBe('manual_no_scans');
        });

        it('the hold never turns an account that would not get the card anyway into a pending one', async () => {
            await seedMarker({ flow: undefined });
            const other = renderHook(() => useFirstUse(base({ plan: { ...READY, flow: null }, pilotHold: true })));
            await waitFor(() => expect(other.result.current.eligible).toBe(false));
            await AsyncStorage.clear();
            await seedMarker();
            const expired = renderHook(() => useFirstUse(base({ plan: { ...READY, status: 'expired' }, pilotHold: true })));
            await waitFor(() => expect(expired.result.current.eligible).toBe(false));
        });

        it('a held card still counts spending logged meanwhile, so nothing is asked twice', async () => {
            await seedMarker();
            const { result } = renderHook(() => useFirstUse(base({ pilotHold: true, loggedSince: 1 })));
            await waitFor(async () => expect((await readFirstUse('u1')).firstAction).toMatchObject({ kind: 'manual', count: 1 }));
            expect(result.current.eligible).toBe('unknown');
        });
    });

    it('spending logged by hand counts as the first action once, and is never asked for again', async () => {
        await seedMarker();
        const { result } = renderHook(() => useFirstUse(base({ loggedSince: 2 })));
        await waitFor(() => expect(result.current.mode).toBe('done'));
        await waitFor(async () => expect((await readFirstUse('u1')).firstAction).toMatchObject({ kind: 'manual', count: 2 }));
        expect(mockAnalytics.onboardingStepCompleted).toHaveBeenCalledWith('first_money_action', { action: 'manual', count_band: expect.any(String) });
    });

    it('a dismissal or a reminder answer retires the card; "Not now" never schedules anything', async () => {
        await seedMarker();
        await updateFirstUse('u1', { firstAction: { kind: 'scan', count: 1, alreadyCounted: 1, balanceAfter: 500, at: '' } });
        const { result } = renderHook(() => useFirstUse(base()));
        await waitFor(() => expect(result.current.eligible).toBe(true));
        act(() => { result.current.answerReminder('not_now'); });
        await waitFor(() => expect(result.current.eligible).toBe(false));
        expect(await readFirstUse('u1')).toMatchObject({ reminder: 'not_now' });
        const again = renderHook(() => useFirstUse(base()));
        await waitFor(() => expect(again.result.current.eligible).toBe(false));
    });

    it('an Off pick (catch-up pilot) is stored as off, retires the card like Not now, and is never read as a denial', async () => {
        await seedMarker();
        await updateFirstUse('u1', { firstAction: { kind: 'scan', count: 1, alreadyCounted: 1, balanceAfter: 500, at: '' } });
        const { result } = renderHook(() => useFirstUse(base()));
        await waitFor(() => expect(result.current.eligible).toBe(true));
        act(() => { result.current.answerReminder('off'); });
        await waitFor(() => expect(result.current.eligible).toBe(false));
        expect(result.current.reminderAnswered).toBeNull(); // the card does not claim notifications are off for Stash
        const stored = await readFirstUse('u1');
        expect(stored).toMatchObject({ reminder: 'off' });
        expect(stored.dismissedAt).toBeTruthy();
        const again = renderHook(() => useFirstUse(base()));
        await waitFor(() => expect(again.result.current.eligible).toBe(false));
        // And nothing offers the reminder again: only the reminder screen in Settings brings it back.
        expect(result.current.reminderOff).toBe(true);
        await waitFor(() => expect(again.result.current.reminderOff).toBe(true));
    });

    it('a Not now or a denial is not an Off pick', async () => {
        await seedMarker();
        await updateFirstUse('u1', { firstAction: { kind: 'scan', count: 1, alreadyCounted: 1, balanceAfter: 500, at: '' } });
        const { result } = renderHook(() => useFirstUse(base()));
        await waitFor(() => expect(result.current.eligible).toBe(true));
        expect(result.current.reminderOff).toBe(false);
        act(() => { result.current.answerReminder('denied'); });
        expect(result.current.reminderOff).toBe(false);
    });

    it('an existing reminder means there is nothing to ask', async () => {
        mockStoredReminder = { enabled: true, hour: 20, minute: 30 };
        await seedMarker();
        await updateFirstUse('u1', { firstAction: { kind: 'manual', count: 1, alreadyCounted: 0, balanceAfter: null, at: '' } });
        const { result } = renderHook(() => useFirstUse(base()));
        await waitFor(() => expect(result.current.reminderAsk).toBe('none'));
    });

    it('the task is offered for a week after the plan was saved', async () => {
        await seedMarker({ savedAt: '2026-10-01T10:00:00.000Z' });
        const { result } = renderHook(() => useFirstUse(base()));
        await waitFor(() => expect(result.current.eligible).toBe(false));
        void noop;
    });
});

describe('countLoggedSince', () => {
    const SAVED = '2026-10-23T10:00:00.000Z';
    const tx = (over: Record<string, unknown>) => ({ amount: -5, created_at: '2026-10-24T09:00:00.000Z', description: 'Tesco', type: 'expense', source: 'manual', ...over });

    it('counts expenses logged after the plan was saved', () => {
        expect(countLoggedSince([tx({}), tx({ created_at: '2026-10-22T09:00:00.000Z' })], SAVED)).toBe(1);
    });

    it('a balance check-in, a pot move, a statement backfill or the plan\'s own Starting Balance is not a logged expense', () => {
        expect(countLoggedSince([
            tx({ type: 'transfer', description: 'Balance check-in' }),
            tx({ type: 'transfer', description: 'Moved to Holiday pot' }),
            tx({ source: 'statement_import' }),
            tx({ description: 'Starting Balance' }),
            tx({ type: undefined }),
        ], SAVED)).toBe(0);
    });

    it('an unreadable save time counts nothing', () => {
        expect(countLoggedSince([tx({})], '')).toBe(0);
    });
});
