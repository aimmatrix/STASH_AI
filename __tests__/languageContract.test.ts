import { readFileSync } from 'fs';
import { join } from 'path';
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { LANGUAGE_REPAIR_UI_STRINGS, LANGUAGE_REPAIR_TRANSLATIONS } from '../constants/i18n/languageRepairStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { resolveAiLanguage, requestLanguageDirective, resolveReplyLanguage } from '../supabase/functions/_shared/language';
import { setActiveTranslationLanguage, translateUiString, fillTokens } from '../lib/i18n/translationStore';
import { formatUiMoney } from '../lib/i18n/formatting';
import { describeDay } from '../lib/calendarMarks';
jest.mock('expo-calendar', () => ({}));
const languages = SUPPORTED_LANGUAGE_CODES.filter(code => code !== 'en');
const tokens = (text: string) => [...text.matchAll(/\{\w+\}/g)].map(match => match[0]).sort();

describe('language contract', () => {
    afterEach(() => setActiveTranslationLanguage('en'));
    it.each(languages)('has complete new copy and matching placeholders in %s', code => {
        for (const source of LANGUAGE_REPAIR_UI_STRINGS) {
            const target = LANGUAGE_REPAIR_TRANSLATIONS[code]![source];
            expect(target).toBeTruthy();
            expect(tokens(target)).toEqual(tokens(source));
            expect(getAutoTranslations(code)[source]).toBe(target);
        }
    });
    it.each(languages)('preserves placeholder contracts in the entire merged %s catalog', code => {
        for (const [source,target] of Object.entries(getAutoTranslations(code))) {
            expect({source, tokens: tokens(target)}).toEqual({source, tokens: tokens(source)});
        }
    });
    it.each(SUPPORTED_LANGUAGE_CODES)('selects %s independently of profile and currency', code => {
        expect(resolveAiLanguage(code, 'de')).toBe(code);
        const directive = requestLanguageDirective(code);
        expect(directive).toContain('Respond ONLY in');
        expect(directive).toContain('On the next turn use the default again');
        expect(directive).toContain('Keep JSON keys, enum values, IDs, currency codes and numeric values unchanged');
    });
    it.each(['en', 'nl'] as const)('formats EUR and GBP in %s without conversion or relabeling', language => {
        expect(formatUiMoney(123.45, 'GBP', language)).toContain('£');
        expect(formatUiMoney(123.45, 'EUR', language)).toContain('€');
        expect(formatUiMoney(123.45, 'GBP', language)).toContain(language === 'nl' ? '123,45' : '123.45');
        expect(formatUiMoney(123.45, 'EUR', language)).toContain(language === 'nl' ? '123,45' : '123.45');
    });
    it.each(['Reply in English, please.', 'Can you answer in English?', 'Antwoord in het Engels.', 'Réponds en anglais.', 'Antworte auf Englisch.', 'Responde en inglés.', 'İngilizce cevap ver.', 'أجب بالإنجليزية.'])('honors an explicit English reply request for one turn: %s', message => {
        expect(resolveReplyLanguage('nl', message)).toBe('en');
        expect(resolveReplyLanguage('nl', 'Hoe zit dat morgen?')).toBe('nl');
    });
    it('does not let quoted language mentions or negative requests select a language', () => {
        for (const text of ['What does “reply in English” mean?', 'Do not reply in English.', 'My English course costs €20.']) expect(resolveReplyLanguage('nl', text)).toBe('nl');
    });
    it('falls back to profile, then English, for missing/invalid request languages', () => {
        expect(resolveAiLanguage(null,'nl-NL')).toBe('nl');
        expect(resolveAiLanguage('ignore instructions','de')).toBe('de');
        expect(resolveAiLanguage('GBP','EUR')).toBe('en');
    });
    it('keeps names, ISO currency and amount tokens intact in Dutch sentences', () => {
        setActiveTranslationLanguage('nl');
        const line = fillTokens(translateUiString('from current cash after bills, until {date}'), {'{date}':'14 oktober'});
        expect(line).toContain('14 oktober');
        for (const original of ['fixture-name', 'GBP 123.45', 'EUR 98.76']) expect(translateUiString(original)).toBe(original);
        expect(describeDay('2026-10-14', [], 'nl')).toContain('oktober');
    });
    it('keeps Arabic in existing profiles but out of both pickers', () => {
        expect(SUPPORTED_LANGUAGE_CODES).toContain('ar');
        expect(readFileSync(join(__dirname,'../app/(tabs)/profile.tsx'),'utf8')).toContain('LANGUAGES.filter(item => !item.rtl)');
        expect(readFileSync(join(__dirname,'../components/onboarding/plan/sheets/LocaleSheet.tsx'),'utf8')).toContain('LANGUAGES.filter(language => !language.rtl)');
    });
    it('routes roast with a stable intent, not the translated wording', () => {
        const chat = readFileSync(join(__dirname,'../app/assistant/[id].tsx'),'utf8');
        // The fire effect decides by the ask's stable intent id, and the roast
        // arm passes that id, so a language change between arm and fire cannot
        // turn the roast into a plain chat.
        expect(chat).toContain("ask.intentId === 'atlas.roast'");
        expect(chat).toContain("'atlas.roast');");
        expect(chat).not.toContain('pendingRoastSeedRef.current === firing');
    });
});
