/**
 * Home after the plan is saved (BUILD-SPEC H3 to H6; GAP O-G16):
 *   H3  the first-use card says what it is for ("Keep your number true"), its quiet
 *       links lose the underline, "Plan saved." gets the journey's drawn check, and
 *       Home fires no haptic of its own (Save, the scanner and the log sheet already
 *       buzz at the outcome);
 *   H4  after the first saved scan or expense the done state shows the daily
 *       number before and after, and the hero pulses once (not under Reduce Motion);
 *   H5  the one card that follows a task nobody did is the morning reminder;
 *   H6  an existing account that signed in on the Save screen is told once.
 */

import React from 'react';
import { readFileSync } from 'fs';
import { join } from 'path';
import { StyleSheet } from 'react-native';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

// A focus GAIN is a call of every registered callback (the real hook runs the effect when Home is focused,
// not when it re-renders), so a test can focus Home again with focusAgain().
const mockFocusFns = new Set<() => void | (() => void)>();
jest.mock('@react-navigation/native', () => ({
    useFocusEffect: (fn: () => void | (() => void)) => {
        const R = jest.requireActual('react');
        R.useEffect(() => { mockFocusFns.add(fn); const cleanup = fn(); return () => { mockFocusFns.delete(fn); if (typeof cleanup === 'function') cleanup(); }; }, [fn]);
    },
}));
const focusAgain = async () => { await act(async () => { Array.from(mockFocusFns).forEach((fn) => fn()); await Promise.resolve(); }); };
let mockAsk: 'ask' | 'settings' | 'on' = 'ask';
jest.mock('../components/dashboard/RemindersOffBanner', () => ({ readNotificationAsk: async () => mockAsk }));
let mockStoredReminder: unknown = null;
jest.mock('../lib/loggingReminder', () => ({ loadLoggingReminder: async () => mockStoredReminder }));
const mockAnalytics: Record<string, jest.Mock> = {};
jest.mock('../lib/analytics', () => ({ Analytics: new Proxy({}, { get: (_t, key: string) => (mockAnalytics[key] ??= jest.fn()) }) }));
jest.mock('expo-haptics', () => ({
    notificationAsync: jest.fn(async () => {}),
    selectionAsync: jest.fn(async () => {}),
    impactAsync: jest.fn(async () => {}),
    NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
    ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
}));
const mockHaptic = jest.requireMock('expo-haptics') as Record<'notificationAsync' | 'selectionAsync' | 'impactAsync', jest.Mock>;
let mockReduceMotion = false;
jest.mock('../components/onboarding/plan/ui/useReducedMotion', () => ({
    __esModule: true,
    useReducedMotion: () => mockReduceMotion,
    default: () => mockReduceMotion,
}));

import { ExistingAccountLine } from '../components/plan/ExistingAccountLine';
import { FirstMoneyActionCard, type FirstMoneyActionCardProps } from '../components/plan/FirstMoneyActionCard';
import { HERO_PULSE_DOWN_MS, HERO_PULSE_SCALE, HERO_PULSE_UP_MS, HeroPulseView, useHeroPulse } from '../components/plan/HeroPulse';
import { QUIET } from '../components/dashboard/QuietCard';
import { FIRST_USE_MORNING_AFTER_MS, useFirstUse, type UseFirstUseInput } from '../hooks/useFirstUse';
import { clearExistingAccountNotice, EXISTING_ACCOUNT_NOTICE, hasExistingAccountNotice, markExistingAccountNotice } from '../lib/plan/existingAccountNotice';
import { MORNING_REMINDER, readFirstUse, updateFirstUse } from '../lib/plan/firstUse';
import { AHA_WINDOW_MS, ahaNumbers } from '../lib/plan/firstUseAha';
import { markPlanHome } from '../lib/plan/planHome';

const card = (over: Partial<FirstMoneyActionCardProps>) => render(
    <FirstMoneyActionCard
        mode="scan" savedNotice={false} action={null} freeScansLabel={null}
        reminderAsk="ask" reminderAnswered={null} reminderTimeLabel={null}
        onScan={jest.fn()} onManual={jest.fn()} onSeeScanAccess={jest.fn()}
        onSetReminder={jest.fn()} onReminderNotNow={jest.fn()} onOpenSettings={jest.fn()} onDismiss={jest.fn()}
        {...over}
    />,
);
const style = (el: { props: { style?: unknown } }) => StyleSheet.flatten(el.props.style as never) as Record<string, unknown>;

beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    mockAsk = 'ask';
    mockStoredReminder = null;
    mockReduceMotion = false;
});

/* ------------------------------------------------------------------ H3 */

