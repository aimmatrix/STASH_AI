/**
 * __tests__/overDays.test.ts
 *
 * Unit tests for lib/overDays.ts — the consecutive over-allowance day tracker
 * behind the recalibration card.
 *
 * Days are simulated by SEEDING the store with real calendar-day strings
 * (today / yesterday / N days ago) rather than by faking the clock, matching
 * the idiom in __tests__/loggingStreak.test.ts. That keeps the DST-safe
 * setDate(-1) logic under test instead of mocked away.
 */

// ── In-memory AsyncStorage mock ───────────────────────────────────────────────
const mockMemoryStore = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(async (k: string) => mockMemoryStore.get(k) ?? null),
        setItem: jest.fn(async (k: string, v: string) => { mockMemoryStore.set(k, v); }),
        removeItem: jest.fn(async (k: string) => { mockMemoryStore.delete(k); }),
    },
}));

// eslint-disable-next-line import/first
import {
    avgRecentOverSpend,
    getOverDaysState,
    isRecalibrationSnoozed,
    OVER_DAYS_KEY,
    RECAL_SNOOZE_KEY,
    RECALIBRATE_THRESHOLD,
    recordOverDayObservation,
    resetOverDays,
    snoozeRecalibration,
    type OverDaysState,
} from '../lib/overDays';

// ── Helpers ───────────────────────────────────────────────────────────────────

const USER = 'test-user-123';
const KEY = `${OVER_DAYS_KEY}:${USER}`;
const SNOOZE = `${RECAL_SNOOZE_KEY}:${USER}`;
const DAY_MS = 24 * 60 * 60 * 1000;

function todayStr() { return new Date().toDateString(); }
/** Calendar-based yesterday — DST-safe, matches the impl's calendarYesterdayStr(). */
function yesterdayStr() { const d = new Date(); d.setDate(d.getDate() - 1); return d.toDateString(); }
function daysAgoStr(n: number) { return new Date(Date.now() - n * DAY_MS).toDateString(); }

function seed(state: Partial<OverDaysState>) {
    mockMemoryStore.set(KEY, JSON.stringify({
        date: '',
        count: 0,
        recentSpent: [],
        recentAllowance: [],
        lastOverDate: '',
        ...state,
    }));
}

function stored(): OverDaysState {
    return JSON.parse(mockMemoryStore.get(KEY)!) as OverDaysState;
}

const over = (spent: number, allowance = 20) => ({ wasOver: true, spent, allowance });
const under = (spent: number, allowance = 20) => ({ wasOver: false, spent, allowance });

beforeEach(() => {
    mockMemoryStore.clear();
    jest.clearAllMocks();
});

// ── (1) consecutive over-days ────────────────────────────────────────────────

describe('consecutive over-days', () => {
    it('first ever over-day → count 1', async () => {
        const s = await recordOverDayObservation(USER, over(35));
        expect(s.count).toBe(1);
        expect(s.lastOverDate).toBe(todayStr());
        expect(s.recentSpent).toEqual([35]);
        expect(s.recentAllowance).toEqual([20]);
    });

    it('three consecutive over-days → count 3 (the recalibrate threshold)', async () => {
        // Days 1 and 2 already recorded; today is day 3.
        seed({
            date: yesterdayStr(),
            count: 2,
            recentSpent: [30, 34],
            recentAllowance: [20, 20],
            lastOverDate: yesterdayStr(),
        });
        const s = await recordOverDayObservation(USER, over(38));
        expect(s.count).toBe(3);
        expect(s.count).toBeGreaterThanOrEqual(RECALIBRATE_THRESHOLD);
        expect(s.recentSpent).toEqual([30, 34, 38]);
        expect(s.recentAllowance).toEqual([20, 20, 20]);
    });

    it('caps the recent arrays at the last 3 over-days', async () => {
        seed({
            date: yesterdayStr(),
            count: 3,
            recentSpent: [10, 20, 30],
            recentAllowance: [20, 20, 20],
            lastOverDate: yesterdayStr(),
        });
        const s = await recordOverDayObservation(USER, over(40, 21));
        expect(s.count).toBe(4);
        expect(s.recentSpent).toEqual([20, 30, 40]);
        expect(s.recentAllowance).toEqual([20, 20, 21]);
    });
});

