/**
 * __tests__/weeklyReportI18n.test.ts
 *
 * The weekly report is almost entirely interpolated copy — it compares an
 * amount to a plan, names a category and proposes a cap — so a translation that
 * drops or renames a placeholder ships a sentence with a literal "{amount}" in
 * it. This pins the table against that, and against a language quietly going
 * missing when a new line is added.
 */

import { LANGUAGES } from '../constants/i18n/languages';
import { WEEKLY_REPORT_TRANSLATIONS } from '../constants/i18n/weeklyReportStrings';

/** Every language the app ships, bar the source language. */
const TARGETS = LANGUAGES.map((l) => l.code).filter((c) => c !== 'en');

/** The English source strings the sheet and its copy engine ask for. */
const SOURCE_STRINGS = Object.keys(WEEKLY_REPORT_TRANSLATIONS.de ?? {});

function placeholders(s: string): string[] {
    return [...s.matchAll(/\{[a-zA-Z]+\}/g)].map((m) => m[0]).sort();
}

describe('weekly report translations', () => {
    it('covers every language the app ships', () => {
        expect(TARGETS.length).toBeGreaterThan(0);
        TARGETS.forEach((code) => {
            expect(WEEKLY_REPORT_TRANSLATIONS[code]).toBeDefined();
        });
    });

    it('translates the same set of strings in every language', () => {
        expect(SOURCE_STRINGS.length).toBeGreaterThan(20);
        TARGETS.forEach((code) => {
            expect(Object.keys(WEEKLY_REPORT_TRANSLATIONS[code] ?? {}).sort()).toEqual(
                [...SOURCE_STRINGS].sort(),
            );
        });
    });

    it('keeps every placeholder intact', () => {
        TARGETS.forEach((code) => {
            const table = WEEKLY_REPORT_TRANSLATIONS[code] ?? {};
            Object.entries(table).forEach(([english, translated]) => {
                expect({ code, english, holes: placeholders(translated) }).toEqual({
                    code,
                    english,
                    holes: placeholders(english),
                });
            });
        });
    });

    it('leaves nothing sitting in English', () => {
        TARGETS.forEach((code) => {
            Object.entries(WEEKLY_REPORT_TRANSLATIONS[code] ?? {}).forEach(
                ([english, translated]) => {
                    expect(translated.trim()).not.toBe('');
                    expect(`${code}: ${translated}`).not.toBe(`${code}: ${english}`);
                },
            );
        });
    });
});
