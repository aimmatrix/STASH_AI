/**
 * __tests__/creditHealthI18n.test.ts
 *
 * Every static Credit Health string rendered through translateUiString must
 * have a translation in every supported language. Source-keyed i18n fails
 * silently (the English key just renders), so this is the guardrail.
 */

import { AUTO_TRANSLATIONS } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { CREDIT_HEALTH_UI_STRINGS } from '../lib/creditHealth';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter((c) => c !== 'en');

describe.each(NON_ENGLISH)('credit health copy is translated in %s', (lang) => {
    const dict = AUTO_TRANSLATIONS[lang] ?? {};
    it.each(CREDIT_HEALTH_UI_STRINGS)('%s', (source) => {
        const t = dict[source];
        expect(typeof t).toBe('string');
        expect(t.trim().length).toBeGreaterThan(0);
    });
});
