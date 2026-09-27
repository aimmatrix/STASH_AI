/**
 * __tests__/reminderI18n.test.ts
 *
 * Every string in constants/i18n/reminderStrings.ts (the sign-up reminder
 * step, the reminder notification and the reminder settings screen) must be
 * translated in every supported non-English language, with {placeholders}
 * kept verbatim: they are filled after translation, so a dropped {time}
 * renders no time. Source-keyed i18n fails silently (the English key renders),
 * so this is the guard. W11 registers the module in autoStrings.ts; this test
 * reads the module itself so it holds before and after.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AUTO_TRANSLATIONS } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { REMINDER_TRANSLATIONS, REMINDER_UI_STRINGS } from '../constants/i18n/reminderStrings';

const ts = require('typescript') as typeof import('typescript');

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');
const PLACEHOLDER = /\{[a-zA-Z_]+\}/g;
const BRANDS = ['Stash', 'Pro', 'App Store'];
/** Declared by a module another item owns and W11 registers. */
const OWNED_ELSEWHERE = new Set(['What did you spend today?']);

/** String and JSX-text literals that read like copy (comments are ignored). */
function userFacingLiterals(file: string): string[] {
    const source = readFileSync(join(__dirname, '..', file), 'utf8');
    const root = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const found = new Set<string>();
    const visit = (node: import('typescript').Node) => {
        let value: string | null = null;
        if (ts.isStringLiteralLike(node)) value = node.text;
        else if (ts.isJsxText(node)) value = node.getText(root).replace(/\s+/g, ' ').trim();
        if (value !== null && /^(?:[A-Z]|\{)/.test(value) && value.includes(' ')) found.add(value);
        ts.forEachChild(node, visit);
    };
    visit(root);
    return [...found];
}

describe.each(NON_ENGLISH)('reminder copy is translated in %s', lang => {
    const dict = REMINDER_TRANSLATIONS[lang] ?? {};

    it.each(REMINDER_UI_STRINGS)('%s', source => {
        const translated = dict[source];
        expect(typeof translated).toBe('string');
        expect(translated.trim().length).toBeGreaterThan(0);
        expect(translated).not.toBe(source);
        expect((translated.match(PLACEHOLDER) ?? []).sort()).toEqual((source.match(PLACEHOLDER) ?? []).sort());
        // Whole words only: "Profile" is not the brand "Pro".
        for (const brand of BRANDS) {
            const word = new RegExp(`\\b${brand}\\b`);
            if (word.test(source)) expect(translated).toMatch(word);
        }
    });

    it('has no keys outside REMINDER_UI_STRINGS', () => {
        const known = new Set<string>(REMINDER_UI_STRINGS);
        expect(Object.keys(dict).filter(key => !known.has(key))).toEqual([]);
    });
});

describe('reminder strings module', () => {
    it('declares each source string once', () => {
        expect(new Set(REMINDER_UI_STRINGS).size).toBe(REMINDER_UI_STRINGS.length);
    });

    // An English source lives in exactly one module (BUILD_SPEC §0.3). The
    // notification title belongs to W2's onboardingSpendStrings.ts and the
    // Profile row label to profileScreensStrings.ts.
    it('never redeclares a string another module owns', () => {
        expect(REMINDER_UI_STRINGS).not.toContain('What did you spend today?');
        expect(REMINDER_UI_STRINGS).not.toContain('Daily logging reminder');
        expect(REMINDER_UI_STRINGS).not.toContain('Not now');
    });

    // Every fixed English literal the W4 surfaces render or schedule must be
    // translatable: either here, or by a module already registered in
    // autoStrings.ts, or (the notification title) by W2's module.
    it.each([
        'components/onboarding/ReminderStep.tsx',
        'app/logging-reminder.tsx',
        'lib/loggingReminder.ts',
    ])('leaves no untranslatable copy in %s', file => {
        const mine = new Set<string>(REMINDER_UI_STRINGS);
        const registered = AUTO_TRANSLATIONS.de ?? {};
        const missing = userFacingLiterals(file).filter(
            literal => !mine.has(literal) && registered[literal] === undefined && !OWNED_ELSEWHERE.has(literal),
        );
        expect(missing).toEqual([]);
    });

    // Both schedulers open the balance check-in, so both use its words, which
    // constants/i18n/balanceCheckInStrings.ts owns.
    it('gives both schedulers the check-in words, translated', () => {
        for (const file of ['lib/loggingReminder.ts', 'lib/notificationService.ts']) {
            const source = readFileSync(join(__dirname, '..', file), 'utf8');
            expect(source).toContain("translateUiString('What’s in your account now?')");
            expect(source).toContain("translateUiString('Update it in 5 seconds.')");
            expect(source).not.toContain('Log it in 10 seconds.');
        }
        expect(REMINDER_UI_STRINGS).not.toContain('Log it in 10 seconds.');
        for (const code of NON_ENGLISH) {
            expect(AUTO_TRANSLATIONS[code]?.['What’s in your account now?']).toBeTruthy();
            expect(AUTO_TRANSLATIONS[code]?.['Update it in 5 seconds.']).toBeTruthy();
        }
    });
});
