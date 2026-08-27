// constants/i18n/heroStrings.ts
//
// Safe-to-spend hero copy (components/BalanceHeader.tsx), English-source-keyed
// like the other per-feature modules and merged last in autoStrings.ts. Added
// 2026-08-27 with the "one number" hero redesign — the ring's "of £X/day"
// caption became a plain-language line.

import type { LanguageCode } from './languages';

export const HERO_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
  ar: {
    'left today · resets at midnight': 'المتبقي اليوم · يتجدد عند منتصف الليل',
  },
  de: {
    'left today · resets at midnight': 'heute übrig · ab Mitternacht neu',
  },
  fr: {
    'left today · resets at midnight': "restant aujourd'hui · remis à zéro à minuit",
  },
  es: {
    'left today · resets at midnight': 'disponible hoy · se reinicia a medianoche',
  },
  it: {
    'left today · resets at midnight': 'rimasti oggi · si azzera a mezzanotte',
  },
  nl: {
    'left today · resets at midnight': 'over vandaag · reset om middernacht',
  },
  tr: {
    'left today · resets at midnight': 'bugün kaldı · gece yarısı sıfırlanır',
  },
};
