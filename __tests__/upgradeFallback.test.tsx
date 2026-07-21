import React from 'react';
import { Alert } from 'react-native';
import { render, waitFor } from '@testing-library/react-native';

jest.mock('expo-router', () => ({
    useRouter: () => ({
        canGoBack: jest.fn(() => true),
        back: jest.fn(),
        replace: jest.fn(),
    }),
}));

jest.mock('react-native-purchases-ui', () => ({
    __esModule: true,
    default: {
        presentPaywallIfNeeded: jest.fn(() => new Promise(() => {})),
    },
    PAYWALL_RESULT: {
        PURCHASED: 'PURCHASED',
        RESTORED: 'RESTORED',
        NOT_PRESENTED: 'NOT_PRESENTED',
        ERROR: 'ERROR',
        CANCELLED: 'CANCELLED',
    },
}));

jest.mock('react-native-purchases', () => ({
    __esModule: true,
    default: { getCustomerInfo: jest.fn() },
}));

jest.mock('@/lib/subscription', () => ({
    ensureStashProSync: jest.fn(),
    getCurrentOffering: jest.fn().mockResolvedValue({ identifier: 'default', availablePackages: [] }),
    restorePurchases: jest.fn().mockResolvedValue({ success: false, isPro: false }),
}));

jest.mock('@/lib/analytics', () => ({
    Analytics: {
        paywallViewed: jest.fn(),
        subscriptionStarted: jest.fn(),
        freeTrialStarted: jest.fn(),
    },
}));

jest.mock('@/lib/notificationService', () => ({
    scheduleTrialEndingReminder: jest.fn(),
}));

// Without this the real module pulls lib/featureNudges → lib/supabase →
// expo-secure-store, which blows up under the expo-modules-core jest shim.
jest.mock('@/lib/proWelcome', () => ({
    emitProWelcome: jest.fn(),
}));

import UpgradeScreen from '../app/upgrade';
import RevenueCatUI from 'react-native-purchases-ui';

describe('UpgradeScreen fallback styling', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        (RevenueCatUI.presentPaywallIfNeeded as jest.Mock).mockImplementation(
            () => new Promise(() => {}),
        );
    });

    it('uses dark fallback surface while paywall is pending', () => {
        const { getByTestId, getByText } = render(<UpgradeScreen />);
        const container = getByTestId('upgrade-screen');
        const flatStyle = Array.isArray(container.props.style)
            ? Object.assign({}, ...container.props.style)
            : container.props.style;
        expect(flatStyle.backgroundColor).toBe('#111827');
        expect(getByText('Loading upgrade options…')).toBeTruthy();
    });

    it('never exposes raw SDK errors in its alert copy', async () => {
        const sdkError = 'SKErrorDomain 17: product identifier com.stash.internal';
        (RevenueCatUI.presentPaywallIfNeeded as jest.Mock).mockRejectedValueOnce(
            new Error(sdkError),
        );
        const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});

        render(<UpgradeScreen />);

        await waitFor(() => {
            expect(alertSpy).toHaveBeenCalledWith(
                'Upgrade unavailable',
                'We couldn’t load upgrade options. Please try again.',
                expect.any(Array),
            );
        });
        expect(JSON.stringify(alertSpy.mock.calls)).not.toContain(sdkError);
    });
});
