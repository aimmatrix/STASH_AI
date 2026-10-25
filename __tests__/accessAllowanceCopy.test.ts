/**
 * __tests__/accessAllowanceCopy.test.ts
 *
 * The words of the free weekly allowance (DECISIONS D26, lib/access/accessAllowance.ts), in all eight languages:
 *   - every line is a fixed English source with its own plural: a count of 1 has a source with no {count}, every other
 *     count the "{count}" source, so nothing ever says "1 expenses" (source-keyed i18n cannot inflect a noun);
 *   - every source is in the pilot's string list, the money-promise list (native review before non-English enrolment)
 *     and all seven translations, with no token left unfilled and no money amount in any line;
 *   - the scheduled "has ended" reminder NEVER names the allowance (it is shown days after it is scheduled, when the
 *     operator's switch may have changed): its body is the plain "Nothing was charged…" line in every language, and the
 *     two sources that once carried the promise are gone from every language.
 */
// Europe/London: the reset used below is Monday 26 Oct 00:00 GMT.
process.env.TZ = 'Europe/London';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { readFileSync } from 'fs';
import { join } from 'path';
import {
    allowanceAfterLine,
    allowanceBannerLine,
    allowanceFreeRow,
    allowanceKeptBody,
    allowanceProRow,
    allowanceQuietLine,
    allowanceResetWeekday,
    allowanceToastTitle,
    allowanceUsedNotice,
} from '../lib/access/accessAllowance';
import { accessReminderCopy, scheduleAccessReminders } from '../lib/access/accessNotifications';
import {
    ACCESS_PILOT_MONEY_STRINGS,
    ACCESS_PILOT_TRANSLATIONS,
    ACCESS_PILOT_UI_STRINGS,
} from '../constants/i18n/accessPilotStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { setActiveTranslationLanguage } from '../lib/i18n/translationStore';

const mockSchedule = jest.fn(async (..._a: unknown[]) => 'id');
jest.mock('expo-notifications', () => ({
    SchedulableTriggerInputTypes: { DATE: 'date' },
    cancelScheduledNotificationAsync: jest.fn(async () => {}),
    getAllScheduledNotificationsAsync: jest.fn(async () => []),
    scheduleNotificationAsync: (...a: unknown[]) => mockSchedule(...a),
}));
jest.mock('../lib/notificationPermission', () => ({ canDeliver: () => true, getNotificationPermissionState: async () => 'full' }));
jest.mock('../lib/notificationService', () => ({ supportsLocalNotifications: () => true }));

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');
const MONDAY = Date.parse('2026-10-26T00:00:00Z');

/** Every source this module adds, with whether it is the singular variant (a count of 1, no {count}). */
const SOURCES = [
    ['After that, you can still see and export everything and add {count} expenses a week. Everything else new needs Stash Pro.', 'plural'],
    ['After that, you can still see and export everything and add 1 expense a week. Everything else new needs Stash Pro.', 'singular'],
    ['No payment was taken. You can still add {count} expenses a week for free.', 'plural'],
    ['No payment was taken. You can still add 1 expense a week for free.', 'singular'],
    ["You've used this week's free expenses. More on {weekday}.", 'neutral'],
    ['{remaining} of {count} free expenses left this week', 'plural'],
    ['1 free expense left this week', 'singular'],
    ['{amount} logged · {remaining} free expenses left this week', 'plural'],
    ['{amount} logged · 1 free expense left this week', 'singular'],
    ["{amount} logged · that was this week's last free expense", 'neutral'],
    ['Add up to {count} expenses a week', 'plural'],
    ['Add 1 expense a week', 'singular'],
    ['Unlimited expenses, and scans', 'neutral'],
    ["You've used this week's {count} free expenses. They come back on {weekday}.", 'plural'],
    ["You've used this week's free expense. It comes back on {weekday}.", 'singular'],
    ['{merchant} is saved on this phone. It will be added when your free expenses come back on {weekday}.', 'neutral'],
] as const;

afterEach(() => setActiveTranslationLanguage('en'));

