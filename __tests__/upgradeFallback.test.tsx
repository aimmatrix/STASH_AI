import React from 'react';
import { render, waitFor, fireEvent } from '@testing-library/react-native';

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

const mockRestorePurchases = jest.fn().mockResolvedValue({ success: false, isPro: false });
jest.mock('@/lib/subscription', () => ({
    ensureStashProSync: jest.fn(),
    restorePurchases: (...args: unknown[]) => mockRestorePurchases(...args),
}));

const mockOpenPaywall = jest.fn();
let mockProState = { viewerIsPro: false, proStatusLoading: false };
jest.mock('@/context/ProStatusContext', () => ({
    useProStatus: () => ({ ...mockProState, openPaywall: mockOpenPaywall, refreshProStatus: jest.fn() }),
}));

jest.mock('@/lib/analytics', () => ({
    Analytics: { purchasesRestored: jest.fn() },
}));

import UpgradeScreen from '../app/upgrade';
import { Analytics } from '@/lib/analytics';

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

    // Restore Purchases used to fire no analytics from this screen at all.
    it.each([
        { resolved: { success: true, isPro: true }, expected: 'restored' },
        { resolved: { success: true, isPro: false }, expected: 'nothing_to_restore' },
        { resolved: { success: false, isPro: false, error: 'boom' }, expected: 'error' },
    ])('fires purchases_restored(surface: upgrade, result: $expected) on tap', async ({ resolved, expected }) => {
        mockProState = { viewerIsPro: false, proStatusLoading: true };
        mockRestorePurchases.mockResolvedValueOnce(resolved);
        const { getByLabelText } = render(<UpgradeScreen />);
        fireEvent.press(getByLabelText('Restore purchases'));
        await waitFor(() => {
            expect(Analytics.purchasesRestored).toHaveBeenCalledWith({ surface: 'upgrade', result: expected });
        });
        expect(Analytics.purchasesRestored).toHaveBeenCalledTimes(1);
    });
});
