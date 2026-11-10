/* eslint-disable @typescript-eslint/no-require-imports */
import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';

import { StashDockTabBar } from '../components/StashDockTabBar';

let mockPro = { viewerIsPro: true, proStatusLoading: false };
const mockPush = jest.fn();
jest.mock('expo-haptics', () => ({ selectionAsync: () => Promise.resolve() }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('../context/ProStatusContext', () => ({ useProStatus: () => mockPro }));
jest.mock('../lib/stashPet/demoServer', () => ({ STASH_PET_DEMO: false }));
jest.mock('../lib/i18n/translationStore', () => ({ translateUiString: (s: string) => s }));
jest.mock('../components/Text', () => ({ Text: require('react-native').Text }));
jest.mock('../components/Pressable', () => ({ Pressable: require('react-native').Pressable }));
jest.mock('../components/stashBot/StashBotFace', () => ({ StashBotFace: () => null, StashBotMark: () => null }));
let mockTheme = 'stash';
jest.mock('../lib/theme/appTheme', () => ({ useAppTheme: () => mockTheme }));

const NAMES = ['index', 'goals', 'calendar', 'chat', 'spending', 'profile', 'audit'];
const TITLES: Record<string, string> = { index: 'Dashboard', goals: 'Goals', chat: 'Chat', profile: 'Profile' };
const TEST_IDS: Record<string, string> = { index: 'tab.home', goals: 'tab.goals', chat: 'tab.chat', profile: 'tab.profile' };

function setup(focused = 'index', badges: Record<string, number> = {}, tabBarPosition: 'bottom' | 'right' = 'bottom') {
    const routes = NAMES.map((name) => ({ key: `${name}-k`, name, params: undefined }));
    const descriptors = Object.fromEntries(
        routes.map((r) => [
            r.key,
            { options: { title: TITLES[r.name] ?? r.name, tabBarButtonTestID: TEST_IDS[r.name], tabBarBadge: badges[r.name], tabBarPosition } },
        ]),
    );
    const emit = jest.fn(() => ({ defaultPrevented: false }));
    const navigate = jest.fn();
    const props = {
        state: { index: NAMES.indexOf(focused), routes, key: 'tabs' },
        descriptors,
        navigation: { emit, navigate },
        insets: { top: 0, bottom: 34, left: 0, right: 0 },
    } as unknown as Parameters<typeof StashDockTabBar>[0];
    return { ...render(<StashDockTabBar {...props} />), emit, navigate };
}

beforeEach(() => {
    mockPro = { viewerIsPro: true, proStatusLoading: false };
    mockPush.mockClear();
    mockTheme = 'stash';
});

test('shows only the four tabs, with Stash Bot between Goals and Chat for Pro', () => {
    const { getAllByRole, queryByText, getByTestId } = setup();
    const order = getAllByRole(/tab|button/).map((n) => n.props.testID);
    expect(order).toEqual(['tab.home', 'tab.goals', 'tab.stashbot', 'tab.chat', 'tab.profile']);
    expect(queryByText('calendar')).toBeNull();
    fireEvent.press(getByTestId('tab.stashbot'));
    expect(mockPush).toHaveBeenCalledWith('/stash');
});

test('hides Stash Bot when the viewer cannot use it', () => {
    mockPro = { viewerIsPro: false, proStatusLoading: false };
    expect(setup().queryByTestId('tab.stashbot')).toBeNull();
    mockPro = { viewerIsPro: true, proStatusLoading: true };
    expect(setup().queryByTestId('tab.stashbot')).toBeNull();
});

test('a tab press emits tabPress and navigates only to a different tab', () => {
    const { getByTestId, emit, navigate } = setup('index');
    fireEvent.press(getByTestId('tab.chat'));
    expect(emit).toHaveBeenCalledWith({ type: 'tabPress', target: 'chat-k', canPreventDefault: true });
    expect(navigate).toHaveBeenCalledWith('chat', undefined);
    navigate.mockClear();
    fireEvent.press(getByTestId('tab.home'));
    expect(navigate).not.toHaveBeenCalled();
});

test('labels grow only to the chrome cap and shrink to fit rather than truncate ("Da…")', () => {
    const { getByText } = setup('index');
    for (const label of ['Dashboard', 'Goals', 'Stash', 'Chat', 'Profile']) {
        expect(getByText(label).props).toMatchObject({ numberOfLines: 1, adjustsFontSizeToFit: true, maxFontSizeMultiplier: 1.2 });
    }
});

test('shows tab badges', () => {
    const { getByText } = setup('index', { chat: 3 });
    expect(getByText('3')).toBeTruthy();
});

test('on a wide screen (tabBarPosition right) it is a rail down the right edge, same tabs in the same order', () => {
    const { StyleSheet } = require('react-native');
    const { getAllByRole, getByTestId } = setup('index', {}, 'right');
    const order = getAllByRole(/tab|button/).map((n) => n.props.testID);
    expect(order).toEqual(['tab.home', 'tab.goals', 'tab.stashbot', 'tab.chat', 'tab.profile']);
    // The dock is the nearest ancestor laid out as a column.
    let node = getByTestId('tab.home').parent;
    while (node && StyleSheet.flatten(node.props.style)?.flexDirection !== 'column') node = node.parent;
    expect(node).toBeTruthy();
    expect(StyleSheet.flatten(node!.props.style).width).toBe(72);
});

describe('active tab colours', () => {
    const { StyleSheet } = require('react-native');
    const labelStyle = (text: string, utils: ReturnType<typeof setup>) => StyleSheet.flatten(utils.getByText(text).props.style);

    test('Stash keeps emerald active and grey inactive tabs', () => {
        const utils = setup('index');
        expect(labelStyle('Dashboard', utils)).toMatchObject({ color: '#10B981', fontWeight: '500' });
        expect(labelStyle('Goals', utils)).toMatchObject({ color: '#9CA3AF', fontWeight: '500' });
    });

    test('White sets the active tab apart: bold black against a fainter grey', () => {
        const { WHITE_FAINT, translateColor, contrastOnWhite, parseColor } = require('../lib/theme/themeColors');
        mockTheme = 'white';
        const utils = setup('index');
        const active = labelStyle('Dashboard', utils);
        const inactive = labelStyle('Goals', utils);
        expect(active.fontWeight).toBe('700');
        expect(inactive.fontWeight).toBe('500');
        expect(inactive.color).toBe(WHITE_FAINT);
        // As the theme draws them: the active ink is far darker than the inactive one,
        // and the inactive label is still readable on the white dock.
        const drawnActive = parseColor(translateColor('white', 'ink', active.color));
        const drawnInactive = parseColor(translateColor('white', 'ink', inactive.color));
        expect(contrastOnWhite(drawnActive) / contrastOnWhite(drawnInactive)).toBeGreaterThanOrEqual(3);
        expect(contrastOnWhite(drawnInactive)).toBeGreaterThanOrEqual(4.5);
    });
});
