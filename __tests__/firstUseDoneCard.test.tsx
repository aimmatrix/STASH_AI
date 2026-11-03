/**
 * The first-use card's done state (owner, 25 Oct: "does that stay there throughout the journey? that's space we're
 * wasting once the user has read it"):
 *
 *   - it only ASKS: the "logged" toast and the ring already say the expense counted, so there is no "1 expense saved."
 *     headline and no before/after line. Its title is the one open question: "How did you hear about Stash?" (six
 *     outlined chips and a quiet Skip, at most once per account, hooks/useAcquisitionSource.ts), then, with no reminder
 *     yet, "Want a reminder to check your money?". An answer's confirmation is the title until the next visit;
 *   - a daily check-in that already exists (the start notice sets one at 20:30) is not repeated on the card;
 *   - with nothing left to ask it is not drawn at all (lib/plan/firstUseCard.ts doneCardEligibility);
 *   - it is drawn on one visit only (hooks/useFirstUse markDoneShown).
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
jest.mock('../lib/installAttributionCapture', () => ({ recordSelfReportTouch: () => Promise.resolve(undefined) }));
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
import { readFirstUse, updateFirstUse } from '../lib/plan/firstUse';
import { doneCardEligibility } from '../lib/plan/firstUseCard';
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

beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    mockAsk = 'ask';
    mockStoredReminder = null;
    mockFocusFns.clear();
});

/* ------------------------------------------------------------ the card only asks */

describe('the done card only asks', () => {
    it('never repeats the save: no "expense saved" headline, no before/after line, no check-in line', () => {
        const ui = card({ reminderAsk: 'none', sourceAsk: true, onSource: jest.fn(), onSourceSkip: jest.fn() });
        const text = JSON.stringify(ui.toJSON());
        expect(text).not.toMatch(/expenses? saved/);
        expect(text).not.toContain('→');
        expect(text).not.toContain('Daily check-in');
        expect(ui.queryByTestId('first-use-aha')).toBeNull();
        expect(ui.queryByTestId('first-use-check-in')).toBeNull();
    });

    it('its title is the open question: the source first, then the reminder', () => {
        const source = card({ sourceAsk: true, onSource: jest.fn(), onSourceSkip: jest.fn() });
        expect(source.getByTestId('first-use-done-title').props.children).toBe('How did you hear about Stash?');
        expect(source.queryByTestId('first-use-reminder')).toBeNull();

        const reminder = card({ sourceAsk: false, reminderAsk: 'ask' });
        expect(reminder.getByTestId('first-use-done-title').props.children).toBe('Want a reminder to check your money?');
        expect(reminder.getByTestId('first-use-reminder')).toBeTruthy();
        expect(reminder.getByTestId('first-use-reminder-not-now')).toBeTruthy();
    });

    it('an answer given on this visit is the title until the next one', () => {
        const ui = card({ reminderAsk: 'none', reminderAnswered: 'set', reminderTimeLabel: '9:00 pm' });
        expect(ui.getByTestId('first-use-reminder-set').props.children).toBe('Reminder set for 9:00 pm.');
        expect(ui.queryByTestId('first-use-reminder')).toBeNull();
    });

    it('a scan whose rows were already in the balance keeps its one sentence', () => {
        const ui = card({ action: { kind: 'scan', count: 2, alreadyCounted: 2, balanceAfter: null, at: '' }, reminderAsk: 'none' });
        expect(ui.getByText('They were already in your balance, so your plan is unchanged.')).toBeTruthy();
    });

    it('tells Home it has been drawn, once', () => {
        const onDoneShown = jest.fn();
        const ui = card({ sourceAsk: true, onSource: jest.fn(), onSourceSkip: jest.fn(), onDoneShown });
        ui.rerender(
            <FirstMoneyActionCard
                mode="done" savedNotice={false} action={ACTION} freeScansLabel={null}
                reminderAsk="ask" reminderAnswered={null} reminderTimeLabel={null}
                onScan={jest.fn()} onManual={jest.fn()} onSeeScanAccess={jest.fn()}
                onSetReminder={jest.fn()} onReminderNotNow={jest.fn()} onOpenSettings={jest.fn()} onDismiss={jest.fn()}
                sourceAsk onSource={jest.fn()} onSourceSkip={jest.fn()} onDoneShown={onDoneShown}
            />,
        );
        expect(onDoneShown).toHaveBeenCalledTimes(1);
        const scan = card({ mode: 'scan', action: null, onDoneShown: jest.fn() });
        expect(scan.queryByTestId('first-use-done-title')).toBeNull();
    });
});

