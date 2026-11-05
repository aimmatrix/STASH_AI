/**
 * components/NotificationPrePrompt.tsx: the bottom sheet before the OS
 * notification prompt. Its button names the reminder time (stored, else the
 * 20:30 default), its preview shows the reminder's real words, and there is no
 * X button: "Not now" and the scrim are the ways out.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import React from 'react';
import { StyleSheet } from 'react-native';
import { act, fireEvent, render, waitFor, within } from '@testing-library/react-native';

const mockLoad = jest.fn();

jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
jest.mock('../components/ScreenOverlay', () => ({
    ScreenOverlay: ({ visible, children }: { visible: boolean; children: React.ReactNode }) => (visible ? children : null),
    useScreenOverlaySafeInsets: () => ({ top: 0, bottom: 20, left: 0, right: 0 }),
}));
jest.mock('../lib/loggingReminder', () => ({
    DEFAULT_REMINDER: { hour: 20, minute: 30 },
    loadLoggingReminder: (id: string) => mockLoad(id),
    reminderWords: () => ({ title: 'TITLE FROM REMINDER', body: 'BODY FROM REMINDER' }),
}));

import { NotificationPrePrompt, formatReminderTime } from '../components/NotificationPrePrompt';

const expectedLabel = (h: number, m: number) => `Remind me at ${formatReminderTime(h, m)}`;

beforeEach(() => {
    jest.clearAllMocks();
    mockLoad.mockResolvedValue(null);
});

it('offers the 20:30 default and the reminder\'s own words when nothing is stored', async () => {
    const view = render(<NotificationPrePrompt visible onEnable={jest.fn()} onDismiss={jest.fn()} />);
    expect(view.getByText(expectedLabel(20, 30))).toBeTruthy();
    expect(view.getByText('TITLE FROM REMINDER')).toBeTruthy();
    expect(view.getByText('BODY FROM REMINDER')).toBeTruthy();
    expect(view.getByText('One nudge each evening')).toBeTruthy();
    await waitFor(() => expect(mockLoad).toHaveBeenCalledWith('u1'));
});

it('names the stored time', async () => {
    mockLoad.mockResolvedValue({ enabled: false, hour: 7, minute: 15 });
    const view = render(<NotificationPrePrompt visible onEnable={jest.fn()} onDismiss={jest.fn()} />);
    await waitFor(() => expect(view.getByText(expectedLabel(7, 15))).toBeTruthy());
});

it('has no X button and wires enable and skip', async () => {
    const onEnable = jest.fn();
    const onDismiss = jest.fn();
    const view = render(<NotificationPrePrompt visible onEnable={onEnable} onDismiss={onDismiss} />);
    expect(view.queryByLabelText('Dismiss notification prompt')).toBeNull();
    await waitFor(() => expect(view.getByLabelText(expectedLabel(20, 30)).props.accessibilityState).toEqual({ disabled: false }));
    fireEvent.press(view.getByLabelText(expectedLabel(20, 30)));
    expect(onEnable).toHaveBeenCalledTimes(1);
    expect(onEnable).toHaveBeenCalledWith({ hour: 20, minute: 30 });
    fireEvent.press(view.getByText('Not now'));
    expect(onDismiss).toHaveBeenCalledTimes(1);
});

it('renders nothing while hidden', () => {
    const view = render(<NotificationPrePrompt visible={false} onEnable={jest.fn()} onDismiss={jest.fn()} />);
    expect(view.toJSON()).toBeNull();
});

it('passes the time it shows to onEnable, and waits for the stored time before it can be tapped', async () => {
    let resolveLoad: (v: unknown) => void = () => {};
    mockLoad.mockReturnValue(new Promise(resolve => { resolveLoad = resolve; }));
    const onEnable = jest.fn();
    const view = render(<NotificationPrePrompt visible onEnable={onEnable} onDismiss={jest.fn()} />);
    // Still reading: the default is on screen but the button is inert.
    fireEvent.press(view.getByText(expectedLabel(20, 30)));
    expect(onEnable).not.toHaveBeenCalled();
    await act(async () => { resolveLoad({ enabled: true, hour: 7, minute: 15 }); });
    fireEvent.press(view.getByText(expectedLabel(7, 15)));
    expect(onEnable).toHaveBeenCalledTimes(1);
    expect(onEnable).toHaveBeenCalledWith({ hour: 7, minute: 15 });
});

it('a failed read resolves to the default and enables the button', async () => {
    mockLoad.mockRejectedValue(new Error('storage down'));
    const onEnable = jest.fn();
    const view = render(<NotificationPrePrompt visible onEnable={onEnable} onDismiss={jest.fn()} />);
    await waitFor(() => expect(view.getByLabelText(expectedLabel(20, 30)).props.accessibilityState).toEqual({ disabled: false }));
    fireEvent.press(view.getByText(expectedLabel(20, 30)));
    expect(onEnable).toHaveBeenCalledWith({ hour: 20, minute: 30 });
});

// Large accessibility text: a fixed-height button clipped "Remind me at 20:30"
// to "Remind me at 20:". Buttons must grow with their text, and the sheet must
// scroll instead of pushing its top off the screen.
describe('NotificationPrePrompt at large text sizes', () => {
    const src = readFileSync(join(__dirname, '../components/NotificationPrePrompt.tsx'), 'utf8');
    const block = (name: string) => src.slice(src.indexOf(`    ${name}: {`), src.indexOf('},', src.indexOf(`    ${name}: {`)));

    test('buttons use a minimum height, never a fixed one', () => {
        for (const name of ['primaryBtn', 'secondaryBtn']) {
            expect(block(name)).toMatch(/minHeight:/);
            expect(block(name)).not.toMatch(/(^|[^a-zA-Z])height:/m);
        }
    });

    test('button labels are centred so a wrapped label still reads as one button', () => {
        expect(block('primaryBtnText')).toMatch(/textAlign: 'center'/);
        expect(block('secondaryBtnText')).toMatch(/textAlign: 'center'/);
    });

    test('the sheet scrolls and stays below the status bar', () => {
        expect(src).toMatch(/<ScrollView[\s\S]*?style=\{styles\.scroll\}/);
        expect(block('sheet')).toMatch(/maxHeight: '100%'/);
        expect(block('scroll')).toMatch(/flexGrow: 0/);
        expect(block('scroll')).toMatch(/flexShrink: 1/);
        expect(block('scroll')).not.toMatch(/flex: 1/);
        expect(src).toMatch(/styles\.backdrop, \{ paddingTop: insets\.top \}/);
    });
});

describe('NotificationPrePrompt text size', () => {
    const { Dimensions } = jest.requireActual('react-native') as typeof import('react-native');
    const setFontScale = (fontScale: number) =>
        jest.spyOn(Dimensions, 'get').mockImplementation(() => ({ width: 390, height: 844, scale: 3, fontScale }));
    afterEach(() => jest.restoreAllMocks());

    it('at the default text size the sheet is not a scroll view', () => {
        setFontScale(1);
        const view = render(<NotificationPrePrompt visible onEnable={jest.fn()} onDismiss={jest.fn()} />);
        expect(view.queryByTestId('notif-prompt-scroll')).toBeNull();
        expect(view.getByText('One nudge each evening')).toBeTruthy();
    });

    it('just below the threshold it is still not a scroll view', () => {
        setFontScale(1.49);
        const view = render(<NotificationPrePrompt visible onEnable={jest.fn()} onDismiss={jest.fn()} />);
        expect(view.queryByTestId('notif-prompt-scroll')).toBeNull();
    });

    it('at large text the content and both buttons sit inside the one bounded scroll view', () => {
        setFontScale(3.1);
        const onEnable = jest.fn();
        const onDismiss = jest.fn();
        const view = render(<NotificationPrePrompt visible onEnable={onEnable} onDismiss={onDismiss} />);
        const scroll = view.getByTestId('notif-prompt-scroll');
        const flat = StyleSheet.flatten(scroll.props.style);
        expect(flat.flexShrink).toBe(1);
        expect(flat.flex).toBeUndefined();
        expect(StyleSheet.flatten(scroll.props.contentContainerStyle).flex).toBeUndefined();
        const inside = within(scroll);
        expect(inside.getByText('One nudge each evening')).toBeTruthy();
        expect(inside.getByText('Not now')).toBeTruthy();
        expect(inside.getByText(expectedLabel(20, 30))).toBeTruthy();
    });

    it('the skip button is found by its visible text, at both sizes', () => {
        for (const scale of [1, 3.1]) {
            setFontScale(scale);
            const onDismiss = jest.fn();
            const view = render(<NotificationPrePrompt visible onEnable={jest.fn()} onDismiss={onDismiss} />);
            expect(view.queryByLabelText('Skip for now')).toBeNull();
            fireEvent.press(view.getByRole('button', { name: 'Not now' }));
            expect(onDismiss).toHaveBeenCalledTimes(1);
            view.unmount();
        }
    });
});
