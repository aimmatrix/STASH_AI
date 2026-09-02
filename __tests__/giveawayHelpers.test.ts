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

import {
    GIVEAWAY_COLOURS,
    GIVEAWAY_COLOUR_META,
    __resetGiveawayMemo,
    collectDeviceSignals,
    giveawayDaysLeft,
    giveawayRankLabel,
    giveawayWindowOpen,
} from '../lib/giveaway';

describe('giveawayDaysLeft', () => {
    const now = new Date('2026-09-20T12:00:00Z');
    it('rounds up partial days and never goes negative', () => {
        expect(giveawayDaysLeft('2026-09-21T00:00:00Z', now)).toBe(1);
        expect(giveawayDaysLeft('2026-10-12T00:00:00Z', now)).toBe(22);
        expect(giveawayDaysLeft('2026-09-01T00:00:00Z', now)).toBe(0);
    });
    it('is 0 for a missing or garbage end', () => {
        expect(giveawayDaysLeft(null, now)).toBe(0);
        expect(giveawayDaysLeft('nope', now)).toBe(0);
    });
});

describe('giveawayWindowOpen', () => {
    const w = { starts_at: '2026-09-14T00:00:00Z', ends_at: '2026-10-12T00:00:00Z' };
    it('is inclusive of the start and exclusive of the end', () => {
        expect(giveawayWindowOpen(w, new Date('2026-09-13T23:59:59Z'))).toBe(false);
        expect(giveawayWindowOpen(w, new Date('2026-09-14T00:00:00Z'))).toBe(true);
        expect(giveawayWindowOpen(w, new Date('2026-10-11T23:59:59Z'))).toBe(true);
        expect(giveawayWindowOpen(w, new Date('2026-10-12T00:00:00Z'))).toBe(false);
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
    beforeEach(() => __resetGiveawayMemo());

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
