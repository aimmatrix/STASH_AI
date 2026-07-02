// lib/voice/voiceStrings.ts
// Localized spoken strings for the Solon voice call (greeting, latency filler,
// no-speech prompt). Kept separate from constants/i18n so the voice stream can
// ship colloquial TTS copy without touching the UI translation tables.

import {
    DEFAULT_LANGUAGE,
    isSupportedLanguage,
    type LanguageCode,
} from '../../constants/i18n/languages';

export type VoiceStringKey = 'greeting' | 'thinkingFiller' | 'stillThere';

export interface VoiceStrings {
    greeting: string;
    thinkingFiller: string;
    stillThere: string;
}

export const VOICE_STRINGS: Record<LanguageCode, VoiceStrings> = {
    en: {
        greeting: 'Solon here. What are you thinking of buying?',
        thinkingFiller: "Give me a second — I'm looking at your numbers.",
        stillThere: 'Still there?',
    },
    de: {
        greeting: 'Solon hier. Was willst du kaufen?',
        thinkingFiller: 'Eine Sekunde — ich schau mir deine Zahlen an.',
        stillThere: 'Bist du noch da?',
    },
    es: {
        greeting: 'Aquí Solon. ¿Qué estás pensando comprar?',
        thinkingFiller: 'Dame un segundo — estoy mirando tus números.',
        stillThere: '¿Sigues ahí?',
    },
    fr: {
        greeting: "C'est Solon. Tu penses acheter quoi ?",
        thinkingFiller: 'Une seconde — je regarde tes chiffres.',
        stillThere: "T'es toujours là ?",
    },
    it: {
        greeting: 'Solon qui. Cosa stai pensando di comprare?',
        thinkingFiller: 'Dammi un secondo — sto guardando i tuoi numeri.',
        stillThere: 'Ci sei ancora?',
    },
    nl: {
        greeting: 'Solon hier. Wat wil je kopen?',
        thinkingFiller: 'Even geduld — ik kijk naar je cijfers.',
        stillThere: 'Ben je er nog?',
    },
    tr: {
        greeting: 'Solon burada. Ne almayı düşünüyorsun?',
        thinkingFiller: 'Bir saniye — rakamlarına bakıyorum.',
        stillThere: 'Hâlâ orada mısın?',
    },
    ar: {
        greeting: 'معك سولون. إيش ناوي تشتري؟',
        thinkingFiller: 'ثواني — أشوف أرقامك.',
        stillThere: 'لسّه معي؟',
    },
};

/** Resolve a spoken string for the user's language; falls back to English. */
export function getVoiceString(key: VoiceStringKey, language?: string | null): string {
    const code = isSupportedLanguage(language) ? language : DEFAULT_LANGUAGE;
    return VOICE_STRINGS[code][key];
}
