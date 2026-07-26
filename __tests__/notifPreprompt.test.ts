/**
 * Regression guard for the notification pre-prompt snooze (push-notif-batch U3a).
 *
 * The original implementation set `notif_preprompt_seen`='1' on first dismiss and
 * never re-read it, so most users who dismissed the one-time pre-prompt never saw
 * the OS permission prompt again for the lifetime of the install — while the
 * profile toggles still told them notifications were on. In prod at the time,
 * 10 of 19 recently-active users had no push token.
 *
 * The failure mode is a prompt that never appears, which no amount of manual QA
 * reliably catches, and the rule is counter-plus-date logic that is easy to break
 * subtly. Hence these tests.
 */
const mockMemoryStore = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(async (k: string) => mockMemoryStore.get(k) ?? null),
        setItem: jest.fn(async (k: string, v: string) => {
            mockMemoryStore.set(k, v);
        }),
        removeItem: jest.fn(async (k: string) => {
            mockMemoryStore.delete(k);
        }),
    },
}));

import {
    getPrepromptState,
    recordPrepromptShown,
    isPrepromptDue,
    PREPROMPT_MAX_COUNT,
    PREPROMPT_SNOOZE_MS,
} from '../lib/notifPreprompt';

const STATE_KEY = 'notif_preprompt_state';
const LEGACY_KEY = 'notif_preprompt_seen';

beforeEach(() => {
    mockMemoryStore.clear();
    jest.restoreAllMocks();
});

describe('getPrepromptState', () => {
    it('defaults to never-shown for a fresh install', async () => {
        await expect(getPrepromptState()).resolves.toEqual({ count: 0, last: 0 });
    });

    it('reads back a persisted state', async () => {
        mockMemoryStore.set(STATE_KEY, JSON.stringify({ count: 2, last: 1_000 }));
        await expect(getPrepromptState()).resolves.toEqual({ count: 2, last: 1_000 });
    });

    it('migrates the legacy permanent latch to one prior show, due immediately', async () => {
        // This is the whole point of U3a: users silenced by the old latch must
        // get their remaining chances rather than staying muted forever.
        mockMemoryStore.set(LEGACY_KEY, '1');
        const state = await getPrepromptState();
        expect(state).toEqual({ count: 1, last: 0 });
        expect(isPrepromptDue(state, Date.now())).toBe(true);
    });

    it('prefers the new key over the legacy latch once both exist', async () => {
        mockMemoryStore.set(LEGACY_KEY, '1');
        mockMemoryStore.set(STATE_KEY, JSON.stringify({ count: 3, last: 500 }));
        await expect(getPrepromptState()).resolves.toEqual({ count: 3, last: 500 });
    });

    it('falls back to the default on corrupt JSON rather than throwing', async () => {
        mockMemoryStore.set(STATE_KEY, '{not json');
        await expect(getPrepromptState()).resolves.toEqual({ count: 0, last: 0 });
    });

    it('ignores a persisted object with the wrong shape', async () => {
        mockMemoryStore.set(STATE_KEY, JSON.stringify({ count: 'two', last: null }));
        await expect(getPrepromptState()).resolves.toEqual({ count: 0, last: 0 });
    });
});

describe('recordPrepromptShown', () => {
    it('increments the count and stamps the time', async () => {
        jest.spyOn(Date, 'now').mockReturnValue(123_456);
        await recordPrepromptShown();
        await expect(getPrepromptState()).resolves.toEqual({ count: 1, last: 123_456 });
    });

    it('accumulates across shows', async () => {
        jest.spyOn(Date, 'now').mockReturnValue(1_000);
        await recordPrepromptShown();
        jest.spyOn(Date, 'now').mockReturnValue(2_000);
        await recordPrepromptShown();
        await expect(getPrepromptState()).resolves.toEqual({ count: 2, last: 2_000 });
    });

    it('converts a migrated legacy latch into a real record, so the snooze applies', async () => {
        // Regression: if only the Enable handler wrote the new key, a user who
        // always dismisses would keep re-migrating as "due now" every session.
        mockMemoryStore.set(LEGACY_KEY, '1');
        jest.spyOn(Date, 'now').mockReturnValue(9_000);
        await recordPrepromptShown();

        const state = await getPrepromptState();
        expect(state).toEqual({ count: 2, last: 9_000 });
        expect(isPrepromptDue(state, 9_000)).toBe(false);
    });
});

describe('isPrepromptDue', () => {
    it('is due on a fresh install', () => {
        expect(isPrepromptDue({ count: 0, last: 0 }, 10_000)).toBe(true);
    });

    it('is not due once the max show count is reached', () => {
        expect(isPrepromptDue({ count: PREPROMPT_MAX_COUNT, last: 0 }, 10_000)).toBe(false);
    });

    it('is not due inside the snooze window', () => {
        const last = 1_000_000;
        expect(isPrepromptDue({ count: 1, last }, last + PREPROMPT_SNOOZE_MS - 1)).toBe(false);
    });

    it('becomes due once the snooze window has elapsed', () => {
        const last = 1_000_000;
        expect(isPrepromptDue({ count: 1, last }, last + PREPROMPT_SNOOZE_MS)).toBe(true);
    });

    it('treats last=0 as the never-shown sentinel, not an epoch timestamp', () => {
        // A literal date comparison against 0 would also return true here, but
        // for the wrong reason; this pins the intent so a future refactor that
        // drops the sentinel branch fails.
        expect(isPrepromptDue({ count: 1, last: 0 }, 0)).toBe(true);
    });

    it('respects the count ceiling even when the snooze has long elapsed', () => {
        expect(
            isPrepromptDue({ count: PREPROMPT_MAX_COUNT, last: 1 }, 1 + PREPROMPT_SNOOZE_MS * 10),
        ).toBe(false);
    });
});
