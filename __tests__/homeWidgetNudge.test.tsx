import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import HomeWidgetNudge, {
    HOME_WIDGET_NUDGE_DISMISSED_KEY,
    homeWidgetNudgeSupported,
} from '../components/HomeWidgetNudge';
import { track } from '../lib/analytics';

jest.mock('expo-haptics', () => ({
    selectionAsync: jest.fn(() => Promise.resolve()),
    impactAsync: jest.fn(() => Promise.resolve()),
    ImpactFeedbackStyle: { Light: 'light' },
}));
jest.mock('react-native-safe-area-context', () => ({
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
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

describe('HomeWidgetNudge', () => {
    it('renders nothing on unsupported platforms without touching storage', () => {
        const { queryByTestId } = render(<HomeWidgetNudge supported={false} />);
        expect(queryByTestId('home-widget-nudge')).toBeNull();
        expect(getItem).not.toHaveBeenCalled();
    });

    it('renders nothing until the dismissal flag has been read (no flash)', () => {
        getItem.mockReturnValue(new Promise(() => { /* never resolves */ }));
        const { queryByTestId } = render(<HomeWidgetNudge supported />);
        expect(getItem).toHaveBeenCalledWith(HOME_WIDGET_NUDGE_DISMISSED_KEY);
        expect(queryByTestId('home-widget-nudge')).toBeNull();
    });

    it('stays hidden once dismissed', async () => {
        getItem.mockResolvedValue('1');
        const { queryByTestId } = render(<HomeWidgetNudge supported />);
        await waitFor(() => expect(getItem).toHaveBeenCalledWith(HOME_WIDGET_NUDGE_DISMISSED_KEY));
        expect(queryByTestId('home-widget-nudge')).toBeNull();
    });

    it('shows the card, opens the how-to sheet, and tracks it', async () => {
        const { findByTestId, getByText } = render(<HomeWidgetNudge supported />);
        fireEvent.press(await findByTestId('home-widget-nudge-open'));
        expect(track).toHaveBeenCalledWith('home_widget_nudge_opened');
        expect(getByText('Add a Home Screen widget')).toBeTruthy();
        expect(getByText('It works on your Lock Screen too.')).toBeTruthy();
    });

    it('"Got it" closes the sheet but keeps the card (the widget still has to be added)', async () => {
        const { findByTestId, getByTestId, queryByTestId } = render(<HomeWidgetNudge supported />);
        fireEvent.press(await findByTestId('home-widget-nudge-open'));
        expect(getByTestId('home-widget-sheet')).toBeTruthy();
        fireEvent.press(getByTestId('home-widget-sheet-done'));
        await waitFor(() => expect(queryByTestId('home-widget-sheet')).toBeNull());
        expect(getByTestId('home-widget-nudge')).toBeTruthy();
        expect(setItem).not.toHaveBeenCalled();
    });

    it('X persists the dismissal and removes the card', async () => {
        const { findByTestId, queryByTestId } = render(<HomeWidgetNudge supported />);
        fireEvent.press(await findByTestId('home-widget-nudge-dismiss'));
        expect(setItem).toHaveBeenCalledWith(HOME_WIDGET_NUDGE_DISMISSED_KEY, '1');
        expect(track).toHaveBeenCalledWith('home_widget_nudge_dismissed');
        expect(queryByTestId('home-widget-nudge')).toBeNull();
    });
});
