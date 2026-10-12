/**
 * Every paywall_viewed carries a trigger and the offering that was served.
 *
 * 30 days to 10 Oct 2026: 12 of 26 paywall_viewed events had no `trigger`, and
 * `offering` was null on all of them (the property was never sent; only `arm`
 * was). Fixed three ways, each pinned here:
 *   1. the type: ProPaywallModal's `trigger` and openPaywall's argument are required;
 *   2. the wire: a caller that gets past the type is sent as 'unspecified', never null;
 *   3. the property: `offering` is the RevenueCat offering id actually served.
 */
import React from 'react';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { render, waitFor } from '@testing-library/react-native';

jest.mock('expo-router', () => ({ router: { push: jest.fn() }, usePathname: () => '/spending' }));
jest.mock('../lib/studentVerification', () => ({ getStudentStatus: jest.fn().mockResolvedValue({ eligible: false, pricingEnabled: false }) }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: require('react-native').View }));
jest.mock('lucide-react-native', () => ({ Crown: require('react-native').View, X: require('react-native').View }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('react-native-purchases', () => ({
    __esModule: true,
    default: { checkTrialOrIntroductoryPriceEligibility: async (ids: string[]) => Object.fromEntries(ids.map(id => [id, { status: 1 }])) },
    INTRO_ELIGIBILITY_STATUS: { INTRO_ELIGIBILITY_STATUS_ELIGIBLE: 2 },
    PACKAGE_TYPE: { MONTHLY: 'MONTHLY', ANNUAL: 'ANNUAL', LIFETIME: 'LIFETIME', CUSTOM: 'CUSTOM' },
}));
const mockGetCurrentOffering = jest.fn();
let mockIsExpoGo = false;
jest.mock('../lib/subscription', () => ({
    getCurrentOffering: (...a: unknown[]) => mockGetCurrentOffering(...a),
    get isExpoGo() { return mockIsExpoGo; },
    isLifetimePackage: () => false,
    purchasePackage: jest.fn(),
    restorePurchases: jest.fn(),
    playStudentOption: () => null,
    studentOptionPriceString: () => null,
}));
jest.mock('../lib/analytics', () => ({
    Analytics: { paywallViewed: jest.fn(), subscriptionStarted: jest.fn(), freeTrialStarted: jest.fn(), purchasesRestored: jest.fn() },
}));
jest.mock('../lib/notificationService', () => ({ scheduleTrialEndingReminder: jest.fn() }));
jest.mock('../lib/proWelcome', () => ({ emitProWelcome: jest.fn() }));
jest.mock('../components/PromoOfferRow', () => ({ PromoOfferRow: () => null }));

import { ProPaywallModal } from '../components/ProPaywallModal';
import { Analytics } from '../lib/analytics';
import { paywallTriggerOrUnspecified, UNSPECIFIED_PAYWALL_TRIGGER } from '../lib/paywallTrigger';

const monthly = { identifier: '$rc_monthly', packageType: 'MONTHLY', product: { identifier: 'stash_ai_pro_monthly', price: 6.99, priceString: '£6.99', currencyCode: 'GBP', subscriptionPeriod: 'P1M', introPrice: null } };
const served = (identifier: string) => ({ identifier, metadata: {}, availablePackages: [monthly] });

beforeEach(() => { jest.clearAllMocks(); mockIsExpoGo = false; mockGetCurrentOffering.mockResolvedValue(served('monthly_only')); });

describe('the wire', () => {
    test('trigger and the served offering id go out on paywall_viewed', async () => {
        render(<ProPaywallModal visible onClose={() => {}} trigger="pot_limit" />);
        await waitFor(() => expect(Analytics.paywallViewed).toHaveBeenCalledTimes(1));
        expect(Analytics.paywallViewed).toHaveBeenCalledWith(expect.objectContaining({
            trigger: 'pot_limit', arm: 'monthly_only', offering: 'monthly_only', offering_status: 'loaded', route_pattern: '/spending',
        }));
    });

    test('a caller that bypasses the type is sent as "unspecified", never undefined/null', async () => {
        render(<ProPaywallModal visible onClose={() => {}} {...({} as { trigger: string })} />);
        await waitFor(() => expect(Analytics.paywallViewed).toHaveBeenCalled());
        expect((Analytics.paywallViewed as jest.Mock).mock.calls[0][0].trigger).toBe(UNSPECIFIED_PAYWALL_TRIGGER);
        render(<ProPaywallModal visible onClose={() => {}} trigger={'   '} />);
        await waitFor(() => expect(Analytics.paywallViewed).toHaveBeenCalledTimes(2));
        expect((Analytics.paywallViewed as jest.Mock).mock.calls[1][0].trigger).toBe('unspecified');
    });

    test('no offering from RevenueCat: offering is null and says why', async () => {
        mockGetCurrentOffering.mockResolvedValue(null);
        render(<ProPaywallModal visible onClose={() => {}} trigger="bank_linking" />);
        await waitFor(() => expect(Analytics.paywallViewed).toHaveBeenCalled());
        expect(Analytics.paywallViewed).toHaveBeenCalledWith(expect.objectContaining({
            trigger: 'bank_linking', offering: null, offering_status: 'unavailable',
        }));
    });

    test('a build with no store (Expo Go) says so', async () => {
        mockIsExpoGo = true;
        render(<ProPaywallModal visible onClose={() => {}} trigger="export" />);
        await waitFor(() => expect(Analytics.paywallViewed).toHaveBeenCalled());
        expect(Analytics.paywallViewed).toHaveBeenCalledWith(expect.objectContaining({ offering: null, offering_status: 'expo_go' }));
    });
});

describe('paywallTriggerOrUnspecified', () => {
    test.each([
        ['atlas_limit', 'atlas_limit'], ['  export ', 'export'], ['', 'unspecified'], ['   ', 'unspecified'],
        [undefined, 'unspecified'], [null, 'unspecified'],
    ])('%j -> %j', (input, expected) => {
        expect(paywallTriggerOrUnspecified(input as string | undefined)).toBe(expected);
    });
});

describe('the type: trigger is required (tsc is the gate; these lines fail to compile if it ever becomes optional)', () => {
    test('compile-time contract', () => {
        // @ts-expect-error trigger is required on ProPaywallModal
        const missing = <ProPaywallModal visible onClose={() => {}} />;
        const present = <ProPaywallModal visible onClose={() => {}} trigger="x" />;
        expect([missing, present]).toHaveLength(2);

        type OpenPaywall = ReturnType<typeof import('../context/ProStatusContext').useProStatus>['openPaywall'];
        const call = (open: OpenPaywall) => {
            // @ts-expect-error openPaywall() needs a trigger
            open();
            open('pro_badge');
        };
        expect(typeof call).toBe('function');
    });
});

describe('every caller names its trigger (source guard)', () => {
    const root = join(__dirname, '..');
    const walk = (dir: string): string[] => readdirSync(dir).flatMap(name => {
        const p = join(dir, name);
        if (name === 'node_modules' || name.startsWith('.')) return [];
        return statSync(p).isDirectory() ? walk(p) : /\.(tsx?)$/.test(name) ? [p] : [];
    });
    const files = ['app', 'components', 'context', 'hooks'].flatMap(d => walk(join(root, d)));

    test('no <ProPaywallModal> element is written without a trigger prop', () => {
        const offenders: string[] = [];
        for (const file of files) {
            if (file.endsWith('components/ProPaywallModal.tsx')) continue;
            const src = readFileSync(file, 'utf8');
            for (const m of src.matchAll(/<ProPaywallModal\b([\s\S]*?)\/>/g)) {
                if (!/\btrigger\s*=/.test(m[1])) offenders.push(file.replace(root + '/', ''));
            }
        }
        expect(offenders).toEqual([]);
    });

    test('openPaywall() / openGlobalPaywall() are never called without an argument', () => {
        const offenders = files.filter(f => /\b(openPaywall|openGlobalPaywall)\(\s*\)/.test(readFileSync(f, 'utf8')));
        expect(offenders.map(f => f.replace(root + '/', ''))).toEqual([]);
    });
});
