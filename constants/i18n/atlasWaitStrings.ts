// constants/i18n/atlasWaitStrings.ts
//
// Atlas / Solon chat: stop waiting for a slow reply (app/assistant/[id].tsx).
//   - the outlined button shown only while a reply is pending, and its hint
//   - the one line shown after the wait was stopped
//
// English-source-keyed like every other module (see autoStrings.ts for the
// merge order). Feature modules only ADD sources. "Cancel request" is NOT used
// here on purpose: that generic source already means withdrawing a FRIEND
// request ("Anfrage zurückziehen"), and there is one translation per English
// source, so re-using it would say the wrong thing in every language.
// Pinned by __tests__/atlasWaitI18n.test.ts.

import type { LanguageCode } from './languages';

/** Every English source string this module translates. */
export const ATLAS_WAIT_UI_STRINGS = [
    'Stop waiting',
    'Stop waiting for this reply',
    'Stopped. You can ask again.',
] as const;

export const ATLAS_WAIT_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
    ar: {
        'Stop waiting': 'إيقاف الانتظار',
        'Stop waiting for this reply': 'التوقف عن انتظار هذا الرد',
        'Stopped. You can ask again.': 'تم الإيقاف. يمكنك السؤال مرة أخرى.',
    },
    de: {
        'Stop waiting': 'Nicht mehr warten',
        'Stop waiting for this reply': 'Nicht länger auf diese Antwort warten',
        'Stopped. You can ask again.': 'Gestoppt. Du kannst noch einmal fragen.',
    },
    fr: {
        'Stop waiting': 'Arrêter d’attendre',
        'Stop waiting for this reply': 'Arrêter d’attendre cette réponse',
        'Stopped. You can ask again.': 'Arrêté. Tu peux redemander.',
    },
    es: {
        'Stop waiting': 'Dejar de esperar',
        'Stop waiting for this reply': 'Dejar de esperar esta respuesta',
        'Stopped. You can ask again.': 'Detenido. Puedes volver a preguntar.',
    },
    it: {
        'Stop waiting': 'Smetti di aspettare',
        'Stop waiting for this reply': 'Smetti di aspettare questa risposta',
        'Stopped. You can ask again.': 'Interrotto. Puoi chiedere di nuovo.',
    },
    nl: {
        'Stop waiting': 'Niet meer wachten',
        'Stop waiting for this reply': 'Stop met wachten op dit antwoord',
        'Stopped. You can ask again.': 'Gestopt. Je kunt het opnieuw vragen.',
    },
    tr: {
        'Stop waiting': 'Beklemeyi bırak',
        'Stop waiting for this reply': 'Bu yanıtı beklemeyi bırak',
        'Stopped. You can ask again.': 'Durduruldu. Yeniden sorabilirsin.',
    },
};
