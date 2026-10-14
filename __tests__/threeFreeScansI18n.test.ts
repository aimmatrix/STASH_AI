/**
 * __tests__/threeFreeScansI18n.test.ts
 *
 * Copy added for "3 free scans" (2026-10-14) must be translated in every
 * supported non-English language. Source-keyed i18n fails silently (the English
 * key renders), so this guards:
 *   - every source string has a non-empty, different translation in all 7;
 *   - the merged table (getAutoTranslations) returns this module's text, so no
 *     later module overrides it;
 *   - the module holds no stray keys the UI never renders;
 *   - each source string is really what the owning surface renders.
 * The counts ("1 free scan left", "{count} free scans left") are scanAccessStrings'
 * and are guarded by scanAccessI18n.test.ts.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { THREE_FREE_SCANS_TRANSLATIONS, THREE_FREE_SCANS_UI_STRINGS } from '../constants/i18n/threeFreeScansStrings';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');

function source(file: string): string {
    return readFileSync(join(__dirname, '..', file), 'utf8');
}

describe.each(NON_ENGLISH)('three-free-scans copy is translated in %s', lang => {
    const dict = THREE_FREE_SCANS_TRANSLATIONS[lang] ?? {};

    it.each(THREE_FREE_SCANS_UI_STRINGS)('%s', src => {
        const translated = dict[src];
        expect(typeof translated).toBe('string');
        expect(translated.trim().length).toBeGreaterThan(0);
        expect(translated).not.toBe(src);
        // Numbers in the copy survive translation.
        for (const digits of src.match(/\d+/g) ?? []) expect(translated).toContain(digits);
        // Stash is a brand, never translated.
        if (src.includes('Stash')) expect(translated).toContain('Stash');
        expect(getAutoTranslations(lang)?.[src]).toBe(translated);
    });

    it('has no keys outside the source list', () => {
        const known = new Set<string>(THREE_FREE_SCANS_UI_STRINGS);
        expect(Object.keys(dict).filter(k => !known.has(k))).toEqual([]);
    });
});

describe('source strings match what the UI renders', () => {
    const owners: Record<string, string[]> = {
        '3 free scans': ['lib/proFeatures.ts'],
        "You've used your free scans": ['lib/proUpsell.ts'],
        'Another scan is still finishing. Try again in a moment.': ['app/scan-expenses.tsx'],
        'Scan still finishing': ['app/scan-expenses.tsx'],
        "You've used your preview scan. Type it in for now — your account includes 3 free scans in total.": ['components/onboarding/plan/PlanOnboardingFlow.tsx'],
        "You've used your free scans. Type it in instead.": ['components/onboarding/plan/PlanOnboardingFlow.tsx'],
    };

    it('every source string has an owner and is rendered by it', () => {
        for (const src of THREE_FREE_SCANS_UI_STRINGS) {
            const files = owners[src] ?? [];
            const used = files.some(f => {
                const text = source(f);
                return text.includes(`'${src}'`) || text.includes(`"${src}"`);
            });
            expect({ src, used }).toEqual({ src, used: true });
        }
    });

    it('nothing user-facing still says the transaction scan allowance is one', () => {
        expect(source('lib/proFeatures.ts')).not.toMatch(/Screenshot transaction scan[^\n]*1 free/);
        expect(source('lib/proUpsell.ts')).not.toContain("You've used your free scan\"");
        expect(source('components/onboarding/plan/PlanOnboardingFlow.tsx')).not.toContain('Your free scan has been used');
    });
});
