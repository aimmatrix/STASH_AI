// lib/voice/voiceStrings.ts
// Localized spoken strings for the Solon voice call (greeting, latency filler,
// no-speech prompt). Kept separate from constants/i18n so the voice stream can
// ship colloquial TTS copy without touching the UI translation tables.

import {
    DEFAULT_LANGUAGE,
    isSupportedLanguage,
    type LanguageCode,
} from '../../constants/i18n/languages';

export type VoiceStringKey = 'greeting' | 'thinkingFiller' | 'stillThere' | 'shopCheckFail';

export interface VoiceStrings {
    greeting: string;
    thinkingFiller: string;
    stillThere: string;
    /** Spoken when the Solon voice-call shop check (solon_shop_check) times out
     *  or fails — never a raw server string, always this graceful line. */
    shopCheckFail: string;
}

export const VOICE_STRINGS: Record<LanguageCode, VoiceStrings> = {
    en: {
        greeting: 'Solon here. What are you thinking of buying?',
        thinkingFiller: "Give me a second — I'm looking at your numbers.",
        stillThere: 'Still there?',
        shopCheckFail: "I couldn't pull live prices just now — worth checking a couple of retailers before you decide.",
    },
    de: {
        greeting: 'Solon hier. Was willst du kaufen?',
        thinkingFiller: 'Eine Sekunde — ich schau mir deine Zahlen an.',
        stillThere: 'Bist du noch da?',
        shopCheckFail: 'Ich konnte gerade keine aktuellen Preise finden — schau lieber selbst bei ein paar Händlern nach, bevor du dich entscheidest.',
    },
    es: {
        greeting: 'Aquí Solon. ¿Qué estás pensando comprar?',
        thinkingFiller: 'Dame un segundo — estoy mirando tus números.',
        stillThere: '¿Sigues ahí?',
        shopCheckFail: 'No he podido consultar precios en vivo ahora mismo — merece la pena mirar en un par de tiendas antes de decidir.',
    },
    fr: {
        greeting: "C'est Solon. Tu penses acheter quoi ?",
        thinkingFiller: 'Une seconde — je regarde tes chiffres.',
        stillThere: "T'es toujours là ?",
        shopCheckFail: "Je n'ai pas pu récupérer les prix en direct là — mieux vaut vérifier auprès de quelques boutiques avant de te décider.",
    },
    it: {
        greeting: 'Solon qui. Cosa stai pensando di comprare?',
        thinkingFiller: 'Dammi un secondo — sto guardando i tuoi numeri.',
        stillThere: 'Ci sei ancora?',
        shopCheckFail: "Non sono riuscito a trovare i prezzi in tempo reale ora — conviene dare un'occhiata a qualche negozio prima di decidere.",
    },
    nl: {
        greeting: 'Solon hier. Wat wil je kopen?',
        thinkingFiller: 'Even geduld — ik kijk naar je cijfers.',
        stillThere: 'Ben je er nog?',
        shopCheckFail: 'Ik kon nu geen actuele prijzen ophalen — check voor de zekerheid nog even bij een paar winkels voordat je beslist.',
    },
    tr: {
        greeting: 'Solon burada. Ne almayı düşünüyorsun?',
        thinkingFiller: 'Bir saniye — rakamlarına bakıyorum.',
        stillThere: 'Hâlâ orada mısın?',
        shopCheckFail: 'Şu an güncel fiyatları bulamadım — karar vermeden önce birkaç satıcıya bakmakta fayda var.',
    },
    ar: {
        greeting: 'معك سولون. إيش ناوي تشتري؟',
        thinkingFiller: 'ثواني — أشوف أرقامك.',
        stillThere: 'لسّه معي؟',
        shopCheckFail: 'ما قدرت أجيب أسعار محدثة الحين — الأفضل تشيك على شوي متاجر قبل ما تقرر.',
    },
};

/** Resolve a spoken string for the user's language; falls back to English. */
export function getVoiceString(key: VoiceStringKey, language?: string | null): string {
    const code = isSupportedLanguage(language) ? language : DEFAULT_LANGUAGE;
    return VOICE_STRINGS[code][key];
}
