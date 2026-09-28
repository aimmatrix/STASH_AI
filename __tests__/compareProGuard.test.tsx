/**
 * __tests__/compareProGuard.test.tsx
 *
 * app/compare.tsx's "See Pro" button used to call openPaywall('compare') with
 * no Pro check at all, so an already-Pro viewer tapping it saw the sales
 * paywall again. This pins the fix: a Pro viewer is routed to
 * /customer-center instead, and the button does nothing while entitlement is
 * still loading (same proStatusLoading gate as app/upgrade.tsx).
 */

import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
    Stack: { Screen: () => null },
    useRouter: () => ({ push: mockPush }),
}));

jest.mock('../lib/subscription', () => ({
    getCurrentOffering: jest.fn().mockResolvedValue(null),
    isExpoGo: true, // skips the offering fetch entirely — not under test here
}));

jest.mock('../lib/referral', () => ({ shareInvite: jest.fn() }));

const mockOpenPaywall = jest.fn();
let mockProState: { viewerIsPro: boolean; proStatusLoading: boolean } = {
    viewerIsPro: false,
    proStatusLoading: false,
};
jest.mock('../context/ProStatusContext', () => ({
    useProStatus: () => ({ ...mockProState, openPaywall: mockOpenPaywall }),
}));

jest.mock('../context/AuthContext', () => ({
    useAuth: () => ({ username: 'alex', nickname: 'Alex' }),
}));

jest.mock('../lib/i18n/translationStore', () => ({ translateUiString: (s: string) => s }));

jest.mock('../lib/analytics', () => ({
    Analytics: { compareViewed: jest.fn(), compareInviteTapped: jest.fn() },
}));

jest.mock('lucide-react-native', () => ({ ArrowLeft: () => null }));

jest.mock('react-native-safe-area-context', () => {
    const RN = require('react-native');
    return {
        SafeAreaView: ({ children }: { children: React.ReactNode }) => <RN.View>{children}</RN.View>,
        useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
    };
});

jest.mock('react-native-purchases', () => ({ PACKAGE_TYPE: { MONTHLY: 'MONTHLY' } }));

jest.mock('../components/CompareCard', () => ({ CompareCard: () => null }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));

import CompareScreen from '../app/compare';

describe('CompareScreen — "See Pro" Pro guard', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockProState = { viewerIsPro: false, proStatusLoading: false };
    });

    it('opens the paywall for a free user', () => {
        mockProState = { viewerIsPro: false, proStatusLoading: false };
        const { getByText } = render(<CompareScreen />);
        fireEvent.press(getByText('See Pro'));
        expect(mockOpenPaywall).toHaveBeenCalledWith('compare');
        expect(mockPush).not.toHaveBeenCalled();
    });

    it('routes an already-Pro viewer to manage-subscription instead of the paywall', () => {
        mockProState = { viewerIsPro: true, proStatusLoading: false };
        const { getByText } = render(<CompareScreen />);
        fireEvent.press(getByText('See Pro'));
        expect(mockOpenPaywall).not.toHaveBeenCalled();
        expect(mockPush).toHaveBeenCalledWith('/customer-center');
    });

    it('does nothing while entitlement is still loading', () => {
        mockProState = { viewerIsPro: false, proStatusLoading: true };
        const { getByText } = render(<CompareScreen />);
        fireEvent.press(getByText('See Pro'));
        expect(mockOpenPaywall).not.toHaveBeenCalled();
        expect(mockPush).not.toHaveBeenCalled();
    });
});
