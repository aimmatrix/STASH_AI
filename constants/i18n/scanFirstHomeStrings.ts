// constants/i18n/scanFirstHomeStrings.ts
//
// Home's scan-first card for an account with no spending yet
// (components/plan/ScanFirstCard.tsx, lib/scanFirstHome.ts; organic-growth stream F,
// 2 Nov 2026). English-source-keyed like the other per-feature modules and merged in
// autoStrings.ts. ONLY new sources live here: 'Hide this card' and the free-scans-left
// lines are already translated elsewhere and are not redeclared. Every language is
// informal (tu / du / tú / jij / sen); Arabic is singular. Stash is never translated.

import type { LanguageCode } from './languages';

/** Every source this module adds: the card test asserts each resolves in every language. */
export const SCAN_FIRST_HOME_UI_STRINGS: readonly string[] = [
    'Add your spending in one go',
    "Screenshot your bank app's list of payments. Stash reads them and updates what you can spend.",
    'Scan a bank screenshot',
    'Add one manually',
];

export const SCAN_FIRST_HOME_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
    ar: {
        'Add your spending in one go': 'أضف مصروفاتك دفعة واحدة',
        "Screenshot your bank app's list of payments. Stash reads them and updates what you can spend.": 'التقط لقطة شاشة لقائمة المدفوعات في تطبيق البنك. يقرؤها Stash ويحدّث ما يمكنك إنفاقه.',
        'Scan a bank screenshot': 'امسح لقطة شاشة من البنك',
        'Add one manually': 'أضف واحدة يدويًا',
    },
    de: {
        'Add your spending in one go': 'Trag deine Ausgaben auf einmal ein',
        "Screenshot your bank app's list of payments. Stash reads them and updates what you can spend.": 'Mach einen Screenshot der Zahlungsliste deiner Banking-App. Stash liest sie aus und aktualisiert, was du ausgeben kannst.',
        'Scan a bank screenshot': 'Bank-Screenshot scannen',
        'Add one manually': 'Eine selbst eintragen',
    },
    es: {
        'Add your spending in one go': 'Añade tus gastos de una vez',
        "Screenshot your bank app's list of payments. Stash reads them and updates what you can spend.": 'Haz una captura de la lista de pagos de tu app del banco. Stash la lee y actualiza lo que puedes gastar.',
        'Scan a bank screenshot': 'Escanear una captura del banco',
        'Add one manually': 'Añadir uno a mano',
    },
    fr: {
        'Add your spending in one go': 'Ajoute tes dépenses en une fois',
        "Screenshot your bank app's list of payments. Stash reads them and updates what you can spend.": 'Fais une capture de la liste des paiements de ton appli bancaire. Stash la lit et met à jour ce que tu peux dépenser.',
        'Scan a bank screenshot': 'Scanner une capture bancaire',
        'Add one manually': 'En ajouter une à la main',
    },
    it: {
        'Add your spending in one go': 'Aggiungi le tue spese in una volta',
        "Screenshot your bank app's list of payments. Stash reads them and updates what you can spend.": "Fai uno screenshot dell'elenco dei pagamenti nell'app della tua banca. Stash lo legge e aggiorna quanto puoi spendere.",
        'Scan a bank screenshot': 'Scansiona uno screenshot della banca',
        'Add one manually': 'Aggiungine una a mano',
    },
    nl: {
        'Add your spending in one go': 'Voeg je uitgaven in één keer toe',
        "Screenshot your bank app's list of payments. Stash reads them and updates what you can spend.": 'Maak een screenshot van de betalingslijst in je bank-app. Stash leest die en werkt bij wat je kunt uitgeven.',
        'Scan a bank screenshot': 'Scan een bank-screenshot',
        'Add one manually': 'Voeg er zelf een toe',
    },
    tr: {
        'Add your spending in one go': 'Harcamalarını tek seferde ekle',
        "Screenshot your bank app's list of payments. Stash reads them and updates what you can spend.": 'Banka uygulamandaki ödeme listesinin ekran görüntüsünü al. Stash onu okur ve harcayabileceğin tutarı günceller.',
        'Scan a bank screenshot': 'Banka ekran görüntüsü tara',
        'Add one manually': 'Elle bir tane ekle',
    },
};
