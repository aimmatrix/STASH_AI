/**
 * The first-use card's done state after G-a and G-c:
 *
 *   G-a  when the person already has a daily check-in (the start notice sets one at 20:30) the reminder QUESTION is
 *        replaced by one quiet line, "Daily check-in at {time} · Change"; Change opens the reminder sheet at that time;
 *   G-c  once, under the before/after line: "How did you hear about Stash?" with six outlined chips and a quiet Skip,
 *        answered or skipped at most once per account (hooks/useAcquisitionSource.ts).
 */

import React from 'react';
import { readFileSync } from 'fs';
import { join } from 'path';
import { StyleSheet } from 'react-native';
import { act, fireEvent, render, renderHook, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const mockFocusFns = new Set<() => void | (() => void)>();
jest.mock('@react-navigation/native', () => ({
    useFocusEffect: (fn: () => void | (() => void)) => {
        const R = jest.requireActual('react');
        R.useEffect(() => { mockFocusFns.add(fn); const cleanup = fn(); return () => { mockFocusFns.delete(fn); if (typeof cleanup === 'function') cleanup(); }; }, [fn]);
    },
}));
const focusAgain = async () => { await act(async () => { Array.from(mockFocusFns).forEach((fn) => fn()); await Promise.resolve(); await Promise.resolve(); }); };
let mockAsk: 'ask' | 'settings' | 'on' = 'ask';
jest.mock('../components/dashboard/RemindersOffBanner', () => ({ readNotificationAsk: async () => mockAsk }));
let mockStoredReminder: unknown = null;
jest.mock('../lib/loggingReminder', () => ({
    DEFAULT_REMINDER: { hour: 20, minute: 30 },
    loadLoggingReminder: async () => mockStoredReminder,
}));
const mockAnalytics: Record<string, jest.Mock> = {};
const mockTrack = jest.fn();
const mockSetPersonProps = jest.fn();
jest.mock('../lib/analytics', () => ({
    Analytics: new Proxy({}, { get: (_t, key: string) => (mockAnalytics[key] ??= jest.fn()) }),
    track: (...a: unknown[]) => mockTrack(...a),
    setPersonProps: (...a: unknown[]) => mockSetPersonProps(...a),
}));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
// The sheet's own shell and the native time picker are not what these tests are about.
jest.mock('../components/onboarding/plan/ui/PlanSheet', () => ({
    PlanSheet: ({ visible, children }: { visible: boolean; children: React.ReactNode }) => (visible ? <>{children}</> : null),
}));
jest.mock('@react-native-community/datetimepicker', () => () => null);

import { FirstMoneyActionCard, type FirstMoneyActionCardProps } from '../components/plan/FirstMoneyActionCard';
import { ReminderChoiceSheet } from '../components/plan/ReminderChoiceSheet';
import { QUIET } from '../components/dashboard/QuietCard';
import { useAcquisitionSource } from '../hooks/useAcquisitionSource';
import { useFirstUse, type UseFirstUseInput } from '../hooks/useFirstUse';
import { updateFirstUse } from '../lib/plan/firstUse';
import { ACQUISITION_OPTIONS, readAcquisitionAsked } from '../lib/plan/firstUseSource';
import { markPlanHome } from '../lib/plan/planHome';

const style = (el: { props: { style?: unknown } }) => StyleSheet.flatten(el.props.style as never) as Record<string, unknown>;
const ACTION = { kind: 'manual' as const, count: 1, alreadyCounted: 0, balanceAfter: null, at: '' };
const card = (over: Partial<FirstMoneyActionCardProps> = {}) => render(
    <FirstMoneyActionCard
        mode="done" savedNotice={false} action={ACTION} freeScansLabel={null}
        reminderAsk="ask" reminderAnswered={null} reminderTimeLabel={null}
        onScan={jest.fn()} onManual={jest.fn()} onSeeScanAccess={jest.fn()}
        onSetReminder={jest.fn()} onReminderNotNow={jest.fn()} onOpenSettings={jest.fn()} onDismiss={jest.fn()}
        {...over}
    />,
);
const where = (ui: ReturnType<typeof card>, needle: string) => JSON.stringify(ui.toJSON()).indexOf(needle);

beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    mockAsk = 'ask';
    mockStoredReminder = null;
    mockFocusFns.clear();
});