describe('English, with the number from the server', () => {
    it('the start notice\'s closing sentence', () => {
        expect(allowanceAfterLine(5)).toBe('After that, you can still see and export everything and add 5 expenses a week. Everything else new needs Stash Pro.');
        expect(allowanceAfterLine(1)).toBe('After that, you can still see and export everything and add 1 expense a week. Everything else new needs Stash Pro.');
        expect(allowanceAfterLine(20)).toContain('add 20 expenses a week');
    });

    it('Home\'s expired banner: free, or used up with the weekday', () => {
        expect(allowanceBannerLine(5, false, MONDAY)).toBe('No payment was taken. You can still add 5 expenses a week for free.');
        expect(allowanceBannerLine(1, false, MONDAY)).toBe('No payment was taken. You can still add 1 expense a week for free.');
        expect(allowanceBannerLine(5, true, MONDAY)).toBe("You've used this week's free expenses. More on Monday.");
        // Used up but the reset time is unknown: the line that needs a weekday is not guessed.
        expect(allowanceBannerLine(5, true, null)).toBe('No payment was taken. You can still add 5 expenses a week for free.');
    });

    it('the quiet line above the amount', () => {
        expect(allowanceQuietLine(5, 3, MONDAY)).toBe('3 of 5 free expenses left this week');
        expect(allowanceQuietLine(5, 1, MONDAY)).toBe('1 of 5 free expenses left this week');
        expect(allowanceQuietLine(5, 5, MONDAY)).toBe('5 of 5 free expenses left this week');
        expect(allowanceQuietLine(1, 1, MONDAY)).toBe('1 free expense left this week');
        expect(allowanceQuietLine(5, 0, MONDAY)).toBe("You've used this week's free expenses. More on Monday.");
        expect(allowanceQuietLine(1, 0, MONDAY)).toBe("You've used this week's free expenses. More on Monday.");
    });

    it('the toast: several, one, the last', () => {
        expect(allowanceToastTitle('£3.20', 4)).toBe('£3.20 logged · 4 free expenses left this week');
        expect(allowanceToastTitle('£3.20', 1)).toBe('£3.20 logged · 1 free expense left this week');
        expect(allowanceToastTitle('£3.20', 0)).toBe("£3.20 logged · that was this week's last free expense");
    });

    it('the membership screen: the free row, the Pro row, the reason line', () => {
        expect(allowanceFreeRow(5)).toBe('Add up to 5 expenses a week');
        expect(allowanceFreeRow(1)).toBe('Add 1 expense a week');
        expect(allowanceProRow()).toBe('Unlimited expenses, and scans');
        expect(allowanceUsedNotice(5, MONDAY)).toBe("You've used this week's 5 free expenses. They come back on Monday.");
        expect(allowanceUsedNotice(1, MONDAY)).toBe("You've used this week's free expense. It comes back on Monday.");
    });

    it('the alert for a kept expense', () => {
        expect(allowanceKeptBody('Greggs', MONDAY)).toBe('Greggs is saved on this phone. It will be added when your free expenses come back on Monday.');
    });

    it('nothing ever says "1 expenses" or leaves a token behind, and no line names money', () => {
        const lines = [
            ...[1, 2, 5, 20].flatMap(n => [allowanceAfterLine(n), allowanceBannerLine(n, false, MONDAY), allowanceBannerLine(n, true, MONDAY),
                allowanceFreeRow(n), allowanceUsedNotice(n, MONDAY)]),
            ...[1, 2, 5, 20].flatMap(per => [0, 1, 2, per].map(left => allowanceQuietLine(per, Math.min(left, per), MONDAY))),
            ...[0, 1, 2, 7].map(left => allowanceToastTitle('£3.20', left)),
            allowanceProRow(), allowanceKeptBody('Greggs', MONDAY),
        ];
        for (const line of lines) {
            expect(line).not.toMatch(/\b1 expenses\b/);
            expect(line).not.toMatch(/\{[a-zA-Z]+\}/);
        }
        // The only money in the whole set is the amount the toast was handed.
        for (const line of lines.filter(l => !l.includes('£3.20'))) expect(line).not.toMatch(/[£$€]|\d+\.\d\d/);
    });
});

