/**
 * HomeWidgetNudge — the dashboard's pointer to the iOS Home Screen widget.
 *
 * Two contracts are worth pinning. The self-gating, because a retention nudge
 * that shows on the wrong OS or comes back after an X is worse than no nudge.
 * And the presentation: this card appears off app state, not a tap, on the
 * first screen behind the launch splash and the Face ID gate — precisely where
 * a transparent native modal gets orphaned as an invisible tap-eating window —
 * so the how-to sheet must stay on components/ScreenOverlay.
 *
 * Nothing here touches the fade: it is timing-driven and would flake.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import HomeWidgetNudge, {
    HomeWidgetHowToSheet,
    HOME_WIDGET_NUDGE_DISMISSED_KEY,
    homeWidgetNudgeSupported,
} from '../components/HomeWidgetNudge';
import { track } from '../lib/analytics';

jest.mock('expo-haptics', () => ({
    selectionAsync: jest.fn(() => Promise.resolve()),
    impactAsync: jest.fn(() => Promise.resolve()),
    ImpactFeedbackStyle: { Light: 'light' },
}));
// The overlay has its own suite; here it is a pass-through that also exposes
// the close path Android Back and VoiceOver-escape travel down.
jest.mock('../components/ScreenOverlay', () => {
    const ReactLocal = require('react');
    const { Pressable: RNPressable } = require('react-native');
    return {
        ScreenOverlay: ({ visible, children, onRequestClose }: {
            visible: boolean;
            children: React.ReactNode;
            onRequestClose: () => void;
        }) => (visible ? ReactLocal.createElement(
            ReactLocal.Fragment,
            null,
            ReactLocal.createElement(RNPressable, { testID: 'overlay-request-close', onPress: onRequestClose }),
            children,
        ) : null),
        useScreenOverlaySafeInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
    };
});
jest.mock('../lib/analytics', () => ({ track: jest.fn() }));
jest.mock('../lib/i18n/translationStore', () => ({
    translateUiString: (s: string) => s,
    fillTokens: (s: string) => s,
}));
jest.mock('../components/Pressable', () => ({
    Pressable: jest.requireActual('react-native').Pressable,
}));
jest.mock('../components/Text', () => ({
    Text: jest.requireActual('react-native').Text,
}));

const getItem = AsyncStorage.getItem as jest.Mock;
const setItem = AsyncStorage.setItem as jest.Mock;

beforeEach(() => {
    jest.clearAllMocks();
    getItem.mockResolvedValue(null);
    setItem.mockResolvedValue(undefined);
});

describe('homeWidgetNudgeSupported', () => {
    it('is iOS 17+ only — the widget extension floor', () => {
        expect(homeWidgetNudgeSupported('ios', '17.0')).toBe(true);
        expect(homeWidgetNudgeSupported('ios', '18.1')).toBe(true);
        expect(homeWidgetNudgeSupported('ios', '16.4')).toBe(false);
        expect(homeWidgetNudgeSupported('android', 34)).toBe(false);
        expect(homeWidgetNudgeSupported('ios', undefined)).toBe(false);
    });
});

/**
 * Mirrors how the dashboard composes these two: the card inside the scroll
 * content, the sheet at the screen root, with the open state between them.
 * Testing them wired together is the point — the split is the thing that can
 * break, not either half on its own.
 */
function Composed({ supported = true }: { supported?: boolean }) {
    const [open, setOpen] = React.useState(false);
    return (
        <>
            <HomeWidgetNudge supported={supported} onOpenHowTo={() => setOpen(true)} />
            <HomeWidgetHowToSheet visible={open} onClose={() => setOpen(false)} />
        </>
    );
}

