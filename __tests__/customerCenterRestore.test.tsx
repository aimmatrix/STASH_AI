/**
 * __tests__/customerCenterRestore.test.tsx
 *
 * Restore Purchases used to fire no analytics at all from any surface. This
 * pins app/customer-center.tsx's own Restore link (handleRestore, ~line 259).
 *
 * Only the LIFETIME branch is exercised: it is the one path that renders a
 * visible "Restore purchases" button without going through RevenueCatUI's
 * native Customer Center or the cancel-intent exit survey, so it isolates the
 * purchases_restored instrumentation from the rest of the screen's
 * cancel-survey machinery (covered separately by exitSurveyModal.test.tsx and
 * retentionOffers.test.ts).
 */

import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';

jest.mock('react-native-purchases-ui', () => ({
    __esModule: true,
    default: { presentCustomerCenter: jest.fn() },
}));

const mockBack = jest.fn();
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
    useRouter: () => ({ back: mockBack, replace: mockReplace }),
    useLocalSearchParams: () => ({}),
}));

jest.mock('../context/ProStatusContext', () => ({
    useProStatus: () => ({ viewerIsPro: true, refreshProStatus: jest.fn() }),
}));

jest.mock('../components/ExitSurveyModal', () => ({ ExitSurveyModal: () => null }));
jest.mock('../lib/exitSurvey', () => ({ recordExitSurvey: jest.fn() }));
jest.mock('../lib/retentionOffers', () => ({
    resolveCancelSaveStep: jest.fn(),
    SAVE_ACTION_SUPPORT: 'support',
}));
jest.mock('../lib/retentionGrant', () => ({ requestRetentionExtension: jest.fn() }));
jest.mock('../lib/i18n/translationStore', () => ({ translateUiString: (s: string) => s }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));

jest.mock('../lib/analytics', () => {
    const fns: Record<string, jest.Mock> = {};
    return {
        // Every property is a STABLE jest.fn(), cached per key — a bare
        // `get: () => jest.fn()` hands back a fresh mock on every access, so
        // the instance the screen calls would never be the one a test reads.
        Analytics: new Proxy({}, {
            get: (_target, prop: string) => fns[prop] ?? (fns[prop] = jest.fn()),
        }),
    };
});

const mockGetSubscriptionStatus = jest.fn();
const mockRestorePurchases = jest.fn();
const mockEnsureStashProSync = jest.fn();
jest.mock('../lib/subscription', () => ({
    ensureStashProSync: (...args: unknown[]) => mockEnsureStashProSync(...args),
    getSubscriptionStatus: (...args: unknown[]) => mockGetSubscriptionStatus(...args),
    restorePurchases: (...args: unknown[]) => mockRestorePurchases(...args),
}));

import CustomerCenterScreen from '../app/customer-center';
import { Analytics } from '../lib/analytics';

describe('CustomerCenterScreen — Restore Purchases analytics', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockGetSubscriptionStatus.mockResolvedValue({ lifetime: true });
    });

    it.each([
        { resolved: { success: true, isPro: true }, expected: 'restored' },
        { resolved: { success: true, isPro: false }, expected: 'nothing_to_restore' },
        { resolved: { success: false, isPro: false, error: 'boom' }, expected: 'error' },
    ])('fires purchases_restored(surface: customer_center, result: $expected) exactly once per tap', async ({ resolved, expected }) => {
        mockRestorePurchases.mockResolvedValueOnce(resolved);
        const { findByLabelText } = render(<CustomerCenterScreen />);
        const button = await findByLabelText('Restore purchases');
        fireEvent.press(button);
        await waitFor(() => {
            expect(Analytics.purchasesRestored).toHaveBeenCalledWith({
                surface: 'customer_center',
                result: expected,
            });
        });
        expect(Analytics.purchasesRestored).toHaveBeenCalledTimes(1);
    });
});