describe('every source is wired and translated', () => {
    it.each(SOURCES)('%s', (source, kind) => {
        expect(ACCESS_PILOT_UI_STRINGS).toContain(source);
        // A free allowance is a promise about what costs nothing: it goes to native review with the other money lines.
        expect(ACCESS_PILOT_MONEY_STRINGS).toContain(source);
        // A singular source names its count in words; a plural one has a {count} or {remaining} to fill.
        if (kind === 'singular') expect(source).not.toMatch(/\{count\}|\{remaining\}/);
        if (kind === 'plural') expect(source).toMatch(/\{count\}|\{remaining\}/);
        for (const lang of NON_ENGLISH) {
            const translated = ACCESS_PILOT_TRANSLATIONS[lang]?.[source];
            expect({ lang, translated: typeof translated }).toEqual({ lang, translated: 'string' });
            expect(translated).not.toBe(source);
            if (kind === 'singular') expect({ lang, hasCount: /\{count\}|\{remaining\}/.test(translated as string) }).toEqual({ lang, hasCount: false });
        }
    });

    it('seven languages besides English, none missing a source', () => {
        expect([...NON_ENGLISH].sort()).toEqual(['ar', 'de', 'es', 'fr', 'it', 'nl', 'tr']);
        for (const lang of NON_ENGLISH) {
            const dict = ACCESS_PILOT_TRANSLATIONS[lang] ?? {};
            expect({ lang, missing: SOURCES.map(([s]) => s).filter(s => !dict[s]) }).toEqual({ lang, missing: [] });
        }
    });

    describe.each(NON_ENGLISH)('%s: what the screens actually show', lang => {
        beforeEach(() => setActiveTranslationLanguage(lang));

        it('every builder fills every token, never shows English, and keeps the numbers', () => {
            const english = (build: () => string) => { setActiveTranslationLanguage('en'); const en = build(); setActiveTranslationLanguage(lang); return en; };
            const cases: [string, () => string][] = [
                ['after 5', () => allowanceAfterLine(5)], ['after 1', () => allowanceAfterLine(1)],
                ['banner 5', () => allowanceBannerLine(5, false, MONDAY)], ['banner 1', () => allowanceBannerLine(1, false, MONDAY)],
                ['banner used', () => allowanceBannerLine(5, true, MONDAY)],
                ['quiet 3 of 5', () => allowanceQuietLine(5, 3, MONDAY)], ['quiet 1 of 5', () => allowanceQuietLine(5, 1, MONDAY)],
                ['quiet single', () => allowanceQuietLine(1, 1, MONDAY)], ['quiet used', () => allowanceQuietLine(5, 0, MONDAY)],
                ['toast many', () => allowanceToastTitle('£3.20', 4)], ['toast one', () => allowanceToastTitle('£3.20', 1)],
                ['toast last', () => allowanceToastTitle('£3.20', 0)],
                ['free row 5', () => allowanceFreeRow(5)], ['free row 1', () => allowanceFreeRow(1)], ['pro row', () => allowanceProRow()],
                ['used 5', () => allowanceUsedNotice(5, MONDAY)], ['used 1', () => allowanceUsedNotice(1, MONDAY)],
                ['kept', () => allowanceKeptBody('Greggs', MONDAY)],
            ];
            for (const [name, build] of cases) {
                const out = build();
                const en = english(build);
                expect({ name, unfilled: /\{[a-zA-Z]+\}/.test(out) }).toEqual({ name, unfilled: false });
                expect({ name, translated: out !== en }).toEqual({ name, translated: true });
                // The numbers survive translation: whatever digits English shows, this language shows too. (A singular
                // source spells its "1" in the language's own words, Arabic's "a single expense", so that "1" is not a token.)
                const singular = /( 1|single|one)$/.test(name);
                for (const digits of en.match(/\d+/g) ?? []) {
                    if (singular && digits === '1') continue;
                    expect({ name, digits, kept: out.includes(digits) }).toEqual({ name, digits, kept: true });
                }
            }
        });

        it('the weekday is spoken in this language', () => {
            const weekday = allowanceResetWeekday(MONDAY);
            expect(weekday).not.toBe('Monday');
            expect(allowanceBannerLine(5, true, MONDAY)).toContain(weekday);
            expect(allowanceUsedNotice(5, MONDAY)).toContain(weekday);
            expect(allowanceKeptBody('Greggs', MONDAY)).toContain(weekday);
        });
    });
});

