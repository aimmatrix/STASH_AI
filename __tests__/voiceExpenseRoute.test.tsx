import React from 'react';
import { AppState } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';
import VoiceExpenseRoute from '../app/voice-expense';
import { authorizeVoiceExpenseLaunch } from '../lib/voiceExpenseLaunch';
import { SiriSaveUnconfirmedError } from '../lib/siriActions';
import { setExpenseAudioActivity } from '../lib/voice/expenseAudioGuard';
import { SiriInputError } from '../lib/siriExpense';
import { __resetExpenseJourneysForTests, beginExpenseJourney } from '../lib/expenseJourney';
import { getPolicyViolations, resetPolicyViolations } from '../lib/analyticsPolicy';
import { validateCanonical } from '../lib/analyticsCatalogue';

let mockUser: { id: string; is_anonymous?: boolean } | null = { id: 'user-1' };
let mockUnlocked = true;
let mockFocused = true;
let mockOnboarded: boolean | null = true;
let mockRequestId: string | undefined;
let mockTranscript: (event: { id: string; text: string }) => void;
let resolveSpeech: (text: string) => void;
const mockReplace = jest.fn();
const mockStart = jest.fn();
const mockCancel = jest.fn().mockResolvedValue(undefined);
const mockFinish = jest.fn().mockResolvedValue(undefined);
const mockSave = jest.fn();
const mockRemove = jest.fn();
let mockSequence = 0;
// uuid-v4 shaped, so the expense journey (lib/expenseJourney.ts) gets real ids too.
jest.mock('expo-crypto', () => ({ randomUUID: () => `12345678-1234-4234-8234-${String(++mockSequence).padStart(12, '0')}` }));
// Analytics: the journey tracker's events land here (lib/analytics is required lazily by it).
const mockTrack = jest.fn();
jest.mock('../lib/analytics', () => ({ track: (...args: unknown[]) => mockTrack(...args) }));
jest.mock('expo-router', () => ({ useRouter: () => ({ replace: mockReplace }), useLocalSearchParams: () => ({ requestId: mockRequestId }) }));
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => mockFocused }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('../components/Text', () => ({ Text: require('react-native').Text }));
jest.mock('../components/Pressable', () => ({ Pressable: require('react-native').Pressable }));
jest.mock('../components/BiometricVault', () => ({ useVaultUnlocked: () => mockUnlocked }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: mockUser, isLoading: false, hasCompletedOnboarding: mockOnboarded }) }));
jest.mock('../modules/expense-dictation', () => ({ ExpenseDictation: {
    start: (...args: unknown[]) => mockStart(...args), cancel: (...args: unknown[]) => mockCancel(...args),
    finish: (...args: unknown[]) => mockFinish(...args),
    addListener: (_event: string, listener: typeof mockTranscript) => { mockTranscript = listener; return { remove: mockRemove }; },
} }));
const mockHaptic = jest.fn().mockResolvedValue(undefined);
jest.mock('expo-haptics', () => ({
    impactAsync: (...args: unknown[]) => mockHaptic('impact', ...args),
    notificationAsync: (...args: unknown[]) => mockHaptic('notification', ...args),
    ImpactFeedbackStyle: { Light: 'light' }, NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));
jest.mock('../context/CurrencyContext', () => ({ useCurrency: () => ({ currencyCode: 'GBP' }) }));
const mockDelete = jest.fn();
jest.mock('../lib/transactionEdit', () => ({ deleteTransaction: (...args: unknown[]) => mockDelete(...args) }));
const mockInvalidate = jest.fn();
jest.mock('../lib/offlineEvents', () => ({ emitDashboardInvalidate: (...args: unknown[]) => mockInvalidate(...args) }));
jest.mock('../lib/siriActions', () => {
    const { SiriInputError } = jest.requireActual('../lib/siriExpense');
    return { SiriSaveUnconfirmedError: class extends SiriInputError {}, performSiriAction: (...args: unknown[]) => mockSave(...args) };
});

/** The journey events, each checked against the catalogue on its own (RULE 7). */
function journeyEvents(): [string, Record<string, unknown>][] {
    const events = mockTrack.mock.calls
        .filter(([name]) => String(name).startsWith('expense_'))
        .map(([name, props]) => [name as string, props as Record<string, unknown>] as [string, Record<string, unknown>]);
    for (const [name, props] of events) {
        const before = getPolicyViolations().filter((v) => v.rule.startsWith('canonical_')).length;
        expect(validateCanonical(name, props).edits).toBe(0);
        expect(getPolicyViolations().filter((v) => v.rule.startsWith('canonical_')).length).toBe(before);
    }
    return events;
}
const names = () => journeyEvents().map(([name]) => name);
const lastOf = (name: string) => journeyEvents().filter(([n]) => n === name).pop()?.[1];

beforeEach(() => {
    jest.clearAllMocks();
    __resetExpenseJourneysForTests();
    resetPolicyViolations();
    jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: jest.fn() });
    mockUser = { id: 'user-1' }; mockUnlocked = true; mockFocused = true; mockOnboarded = true; mockRequestId = undefined;
    setExpenseAudioActivity('solon-call', false); setExpenseAudioActivity('whisper-recording', false);
    mockStart.mockImplementation(() => new Promise<string>(resolve => { resolveSpeech = resolve; }));
    mockSave.mockResolvedValue({
        reply: 'Logged £15 at Tesco, under Food.',
        saved: { id: 'txn-1', amount: 15, currency: 'GBP', merchant: 'Tesco', category: 'Food', via: 'place' },
    });
    mockDelete.mockResolvedValue({});
});

