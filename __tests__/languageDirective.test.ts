/**
 * __tests__/languageDirective.test.ts
 *
 * The app speaks to the user informally in every UI language (tu, du, tú…;
 * __tests__/i18nInformalRegister.test.ts). The AI reply sits under that copy,
 * so the language directive asks for the same "you". Arabic has no formal
 * pronoun to avoid, and English gets no directive at all.
 */
import {
    containsCjk,
    ENGLISH_ONLY_DIRECTIVE,
    elevenLanguageCode,
    languageDirective,
    languageDirectiveOrEnglishLock,
    stripCjk,
    usesCjkScript,
} from '../supabase/functions/_shared/language';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';

const INFORMAL = /Address the user as /;

describe('languageDirective', () => {
    it('is empty for English and for no language', () => {
        expect(languageDirective('en')).toBe('');
        expect(languageDirective('en-GB')).toBe('');
        expect(languageDirective(null)).toBe('');
    });

    it.each(SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en' && c !== 'ar'))('asks for the informal you in %s', code => {
        expect(languageDirective(code)).toMatch(INFORMAL);
    });

    it('names the pronoun, and the formal one to avoid', () => {
        expect(languageDirective('fr')).toContain('Address the user as "tu", not "vous"');
        expect(languageDirective('de-AT')).toContain('"du", not "Sie"');
        expect(languageDirective('TR')).toContain('"sen", not "siz"');
    });

    it('keeps a letter the user sends to someone else in its own register', () => {
        expect(languageDirective('fr')).toContain('a letter or message the user will send to someone else keeps the register its reader expects');
    });

    it('says nothing about formality where "informal" is not a pronoun choice', () => {
        for (const code of ['ar', 'ja', 'ko', 'pt', 'xx']) expect(languageDirective(code)).not.toMatch(INFORMAL);
    });

    it('still names the language and the terms to keep', () => {
        const fr = languageDirective('fr', ['URSSAF']);
        expect(fr).toContain('Respond ONLY in French');
        expect(fr).toContain('currency symbols, monetary amounts, product names, URSSAF');
    });
});

describe('languageDirectiveOrEnglishLock — spoken surfaces', () => {
    it('gives English and unset users a firm English-only rule instead of silence', () => {
        for (const code of ['en', 'en-GB', null, undefined, '']) {
            expect(languageDirectiveOrEnglishLock(code)).toBe(ENGLISH_ONLY_DIRECTIVE);
        }
        expect(ENGLISH_ONLY_DIRECTIVE).toMatch(/Respond ONLY in English/);
        expect(ENGLISH_ONLY_DIRECTIVE).toMatch(/never Chinese, Japanese, Korean/);
    });

    it('leaves every other language exactly as languageDirective writes it', () => {
        for (const code of ['fr', 'de', 'tr', 'ar', 'es', 'ja']) {
            expect(languageDirectiveOrEnglishLock(code, ['URSSAF'])).toBe(languageDirective(code, ['URSSAF']));
        }
    });

    it('keeps the plain languageDirective empty for English (other actions unchanged)', () => {
        expect(languageDirective('en')).toBe('');
    });
});

describe('CJK guard — none of the app’s languages is CJK', () => {
    it('detects Han, kana, hangul and CJK punctuation, not Latin or Arabic', () => {
        for (const text of ['你好', 'こんにちは', 'カタカナ', '안녕하세요', 'Hi 钱！', '。']) expect(containsCjk(text)).toBe(true);
        for (const text of ['Hello £12.50', 'Bonjour, ça va ?', 'مرحبا', 'Türkçe öğrenmek', '']) expect(containsCjk(text)).toBe(false);
        // The shared regex is global; repeated calls must not alternate (lastIndex).
        expect([1, 2, 3, 4].map(() => containsCjk('你好'))).toEqual([true, true, true, true]);
    });

    it('strips CJK from mixed text and tidies the gap', () => {
        expect(stripCjk('Ha! 哎呀 my friend, are you mad?')).toBe('Ha! my friend, are you mad?');
        expect(stripCjk('That is £40 你好, not £4.')).toBe('That is £40, not £4.');
        expect(stripCjk('你好。Wait for Friday.')).toBe('Wait for Friday.');
    });

    it('leaves clean text byte-for-byte, and empties text that was only CJK', () => {
        const clean = 'Skip it. £84.20 is your Safe to Spend — Türkçe, ça va?';
        expect(stripCjk(clean)).toBe(clean);
        expect(stripCjk('你好吗？')).toBe('');
    });

    it('knows which languages legitimately use CJK script', () => {
        expect(['zh', 'zh-CN', 'ja', 'ko-KR'].every(usesCjkScript)).toBe(true);
        expect(['en', 'fr', 'ar', null, undefined].some((c) => usesCjkScript(c))).toBe(false);
    });
});

describe('elevenLanguageCode', () => {
    it('accepts every language the app ships, normalised', () => {
        for (const code of ['en', 'ar', 'de', 'fr', 'es', 'it', 'nl', 'tr']) expect(elevenLanguageCode(code)).toBe(code);
        expect(elevenLanguageCode('EN-gb')).toBe('en');
    });

    it('drops anything Turbo would 4xx on', () => {
        for (const code of ['xx', 'ur', '', null, undefined]) expect(elevenLanguageCode(code)).toBeUndefined();
    });
});

describe('Atlas/Solon keep the live English lock and profile-language replies (v192)', () => {
    const proxy = require('fs').readFileSync(
        require('path').join(process.cwd(), 'supabase/functions/gemini-proxy/index.ts'),
        'utf8',
    ) as string;
    const shared = require('fs').readFileSync(
        require('path').join(process.cwd(), 'supabase/functions/_shared/language.ts'),
        'utf8',
    ) as string;

    it('builds the Atlas/Solon directive with the English lock, from the profile language only', () => {
        expect(proxy).toContain('const atlasLanguageDirective = await languageDirectiveForUser({ lockEnglish: true });');
        expect(proxy).toContain('const getProfileLanguage = makeProfileLanguageGetter(authContext.serviceClient, authContext.user.id);');
        expect(proxy).toContain('return opts.lockEnglish ? languageDirectiveOrEnglishLock(language, terms) : languageDirective(language, terms);');
        expect(proxy).toContain('const systemPrompt = atlasRequest.systemInstruction;');
    });

    it('has no per-turn "reply in another language" override on the server', () => {
        for (const name of ['resolveReplyLanguage', 'requestLanguageDirective', 'resolveAiLanguage', 'atlasReplyLanguage']) {
            expect(proxy).not.toContain(name);
            expect(shared).not.toContain(name);
        }
        // payload.language may still arrive from clients; the server does not read it for the reply.
        expect(proxy).not.toMatch(/payload\?\.language\b/);
    });

    it('check-in uses the plain directive for an explicit payload language', () => {
        expect(proxy).toContain('? languageDirective(ciLangPayload, regionAdviceFor(ciRegionCode).taxTerms)');
    });
});
