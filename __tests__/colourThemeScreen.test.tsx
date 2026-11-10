/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * The colour theme screen: closed on binaries without themes, names never cut
 * off, the selected theme exposed to screen readers, and a plain figure picked
 * on White or Black handed back to emerald when the user returns to Stash.
 */
import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';

let mockAvailable = true;
let mockTheme: 'stash' | 'white' | 'black' = 'white';
const mockSetAppTheme = jest.fn();
const mockRedirect = jest.fn();
const mockRefreshWidget = jest.fn(() => Promise.resolve());

jest.mock('expo-haptics', () => ({ selectionAsync: () => Promise.resolve() }));
jest.mock('expo-router', () => {
    const Screen = () => null;
    return {
        Redirect: (props: { href: string }) => { mockRedirect(props.href); return null; },
        Stack: { Screen },
        router: { canGoBack: () => true, back: jest.fn(), replace: jest.fn() },
    };
});
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: require('react-native').View }));
jest.mock('lucide-react-native', () => ({ ArrowLeft: () => null, Check: () => null }));
jest.mock('../lib/analytics', () => ({ Analytics: { colourThemeChanged: jest.fn() } }));
jest.mock('../lib/i18n/translationStore', () => ({ translateUiString: (s: string) => s }));
jest.mock('../lib/widgetSnapshot', () => ({ refreshWidgetSnapshot: () => mockRefreshWidget() }));
jest.mock('../components/Text', () => ({ Text: require('react-native').Text }));
jest.mock('../components/Pressable', () => ({ Pressable: require('react-native').Pressable }));
jest.mock('../lib/theme/appTheme', () => ({
    THEMES: [
        { id: 'stash', label: 'Stash' },
        { id: 'white', label: 'White' },
        { id: 'black', label: 'Black' },
    ],
    themesAvailable: () => mockAvailable,
    useAppTheme: () => mockTheme,
    setAppTheme: (t: string) => mockSetAppTheme(t),
}));

import ColourThemeScreen, { themeChipsStacked } from '../app/profile/colour-theme';
import {
    PLAIN_SAFE_TO_SPEND_COLOR,
    __resetSafeToSpendColorCache,
    getSafeToSpendColorSync,
    setSafeToSpendColor,
} from '../lib/safeToSpendColor';

/** Renders and lets the stored safe-to-spend colour load. */
async function renderScreen() {
    const utils = render(<ColourThemeScreen />);
    await act(async () => {});
    return utils;
}

beforeEach(() => {
    mockAvailable = true;
    mockTheme = 'white';
    mockSetAppTheme.mockClear();
    mockRedirect.mockClear();
    mockRefreshWidget.mockClear();
    __resetSafeToSpendColorCache();
});

test('an old binary reaching the screen by link is sent home and cannot set a theme', () => {
    mockAvailable = false;
    const { queryByTestId } = render(<ColourThemeScreen />);
    expect(mockRedirect).toHaveBeenCalledWith('/(tabs)');
    expect(queryByTestId('colour-theme.black')).toBeNull();
});

test('marks the applied theme as selected for screen readers, with no Default or New labels', async () => {
    const { getByTestId, queryByText } = await renderScreen();
    expect(getByTestId('colour-theme.white').props.accessibilityState).toMatchObject({ selected: true, checked: true });
    expect(getByTestId('colour-theme.stash').props.accessibilityState).toMatchObject({ selected: false });
    expect(queryByText('Default')).toBeNull();
    expect(queryByText('New')).toBeNull();
});

test('picking a theme applies it', async () => {
    const { getByTestId } = await renderScreen();
    fireEvent.press(getByTestId('colour-theme.black'));
    expect(mockSetAppTheme).toHaveBeenCalledWith('black');
});

test('a plain figure picked on White or Black goes back to emerald on Stash', async () => {
    await setSafeToSpendColor(PLAIN_SAFE_TO_SPEND_COLOR);
    mockTheme = 'black';
    const { getByTestId } = await renderScreen();
    await act(async () => { fireEvent.press(getByTestId('colour-theme.stash')); });
    expect(mockSetAppTheme).toHaveBeenCalledWith('stash');
    expect(getSafeToSpendColorSync()).toBeNull();
});

test('a coloured figure is kept when returning to Stash', async () => {
    await setSafeToSpendColor('#F472B6');
    const { getByTestId } = await renderScreen();
    await act(async () => { fireEvent.press(getByTestId('colour-theme.stash')); });
    expect(getSafeToSpendColorSync()).toBe('#F472B6');
});

describe('theme chips', () => {
    const EN = ['Stash', 'White', 'Black'];

    it('stay three in a row on a 375pt phone and up at normal text size', () => {
        expect(themeChipsStacked(375, 1, EN)).toBe(false);
        expect(themeChipsStacked(390, 1, EN)).toBe(false);
        expect(themeChipsStacked(430, 1, EN)).toBe(false);
    });

    it('become full-width rows when a name would not fit', () => {
        expect(themeChipsStacked(320, 1, EN)).toBe(true);
        expect(themeChipsStacked(390, 1.5, EN)).toBe(true);
        expect(themeChipsStacked(390, 1, ['Stash', 'Weiß', 'Schwarz'])).toBe(true);
    });
});