/* ------------------------------------------------------------ G-a the quiet line */

describe('G-a the daily check-in line replaces the reminder question', () => {
    it('with a check-in already set: "Daily check-in at {time} · Change", and no question, no Set a reminder, no Not now', () => {
        const onChangeCheckIn = jest.fn();
        const ui = card({ reminderAsk: 'none', checkInTimeLabel: '8:30 pm', onChangeCheckIn });
        expect(ui.getByText('Daily check-in at 8:30 pm')).toBeTruthy();
        expect(ui.getByTestId('first-use-check-in')).toBeTruthy();
        const change = ui.getByTestId('first-use-check-in-change');
        expect(change.props.accessibilityRole).toBe('button');
        expect(change.props.accessibilityLabel).toBe('Change daily check-in time');
        expect(ui.getByText('Change')).toBeTruthy();
        expect(ui.queryByText('Want a reminder to check your money?')).toBeNull();
        expect(ui.queryByTestId('first-use-reminder')).toBeNull();
        expect(ui.queryByTestId('first-use-reminder-not-now')).toBeNull();
        fireEvent.press(change);
        expect(onChangeCheckIn).toHaveBeenCalledTimes(1);
    });

    it('is one quiet line: muted text, a green link with a 44pt target, no filled button on the card', () => {
        const ui = card({ reminderAsk: 'none', checkInTimeLabel: '8:30 pm', onChangeCheckIn: jest.fn() });
        expect(style(ui.getByText('Daily check-in at 8:30 pm'))).toMatchObject({ color: QUIET.muted, fontSize: 14 });
        expect(style(ui.getByTestId('first-use-check-in-change'))).toMatchObject({ minHeight: 44 });
        expect(style(ui.getByText('Change'))).toMatchObject({ color: QUIET.accentText });
        const filled = ui.getAllByRole('button').filter((b) => /^#10b981$/i.test(String(style(b).backgroundColor ?? '')));
        expect(filled).toHaveLength(0);
    });

    it('the dot between the words is not read out', () => {
        const ui = card({ reminderAsk: 'none', checkInTimeLabel: '8:30 pm', onChangeCheckIn: jest.fn() });
        const dot = ui.getByText('·', { includeHiddenElements: true });
        expect(dot.props.accessibilityElementsHidden).toBe(true);
        expect(dot.props.importantForAccessibility).toBe('no');
    });

    it('without a check-in the question is the old one; an opt-out (no time) shows nothing', () => {
        expect(card({ reminderAsk: 'ask' }).getByText('Want a reminder to check your money?')).toBeTruthy();
        const none = card({ reminderAsk: 'none', checkInTimeLabel: null, onChangeCheckIn: jest.fn() });
        expect(none.queryByTestId('first-use-check-in')).toBeNull();
        expect(none.queryByText('Want a reminder to check your money?')).toBeNull();
    });

    it('a reminder set from this card on this visit is confirmed as before, not shown as the quiet line', () => {
        const ui = card({ reminderAsk: 'none', checkInTimeLabel: '8:30 pm', onChangeCheckIn: jest.fn(), reminderAnswered: 'set', reminderTimeLabel: '9:00 pm' });
        expect(ui.getByText('Reminder set for 9:00 pm.')).toBeTruthy();
        expect(ui.queryByTestId('first-use-check-in')).toBeNull();
    });
});

/* ------------------------------------------------------------ G-c the source row */

describe('G-c "How did you hear about Stash?"', () => {
    it('is one row under the before/after line and above the reminder question, with six chips and a Skip', () => {
        const ui = card({ aha: { from: '£33.28', to: '£30.10' }, sourceAsk: true, onSource: jest.fn(), onSourceSkip: jest.fn() });
        expect(ui.getByText('How did you hear about Stash?')).toBeTruthy();
        for (const { label } of ACQUISITION_OPTIONS) expect(ui.getByText(label)).toBeTruthy();
        expect(ui.getByText('Skip')).toBeTruthy();
        const aha = where(ui, '"testID":"first-use-aha"');
        const source = where(ui, '"testID":"first-use-source"');
        const reminder = where(ui, '"testID":"first-use-reminder"');
        expect(aha).toBeGreaterThan(-1);
        expect(source).toBeGreaterThan(aha);
        expect(reminder).toBeGreaterThan(source);
    });

    it.each(ACQUISITION_OPTIONS.map((o) => [o.label, o.source] as const))('the %s chip is a real button that answers %s', (label, source) => {
        const onSource = jest.fn();
        const ui = card({ sourceAsk: true, onSource, onSourceSkip: jest.fn() });
        const chip = ui.getByTestId(`first-use-source-${source}`);
        expect(chip.props.accessibilityRole).toBe('button');
        expect(chip.props.accessibilityLabel).toBe(label);
        expect(style(chip)).toMatchObject({ minHeight: 44 });
        fireEvent.press(chip);
        expect(onSource).toHaveBeenCalledWith(source);
        expect(onSource).toHaveBeenCalledTimes(1);
    });

    it('Skip is a quiet link, a real 44pt button, and answers nothing', () => {
        const onSource = jest.fn();
        const onSourceSkip = jest.fn();
        const ui = card({ sourceAsk: true, onSource, onSourceSkip });
        const skip = ui.getByTestId('first-use-source-skip');
        expect(skip.props.accessibilityRole).toBe('button');
        expect(style(skip)).toMatchObject({ minHeight: 44 });
        expect(style(ui.getByText('Skip')).color).toBe(QUIET.accentText);
        fireEvent.press(skip);
        expect(onSourceSkip).toHaveBeenCalledTimes(1);
        expect(onSource).not.toHaveBeenCalled();
    });

    it('keeps the one-filled-button rule: the chips are outlined, never filled', () => {
        const ui = card({ sourceAsk: true, onSource: jest.fn(), onSourceSkip: jest.fn() });
        for (const { source } of ACQUISITION_OPTIONS) {
            const chip = style(ui.getByTestId(`first-use-source-${source}`));
            expect(chip).toMatchObject({ borderWidth: 1, borderColor: QUIET.accent });
            expect(chip.backgroundColor).toBeUndefined();
        }
        const filled = ui.getAllByRole('button').filter((b) => /^#10b981$/i.test(String(style(b).backgroundColor ?? '')));
        expect(filled).toHaveLength(0);
    });

    it('shows nothing when it is not asked (answered, skipped, not yet read), and only in the done state', () => {
        expect(card({ sourceAsk: false, onSource: jest.fn(), onSourceSkip: jest.fn() }).queryByTestId('first-use-source')).toBeNull();
        expect(card({ onSource: jest.fn() }).queryByTestId('first-use-source')).toBeNull();
        for (const mode of ['scan', 'checking', 'manual_offline', 'manual_no_scans', 'morning'] as const) {
            const ui = card({ mode, action: null, sourceAsk: true, onSource: jest.fn(), onSourceSkip: jest.fn() });
            expect({ mode, row: !!ui.queryByTestId('first-use-source') }).toEqual({ mode, row: false });
        }
    });

    it('chips wrap instead of overflowing a small phone, and the question is a plain sentence', () => {
        const ui = card({ sourceAsk: true, onSource: jest.fn(), onSourceSkip: jest.fn() });
        const row = style(ui.getByTestId('first-use-source-chips'));
        expect(row).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap' });
        expect(ui.getByText('How did you hear about Stash?').props.accessibilityRole).toBeUndefined();
    });
});

/* ------------------------------------------------------------ the hook reads the existing reminder */

const READY = { status: 'ready' as const, flow: 'vnext' as const, kind: 'estimate' as const, daily: 20, billsUnknown: false, estimatedBills: false };
const SAVED = '2026-10-23T10:00:00.000Z';
const NOW = Date.parse('2026-10-23T12:00:00Z');
const base = (over: Partial<UseFirstUseInput> = {}): UseFirstUseInput => ({
    userId: 'u1', plan: READY, isOnline: true, scan: { loading: false, canScan: true }, loggedSince: 0, now: () => NOW, ...over,
});
const seed = async () => {
    await markPlanHome({ userId: 'u1', endDate: '2026-11-02', dateMode: 'date', savedAt: SAVED, flow: 'vnext' });
    await updateFirstUse('u1', { firstAction: { kind: 'manual', count: 1, alreadyCounted: 0, balanceAfter: null, at: SAVED } });
};

describe('useFirstUse exposes the check-in the person already has', () => {
    it('an enabled reminder: its time, and nothing left to ask', async () => {
        mockStoredReminder = { enabled: true, hour: 20, minute: 30, source: 'settings' };
        await seed();
        const { result } = renderHook(() => useFirstUse(base()));
        await waitFor(() => expect(result.current.reminderAsk).toBe('none'));
        expect(result.current.existingReminder).toEqual({ hour: 20, minute: 30 });
        expect(result.current.mode).toBe('done');
        expect(result.current.eligible).toBe(true);
    });

    it('a reminder turned off on purpose is "nothing to ask" but not a check-in line', async () => {
        mockStoredReminder = { enabled: false, hour: 20, minute: 30 };
        await seed();
        const { result } = renderHook(() => useFirstUse(base()));
        await waitFor(() => expect(result.current.reminderAsk).toBe('none'));
        expect(result.current.existingReminder).toBeNull();
    });

    it('no reminder: null, and the question stays', async () => {
        await seed();
        const { result } = renderHook(() => useFirstUse(base()));
        await waitFor(() => expect(result.current.reminderAsk).toBe('ask'));
        expect(result.current.existingReminder).toBeNull();
    });

    it('reads again when Home regains focus: a check-in the start notice set over Home shows on the way back', async () => {
        await seed();
        const { result } = renderHook(() => useFirstUse(base()));
        await waitFor(() => expect(result.current.reminderAsk).toBe('ask'));
        expect(result.current.existingReminder).toBeNull();
        // The notice (a modal over Home) sets the 20:30 check-in; Home regains focus.
        mockStoredReminder = { enabled: true, hour: 20, minute: 30, source: 'settings' };
        await focusAgain();
        await waitFor(() => expect(result.current.reminderAsk).toBe('none'));
        expect(result.current.existingReminder).toEqual({ hour: 20, minute: 30 });
        // And a changed time is picked up too.
        mockStoredReminder = { enabled: true, hour: 7, minute: 5, source: 'settings' };
        await focusAgain();
        await waitFor(() => expect(result.current.existingReminder).toEqual({ hour: 7, minute: 5 }));
    });
});

/* ------------------------------------------------------------ the sheet opens at that time */

describe('ReminderChoiceSheet', () => {
    it('opens at the time on offer: 20:30 by default, the person\'s own check-in when they tap Change', () => {
        const onSetDefault = jest.fn();
        const dflt = render(<ReminderChoiceSheet visible busy={false} onClose={jest.fn()} onSet={onSetDefault} />);
        fireEvent.press(dflt.getByText('Set reminder'));
        expect(onSetDefault).toHaveBeenCalledWith({ hour: 20, minute: 30 });

        const onSet = jest.fn();
        const own = render(<ReminderChoiceSheet visible busy={false} onClose={jest.fn()} onSet={onSet} initialTime={{ hour: 7, minute: 15 }} />);
        fireEvent.press(own.getByText('Set reminder'));
        expect(onSet).toHaveBeenCalledWith({ hour: 7, minute: 15 });
    });

    it('each opening starts from the time on offer, so a changed check-in is what Change shows next', () => {
        const onSet = jest.fn();
        const ui = render(<ReminderChoiceSheet visible={false} busy={false} onClose={jest.fn()} onSet={onSet} initialTime={{ hour: 20, minute: 30 }} />);
        ui.rerender(<ReminderChoiceSheet visible busy={false} onClose={jest.fn()} onSet={onSet} initialTime={{ hour: 9, minute: 0 }} />);
        fireEvent.press(ui.getByText('Set reminder'));
        expect(onSet).toHaveBeenLastCalledWith({ hour: 9, minute: 0 });
    });
});

/* ------------------------------------------------------------ the acquisition hook */

describe('useAcquisitionSource', () => {
    it('asks only while the done card shows, once the device record has been read, and not for an account that already answered', async () => {
        const inactive = renderHook(() => useAcquisitionSource('u1', false));
        await act(async () => { await Promise.resolve(); await Promise.resolve(); });
        expect(inactive.result.current.ask).toBe(false);

        const { result } = renderHook(() => useAcquisitionSource('u1', true));
        await waitFor(() => expect(result.current.ask).toBe(true));
        act(() => { result.current.answer('friend'); });
        // The row goes at once and the answer is recorded in the background.
        expect(result.current.ask).toBe(false);
        await waitFor(() => expect(mockTrack).toHaveBeenCalledWith('acquisition_source_answered', { source: 'friend' }));
        expect(await readAcquisitionAsked('u1')).toBe('answered');

        // A new mount (the next visit) never asks again.
        const again = renderHook(() => useAcquisitionSource('u1', true));
        await act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });
        expect(again.result.current.ask).toBe(false);
        expect(mockTrack).toHaveBeenCalledTimes(1);
    });

    it('Skip hides the row, sends nothing, and is remembered', async () => {
        const { result } = renderHook(() => useAcquisitionSource('u1', true));
        await waitFor(() => expect(result.current.ask).toBe(true));
        act(() => { result.current.skip(); });
        expect(result.current.ask).toBe(false);
        await waitFor(async () => expect(await readAcquisitionAsked('u1')).toBe('skipped'));
        expect(mockTrack).not.toHaveBeenCalled();
        const again = renderHook(() => useAcquisitionSource('u1', true));
        await act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });
        expect(again.result.current.ask).toBe(false);
    });

    it('two quick taps record one answer', async () => {
        const { result } = renderHook(() => useAcquisitionSource('u1', true));
        await waitFor(() => expect(result.current.ask).toBe(true));
        act(() => { result.current.answer('tiktok'); result.current.answer('instagram'); });
        await waitFor(() => expect(mockTrack).toHaveBeenCalledTimes(1));
        await act(async () => { await Promise.resolve(); await Promise.resolve(); });
        expect(mockTrack).toHaveBeenCalledTimes(1);
    });

    it('no account, no row', async () => {
        const { result } = renderHook(() => useAcquisitionSource(null, true));
        await act(async () => { await Promise.resolve(); });
        expect(result.current.ask).toBe(false);
        act(() => { result.current.answer('tiktok'); result.current.skip(); });
        expect(mockTrack).not.toHaveBeenCalled();
    });
});

