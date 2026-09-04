jest.mock('expo-secure-store', () => ({
    getItemAsync: jest.fn(async () => null),
    setItemAsync: jest.fn(async () => undefined),
    AFTER_FIRST_UNLOCK: 'AFTER_FIRST_UNLOCK',
}));
jest.mock('expo-localization', () => ({
    getLocales: () => [{ languageTag: 'en-GB' }],
    getCalendars: () => [{ timeZone: 'Europe/London' }],
}));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '2.1.10' } } }));
jest.mock('../lib/supabase', () => ({ supabase: { functions: { invoke: jest.fn() } } }));

import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';

import {
    GIVEAWAY_COLOURS,
    GIVEAWAY_COLOUR_META,
    __resetGiveawayMemo,
    collectDeviceSignals,
    giveawayDaysLeft,
    giveawayNextStreakMilestone,
    giveawayRankLabel,
    giveawayScheduleState,
    giveawayWindowOpen,
    type GiveawayStreak,
} from '../lib/giveaway';

/** The mocked module object — mutated per test so detectPhysical() sees the
 *  model identifier a real iOS build would report. */
const constantsMock = Constants as unknown as {
    platform?: { ios?: { platform?: string; model?: string; systemVersion?: string } };
};

describe('giveawayDaysLeft', () => {
    const now = new Date('2026-09-20T12:00:00Z');
    it('rounds up partial days and never goes negative', () => {
        expect(giveawayDaysLeft('2026-09-21T00:00:00Z', now)).toBe(1);
        expect(giveawayDaysLeft('2026-09-30T23:00:00Z', now)).toBe(11);
        expect(giveawayDaysLeft('2026-09-01T00:00:00Z', now)).toBe(0);
    });
    it('is 0 for a missing or garbage end', () => {
        expect(giveawayDaysLeft(null, now)).toBe(0);
        expect(giveawayDaysLeft('nope', now)).toBe(0);
    });
});

describe('giveawayWindowOpen', () => {
    const w = { starts_at: '2026-09-04T23:00:00Z', ends_at: '2026-09-30T23:00:00Z' };
    it('is inclusive of the start and exclusive of the end', () => {
        expect(giveawayWindowOpen(w, new Date('2026-09-04T22:59:59Z'))).toBe(false);
        expect(giveawayWindowOpen(w, new Date('2026-09-04T23:00:00Z'))).toBe(true);
        expect(giveawayWindowOpen(w, new Date('2026-09-30T22:59:59Z'))).toBe(true);
        expect(giveawayWindowOpen(w, new Date('2026-09-30T23:00:00Z'))).toBe(false);
    });
    it('is closed when either bound is missing', () => {
        expect(giveawayWindowOpen({ starts_at: null, ends_at: w.ends_at })).toBe(false);
        expect(giveawayWindowOpen({ starts_at: w.starts_at, ends_at: null })).toBe(false);
    });
});

describe('giveawayRankLabel', () => {
    it('formats a rank and dashes the rest', () => {
        expect(giveawayRankLabel(3)).toBe('#3');
        expect(giveawayRankLabel(0)).toBe('—');
        expect(giveawayRankLabel(null)).toBe('—');
    });
});

describe('giveawayNextStreakMilestone', () => {
    const bonuses = { '7': 3, '14': 5, '30': 8 };

    it('offers day 7 when nothing has been earned yet', () => {
        const streak: GiveawayStreak = { current: 0, bonuses, earned: [] };
        expect(giveawayNextStreakMilestone(streak)).toEqual({ day: 7, bonus: 3 });
    });

    it('keeps offering day 7 while the run sits at 7 but it has not landed', () => {
        const streak: GiveawayStreak = { current: 7, bonuses, earned: [] };
        expect(giveawayNextStreakMilestone(streak)).toEqual({ day: 7, bonus: 3 });
    });

    it('moves on to day 14 once day 7 is earned', () => {
        const streak: GiveawayStreak = { current: 7, bonuses, earned: [7] };
        expect(giveawayNextStreakMilestone(streak)).toEqual({ day: 14, bonus: 5 });
    });

    it('returns null once every milestone is behind the user', () => {
        const streak: GiveawayStreak = { current: 30, bonuses, earned: [7, 14, 30] };
        expect(giveawayNextStreakMilestone(streak)).toBeNull();
    });

    it('never throws on garbage bonuses or missing fields', () => {
        expect(() => giveawayNextStreakMilestone(null as unknown as GiveawayStreak)).not.toThrow();
        expect(giveawayNextStreakMilestone(null as unknown as GiveawayStreak)).toBeNull();

        const garbageBonuses = { foo: 'bar', '7': 'not-a-number' } as unknown as Record<string, number>;
        expect(() =>
            giveawayNextStreakMilestone({ current: 5, bonuses: garbageBonuses, earned: [7] }),
        ).not.toThrow();
        expect(
            giveawayNextStreakMilestone({ current: 5, bonuses: garbageBonuses, earned: [7] }),
        ).toBeNull();

        const missingFields = { current: NaN } as unknown as GiveawayStreak;
        expect(() => giveawayNextStreakMilestone(missingFields)).not.toThrow();
        expect(giveawayNextStreakMilestone(missingFields)).toBeNull();
    });
});

