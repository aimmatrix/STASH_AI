/**
 * __tests__/loggingStreak.test.ts
 *
 * Unit tests for lib/loggingStreak.ts — the daily transaction-logging
 * streak tracker that mirrors the insight-streak logic.
 *
 * Native deps (analytics, notificationService) are mocked so only
 * loggingStreak.ts's own logic runs — avoids the known expo-modules-core
 * jest crash when a transitive import pulls in a native module.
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

// ── Mock heavy deps that would otherwise pull in native modules ───────────────
jest.mock('../lib/analytics', () => ({
    Analytics: {
        loggingStreakMilestone: jest.fn(),
    },
}));

jest.mock('../lib/notificationService', () => ({
    scheduleStreakReminder: jest.fn().mockResolvedValue(undefined),
    cancelStreakReminder: jest.fn().mockResolvedValue(undefined),
}));

// eslint-disable-next-line import/first
import { recordLoggingStreakDay, getLoggingStreak, LOGGING_STREAK_KEY } from '../lib/loggingStreak';

// ── Helpers ───────────────────────────────────────────────────────────────────

const USER = 'test-user-123';
const KEY = `${LOGGING_STREAK_KEY}:${USER}`;
const DAY_MS = 24 * 60 * 60 * 1000;

function todayStr() { return new Date().toDateString(); }
/** Calendar-based yesterday — DST-safe, matches the impl's calendarYesterdayStr(). */
function yesterdayStr() { const d = new Date(); d.setDate(d.getDate() - 1); return d.toDateString(); }
function daysAgoStr(n: number) { return new Date(Date.now() - n * DAY_MS).toDateString(); }

/** Seed the store with a specific date+count entry. */
function seedStore(date: string, count: number) {
    mockMemoryStore.set(KEY, JSON.stringify({ date, count }));
}

beforeEach(() => {
    mockMemoryStore.clear();
    jest.clearAllMocks();
});

// ── recordLoggingStreakDay ────────────────────────────────────────────────────

describe('recordLoggingStreakDay', () => {
    it('first ever call → count 1, isNewDay true', async () => {
        const result = await recordLoggingStreakDay(USER);
        expect(result).toEqual({ count: 1, isNewDay: true });
        // persisted correctly
        const stored = JSON.parse(mockMemoryStore.get(KEY)!);
        expect(stored.count).toBe(1);
        expect(stored.date).toBe(todayStr());
    });

    it('same calendar day repeat → isNewDay false, count unchanged', async () => {
        // First call
        const first = await recordLoggingStreakDay(USER);
        expect(first.isNewDay).toBe(true);
        expect(first.count).toBe(1);
        // Second call same day
        const second = await recordLoggingStreakDay(USER);
        expect(second).toEqual({ count: 1, isNewDay: false });
    });

    it('consecutive day (stored date = yesterday) → count increments', async () => {
        seedStore(yesterdayStr(), 5);
        const result = await recordLoggingStreakDay(USER);
        expect(result).toEqual({ count: 6, isNewDay: true });
    });

    it('gap > 1 day (stored date older) → resets to 1', async () => {
        seedStore(daysAgoStr(3), 10);
        const result = await recordLoggingStreakDay(USER);
        expect(result).toEqual({ count: 1, isNewDay: true });
    });

    it('handles corrupt stored JSON without throwing → treats as fresh start', async () => {
        mockMemoryStore.set(KEY, 'not-valid-json}}');
        const result = await recordLoggingStreakDay(USER);
        expect(result).toEqual({ count: 1, isNewDay: true });
    });
});

// ── getLoggingStreak ─────────────────────────────────────────────────────────

describe('getLoggingStreak', () => {
    it('stored date = today → returns count', async () => {
        seedStore(todayStr(), 7);
        expect(await getLoggingStreak(USER)).toBe(7);
    });

    it('stored date = yesterday → returns count (streak still live)', async () => {
        seedStore(yesterdayStr(), 4);
        expect(await getLoggingStreak(USER)).toBe(4);
    });

    it('stored date 3 days ago → returns 0 (streak broken)', async () => {
        seedStore(daysAgoStr(3), 5);
        expect(await getLoggingStreak(USER)).toBe(0);
    });

    it('nothing stored → returns 0', async () => {
        expect(await getLoggingStreak(USER)).toBe(0);
    });

    it('corrupt stored JSON → returns 0 without throwing', async () => {
        mockMemoryStore.set(KEY, '{bad json');
        expect(await getLoggingStreak(USER)).toBe(0);
    });

    it('does NOT mutate the store (read-only)', async () => {
        seedStore(yesterdayStr(), 3);
        await getLoggingStreak(USER);
        // Value should still be yesterday's date, not today's
        const stored = JSON.parse(mockMemoryStore.get(KEY)!);
        expect(stored.date).toBe(yesterdayStr());
    });
});