/* ------------------------------------------------------------ Home wires it */

describe('Home wires the check-in line, Change and the source row', () => {
    const HOME = readFileSync(join(__dirname, '..', 'app', '(tabs)', 'index.tsx'), 'utf8');

    it('passes the existing reminder\'s time to the card, opens the existing sheet at that time on Change, and hands over the source hook', () => {
        const checks = {
            timeLabel: HOME.includes('checkInTimeLabel={firstUse.existingReminder ? formatReminderTime(firstUse.existingReminder.hour, firstUse.existingReminder.minute) : null}'),
            changeOpensTheSheet: HOME.includes('onChangeCheckIn={() => setFirstUseReminderOpen(true)}'),
            sheetOpensAtThatTime: HOME.includes('initialTime={firstUse.existingReminder}'),
            sourceHook: HOME.includes("const acquisition = useAcquisitionSource(user?.id, firstUseCardMode === 'done');"),
            sourceProps: HOME.includes('sourceAsk={acquisition.ask}') && HOME.includes('onSource={acquisition.answer}') && HOME.includes('onSourceSkip={acquisition.skip}'),
        };
        expect(checks).toEqual({ timeLabel: true, changeOpensTheSheet: true, sheetOpensAtThatTime: true, sourceHook: true, sourceProps: true });
    });
});
