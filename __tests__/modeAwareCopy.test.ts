/**
 * __tests__/modeAwareCopy.test.ts
 *
 * Guards the mode-aware copy mechanism introduced with income modes (Prompt 2):
 * the `key__nosalary` convention in constants/i18n/strings.ts, the tm() lookup
 * rule, translation parity for every variant, and the rewritten neutral English
 * literals having a translation in every supported language.
 */

import { AUTO_TRANSLATIONS } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { EN_STRINGS, STRINGS, hasStringKey, type StringKey } from '../constants/i18n/strings';
import { isNonSalaryMode, type IncomeMode } from '../lib/incomeMode';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter((c) => c !== 'en');
const SUFFIX = '__nosalary';
const VARIANT_KEYS = (Object.keys(EN_STRINGS) as StringKey[]).filter((k) => k.endsWith(SUFFIX));
const placeholdersOf = (s: string) => (s.match(/\{[a-zA-Z0-9_]+\}/g) ?? []).sort().join(',');

/**
 * The exact rule tm() implements (context/LanguageContext.tsx). Re-stated here so
 * the convention is pinned by a test that doesn't need a React tree.
 */
function tmFor(mode: IncomeMode, key: StringKey, lang: string): string {
    const t = (k: StringKey) =>
        (STRINGS as Record<string, Partial<Record<StringKey, string>>>)[lang]?.[k] ?? EN_STRINGS[k] ?? k;
    if (!isNonSalaryMode(mode)) return t(key);
    const variant = `${key}${SUFFIX}`;
    return hasStringKey(variant) ? t(variant) : t(key);
}

describe('__nosalary string convention', () => {
    it('ships at least one variant (the mechanism is actually in use)', () => {
        expect(VARIANT_KEYS.length).toBeGreaterThan(0);
    });

    it('gives every variant a base key to fall back to', () => {
        for (const variant of VARIANT_KEYS) {
            const base = variant.slice(0, -SUFFIX.length);
            expect(hasStringKey(base)).toBe(true);
        }
    });

    it('never double-suffixes a key', () => {
        for (const variant of VARIANT_KEYS) {
            expect(variant.endsWith(`${SUFFIX}${SUFFIX}`)).toBe(false);
        }
    });

    it('keeps the base and variant meaningfully different', () => {
        for (const variant of VARIANT_KEYS) {
            const base = variant.slice(0, -SUFFIX.length) as StringKey;
            expect(EN_STRINGS[variant]).not.toBe(EN_STRINGS[base]);
        }
    });

    it('preserves {placeholders} between base and variant', () => {
        for (const variant of VARIANT_KEYS) {
            const base = variant.slice(0, -SUFFIX.length) as StringKey;
            expect(placeholdersOf(EN_STRINGS[variant])).toBe(placeholdersOf(EN_STRINGS[base]));
        }
    });

    it('drops salary vocabulary from every variant', () => {
        // The whole point: the no-paycheck wording must not smuggle the words back.
        const BANNED = /\b(salary|salaried|payday|pay day|paycheck|paycheque|payslip)\b/i;
        for (const variant of VARIANT_KEYS) {
            expect(EN_STRINGS[variant]).not.toMatch(BANNED);
        }
    });

    it('translates every variant in every supported language', () => {
        for (const lang of NON_ENGLISH) {
            const table = STRINGS[lang];
            for (const variant of VARIANT_KEYS) {
                expect(`${lang}:${variant}:${table?.[variant] ?? 'MISSING'}`).not.toContain('MISSING');
            }
        }
    });

    it('preserves {placeholders} in every translated variant', () => {
        for (const lang of NON_ENGLISH) {
            for (const variant of VARIANT_KEYS) {
                const translated = STRINGS[lang]?.[variant];
                if (!translated) continue;
                expect(`${lang}:${variant}:${placeholdersOf(translated)}`)
                    .toBe(`${lang}:${variant}:${placeholdersOf(EN_STRINGS[variant])}`);
            }
        }
    });
});

describe('tm() lookup rule', () => {
    const SALARY_LIKE: IncomeMode[] = ['salary', 'unset'];
    const NON_SALARY: IncomeMode[] = ['irregular', 'allowance', 'student', 'none'];

    it.each(SALARY_LIKE)('returns the base string for %s mode', (mode) => {
        expect(tmFor(mode, 'coach_chip_safe_spend', 'en')).toBe(EN_STRINGS.coach_chip_safe_spend);
    });

    it.each(NON_SALARY)('returns the __nosalary string for %s mode', (mode) => {
        expect(tmFor(mode, 'coach_chip_safe_spend', 'en'))
            .toBe(EN_STRINGS.coach_chip_safe_spend__nosalary);
    });

    it('falls back to the base string when a key has no variant', () => {
        expect(hasStringKey('save__nosalary')).toBe(false);
        expect(tmFor('none', 'save', 'en')).toBe(EN_STRINGS.save);
    });

    it('resolves the variant in a non-English language', () => {
        expect(tmFor('none', 'coach_chip_safe_spend', 'de'))
            .toBe(STRINGS.de?.coach_chip_safe_spend__nosalary);
    });

    it('is unaffected by an unknown mode value from the DB', () => {
        expect(tmFor('nonsense' as IncomeMode, 'coach_chip_safe_spend', 'en'))
            .toBe(EN_STRINGS.coach_chip_safe_spend);
    });
});

describe('neutral rewrites are translated', () => {
    // English literals introduced by the Phase A "rewrite for everyone" pass. These
    // go through the <Text> auto-translator, so each needs an AUTO_TRANSLATIONS
    // entry in every non-English language or it silently renders in English.
    const REWRITTEN = [
        // The overspend-alert pair was deleted with the alert itself (the hero's
        // "From tomorrow" note + RecalibrateCard replaced it) — their strings
        // left supplementalStrings in the same commit.
        'Working out your weekly limit... 📊',
        'Money in',
        'Money reaches you irregularly.',
        'No set date',
        'Left over',
        'Irregular · log money in via Add Cash',
        'Log money in via Add Cash',
        'Log money in via Add Cash when it arrives',
        'Saved — your wallet stretches across',
        'Save money-in settings',
        'Enter amount',
        'Not yet, later today',
        'Saved',
        'Saved as',
    ];

    it.each(NON_ENGLISH)('covers every rewritten literal in %s', (lang) => {
        const table = AUTO_TRANSLATIONS[lang] ?? {};
        const missing = REWRITTEN.filter((s) => !table[s]);
        expect(missing).toEqual([]);
    });

    it('leaves the rewritten literals free of salary vocabulary', () => {
        const BANNED = /\b(salary|payday|paycheck|over budget|allowance)\b/i;
        for (const s of REWRITTEN) expect(s).not.toMatch(BANNED);
    });
});
