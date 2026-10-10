// constants/i18n/storeBilledStrings.ts
//
// Copy for naming a store-billed subscription ("APPLE.COM/BILL" → which app?):
// components/SubscriptionEditSheet.tsx, the dashboard editor in
// components/SubscriptionCarousel.tsx, and the subscription rows in
// app/obligations.tsx. See lib/storeBilledSubscription.ts.
//
// English-source-keyed like every other module here (see autoStrings.ts for the
// merge order). {store} is a store name (Apple, Google Play, PayPal) substituted
// at the call site and kept verbatim. iCloud+ is a product name, never translated.

import type { LanguageCode } from './languages';

/** Every English source string this module translates. */
export const STORE_BILLED_UI_STRINGS = [
    'Which app is this?',
    '{store} charges for lots of apps. Name this one so you can spot paying twice.',
    'e.g., iCloud+',
    'Charged through {store}',
    'via {store}',
] as const;

export const STORE_BILLED_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
    ar: {
        'Which app is this?': 'ما هذا التطبيق؟',
        '{store} charges for lots of apps. Name this one so you can spot paying twice.': '{store} يحصّل رسوم تطبيقات كثيرة. سمِّ هذا الاشتراك لتكتشف إن كنت تدفع مرتين.',
        'e.g., iCloud+': 'مثلًا: iCloud+',
        'Charged through {store}': 'يُحصَّل عبر {store}',
        'via {store}': 'عبر {store}',
    },
    de: {
        'Which app is this?': 'Welche App ist das?',
        '{store} charges for lots of apps. Name this one so you can spot paying twice.': '{store} rechnet für viele Apps ab. Gib diesem Abo einen Namen, damit du doppelte Zahlungen erkennst.',
        'e.g., iCloud+': 'z. B. iCloud+',
        'Charged through {store}': 'Abgerechnet über {store}',
        'via {store}': 'über {store}',
    },
    fr: {
        'Which app is this?': 'Quelle app est-ce ?',
        '{store} charges for lots of apps. Name this one so you can spot paying twice.': '{store} facture de nombreuses apps. Nomme celle-ci pour repérer si tu paies deux fois.',
        'e.g., iCloud+': 'ex. iCloud+',
        'Charged through {store}': 'Facturé via {store}',
        'via {store}': 'via {store}',
    },
    es: {
        'Which app is this?': '¿Qué app es?',
        '{store} charges for lots of apps. Name this one so you can spot paying twice.': '{store} cobra por muchas apps. Ponle nombre a esta para ver si pagas dos veces.',
        'e.g., iCloud+': 'p. ej., iCloud+',
        'Charged through {store}': 'Cobrado a través de {store}',
        'via {store}': 'vía {store}',
    },
    it: {
        'Which app is this?': 'Che app è?',
        '{store} charges for lots of apps. Name this one so you can spot paying twice.': '{store} addebita molte app. Dai un nome a questa per accorgerti se paghi due volte.',
        'e.g., iCloud+': 'es. iCloud+',
        'Charged through {store}': 'Addebitato tramite {store}',
        'via {store}': 'tramite {store}',
    },
    nl: {
        'Which app is this?': 'Welke app is dit?',
        '{store} charges for lots of apps. Name this one so you can spot paying twice.': '{store} rekent voor veel apps af. Geef deze een naam, zodat je ziet of je dubbel betaalt.',
        'e.g., iCloud+': 'bijv. iCloud+',
        'Charged through {store}': 'Afgerekend via {store}',
        'via {store}': 'via {store}',
    },
    tr: {
        'Which app is this?': 'Bu hangi uygulama?',
        '{store} charges for lots of apps. Name this one so you can spot paying twice.': '{store} birçok uygulama için ücret alır. İki kez ödediğini fark etmek için buna bir ad ver.',
        'e.g., iCloud+': 'ör. iCloud+',
        'Charged through {store}': '{store} üzerinden tahsil edilir',
        'via {store}': '{store} üzerinden',
    },
};
