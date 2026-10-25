/**
 * E12: the start notice's closing sentence and its reminder line (app/access/start.tsx).
 *
 *   - the generic closing sentence ("After that, you can still see and export everything...") is gone, under its
 *     old and new sources alike, with no orphan translation left behind;
 *   - every variant of the reminder line ends with a full stop, in English and in each translation;
 *   - G-a: the two check-in variants carry {date} and {time} in every language (the evening check-in is promised
 *     before the tap), and the included row on the membership screen says what Stash AI does in words a new user
 *     knows (G-d). The notice itself stays calm (owner, 25 Oct): its timeline is the story.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
    ACCESS_PILOT_MONEY_STRINGS,
    ACCESS_PILOT_TRANSLATIONS,
    ACCESS_PILOT_UI_STRINGS,
} from '../constants/i18n/accessPilotStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');
const NEW_SOURCE = 'After that, you can still see and export everything. Adding new things needs Stash Pro.';
const OLD_SOURCE = 'After that you can still see and export everything. Adding new things needs Stash Pro.';
const REMINDER_LINES = [
    "We'll remind you on {date}.",
    "Tap Let's go to get a reminder on {date}.",
    "We'll remind you on {date}, and check in each evening at {time}.",
    "Tap Let's go to get a reminder on {date} and a daily check-in at {time}.",
    "We'll show a reminder on Home on {date}.",
] as const;
/** The variants that promise the evening check-in: the time must be on the line in every language. */
const CHECK_IN_LINES = [
    "We'll remind you on {date}, and check in each evening at {time}.",
    "Tap Let's go to get a reminder on {date} and a daily check-in at {time}.",
] as const;
const AI_ROW = 'Ask Stash AI about your money, by chat or call, and get a weekly recap';
const OLD_AI_ROW = 'Atlas, Solon calls and your weekly recap';
/** A full stop in the language's own script (Latin, Arabic and Turkish all use '.'; the others are accepted too). */
const ENDS_WITH_STOP = /[.。۔]$/;
const START = readFileSync(join(__dirname, '..', 'app', 'access', 'start.tsx'), 'utf8');

describe('the start notice stays calm (owner, 25 Oct)', () => {
    it('drops the generic closing sentence (the timeline\'s last row says nothing is charged and the records stay)', () => {
        expect(START).not.toContain(NEW_SOURCE);
        expect(START).not.toContain(OLD_SOURCE);
        for (const source of [NEW_SOURCE, OLD_SOURCE]) {
            expect((ACCESS_PILOT_UI_STRINGS as readonly string[])).not.toContain(source);
            expect((ACCESS_PILOT_MONEY_STRINGS as readonly string[])).not.toContain(source);
        }
    });

    it.each(NON_ENGLISH)('%s: no translation is left behind under either source', lang => {
        const dict = ACCESS_PILOT_TRANSLATIONS[lang] ?? {};
        expect(dict[NEW_SOURCE]).toBeUndefined();
        expect(dict[OLD_SOURCE]).toBeUndefined();
    });

    it('keeps the promise of the free weekly allowance, when it is on, and the timeline\'s closing row', () => {
        expect(START).toContain('allowanceAfterLine(afterPerWeek)');
        expect(START).toContain("t('Pro ends. Nothing is charged. Your records stay.')");
    });
});

describe('every reminder line variant ends with a full stop', () => {
    it.each(REMINDER_LINES)('English: %s', line => {
        expect(line).toMatch(ENDS_WITH_STOP);
        expect(ACCESS_PILOT_UI_STRINGS).toContain(line);
        expect(START).toContain(`"${line}"`);
    });

    describe.each(NON_ENGLISH)('%s', lang => {
        it.each(REMINDER_LINES)('%s', line => {
            const translated = ACCESS_PILOT_TRANSLATIONS[lang]?.[line] ?? '';
            expect(translated.length).toBeGreaterThan(0);
            expect(translated).toMatch(ENDS_WITH_STOP);
            expect(translated).toContain('{date}');
        });
    });

    it.each(CHECK_IN_LINES)('G-a: the check-in variant names its time in every language: %s', line => {
        expect(line).toContain('{time}');
        expect(ACCESS_PILOT_MONEY_STRINGS.includes(line as never) || ACCESS_PILOT_UI_STRINGS.includes(line as never)).toBe(true);
        for (const lang of NON_ENGLISH) {
            const translated = ACCESS_PILOT_TRANSLATIONS[lang]?.[line] ?? '';
            expect({ lang, hasDate: translated.includes('{date}'), hasTime: translated.includes('{time}') }).toEqual({ lang, hasDate: true, hasTime: true });
            expect(translated).not.toBe(line);
        }
    });

    it('the screen renders the date and the check-in time inside the line, so the sentence still closes after them', () => {
        expect(START).toMatch(/fillTokens\(t\(reminderLine\), \{ '\{date\}': formatAccessDay\(priceAt, lang\), '\{time\}': checkInTime \}\)/);
        // The time is the one the first-use card's own reminder uses (the phone's clock format), at the app's 20:30 default.
        expect(START).toContain('formatReminderTime(NOTICE_CHECK_IN.hour, NOTICE_CHECK_IN.minute)');
        // The three variants are the only reminder lines the screen can pick.
        for (const line of REMINDER_LINES) expect(START).toContain(`"${line}"`);
    });
});

describe('G-d: the second included row (now on the membership screen: the start notice keeps only its timeline)', () => {
    const MEMBERSHIP = readFileSync(join(__dirname, '..', 'app', 'access', 'index.tsx'), 'utf8');
    it('is plain words on the membership screen and in the list, and the old Atlas/Solon row is gone everywhere', () => {
        expect(MEMBERSHIP).toContain(`t('${AI_ROW}')`);
        expect(START).not.toContain(AI_ROW);
        expect(START).not.toContain(OLD_AI_ROW);
        expect(MEMBERSHIP).not.toContain(OLD_AI_ROW);
        expect(ACCESS_PILOT_UI_STRINGS).toContain(AI_ROW);
        expect((ACCESS_PILOT_UI_STRINGS as readonly string[])).not.toContain(OLD_AI_ROW);
    });

    it.each(NON_ENGLISH)('%s: translated under the new source, nothing left under the old one, the brand kept', lang => {
        const dict = ACCESS_PILOT_TRANSLATIONS[lang] ?? {};
        expect(typeof dict[AI_ROW]).toBe('string');
        expect(dict[AI_ROW]).not.toBe(AI_ROW);
        expect(dict[OLD_AI_ROW]).toBeUndefined();
        // Stash AI is a brand name and is never translated; the old row's Atlas and Solon names are gone.
        expect(dict[AI_ROW]).toContain('Stash AI');
        expect(dict[AI_ROW]).not.toMatch(/Atlas|Solon/);
    });
});
