import { getVoiceString, VOICE_STRINGS } from '../lib/voice/voiceStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';

describe('getVoiceString', () => {
    it('returns English by default', () => {
        expect(getVoiceString('greeting')).toBe(VOICE_STRINGS.en.greeting);
        expect(getVoiceString('thinkingFiller')).toBe(VOICE_STRINGS.en.thinkingFiller);
        expect(getVoiceString('stillThere')).toBe(VOICE_STRINGS.en.stillThere);
    });

    it('returns localized copy for supported languages', () => {
        expect(getVoiceString('stillThere', 'es')).toBe('¿Sigues ahí?');
        expect(getVoiceString('thinkingFiller', 'de')).toContain('Sekunde');
    });

    it('falls back to English for unknown language codes', () => {
        expect(getVoiceString('greeting', 'xx')).toBe(VOICE_STRINGS.en.greeting);
    });
});

describe('truncatedReply', () => {
    it('is present, non-empty and NOT the English copy, in every supported language', () => {
        // Shown when TTS dies part-way through a reply. A missing entry would
        // surface `undefined` as the on-screen subtitle mid-call.
        for (const code of SUPPORTED_LANGUAGE_CODES) {
            const line = VOICE_STRINGS[code].truncatedReply;
            expect(typeof line).toBe('string');
            expect(line.trim().length).toBeGreaterThan(0);
            if (code !== 'en') {
                expect(line).not.toBe(VOICE_STRINGS.en.truncatedReply);
            }
        }
    });

    it('resolves through getVoiceString like the other keys', () => {
        expect(getVoiceString('truncatedReply')).toBe(VOICE_STRINGS.en.truncatedReply);
        expect(getVoiceString('truncatedReply', 'de')).toBe(VOICE_STRINGS.de.truncatedReply);
        expect(getVoiceString('truncatedReply', 'xx')).toBe(VOICE_STRINGS.en.truncatedReply);
    });

    it('has the expected Arabic copy, asserted by code point', () => {
        // Arabic is compared as code points per the repo bidi gotcha — a visually
        // identical string can carry different marks.
        expect([...VOICE_STRINGS.ar.truncatedReply].map((c) => c.codePointAt(0)!))
            .toEqual([...'انقطع الاتصال في منتصف الجملة — تعيد لي؟'].map((c) => c.codePointAt(0)!));
    });
});
