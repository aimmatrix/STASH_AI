import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { SHOPPING_REFINE_UI_STRINGS } from '../constants/i18n/shoppingRefineStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';

describe('shopping refine strings', () => {
    const tokens = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
    it.each(SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en'))('%s translates every source and keeps its tokens', (code) => {
        const table = getAutoTranslations(code) ?? {};
        for (const src of SHOPPING_REFINE_UI_STRINGS) {
            expect(table[src]).toBeTruthy();
            expect(tokens(table[src])).toEqual(tokens(src));
        }
    });
});
