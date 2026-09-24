// constants/i18n/scanAccessStrings.ts
//
// Copy for the one free screenshot scan and the Pro upsell that replaces the
// scan cards once it's used (PLAN Decision 1, 23 Sep 2026):
//   - app/scan-expenses.tsx: the free-scans-left line on the pick step.
//   - components/ExpenseEntry.tsx: the quiet link under Save in quick add and
//     the dashboard log sheet.
//
// English-source-keyed like every other module here (see autoStrings.ts for the
// merge order). {count} stays verbatim in every language; it is filled after
// translation at the call site. Brand names (Pro, Stash) are never translated.

import type { LanguageCode } from './languages';

/** Every English source string this module translates. */
export const SCAN_ACCESS_UI_STRINGS = [
    '1 free scan left',
    '{count} free scans left',
    'Tired of typing? Screenshot it with Pro',
] as const;

export const SCAN_ACCESS_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
    ar: {
        '1 free scan left': 'تبقّى لك مسح مجاني واحد',
        '{count} free scans left': 'تبقّى لك {count} من عمليات المسح المجانية',
        'Tired of typing? Screenshot it with Pro': 'تعبت من الكتابة؟ التقط لقطة شاشة مع Pro',
    },
    de: {
        '1 free scan left': 'Noch 1 kostenloser Scan übrig',
        '{count} free scans left': 'Noch {count} kostenlose Scans übrig',
        'Tired of typing? Screenshot it with Pro': 'Keine Lust zu tippen? Mach mit Pro einfach einen Screenshot',
    },
    es: {
        '1 free scan left': 'Te queda 1 escaneo gratis',
        '{count} free scans left': 'Te quedan {count} escaneos gratis',
        'Tired of typing? Screenshot it with Pro': '¿Cansado de escribir? Haz una captura con Pro',
    },
    fr: {
        '1 free scan left': 'Il vous reste 1 scan gratuit',
        '{count} free scans left': 'Il vous reste {count} scans gratuits',
        'Tired of typing? Screenshot it with Pro': "Marre de taper ? Faites une capture d'écran avec Pro",
    },
    it: {
        '1 free scan left': 'Ti resta 1 scansione gratuita',
        '{count} free scans left': 'Ti restano {count} scansioni gratuite',
        'Tired of typing? Screenshot it with Pro': 'Stanco di scrivere? Fai uno screenshot con Pro',
    },
    nl: {
        '1 free scan left': 'Nog 1 gratis scan over',
        '{count} free scans left': 'Nog {count} gratis scans over',
        'Tired of typing? Screenshot it with Pro': 'Geen zin om te typen? Maak een screenshot met Pro',
    },
    tr: {
        '1 free scan left': '1 ücretsiz tarama hakkın kaldı',
        '{count} free scans left': '{count} ücretsiz tarama hakkın kaldı',
        'Tired of typing? Screenshot it with Pro': 'Yazmaktan sıkıldın mı? Pro ile ekran görüntüsü al',
    },
};
