import { getVoiceString, VOICE_STRINGS } from '../lib/voice/voiceStrings';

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
