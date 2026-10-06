/**
 * "Goodbye daily, hello weekly" deck (lib/weeklyStsIntro.ts): who sees it, what
 * the three cards say, that every word is translated, and that the dashboard
 * records it once (DB nudge key) without touching the per-release What's New stamp.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

const mockSeen = new Set<string>();
const mockMarked: { userId: string; key: string; reason: string }[] = [];
jest.mock('../lib/featureNudges', () => ({
    NUDGE_KEYS: { weeklyStsIntroV1: 'weeklyStsIntroV1' },
    hasSeenNudge: jest.fn(async (userId: string, key: string) => mockSeen.has(`${userId}:${key}`)),
    markNudgeSeen: jest.fn(async (userId: string, key: string, reason: string) => {
        mockSeen.add(`${userId}:${key}`);
        mockMarked.push({ userId, key, reason });
    }),
}));

import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { WEEKLY_STS_INTRO_UI_STRINGS } from '../constants/i18n/weeklyStsIntroStrings';
import {
    WEEKLY_STS_INTRO_ATLAS_QUESTION,
    buildWeeklyStsIntroSlides,
    hasSeenWeeklyStsIntro,
    isWeeklyStsIntroAudience,
    markWeeklyStsIntroSeen,
} from '../lib/weeklyStsIntro';

describe('isWeeklyStsIntroAudience', () => {
    it('shows to an account that had the daily headline, once past its first days', () => {
        expect(isWeeklyStsIntroAudience('2026-08-01T10:00:00Z', false)).toBe(true);
        expect(isWeeklyStsIntroAudience('2026-10-05T23:59:59Z', false)).toBe(true);
    });

    it('never shows to an account made after the weekly hero shipped (it never saw daily)', () => {
        expect(isWeeklyStsIntroAudience('2026-10-06T00:00:00Z', false)).toBe(false);
        expect(isWeeklyStsIntroAudience('2026-10-20T09:00:00Z', false)).toBe(false);
    });

    it('waits while the account is in its first days', () => {
        expect(isWeeklyStsIntroAudience('2026-10-04T10:00:00Z', true)).toBe(false);
    });

    it('fails closed on a missing or broken date', () => {
        expect(isWeeklyStsIntroAudience(undefined, false)).toBe(false);
        expect(isWeeklyStsIntroAudience(null, false)).toBe(false);
        expect(isWeeklyStsIntroAudience('not a date', false)).toBe(false);
    });
});

describe('buildWeeklyStsIntroSlides', () => {
    const slides = buildWeeklyStsIntroSlides();

    it('is three short cards: the change, the daily amount, the week', () => {
        expect(slides.map(s => s.id)).toEqual(['wsts_hello_weekly', 'wsts_daily_still_here', 'wsts_plan_the_week']);
        expect(slides[0].title).toBe('Goodbye daily. Hello weekly.');
        expect(slides[0].body).toContain('Say goodbye to daily Safe to Spend and hello to weekly Safe to Spend');
    });

    it("opens on the viewer's own weekly number", () => {
        expect(slides[0].art).toBe('hero');
    });

    it('says the daily amount is still under the weekly number', () => {
        expect(slides[1].title).toBe('Your daily amount is still there');
        expect(slides[1].body).toMatch(/just under the weekly number/);
    });

    it('has one quiet link, on the last card, into Atlas with a weekly question', () => {
        const withLinks = slides.filter(s => s.route);
        expect(withLinks.map(s => s.id)).toEqual(['wsts_plan_the_week']);
        expect(slides[2].ctaLabel).toBe('Ask Atlas');
        expect(slides[2].route).toBe(`/assistant/atlas?ask=${encodeURIComponent(WEEKLY_STS_INTRO_ATLAS_QUESTION)}`);
        expect(slides.some(s => s.action === 'log')).toBe(false);
    });

    it('declares every word it shows for translation', () => {
        const declared = new Set(WEEKLY_STS_INTRO_UI_STRINGS);
        const shown = slides.flatMap(s => [s.kicker, s.title, s.body]);
        expect(shown.filter(t => !declared.has(t))).toEqual([]);
        expect([...declared].filter(t => !shown.includes(t))).toEqual([]);
    });
});

describe.each(SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en'))('the deck is translated in %s', lang => {
    const table = getAutoTranslations(lang);
    it.each([...WEEKLY_STS_INTRO_UI_STRINGS, 'Ask Atlas'])('%s', source => {
        expect(typeof table[source]).toBe('string');
        expect(table[source].trim().length).toBeGreaterThan(0);
        expect(table[source]).not.toBe(source);
    });
});

describe('seen state', () => {
    beforeEach(() => {
        mockSeen.clear();
        mockMarked.length = 0;
    });

    it('is per user and fails closed without a user', async () => {
        expect(await hasSeenWeeklyStsIntro('u1')).toBe(false);
        await markWeeklyStsIntroSeen('u1', 'dismissed');
        expect(await hasSeenWeeklyStsIntro('u1')).toBe(true);
        expect(await hasSeenWeeklyStsIntro('u2')).toBe(false);
        expect(await hasSeenWeeklyStsIntro(undefined)).toBe(true);
        expect(mockMarked).toEqual([{ userId: 'u1', key: 'weeklyStsIntroV1', reason: 'dismissed' }]);
    });
});

describe('dashboard wiring', () => {
    const src = readFileSync(join(__dirname, '..', 'app/(tabs)/index.tsx'), 'utf8');
    const close = src.slice(src.indexOf('const handleWhatsNewClose = useCallback('));
    const branch = close.slice(0, close.indexOf('return;\n    }'));

    it('opens only when the hero really is weekly and the account had the daily headline', () => {
        expect(src).toMatch(/const weeklyIntroReady = !!heroWeekly && isWeeklyStsIntroAudience\(user\?\.created_at, inFirstDays\);/);
        expect(src).toMatch(/if \(tourVisibleRef\.current \|\| whatsNewVisibleRef\.current \|\| deferSecondaryPrompts\(\)\) return;\s*whatsNewKindRef\.current = 'weekly_intro';/);
    });

    it('closing it stamps the weekly key, keeps an interrupted deck due, and leaves the What\'s New stamp alone', () => {
        expect(branch).toContain("whatsNewKindRef.current === 'weekly_intro'");
        expect(branch).toContain("if (reason !== 'interrupted')");
        expect(branch).toContain('markWeeklyStsIntroSeen(user?.id');
        expect(branch).not.toContain('markWhatsNewSeen');
    });
});
