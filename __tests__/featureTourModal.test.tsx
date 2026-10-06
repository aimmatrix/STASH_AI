import fs from 'fs';
import path from 'path';
import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { BackHandler, View } from 'react-native';

const mockPush = jest.fn();
let mockIsFocused = true;

// Feature gates read expo-constants; mock the gate module so this suite keeps
// exercising the full deck / full action list regardless of the OTA flags.
jest.mock('../lib/featureGates', () => ({
    isFeatureAvailable: () => true,
    isFeatureInNav: () => true,
    shouldShowEntryPoint: () => true,
}));

jest.mock('@react-navigation/native', () => ({
    useIsFocused: () => mockIsFocused,
}));

jest.mock('expo-haptics', () => ({
    selectionAsync: jest.fn(() => Promise.resolve()),
}));

jest.mock('expo-router', () => ({
    useRouter: () => ({ push: mockPush }),
}));

jest.mock('../lib/i18n/translationStore', () => ({
    getActiveTranslationLanguage: () => 'en',
    subscribeActiveLanguage: () => () => undefined,
    translateUiString: (value: string) => value,
}));

import { FeatureTourModal, type TourSlide } from '../components/FeatureTourModal';

const TestIcon = () => <View />;
const SLIDE: TourSlide = {
    id: 'test-slide',
    Icon: TestIcon,
    tint: '#10B981',
    kicker: 'New',
    title: 'A safer tour',
    body: 'The dashboard remains interactive after this closes.',
    route: '/cashflow',
    ctaLabel: 'Open feature',
};

describe('FeatureTourModal dashboard freeze regression', () => {
    let backHandler: (() => boolean) | undefined;

    beforeEach(() => {
        jest.useFakeTimers();
        mockPush.mockReset();
        mockIsFocused = true;
        backHandler = undefined;
        jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_type, listener: any) => {
            backHandler = listener;
            return { remove: jest.fn() } as any;
        });
    });

    afterEach(() => {
        jest.useRealTimers();
        jest.restoreAllMocks();
    });

    it('does not leave an overlay mounted while hidden', () => {
        const { queryByTestId } = render(
            <FeatureTourModal visible={false} slides={[SLIDE]} onClose={jest.fn()} />,
        );
        expect(queryByTestId('feature-tour-overlay')).toBeNull();
    });

    it('commits dismissal before navigating from a CTA', () => {
        const onClose = jest.fn();
        const { getByText } = render(
            <FeatureTourModal visible slides={[SLIDE]} onClose={onClose} />,
        );

        fireEvent.press(getByText('Open feature'));

        expect(onClose).toHaveBeenCalledWith('cta', {
            slideId: 'test-slide',
            route: '/cashflow',
        });
        expect(mockPush).not.toHaveBeenCalled();

        act(() => jest.runOnlyPendingTimers());
        expect(mockPush).toHaveBeenCalledWith('/cashflow');
    });

    it('turns the last slide into the one green button when its action is logging a spend', () => {
        const onClose = jest.fn();
        const onLogSpend = jest.fn();
        const LOG: TourSlide = { ...SLIDE, id: 'wsd_log', route: undefined, ctaLabel: "Log today's spend", action: 'log', art: 'log' };
        const { getByText, queryByText } = render(
            <FeatureTourModal visible slides={[LOG]} onLogSpend={onLogSpend} onClose={onClose} />,
        );

        // One button, no quiet link repeating it.
        expect(queryByText("Let's go")).toBeNull();
        fireEvent.press(getByText("Log today's spend"));

        expect(onClose).toHaveBeenCalledWith('cta', { slideId: 'wsd_log', route: 'quick-expense' });
        expect(onLogSpend).not.toHaveBeenCalled();
        act(() => jest.runOnlyPendingTimers());
        expect(onLogSpend).toHaveBeenCalledTimes(1);
        expect(mockPush).not.toHaveBeenCalled();
    });

    it('just finishes when a log slide has no handler to open the form', () => {
        const onClose = jest.fn();
        const LOG: TourSlide = { ...SLIDE, id: 'wsd_log', route: undefined, ctaLabel: "Log today's spend", action: 'log', art: 'log' };
        const { getByText } = render(<FeatureTourModal visible slides={[LOG]} onClose={onClose} />);

        fireEvent.press(getByText("Let's go"));
        expect(onClose).toHaveBeenCalledWith('completed', undefined);
    });

    it('clears on focus loss without consuming a tour hidden under launch UI', () => {
        const onClose = jest.fn();
        const { rerender } = render(
            <FeatureTourModal visible slides={[SLIDE]} onClose={onClose} />,
        );

        mockIsFocused = false;
        rerender(<FeatureTourModal visible slides={[SLIDE]} onClose={onClose} />);

        expect(onClose).toHaveBeenCalledTimes(1);
        expect(onClose).toHaveBeenCalledWith('interrupted', undefined);
    });

    it('preserves the native modal\'s Android Back behavior', () => {
        const onClose = jest.fn();
        render(<FeatureTourModal visible slides={[SLIDE]} onClose={onClose} />);

        let handled = false;
        act(() => { handled = backHandler?.() ?? false; });

        expect(handled).toBe(true);
        expect(onClose).toHaveBeenCalledWith('skipped', undefined);
    });

    it('draws the profile replay in the viewer\'s own currency and without the Home-only log slide', () => {
        const profile = fs.readFileSync(
            path.join(__dirname, '..', 'app', 'profile', 'app-security.tsx'),
            'utf8',
        );
        expect(profile).toContain('currencySymbol={currencySymbol}');
        expect(profile).toContain("slide.action !== 'log'");
    });

    it('uses an in-tree overlay and only schedules it on an active, focused dashboard', () => {
        const component = fs.readFileSync(
            path.join(__dirname, '..', 'components', 'FeatureTourModal.tsx'),
            'utf8',
        );
        const dashboard = fs.readFileSync(
            path.join(__dirname, '..', 'app', '(tabs)', 'index.tsx'),
            'utf8',
        );

        expect(component).not.toMatch(/<Modal\b/);
        expect(component).not.toContain('AppState.addEventListener');
        expect(component).toContain("import { ScreenOverlay } from './ScreenOverlay'");
        expect(dashboard).toContain("AppState.currentState !== 'active'");
        expect(dashboard).toContain('!isFocusedRef.current');
        expect(dashboard).toContain('clearTimeout(openTimer)');
        // The tour, What's New and the one-time weekly deck each keep an interrupted deck due.
        expect(dashboard.match(/reason !== 'interrupted'/g)).toHaveLength(3);
    });
});