describe('colour metadata', () => {
    it('has display data for every MacBook Neo colour', () => {
        expect(GIVEAWAY_COLOURS).toEqual(['silver', 'blush', 'indigo', 'citrus']);
        for (const c of GIVEAWAY_COLOURS) {
            expect(GIVEAWAY_COLOUR_META[c].hex).toMatch(/^#[0-9A-F]{6}$/i);
            expect(GIVEAWAY_COLOUR_META[c].label.length).toBeGreaterThan(0);
        }
    });
});

describe('collectDeviceSignals', () => {
    beforeEach(() => {
        __resetGiveawayMemo();
        delete constantsMock.platform;
        (SecureStore.getItemAsync as jest.Mock).mockReset().mockResolvedValue(null);
        (SecureStore.setItemAsync as jest.Mock).mockReset().mockResolvedValue(undefined);
    });
    afterAll(() => { delete constantsMock.platform; });

    it('survives missing native modules and still reports the stable fields', async () => {
        const s = await collectDeviceSignals();
        expect(s.platform).toBe('ios');
        expect(s.locale).toBe('en-GB');
        expect(s.timezone).toBe('Europe/London');
        expect(s.app_version).toBe('2.1.10');
        expect(s.screen).toMatch(/^\d+x\d+$/);
        // install_id is minted when SecureStore has none
        expect(typeof s.install_id).toBe('string');
        expect(s.install_id).toMatch(/^[0-9a-f-]{36}$/);
    });

    it('memoises within a session', async () => {
        const a = await collectDeviceSignals();
        const b = await collectDeviceSignals();
        expect(b).toBe(a);
    });
});

describe('detectPhysical (through collectDeviceSignals)', () => {
    beforeEach(() => {
        __resetGiveawayMemo();
        delete constantsMock.platform;
        (SecureStore.getItemAsync as jest.Mock).mockReset().mockResolvedValue(null);
        (SecureStore.setItemAsync as jest.Mock).mockReset().mockResolvedValue(undefined);
    });
    afterAll(() => { delete constantsMock.platform; });

    it('reads a simulator: the iOS "model" is the CPU architecture', async () => {
        constantsMock.platform = { ios: { platform: 'arm64' } };
        const s = await collectDeviceSignals();
        expect(s.model).toBe('arm64');
        expect(s.is_physical).toBe(false);
    });

    it('reads real hardware from the device identifier', async () => {
        constantsMock.platform = { ios: { platform: 'iPhone17,1', systemVersion: '18.2' } };
        const s = await collectDeviceSignals();
        expect(s.model).toBe('iPhone17,1');
        expect(s.is_physical).toBe(true);
        expect(s.os_version).toBe('18.2');
    });

    it('stays null — never a guess — when no model is reported', async () => {
        const s = await collectDeviceSignals();
        expect(s.model).toBeNull();
        expect(s.is_physical).toBeNull();
    });
});

describe('getInstallId (through collectDeviceSignals)', () => {
    beforeEach(() => {
        __resetGiveawayMemo();
        delete constantsMock.platform;
        (SecureStore.getItemAsync as jest.Mock).mockReset().mockResolvedValue(null);
        (SecureStore.setItemAsync as jest.Mock).mockReset().mockResolvedValue(undefined);
    });

    it('reuses the keychain value on a later session instead of minting a new one', async () => {
        const first = await collectDeviceSignals();
        expect(SecureStore.setItemAsync).toHaveBeenCalledTimes(1);

        // Next session: the keychain hands back what was stored (it survives a
        // delete + reinstall, which is the whole point of this signal).
        (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(first.install_id);
        __resetGiveawayMemo();

        const second = await collectDeviceSignals();
        expect(second.install_id).toBe(first.install_id);
        expect(SecureStore.setItemAsync).toHaveBeenCalledTimes(1);
    });
});

describe('giveawayScheduleState', () => {
    const w = { starts_at: '2026-09-04T23:00:00Z', ends_at: '2026-09-30T23:00:00Z', phase: 'main' as const, retention: { ends_at: null } };
    it('is upcoming before the window opens, with days counted to the close', () => {
        expect(giveawayScheduleState(w, new Date('2026-09-04T12:00:00Z'))).toEqual({ kind: 'upcoming', daysLeft: 27 });
    });
    it('is open from the first instant of the window', () => {
        expect(giveawayScheduleState(w, new Date('2026-09-04T23:00:00Z'))).toEqual({ kind: 'open', daysLeft: 26 });
        expect(giveawayScheduleState(w, new Date('2026-09-20T12:00:00Z'))).toEqual({ kind: 'open', daysLeft: 11 });
    });
    it('is closed from the first instant after ends_at', () => {
        expect(giveawayScheduleState(w, new Date('2026-09-30T22:59:59Z')).kind).toBe('open');
        expect(giveawayScheduleState(w, new Date('2026-09-30T23:00:00Z'))).toEqual({ kind: 'closed', daysLeft: 0 });
    });
    it('follows the server into the retention phase and counts to the second close', () => {
        const r = { ...w, phase: 'retention' as const, retention: { ends_at: '2026-10-31T00:00:00Z' } };
        expect(giveawayScheduleState(r, new Date('2026-10-20T00:00:00Z'))).toEqual({ kind: 'retention', daysLeft: 11 });
    });
    it('treats missing bounds as open rather than crashing', () => {
        expect(giveawayScheduleState({ starts_at: null, ends_at: null, phase: 'main' }, new Date()).kind).toBe('open');
    });
});
