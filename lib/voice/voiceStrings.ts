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

/**
 * The opening line each CHARACTER speaks when the call connects. The plain
 * greeting introduces itself as "Solon", which is wrong the moment a character
 * is on — the costume falls off in the very first sentence of the call.
 *
 * English only by design: these are spoken in character, and the character
 * blocks tell the model to translate the ATTITUDE rather than the phrases, so a
 * machine-translated catchphrase would land worse than the English one. A
 * non-English caller on a character falls back to the localized plain greeting
 * below, which at least speaks their language.
 */
const CHARACTER_GREETINGS_EN: Record<string, string> = {
    african_mum: 'Mommy is listening. What are you about to buy?',
    desi_aunty: 'Aunty is here. Now — what are you buying?',
    posh_banker: 'Your banker is listening. What is the proposal?',
    gen_z_bestie: "Bestie's here. Okay, what are we buying?",
    wise_shifu: 'Shifu is listening. What are you thinking of buying?',
    hype_man: 'Recap is here! Alright, let’s go — what are we buying, and how much?',
};

/**
 * Greeting for a call, character-aware. `character` is the stored
 * profiles.solon_character; 'solon' (or anything unknown) keeps today's line.
 */
export function getCallGreeting(language?: string | null, character?: string | null): string {
    const code = isSupportedLanguage(language) ? language : DEFAULT_LANGUAGE;
    if (
        typeof character === 'string'
        && character !== 'solon'
        && Object.hasOwn(CHARACTER_GREETINGS_EN, character)
        && code === DEFAULT_LANGUAGE
    ) {
        return CHARACTER_GREETINGS_EN[character];
    }
    return VOICE_STRINGS[code].greeting;
}
