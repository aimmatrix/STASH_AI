/**
 * __tests__/scanAccessI18n.test.ts
 *
 * Copy for the one free screenshot scan and the Pro link that replaces the scan
 * cards (PLAN Decision 1) must be translated in every supported non-English
 * language. Source-keyed i18n fails silently (the English key renders), so this
 * guards:
 *   - every source string has a non-empty, different translation in all 7;
 *   - {count} survives verbatim and the Pro brand is never translated;
 *   - the module holds no stray keys the UI never renders;
 *   - each source string is really what the scanner and the expense form
 *     render (an edited literal would drop its translation).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { SCAN_ACCESS_TRANSLATIONS, SCAN_ACCESS_UI_STRINGS } from '../constants/i18n/scanAccessStrings';
import { fillTokens } from '../lib/i18n/translationStore';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');
const PLACEHOLDER = /\{[a-zA-Z_]+\}/g;

function source(file: string): string {
    return readFileSync(join(__dirname, '..', file), 'utf8');
}

describe.each(NON_ENGLISH)('scan access copy is translated in %s', lang => {
    const dict = SCAN_ACCESS_TRANSLATIONS[lang] ?? {};

    it.each(SCAN_ACCESS_UI_STRINGS)('%s', src => {
        const translated = dict[src];
        expect(typeof translated).toBe('string');
        expect(translated.trim().length).toBeGreaterThan(0);
        expect(translated).not.toBe(src);
        expect((translated.match(PLACEHOLDER) ?? []).sort()).toEqual((src.match(PLACEHOLDER) ?? []).sort());
        if (/\bPro\b/.test(src)) expect(translated).toMatch(/\bPro\b/);
        // Filled the way the scanner fills it (braced keys), nothing is left over.
        const filled = fillTokens(translated, { '{count}': '2' });
        expect(filled).not.toMatch(/[{}]/);
        if (src.includes('{count}')) expect(filled).toContain('2');
    });

    it('has no keys outside the source list', () => {
        const known = new Set<string>(SCAN_ACCESS_UI_STRINGS);
        expect(Object.keys(dict).filter(k => !known.has(k))).toEqual([]);
    });
});

describe('source strings match what the UI renders', () => {
    it('the scanner renders both free-scans-left strings', () => {
        const scanner = source('app/scan-expenses.tsx');
        expect(scanner).toContain("translateUiString('1 free scan left')");
        expect(scanner).toContain("translateUiString('{count} free scans left')");
    });

    it('the expense form renders the Pro link', () => {
        expect(source('components/ExpenseEntry.tsx')).toContain("'Tired of typing? Screenshot it with Pro'");
    });

    it('every source string is used by one of the owning surfaces', () => {
        const surfaces = [source('app/scan-expenses.tsx'), source('components/ExpenseEntry.tsx')].join('\n');
        for (const src of SCAN_ACCESS_UI_STRINGS) {
            expect({ src, used: surfaces.includes(`'${src}'`) }).toEqual({ src, used: true });
        }
    });
});

// Review 2026-09-23: the scanner's done step no longer ends on a bare "Done"
// (never a confirm label, §0.3); its one exit says what it does. "Close" is an
// existing app-wide string, so it isn't redeclared in this module.
describe('the scanner done step says what its exit does', () => {
    it('renders "Close", not "Done"', () => {
        const scanner = source('app/scan-expenses.tsx');
        // Primary normally; quiet while the "Match my bank" card holds the one primary button.
        expect(scanner).toMatch(/<Text style=\{[^\n]*(primaryBtnText|secondaryBtnText)[^\n]*\}>Close<\/Text>/);
        expect(scanner).not.toMatch(/>\s*Done\s*</);
    });

    it.each(NON_ENGLISH)('"Close" is translated in %s', lang => {
        const translated = getAutoTranslations(lang)?.['Close'];
        expect(typeof translated).toBe('string');
        expect((translated ?? '').trim().length).toBeGreaterThan(0);
    });

    it('"Close" is not redeclared here', () => {
        expect(SCAN_ACCESS_UI_STRINGS as readonly string[]).not.toContain('Close');
    });
});
