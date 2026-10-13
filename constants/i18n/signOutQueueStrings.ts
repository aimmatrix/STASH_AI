// constants/i18n/signOutQueueStrings.ts
//
// Copy for the Profile sign-out dialog shown when expenses saved offline have
// not synced yet (lib/safeSignOut.ts). "Sign out" and "Sign out failed" already
// exist elsewhere, so only this dialog's own sources are declared here.
//
// English-source-keyed like every other module here (see autoStrings.ts for the
// merge order). The count is substituted after translation: `{count}`.

import type { LanguageCode } from './languages';

/** Every English source string this module translates. */
export const SIGN_OUT_QUEUE_UI_STRINGS = [
    'Not synced yet',
    "{count} expenses haven't synced yet. Sign out anyway and lose them?",
    "1 expense hasn't synced yet. Sign out anyway and lose it?",
    'Keep me signed in',
    'Sign out anyway',
] as const;

export const SIGN_OUT_QUEUE_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
    ar: {
        'Not synced yet': 'لم تتم المزامنة بعد',
        "{count} expenses haven't synced yet. Sign out anyway and lose them?": '{count} مصروفات لم تتم مزامنتها بعد. هل تريد تسجيل الخروج وفقدانها؟',
        "1 expense hasn't synced yet. Sign out anyway and lose it?": 'مصروف واحد لم تتم مزامنته بعد. هل تريد تسجيل الخروج وفقدانه؟',
        'Keep me signed in': 'أبقني مسجّلاً',
        'Sign out anyway': 'سجّل الخروج على أي حال',
    },
    de: {
        'Not synced yet': 'Noch nicht synchronisiert',
        "{count} expenses haven't synced yet. Sign out anyway and lose them?": '{count} Ausgaben wurden noch nicht synchronisiert. Trotzdem abmelden und sie verlieren?',
        "1 expense hasn't synced yet. Sign out anyway and lose it?": '1 Ausgabe wurde noch nicht synchronisiert. Trotzdem abmelden und sie verlieren?',
        'Keep me signed in': 'Angemeldet bleiben',
        'Sign out anyway': 'Trotzdem abmelden',
    },
    es: {
        'Not synced yet': 'Aún sin sincronizar',
        "{count} expenses haven't synced yet. Sign out anyway and lose them?": '{count} gastos aún no se han sincronizado. ¿Cerrar sesión de todos modos y perderlos?',
        "1 expense hasn't synced yet. Sign out anyway and lose it?": '1 gasto aún no se ha sincronizado. ¿Cerrar sesión de todos modos y perderlo?',
        'Keep me signed in': 'Mantener la sesión iniciada',
        'Sign out anyway': 'Cerrar sesión de todos modos',
    },
    fr: {
        'Not synced yet': 'Pas encore synchronisé',
        "{count} expenses haven't synced yet. Sign out anyway and lose them?": "{count} dépenses ne sont pas encore synchronisées. Se déconnecter quand même et les perdre ?",
        "1 expense hasn't synced yet. Sign out anyway and lose it?": "1 dépense n'est pas encore synchronisée. Se déconnecter quand même et la perdre ?",
        'Keep me signed in': 'Rester connecté',
        'Sign out anyway': 'Se déconnecter quand même',
    },
    it: {
        'Not synced yet': 'Non ancora sincronizzato',
        "{count} expenses haven't synced yet. Sign out anyway and lose them?": '{count} spese non sono ancora state sincronizzate. Uscire comunque e perderle?',
        "1 expense hasn't synced yet. Sign out anyway and lose it?": '1 spesa non è ancora stata sincronizzata. Uscire comunque e perderla?',
        'Keep me signed in': 'Resta connesso',
        'Sign out anyway': 'Esci comunque',
    },
    nl: {
        'Not synced yet': 'Nog niet gesynchroniseerd',
        "{count} expenses haven't synced yet. Sign out anyway and lose them?": '{count} uitgaven zijn nog niet gesynchroniseerd. Toch uitloggen en ze kwijtraken?',
        "1 expense hasn't synced yet. Sign out anyway and lose it?": '1 uitgave is nog niet gesynchroniseerd. Toch uitloggen en deze kwijtraken?',
        'Keep me signed in': 'Ingelogd blijven',
        'Sign out anyway': 'Toch uitloggen',
    },
    tr: {
        'Not synced yet': 'Henüz senkronize edilmedi',
        "{count} expenses haven't synced yet. Sign out anyway and lose them?": '{count} harcama henüz senkronize edilmedi. Yine de çıkış yapıp onları kaybetmek istiyor musun?',
        "1 expense hasn't synced yet. Sign out anyway and lose it?": '1 harcama henüz senkronize edilmedi. Yine de çıkış yapıp onu kaybetmek istiyor musun?',
        'Keep me signed in': 'Oturumu açık tut',
        'Sign out anyway': 'Yine de çıkış yap',
    },
};
