/**
 * E12: the start notice's closing sentence and its reminder line (app/access/start.tsx).
 *
 *   - "After that, you can still see and export everything. Adding new things needs Stash Pro." has its comma,
 *     in the screen, both source lists and every language (the old comma-less source is gone everywhere, so no
 *     orphan translation is left behind and no language falls back to English);
 *   - every variant of the reminder line ends with a full stop, in English and in each translation.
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
    "We'll show a reminder on Home on {date}.",
] as const;
/** A full stop in the language's own script (Latin, Arabic and Turkish all use '.'; the others are accepted too). */
const ENDS_WITH_STOP = /[.。۔]$/;
const START = readFileSync(join(__dirname, '..', 'app', 'access', 'start.tsx'), 'utf8');

describe('the closing sentence of the start notice', () => {
    it('has its comma in the screen and in both source lists, and the comma-less source is gone', () => {
        expect(START).toContain(`t('${NEW_SOURCE}')`);
        expect(START).not.toContain(OLD_SOURCE);
        expect(ACCESS_PILOT_UI_STRINGS).toContain(NEW_SOURCE);
        expect(ACCESS_PILOT_MONEY_STRINGS).toContain(NEW_SOURCE);
        expect((ACCESS_PILOT_UI_STRINGS as readonly string[])).not.toContain(OLD_SOURCE);
        expect((ACCESS_PILOT_MONEY_STRINGS as readonly string[])).not.toContain(OLD_SOURCE);
    });

    it.each(NON_ENGLISH)('%s: translated under the new source, nothing left under the old one', lang => {
        const dict = ACCESS_PILOT_TRANSLATIONS[lang] ?? {};
        expect(typeof dict[NEW_SOURCE]).toBe('string');
        expect(dict[NEW_SOURCE].trim().length).toBeGreaterThan(0);
        expect(dict[NEW_SOURCE]).not.toBe(NEW_SOURCE);
        expect(dict[OLD_SOURCE]).toBeUndefined();
        // Still two sentences, the last one about Stash Pro, each closed.
        expect(dict[NEW_SOURCE]).toMatch(ENDS_WITH_STOP);
        expect(dict[NEW_SOURCE]).toContain('Stash Pro');
    });

    it('keeps each language\'s natural punctuation: the comma where the language writes one after "after that"', () => {
        const t = (lang: (typeof NON_ENGLISH)[number]) => ACCESS_PILOT_TRANSLATIONS[lang]?.[NEW_SOURCE] ?? '';
        expect(t('ar')).toMatch(/^بعد ذلك، /);
        expect(t('es')).toMatch(/^Después, /);
        expect(t('fr')).toMatch(/^Ensuite, /);
        expect(t('it')).toMatch(/^Dopo, /);
        // German, Dutch and Turkish do not comma-separate this opening.
        expect(t('de')).toMatch(/^Danach kannst/);
        expect(t('nl')).toMatch(/^Daarna kun/);
        expect(t('tr')).toMatch(/^Sonrasında her/);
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

    it('the screen renders the date inside the line, so the sentence still closes after it', () => {
        expect(START).toMatch(/fillTokens\(t\(reminderLine\), \{ '\{date\}': formatAccessDay\(priceAt, lang\) \}\)/);
        // The three variants are the only reminder lines the screen can pick.
        for (const line of REMINDER_LINES) expect(START).toContain(`"${line}"`);
    });
});
