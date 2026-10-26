/**
 * __tests__/accessRecapScreen.test.tsx
 *
 * The free-Pro recap (app/access/recap.tsx; P7, D22): from day 7 until the last
 * three days it is the "first week" recap — what the person has set up so far, no
 * price, no decision. From 72 hours before the end it is the final recap, which
 * sits next to the first price and leads to the decision. Both lead with the
 * person's own numbers (owner, 25 Oct): how their logged spending compares with
 * their plan (only when under), then their counts.
 */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ router: { push: (...a: unknown[]) => mockPush(...a) } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../lib/navigation', () => ({ safeGoBack: jest.fn() }));
jest.mock('../lib/access/accessEvents', () => ({ emitAccessEvent: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: { setItem: jest.fn(async () => {}), getItem: jest.fn(async () => null) } }));
jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
const mockNote = jest.fn();
jest.mock('../lib/access/accessMilestones', () => ({ noteMeaningfulAction: (...a: unknown[]) => mockNote(...a) }));

const mockStart = Date.parse('2026-11-11T12:00:00Z');
const mockEnd = mockStart + 336 * 3_600_000;
let mockA: { phase: string; now: number; hasGrant: boolean } = { phase: 'active', now: mockStart + 8 * 86_400_000, hasGrant: true };
let mockAccessCache: { source: unknown; value: unknown } | null = null;
jest.mock('../context/accessValue', () => ({
    useAccess: () => {
        if (mockAccessCache?.source !== mockA) {
            const a = mockA;
            mockAccessCache = {
                source: a,
                value: {
                    phase: a.phase,
                    grant: a.hasGrant ? { id: 'g1', startedAt: mockStart, endsAt: mockEnd } : null,
                    state: { experiment: null },
                    serverNow: () => a.now,
                },
            };
        }
        return mockAccessCache.value;
    },
}));
const mockIntro = { kind: 'intro', productId: 'p', firstPriceString: '£3.99', renewalPriceString: '£6.99', firstAmount: 3.99, renewalAmount: 6.99, currencyCode: 'GBP', arm: 'A', armMismatch: false };
const mockOfferActive: boolean[] = [];
jest.mock('../hooks/useAccessOffer', () => ({
    useAccessOffer: (_exp: unknown, active: boolean) => { mockOfferActive.push(active); return { status: 'ready', terms: mockIntro }; },
}));
let mockFacts = { manualExpenses: 5, scannedExpenses: 0, statementRows: 0, billsSetUp: 2, goalsCreated: 0, planSaved: true };
let mockSpend: unknown = null;
jest.mock('../lib/access/accessRecap', () => ({
    ...jest.requireActual('../lib/access/accessRecap'),
    loadAccessRecapFacts: async () => mockFacts,
    loadPlanSpendSince: async () => mockSpend,
}));
// The plan the recap compares spending with: none by default (an account without the onboarding plan).
let mockPlan: Record<string, unknown> = { status: 'none' };
jest.mock('../hooks/usePlanWeek', () => ({ usePlanWeek: () => mockPlan }));

import AccessRecapScreen from '../app/access/recap';

const ready = async () => { await act(async () => {}); await act(async () => {}); };

beforeEach(() => {
    jest.clearAllMocks();
    mockOfferActive.length = 0;
    mockA = { phase: 'active', now: mockStart + 8 * 86_400_000, hasGrant: true };
    mockFacts = { manualExpenses: 5, scannedExpenses: 0, statementRows: 0, billsSetUp: 2, goalsCreated: 0, planSaved: true };
    mockSpend = null;
    mockPlan = { status: 'none' };
});

describe('first week (day 7 until the last 3 days)', () => {
    it('says what has been set up so far — no price, no decision', async () => {
        render(<AccessRecapScreen />);
        await ready();
        expect(screen.getByText('Your first week with Stash')).toBeTruthy();
        // Their own counts, one per row (owner, 25 Oct: personal numbers), never an estimate.
        expect(screen.getByTestId('access-recap-stat-expenses').props.accessibilityLabel).toBe('Expenses saved: 5');
        expect(screen.getByTestId('access-recap-stat-bills').props.accessibilityLabel).toBe('Bills set up: 2');
        expect(screen.queryByTestId('access-recap-stat-goals')).toBeNull();
        expect(screen.queryByTestId('access-recap-under')).toBeNull();
        expect(screen.queryByText('To keep Pro')).toBeNull();
        expect(screen.queryByText('See how to keep Pro')).toBeNull();
        expect(screen.queryByText(/£/)).toBeNull();
        expect(screen.getByText('Back to my plan')).toBeTruthy();
        // The store price is not even read.
        expect(mockOfferActive.every(a => a === false)).toBe(true);
    });
});

