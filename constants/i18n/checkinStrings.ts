// constants/i18n/checkinStrings.ts
//
// Atlas Check-ins card copy (components/AtlasCheckinCard.tsx), English-source-keyed
// like bulkStrings/supplementalStrings/summerStrings. Merged last in autoStrings.ts.
//
// NOTE: "every week" / "every other week" / "every month" / "/mo" /
// "Discuss with Atlas" / "Dismiss check-in" are translated FRAGMENT-BY-FRAGMENT
// via explicit translateUiString() calls in AtlasCheckinCard.tsx (composed
// dynamic strings and accessibility labels never hit <Text>'s exact-match
// auto-translate), so every entry below is live.

import type { LanguageCode } from './languages';

export const CHECKIN_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
  ar: {
    "/mo": "/شهر",
    "Discuss with Atlas": "ناقشه مع Atlas",
    "Atlas check-ins": "مراجعات Atlas",
    "Dismiss check-in": "تجاهل المراجعة",
    "every week": "كل أسبوع",
    "every other week": "كل أسبوعين",
    "every month": "كل شهر",
  },
  de: {
    "/mo": "/Mon.",
    "Discuss with Atlas": "Mit Atlas besprechen",
    "Atlas check-ins": "Atlas-Check-ins",
    "Dismiss check-in": "Check-in verwerfen",
    "every week": "jede Woche",
    "every other week": "alle zwei Wochen",
    "every month": "jeden Monat",
  },
  fr: {
    "/mo": "/mois",
    "Discuss with Atlas": "En parler avec Atlas",
    "Atlas check-ins": "Points Atlas",
    "Dismiss check-in": "Ignorer ce point",
    "every week": "chaque semaine",
    "every other week": "toutes les deux semaines",
    "every month": "chaque mois",
  },
  es: {
    "/mo": "/mes",
    "Discuss with Atlas": "Coméntalo con Atlas",
    "Atlas check-ins": "Repasos de Atlas",
    "Dismiss check-in": "Descartar repaso",
    "every week": "cada semana",
    "every other week": "cada dos semanas",
    "every month": "cada mes",
  },
  it: {
    "/mo": "/mese",
    "Discuss with Atlas": "Parlane con Atlas",
    "Atlas check-ins": "Check-in di Atlas",
    "Dismiss check-in": "Ignora check-in",
    "every week": "ogni settimana",
    "every other week": "ogni due settimane",
    "every month": "ogni mese",
  },
  nl: {
    "/mo": "/mnd",
    "Discuss with Atlas": "Bespreek met Atlas",
    "Atlas check-ins": "Atlas-check-ins",
    "Dismiss check-in": "Check-in negeren",
    "every week": "elke week",
    "every other week": "om de week",
    "every month": "elke maand",
  },
  tr: {
    "/mo": "/ay",
    "Discuss with Atlas": "Atlas ile konuş",
    "Atlas check-ins": "Atlas değerlendirmeleri",
    "Dismiss check-in": "Değerlendirmeyi yoksay",
    "every week": "her hafta",
    "every other week": "iki haftada bir",
    "every month": "her ay",
  },
};
