import { setActiveTranslationLanguage, translateUiString } from '../lib/i18n/translationStore';
/**
 * RoastHeatSheet — the heat dial in front of the app's most shareable moment.
 *
 * Two things are worth locking down here, and neither is the fire. First the
 * contract the parent depends on: hidden means nothing rendered, the four stops
 * are all reachable, both dismiss paths report a dismiss, and confirm hands back
 * the level the user actually landed on (not the one it opened at). Second the
 * presentation: this sheet auto-opens off a deep link onto a freshly mounted
 * screen, so it must stay on components/ScreenOverlay — a transparent native
 * Modal there is the invisible-window freeze class.
 *
 * Nothing below touches the animations: they are timing-driven and would flake.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { AccessibilityInfo } from 'react-native';
import { act, fireEvent, render, within } from '@testing-library/react-native';

jest.mock('../lib/i18n/translationStore', () => jest.requireActual('../lib/i18n/translationStore'));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));

// lib/roastMode pulls in the Supabase client for the data check; none of that
// is exercised here, it just has to load.
jest.mock('expo-secure-store', () => ({
    getItemAsync: jest.fn(() => Promise.resolve(null)),
    setItemAsync: jest.fn(() => Promise.resolve()),
    AFTER_FIRST_UNLOCK: 'afterFirstUnlock',
}));
jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../lib/analytics', () => ({
    Analytics: { solonCharacterPickerOpened: jest.fn() },
}));

// The overlay is the thing under test only insofar as it is used at all — its
// own behaviour has its own suite, so here it is a pass-through.
jest.mock('../components/ScreenOverlay', () => ({
    ScreenOverlay: ({ visible, children }: { visible: boolean; children: React.ReactNode }) =>
        visible ? <>{children}</> : null,
    useScreenOverlaySafeInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock('expo-haptics', () => ({
    impactAsync: jest.fn(() => Promise.resolve()),
    selectionAsync: jest.fn(() => Promise.resolve()),
    ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
}));

jest.mock('expo-linear-gradient', () => {
    const { View } = require('react-native');
    return { LinearGradient: View };
});

jest.mock('react-native-svg', () => {
    const React2 = require('react');
    const { View } = require('react-native');
    const Stub = ({ children }: { children?: React.ReactNode }) =>
        React2.createElement(View, null, children);
    return new Proxy({}, { get: (_t: unknown, key: string) => (key === '__esModule' ? true : Stub) });
});

// Reanimated stubbed to its final frame: the sheet's whole visual argument is
// animated, and asserting on it mid-spring is how a suite starts flaking.
jest.mock('react-native-reanimated', () => {
    const { Text, View } = require('react-native');
    const identity = <T,>(v: T): T => v;
    const easing = () => identity;
    return {
        __esModule: true,
        default: { View, Text, createAnimatedComponent: (c: unknown) => c },
        cancelAnimation: jest.fn(),
        Easing: { inOut: easing, out: easing, in: easing, quad: identity, cubic: identity, linear: identity },
        Extrapolation: { CLAMP: 'clamp' },
        interpolate: () => 0,
        interpolateColor: () => '#000000',
        useAnimatedProps: () => ({}),
        useAnimatedStyle: () => ({}),
        // The character strip now renders the drawn Solon characters, which spring their scarf and beard.
        useDerivedValue: (fn: () => unknown) => ({ value: fn() }),
        useSharedValue: (v: number) => ({ value: v }),
        withDelay: (_d: number, v: unknown) => v,
        withRepeat: (v: unknown) => v,
        withSequence: (v: unknown) => v,
        withSpring: (v: unknown) => v,
        withTiming: (v: unknown) => v,
    };
});

import { RoastHeatSheet } from '../components/RoastHeatSheet';
import { ROAST_LEVEL_META, type RoastLevel } from '../lib/roastMode';
import { type SolonCharacter } from '../lib/solonCharacter';

const TITLE = 'How hot should the roast be?';

type Overrides = Partial<{
    visible: boolean;
    initialLevel: RoastLevel;
    onConfirm: (level: RoastLevel) => void;
    onDismiss: () => void;
    onCharacterChange: (next: SolonCharacter) => void;
}>;

async function renderSheet(overrides: Overrides = {}) {
    const props = {
        visible: true,
        character: 'solon' as const,
        onCharacterChange: jest.fn(),
        onConfirm: jest.fn(),
        onDismiss: jest.fn(),
        ...overrides,
    };
    const utils = render(<RoastHeatSheet {...props} />);
    // The Reduce Motion probe resolves a tick after mount; flush it so the
    // state it sets does not land outside act().
    await act(async () => { await Promise.resolve(); });
    return { ...utils, props };
}

describe('RoastHeatSheet', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
        jest.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({ remove: jest.fn() } as never);
    });
    afterEach(() => { act(() => setActiveTranslationLanguage('en')); jest.restoreAllMocks(); });

    it('renders nothing while hidden', async () => {
        const { queryByText, queryByTestId } = await renderSheet({ visible: false });
        expect(queryByText(TITLE)).toBeNull();
        expect(queryByTestId('roast-heat-confirm')).toBeNull();
        expect(queryByTestId('roast-heat-stop-1')).toBeNull();
    });

    it('shows the four heat stops, each under its own name', async () => {
        const { getByText, getByTestId } = await renderSheet();
        expect(getByText(TITLE)).toBeTruthy();
        for (const level of [1, 2, 3, 4] as RoastLevel[]) {
            const stop = getByTestId(`roast-heat-stop-${level}`);
            expect(within(stop).getByText(ROAST_LEVEL_META[level].label)).toBeTruthy();
        }
    });

    it('opens on the level it was seeded with', async () => {
        const { getByText } = await renderSheet({ initialLevel: 3 });
        // The label block quotes the level's own tagline and CTA, so both are
        // unambiguous even though the stop row repeats the name.
        expect(getByText(ROAST_LEVEL_META[3].tagline)).toBeTruthy();
        expect(getByText(ROAST_LEVEL_META[3].cta)).toBeTruthy();
    });

    it('dismisses on a backdrop tap', async () => {
        const onDismiss = jest.fn();
        const { getByTestId } = await renderSheet({ onDismiss });
        fireEvent.press(getByTestId('roast-heat-backdrop'));
        expect(onDismiss).toHaveBeenCalledTimes(1);
    });

    it('dismisses on "Not today"', async () => {
        const onDismiss = jest.fn();
        const { getByTestId } = await renderSheet({ onDismiss });
        fireEvent.press(getByTestId('roast-heat-dismiss'));
        expect(onDismiss).toHaveBeenCalledTimes(1);
    });

    it('confirms the level it opened at when nothing is touched', async () => {
        const onConfirm = jest.fn();
        const { getByTestId } = await renderSheet({ initialLevel: 2, onConfirm });
        fireEvent.press(getByTestId('roast-heat-confirm'));
        expect(onConfirm).toHaveBeenCalledWith(2);
    });

    it('confirms the level the user moved to, not the one it opened at', async () => {
        const onConfirm = jest.fn();
        const { getByTestId, getByText } = await renderSheet({ initialLevel: 1, onConfirm });
        fireEvent.press(getByTestId('roast-heat-stop-4'));
        // The card follows the dial: name, tagline and CTA all swap together.
        expect(getByText(ROAST_LEVEL_META[4].tagline)).toBeTruthy();
        fireEvent.press(getByTestId('roast-heat-confirm'));
        expect(onConfirm).toHaveBeenCalledTimes(1);
        expect(onConfirm).toHaveBeenCalledWith(4);
    });

    it('lets the user climb and come back down', async () => {
        const onConfirm = jest.fn();
        const { getByTestId } = await renderSheet({ initialLevel: 2, onConfirm });
        fireEvent.press(getByTestId('roast-heat-stop-4'));
        fireEvent.press(getByTestId('roast-heat-stop-1'));
        fireEvent.press(getByTestId('roast-heat-confirm'));
        expect(onConfirm).toHaveBeenCalledWith(1);
    });

    it('exposes the dial as an adjustable, with the level as its value', async () => {
        const { getByLabelText } = await renderSheet({ initialLevel: 3 });
        const dial = getByLabelText('Roast intensity');
        expect(dial.props.accessibilityRole).toBe('adjustable');
        expect(dial.props.accessibilityValue).toMatchObject({ min: 1, max: 4, now: 3 });
    });

    it('updates the mounted dial description after a language switch without changing its selected level', async () => {
        const ui = await renderSheet({ initialLevel: 3 });
        const english = ui.getByLabelText('Roast intensity').props.accessibilityValue.text;
        act(() => setActiveTranslationLanguage('nl'));
        const dial = ui.getByLabelText(translateUiString('Roast intensity'));
        expect(dial.props.accessibilityValue.now).toBe(3);
        expect(dial.props.accessibilityValue.text).toBe(`${translateUiString(ROAST_LEVEL_META[3].label)} — ${translateUiString(ROAST_LEVEL_META[3].tagline)}`);
        expect(dial.props.accessibilityValue.text).not.toBe(english);
    });

    // The sheet auto-presents onto a screen that may still be mid-transition
    // (dashboard prompt → /assistant/atlas?roast=1), which is precisely where a
    // transparent native Modal gets orphaned as a tap-eating invisible window.
    it('is presented through ScreenOverlay, never a transparent native Modal', () => {
        const src = fs.readFileSync(
            path.join(__dirname, '..', 'components', 'RoastHeatSheet.tsx'),
            'utf8',
        );
        expect(src).not.toMatch(/<Modal\b/);
        expect(src).toMatch(/from ['"]\.\/ScreenOverlay['"]/);
        // Raw window insets inside an overlay double-pad the sheet.
        expect(src).not.toMatch(/useSafeAreaInsets/);
    });
});
