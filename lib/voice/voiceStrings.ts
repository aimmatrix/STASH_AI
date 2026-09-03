// lib/voice/voiceStrings.ts
// Localized spoken strings for the Solon voice call (greeting, latency filler,
// no-speech prompt). Kept separate from constants/i18n so the voice stream can
// ship colloquial TTS copy without touching the UI translation tables.

import {
    DEFAULT_LANGUAGE,
    isSupportedLanguage,
    type LanguageCode,
} from '../../constants/i18n/languages';

export type VoiceStringKey = 'greeting' | 'thinkingFiller' | 'stillThere' | 'truncatedReply';

export interface VoiceStrings {
    greeting: string;
    thinkingFiller: string;
    stillThere: string;
    /**
     * Shown (not spoken) when TTS died PART-WAY through a reply — a non-first
     * chunk failed, so Solon stopped mid-sentence. Previously that resolved as
     * success and the call just went quiet, which reads as "it broke"; the line
     * names what happened and invites a retry.
     */
    truncatedReply: string;
}

export const VOICE_STRINGS: Record<LanguageCode, VoiceStrings> = {
    en: {
        greeting: 'Solon here. What are you thinking of buying?',
        thinkingFiller: "Give me a second — I'm looking at your numbers.",
        stillThere: 'Still there?',
        truncatedReply: 'Lost the connection mid-sentence — say that again?',
    },
    de: {
        greeting: 'Solon hier. Was willst du kaufen?',
        thinkingFiller: 'Eine Sekunde — ich schau mir deine Zahlen an.',
        stillThere: 'Bist du noch da?',
        truncatedReply: 'Verbindung mitten im Satz verloren — sag das nochmal?',
    },
    es: {
        greeting: 'Aquí Solon. ¿Qué estás pensando comprar?',
        thinkingFiller: 'Dame un segundo — estoy mirando tus números.',
        stillThere: '¿Sigues ahí?',
        truncatedReply: 'Se cortó la conexión a media frase, ¿me lo repites?',
    },
    fr: {
        greeting: "C'est Solon. Tu penses acheter quoi ?",
        thinkingFiller: 'Une seconde — je regarde tes chiffres.',
        stillThere: "T'es toujours là ?",
        truncatedReply: "J'ai perdu la connexion en pleine phrase — tu peux répéter ?",
    },
    it: {
        greeting: 'Solon qui. Cosa stai pensando di comprare?',
        thinkingFiller: 'Dammi un secondo — sto guardando i tuoi numeri.',
        stillThere: 'Ci sei ancora?',
        truncatedReply: 'Connessione persa a metà frase — me lo ripeti?',
    },
    nl: {
        greeting: 'Solon hier. Wat wil je kopen?',
        thinkingFiller: 'Even geduld — ik kijk naar je cijfers.',
        stillThere: 'Ben je er nog?',
        truncatedReply: 'Verbinding halverwege weggevallen — zeg je dat nog eens?',
    },
    tr: {
        greeting: 'Solon burada. Ne almayı düşünüyorsun?',
        thinkingFiller: 'Bir saniye — rakamlarına bakıyorum.',
        stillThere: 'Hâlâ orada mısın?',
        truncatedReply: 'Cümlenin ortasında bağlantı koptu — tekrar söyler misin?',
    },
    ar: {
        greeting: 'معك سولون. إيش ناوي تشتري؟',
        thinkingFiller: 'ثواني — أشوف أرقامك.',
        stillThere: 'لسّه معي؟',
        truncatedReply: 'انقطع الاتصال في منتصف الجملة — تعيد لي؟',
    },
};

/** Resolve a spoken string for the user's language; falls back to English. */
export function getVoiceString(key: VoiceStringKey, language?: string | null): string {
    const code = isSupportedLanguage(language) ? language : DEFAULT_LANGUAGE;
    return VOICE_STRINGS[code][key];
}
