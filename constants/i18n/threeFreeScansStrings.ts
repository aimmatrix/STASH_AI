// constants/i18n/threeFreeScansStrings.ts
//
// Copy for the "3 free scans" change to Scan transactions (2026-10-14): the
// paywall comparison row, the calm "another scan is still finishing" retry, and
// the honest guest-preview lines on the onboarding spend step. Counts shown on
// the scanner ("1 free scan left", "{count} free scans left") and the upsell
// title "You've used your free scans" already live in scanAccessStrings.ts and
// are reused, not redeclared; "Try again" and "Cancel" are generic strings, so
// they are not declared here either (a feature module may only add its own
// sources).
//
// English-source-keyed like every other module here (see autoStrings.ts for the
// merge order). The brand name Stash is never translated.

import type { LanguageCode } from './languages';

/** Every English source string this module translates. */
export const THREE_FREE_SCANS_UI_STRINGS = [
    '3 free scans',
    'Another scan is still finishing. Try again in a moment.',
    'Scan still finishing',
    "You've used your preview scan. Type it in for now — your account includes 3 free scans in total.",
    "You've used your free scans. Type it in instead.",
] as const;

export const THREE_FREE_SCANS_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
    ar: {
        '3 free scans': '3 عمليات مسح مجانية',
        'Another scan is still finishing. Try again in a moment.': 'عملية مسح أخرى لا تزال قيد الإنهاء. حاول مرة أخرى بعد لحظة.',
        'Scan still finishing': 'المسح لم ينتهِ بعد',
        "You've used your preview scan. Type it in for now — your account includes 3 free scans in total.": 'لقد استخدمت مسح المعاينة. اكتبه يدويًا الآن — يتضمن حسابك 3 عمليات مسح مجانية في المجموع.',
        "You've used your free scans. Type it in instead.": 'لقد استخدمت عمليات المسح المجانية. اكتبه بدلًا من ذلك.',
    },
    de: {
        '3 free scans': '3 kostenlose Scans',
        'Another scan is still finishing. Try again in a moment.': 'Ein anderer Scan wird noch abgeschlossen. Versuch es gleich noch einmal.',
        'Scan still finishing': 'Scan noch nicht fertig',
        "You've used your preview scan. Type it in for now — your account includes 3 free scans in total.": 'Du hast deinen Vorschau-Scan genutzt. Tipp es erst einmal ein – dein Konto enthält insgesamt 3 kostenlose Scans.',
        "You've used your free scans. Type it in instead.": 'Du hast deine kostenlosen Scans aufgebraucht. Tipp es lieber ein.',
    },
    es: {
        '3 free scans': '3 escaneos gratis',
        'Another scan is still finishing. Try again in a moment.': 'Otro escaneo aún se está terminando. Inténtalo de nuevo en un momento.',
        'Scan still finishing': 'El escaneo aún no ha terminado',
        "You've used your preview scan. Type it in for now — your account includes 3 free scans in total.": 'Has usado tu escaneo de prueba. Escríbelo a mano por ahora: tu cuenta incluye 3 escaneos gratis en total.',
        "You've used your free scans. Type it in instead.": 'Has usado tus escaneos gratis. Escríbelo a mano.',
    },
    fr: {
        '3 free scans': '3 scans gratuits',
        'Another scan is still finishing. Try again in a moment.': 'Un autre scan est encore en cours de finalisation. Réessaie dans un instant.',
        'Scan still finishing': 'Scan pas encore terminé',
        "You've used your preview scan. Type it in for now — your account includes 3 free scans in total.": "Tu as utilisé ton scan d'essai. Saisis-le à la main pour l'instant : ton compte inclut 3 scans gratuits au total.",
        "You've used your free scans. Type it in instead.": 'Tu as utilisé tes scans gratuits. Saisis-le plutôt.',
    },
    it: {
        '3 free scans': '3 scansioni gratuite',
        'Another scan is still finishing. Try again in a moment.': "Un'altra scansione si sta ancora concludendo. Riprova tra un momento.",
        'Scan still finishing': 'Scansione non ancora conclusa',
        "You've used your preview scan. Type it in for now — your account includes 3 free scans in total.": 'Hai usato la scansione di prova. Per ora scrivilo a mano: il tuo account include 3 scansioni gratuite in totale.',
        "You've used your free scans. Type it in instead.": 'Hai usato le tue scansioni gratuite. Scrivilo invece.',
    },
    nl: {
        '3 free scans': '3 gratis scans',
        'Another scan is still finishing. Try again in a moment.': 'Er wordt nog een andere scan afgerond. Probeer het zo meteen opnieuw.',
        'Scan still finishing': 'Scan nog niet klaar',
        "You've used your preview scan. Type it in for now — your account includes 3 free scans in total.": 'Je hebt je voorbeeldscan gebruikt. Typ het voor nu zelf in – je account bevat in totaal 3 gratis scans.',
        "You've used your free scans. Type it in instead.": 'Je hebt je gratis scans gebruikt. Typ het liever in.',
    },
    tr: {
        '3 free scans': '3 ücretsiz tarama',
        'Another scan is still finishing. Try again in a moment.': 'Başka bir tarama hâlâ tamamlanıyor. Birazdan tekrar dene.',
        'Scan still finishing': 'Tarama henüz bitmedi',
        "You've used your preview scan. Type it in for now — your account includes 3 free scans in total.": 'Önizleme taramanı kullandın. Şimdilik elle yaz — hesabın toplamda 3 ücretsiz tarama içerir.',
        "You've used your free scans. Type it in instead.": 'Ücretsiz taramalarını kullandın. Bunun yerine yaz.',
    },
};
