/**
 * The weekly safe-to-spend copy (2026-10-06) is translated in all 7 non-English
 * languages, keeps its {placeholders}, and is spelled EXACTLY as the screens spell it.
 * The lookup is an exact string match on the English source, so a typo on either side
 * fails silently: the table looks right and the user sees English.
 *
 * The sources are new ones only (the feature-module guards in
 * i18nFeatureModuleGenericKeys.test.ts also apply): 'Why this number', 'Sunday' and
 * 'Monday' stay in the generic tables.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { WEEKLY_SAFE_TO_SPEND_TRANSLATIONS, WEEKLY_SAFE_TO_SPEND_UI_STRINGS } from '../constants/i18n/weeklySafeToSpendStrings';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');
const PLACEHOLDER = /\{[a-zA-Z_]+\}/g;
const placeholders = (s: string) => (s.match(PLACEHOLDER) ?? []).sort().join(',');

describe.each(NON_ENGLISH)('weekly safe-to-spend copy is translated in %s', lang => {
    const table = getAutoTranslations(lang);

    it.each(WEEKLY_SAFE_TO_SPEND_UI_STRINGS)('%s', source => {
        const translated = table[source];
        expect(typeof translated).toBe('string');
        expect(translated.trim().length).toBeGreaterThan(0);
        expect(translated).not.toBe(source);
        expect(placeholders(translated)).toBe(placeholders(source));
    });

    it('the module holds exactly the declared sources, no strays', () => {
        expect(Object.keys(WEEKLY_SAFE_TO_SPEND_TRANSLATIONS[lang] ?? {}).sort()).toEqual([...WEEKLY_SAFE_TO_SPEND_UI_STRINGS].sort());
    });
});

describe('weekly safe-to-spend copy is spelled as the screens spell it', () => {
    const screens = [
        'components/BalanceHeader.tsx', 'components/SafeToSpendWhySheet.tsx', 'components/tour/TourArt.tsx',
        'components/HomeWidgetNudge.tsx', 'components/SafeToSpendColorPicker.tsx', 'components/RecalibrateCard.tsx',
        'components/AffordabilityCard.tsx', 'lib/widgetSnapshot.ts', 'lib/moneyMetricInsight.ts', 'lib/dashboardWidgets.ts',
        'app/assistant/[id].tsx',
    ]
        .map(file => readFileSync(join(__dirname, '..', file), 'utf8'))
        .join('\n');

    it.each(WEEKLY_SAFE_TO_SPEND_UI_STRINGS)('%s', source => {
        expect(screens.includes(source)).toBe(true);
    });

    it('every literal the hero translates for the weekly figure is declared', () => {
        const hero = readFileSync(join(__dirname, '..', 'components/BalanceHeader.tsx'), 'utf8');
        const declared = new Set(WEEKLY_SAFE_TO_SPEND_UI_STRINGS);
        const used = [...hero.matchAll(/translateUiString\(\s*'([^']+)'\s*\)/g)].map(m => m[1])
            .filter(u => /this week|a day until (Sunday|payday)|Next week|Nothing left until|Last day (of|before)|fresh start on payday|\/week$/.test(u));
        expect(used.length).toBeGreaterThan(8);
        expect(used.filter(u => !declared.has(u))).toEqual([]);
    });
});
