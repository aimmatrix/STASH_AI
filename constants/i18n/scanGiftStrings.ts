// constants/i18n/scanGiftStrings.ts
//
// Copy for the one-time "you've got 1 free scan" gift popup on Home
// (components/ScanGiftPopup.tsx). "Maybe later" and "Close" are generic strings
// that already exist elsewhere, so they are deliberately not redeclared here
// (a feature module may only add its own sources).
//
// English-source-keyed like every other module here (see autoStrings.ts for the
// merge order). The brand name Stash is never translated.

import type { LanguageCode } from './languages';

/** Every English source string this module translates. */
export const SCAN_GIFT_UI_STRINGS = [
    'A gift from Stash',
    "You've got 1 free scan",
    'Screenshot your bank app or snap a paper statement, and Stash logs the spending for you.',
    'Use my free scan',
] as const;

export const SCAN_GIFT_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
    ar: {
        'A gift from Stash': 'هدية من Stash',
        "You've got 1 free scan": 'لديك مسح مجاني واحد',
        'Screenshot your bank app or snap a paper statement, and Stash logs the spending for you.': 'التقط لقطة شاشة لتطبيق بنكك أو صوّر كشف حساب ورقيًا، وسيسجّل Stash مصروفاتك عنك.',
        'Use my free scan': 'استخدم مسحي المجاني',
    },
    de: {
        'A gift from Stash': 'Ein Geschenk von Stash',
        "You've got 1 free scan": 'Du hast 1 kostenlosen Scan',
        'Screenshot your bank app or snap a paper statement, and Stash logs the spending for you.': 'Mach einen Screenshot deiner Bank-App oder fotografiere einen Kontoauszug auf Papier, und Stash erfasst die Ausgaben für dich.',
        'Use my free scan': 'Meinen Gratis-Scan nutzen',
    },
    es: {
        'A gift from Stash': 'Un regalo de Stash',
        "You've got 1 free scan": 'Tienes 1 escaneo gratis',
        'Screenshot your bank app or snap a paper statement, and Stash logs the spending for you.': 'Haz una captura de tu app del banco o fotografía un extracto en papel, y Stash registra los gastos por ti.',
        'Use my free scan': 'Usar mi escaneo gratis',
    },
    fr: {
        'A gift from Stash': 'Un cadeau de Stash',
        "You've got 1 free scan": 'Tu as 1 scan gratuit',
        'Screenshot your bank app or snap a paper statement, and Stash logs the spending for you.': "Fais une capture de ton appli bancaire ou prends en photo un relevé papier, et Stash enregistre tes dépenses à ta place.",
        'Use my free scan': 'Utiliser mon scan gratuit',
    },
    it: {
        'A gift from Stash': 'Un regalo da Stash',
        "You've got 1 free scan": 'Hai 1 scansione gratuita',
        'Screenshot your bank app or snap a paper statement, and Stash logs the spending for you.': "Fai uno screenshot dell'app della tua banca o fotografa un estratto conto cartaceo, e Stash registra le spese al posto tuo.",
        'Use my free scan': 'Usa la mia scansione gratuita',
    },
    nl: {
        'A gift from Stash': 'Een cadeau van Stash',
        "You've got 1 free scan": 'Je hebt 1 gratis scan',
        'Screenshot your bank app or snap a paper statement, and Stash logs the spending for you.': 'Maak een screenshot van je bankapp of fotografeer een papieren afschrift, en Stash legt je uitgaven voor je vast.',
        'Use my free scan': 'Mijn gratis scan gebruiken',
    },
    tr: {
        'A gift from Stash': "Stash'ten bir hediye",
        "You've got 1 free scan": '1 ücretsiz tarama hakkın var',
        'Screenshot your bank app or snap a paper statement, and Stash logs the spending for you.': "Banka uygulamanın ekran görüntüsünü al ya da kâğıt ekstrenin fotoğrafını çek, harcamaları Stash senin yerine kaydetsin.",
        'Use my free scan': 'Ücretsiz taramamı kullan',
    },
};