async function startCapture() {
    const screen = render(<VoiceExpenseRoute />);
    fireEvent.press(screen.getByText('Speak and save'));
    await act(async () => {});
    return screen;
}

it.each(['signed out', 'anonymous', 'onboarding', 'locked'])('never starts recording or saves when %s', async state => {
    if (state === 'signed out') mockUser = null;
    if (state === 'anonymous') mockUser = { id: 'anonymous', is_anonymous: true };
    if (state === 'onboarding') mockOnboarded = false;
    if (state === 'locked') mockUnlocked = false;
    mockRequestId = 'trusted'; authorizeVoiceExpenseLaunch('trusted', 'user-1');
    render(<VoiceExpenseRoute />); await act(async () => {});
    expect(mockStart).not.toHaveBeenCalled(); expect(mockSave).not.toHaveBeenCalled();
});

it('does not start a microphone from an arbitrary deep-link parameter', async () => {
    mockRequestId = 'untrusted'; render(<VoiceExpenseRoute />); await act(async () => {});
    expect(mockStart).not.toHaveBeenCalled();
});

it('does not take the microphone away from a Solon call', async () => {
    setExpenseAudioActivity('solon-call', true);
    const screen = await startCapture();
    expect(mockStart).not.toHaveBeenCalled(); expect(mockSave).not.toHaveBeenCalled();
    expect(screen.getByText('Finish your Solon call before starting expense dictation.')).toBeTruthy();
});

it('provides sign-in recovery even when onboarding and vault state are unavailable', async () => {
    mockUser = null; mockOnboarded = null; mockUnlocked = false;
    const screen = render(<VoiceExpenseRoute />);
    fireEvent.press(screen.getByText('Sign in to Stash'));
    expect(mockReplace).toHaveBeenCalledWith('/(auth)/login');
    expect(mockStart).not.toHaveBeenCalled();
});

it('starts once from an authenticated handoff and does not replay on remount', async () => {
    mockRequestId = 'authorized'; authorizeVoiceExpenseLaunch(mockRequestId, 'user-1');
    const screen = render(<VoiceExpenseRoute />); await act(async () => {});
    expect(mockStart).toHaveBeenCalledTimes(1);
    screen.unmount();
    render(<VoiceExpenseRoute />); await act(async () => {});
    expect(mockStart).toHaveBeenCalledTimes(1);
});

