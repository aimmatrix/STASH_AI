/**
 * __tests__/accessAllowanceMembership.test.tsx
 *
 * The membership and expiry screen with the free weekly allowance (DECISIONS D26, app/access/index.tsx):
 *   - "Always free" gains "Add up to 5 expenses a week"; the Pro row "Add expenses and scans" becomes
 *     "Unlimited expenses, and scans" (only while the switch is on and the server enforces);
 *   - opened with reason=allowance_used it leads with "You've used this week's 5 free expenses. They come back on
 *     Monday." (singular for a weekly number of 1), and never without the reason, off the expired screen, or with the
 *     allowance off;
 *   - with the allowance off (an older server, switch off) the lists are exactly the old ones;
 *   - there is still exactly one button.
 */
// Europe/London: the reset below is Monday 26 Oct 00:00 GMT, and the weekday is the viewer's local one.
process.env.TZ = 'Europe/London';

import React from 'react';
import { act, render, screen } from '@testing-library/react-native';
import { setActiveTranslationLanguage } from '../lib/i18n/translationStore';

let mockParams: Record<string, string> = { source: 'quick_expense' };
jest.mock('expo-router', () => ({
    router: { push: jest.fn(), replace: jest.fn() },
    useLocalSearchParams: () => mockParams,
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../lib/navigation', () => ({ dismissModal: jest.fn(), safeGoBack: jest.fn() }));
jest.mock('../lib/access/accessEvents', () => ({ emitAccessEvent: jest.fn() }));
jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
jest.mock('../context/ProStatusContext', () => ({ useProStatus: () => ({ refreshProStatus: jest.fn(), openPaywall: jest.fn() }) }));
jest.mock('../components/onboarding/plan/ui/useIsRtl', () => ({ useIsRtl: () => false }));

const mockEnd = Date.parse('2026-10-23T09:00:00Z');
const MONDAY = Date.parse('2026-10-26T00:00:00Z');
type Allowance = { enabled: boolean; perWeek: number; applies: boolean; usedThisWeek: number; remaining: number; resetsAt: number };
const mockRefresh = jest.fn();
let mockA: { phase: string; enforcementEnabled: boolean; allowance: Allowance | null };
let mockAccessCache: { source: unknown; value: unknown } | null = null;
jest.mock('../context/accessValue', () => ({
    useAccess: () => {
        // Stable between renders for the same scenario, like the real context (a new object each render re-runs effects).
        if (mockAccessCache?.source !== mockA) {
            const a = mockA;
            mockAccessCache = {
                source: a,
                value: {
                    phase: a.phase,
                    grant: { id: 'g1', startedAt: mockEnd - 336 * 3_600_000, endsAt: mockEnd },
                    state: { enforcementEnabled: a.enforcementEnabled, experiment: null },
                    expiredAllowance: a.allowance,
                    storeSubscribed: false,
                    startPending: false,
                    proUntil: null,
                    serverNow: () => Date.parse('2026-10-24T09:00:00Z'),
                    refresh: (...args: unknown[]) => mockRefresh(...args),
                },
            };
        }
        return mockAccessCache.value;
    },
}));

const intro = { kind: 'intro', productId: 'p', firstPriceString: '£3.99', renewalPriceString: '£6.99', firstAmount: 3.99, renewalAmount: 6.99, currencyCode: 'GBP', arm: 'A', armMismatch: false };
jest.mock('../hooks/useAccessOffer', () => ({
    useAccessOffer: () => ({ status: 'ready', terms: intro, reload: jest.fn() }),
    loadAccessOffer: jest.fn(async () => ({ status: 'ready', terms: intro, pkg: { id: 'pkg' } })),
}));
jest.mock('../lib/access/accessRecap', () => ({
    ...jest.requireActual('../lib/access/accessRecap'),
    loadAccessRecapFacts: async () => ({ manualExpenses: 20, scannedExpenses: 3, statementRows: 0, billsSetUp: 4, goalsCreated: 2, planSaved: true }),
}));
jest.mock('../lib/access/exportRecords', () => ({ exportTransactionsCsv: jest.fn(async () => 'shared') }));
jest.mock('../lib/subscription', () => ({
    purchasePackage: jest.fn(),
    restorePurchases: jest.fn(async () => ({ success: true, isPro: false })),
    ensureStashProSync: jest.fn(async () => ({ isPro: true })),
}));
jest.mock('../lib/subscriptionEvents', () => ({ notifySubscriptionsChanged: jest.fn() }));

import AccessScreen from '../app/access/index';

const allowance = (over: Partial<Allowance> = {}): Allowance => ({
    enabled: true, perWeek: 5, applies: true, usedThisWeek: 5, remaining: 0, resetsAt: MONDAY, ...over,
});
const ready = async () => { await act(async () => {}); await act(async () => {}); };
const REASON = 'access-allowance-used';

beforeEach(() => {
    jest.clearAllMocks();
    mockParams = { source: 'quick_expense' };
    mockA = { phase: 'expired', enforcementEnabled: true, allowance: allowance({ usedThisWeek: 2, remaining: 3 }) };
    mockAccessCache = null;
});
afterEach(() => setActiveTranslationLanguage('en'));

describe('the lists', () => {
    it('the allowance is free, and Pro is unlimited expenses and scans', async () => {
        render(<AccessScreen />);
        await ready();
        expect(screen.getByText('Add up to 5 expenses a week')).toBeTruthy();
        expect(screen.getByText('Unlimited expenses, and scans')).toBeTruthy();
        expect(screen.queryByText('Add expenses and scans')).toBeNull();
        // The rest of both lists is as it was.
        for (const row of ['See your records', 'Export them', 'Account and billing', 'Atlas and Solon', 'New plans, bills and goals']) {
            expect(screen.getByText(row)).toBeTruthy();
        }
    });

    it('the free row is listed under "Always free" and the Pro row under "Needs Stash Pro"', async () => {
        render(<AccessScreen />);
        await ready();
        const words: string[] = [];
        const walk = (node: unknown): void => {
            if (typeof node === 'string') words.push(node);
            else if (Array.isArray(node)) node.forEach(walk);
            else if (node && typeof node === 'object') walk((node as { children?: unknown }).children);
        };
        walk(screen.getByTestId('access-lists').props.children ? screen.toJSON() : null);
        const at = (label: string) => words.indexOf(label);
        expect(at('Always free')).toBeGreaterThan(-1);
        expect(at('Always free')).toBeLessThan(at('Add up to 5 expenses a week'));
        expect(at('Add up to 5 expenses a week')).toBeLessThan(at('Needs Stash Pro'));
        expect(at('Needs Stash Pro')).toBeLessThan(at('Unlimited expenses, and scans'));
    });

    it('a weekly number of 1 is singular', async () => {
        mockA.allowance = allowance({ perWeek: 1, usedThisWeek: 0, remaining: 1 });
        render(<AccessScreen />);
        await ready();
        expect(screen.getByText('Add 1 expense a week')).toBeTruthy();
    });

    it.each([
        ['an older server (no allowance)', null, true],
        ['the switch off', allowance({ enabled: false }), true],
    ])('%s: exactly the old lists', async (_name, a, enforcementEnabled) => {
        mockA = { phase: 'expired', enforcementEnabled, allowance: a };
        render(<AccessScreen />);
        await ready();
        expect(screen.getByText('Add expenses and scans')).toBeTruthy();
        expect(screen.queryByText('Unlimited expenses, and scans')).toBeNull();
        expect(screen.queryByTestId('access-row-allowance')).toBeNull();
        expect(screen.queryByText(/expenses a week/)).toBeNull();
    });

    it('translated, with the number in (Spanish)', async () => {
        setActiveTranslationLanguage('es');
        render(<AccessScreen />);
        await ready();
        expect(screen.getByText('Añade hasta 5 gastos a la semana')).toBeTruthy();
        expect(screen.getByText('Gastos y escaneos ilimitados')).toBeTruthy();
    });
});

describe('opened because this week\'s free expenses are gone (reason=allowance_used)', () => {
    beforeEach(() => { mockParams = { source: 'quick_expense', reason: 'allowance_used' }; });

    it('the first thing it says is when they come back', async () => {
        render(<AccessScreen />);
        await ready();
        expect(screen.getByTestId(REASON).props.accessibilityRole).toBe('alert');
        expect(screen.getByText("You've used this week's 5 free expenses. They come back on Monday.")).toBeTruthy();
        // And the usual expired screen is under it, with one button.
        expect(screen.getByText('Your free Pro has ended')).toBeTruthy();
        expect(screen.getAllByText('Subscribe')).toHaveLength(1);
    });

    it('a weekly number of 1 is singular', async () => {
        mockA.allowance = allowance({ perWeek: 1, usedThisWeek: 1, remaining: 0 });
        render(<AccessScreen />);
        await ready();
        expect(screen.getByText("You've used this week's free expense. It comes back on Monday.")).toBeTruthy();
    });

    it('translated, with the weekday in that language (German)', async () => {
        setActiveTranslationLanguage('de');
        render(<AccessScreen />);
        await ready();
        expect(screen.getByText('Du hast deine 5 kostenlosen Ausgaben dieser Woche aufgebraucht. Am Montag sind sie zurück.')).toBeTruthy();
    });

    it('not with the allowance off, and not off the expired screen', async () => {
        mockA = { phase: 'expired', enforcementEnabled: true, allowance: null };
        const first = render(<AccessScreen />);
        await ready();
        expect(screen.queryByTestId(REASON)).toBeNull();
        first.unmount();
        mockA = { phase: 'ending_soon', enforcementEnabled: true, allowance: allowance() };
        render(<AccessScreen />);
        await ready();
        expect(screen.queryByTestId(REASON)).toBeNull();
    });
});

describe('without the reason the screen does not talk about the week', () => {
    it('no reason line, whatever is left', async () => {
        render(<AccessScreen />);
        await ready();
        expect(screen.queryByTestId(REASON)).toBeNull();
        expect(screen.queryByText(/They come back on/)).toBeNull();
    });

    it('an unknown reason is ignored', async () => {
        mockParams = { source: 'quick_expense', reason: 'something_else' };
        render(<AccessScreen />);
        await ready();
        expect(screen.queryByTestId(REASON)).toBeNull();
    });
});
