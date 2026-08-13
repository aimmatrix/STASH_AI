/**
 * __tests__/i18nCoachTour.test.ts
 *
 * Guards the first-run coach-mark tour's i18n.
 *
 * The tour used to build its copy from inline English passed to
 * translateUiString(). That only translates when the exact source string is
 * already in the auto table, and none of the step copy ever was — so the whole
 * tutorial read in English for every non-English user while the chrome around
 * it (Skip / Next / Got it / Maybe later) was translated. The copy now lives in
 * strings.ts under `coach_*` keys, which the auto table builds itself by
 * reverse-mapping. This pins that: every key ships in every language, and no
 * translation dropped a {placeholder}.
 */

import { EN_STRINGS, STRINGS, type StringKey } from '../constants/i18n/strings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter((c) => c !== 'en');
const placeholdersOf = (s: string) => (s.match(/\{[a-zA-Z0-9_]+\}/g) ?? []).sort().join(',');

/** Every string the tour renders, in step order. */
const TOUR_KEYS: StringKey[] = [
    'coach_step_ring_title',
    'coach_step_ring_body',
    'coach_step_ring_body__nosalary',
    'coach_step_ring_body_stretch',
    'coach_step_log_title',
    'coach_step_log_body',
    'coach_step_insight_title',
    'coach_step_insight_body',
    'coach_step_insight_caption',
    'coach_step_customise_title',
    'coach_step_customise_body',
    'coach_finale_title',
    'coach_finale_body',
    'coach_chip_safe_spend',
    'coach_chip_safe_spend__nosalary',
    'coach_chip_split_pay',
    'coach_chip_split_pay__nosalary',
    'coach_chip_stretch_last',
];

describe('coach-mark tour copy', () => {
    it('defines every tour key in English', () => {
        for (const key of TOUR_KEYS) {
            expect(typeof EN_STRINGS[key]).toBe('string');
            expect(EN_STRINGS[key].trim().length).toBeGreaterThan(0);
        }
    });

    it.each(NON_ENGLISH)('ships every tour key in %s', (lang) => {
        const table = STRINGS[lang] as Partial<Record<StringKey, string>>;
        const missing = TOUR_KEYS.filter((k) => !table?.[k]?.trim());
        expect(missing).toEqual([]);
    });

    it.each(NON_ENGLISH)('preserves every {placeholder} in %s', (lang) => {
        const table = STRINGS[lang] as Partial<Record<StringKey, string>>;
        const broken: string[] = [];
        for (const key of TOUR_KEYS) {
            const translated = table?.[key];
            if (!translated) continue;
            if (placeholdersOf(translated) !== placeholdersOf(EN_STRINGS[key])) broken.push(key);
        }
        expect(broken).toEqual([]);
    });

    it('carries the money/day placeholders the dashboard substitutes', () => {
        // app/(tabs)/index.tsx does .replace('{amount}', …) / .replace('{days}', …).
        // A key that silently loses one renders a literal "{amount}" to the user.
        expect(EN_STRINGS.coach_step_ring_body_stretch).toContain('{amount}');
        expect(EN_STRINGS.coach_chip_stretch_last).toContain('{amount}');
        expect(EN_STRINGS.coach_chip_stretch_last).toContain('{days}');
    });

    it('keeps the __nosalary variants the payday gate depends on', () => {
        // hasPaydayFraming() picks the __nosalary variant for stretch-math users
        // too, so these must exist or the gate silently falls back to payday copy.
        for (const base of ['coach_step_ring_body', 'coach_chip_safe_spend', 'coach_chip_split_pay'] as const) {
            expect(typeof EN_STRINGS[`${base}__nosalary` as StringKey]).toBe('string');
        }
    });

    it('never says "payday" in a __nosalary or stretch variant', () => {
        const noPaydayKeys: StringKey[] = [
            'coach_step_ring_body__nosalary',
            'coach_step_ring_body_stretch',
            'coach_chip_safe_spend__nosalary',
            'coach_chip_split_pay__nosalary',
            'coach_chip_stretch_last',
        ];
        for (const key of noPaydayKeys) {
            expect(EN_STRINGS[key].toLowerCase()).not.toContain('payday');
        }
    });
});