it('accepts a new authenticated handoff on a warm route without replaying the old purchase', async () => {
    mockRequestId = 'first'; authorizeVoiceExpenseLaunch(mockRequestId, 'user-1');
    const screen = render(<VoiceExpenseRoute />);
    await act(async () => resolveSpeech('£15 at Tesco'));
    expect(mockSave).toHaveBeenCalledTimes(1);
    mockRequestId = 'second'; authorizeVoiceExpenseLaunch(mockRequestId, 'user-1');
    screen.rerender(<VoiceExpenseRoute />); await act(async () => {});
    expect(mockStart).toHaveBeenCalledTimes(2);
    expect(mockSave).toHaveBeenCalledTimes(1);
});

it('shows partial words but saves only the final transcript, once', async () => {
    const screen = await startCapture();
    const id = mockStart.mock.calls[0][0];
    act(() => mockTranscript({ id, text: '£15 at Tes' }));
    expect(screen.getByText('£15 at Tes')).toBeTruthy(); expect(mockSave).not.toHaveBeenCalled();
    await act(async () => resolveSpeech('I just spent £15 at Tesco. Log that'));
    expect(mockSave).toHaveBeenCalledTimes(1);
    expect(mockSave).toHaveBeenCalledWith(
        expect.objectContaining({ id, action: 'expense', text: 'I just spent £15 at Tesco. Log that' }), 'user-1', expect.any(Function), 'dictation',
        { journeyId: expect.any(String), onStage: expect.any(Function) },
    );
    expect(screen.getByText('Saved')).toBeTruthy();
    expect(screen.getByText('£15.00')).toBeTruthy();
    expect(screen.getByText('at Tesco · Food')).toBeTruthy();
    expect(mockHaptic).toHaveBeenCalledWith('notification', 'success');
});

it('keeps recording through a token refresh that briefly blanks the onboarding flag', async () => {
    const screen = await startCapture();
    const id = mockStart.mock.calls[0][0];
    mockOnboarded = null; mockUser = { id: 'user-1' };
    screen.rerender(<VoiceExpenseRoute />);
    mockOnboarded = true;
    screen.rerender(<VoiceExpenseRoute />);
    expect(mockCancel).not.toHaveBeenCalled();
    await act(async () => resolveSpeech('£15 at Tesco'));
    expect(mockSave).toHaveBeenCalledWith(expect.objectContaining({ id }), 'user-1', expect.any(Function), 'dictation', expect.anything());
});

it('still cancels when a different or un-onboarded account appears', async () => {
    const screen = await startCapture();
    mockOnboarded = null; mockUser = { id: 'user-2' };
    screen.rerender(<VoiceExpenseRoute />);
    await act(async () => resolveSpeech('£15 at Tesco'));
    expect(mockCancel).toHaveBeenCalled(); expect(mockSave).not.toHaveBeenCalled();
});

it('shows what it understood while listening and finishes on a short pause once the purchase is complete', async () => {
    jest.useFakeTimers();
    try {
        const screen = await startCapture();
        const id = mockStart.mock.calls[0][0];
        act(() => mockTranscript({ id, text: '' }));
        expect(mockHaptic).toHaveBeenCalledWith('impact', 'light');
        act(() => mockTranscript({ id, text: 'I just spent £15 at' }));
        act(() => jest.advanceTimersByTime(2000));
        expect(mockFinish).not.toHaveBeenCalled();
        act(() => mockTranscript({ id, text: 'I just spent £15 at Tesco' }));
        expect(screen.getByText('£15.00')).toBeTruthy();
        expect(screen.getByText('at Tesco · Food')).toBeTruthy();
        act(() => jest.advanceTimersByTime(1000));
        act(() => mockTranscript({ id, text: 'I just spent £15 at Tesco Express' }));
        act(() => jest.advanceTimersByTime(1000));
        expect(mockFinish).not.toHaveBeenCalled();
        act(() => jest.advanceTimersByTime(300));
        expect(mockFinish).toHaveBeenCalledWith(id);
        screen.unmount();
    } finally { jest.useRealTimers(); }
});