describe('HomeWidgetNudge', () => {
    it('renders nothing on unsupported platforms without touching storage', () => {
        const { queryByTestId } = render(<HomeWidgetNudge supported={false} onOpenHowTo={jest.fn()} />);
        expect(queryByTestId('home-widget-nudge')).toBeNull();
        expect(getItem).not.toHaveBeenCalled();
    });

    it('renders nothing until the dismissal flag has been read (no flash)', () => {
        getItem.mockReturnValue(new Promise(() => { /* never resolves */ }));
        const { queryByTestId } = render(<HomeWidgetNudge supported onOpenHowTo={jest.fn()} />);
        expect(getItem).toHaveBeenCalledWith(HOME_WIDGET_NUDGE_DISMISSED_KEY);
        expect(queryByTestId('home-widget-nudge')).toBeNull();
    });

    // Shown before the runway card above it settles, the tip sits in the runway
    // card's slot and is then shoved down when that card lands — on every open.
    it('waits for the card above to settle (ready) but reads its flag straight away', async () => {
        const { queryByTestId, findByTestId, rerender } = render(
            <HomeWidgetNudge supported ready={false} onOpenHowTo={jest.fn()} />,
        );
        await waitFor(() => expect(getItem).toHaveBeenCalledWith(HOME_WIDGET_NUDGE_DISMISSED_KEY));
        await act(async () => { await Promise.resolve(); });
        expect(queryByTestId('home-widget-nudge')).toBeNull();

        rerender(<HomeWidgetNudge supported ready onOpenHowTo={jest.fn()} />);
        expect(await findByTestId('home-widget-nudge')).toBeTruthy();
        expect(getItem).toHaveBeenCalledTimes(1);
    });

    it('is gated on the runway card on the dashboard', () => {
        const src = fs.readFileSync(path.join(__dirname, '..', 'app', '(tabs)', 'index.tsx'), 'utf8');
        expect(src).toMatch(/<HomeWidgetNudge[^>]*\bready=\{runwaySettled\}/);
    });

    it('stays hidden once dismissed', async () => {
        getItem.mockResolvedValue('1');
        const { queryByTestId } = render(<HomeWidgetNudge supported onOpenHowTo={jest.fn()} />);
        await waitFor(() => expect(getItem).toHaveBeenCalledWith(HOME_WIDGET_NUDGE_DISMISSED_KEY));
        expect(queryByTestId('home-widget-nudge')).toBeNull();
    });

    it('raises onOpenHowTo instead of rendering the sheet itself', async () => {
        // The card lives inside the dashboard ScrollView; an in-tree overlay
        // rendered beside it would be sized to the scroll content. So the tap
        // is reported upward and the screen root owns the sheet.
        const onOpenHowTo = jest.fn();
        const { findByTestId, queryByTestId } = render(
            <HomeWidgetNudge supported onOpenHowTo={onOpenHowTo} />,
        );
        fireEvent.press(await findByTestId('home-widget-nudge-open'));
        expect(onOpenHowTo).toHaveBeenCalledTimes(1);
        expect(track).toHaveBeenCalledWith('home_widget_nudge_opened');
        expect(queryByTestId('home-widget-sheet')).toBeNull();
    });

    it('shows the card, opens the how-to sheet, and tracks it', async () => {
        const { findByTestId, getByText } = render(<Composed />);
        fireEvent.press(await findByTestId('home-widget-nudge-open'));
        expect(track).toHaveBeenCalledWith('home_widget_nudge_opened');
        expect(getByText('Add a Home Screen widget')).toBeTruthy();
        expect(getByText('It works on your Lock Screen too.')).toBeTruthy();
    });

    it('"Got it" closes the sheet but keeps the card (the widget still has to be added)', async () => {
        const { findByTestId, getByTestId, queryByTestId } = render(<Composed />);
        fireEvent.press(await findByTestId('home-widget-nudge-open'));
        expect(getByTestId('home-widget-sheet')).toBeTruthy();
        fireEvent.press(getByTestId('home-widget-sheet-done'));
        await waitFor(() => expect(queryByTestId('home-widget-sheet')).toBeNull());
        expect(getByTestId('home-widget-nudge')).toBeTruthy();
        expect(setItem).not.toHaveBeenCalled();
    });

    it('X persists the dismissal and removes the card', async () => {
        const { findByTestId, queryByTestId } = render(<HomeWidgetNudge supported onOpenHowTo={jest.fn()} />);
        fireEvent.press(await findByTestId('home-widget-nudge-dismiss'));
        expect(setItem).toHaveBeenCalledWith(HOME_WIDGET_NUDGE_DISMISSED_KEY, '1');
        expect(track).toHaveBeenCalledWith('home_widget_nudge_dismissed');
        expect(queryByTestId('home-widget-nudge')).toBeNull();
    });

    it('closes on a backdrop tap', async () => {
        const { findByTestId, getByTestId, queryByTestId } = render(<Composed />);
        fireEvent.press(await findByTestId('home-widget-nudge-open'));
        fireEvent.press(getByTestId('home-widget-sheet-backdrop'));
        await waitFor(() => expect(queryByTestId('home-widget-sheet')).toBeNull());
        expect(getByTestId('home-widget-nudge')).toBeTruthy();
    });

    it('closes on the overlay close request (hardware Back, a11y escape)', async () => {
        const { findByTestId, getByTestId, queryByTestId } = render(<Composed />);
        fireEvent.press(await findByTestId('home-widget-nudge-open'));
        fireEvent.press(getByTestId('overlay-request-close'));
        await waitFor(() => expect(queryByTestId('home-widget-sheet')).toBeNull());
        expect(setItem).not.toHaveBeenCalled();
    });

    // The card presents off app state rather than a tap, on the screen that sits
    // behind the launch splash and the Face ID gate — the freeze class.
    it('presents the sheet through ScreenOverlay, never a transparent native modal', () => {
        const src = fs.readFileSync(
            path.join(__dirname, '..', 'components', 'HomeWidgetNudge.tsx'),
            'utf8',
        );
        expect(src).not.toMatch(/<Modal\b/);
        expect(src).toMatch(/from ['"]\.\/ScreenOverlay['"]/);
        // Raw window insets inside an overlay pad for chrome the sheet no
        // longer sits on.
        expect(src).not.toMatch(/useSafeAreaInsets/);
    });
});
