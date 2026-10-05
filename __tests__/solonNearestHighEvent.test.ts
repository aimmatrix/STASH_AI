/**
 * __tests__/solonNearestHighEvent.test.ts
 *
 * loadNearestHighEvent feeds Solon's impulse check ("this buy competes with your
 * HIGH goal due in N days"). It reads owned AND joined-shared goals, and a
 * joined-shared goal can be in another currency, so a foreign-currency goal must
 * never trigger a home-currency comparison. A goal with no currency_code counts
 * as home (the same rule as lib/goalReserve.ts).
 */

const mockGoalRows = jest.fn();
const mockPrefs = jest.fn();

jest.mock('../lib/supabase', () => ({
    supabase: {
        from: () => {
            const chain: Record<string, unknown> = {};
            for (const m of ['select', 'is', 'gte', 'order']) chain[m] = () => chain;
            chain.limit = () => mockGoalRows();
            return chain;
        },
    },
}));
jest.mock('../lib/goals', () => ({
    fetchGoalPriorityPrefs: (...a: unknown[]) => mockPrefs(...a),
}));
// Native / heavy modules pulled in by loadSpendContext's other imports.
jest.mock('../lib/wallet', () => ({ getManualWalletBalance: jest.fn() }));
jest.mock('../lib/safeToSpend', () => ({ deriveSafeToSpend: jest.fn() }));
jest.mock('../lib/goalReserveLoader', () => ({ loadGoalReserveInputs: jest.fn() }));
jest.mock('../utils/payCycle', () => ({ getPayCycle: jest.fn() }));
jest.mock('expo-calendar', () => ({}));
jest.mock('../lib/runwayStore', () => ({ loadActiveRunwayState: jest.fn() }));

import { loadNearestHighEvent } from '../lib/solon/loadSpendContext';

const NOW = new Date('2026-10-01T09:00:00');

function row(overrides: Record<string, unknown>) {
    return {
        id: 'g1',
        name: 'Festival',
        target_amount: 300,
        current_amount: 0,
        target_date: '2026-10-15',
        currency_code: 'GBP',
        is_shared: false,
        priority: 'high',
        ...overrides,
    };
}

beforeEach(() => {
    jest.clearAllMocks();
    mockPrefs.mockResolvedValue(new Map());
});

describe('loadNearestHighEvent — currency', () => {
    it('skips a foreign-currency HIGH goal and falls through to the next home-currency one', async () => {
        mockGoalRows.mockResolvedValue({
            data: [
                row({ id: 'eur', name: 'Berlin trip', currency_code: 'EUR', target_date: '2026-10-10' }),
                row({ id: 'gbp', name: 'Festival', currency_code: 'GBP', target_date: '2026-10-15' }),
            ],
            error: null,
        });
        const event = await loadNearestHighEvent('u1', NOW, 'GBP');
        expect(event?.name).toBe('Festival');
    });

    it('returns null when the only HIGH goal is foreign', async () => {
        mockGoalRows.mockResolvedValue({ data: [row({ currency_code: 'EUR' })], error: null });
        expect(await loadNearestHighEvent('u1', NOW, 'GBP')).toBeNull();
    });

    it('counts a null currency_code as home', async () => {
        mockGoalRows.mockResolvedValue({ data: [row({ currency_code: null })], error: null });
        expect((await loadNearestHighEvent('u1', NOW, 'GBP'))?.name).toBe('Festival');
    });

    it('does not filter when the home currency is unknown', async () => {
        mockGoalRows.mockResolvedValue({ data: [row({ currency_code: 'EUR' })], error: null });
        expect((await loadNearestHighEvent('u1', NOW, null))?.name).toBe('Festival');
    });

    it('still reads a joined-shared goal priority from the viewer prefs', async () => {
        mockPrefs.mockResolvedValue(new Map([['g1', 'high']]));
        mockGoalRows.mockResolvedValue({
            data: [row({ is_shared: true, priority: 'low' })],
            error: null,
        });
        expect((await loadNearestHighEvent('u1', NOW, 'GBP'))?.name).toBe('Festival');
    });
});
