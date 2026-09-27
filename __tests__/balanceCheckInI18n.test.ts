/**
 * __tests__/balanceCheckInI18n.test.ts
 *
 * Every string in constants/i18n/balanceCheckInStrings.ts (the balance
 * check-in modal, the plan card's "Update balance" action and checked-in
 * row, and the reminder's balance wording) must be translated in every
 * supported non-English language, with {placeholders} kept verbatim: they
 * are filled after translation, so a dropped {amount} or {date} renders no
 * value. Source-keyed i18n fails silently (the English key renders), so
 * this is the guard. autoStrings.ts registers the module; this test reads
 * the module itself so it holds before and after.
 */
import { AUTO_TRANSLATIONS } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { BALANCE_CHECKIN_TRANSLATIONS, BALANCE_CHECKIN_UI_STRINGS } from '../constants/i18n/balanceCheckInStrings';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');
const PLACEHOLDER = /\{[a-zA-Z_]+\}/g;
const BRANDS = ['Stash', 'Pro', 'App Store'];

describe.each(NON_ENGLISH)('balance check-in copy is translated in %s', lang => {
    const dict = BALANCE_CHECKIN_TRANSLATIONS[lang] ?? {};

    it.each(BALANCE_CHECKIN_UI_STRINGS)('%s', source => {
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

    it('has no keys outside BALANCE_CHECKIN_UI_STRINGS', () => {
        const known = new Set<string>(BALANCE_CHECKIN_UI_STRINGS);
        expect(Object.keys(dict).filter(key => !known.has(key))).toEqual([]);
    });

    // The module reuses the app's own words for Skip/Close/Saving… instead of
    // redeclaring them, so registration must expose them via the generic
    // layers, not this module.
    it('registers the shared Skip word instead of redeclaring it', () => {
        const registered = AUTO_TRANSLATIONS[lang] ?? {};
        expect(registered.Skip).toBeTruthy();
        const combined = dict['Couldn’t save that. Try again, or tap Skip.'];
        expect(combined).toContain(registered.Skip as string);
    });
});

describe('balance check-in strings module', () => {
    it('declares each source string once', () => {
        expect(new Set(BALANCE_CHECKIN_UI_STRINGS).size).toBe(BALANCE_CHECKIN_UI_STRINGS.length);
    });

    // "Skip", "Close" and "Saving…" belong to the generic layers (bulkStrings /
    // supplementalStrings), and the category names (Food, Transport, Shopping,
    // Entertainment, Other) are the curated CATEGORIES translations — none are
    // redeclared here.
    it('never redeclares a string another module owns', () => {
        expect(BALANCE_CHECKIN_UI_STRINGS).not.toContain('Skip');
        expect(BALANCE_CHECKIN_UI_STRINGS).not.toContain('Close');
        expect(BALANCE_CHECKIN_UI_STRINGS).not.toContain('Saving…');
        expect(BALANCE_CHECKIN_UI_STRINGS).not.toContain('Food');
        expect(BALANCE_CHECKIN_UI_STRINGS).not.toContain('Transport');
        expect(BALANCE_CHECKIN_UI_STRINGS).not.toContain('Shopping');
        expect(BALANCE_CHECKIN_UI_STRINGS).not.toContain('Entertainment');
        expect(BALANCE_CHECKIN_UI_STRINGS).not.toContain('Other');
    });

    it.each(NON_ENGLISH)('is merged into the auto-translator table (%s)', lang => {
        const rendered = AUTO_TRANSLATIONS[lang] ?? {};
        const dict = BALANCE_CHECKIN_TRANSLATIONS[lang] ?? {};
        for (const source of BALANCE_CHECKIN_UI_STRINGS) {
            expect(rendered[source]).toBe(dict[source]);
        }
    });
});
