// Goal detail › Edit target (components/GoalTargetSheet.tsx). The write is
// replaced; the rules and copy are the real ones. Covers the acceptance case
// (£500 target, £100 saved → £650), Cancel, failure + retry with the draft
// kept, repeated taps, the reached warning, validation and offline.

import React from 'react';
import { Alert, Text as RNText } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { GoalTargetSheet, type GoalTargetSheetGoal } from '../components/GoalTargetSheet';
import { stripIsolates } from '../lib/currencyBidi';

jest.mock('expo-haptics', () => ({
    notificationAsync: jest.fn(() => Promise.resolve()),
    NotificationFeedbackType: { Success: 'success', Error: 'error' },
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/TextInput', () => ({ TextInput: jest.requireActual('react-native').TextInput }));
let mockOnline = true;
jest.mock('../context/NetworkContext', () => ({ useNetwork: () => ({ isOnline: mockOnline }) }));
const mockUpdate = jest.fn();
jest.mock('../lib/goals', () => ({ updateGoalTarget: (...args: unknown[]) => mockUpdate(...args) }));

const goal: GoalTargetSheetGoal = {
    id: 'g1', name: 'New watch', emoji: '⌚', target_amount: 500, current_amount: 100, currency: 'GBP', retentionDays: 30,
};

const textOf = (id: string) => stripIsolates(String(screen.getByTestId(id).props.children));
const allText = () => stripIsolates(screen.UNSAFE_getAllByType(RNText).map((t) => [t.props.children].flat().join('')).join(' | '));
const input = () => screen.getByTestId('goal-target-input');
const saveLabel = () => stripIsolates(String(screen.getByTestId('goal-target-save').findByType(RNText).props.children));
const settle = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

function renderSheet(over: Partial<GoalTargetSheetGoal> = {}) {
    const onClose = jest.fn();
    const onSaved = jest.fn();
    render(<GoalTargetSheet goal={{ ...goal, ...over }} onClose={onClose} onSaved={onSaved} />);
    return { onClose, onSaved };
}

beforeEach(() => {
    jest.clearAllMocks();
    mockOnline = true;
});

it('renders nothing while closed', () => {
    render(<GoalTargetSheet goal={null} onClose={jest.fn()} onSaved={jest.fn()} />);
    expect(screen.queryByTestId('goal-target-overlay')).toBeNull();
});

it('prefills the saved target with its currency and labels target vs saved', () => {
    renderSheet();
    expect(input().props.value).toBe('500');
    expect(input().props.keyboardType).toBe('decimal-pad');
    expect(input().props.accessibilityLabel).toBe('Target amount in GBP');
    expect(allText()).toContain('Target amount');
    expect(allText()).toContain('GBP');
    expect(allText()).toContain('Saved so far');
    expect(saveLabel()).toBe('Save changes');
});

it('£500 → £650 with £100 saved: previews £550 to go, saves only the target, then closes', async () => {
    mockUpdate.mockResolvedValue({ ok: true, targetAmount: 650, currentAmount: 100, completedAt: null });
    const { onClose, onSaved } = renderSheet();
    fireEvent.changeText(input(), '650');
    expect(allText()).toContain('£100.00 · unchanged');
    expect(allText()).toContain('£550.00');
    expect(allText()).toContain('15% complete');
    expect(screen.queryByTestId('goal-target-status')).toBeNull();

    fireEvent.press(screen.getByTestId('goal-target-save'));
    await settle();
    expect(mockUpdate).toHaveBeenCalledWith('g1', 650);
    expect(onSaved).toHaveBeenCalledWith({ ok: true, targetAmount: 650, currentAmount: 100, completedAt: null });
    expect(onClose).toHaveBeenCalled();
});

it('repeated taps while saving send one request', async () => {
    let resolve: (v: unknown) => void = () => {};
    mockUpdate.mockReturnValue(new Promise((r) => { resolve = r; }));
    renderSheet();
    fireEvent.changeText(input(), '650');
    fireEvent.press(screen.getByTestId('goal-target-save'));
    fireEvent.press(screen.getByTestId('goal-target-save'));
    fireEvent(input(), 'submitEditing');
    expect(mockUpdate).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('goal-target-save').props.accessibilityState).toEqual({ disabled: true, busy: true });
    await act(async () => { resolve({ ok: true, targetAmount: 650, currentAmount: 100, completedAt: null }); });
});

it('a failed save keeps the draft, says nothing changed, and retries', async () => {
    mockUpdate.mockResolvedValueOnce({ ok: false, reason: 'failed' });
    const { onClose, onSaved } = renderSheet();
    fireEvent.changeText(input(), '650');
    fireEvent.press(screen.getByTestId('goal-target-save'));
    await settle();
    expect(onSaved).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(input().props.value).toBe('650');
    expect(textOf('goal-target-failure')).toBe('Couldn’t save the new target. Nothing changed. Your £650.00 is still here.');
    expect(saveLabel()).toBe('Try again');

    mockUpdate.mockResolvedValueOnce({ ok: true, targetAmount: 650, currentAmount: 100, completedAt: null });
    fireEvent.press(screen.getByTestId('goal-target-save'));
    await settle();
    expect(mockUpdate).toHaveBeenCalledTimes(2);
    expect(onSaved).toHaveBeenCalled();
});

it('a write the database refused (not the owner) says so and does not close', async () => {
    mockUpdate.mockResolvedValue({ ok: false, reason: 'not_allowed' });
    const { onClose } = renderSheet();
    fireEvent.changeText(input(), '650');
    fireEvent.press(screen.getByTestId('goal-target-save'));
    await settle();
    expect(textOf('goal-target-failure')).toBe('Only the goal’s owner can change its target.');
    expect(onClose).not.toHaveBeenCalled();
});

it('lowering to below what is saved warns before saving that the goal becomes reached', () => {
    renderSheet();
    fireEvent.changeText(input(), '80');
    expect(textOf('goal-target-status')).toBe(
        'This marks the goal as reached. Your £100.00 stays saved. Reached goals are tidied away after 30 days.',
    );
});

it('raising a reached goal says it reopens', () => {
    renderSheet({ current_amount: 500 });
    fireEvent.changeText(input(), '650');
    expect(textOf('goal-target-status')).toBe('This reopens the goal. £150.00 still to save.');
});

it.each([
    ['0', 'Enter a target above 0, like 650'],
    ['-20', 'Enter a target above 0, like 650'],
    ['abc', 'Enter the target as a number, like 650'],
])('%p shows one line naming the fix and is never sent', async (raw, line) => {
    renderSheet();
    fireEvent.changeText(input(), raw);
    expect(textOf('goal-target-error')).toBe(line);
    fireEvent.press(screen.getByTestId('goal-target-save'));
    await settle();
    expect(mockUpdate).not.toHaveBeenCalled();
});

it('a blank field is only an error once Save is tried', async () => {
    renderSheet();
    fireEvent.changeText(input(), '');
    expect(screen.queryByTestId('goal-target-error')).toBeNull();
    fireEvent.press(screen.getByTestId('goal-target-save'));
    await settle();
    expect(textOf('goal-target-error')).toBe('Enter a target amount, like 650');
    expect(mockUpdate).not.toHaveBeenCalled();
});

it('Save with no change just closes, without a write', async () => {
    const { onClose } = renderSheet();
    fireEvent.press(screen.getByTestId('goal-target-save'));
    await settle();
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
});

it('Cancel with no edit closes; with an edit it asks before discarding', () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const first = renderSheet();
    fireEvent.press(screen.getByTestId('goal-target-cancel'));
    expect(first.onClose).toHaveBeenCalled();
    expect(alert).not.toHaveBeenCalled();
    screen.unmount();

    const second = renderSheet();
    fireEvent.changeText(input(), '650');
    fireEvent.press(screen.getByTestId('goal-target-cancel'));
    expect(second.onClose).not.toHaveBeenCalled();
    expect(alert).toHaveBeenCalledWith('Discard your new target?', 'The goal keeps its current target.', expect.any(Array));
    const buttons = alert.mock.calls[0][2] as { text: string; onPress?: () => void }[];
    expect(buttons.map((b) => b.text)).toEqual(['Keep editing', 'Discard']);
    act(() => { buttons[1].onPress?.(); });
    expect(second.onClose).toHaveBeenCalled();
    expect(mockUpdate).not.toHaveBeenCalled();
});

it('offline: Save is disabled with one line why, and the draft stays', async () => {
    mockOnline = false;
    renderSheet();
    fireEvent.changeText(input(), '650');
    expect(screen.getByTestId('goal-target-offline')).toBeTruthy();
    expect(screen.getByTestId('goal-target-save').props.accessibilityState).toEqual({ disabled: true, busy: false });
    fireEvent.press(screen.getByTestId('goal-target-save'));
    await settle();
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(input().props.value).toBe('650');
});
