import React from 'react';
import { AppState } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';
import VoiceExpenseRoute from '../app/voice-expense';
import { authorizeVoiceExpenseLaunch } from '../lib/voiceExpenseLaunch';
import { SiriSaveUnconfirmedError } from '../lib/siriActions';
import { setExpenseAudioActivity } from '../lib/voice/expenseAudioGuard';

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
jest.mock('expo-crypto', () => ({ randomUUID: () => `12345678-1234-1234-1234-${String(++mockSequence).padStart(12, '0')}` }));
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
jest.mock('../lib/siriActions', () => {
    const { SiriInputError } = jest.requireActual('../lib/siriExpense');
    return { SiriSaveUnconfirmedError: class extends SiriInputError {}, performSiriAction: (...args: unknown[]) => mockSave(...args) };
});

beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: jest.fn() });
    mockUser = { id: 'user-1' }; mockUnlocked = true; mockFocused = true; mockOnboarded = true; mockRequestId = undefined;
    setExpenseAudioActivity('solon-call', false); setExpenseAudioActivity('whisper-recording', false);
    mockStart.mockImplementation(() => new Promise<string>(resolve => { resolveSpeech = resolve; }));
    mockSave.mockResolvedValue({ reply: 'Logged 15.00 British pounds at Tesco from your manual wallet.' });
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
    expect(mockSave).toHaveBeenCalledWith(expect.objectContaining({ id, action: 'expense', text: 'I just spent £15 at Tesco. Log that' }), 'user-1', expect.any(Function));
    expect(screen.getByText('Expense saved')).toBeTruthy();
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