// ── (2) an under-day breaks the chain ────────────────────────────────────────

describe('chain breaking', () => {
    it('an under-day between over-days restarts the next over-day at 1', async () => {
        // Over on day 1, nothing over on day 2 — today is day 3.
        seed({
            date: daysAgoStr(2),
            count: 2,
            recentSpent: [30, 34],
            recentAllowance: [20, 20],
            lastOverDate: daysAgoStr(2),
        });
        const s = await recordOverDayObservation(USER, over(31));
        expect(s.count).toBe(1);
        expect(s.recentSpent).toEqual([31]); // old over-day values discarded
    });

    it('an under observation on a fresh day does NOT reset while yesterday was over', async () => {
        seed({
            date: yesterdayStr(),
            count: 2,
            recentSpent: [30, 34],
            recentAllowance: [20, 20],
            lastOverDate: yesterdayStr(),
        });
        const s = await recordOverDayObservation(USER, under(4));
        expect(s.count).toBe(2);            // partial day proves nothing yet
        expect(s.date).toBe(todayStr());
        expect(s.lastOverDate).toBe(yesterdayStr());
        expect(mockMemoryStore.has(KEY)).toBe(true);
    });

    it('an under observation clears the blob once a full day elapsed under', async () => {
        seed({
            date: yesterdayStr(),
            count: 3,
            recentSpent: [30, 34, 38],
            recentAllowance: [20, 20, 20],
            lastOverDate: daysAgoStr(2), // yesterday ended under
        });
        const s = await recordOverDayObservation(USER, under(5));
        expect(s.count).toBe(0);
        expect(mockMemoryStore.has(KEY)).toBe(false);
    });

    it('an under observation with nothing stored is a no-op', async () => {
        const s = await recordOverDayObservation(USER, under(5));
        expect(s.count).toBe(0);
        expect(mockMemoryStore.has(KEY)).toBe(false);
    });
});

// ── (3) mid-day flip ─────────────────────────────────────────────────────────

describe('mid-day under → over flip', () => {
    it('same day seen under then over → counts exactly once', async () => {
        await recordOverDayObservation(USER, under(8));
        const s = await recordOverDayObservation(USER, over(26));
        expect(s.count).toBe(1);
        expect(s.recentSpent).toEqual([26]);
    });

    it('flip on a continuing chain increments once, not twice', async () => {
        seed({
            date: yesterdayStr(),
            count: 2,
            recentSpent: [30, 34],
            recentAllowance: [20, 20],
            lastOverDate: yesterdayStr(),
        });
        await recordOverDayObservation(USER, under(9));   // noon: still under
        expect(stored().count).toBe(2);
        const s = await recordOverDayObservation(USER, over(27)); // evening: over
        expect(s.count).toBe(3);
        expect(s.recentSpent).toEqual([30, 34, 27]);
        // A later under-looking read the same day must not undo it.
        const after = await recordOverDayObservation(USER, under(27));
        expect(after.count).toBe(3);
    });
});

// ── (4) repeat over-observations the same day ────────────────────────────────

describe('repeat over-observations within one day', () => {
    it('count stays stable while the tail values track the latest spend', async () => {
        const first = await recordOverDayObservation(USER, over(24, 20));
        expect(first.count).toBe(1);
        const second = await recordOverDayObservation(USER, over(31, 20));
        expect(second.count).toBe(1);
        expect(second.recentSpent).toEqual([31]);
        const third = await recordOverDayObservation(USER, over(45, 22));
        expect(third.count).toBe(1);
        expect(third.recentSpent).toEqual([45]);
        expect(third.recentAllowance).toEqual([22]);
    });

    it('only the tail entry is rewritten on a multi-day chain', async () => {
        seed({
            date: yesterdayStr(),
            count: 2,
            recentSpent: [30, 34],
            recentAllowance: [20, 20],
            lastOverDate: yesterdayStr(),
        });
        await recordOverDayObservation(USER, over(25));
        const s = await recordOverDayObservation(USER, over(41));
        expect(s.count).toBe(3);
        expect(s.recentSpent).toEqual([30, 34, 41]);
    });
});

// ── (5) getOverDaysState staleness ───────────────────────────────────────────

