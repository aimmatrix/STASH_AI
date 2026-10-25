/**
 * __tests__/accessRecapWindow.test.tsx
 *
 * G-i: every access recap counts the person's records over the SAME window (lib/access/accessRecap.ts
 * accessRecapWindow): the grant's start to now while the free Pro runs, and to its END once it is over.
 * The expiry screen (app/access/index.tsx, expired) and the recap screen (app/access/recap.tsx) both go
 * through the real loadAccessRecapFacts here, against a recording stand-in for the database, so what is
 * compared is the `created_at` range of the queries that actually go out, not an assumption about them.
 * (Since 25 Oct the Home banner and the membership screen in the last 3 days show no counts: they ask nothing.)
 */
import React from 'react';
import { act, render } from '@testing-library/react-native';

jest.mock('expo-router', () => ({
    router: { push: jest.fn(), replace: jest.fn() },
    useLocalSearchParams: () => ({ source: 'home_banner' }),
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../lib/navigation', () => ({ dismissModal: jest.fn(), safeGoBack: jest.fn() }));
jest.mock('../lib/access/accessEvents', () => ({ emitAccessEvent: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: { setItem: jest.fn(async () => {}), getItem: jest.fn(async () => null) } }));
jest.mock('../lib/access/accessMilestones', () => ({ noteMeaningfulAction: jest.fn() }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
jest.mock('../context/ProStatusContext', () => ({ useProStatus: () => ({ refreshProStatus: jest.fn(), openPaywall: jest.fn() }) }));
jest.mock('../components/onboarding/plan/ui/useIsRtl', () => ({ useIsRtl: () => false }));
jest.mock('../hooks/useAccessOffer', () => ({
    useAccessOffer: () => ({ status: 'unavailable' }),
    loadAccessOffer: jest.fn(async () => ({ status: 'unavailable' })),
}));
jest.mock('../lib/access/exportRecords', () => ({ exportTransactionsCsv: jest.fn(async () => 'shared') }));
jest.mock('../lib/subscription', () => ({
    purchasePackage: jest.fn(),
    restorePurchases: jest.fn(async () => ({ success: true, isPro: false })),
    ensureStashProSync: jest.fn(async () => ({ isPro: true })),
}));
jest.mock('../lib/subscriptionEvents', () => ({ notifySubscriptionsChanged: jest.fn() }));

// A recording stand-in for the database: every count query reports the created_at range it asked for.
const mockQueries: { table: string; from?: string; to?: string }[] = [];
jest.mock('../lib/supabase', () => ({
    supabase: {
        from: (table: string) => {
            const q: { table: string; from?: string; to?: string } = { table };
            const chain: Record<string, unknown> = {
                select: () => chain,
                eq: () => chain,
                or: () => chain,
                gte: (_column: string, value: string) => { q.from = value; return chain; },
                lt: (_column: string, value: string) => { q.to = value; mockQueries.push(q); return chain; },
                maybeSingle: async () => ({ data: null, error: null }),
                then: (resolve: (v: unknown) => unknown) => resolve({ count: 1, error: null }),
            };
            return chain;
        },
    },
}));

const H = 3_600_000;
const START = Date.parse('2026-10-24T09:00:00Z');
const END = START + 336 * H;
const mockStart = START;
const mockEnd = END;
let mockA: { phase: string; now: number } = { phase: 'ending_soon', now: END - 40 * H };
let mockAccessCache: { source: unknown; value: unknown } | null = null;
jest.mock('../context/accessValue', () => ({
    useAccess: () => {
        // Stable between renders for the same scenario, like the real context.
        if (mockAccessCache?.source !== mockA) {
            const a = mockA;
            mockAccessCache = {
                source: a,
                value: {
                    phase: a.phase,
                    grant: { id: 'g1', startedAt: mockStart, endsAt: mockEnd },
                    state: { grantHours: 336, enforcementEnabled: true, experiment: null },
                    storeSubscribed: false,
                    startPending: false,
                    startFailed: false,
                    proUntil: null,
                    serverNow: () => a.now,
                    refresh: jest.fn(),
                    openStart: jest.fn(),
                },
            };
        }
        return mockAccessCache.value;
    },
}));

import AccessScreen from '../app/access/index';
import AccessRecapScreen from '../app/access/recap';
import { AccessStatusBanner } from '../components/access/AccessStatusBanner';
import { accessRecapWindow } from '../lib/access/accessRecap';

const ready = async () => { await act(async () => {}); await act(async () => {}); await act(async () => {}); };

/** The distinct created_at ranges the count queries of one render asked for. */
const windowsAsked = () => Array.from(new Set(mockQueries.map(q => `${q.from} .. ${q.to}`)));
const iso = (ms: number) => new Date(ms).toISOString();

beforeEach(() => {
    jest.clearAllMocks();
    mockQueries.length = 0;
});

describe('the window itself', () => {
    const grant = { id: 'g1', startedAt: START, endsAt: END };

    it('is the grant start to now while the free Pro runs, and to the END once it is over', () => {
        expect(accessRecapWindow(grant, END - 40 * H)).toEqual({ from: START, to: END - 40 * H });
        expect(accessRecapWindow(grant, END - 1)).toEqual({ from: START, to: END - 1 });
        expect(accessRecapWindow(grant, END)).toEqual({ from: START, to: END });
        expect(accessRecapWindow(grant, END + 3 * H)).toEqual({ from: START, to: END });
        expect(accessRecapWindow(grant, END + 90 * 24 * H)).toEqual({ from: START, to: END });
    });
});

describe.each([
    ['the recap screen, in the last 3 days (ending soon)', 'ending_soon', END - 40 * H, () => <AccessRecapScreen />],
])('%s', (_name, phase, now, ui) => {
    it('counts every kind of record from the grant start to now', async () => {
        mockA = { phase, now };
        render(ui());
        await ready();
        // transactions (manual, scanned, statement), obligations, recurring payments, goals
        expect(mockQueries).toHaveLength(6);
        expect(windowsAsked()).toEqual([`${iso(START)} .. ${iso(now)}`]);
    });
});

describe.each([
    ['the expiry screen, once expired', () => <AccessScreen />],
    ['the recap screen, once expired', () => <AccessRecapScreen />],
])('%s', (_name, ui) => {
    it.each([
        ['an hour after the end', END + H],
        ['a week after the end', END + 7 * 24 * H],
    ])('%s: counts from the grant start to the END, not to now', async (_when, now) => {
        mockA = { phase: 'expired', now };
        render(ui());
        await ready();
        expect(mockQueries).toHaveLength(6);
        expect(windowsAsked()).toEqual([`${iso(START)} .. ${iso(END)}`]);
    });
});

it.each([
    ['the membership screen', () => <AccessScreen />],
    ['the Home banner', () => <AccessStatusBanner />],
])('%s in the last 3 days reads no counts (the recap has them)', async (_name, ui) => {
    mockA = { phase: 'ending_soon', now: END - 40 * H };
    render(ui());
    await ready();
    expect(mockQueries).toHaveLength(0);
});

it('the expiry screen and the ending-soon recap start at the same instant and differ only at the far end', async () => {
    mockA = { phase: 'ending_soon', now: END - 2 * H };
    const soon = render(<AccessRecapScreen />);
    await ready();
    const [soonFrom, soonTo] = windowsAsked()[0].split(' .. ');
    soon.unmount();
    mockQueries.length = 0;

    mockA = { phase: 'expired', now: END + 2 * H };
    render(<AccessScreen />);
    await ready();
    const [expiredFrom, expiredTo] = windowsAsked()[0].split(' .. ');

    expect(expiredFrom).toBe(soonFrom);
    expect(soonTo).toBe(iso(END - 2 * H));
    expect(expiredTo).toBe(iso(END));
});
