/**
 * __tests__/safeToSpendColorI18n.test.ts
 *
 * Every string the home-screen widget's account pages render must have a
 * translation in every supported non-English language. Source-keyed i18n
 * fails silently — the English key just renders — so this is what catches
 * the widget shipping untranslated.
 */

import { AUTO_TRANSLATIONS } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { SAFE_TO_SPEND_COLOR_SWATCHES } from '../lib/safeToSpendColor';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter((c) => c !== 'en');

// Literals rendered by components/HeroColorRow.tsx and
// components/SafeToSpendColorPicker.tsx (edit mode), verbatim, then the widget
// account pages (lib/widgetSnapshot.ts).
const SOURCE_STRINGS = [
    'Safe-to-spend colour',
    'Emerald (default)',
    'Sets the colour of your daily safe-to-spend figure',
    'All accounts',
    'Credit you can borrow',
    '÷ {days} days',
    'Overdrawn',
    'Over limit',
    ...SAFE_TO_SPEND_COLOR_SWATCHES.map((s) => s.label),
];

describe.each(NON_ENGLISH)('colour picker and widget account page copy is translated in %s', (lang) => {
    const dict = AUTO_TRANSLATIONS[lang] ?? {};
    it.each(SOURCE_STRINGS)('%s', (source) => {
        const t = dict[source];
        expect(typeof t).toBe('string');
        expect((t as string).trim().length).toBeGreaterThan(0);
    });
});