describe('the final recap (the last 3 days)', () => {
    it('sits next to the first price and leads to the decision', async () => {
        mockA = { phase: 'ending_soon', now: mockEnd - 40 * 3_600_000, hasGrant: true };
        render(<AccessRecapScreen />);
        await ready();
        expect(screen.getByText('Your 14 days with Stash')).toBeTruthy();
        expect(screen.getByText('To keep Pro')).toBeTruthy();
        expect(screen.getByText('£3.99 for your first month, then £6.99 a month. Renews monthly until you cancel.')).toBeTruthy();
        fireEvent.press(screen.getByText('See how to keep Pro'));
        expect(mockNote).toHaveBeenCalledWith('u1', expect.objectContaining({ action: 'recap_decision', phase: 'ending_soon' }));
        expect(mockPush).toHaveBeenCalledWith('/access?source=recap');
    });

    it('after the end it still shows, with the end told plainly', async () => {
        mockA = { phase: 'expired', now: mockEnd + 3_600_000, hasGrant: true };
        render(<AccessRecapScreen />);
        await ready();
        expect(screen.getByText(/Your free Pro ended .*\. No payment was taken\./)).toBeTruthy();
    });
});

describe('their own numbers', () => {
    const NOW = mockStart + 11 * 86_400_000 + 3_600_000;
    beforeEach(() => {
        jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'setInterval', 'queueMicrotask'] });
        mockA = { phase: 'ending_soon', now: NOW, hasGrant: true };
        // Saved 11 days ago: £900 over 18 days (£50 a day); £387.36 left over the 7 days to go.
        mockPlan = { status: 'ready', left: 387.36, days: 7, savedAt: new Date(mockStart).toISOString(), currencySymbol: '£' };
    });
    afterEach(() => jest.useRealTimers());

    it('says how much less than the plan they spent, going by what they logged, and the days they logged', async () => {
        mockSpend = { before: 512.64, today: 0, count: 9, days: 8 };
        mockFacts = { ...mockFacts, manualExpenses: 9, billsSetUp: 0 };
        render(<AccessRecapScreen />);
        await ready();
        const under = screen.getByTestId('access-recap-under');
        expect(under.props.accessibilityLabel).toMatch(/^You've spent .*37\.36.* less than your plan allowed\. Going by the spending you logged\.$/);
        expect(screen.getByTestId('access-recap-stat-expenses').props.accessibilityLabel).toBe('Expenses saved: 9');
        expect(screen.getByTestId('access-recap-stat-days').props.accessibilityLabel).toBe('Days you logged spending: 8 of 12');
    });

    it('says nothing about the plan when they spent more than it allowed', async () => {
        mockSpend = { before: 700, today: 0, count: 9, days: 8 };
        render(<AccessRecapScreen />);
        await ready();
        expect(screen.queryByTestId('access-recap-under')).toBeNull();
        expect(screen.getByTestId('access-recap-stat-expenses')).toBeTruthy();
    });

    it('with nothing countable it falls back to what was set up, and says so plainly', async () => {
        mockFacts = { manualExpenses: 0, scannedExpenses: 0, statementRows: 0, billsSetUp: 0, goalsCreated: 0, planSaved: true };
        mockSpend = { before: 0, today: 0, count: 0, days: 0 };
        render(<AccessRecapScreen />);
        await ready();
        expect(screen.queryByTestId('access-recap-stats')).toBeNull();
        expect(screen.getByText('You made your spending plan.')).toBeTruthy();
    });
});

it('with no grant there is nothing to recap and the screen says where the summary lives', async () => {
    mockA = { phase: 'not_in_pilot', now: mockStart, hasGrant: false };
    render(<AccessRecapScreen />);
    await ready();
    expect(screen.getByText('Your weekly summary is on your Home screen.')).toBeTruthy();
});
