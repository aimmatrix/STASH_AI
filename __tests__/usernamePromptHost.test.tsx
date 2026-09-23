/**
 * __tests__/usernamePromptHost.test.tsx
 *
 * D17 dropped the sign-up username gate for accounts created after
 * 2026-05-18, but every invite link is built from a username. An invite share
 * with no username now asks for one through this host (lib/usernamePrompt.ts)
 * instead of an alert with only an OK button. Pins: a request shows the
 * username form; saving resolves 'saved', closing resolves 'cancelled'; with
 * no host mounted the request is 'unavailable'.
 */
import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';

jest.mock('../components/UsernameGate', () => {
    const { Pressable, Text, View } = jest.requireActual('react-native');
    return {
        UsernameForm: ({ title, onSuccess, onCancel }: { title?: string; onSuccess?: () => void; onCancel?: () => void }) => (
            <View>
                <Text>{title}</Text>
                <Pressable accessibilityLabel="Save username" onPress={onSuccess}><Text>Save</Text></Pressable>
                <Pressable accessibilityLabel="Cancel" onPress={onCancel}><Text>Cancel</Text></Pressable>
            </View>
        ),
    };
});

import { UsernamePromptHost } from '../components/UsernamePromptHost';
import { promptForUsername } from '../lib/usernamePrompt';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it('is unavailable with no host mounted', async () => {
    await expect(promptForUsername()).resolves.toBe('unavailable');
});

it('shows the username form and resolves saved once a username is saved', async () => {
    const ui = render(<UsernamePromptHost />);
    let result: string | undefined;
    await act(async () => { void promptForUsername().then((r) => { result = r; }); });
    expect(ui.getByText('Pick a username')).toBeTruthy();

    // A second request while the form is open joins the first.
    let second: string | undefined;
    await act(async () => { void promptForUsername().then((r) => { second = r; }); });

    fireEvent.press(ui.getByLabelText('Save username'));
    await act(async () => { jest.runAllTimers(); });
    expect(result).toBe('saved');
    expect(second).toBe('saved');
});

it('resolves cancelled when the form is closed', async () => {
    const ui = render(<UsernamePromptHost />);
    let result: string | undefined;
    await act(async () => { void promptForUsername().then((r) => { result = r; }); });
    fireEvent.press(ui.getByLabelText('Cancel'));
    await act(async () => { jest.runAllTimers(); });
    expect(result).toBe('cancelled');
});

it('an unmount (sign-out) with the form open resolves cancelled and unregisters', async () => {
    const ui = render(<UsernamePromptHost />);
    let result: string | undefined;
    await act(async () => { void promptForUsername().then((r) => { result = r; }); });
    ui.unmount();
    await act(async () => { await Promise.resolve(); });
    expect(result).toBe('cancelled');
    await expect(promptForUsername()).resolves.toBe('unavailable');
});

it('a sheet that never shows (iOS will not present over another modal) resolves unavailable, not never', async () => {
    const ui = render(<UsernamePromptHost />);
    let result: string | undefined;
    await act(async () => { void promptForUsername().then((r) => { result = r; }); });
    await act(async () => { jest.advanceTimersByTime(2500); });
    expect(result).toBe('unavailable');
    ui.unmount();
});

it('a sheet that shows is not given up on while the person types', async () => {
    const ui = render(<UsernamePromptHost />);
    let result: string | undefined;
    await act(async () => { void promptForUsername().then((r) => { result = r; }); });
    const { Modal } = jest.requireActual('react-native') as typeof import('react-native');
    await act(async () => { ui.UNSAFE_getByType(Modal).props.onShow?.(); });
    await act(async () => { jest.advanceTimersByTime(60_000); });
    expect(result).toBeUndefined();
    fireEvent.press(ui.getByLabelText('Save username'));
    await act(async () => { jest.runAllTimers(); });
    expect(result).toBe('saved');
});

it('is mounted by the root layout for a real account', () => {
    const fs = jest.requireActual('fs') as typeof import('fs');
    const path = jest.requireActual('path') as typeof import('path');
    const layout = fs.readFileSync(path.join(__dirname, '..', 'app', '_layout.tsx'), 'utf8');
    const modal = layout.slice(layout.indexOf('const modal = ('), layout.indexOf('const vaulted ='));
    expect(modal).toContain('{realUserId ? <UsernamePromptHost /> : null}');
});

it('the share card closes its own modal before asking for a username', () => {
    const fs = jest.requireActual('fs') as typeof import('fs');
    const path = jest.requireActual('path') as typeof import('path');
    const sheet = fs.readFileSync(path.join(__dirname, '..', 'components', 'share', 'ShareProfileSheet.tsx'), 'utf8');
    expect(sheet).toMatch(/if \(!username\) \{[\s\S]*?onClose\(\);\s*setTimeout\(\(\) => \{ void shareInvite\(username, nickname, 'share_card'\); \}, 450\);\s*return;\s*\}/);
});