describe('getOverDaysState', () => {
    it('returns the state when the last over-day was today', async () => {
        seed({ date: todayStr(), count: 3, recentSpent: [1, 2, 3], recentAllowance: [1, 1, 1], lastOverDate: todayStr() });
        const s = await getOverDaysState(USER);
        expect(s?.count).toBe(3);
    });

    it('returns the state when the last over-day was yesterday (chain still live)', async () => {
        seed({ date: todayStr(), count: 2, recentSpent: [1, 2], recentAllowance: [1, 1], lastOverDate: yesterdayStr() });
        const s = await getOverDaysState(USER);
        expect(s?.count).toBe(2);
    });

    it('returns null when the last over-day was 3 days ago (stale chain)', async () => {
        seed({ date: daysAgoStr(3), count: 4, recentSpent: [1, 2, 3], recentAllowance: [1, 1, 1], lastOverDate: daysAgoStr(3) });
        expect(await getOverDaysState(USER)).toBeNull();
    });

    it('returns null when nothing is stored', async () => {
        expect(await getOverDaysState(USER)).toBeNull();
    });

    it('returns null on corrupt JSON without throwing', async () => {
        mockMemoryStore.set(KEY, '{not json');
        expect(await getOverDaysState(USER)).toBeNull();
    });

    it('does not mutate the store', async () => {
        seed({ date: todayStr(), count: 3, recentSpent: [1], recentAllowance: [1], lastOverDate: yesterdayStr() });
        const before = mockMemoryStore.get(KEY);
        await getOverDaysState(USER);
        expect(mockMemoryStore.get(KEY)).toBe(before);
    });
});

// ── (6) snooze ───────────────────────────────────────────────────────────────

describe('recalibration snooze', () => {
    it('a fresh snooze reads back as active', async () => {
        await snoozeRecalibration(USER);
        expect(await isRecalibrationSnoozed(USER)).toBe(true);
        expect(Number(mockMemoryStore.get(SNOOZE))).toBeGreaterThan(Date.now());
    });

    it('an expired snooze reads back as inactive', async () => {
        mockMemoryStore.set(SNOOZE, String(Date.now() - 1000));
        expect(await isRecalibrationSnoozed(USER)).toBe(false);
    });

    it('nothing stored → not snoozed', async () => {
        expect(await isRecalibrationSnoozed(USER)).toBe(false);
    });

    it('garbage stored → not snoozed', async () => {
        mockMemoryStore.set(SNOOZE, 'soon');
        expect(await isRecalibrationSnoozed(USER)).toBe(false);
    });

    it('honours a custom day count', async () => {
        await snoozeRecalibration(USER, 1);
        const until = Number(mockMemoryStore.get(SNOOZE));
        expect(until).toBeGreaterThan(Date.now());
        expect(until).toBeLessThanOrEqual(Date.now() + DAY_MS + 1000);
    });

    it('is per-user', async () => {
        await snoozeRecalibration(USER);
        expect(await isRecalibrationSnoozed('other-user')).toBe(false);
    });
});

// ── (7) avgRecentOverSpend ───────────────────────────────────────────────────

describe('avgRecentOverSpend', () => {
    const base: OverDaysState = { date: '', count: 0, recentSpent: [], recentAllowance: [], lastOverDate: '' };

    it('averages the tracked over-day spends', () => {
        expect(avgRecentOverSpend({ ...base, recentSpent: [30, 34, 38] })).toBe(34);
    });

    it('handles a single entry', () => {
        expect(avgRecentOverSpend({ ...base, recentSpent: [42] })).toBe(42);
    });

    it('returns 0 for an empty list', () => {
        expect(avgRecentOverSpend(base)).toBe(0);
    });
});

// ── resetOverDays ────────────────────────────────────────────────────────────

describe('resetOverDays', () => {
    it('clears the chain so a new budget is judged from scratch', async () => {
        await recordOverDayObservation(USER, over(35));
        expect(mockMemoryStore.has(KEY)).toBe(true);
        await resetOverDays(USER);
        expect(mockMemoryStore.has(KEY)).toBe(false);
        expect(await getOverDaysState(USER)).toBeNull();
    });

    it('leaves other users alone', async () => {
        await recordOverDayObservation(USER, over(35));
        await resetOverDays('other-user');
        expect(mockMemoryStore.has(KEY)).toBe(true);
    });
});
