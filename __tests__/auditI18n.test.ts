/**
 * __tests__/auditI18n.test.ts
 *
 * Strategic Audit copy (free-audit offer + confirmation, upgrade card, score
 * parts and their notes, grade and severity words, payday banner, error card)
 * must be translated in every supported non-English language. Source-keyed
 * i18n fails silently (the English key renders), so this guards:
 *   - every source has a non-empty, different translation in all 7;
 *   - {tokens} survive verbatim and the Pro brand is never translated;
 *   - the module holds no stray keys;
 *   - each source is really what the screen, carousel and facts builder use
 *     (an edited literal would drop its translation);
 *   - the payday banner no longer builds its amount with a template literal.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { AUDIT_TRANSLATIONS, AUDIT_UI_STRINGS } from '../constants/i18n/auditStrings';
import { fillTokens } from '../lib/i18n/translationStore';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');
const PLACEHOLDER = /\{[a-zA-Z_]+\}/g;

function source(file: string): string {
    return readFileSync(join(__dirname, '..', file), 'utf8');
}

describe.each(NON_ENGLISH)('audit copy is translated in %s', lang => {
    const dict = AUDIT_TRANSLATIONS[lang] ?? {};

    it.each(AUDIT_UI_STRINGS)('%s', src => {
        const translated = dict[src];
        expect(typeof translated).toBe('string');
        expect(translated.trim().length).toBeGreaterThan(0);
        expect(translated).not.toBe(src);
        expect((translated.match(PLACEHOLDER) ?? []).sort()).toEqual((src.match(PLACEHOLDER) ?? []).sort());
        if (/\bPro\b/.test(src)) expect(translated).toMatch(/\bPro\b/);
        if (/Stash AI/.test(src)) expect(translated).toMatch(/Stash AI/);
        // Filled the way the screen fills it, nothing is left over.
        const filled = fillTokens(translated, { '{date}': '1 Sep', '{amount}': '£5', '{pct}': '12', '{days}': '9' });
        expect(filled).not.toMatch(/[{}]/);
    });

    it('is what the app renders (the merged table)', () => {
        const table = getAutoTranslations(lang);
        for (const src of AUDIT_UI_STRINGS) expect(table[src]).toBe(dict[src]);
    });

    it('has no keys outside the source list', () => {
        const known = new Set<string>(AUDIT_UI_STRINGS);
        expect(Object.keys(dict).filter(k => !known.has(k))).toEqual([]);
    });

    it('the generic strings the audit screen also renders are translated', () => {
        const table = getAutoTranslations(lang);
        for (const src of [
            'Cancel', 'Try again', 'Savings', 'Budget', 'Subscriptions', 'Excellent', 'On track',
            'Something went wrong. Please try again.', 'Analysing Financial Data…', 'Finding leaks, scoring your month',
            'Strategic Audit', 'Go back', 'Ask Atlas about this',
        ]) {
            expect(typeof table[src]).toBe('string');
            // Budget and Excellent are the same word in several of these languages.
            if (src !== 'Budget' && src !== 'Excellent') expect(table[src]).not.toBe(src);
        }
    });
});

describe('source strings match what the UI renders', () => {
    const screen = source('app/(tabs)/audit.tsx');
    const carousel = source('components/AIAuditCarousel.tsx');
    const facts = source('lib/auditFacts.ts');
    const userFacing = source('lib/userFacingError.ts');
    const pro = source('lib/proFeatures.ts');
    const all = `${screen}\n${carousel}\n${facts}\n${userFacing}\n${pro}`;

    it('every source appears verbatim in the code that renders it', () => {
        const missing = AUDIT_UI_STRINGS.filter(src => {
            const q = src.replace(/\\/g, '\\\\');
            return !all.includes(`'${q}'`) && !all.includes(`"${q}"`) && !all.includes(`\`${q}\``)
                // apostrophes are escaped or double-quoted in source
                && !all.includes(`'${q.replace(/'/g, "\\'")}'`);
        });
        expect(missing).toEqual([]);
    });

    it('the payday banner fills {amount} after translating, never a template literal', () => {
        expect(screen).not.toMatch(/`\$\{currencySymbol\}\$\{paydayBanner/);
        expect(screen).toContain("'{amount} has landed in your account. Start the month strong.'");
        expect(screen).toContain("'{amount}': amountText(");
    });

    it('grade and severity words are translated at render', () => {
        expect(carousel).toContain('translateUiString(sev.label)');
        expect(carousel).toContain('translateUiString(grade ||');
    });
});