it('undoes a saved expense and says what was removed', async () => {
    const screen = await startCapture();
    await act(async () => resolveSpeech('£15 at Tesco'));
    await act(async () => { fireEvent.press(screen.getByText('Undo')); });
    expect(mockDelete).toHaveBeenCalledWith({
        userId: 'user-1', id: 'txn-1', analytics: { surface: 'voice_undo', journeyId: lastOf('expense_journey_ended')!.journey_id },
    });
    // deleteTransaction tells the dashboard itself (lib/transactionEdit.ts).
    expect(screen.getByText('Removed £15.00 at Tesco.')).toBeTruthy();
    expect(screen.getByText('Speak and save')).toBeTruthy();
});

it('keeps the saved expense and points to Activity when undo fails', async () => {
    mockDelete.mockResolvedValue({ error: new Error('offline') });
    const screen = await startCapture();
    await act(async () => resolveSpeech('£15 at Tesco'));
    await act(async () => { fireEvent.press(screen.getByText('Undo')); });
    expect(screen.getByText('Could not undo that. Open Activity to remove it.')).toBeTruthy();
    expect(screen.getByText('Saved')).toBeTruthy();
});

it('rejects late transcripts and final results after cancellation', async () => {
    const screen = await startCapture();
    const id = mockStart.mock.calls[0][0];
    fireEvent.press(screen.getByText('Cancel recording'));
    act(() => mockTranscript({ id, text: '£15 at Tesco' }));
    await act(async () => resolveSpeech('£15 at Tesco'));
    expect(mockCancel).toHaveBeenCalledWith(id); expect(mockSave).not.toHaveBeenCalled();
    expect(screen.queryByText('£15 at Tesco')).toBeNull();
});

it.each(['lock', 'switch account', 'unmount', 'another screen opens'])('never saves a capture after %s', async change => {
    const screen = await startCapture();
    if (change === 'lock') { mockUnlocked = false; screen.rerender(<VoiceExpenseRoute />); }
    if (change === 'switch account') { mockUser = { id: 'user-2' }; screen.rerender(<VoiceExpenseRoute />); }
    if (change === 'unmount') screen.unmount();
    if (change === 'another screen opens') { mockFocused = false; screen.rerender(<VoiceExpenseRoute />); }
    await act(async () => resolveSpeech('£15 at Tesco'));
    expect(mockCancel).toHaveBeenCalled(); expect(mockSave).not.toHaveBeenCalled();
});

it('cancels on background without treating a permission overlay as background', async () => {
    const spy = jest.spyOn(AppState, 'addEventListener');
    const screen = await startCapture();
    const listener = spy.mock.calls.find(([type]) => type === 'change')![1];
    act(() => listener('inactive')); expect(mockCancel).not.toHaveBeenCalled();
    act(() => listener('background')); expect(mockCancel).toHaveBeenCalled();
    await act(async () => resolveSpeech('£15 at Tesco')); expect(mockSave).not.toHaveBeenCalled();
    screen.unmount();
});

it('times out a stalled save as uncertain and invalidates late work', async () => {
    jest.useFakeTimers();
    try {
        mockSave.mockImplementation(() => new Promise(() => {}));
        const screen = await startCapture();
        await act(async () => resolveSpeech('£15 at Tesco'));
        const stillCurrent = mockSave.mock.calls[0][2];
        expect(stillCurrent()).toBe(true);
        await act(async () => jest.advanceTimersByTime(55_001));
        expect(screen.getByText('Check your Activity')).toBeTruthy();
        expect(stillCurrent()).toBe(false);
        expect(screen.queryByText('Try speaking again')).toBeNull();
        screen.unmount();
    } finally { jest.useRealTimers(); }
});

