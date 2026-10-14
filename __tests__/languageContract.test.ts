import { readFileSync } from 'fs';
import { join } from 'path';
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { LANGUAGE_REPAIR_UI_STRINGS, LANGUAGE_REPAIR_TRANSLATIONS } from '../constants/i18n/languageRepairStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { languageDirective, languageDirectiveOrEnglishLock } from '../supabase/functions/_shared/language';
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
    it.each(SUPPORTED_LANGUAGE_CODES)('gives %s a fixed reply language with no per-turn override', code => {
        // Owner decision (14 Oct): Atlas/Solon reply in the profile language, with
        // the English lock for English users. No "reply in X" escape hatch.
        const directive = languageDirectiveOrEnglishLock(code);
        expect(directive).toContain('Respond ONLY in');
        expect(directive).not.toContain('For this response only');
        expect(directive).not.toContain('takes precedence over the default language');
    });
    it.each(['en', 'nl'] as const)('formats EUR and GBP in %s without conversion or relabeling', language => {
        expect(formatUiMoney(123.45, 'GBP', language)).toContain('£');
        expect(formatUiMoney(123.45, 'EUR', language)).toContain('€');
        expect(formatUiMoney(123.45, 'GBP', language)).toContain(language === 'nl' ? '123,45' : '123.45');
        expect(formatUiMoney(123.45, 'EUR', language)).toContain(language === 'nl' ? '123,45' : '123.45');
    });
    it('has no server helper that lets the latest message pick the reply language', () => {
        const shared = readFileSync(join(__dirname,'../supabase/functions/_shared/language.ts'),'utf8');
        for (const name of ['resolveReplyLanguage', 'requestLanguageDirective', 'resolveAiLanguage']) expect(shared).not.toContain(name);
        expect(languageDirective('nl')).toContain('Respond ONLY in Dutch');
    });
    it('labels the spoken reply with the turn language, never a language named in the message', () => {
        const client = readFileSync(join(__dirname,'../lib/gemini_v2.ts'),'utf8');
        expect(client).not.toContain('resolveReplyLanguage');
        expect((client.match(/reply_language: turnLanguage\.code,/g) ?? []).length).toBe(2);
    });
    it('supports explicit memo language without changing the global preference', () => {
        setActiveTranslationLanguage('en');
        expect(translateUiString('Goal deadline', 'nl')).toBe('Einddatum spaardoel');
        expect(translateUiString('Goal deadline')).toBe('Goal deadline');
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
