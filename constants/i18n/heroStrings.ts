// constants/i18n/heroStrings.ts
//
// Safe-to-spend hero copy (components/BalanceHeader.tsx), English-source-keyed
// like the other per-feature modules and merged last in autoStrings.ts. Added
// 2026-08-27 with the "one number" hero redesign — the ring's "of £X/day"
// caption became a plain-language line. 2026-09-06: wallet-card rows
// ('Total, incl. savings & debt', 'Locked in Pots') joined the module.

import type { LanguageCode } from './languages';

export const HERO_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
  ar: {
    'Total, incl. savings & debt': "الإجمالي، شاملاً المدخرات والديون",
    'Locked in Pots': "مقفول في المحافظ",
    '{amount} set aside today for {goal}': "تم تخصيص {amount} اليوم لـ {goal}",
    '{amount} set aside today for your goals': "تم تخصيص {amount} اليوم لأهدافك",
    'left today · resets at midnight': 'المتبقي اليوم · يتجدد عند منتصف الليل',
  },
  de: {
    'Total, incl. savings & debt': "Gesamt, inkl. Ersparnisse & Schulden",
    'Locked in Pots': "In Töpfen gesperrt",
    '{amount} set aside today for {goal}': "{amount} heute für {goal} zurückgelegt",
    '{amount} set aside today for your goals': "{amount} heute für deine Ziele zurückgelegt",
    'left today · resets at midnight': 'heute übrig · ab Mitternacht neu',
  },
  fr: {
    'Total, incl. savings & debt': "Total, épargne & dettes incl.",
    'Locked in Pots': "Verrouillé dans les pots",
    '{amount} set aside today for {goal}': "{amount} mis de côté aujourd'hui pour {goal}",
    '{amount} set aside today for your goals': "{amount} mis de côté aujourd'hui pour tes objectifs",
    'left today · resets at midnight': "restant aujourd'hui · remis à zéro à minuit",
  },
  es: {
    'Total, incl. savings & debt': "Total, incl. ahorros y deudas",
    'Locked in Pots': "Guardado en alcancías",
    '{amount} set aside today for {goal}': "{amount} apartado hoy para {goal}",
    '{amount} set aside today for your goals': "{amount} apartado hoy para tus objetivos",
    'left today · resets at midnight': 'disponible hoy · se reinicia a medianoche',
  },
  it: {
    'Total, incl. savings & debt': "Totale, incl. risparmi e debiti",
    'Locked in Pots': "Bloccato nei pot",
    '{amount} set aside today for {goal}': "{amount} messi da parte oggi per {goal}",
    '{amount} set aside today for your goals': "{amount} messi da parte oggi per i tuoi obiettivi",
    'left today · resets at midnight': 'rimasti oggi · si azzera a mezzanotte',
  },
  nl: {
    'Total, incl. savings & debt': "Totaal, incl. spaargeld & schulden",
    'Locked in Pots': "Vergrendeld in potten",
    '{amount} set aside today for {goal}': "{amount} vandaag opzijgezet voor {goal}",
    '{amount} set aside today for your goals': "{amount} vandaag opzijgezet voor je doelen",
    'left today · resets at midnight': 'over vandaag · reset om middernacht',
  },
  tr: {
    'Total, incl. savings & debt': "Toplam, birikim ve borç dahil",
    'Locked in Pots': "Tasalarda kilitli",
    '{amount} set aside today for {goal}': "Bugün {goal} için {amount} ayrıldı",
    '{amount} set aside today for your goals': "Bugün hedeflerin için {amount} ayrıldı",
    'left today · resets at midnight': 'bugün kaldı · gece yarısı sıfırlanır',
  },
};