it('does not offer a new recording after an uncertain save', async () => {
    mockSave.mockRejectedValue(new SiriSaveUnconfirmedError('Check Activity before recording this purchase again.'));
    const screen = await startCapture();
    await act(async () => resolveSpeech('£15 at Tesco'));
    expect(screen.getByText('Check your Activity')).toBeTruthy();
    expect(screen.queryByText('Try speaking again')).toBeNull();
    fireEvent.press(screen.getByText('Open Stash'));
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)');
});

it('lets a denied microphone recover without saving', async () => {
    mockStart.mockRejectedValue(new Error('Allow Microphone access for Stash in Settings to speak an expense.'));
    const screen = await startCapture();
    expect(screen.getByText('Open iPhone Settings')).toBeTruthy();
    expect(screen.queryByText('Try speaking again')).toBeNull();
    expect(mockSave).not.toHaveBeenCalled();
});

describe('expense journey (analytics, surface voice)', () => {
    it('a spoken expense: started when ready, one rows capture, ended saved; never the recording id', async () => {
        const screen = await startCapture();
        const opId = mockStart.mock.calls[0][0];
        await act(async () => resolveSpeech('£15 at Tesco'));
        expect(names()).toEqual(['expense_journey_started', 'expense_capture_result', 'expense_journey_ended']);
        expect(lastOf('expense_journey_started')).toMatchObject({ surface: 'voice', entry_point: 'voice_direct', start_kind: 'user_open' });
        expect(lastOf('expense_capture_result')).toMatchObject({ input_method: 'voice_dictation', outcome: 'rows', attempt_index: 1 });
        expect(lastOf('expense_journey_ended')).toMatchObject({
            outcome: 'saved', persistence: 'server_confirmed', log_delay: 'same_day', final_input_method: 'voice_dictation',
        });
        const sent = JSON.stringify(journeyEvents());
        expect(sent).not.toContain(opId);
        expect(sent).not.toContain('Tesco');
        // The save's legacy events carry the same journey.
        expect(mockSave.mock.calls[0][4]).toEqual({ journeyId: lastOf('expense_journey_started')!.journey_id, onStage: expect.any(Function) });
        screen.unmount();
    });

    it('a Siri-launched recording starts as siri_dictation', async () => {
        mockRequestId = 'authorized-journey'; authorizeVoiceExpenseLaunch(mockRequestId, 'user-1');
        render(<VoiceExpenseRoute />); await act(async () => {});
        expect(lastOf('expense_journey_started')).toMatchObject({ entry_point: 'siri_dictation' });
    });

    it('Cancel recording is a cancelled capture; Close then ends the journey abandoned', async () => {
        const screen = await startCapture();
        fireEvent.press(screen.getByText('Cancel recording'));
        await act(async () => resolveSpeech('£15 at Tesco'));
        expect(lastOf('expense_capture_result')).toMatchObject({ outcome: 'cancelled', cancel_point: 'recording' });
        fireEvent.press(screen.getByLabelText('Close voice expense'));
        expect(mockReplace).toHaveBeenCalledWith('/(tabs)');
        expect(lastOf('expense_journey_ended')).toMatchObject({ outcome: 'abandoned', exit_via: 'close_button' });
        expect(names().filter((n) => n === 'expense_capture_result')).toHaveLength(1);
    });

    it('backgrounding mid-recording is a cancel at "background"', async () => {
        const spy = jest.spyOn(AppState, 'addEventListener');
        const screen = await startCapture();
        const listener = spy.mock.calls.find(([type]) => type === 'change')![1];
        act(() => listener('background'));
        expect(lastOf('expense_capture_result')).toMatchObject({ outcome: 'cancelled', cancel_point: 'background' });
        screen.unmount();
    });

    it('a denied microphone is a capture error mic_permission', async () => {
        mockStart.mockRejectedValue(new Error('Allow Microphone access for Stash in Settings to speak an expense.'));
        await startCapture();
        expect(lastOf('expense_capture_result')).toMatchObject({ outcome: 'error', error_code: 'mic_permission' });
    });

    it('words that are not one purchase are a capture error parse_rejected', async () => {
        mockSave.mockImplementation(async (...args: any[]) => {
            args[4]?.onStage?.('parsing');
            throw new SiriInputError('Say one purchase with an amount, like £15 at Tesco.');
        });
        const screen = await startCapture();
        await act(async () => resolveSpeech('hello there'));
        expect(lastOf('expense_capture_result')).toMatchObject({ outcome: 'error', error_code: 'parse_rejected' });
        screen.unmount();
        expect(lastOf('expense_journey_ended')).toMatchObject({ outcome: 'abandoned', exit_via: 'unmount', error_count: 1, save_try_count: 0 });
        expect(names()).not.toContain('expense_save_result');
    });

    it('an offline currency read before parsing is a network capture error; the journey ends abandoned', async () => {
        mockSave.mockRejectedValue(new SiriInputError('I could not load your wallet currency. Please open Stash AI and try again.'));
        const screen = await startCapture();
        await act(async () => resolveSpeech('£15 at Tesco'));
        expect(lastOf('expense_capture_result')).toMatchObject({ outcome: 'error', error_code: 'network' });
        expect(names()).not.toContain('expense_save_result');
        screen.unmount();
        expect(lastOf('expense_journey_ended')).toMatchObject({ outcome: 'abandoned', save_try_count: 0 });
    });

    it('a write refused after it was sent is a failed save (permission), not a parse error', async () => {
        mockSave.mockImplementation(async (...args: any[]) => {
            for (const stage of ['parsing', 'parsed', 'save_sent']) args[4]?.onStage?.(stage);
            throw new SiriInputError('Please open Stash AI, sign in, and try again. Nothing was saved.');
        });
        const screen = await startCapture();
        await act(async () => resolveSpeech('£15 at Tesco'));
        expect(lastOf('expense_save_result')).toMatchObject({ outcome: 'failed', error_code: 'permission', save_try: 1 });
        expect(names()).not.toContain('expense_capture_result');
        screen.unmount();
        expect(lastOf('expense_journey_ended')).toMatchObject({ outcome: 'failed', exit_via: 'unmount' });
    });

    it('Close while recording is a cancelled capture: the native cancel that follows is never a capture error', async () => {
        let rejectSpeech: (error: unknown) => void = () => {};
        mockStart.mockImplementation(() => new Promise<string>((_, reject) => { rejectSpeech = reject; }));
        mockCancel.mockImplementation(async () => { rejectSpeech(new Error('Recording cancelled. Nothing was saved.')); });
        const screen = await startCapture();
        await act(async () => { fireEvent.press(screen.getByLabelText('Close voice expense')); });
        screen.unmount();
        await act(async () => {});
        const captures = journeyEvents().filter(([name]) => name === 'expense_capture_result');
        expect(captures).toHaveLength(1);
        expect(captures[0][1]).toMatchObject({ outcome: 'cancelled', cancel_point: 'recording' });
        expect(lastOf('expense_journey_ended')).toMatchObject({ outcome: 'abandoned', exit_via: 'close_button' });
    });

    it('Close while the sent save is in flight ends the journey unconfirmed', async () => {
        mockSave.mockImplementation((...args: any[]) => {
            for (const stage of ['parsing', 'parsed', 'save_sent']) args[4]?.onStage?.(stage);
            return new Promise(() => {});
        });
        const screen = await startCapture();
        await act(async () => resolveSpeech('£15 at Tesco'));
        await act(async () => { fireEvent.press(screen.getByLabelText('Close voice expense')); });
        expect(lastOf('expense_save_result')).toMatchObject({ outcome: 'unconfirmed', save_try: 1 });
        expect(lastOf('expense_journey_ended')).toMatchObject({ outcome: 'unconfirmed', exit_via: 'close_button' });
        screen.unmount();
    });

    it('a rejected transcript opens no save try: "Try speaking again" then a save is one try, never concurrent', async () => {
        mockSave.mockRejectedValueOnce(new SiriInputError('Say an amount, like £15 at Tesco.'));
        const screen = await startCapture();
        await act(async () => resolveSpeech('hello there'));
        fireEvent.press(screen.getByText('Try speaking again'));
        await act(async () => {});
        await act(async () => resolveSpeech('£15 at Tesco'));
        expect(screen.getByText('Saved')).toBeTruthy();
        expect(names()).toEqual(['expense_journey_started', 'expense_capture_result', 'expense_capture_result', 'expense_journey_ended']);
        expect(lastOf('expense_journey_ended')).toMatchObject({
            outcome: 'saved', save_try_count: 1, attempt_count: 2, error_count: 1, persistence: 'server_confirmed',
        });
        screen.unmount();
    });

    it('a rejected transcript, then "Type an expense instead" and a typed save: one try, never concurrent', async () => {
        mockSave.mockRejectedValue(new SiriInputError('Say one purchase with an amount.'));
        const screen = await startCapture();
        await act(async () => resolveSpeech('hmm'));
        fireEvent.press(screen.getByText('Type an expense instead'));
        screen.unmount();
        // What Quick Expense does with the continued journey (components/QuickExpenseModal.tsx).
        const quick = beginExpenseJourney({ surface: 'quick_expense', startKind: 'user_open', userId: 'user-1', entryPoint: 'voice_fallback', deferStart: true });
        quick.start();
        const saveTry = quick.beginAttempt('typed', { isFallback: true, fallbackFrom: 'voice_dictation' }).beginSave();
        expect(saveTry).toMatchObject({ n: 1, concurrent: false });
        saveTry.result({ outcome: 'server_confirmed', items: { saved: 1 } });
        quick.end();
        expect(names()).not.toContain('expense_save_result');
        expect(lastOf('expense_journey_ended')).toMatchObject({
            outcome: 'saved', save_try_count: 1, methods_path: 'voice_dictation>typed', surfaces_path: 'voice>quick_expense', error_count: 1,
        });
    });

    it('backgrounding mid-save is one unconfirmed save; the liveness rejection that follows is not a parse error', async () => {
        let rejectSave: (error: unknown) => void = () => {};
        mockSave.mockImplementation((...args: any[]) => {
            for (const stage of ['parsing', 'parsed', 'save_sent']) args[4]?.onStage?.(stage);
            return new Promise((_, reject) => { rejectSave = reject; });
        });
        const spy = jest.spyOn(AppState, 'addEventListener');
        const screen = await startCapture();
        await act(async () => resolveSpeech('£15 at Tesco'));
        const listener = spy.mock.calls.find(([type]) => type === 'change')![1];
        act(() => listener('background'));
        expect(screen.getByText('Check your Activity')).toBeTruthy();
        // performSiriAction's next liveness check fails now that the screen let go.
        await act(async () => rejectSave(new SiriInputError('Please unlock Stash AI and try again.')));
        expect(names()).toEqual(['expense_journey_started', 'expense_save_result', 'expense_journey_ended']);
        expect(lastOf('expense_save_result')).toMatchObject({ outcome: 'unconfirmed', save_try: 1 });
        expect(lastOf('expense_journey_ended')).toMatchObject({ outcome: 'unconfirmed', save_try_count: 1, error_count: 1 });
        screen.unmount();
    });

    it('a save that throws outright is a failed save with its code, not a capture error', async () => {
        mockSave.mockImplementation(async (...args: any[]) => {
            for (const stage of ['parsing', 'parsed', 'save_sent']) args[4]?.onStage?.(stage);
            throw new Error('Network request failed');
        });
        const screen = await startCapture();
        await act(async () => resolveSpeech('£15 at Tesco'));
        expect(names()).toEqual(['expense_journey_started', 'expense_save_result']);
        expect(lastOf('expense_save_result')).toMatchObject({ outcome: 'failed', error_code: 'network', save_try: 1, input_method: 'voice_dictation' });
        screen.unmount();
        expect(lastOf('expense_journey_ended')).toMatchObject({ outcome: 'failed', exit_via: 'unmount', error_code: 'network' });
    });

    it('an unconfirmed save is an unconfirmed save result and journey', async () => {
        mockSave.mockImplementation(async (...args: any[]) => {
            for (const stage of ['parsing', 'parsed', 'save_sent']) args[4]?.onStage?.(stage);
            throw new SiriSaveUnconfirmedError('Check Activity before recording this purchase again.');
        });
        await startCapture();
        await act(async () => resolveSpeech('£15 at Tesco'));
        expect(lastOf('expense_save_result')).toMatchObject({ outcome: 'unconfirmed', input_method: 'voice_dictation', save_try: 1 });
        expect(lastOf('expense_journey_ended')).toMatchObject({ outcome: 'unconfirmed' });
    });

    it('the save deadline after the write was sent is an unconfirmed save with error_code timeout', async () => {
        jest.useFakeTimers();
        try {
            mockSave.mockImplementation((...args: any[]) => {
                for (const stage of ['parsing', 'parsed', 'save_sent']) args[4]?.onStage?.(stage);
                return new Promise(() => {});
            });
            const screen = await startCapture();
            await act(async () => resolveSpeech('£15 at Tesco'));
            await act(async () => jest.advanceTimersByTime(55_001));
            expect(lastOf('expense_save_result')).toMatchObject({ outcome: 'unconfirmed', error_code: 'timeout' });
            expect(lastOf('expense_journey_ended')).toMatchObject({ outcome: 'unconfirmed', error_code: 'timeout' });
            screen.unmount();
        } finally { jest.useRealTimers(); }
    });

    it('the deadline before the write was sent is a capture timeout: nothing was saved', async () => {
        jest.useFakeTimers();
        try {
            mockSave.mockImplementation(() => new Promise(() => {}));
            const screen = await startCapture();
            await act(async () => resolveSpeech('£15 at Tesco'));
            await act(async () => jest.advanceTimersByTime(55_001));
            expect(lastOf('expense_capture_result')).toMatchObject({ outcome: 'error', error_code: 'timeout' });
            expect(names()).not.toContain('expense_save_result');
            expect(lastOf('expense_journey_ended')).toMatchObject({ outcome: 'abandoned', save_try_count: 0 });
            screen.unmount();
        } finally { jest.useRealTimers(); }
    });

    it('"Type an expense instead" hands the journey to Quick Expense, which continues it', async () => {
        mockSave.mockRejectedValue(new SiriInputError('Say one purchase with an amount.'));
        const screen = await startCapture();
        await act(async () => resolveSpeech('hmm'));
        fireEvent.press(screen.getByText('Type an expense instead'));
        // The navigation is byte-for-byte the pre-analytics one: no route param.
        expect(mockReplace).toHaveBeenCalledWith('/quick-expense');
        expect(mockReplace.mock.calls.every(([href]) => !String(href).includes('?'))).toBe(true);
        screen.unmount();
        // Closing the voice screen did not end it: Quick Expense picks it up.
        expect(names()).not.toContain('expense_journey_ended');
        const started = lastOf('expense_journey_started')!;
        const quick = beginExpenseJourney({ surface: 'quick_expense', startKind: 'user_open', userId: 'user-1', entryPoint: 'voice_fallback', deferStart: true });
        expect(quick.id).toBe(started.journey_id);
        quick.start();
        expect(names().filter((n) => n === 'expense_journey_started')).toHaveLength(1);
        quick.end({ exitVia: 'close_button' });
        expect(lastOf('expense_journey_ended')).toMatchObject({ surfaces_path: 'voice>quick_expense', entry_point: 'voice_direct' });
    });
});
