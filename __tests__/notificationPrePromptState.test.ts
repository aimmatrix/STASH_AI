/**
 * lib/notificationPrePromptState.ts — the shared snooze state for the
 * notification pre-prompt (moved out of app/(tabs)/index.tsx).
 */
const mockStorage: Record<string, string> = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(async (key: string) => mockStorage[key] ?? null),
        setItem: jest.fn(async (key: string, value: string) => { mockStorage[key] = value; }),
    },
}));

import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    PREPROMPT_LEGACY_KEY,
    PREPROMPT_MAX_COUNT,
    PREPROMPT_SNOOZE_MS,
    PREPROMPT_STATE_KEY,
    getPrepromptState,
    isPrepromptDue,
    recordPrepromptShown,
} from '../lib/notificationPrePromptState';

beforeEach(() => {
    jest.clearAllMocks();
    for (const k of Object.keys(mockStorage)) delete mockStorage[k];
});

it('keeps the storage keys and limits Home already uses', () => {
    expect(PREPROMPT_STATE_KEY).toBe('notif_preprompt_state');
    expect(PREPROMPT_LEGACY_KEY).toBe('notif_preprompt_seen');
    expect(PREPROMPT_MAX_COUNT).toBe(3);
    expect(PREPROMPT_SNOOZE_MS).toBe(14 * 24 * 60 * 60 * 1000);
});

describe('getPrepromptState', () => {
    it('defaults to never shown', async () => {
        await expect(getPrepromptState()).resolves.toEqual({ count: 0, last: 0 });
    });

    it('migrates the legacy permanent latch to one show at time 0 (due again now)', async () => {
        mockStorage[PREPROMPT_LEGACY_KEY] = '1';
        const s = await getPrepromptState();
        expect(s).toEqual({ count: 1, last: 0 });
        expect(isPrepromptDue(s, 1_000)).toBe(true);
    });

    it('prefers the new key over the legacy latch', async () => {
        mockStorage[PREPROMPT_LEGACY_KEY] = '1';
        mockStorage[PREPROMPT_STATE_KEY] = JSON.stringify({ count: 2, last: 500 });
        await expect(getPrepromptState()).resolves.toEqual({ count: 2, last: 500 });
    });

    it('ignores a malformed record', async () => {
        mockStorage[PREPROMPT_STATE_KEY] = '{"count":"x"}';
        await expect(getPrepromptState()).resolves.toEqual({ count: 0, last: 0 });
        mockStorage[PREPROMPT_STATE_KEY] = 'not json';
        await expect(getPrepromptState()).resolves.toEqual({ count: 0, last: 0 });
    });
});

describe('recordPrepromptShown', () => {
    it('increments the count and stamps the time', async () => {
        await recordPrepromptShown(1_000);
        await recordPrepromptShown(2_000);
        expect(JSON.parse(mockStorage[PREPROMPT_STATE_KEY])).toEqual({ count: 2, last: 2_000 });
    });

    it('turns a legacy latch into a new-format record on the first show', async () => {
        mockStorage[PREPROMPT_LEGACY_KEY] = '1';
        await recordPrepromptShown(5_000);
        expect(JSON.parse(mockStorage[PREPROMPT_STATE_KEY])).toEqual({ count: 2, last: 5_000 });
    });

    it('never throws on a storage failure', async () => {
        (AsyncStorage.setItem as jest.Mock).mockRejectedValueOnce(new Error('disk full'));
        await expect(recordPrepromptShown(1)).resolves.toBeUndefined();
    });
});

describe('isPrepromptDue', () => {
    const now = 100 * PREPROMPT_SNOOZE_MS;

    it('is due when never shown', () => {
        expect(isPrepromptDue({ count: 0, last: 0 }, now)).toBe(true);
    });

    it('snoozes for 14 days after a show', () => {
        expect(isPrepromptDue({ count: 1, last: now - PREPROMPT_SNOOZE_MS + 1 }, now)).toBe(false);
        expect(isPrepromptDue({ count: 1, last: now - PREPROMPT_SNOOZE_MS }, now)).toBe(true);
    });

    it('stops for good at the max count', () => {
        expect(isPrepromptDue({ count: PREPROMPT_MAX_COUNT - 1, last: 0 }, now)).toBe(true);
        expect(isPrepromptDue({ count: PREPROMPT_MAX_COUNT, last: 0 }, now)).toBe(false);
        expect(isPrepromptDue({ count: PREPROMPT_MAX_COUNT + 2, last: 0 }, now)).toBe(false);
    });
});
