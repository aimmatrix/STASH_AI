// constants/i18n/billsLineStrings.ts
//
// The bills line under the daily safe-to-spend ring ("£700 for bills ›") and the
// bills sheet it opens (components/BillsSheet.tsx)
// (docs/design/bills-reserve-buffer/BUILD-PLAN.md). English-source-keyed like the
// other per-feature modules and merged in autoStrings.ts. ONLY new sources live
// here: 'Why this number', 'Close' and 'Review bills' are already
// translated elsewhere and are not redeclared. Bill words follow those tables
// (Rechnungen, factures, recibos, bollette, rekeningen, faturalar).
// Every language is informal (tu / du / tú / jij / sen); Arabic is singular.

import type { LanguageCode } from './languages';

/** Every source this module adds — the wiring test asserts each resolves in every language. */
export const BILLS_LINE_UI_STRINGS: readonly string[] = [
  '{amount} for bills',
  'Reserved for bills',
  'Bills due in the next {days} days',
  'Bills due today',
  'A bill',
  'Counted in your plan. The money stays in your account.',
];

export const BILLS_LINE_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
  ar: {
    '{amount} for bills': '{amount} للفواتير',
    'Reserved for bills': 'محجوز للفواتير',
    'Bills due in the next {days} days': 'فواتير مستحقة خلال الأيام الـ{days} القادمة',
    'Bills due today': 'فواتير مستحقة اليوم',
    'A bill': 'فاتورة',
    'Counted in your plan. The money stays in your account.': 'محسوبة في خطتك. يبقى المال في حسابك.',
  },
  de: {
    '{amount} for bills': '{amount} für Rechnungen',
    'Reserved for bills': 'Für Rechnungen eingeplant',
    'Bills due in the next {days} days': 'Rechnungen fällig in den nächsten {days} Tagen',
    'Bills due today': 'Heute fällige Rechnungen',
    'A bill': 'Eine Rechnung',
    'Counted in your plan. The money stays in your account.': 'In deinem Plan berücksichtigt. Das Geld bleibt auf deinem Konto.',
  },
  fr: {
    '{amount} for bills': '{amount} pour les factures',
    'Reserved for bills': 'Réservé aux factures',
    'Bills due in the next {days} days': 'Factures à payer dans les {days} prochains jours',
    'Bills due today': "Factures à payer aujourd'hui",
    'A bill': 'Une facture',
    'Counted in your plan. The money stays in your account.': "Pris en compte dans ton plan. L'argent reste sur ton compte.",
  },
  es: {
    '{amount} for bills': '{amount} para recibos',
    'Reserved for bills': 'Reservado para recibos',
    'Bills due in the next {days} days': 'Recibos que vencen en los próximos {days} días',
    'Bills due today': 'Recibos que vencen hoy',
    'A bill': 'Un recibo',
    'Counted in your plan. The money stays in your account.': 'Incluido en tu plan. El dinero se queda en tu cuenta.',
  },
  it: {
    '{amount} for bills': '{amount} per le bollette',
    'Reserved for bills': 'Riservato alle bollette',
    'Bills due in the next {days} days': 'Bollette in scadenza nei prossimi {days} giorni',
    'Bills due today': 'Bollette in scadenza oggi',
    'A bill': 'Una bolletta',
    'Counted in your plan. The money stays in your account.': 'Incluso nel tuo piano. I soldi restano sul tuo conto.',
  },
  nl: {
    '{amount} for bills': '{amount} voor rekeningen',
    'Reserved for bills': 'Gereserveerd voor rekeningen',
    'Bills due in the next {days} days': 'Rekeningen die de komende {days} dagen vervallen',
    'Bills due today': 'Rekeningen die vandaag vervallen',
    'A bill': 'Een rekening',
    'Counted in your plan. The money stays in your account.': 'Meegeteld in je plan. Het geld blijft op je rekening.',
  },
  tr: {
    '{amount} for bills': 'Faturalar için {amount}',
    'Reserved for bills': 'Faturalar için ayrıldı',
    'Bills due in the next {days} days': 'Önümüzdeki {days} gün içinde ödenecek faturalar',
    'Bills due today': 'Bugün ödenecek faturalar',
    'A bill': 'Bir fatura',
    'Counted in your plan. The money stays in your account.': 'Planında hesaba katıldı. Para hesabında kalır.',
  },
};
