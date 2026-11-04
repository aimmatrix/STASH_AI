/**
 * constants/i18n/catchUpReminderStrings.ts (slice R): every catch-up reminder
 * string is translated in every supported language with {placeholders} kept, and
 * the notification words never carry a number or a currency.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AUTO_TRANSLATIONS } from '../constants/i18n/autoStrings';
import { CATCH_UP_REMINDER_TRANSLATIONS, CATCH_UP_REMINDER_UI_STRINGS } from '../constants/i18n/catchUpReminderStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');
const PLACEHOLDER = /\{[a-zA-Z_]+\}/g;
const NOTIFICATION_WORDS = [
    'Anything to add from today?',
    'Catch up on your spending.',
    'Time for your weekly catch-up',
    'Add what you spent this week.',
];

describe.each(NON_ENGLISH)('catch-up reminder copy is translated in %s', lang => {
    const dict = CATCH_UP_REMINDER_TRANSLATIONS[lang] ?? {};

    it.each(CATCH_UP_REMINDER_UI_STRINGS)('%s', source => {
        const translated = dict[source];
        expect(typeof translated).toBe('string');
        expect(translated.trim().length).toBeGreaterThan(0);
        expect(translated).not.toBe(source);
        expect((translated.match(PLACEHOLDER) ?? []).sort()).toEqual((source.match(PLACEHOLDER) ?? []).sort());
        // And it is what the app actually resolves (the module is registered in autoStrings).
        expect(AUTO_TRANSLATIONS[lang]?.[source]).toBe(translated);
    });

    it('has no keys outside CATCH_UP_REMINDER_UI_STRINGS', () => {
        const known = new Set<string>(CATCH_UP_REMINDER_UI_STRINGS);
        expect(Object.keys(dict).filter(key => !known.has(key))).toEqual([]);
    });

    it.each(NOTIFICATION_WORDS)('notification words carry no number or currency: %s', source => {
        expect(dict[source]).not.toMatch(/[0-9£$€]/);
    });
});

describe('catch-up reminder strings module', () => {
    it('declares each source once and includes every notification word', () => {
        expect(new Set(CATCH_UP_REMINDER_UI_STRINGS).size).toBe(CATCH_UP_REMINDER_UI_STRINGS.length);
        for (const words of NOTIFICATION_WORDS) expect(CATCH_UP_REMINDER_UI_STRINGS).toContain(words);
    });

    it('the notification words in lib/catchUpReminder.ts are exactly these sources', () => {
        const source = readFileSync(join(__dirname, '..', 'lib/catchUpReminder.ts'), 'utf8');
        for (const words of NOTIFICATION_WORDS) expect(source).toContain(`translateUiString('${words}')`);
    });

    it('never confirms with the word Done (a collision with the keyboard accessory)', () => {
        const ui = readFileSync(join(__dirname, '..', 'components/plan/ReminderChoiceSheet.tsx'), 'utf8');
        expect(ui).not.toMatch(/title=\{?['"`]Done['"`]/);
        expect(CATCH_UP_REMINDER_UI_STRINGS).not.toContain('Done');
    });
});
