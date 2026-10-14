// constants/i18n/scanGiftStrings.ts
//
// Copy for the one-time "3 free scans" announcement on Home
// (components/ScanGiftPopup.tsx). "Try a scan", "Not now" and "Close" are generic
// sources that already exist elsewhere, so they are deliberately not redeclared
// here (a feature module may only add its own sources).
//
// English-source-keyed like every other module here (see autoStrings.ts for the
// merge order). {count} is filled by the component after lookup (fillTokens), so
// the SOURCE keeps the literal token. The brand name Stash is never translated.

import type { LanguageCode } from './languages';

export const SCAN_UNLOCKED_TITLE = 'You’ve unlocked {count} free scans';
export const SCAN_REMAINING_TITLE = 'You have {count} free scans left';
export const SCAN_REMAINING_TITLE_ONE = 'You have 1 free scan left';
export const SCAN_ANNOUNCEMENT_BODY = 'Try scanning a screenshot from your bank app to add your spending without typing it all in.';
export const SCAN_ANNOUNCEMENT_DETAIL = '{count} free scans total. No card needed.';

/** Every English source string this module translates. */
export const SCAN_GIFT_UI_STRINGS = [
    SCAN_UNLOCKED_TITLE,
    SCAN_REMAINING_TITLE,
    SCAN_REMAINING_TITLE_ONE,
    SCAN_ANNOUNCEMENT_BODY,
    SCAN_ANNOUNCEMENT_DETAIL,
] as const;

export const SCAN_GIFT_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
    ar: {
        [SCAN_UNLOCKED_TITLE]: 'تم فتح {count} عمليات مسح مجانية لك',
        [SCAN_REMAINING_TITLE]: 'عمليات المسح المجانية المتبقية: {count}',
        [SCAN_REMAINING_TITLE_ONE]: 'تبقّت لديك عملية مسح مجانية واحدة',
        [SCAN_ANNOUNCEMENT_BODY]: 'جرّب مسح لقطة شاشة من تطبيق بنكك لإضافة مصروفاتك دون كتابتها كلها.',
        [SCAN_ANNOUNCEMENT_DETAIL]: 'إجمالي عمليات المسح المجانية: {count}. لا حاجة إلى بطاقة.',
    },
    de: {
        [SCAN_UNLOCKED_TITLE]: 'Du hast {count} Gratis-Scans freigeschaltet',
        [SCAN_REMAINING_TITLE]: 'Du hast noch {count} Gratis-Scans',
        [SCAN_REMAINING_TITLE_ONE]: 'Du hast noch 1 Gratis-Scan',
        [SCAN_ANNOUNCEMENT_BODY]: 'Scanne einen Screenshot aus deiner Banking-App und füge deine Ausgaben hinzu, ohne alles einzutippen.',
        [SCAN_ANNOUNCEMENT_DETAIL]: '{count} Gratis-Scans insgesamt. Keine Karte nötig.',
    },
    es: {
        [SCAN_UNLOCKED_TITLE]: 'Has desbloqueado {count} escaneos gratis',
        [SCAN_REMAINING_TITLE]: 'Te quedan {count} escaneos gratis',
        [SCAN_REMAINING_TITLE_ONE]: 'Te queda 1 escaneo gratis',
        [SCAN_ANNOUNCEMENT_BODY]: 'Prueba a escanear una captura de la app de tu banco para añadir tus gastos sin escribirlos todos.',
        [SCAN_ANNOUNCEMENT_DETAIL]: '{count} escaneos gratis en total. Sin tarjeta.',
    },
    fr: {
        [SCAN_UNLOCKED_TITLE]: 'Tu as débloqué {count} scans gratuits',
        [SCAN_REMAINING_TITLE]: 'Il te reste {count} scans gratuits',
        [SCAN_REMAINING_TITLE_ONE]: 'Il te reste 1 scan gratuit',
        [SCAN_ANNOUNCEMENT_BODY]: 'Essaie de scanner une capture d’écran de ton appli bancaire pour ajouter tes dépenses sans tout saisir.',
        [SCAN_ANNOUNCEMENT_DETAIL]: '{count} scans gratuits au total. Aucune carte requise.',
    },
    it: {
        [SCAN_UNLOCKED_TITLE]: 'Hai sbloccato {count} scansioni gratuite',
        [SCAN_REMAINING_TITLE]: 'Ti restano {count} scansioni gratuite',
        [SCAN_REMAINING_TITLE_ONE]: 'Ti resta 1 scansione gratuita',
        [SCAN_ANNOUNCEMENT_BODY]: 'Prova a scansionare uno screenshot della tua app bancaria per aggiungere le spese senza digitarle una per una.',
        [SCAN_ANNOUNCEMENT_DETAIL]: '{count} scansioni gratuite in totale. Nessuna carta richiesta.',
    },
    nl: {
        [SCAN_UNLOCKED_TITLE]: 'Je hebt {count} gratis scans ontgrendeld',
        [SCAN_REMAINING_TITLE]: 'Je hebt nog {count} gratis scans',
        [SCAN_REMAINING_TITLE_ONE]: 'Je hebt nog 1 gratis scan',
        [SCAN_ANNOUNCEMENT_BODY]: 'Scan een screenshot van je bankapp om je uitgaven toe te voegen zonder alles in te typen.',
        [SCAN_ANNOUNCEMENT_DETAIL]: '{count} gratis scans in totaal. Geen kaart nodig.',
    },
    tr: {
        [SCAN_UNLOCKED_TITLE]: '{count} ücretsiz tarama açtın',
        [SCAN_REMAINING_TITLE]: 'Geriye {count} ücretsiz taraman kaldı',
        [SCAN_REMAINING_TITLE_ONE]: 'Geriye 1 ücretsiz taraman kaldı',
        [SCAN_ANNOUNCEMENT_BODY]: 'Harcamalarını tek tek yazmadan eklemek için banka uygulamandan bir ekran görüntüsü taramayı dene.',
        [SCAN_ANNOUNCEMENT_DETAIL]: 'Toplam {count} ücretsiz tarama. Kart gerekmez.',
    },
};