describe('the "has ended" reminder never names the allowance', () => {
    const grant = { id: 'g1', startedAt: Date.parse('2026-10-10T12:00:00Z'), endsAt: Date.parse('2026-10-24T12:00:00Z') };
    const PLAIN = 'Nothing was charged. Your records are still here.';
    const REMOVED = [
        'Nothing was charged. You can still add {count} expenses a week.',
        'Nothing was charged. You can still add 1 expense a week.',
    ];

    it('the copy is the plain line, with the title unchanged', () => {
        expect(accessReminderCopy('ended', grant)).toEqual({ title: 'Your free Stash Pro has ended', body: PLAIN });
    });

    it('the two sources that once carried the promise are gone from the list, the money list and all seven translations', () => {
        for (const source of REMOVED) {
            expect(ACCESS_PILOT_UI_STRINGS).not.toContain(source);
            expect(ACCESS_PILOT_MONEY_STRINGS).not.toContain(source);
            for (const lang of NON_ENGLISH) expect({ lang, kept: source in (ACCESS_PILOT_TRANSLATIONS[lang] ?? {}) }).toEqual({ lang, kept: false });
        }
        // And the plain line is still translated everywhere (it is what the note says now).
        for (const lang of NON_ENGLISH) expect({ lang, plain: typeof ACCESS_PILOT_TRANSLATIONS[lang]?.[PLAIN] }).toEqual({ lang, plain: 'string' });
    });

    it('the scheduler has no way to be told about the allowance: even an old caller passing the option gets the plain body', async () => {
        await AsyncStorage.clear();
        const now = grant.startedAt + 3 * 86_400_000;
        const schedule = scheduleAccessReminders as unknown as (...a: unknown[]) => Promise<string>;
        const bodies = async (...extra: unknown[]) => {
            mockSchedule.mockClear();
            expect(await schedule(grant, now, ...extra)).toBe('scheduled');
            return Object.fromEntries((mockSchedule.mock.calls as unknown as [{ identifier: string; content: { body: string } }][])
                .map(([c]) => [c.identifier.split(':').pop(), c.content.body]));
        };
        const plain = await bodies();
        expect(plain.ended).toBe(PLAIN);
        expect(await bodies({ allowancePerWeek: 5 })).toEqual(plain);
        expect(await bodies({ allowancePerWeek: 1 })).toEqual(plain);
    });

    it.each(NON_ENGLISH)('%s: the scheduled body is the translated plain line, nothing about expenses a week', async lang => {
        await AsyncStorage.clear();
        setActiveTranslationLanguage(lang);
        mockSchedule.mockClear();
        await scheduleAccessReminders(grant, grant.startedAt + 3 * 86_400_000);
        const bodies = Object.fromEntries((mockSchedule.mock.calls as unknown as [{ identifier: string; content: { body: string } }][])
            .map(([c]) => [c.identifier.split(':').pop(), c.content.body]));
        expect(bodies.ended).toBe(ACCESS_PILOT_TRANSLATIONS[lang]?.[PLAIN]);
        expect(bodies.ended).not.toMatch(/\d/);
    });

    it('no reminder names an amount, and the scheduler does not even import the allowance words', () => {
        for (const kind of ['recap', 'ending', 'lastday', 'ended'] as const) {
            const { title, body } = accessReminderCopy(kind, grant);
            expect(`${title} ${body}`).not.toMatch(/[£$€]|\d+\.\d\d/);
            expect(title.length).toBeLessThanOrEqual(40);
        }
        const source = readFileSync(join(__dirname, '..', 'lib/access/accessNotifications.ts'), 'utf8');
        expect(source).not.toMatch(/from '\.\/accessAllowance'/);
    });
});
