/**
 * __tests__/coachIntensityI18n.test.ts
 *
 * Every "Coaching style" UI string in lib/coachIntensity.ts (plus the
 * settings row's save-error alert, which lives only as a literal on the
 * screen) must have a translation in every supported non-English language.
 * Source-keyed i18n fails silently — the English key just renders — so this
 * is what catches the coaching-style copy shipping untranslated.
 */

import { AUTO_TRANSLATIONS } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import {
    COACH_INTENSITY_UI_STRINGS,
    COACH_STYLE_STEP_OPTIONS,
    coachIntensityFromOnboardingOption,
} from '../lib/coachIntensity';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter((c) => c !== 'en');

// Rendered only by the settings row's error alert (components/... Profile screen);
// not a source key in lib/coachIntensity.ts, so it's listed here verbatim.
const COACH_STYLE_ALERT_STRING = "Couldn't save your coaching style. Try again.";

const ALL_SOURCE_STRINGS = [...COACH_INTENSITY_UI_STRINGS, COACH_STYLE_ALERT_STRING];

describe.each(NON_ENGLISH)('coaching style copy is translated in %s', (lang) => {
    const dict = AUTO_TRANSLATIONS[lang] ?? {};
    it.each(ALL_SOURCE_STRINGS)('%s', (source) => {
        const t = dict[source];
        expect(typeof t).toBe('string');
        expect(t.trim().length).toBeGreaterThan(0);
        // No product names in this copy, so every translation must actually differ.
        expect(t).not.toBe(source);
    });
});

describe('coachIntensityFromOnboardingOption', () => {
    it('maps every onboarding option back to its enum key, in order', () => {
        const expected = ['gentle', 'balanced', 'direct'];
        COACH_STYLE_STEP_OPTIONS.forEach((option, i) => {
            expect(coachIntensityFromOnboardingOption(option)).toBe(expected[i]);
        });
    });

    it('falls back to balanced for an unknown value', () => {
        expect(coachIntensityFromOnboardingOption('not a real option')).toBe('balanced');
        expect(coachIntensityFromOnboardingOption(undefined)).toBe('balanced');
        expect(coachIntensityFromOnboardingOption(null)).toBe('balanced');
    });
});
