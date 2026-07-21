/**
 * __tests__/solonImpulseModalDiscuss.test.tsx
 *
 * Integration coverage for SolonImpulseModal "Discuss" — after entering a
 * purchase and viewing a verdict, Discuss must push the canonical Solon ask
 * route (not Atlas / legacy solonImpulse params).
 */

import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { SOLON_ASSISTANT_PATH } from '../lib/solonDiscussion';

const mockPush = jest.fn();
const mockOnClose = jest.fn();

jest.mock('expo-router', () => ({
    useRouter: () => ({ push: mockPush }),
}));

jest.mock('expo-haptics', () => ({
    impactAsync: jest.fn().mockResolvedValue(undefined),
    ImpactFeedbackStyle: { Medium: 'medium' },
}));

jest.mock('../lib/analytics', () => ({
    Analytics: { solonImpulseDiscussTapped: jest.fn() },
}));

jest.mock('../lib/solon/useSolonPreCheck', () => ({
    useSolonPreCheck: jest.fn(() => ({
        shouldFlag: true,
        severity: 'caution',
        reason: 'Velocity spike in Shopping',
        loading: false,
    })),
}));

jest.mock('../lib/i18n/translationStore', () => ({
    translateUiString: (s: string) => s,
    subscribeActiveLanguage: (cb: () => void) => {
        cb();
        return () => {};
    },
    getActiveTranslationLanguage: () => 'en',
}));

jest.mock('../components/Pressable', () => ({
    Pressable: jest.requireActual('react-native').Pressable,
}));

jest.mock('../components/SolonVerdictCard', () => ({
    SolonVerdictCard: ({ onDiscuss }: { onDiscuss?: () => void }) => {
        const { Pressable, Text } = require('react-native');
        return onDiscuss ? (
            <Pressable onPress={onDiscuss} accessibilityRole="button" accessibilityLabel="Discuss with Solon">
                <Text>Discuss</Text>
            </Pressable>
        ) : null;
    },
}));

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));

import { SolonImpulseModal } from '../components/SolonImpulseModal';

describe('SolonImpulseModal Discuss routing', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('pushes canonical /assistant/solon?ask= with decoded item, amount, and category', async () => {
        const screen = render(
            <SolonImpulseModal visible onClose={mockOnClose} currencySymbol="$" />,
        );

        fireEvent.changeText(screen.getByPlaceholderText('e.g., AirPods, new jacket'), 'Air Max');
        fireEvent.changeText(screen.getByPlaceholderText('0.00'), '120');
        fireEvent.press(screen.getByLabelText('Ask Solon about this purchase'));

        await waitFor(() => {
            expect(screen.getByLabelText('Discuss with Solon')).toBeTruthy();
        });

        fireEvent.press(screen.getByLabelText('Discuss with Solon'));

        expect(mockPush).toHaveBeenCalledTimes(1);
        const route = mockPush.mock.calls[0][0] as string;

        expect(route.startsWith(`${SOLON_ASSISTANT_PATH}?ask=`)).toBe(true);
        expect(route).not.toContain('/assistant/atlas');
        expect(route).not.toContain('solonImpulse=');

        const encodedAsk = route.slice(`${SOLON_ASSISTANT_PATH}?ask=`.length);
        const ask = decodeURIComponent(encodedAsk);
        expect(ask).toContain('Air Max');
        expect(ask).toContain('$120.00');
        expect(ask).toContain('Shopping');
        expect(encodedAsk).toBe(encodeURIComponent(ask));

        expect(mockOnClose).toHaveBeenCalledTimes(1);
    });
});