describe('doneCardEligibility: with nothing left to ask the card is not drawn', () => {
    const view = (over: Partial<Parameters<typeof doneCardEligibility>[1]> = {}) => ({
        mode: 'done' as const, reminderAsk: 'none' as const, reminderAnswered: null, action: ACTION, ...over,
    });
    it('the source question still open, a reminder to ask, or an answer to confirm keeps it', () => {
        expect(doneCardEligibility(true, view(), true)).toBe(true);
        expect(doneCardEligibility(true, view({ reminderAsk: 'ask' }), false)).toBe(true);
        expect(doneCardEligibility(true, view({ reminderAsk: 'settings' }), false)).toBe(true);
        expect(doneCardEligibility(true, view({ reminderAnswered: 'set' }), false)).toBe(true);
    });
    it('nothing to ask: not drawn; the source answer not read yet: held, never flashed', () => {
        expect(doneCardEligibility(true, view(), false)).toBe(false);
        expect(doneCardEligibility(true, view(), 'unknown')).toBe('unknown');
    });
    it('the task modes and a card that is not eligible are left alone', () => {
        expect(doneCardEligibility(true, view({ mode: 'scan', action: null }), false)).toBe(true);
        expect(doneCardEligibility(false, view({ reminderAsk: 'ask' }), true)).toBe(false);
    });
});

/* ------------------------------------------------------------ G-c the source row */

describe('G-c "How did you hear about Stash?"', () => {
    it('is the card: the question as its title, six chips and a Skip, and no reminder question until it is answered', () => {
        const ui = card({ sourceAsk: true, onSource: jest.fn(), onSourceSkip: jest.fn() });
        expect(ui.getByText('How did you hear about Stash?')).toBeTruthy();
        for (const { label } of ACQUISITION_OPTIONS) expect(ui.getByText(label)).toBeTruthy();
        expect(ui.getByText('Skip')).toBeTruthy();
        expect(ui.queryByTestId('first-use-reminder')).toBeNull();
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

    it('chips wrap instead of overflowing a small phone, and the question is the card\'s heading', () => {
        const ui = card({ sourceAsk: true, onSource: jest.fn(), onSourceSkip: jest.fn() });
        const row = style(ui.getByTestId('first-use-source-chips'));
        expect(row).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap' });
        expect(ui.getByText('How did you hear about Stash?').props.accessibilityRole).toBe('header');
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

describe('useFirstUse draws the done card on one visit only', () => {
    // Leaving Home runs the focus effects' cleanups; coming back runs them again.
    const leaveAndComeBack = async () => {
        await act(async () => {
            Array.from(mockFocusFns).forEach((fn) => { const cleanup = fn(); if (typeof cleanup === 'function') cleanup(); });
            await Promise.resolve(); await Promise.resolve();
        });
    };

    it('stays for the visit it is drawn on, and is gone after Home is left, answered or not', async () => {
        await seed();
        const { result } = renderHook(() => useFirstUse(base()));
        await waitFor(() => expect(result.current.eligible).toBe(true));
        act(() => { result.current.markDoneShown(); });
        await waitFor(async () => expect((await readFirstUse('u1')).doneShownAt).toBeTruthy());
        expect(result.current.eligible).toBe(true);
        await leaveAndComeBack();
        await waitFor(() => expect(result.current.eligible).toBe(false));
    });

    it('a card never drawn is still drawn on the next visit', async () => {
        await seed();
        const { result } = renderHook(() => useFirstUse(base()));
        await waitFor(() => expect(result.current.eligible).toBe(true));
        await leaveAndComeBack();
        await waitFor(() => expect(result.current.eligible).toBe(true));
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
        await waitFor(() => expect(mockTrack).toHaveBeenCalledWith('acquisition_source_answered', { source: 'friend', placement: 'first_use' }));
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

describe('Home wires the source row and the one-visit rule', () => {
    const HOME = readFileSync(join(__dirname, '..', 'app', '(tabs)', 'index.tsx'), 'utf8');

    it('reads the source answer before deciding the card, hands it over, and reports the card drawn', () => {
        const checks = {
            sourceHook: HOME.includes("const acquisition = useAcquisitionSource(user?.id, firstUse.mode === 'done');"),
            eligibility: HOME.includes('const firstUseEligible = doneCardEligibility(firstUse.eligible, firstUse, acquisition.pending);'),
            sourceProps: HOME.includes('sourceAsk={acquisition.ask}') && HOME.includes('onSource={acquisition.answer}') && HOME.includes('onSourceSkip={acquisition.skip}'),
            drawn: HOME.includes('onDoneShown={firstUse.markDoneShown}'),
            noCheckInLine: !HOME.includes('checkInTimeLabel='),
        };
        expect(checks).toEqual({ sourceHook: true, eligibility: true, sourceProps: true, drawn: true, noCheckInLine: true });
    });
});
