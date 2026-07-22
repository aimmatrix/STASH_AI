import { getVoiceString, VOICE_STRINGS } from '../lib/voice/voiceStrings';

describe('getVoiceString', () => {
    it('returns English by default', () => {
        expect(getVoiceString('greeting')).toBe(VOICE_STRINGS.en.greeting);
        expect(getVoiceString('thinkingFiller')).toBe(VOICE_STRINGS.en.thinkingFiller);
        expect(getVoiceString('stillThere')).toBe(VOICE_STRINGS.en.stillThere);
        expect(getVoiceString('shopCheckFail')).toBe(VOICE_STRINGS.en.shopCheckFail);
    });

    it('has a non-empty shopCheckFail line for every supported language', () => {
        for (const code of Object.keys(VOICE_STRINGS) as (keyof typeof VOICE_STRINGS)[]) {
            expect(VOICE_STRINGS[code].shopCheckFail.trim().length).toBeGreaterThan(0);
        }
    });

    it('returns localized copy for supported languages', () => {
        expect(getVoiceString('stillThere', 'es')).toBe('¿Sigues ahí?');
        expect(getVoiceString('thinkingFiller', 'de')).toContain('Sekunde');
    });

    it('falls back to English for unknown language codes', () => {
        expect(getVoiceString('greeting', 'xx')).toBe(VOICE_STRINGS.en.greeting);
    });
});