describe('H3 the first-use card', () => {
    it('leads with the outcome, one detail line, and the quiet link has no underline', () => {
        const ui = card({ savedNotice: true });
        expect(ui.getByText('Keep your number true')).toBeTruthy();
        expect(ui.getByText('Add today\'s spending: screenshot your bank app\'s list, or type it in.')).toBeTruthy();
        // The old wording is gone.
        expect(ui.queryByText('Add what you\'ve spent')).toBeNull();
        expect(ui.queryByText(/Review it before saving/)).toBeNull();
        const link = style(ui.getByText('Enter an expense instead'));
        expect(link.textDecorationLine).toBeUndefined();
        expect(link.color).toBe(QUIET.accentText);
        expect(link.fontFamily).toBe('Inter_600SemiBold');
        // 15/22 detail.
        const detail = style(ui.getByText('Add today\'s spending: screenshot your bank app\'s list, or type it in.'));
        expect(detail).toMatchObject({ fontSize: 15, lineHeight: 22 });
    });

    it('keeps the scan the one filled button', () => {
        const ui = card({});
        const filled = ui.getAllByRole('button').filter((b) => /^#10b981$/i.test(String(style(b).backgroundColor ?? '')));
        expect(filled).toHaveLength(1);
        expect(filled[0].props.testID).toBe('first-use-scan');
    });

    it('draws the 20px check beside "Plan saved." and fires no haptic of its own', () => {
        const ui = card({ savedNotice: true });
        expect(ui.getByTestId('first-use-plan-saved')).toBeTruthy();
        expect(ui.getByTestId('first-use-saved-check')).toBeTruthy();
        expect(ui.getByText('Plan saved.')).toBeTruthy();
        expect(mockHaptic.notificationAsync).not.toHaveBeenCalled();
        expect(mockHaptic.selectionAsync).not.toHaveBeenCalled();
        expect(mockHaptic.impactAsync).not.toHaveBeenCalled();
    });

    it('"Plan saved." shows only before a first action: once "1 expense saved." exists it is the one success row', () => {
        const action = { kind: 'manual' as const, count: 1, alreadyCounted: 0, balanceAfter: null, at: '' };
        // Before any action (every task mode) the one-shot notice heads the card.
        for (const mode of ['scan', 'checking', 'manual_offline', 'manual_no_scans'] as const) {
            const before = card({ mode, savedNotice: true });
            expect(before.getByText('Plan saved.')).toBeTruthy();
            expect(before.getByTestId('first-use-plan-saved')).toBeTruthy();
            expect(before.queryByTestId('first-use-done-check')).toBeNull();
        }
        // The visit that logged the first expense still carries the notice (savedNotice stays true for the visit):
        // the card draws only the action row, with its check and the before/after line.
        const after = card({ mode: 'done', savedNotice: true, action, aha: { from: '£33.28', to: '£30.10' }, celebrate: true });
        expect(after.queryByText('Plan saved.')).toBeNull();
        expect(after.queryByTestId('first-use-plan-saved')).toBeNull();
        expect(after.queryByTestId('first-use-saved-check')).toBeNull();
        expect(after.getByText('1 expense saved.')).toBeTruthy();
        expect(after.getByTestId('first-use-done-check')).toBeTruthy();
        expect(after.getByTestId('first-use-aha').props.accessibilityLabel).toBe('£33.28 → £30.10 a day');
        // One success row: the action's. The saved-notice row's wrapper is gone, not just hidden.
        expect(JSON.stringify(after.toJSON())).not.toContain('Plan saved');
        // The notice adds nothing once an action exists: the same words with and without it.
        const words = (ui: ReturnType<typeof card>) => ui.queryAllByText(/./).map((node) => node.props.children?.toString());
        const plain = card({ mode: 'done', savedNotice: false, action, aha: { from: '£33.28', to: '£30.10' }, celebrate: true });
        expect(words(after)).toContain('1 expense saved.');
        expect(words(after)).toEqual(words(plain));
    });

    it('Home shows a free-scan count only when the pilot neither has the account nor is about to start, whatever the start\'s outcome', () => {
        const home = readFileSync(join(__dirname, '..', 'app', '(tabs)', 'index.tsx'), 'utf8');
        // holdUpsells covers armed / pending; firstUsePilotHold covers eligible / not started even after a failed start (F2).
        expect(home).toMatch(/freeScansLabel=\{!scanAccess\.isPro && !scanAccess\.pilotMember && !holdUpsells && !firstUsePilotHold && \(scanAccess\.freeLeft \?\? 0\) > 0/);
    });
});

/* ------------------------------------------------------------------ H4 */

describe('H4 the day-1 aha', () => {
    const action = { kind: 'scan' as const, count: 3, alreadyCounted: 0, balanceAfter: 400, at: '' };

    it('the done state shows the number before and after, and the count', () => {
        const ui = card({ mode: 'done', action, aha: { from: '£33.28', to: '£30.10' } });
        expect(ui.getByText('3 expenses saved.')).toBeTruthy();
        const line = ui.getByTestId('first-use-aha');
        expect(line.props.accessibilityLabel).toBe('£33.28 → £30.10 a day');
        expect(ui.getByText('£33.28')).toBeTruthy();
        expect(ui.getByText('£30.10')).toBeTruthy();
        // The number line says what changed: the plain sentence would repeat it.
        expect(ui.queryByText('Your plan now includes them.')).toBeNull();
        // The reminder question still follows, once.
        expect(ui.getByText('Want a reminder to check your money?')).toBeTruthy();
        expect(ui.getByTestId('first-use-done-check')).toBeTruthy();
    });

    it('keeps the history sentence when some rows were already in the balance', () => {
        const ui = card({ mode: 'done', action: { ...action, alreadyCounted: 1 }, aha: { from: '£33.28', to: '£31.00' } });
        expect(ui.getByTestId('first-use-aha')).toBeTruthy();
        expect(ui.getByText('1 were already in your balance. The rest now count in your plan.')).toBeTruthy();
    });

    it('says nothing about the number when it did not move', () => {
        const ui = card({ mode: 'done', action: { ...action, alreadyCounted: 3 }, aha: null });
        expect(ui.queryByTestId('first-use-aha')).toBeNull();
        expect(ui.getByText('They were already in your balance, so your plan is unchanged.')).toBeTruthy();
    });

    describe('ahaNumbers', () => {
        const NOW = Date.parse('2026-10-23T12:00:00Z');
        const recent = (over: Record<string, unknown> = {}) => ({ count: 3, alreadyCounted: 0, at: '2026-10-23T11:30:00.000Z', ...over });
        const input = (over: Record<string, unknown> = {}) => ({ dailyBefore: 33.28, dailyBeforeAt: '2026-10-23T09:00:00.000Z', dailyAfter: 30.1, kind: 'estimate', action: recent(), now: NOW, ...over }) as Parameters<typeof ahaNumbers>[0];

        it('returns both numbers when spending moved the figure down', () => {
            expect(ahaNumbers(input())).toEqual({ before: 33.28, after: 30.1 });
        });
        it.each([
            ['no recorded before', { dailyBefore: undefined }],
            ['a before with no recorded time (it cannot be checked against the action)', { dailyBeforeAt: undefined }],
            ['no number now (shortfall plan)', { dailyAfter: null, kind: 'shortfall' }],
            ['a plan with no daily figure', { kind: 'missing' }],
            ['history only (nothing new counted)', { action: recent({ count: 2, alreadyCounted: 2 }) }],
            ['no action', { action: null }],
            ['an action with no recorded time', { action: recent({ at: '' }) }],
            ['an old action (more than a day)', { action: recent({ at: new Date(NOW - AHA_WINDOW_MS - 1000).toISOString() }) }],
            ['the figure did not fall', { dailyAfter: 33.28 }],
            ['the figure moved by less than a penny', { dailyAfter: 33.279 }],
            ['the figure rose', { dailyAfter: 40 }],
        ])('says nothing for %s', (_name, over) => {
            expect(ahaNumbers(input(over))).toBeNull();
        });
    });

    describe('the number pulse', () => {
        // Home owns useHeroPulse and BalanceHeader draws HeroPulseView around the ring; this is the pair on its own.
        const Probe = ({ pulse }: { pulse: boolean }) => <HeroPulseView style={useHeroPulse(pulse)}><></></HeroPulseView>;
        type Live = { value?: { transform?: { scale: number }[] } };
        const scaleOf = (id = 'home-hero-pulse') => ((screen.getByTestId(id).props.jestAnimatedStyle as Live).value?.transform ?? [{ scale: 1 }])[0].scale;

        afterEach(() => { jest.useRealTimers(); });

        it('pulses once when it turns on, then settles back to 1', () => {
            jest.useFakeTimers();
            const ui = render(<Probe pulse={false} />);
            expect(scaleOf()).toBe(1);
            ui.rerender(<Probe pulse />);
            act(() => { jest.advanceTimersByTime(HERO_PULSE_UP_MS); });
            expect(scaleOf()).toBeGreaterThan(1.01);
            expect(scaleOf()).toBeLessThanOrEqual(HERO_PULSE_SCALE + 0.001);
            act(() => { jest.advanceTimersByTime(HERO_PULSE_DOWN_MS + 50); });
            expect(scaleOf()).toBeCloseTo(1, 2);
            // Turning it off and on again in the same mount does not replay it.
            ui.rerender(<Probe pulse={false} />);
            ui.rerender(<Probe pulse />);
            act(() => { jest.advanceTimersByTime(HERO_PULSE_UP_MS); });
            expect(scaleOf()).toBeCloseTo(1, 2);
        });

        it('does not move at all under Reduce Motion', () => {
            jest.useFakeTimers();
            mockReduceMotion = true;
            const ui = render(<Probe pulse={false} />);
            ui.rerender(<Probe pulse />);
            act(() => { jest.advanceTimersByTime(HERO_PULSE_UP_MS + 20); });
            expect(scaleOf()).toBe(1);
        });
    });

    it('Home pulses the number only after it moved, and wraps nothing else in the pulse', () => {
        const home = readFileSync(join(__dirname, '..', 'app', '(tabs)', 'index.tsx'), 'utf8');
        expect(home).toContain('const heroPulseStyle = useHeroPulse(firstUse.justCompleted && !!firstUse.aha);');
        expect(home).toContain('numberPulseStyle={heroPulseStyle}');
        // The old wrapper around the whole hero (which scaled the first-use card with it) is gone, and so is its view.
        expect(home).not.toMatch(/<\/?HeroPulse[\s>]/);
        expect(home).not.toContain('HeroPulseView');
    });
});

/* ---------------------------------------------------------- the hook (H4, H5) */

const READY = { status: 'ready' as const, flow: 'vnext' as const, kind: 'estimate' as const, daily: 33.28, billsUnknown: false, estimatedBills: false };
const SAVED_AT = '2026-10-23T10:00:00.000Z';
const SAVED = Date.parse(SAVED_AT);
const base = (nowMs: number, over: Partial<UseFirstUseInput> = {}): UseFirstUseInput => ({
    userId: 'u1', plan: READY, isOnline: true, scan: { loading: false, canScan: true }, loggedSince: 0, now: () => nowMs, ...over,
});
const seed = () => markPlanHome({ userId: 'u1', endDate: '2026-11-02', dateMode: 'date', savedAt: SAVED_AT, flow: 'vnext' });
const HOUR = 3_600_000;

describe('useFirstUse: the before number and "just completed"', () => {
    it('records the daily number Home first showed, with the time it was taken, on the first visit', async () => {
        await seed();
        const { rerender } = renderHook((p: UseFirstUseInput) => useFirstUse(p), { initialProps: base(SAVED + HOUR) });
        await waitFor(async () => expect((await readFirstUse('u1')).dailyBefore).toBe(33.28));
        expect((await readFirstUse('u1')).dailyBeforeAt).toBe(new Date(SAVED + HOUR).toISOString());
        // A figure that moves while Home stays focused (the expense saved, the plan recomputed) is not a new "before".
        rerender(base(SAVED + 2 * HOUR, { plan: { ...READY, daily: 25 } }));
        await act(async () => { await Promise.resolve(); });
        expect((await readFirstUse('u1')).dailyBefore).toBe(33.28);
    });

    // F6: the number Home showed just before the first action, not the one from the day the plan was saved.
    describe('the "before" is re-taken on every Home focus until a first action exists (F6)', () => {
        it('overwrites the earlier snapshot with what Home shows now', async () => {
            await seed();
            const hook = renderHook((p: UseFirstUseInput) => useFirstUse(p), { initialProps: base(SAVED + HOUR) });
            await waitFor(async () => expect((await readFirstUse('u1')).dailyBefore).toBe(33.28));
            // Later the same day the plan's figure is 35.00 and the person comes back to Home.
            hook.rerender(base(SAVED + 5 * HOUR, { plan: { ...READY, daily: 35 } }));
            await focusAgain();
            await waitFor(async () => expect((await readFirstUse('u1')).dailyBefore).toBe(35));
            expect((await readFirstUse('u1')).dailyBeforeAt).toBe(new Date(SAVED + 5 * HOUR).toISOString());
        });

        it('so the aha compares with the figure just before the action, and the pulse still works for the first scan', async () => {
            await seed();
            const hook = renderHook((p: UseFirstUseInput) => useFirstUse(p), { initialProps: base(SAVED + HOUR) });
            await waitFor(async () => expect((await readFirstUse('u1')).dailyBefore).toBe(33.28));
            hook.rerender(base(SAVED + 5 * HOUR, { plan: { ...READY, daily: 35 } }));
            await focusAgain();
            await waitFor(async () => expect((await readFirstUse('u1')).dailyBefore).toBe(35));
            // The scanner saves three rows and Home refocuses with the lower figure: 35.00, not 33.28, is the "before".
            await updateFirstUse('u1', { firstAction: { kind: 'scan', count: 3, alreadyCounted: 0, balanceAfter: 400, at: new Date(SAVED + 6 * HOUR).toISOString() } });
            hook.rerender(base(SAVED + 6 * HOUR + 60_000, { plan: { ...READY, daily: 31.5 } }));
            await focusAgain();
            await waitFor(() => expect(hook.result.current.mode).toBe('done'));
            expect(hook.result.current.aha).toEqual({ before: 35, after: 31.5 });
            // The refocus after the action did not turn the "after" into the "before".
            expect((await readFirstUse('u1')).dailyBefore).toBe(35);
        });

        it('never overwrites once a first action exists, even when the focus beats the store reload (the disk wins the race)', async () => {
            await seed();
            const hook = renderHook((p: UseFirstUseInput) => useFirstUse(p), { initialProps: base(SAVED + HOUR) });
            await waitFor(async () => expect((await readFirstUse('u1')).dailyBefore).toBe(33.28));
            // The scanner wrote its action to disk, but this hook has not read it yet: its in-memory view still says "no action".
            await updateFirstUse('u1', { firstAction: { kind: 'scan', count: 2, alreadyCounted: 0, balanceAfter: 400, at: new Date(SAVED + 2 * HOUR).toISOString() } });
            hook.rerender(base(SAVED + 2 * HOUR + 60_000, { plan: { ...READY, daily: 30 } }));
            await focusAgain();
            await act(async () => { await Promise.resolve(); });
            expect((await readFirstUse('u1')).dailyBefore).toBe(33.28);
        });

        it('takes nothing for a plan with no daily figure, or one that is not ready', async () => {
            await seed();
            const hook = renderHook((p: UseFirstUseInput) => useFirstUse(p), { initialProps: base(SAVED + HOUR, { plan: { ...READY, kind: 'shortfall', daily: null } }) });
            await waitFor(async () => expect((await readFirstUse('u1')).homeSeenAt).toBeDefined());
            hook.rerender(base(SAVED + 2 * HOUR, { plan: { ...READY, status: 'loading', daily: 20 } }));
            await focusAgain();
            hook.rerender(base(SAVED + 3 * HOUR, { plan: { ...READY, kind: 'shortfall', daily: null } }));
            await focusAgain();
            expect((await readFirstUse('u1')).dailyBefore).toBeUndefined();
        });
    });

    it('records nothing for a plan with no daily figure', async () => {
        await seed();
        renderHook(() => useFirstUse(base(SAVED + HOUR, { plan: { ...READY, kind: 'shortfall', daily: null } })));
        await waitFor(async () => expect((await readFirstUse('u1')).homeSeenAt).toBeDefined());
        expect((await readFirstUse('u1')).dailyBefore).toBeUndefined();
    });

    it('exposes the aha once the first action moved the number, and "just completed" only for an action that arrives during the mount', async () => {
        await seed();
        await updateFirstUse('u1', { homeSeenAt: new Date(SAVED).toISOString(), dailyBefore: 33.28, dailyBeforeAt: new Date(SAVED).toISOString() });
        const hook = renderHook((p: UseFirstUseInput) => useFirstUse(p), { initialProps: base(SAVED + HOUR) });
        await waitFor(() => expect(hook.result.current.eligible).toBe(true));
        expect(hook.result.current.mode).toBe('scan');
        expect(hook.result.current.justCompleted).toBe(false);
        expect(hook.result.current.aha).toBeNull();

        // The scanner saved three rows while Home stayed mounted, and the plan moved.
        await updateFirstUse('u1', { firstAction: { kind: 'scan', count: 3, alreadyCounted: 0, balanceAfter: 400, at: new Date(SAVED + HOUR).toISOString() } });
        hook.rerender(base(SAVED + HOUR + 60_000, { plan: { ...READY, daily: 30.1 } }));
        await act(async () => { hook.result.current.reload(); });
        await waitFor(() => expect(hook.result.current.mode).toBe('done'));
        expect(hook.result.current.justCompleted).toBe(true);
        expect(hook.result.current.aha).toEqual({ before: 33.28, after: 30.1 });
    });

    it('an action that was already there when Home arrived is not news (no pulse), though the line still shows', async () => {
        await seed();
        await updateFirstUse('u1', {
            homeSeenAt: new Date(SAVED).toISOString(), dailyBefore: 33.28, dailyBeforeAt: new Date(SAVED).toISOString(),
            firstAction: { kind: 'scan', count: 3, alreadyCounted: 0, balanceAfter: 400, at: new Date(SAVED + HOUR).toISOString() },
        });
        const hook = renderHook(() => useFirstUse(base(SAVED + 2 * HOUR, { plan: { ...READY, daily: 30.1 } })));
        await waitFor(() => expect(hook.result.current.mode).toBe('done'));
        expect(hook.result.current.justCompleted).toBe(false);
        expect(hook.result.current.aha).toEqual({ before: 33.28, after: 30.1 });
    });
});

describe('H5 the morning reminder is the one next card', () => {
    it('stays the task for the first day', async () => {
        await seed();
        const { result } = renderHook(() => useFirstUse(base(SAVED + FIRST_USE_MORNING_AFTER_MS - HOUR)));
        await waitFor(() => expect(result.current.eligible).toBe(true));
        expect(result.current.mode).toBe('scan');
    });

    it('becomes the morning reminder once a day has passed with nothing done', async () => {
        await seed();
        const { result } = renderHook(() => useFirstUse(base(SAVED + FIRST_USE_MORNING_AFTER_MS + HOUR)));
        await waitFor(() => expect(result.current.eligible).toBe(true));
        expect(result.current.mode).toBe('morning');
    });

    it('follows a hidden task card on the next visit, not on the same one', async () => {
        await seed();
        const first = renderHook(() => useFirstUse(base(SAVED + HOUR)));
        await waitFor(() => expect(first.result.current.eligible).toBe(true));
        act(() => { first.result.current.dismiss(); });
        // This visit: gone, nothing swapped in under the finger that closed it.
        await waitFor(() => expect(first.result.current.eligible).toBe(false));
        await waitFor(async () => expect((await readFirstUse('u1')).dismissedAt).toBeDefined());
        first.unmount();
        // The next visit: the morning reminder.
        const next = renderHook(() => useFirstUse(base(SAVED + 3 * HOUR)));
        await waitFor(() => expect(next.result.current.eligible).toBe(true));
        expect(next.result.current.mode).toBe('morning');
    });

    it('is asked once: any answer ends it, and so does a reminder that already exists', async () => {
        await seed();
        await updateFirstUse('u1', { dismissedAt: new Date(SAVED + HOUR).toISOString() });
        const morning = renderHook(() => useFirstUse(base(SAVED + 3 * HOUR)));
        await waitFor(() => expect(morning.result.current.mode).toBe('morning'));
        await waitFor(() => expect(morning.result.current.eligible).toBe(true));
        act(() => { morning.result.current.answerReminder('not_now'); });
        await waitFor(() => expect(morning.result.current.eligible).toBe(false));
        expect(await readFirstUse('u1')).toMatchObject({ reminder: 'not_now' });
        morning.unmount();
        const again = renderHook(() => useFirstUse(base(SAVED + 4 * HOUR)));
        await waitFor(() => expect(again.result.current.eligible).toBe(false));
    });

    it('a set reminder is confirmed this visit and never asked again', async () => {
        await seed();
        await updateFirstUse('u1', { dismissedAt: new Date(SAVED + HOUR).toISOString() });
        const { result, unmount } = renderHook(() => useFirstUse(base(SAVED + 3 * HOUR)));
        await waitFor(() => expect(result.current.eligible).toBe(true));
        act(() => { result.current.answerReminder('set'); });
        await waitFor(() => expect(result.current.reminderAnswered).toBe('set'));
        expect(result.current.eligible).toBe(true);
        unmount();
        const again = renderHook(() => useFirstUse(base(SAVED + 4 * HOUR)));
        await waitFor(() => expect(again.result.current.eligible).toBe(false));
    });

    // F7: an account that already has a logging reminder has no morning ask to be given. It used to be sent to
    // the morning mode anyway, which then hid the card, leaving it with nothing at all though it never did the task.
    it('an existing reminder (even the sign-up default) means no morning ask: the task card stays (F7)', async () => {
        mockStoredReminder = { enabled: true, hour: 20, minute: 30 };
        await seed();
        const { result } = renderHook(() => useFirstUse(base(SAVED + FIRST_USE_MORNING_AFTER_MS + HOUR)));
        await waitFor(() => expect(result.current.reminderAsk).toBe('none'));
        expect(result.current.mode).toBe('scan');
        expect(result.current.eligible).toBe(true);
    });

    it('F7: the same account falls through to the OTHER task-card modes too (offline, no scans)', async () => {
        mockStoredReminder = { enabled: true, hour: 20, minute: 30 };
        await seed();
        const late = SAVED + FIRST_USE_MORNING_AFTER_MS + HOUR;
        const offline = renderHook(() => useFirstUse(base(late, { isOnline: false })));
        await waitFor(() => expect(offline.result.current.reminderAsk).toBe('none'));
        expect(offline.result.current.mode).toBe('manual_offline');
        expect(offline.result.current.eligible).toBe(true);
        const none = renderHook(() => useFirstUse(base(late, { scan: { loading: false, canScan: false } })));
        await waitFor(() => expect(none.result.current.reminderAsk).toBe('none'));
        expect(none.result.current.mode).toBe('manual_no_scans');
        expect(none.result.current.eligible).toBe(true);
    });

    it('F7: but a task card the person hid stays hidden when no morning ask can follow it', async () => {
        mockStoredReminder = { enabled: true, hour: 20, minute: 30 };
        await seed();
        await updateFirstUse('u1', { dismissedAt: new Date(SAVED + HOUR).toISOString() });
        const { result } = renderHook(() => useFirstUse(base(SAVED + 3 * HOUR)));
        await waitFor(() => expect(result.current.reminderAsk).toBe('none'));
        expect(result.current.mode).not.toBe('morning');
        expect(result.current.eligible).toBe(false);
    });

    it('F7: a stored reminder answer (set, or not now) is not asked again either', async () => {
        await seed();
        await updateFirstUse('u1', { reminder: 'not_now' });
        const late = SAVED + FIRST_USE_MORNING_AFTER_MS + HOUR;
        const { result } = renderHook(() => useFirstUse(base(late)));
        await waitFor(() => expect(result.current.reminderAsk).toBe('ask'));
        expect(result.current.mode).toBe('scan');
        expect(result.current.mode).not.toBe('morning');
    });

    it('never follows a done task (that card asks about reminders itself), and ends with the week', async () => {
        await seed();
        await updateFirstUse('u1', { firstAction: { kind: 'manual', count: 1, alreadyCounted: 0, balanceAfter: null, at: new Date(SAVED + HOUR).toISOString() }, dismissedAt: new Date(SAVED + 2 * HOUR).toISOString() });
        const done = renderHook(() => useFirstUse(base(SAVED + 3 * HOUR)));
        await waitFor(() => expect(done.result.current.mode).toBe('done'));
        await waitFor(() => expect(done.result.current.eligible).toBe(false));
        await AsyncStorage.clear();
        await seed();
        const late = renderHook(() => useFirstUse(base(SAVED + 8 * 24 * HOUR)));
        await waitFor(() => expect(late.result.current.eligible).toBe(false));
    });

    it('works offline: a local reminder needs no connection', async () => {
        await seed();
        const { result } = renderHook(() => useFirstUse(base(SAVED + FIRST_USE_MORNING_AFTER_MS + HOUR, { isOnline: false })));
        await waitFor(() => expect(result.current.eligible).toBe(true));
        expect(result.current.mode).toBe('morning');
    });

    describe('the card', () => {
        it('shows the time up front, honest words, and an outlined reminder button (the card has no filled button here), then the quiet Add an expense link', () => {
            const onSetReminder = jest.fn();
            const onReminderNotNow = jest.fn();
            const ui = card({ mode: 'morning', morningTimeLabel: '8:00 am', onSetReminder, onReminderNotNow });
            expect(ui.getByText('Tell me my number each morning')).toBeTruthy();
            // An OFFER until the reminder exists, never a promise (F3).
            expect(ui.getByText('Get a reminder at 8:00 am to update your balance, so your number stays true.')).toBeTruthy();
            expect(ui.queryByText(/We'll remind you/)).toBeNull();
            const set = ui.getByTestId('first-use-reminder');
            expect(style(set).backgroundColor).toBeUndefined();
            expect(style(set).borderColor).toBe(QUIET.accent);
            expect(ui.getAllByRole('button').filter((b) => /^#10b981$/i.test(String(style(b).backgroundColor ?? '')))).toHaveLength(0);
            fireEvent.press(set);
            fireEvent.press(ui.getByTestId('first-use-reminder-not-now'));
            expect(onSetReminder).toHaveBeenCalledTimes(1);
            expect(onReminderNotNow).toHaveBeenCalledTimes(1);
            // No task wording leaks in.
            expect(ui.queryByTestId('first-use-scan')).toBeNull();
            expect(ui.queryByText('Want a reminder to check your money?')).toBeNull();
        });

        it('says it is working while the reminder is scheduled, and cannot be pressed twice', () => {
            const onSetReminder = jest.fn();
            const ui = card({ mode: 'morning', morningTimeLabel: '8:00 am', reminderBusy: true, onSetReminder });
            expect(ui.getByText('Setting your reminder…')).toBeTruthy();
            fireEvent.press(ui.getByTestId('first-use-reminder'));
            expect(onSetReminder).not.toHaveBeenCalled();
        });

        it('confirms a set reminder with its time, and points to Settings after a refusal or when notifications are off', () => {
            expect(card({ mode: 'morning', morningTimeLabel: '8:00 am', reminderAnswered: 'set' }).getByText('Reminder set for 8:00 am.')).toBeTruthy();
            expect(card({ mode: 'morning', morningTimeLabel: '8:00 am', reminderAnswered: 'denied' }).getByText('Open Settings')).toBeTruthy();
            const off = card({ mode: 'morning', morningTimeLabel: '8:00 am', reminderAsk: 'settings' });
            expect(off.getByText('Open Settings')).toBeTruthy();
            expect(off.queryByText('Set reminder')).toBeNull();
        });

        // F3: the one detail line says the true thing for the state; the offer never survives a state where no reminder can exist.
        it('never promises a reminder before it is set, nor when notifications are off', () => {
            const offer = 'Get a reminder at 8:00 am to update your balance, so your number stays true.';
            const asking = card({ mode: 'morning', morningTimeLabel: '8:00 am' });
            expect(asking.getByTestId('first-use-morning-detail').props.children).toBe(offer);
            expect(asking.queryByText('Reminder set for 8:00 am.')).toBeNull();

            const off = card({ mode: 'morning', morningTimeLabel: '8:00 am', reminderAsk: 'settings' });
            expect(off.queryByText(offer)).toBeNull();
            expect(off.getByText('Want a reminder? Notifications are off for Stash. Turn them on in Settings first.')).toBeTruthy();

            const denied = card({ mode: 'morning', morningTimeLabel: '8:00 am', reminderAnswered: 'denied' });
            expect(denied.queryByText(offer)).toBeNull();
            expect(denied.getByText('Notifications are off for Stash, so no reminder was set.')).toBeTruthy();

            const set = card({ mode: 'morning', morningTimeLabel: '8:00 am', reminderAnswered: 'set' });
            expect(set.queryByText(offer)).toBeNull();
            expect(set.queryByTestId('first-use-morning-detail')).toBeNull();
            expect(set.getByText('Reminder set for 8:00 am.')).toBeTruthy();
        });
    });

    it('Home sets the visible morning time in one tap, and hiding the morning card is an answer', () => {
        const home = readFileSync(join(__dirname, '..', 'app', '(tabs)', 'index.tsx'), 'utf8');
        expect(MORNING_REMINDER).toEqual({ hour: 8, minute: 0 });
        expect(home).toContain("if (firstUse.mode === 'morning') commitFirstUseReminder(MORNING_REMINDER); else setFirstUseReminderOpen(true);");
        expect(home).toContain("if (firstUse.mode === 'morning') { void declineFirstUseReminder(); firstUse.answerReminder('not_now'); } else firstUse.dismiss();");
        expect(home).toContain('morningTimeLabel={formatReminderTime(MORNING_REMINDER.hour, MORNING_REMINDER.minute)}');
        // The sheet and the card share one commit path.
        expect(home).toContain('onSet={commitFirstUseReminder}');
    });
});

/* ------------------------------------------------------------------ H6 */

describe('H6 the existing-account line', () => {
    it('says nothing without a marker', async () => {
        render(<ExistingAccountLine userId="u1" focused />);
        await act(async () => { await Promise.resolve(); });
        expect(screen.queryByTestId('existing-account-line')).toBeNull();
    });

    it('says the line once, and clears the marker as it appears', async () => {
        await markExistingAccountNotice('u1');
        render(<ExistingAccountLine userId="u1" focused />);
        expect(await screen.findByText(EXISTING_ACCOUNT_NOTICE)).toBeTruthy();
        await waitFor(async () => expect(await hasExistingAccountNotice('u1')).toBe(false));
        // It stays for this visit...
        expect(screen.getByTestId('existing-account-line')).toBeTruthy();
        // ...and a new visit has nothing to say.
        screen.unmount();
        render(<ExistingAccountLine userId="u1" focused />);
        await act(async () => { await Promise.resolve(); });
        expect(screen.queryByTestId('existing-account-line')).toBeNull();
    });

    it('does not use the marker up while Home is not the screen in front', async () => {
        await markExistingAccountNotice('u1');
        const ui = render(<ExistingAccountLine userId="u1" focused={false} />);
        await act(async () => { await Promise.resolve(); await Promise.resolve(); });
        expect(await hasExistingAccountNotice('u1')).toBe(true);
        ui.rerender(<ExistingAccountLine userId="u1" focused />);
        await waitFor(async () => expect(await hasExistingAccountNotice('u1')).toBe(false));
    });

    it('belongs to the account that signed in', async () => {
        await markExistingAccountNotice('u1');
        render(<ExistingAccountLine userId="someone-else" focused />);
        await act(async () => { await Promise.resolve(); });
        expect(screen.queryByTestId('existing-account-line')).toBeNull();
        expect(await hasExistingAccountNotice('u1')).toBe(true);
        await clearExistingAccountNotice('u1');
    });

    it('Home renders it under the number, above the first-use card: both are PlanHomeRow\'s beforeRow, the line first', () => {
        const home = readFileSync(join(__dirname, '..', 'app', '(tabs)', 'index.tsx'), 'utf8');
        const line = home.indexOf('<ExistingAccountLine');
        expect(line).toBeGreaterThan(-1);
        expect(home.match(/<ExistingAccountLine/g)).toHaveLength(1);
        // Inside the hero (R1b put the card there, directly under the number): drawn from the one slot, the line before the card.
        const slot = home.indexOf('const heroBeforeRow');
        expect(slot).toBeGreaterThan(-1);
        expect(line).toBeGreaterThan(slot);
        expect(home.indexOf('{firstUseCardElement}', line)).toBeGreaterThan(line);
        expect(home).toContain('beforeRow={heroBeforeRow}');
        // Both are props of the one hero (BalanceHeader): the card through belowRing, the pulse through numberPulseStyle.
        const header = home.indexOf('<BalanceHeader');
        expect(header).toBeGreaterThan(-1);
        expect(home.indexOf('beforeRow={heroBeforeRow}')).toBeGreaterThan(header);
        expect(home.indexOf('beforeRow={heroBeforeRow}') - header).toBeLessThan(1500);
        expect(home.indexOf('numberPulseStyle={heroPulseStyle}') - header).toBeLessThan(1500);
    });
});
