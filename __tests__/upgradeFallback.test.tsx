import React from 'react';
import { render, waitFor } from '@testing-library/react-native';

const mockReplace = jest.fn();
const mockBack = jest.fn();

jest.mock('expo-router', () => ({
    useRouter: () => ({
        canGoBack: jest.fn(() => true),
        back: mockBack,
        replace: mockReplace,
    }),
}));

const mockSafeGoBack = jest.fn();
jest.mock('@/lib/navigation', () => ({
    safeGoBack: (...args: unknown[]) => mockSafeGoBack(...args),
}));

jest.mock('@/lib/subscription', () => ({
    ensureStashProSync: jest.fn(),
    restorePurchases: jest.fn().mockResolvedValue({ success: false, isPro: false }),
}));

const mockOpenPaywall = jest.fn();
let mockProState = { viewerIsPro: false, proStatusLoading: false };
jest.mock('@/context/ProStatusContext', () => ({
    useProStatus: () => ({ ...mockProState, openPaywall: mockOpenPaywall, refreshProStatus: jest.fn() }),
}));

import UpgradeScreen from '../app/upgrade';

// /upgrade no longer presents the RevenueCat-HOSTED paywall (it cannot render
// the Lifetime product). It hands off to the in-app ProPaywallModal, which is
// mounted at the root, and then leaves the route.
describe('UpgradeScreen', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockProState = { viewerIsPro: false, proStatusLoading: false };
    });

    it('uses dark fallback surface while the hand-off runs', () => {
        mockProState = { viewerIsPro: false, proStatusLoading: true };
        const { getByTestId, getByText } = render(<UpgradeScreen />);
        const container = getByTestId('upgrade-screen');
        const flatStyle = Array.isArray(container.props.style)
            ? Object.assign({}, ...container.props.style)
            : container.props.style;
        expect(flatStyle.backgroundColor).toBe('#111827');
        expect(getByText('Loading upgrade options…')).toBeTruthy();
    });

    it('opens the in-app paywall and leaves the route', async () => {
        render(<UpgradeScreen />);
        await waitFor(() => {
            expect(mockOpenPaywall).toHaveBeenCalledWith('upgrade');
        });
        expect(mockSafeGoBack).toHaveBeenCalledWith('/(tabs)');
        expect(mockReplace).not.toHaveBeenCalled();
    });

    it('waits for the entitlement read before deciding', () => {
        mockProState = { viewerIsPro: false, proStatusLoading: true };
        render(<UpgradeScreen />);
        expect(mockOpenPaywall).not.toHaveBeenCalled();
        expect(mockReplace).not.toHaveBeenCalled();
    });

    it('bounces an existing Pro member straight to the dashboard', async () => {
        mockProState = { viewerIsPro: true, proStatusLoading: false };
        render(<UpgradeScreen />);
        await waitFor(() => {
            expect(mockReplace).toHaveBeenCalledWith('/(tabs)');
        });
        expect(mockOpenPaywall).not.toHaveBeenCalled();
    });

    it('keeps the restore affordance', () => {
        mockProState = { viewerIsPro: false, proStatusLoading: true };
        const { getByLabelText } = render(<UpgradeScreen />);
        expect(getByLabelText('Restore purchases')).toBeTruthy();
    });
});
