// constants/i18n/referralStrings.ts
//
// Referral loop copy added with option A (2026-09-17): the referee's 14 days
// land at sign-up, the referrer's once the referee logs their first expense.
// app/profile/referrals.tsx, components/referral/ReferralGrantedModal.tsx and
// the split-bill InvitesBanner templates.
//
// English-source-keyed like every other module here (see autoStrings.ts for
// the merge order). Placeholder tokens ({count}, {name}, {bill}) stay verbatim
// in every language and are filled at the call site. "Pro" is never translated.

import type { LanguageCode } from './languages';

export const REFERRAL_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
  ar: {
    'Your friend gets 14 days of Pro when they join. You get yours once they log their first expense.':
      'يحصل صديقك على 14 يومًا من Pro عند انضمامه. وتحصل أنت على أيامك بمجرد تسجيله أول مصروف.',
    'Your friend gets their Pro days once you log your first expense.':
      'يحصل صديقك على أيام Pro الخاصة به بمجرد تسجيلك أول مصروف.',
    '{count} new split bills': '{count} فواتير مقسّمة جديدة',
    '{name} wants to split a bill': '{name} يريد تقسيم فاتورة',
    'Open the Split Bill list to review.': 'افتح قائمة تقسيم الفواتير للمراجعة.',
    '"{bill}" — tap to view.': '"{bill}" — اضغط للعرض.',
  },
  de: {
    'Your friend gets 14 days of Pro when they join. You get yours once they log their first expense.':
      'Dein Freund bekommt 14 Tage Pro, sobald er beitritt. Du bekommst deine, sobald er seine erste Ausgabe erfasst.',
    'Your friend gets their Pro days once you log your first expense.':
      'Dein Freund bekommt seine Pro-Tage, sobald du deine erste Ausgabe erfasst.',
    '{count} new split bills': '{count} neue geteilte Rechnungen',
    '{name} wants to split a bill': '{name} möchte eine Rechnung teilen',
    'Open the Split Bill list to review.': 'Öffne die Liste der geteilten Rechnungen zum Prüfen.',
    '"{bill}" — tap to view.': '„{bill}“ — tippen zum Ansehen.',
  },
  fr: {
    'Your friend gets 14 days of Pro when they join. You get yours once they log their first expense.':
      'Votre ami reçoit 14 jours de Pro dès son inscription. Vous recevez les vôtres dès qu’il enregistre sa première dépense.',
    'Your friend gets their Pro days once you log your first expense.':
      'Votre ami recevra ses jours Pro dès que vous enregistrerez votre première dépense.',
    '{count} new split bills': '{count} nouvelles notes partagées',
    '{name} wants to split a bill': '{name} veut partager une note',
    'Open the Split Bill list to review.': 'Ouvrez la liste des notes partagées pour vérifier.',
    '"{bill}" — tap to view.': '« {bill} » — appuyez pour voir.',
  },
  es: {
    'Your friend gets 14 days of Pro when they join. You get yours once they log their first expense.':
      'Tu amigo recibe 14 días de Pro al unirse. Tú recibes los tuyos cuando registre su primer gasto.',
    'Your friend gets their Pro days once you log your first expense.':
      'Tu amigo recibirá sus días de Pro cuando registres tu primer gasto.',
    '{count} new split bills': '{count} cuentas divididas nuevas',
    '{name} wants to split a bill': '{name} quiere dividir una cuenta',
    'Open the Split Bill list to review.': 'Abre la lista de cuentas divididas para revisar.',
    '"{bill}" — tap to view.': '"{bill}" — toca para ver.',
  },
  it: {
    'Your friend gets 14 days of Pro when they join. You get yours once they log their first expense.':
      'Il tuo amico riceve 14 giorni di Pro quando si iscrive. Tu ricevi i tuoi quando registra la sua prima spesa.',
    'Your friend gets their Pro days once you log your first expense.':
      'Il tuo amico riceverà i suoi giorni Pro quando registrerai la tua prima spesa.',
    '{count} new split bills': '{count} nuovi conti divisi',
    '{name} wants to split a bill': '{name} vuole dividere un conto',
    'Open the Split Bill list to review.': 'Apri l’elenco dei conti divisi per controllare.',
    '"{bill}" — tap to view.': '"{bill}" — tocca per vedere.',
  },
  nl: {
    'Your friend gets 14 days of Pro when they join. You get yours once they log their first expense.':
      'Je vriend krijgt 14 dagen Pro zodra hij meedoet. Jij krijgt de jouwe zodra hij zijn eerste uitgave vastlegt.',
    'Your friend gets their Pro days once you log your first expense.':
      'Je vriend krijgt zijn Pro-dagen zodra jij je eerste uitgave vastlegt.',
    '{count} new split bills': '{count} nieuwe gedeelde rekeningen',
    '{name} wants to split a bill': '{name} wil een rekening delen',
    'Open the Split Bill list to review.': 'Open de lijst met gedeelde rekeningen om te bekijken.',
    '"{bill}" — tap to view.': '"{bill}" — tik om te bekijken.',
  },
  tr: {
    'Your friend gets 14 days of Pro when they join. You get yours once they log their first expense.':
      'Arkadaşın katıldığında 14 gün Pro alır. Sen ise o ilk harcamasını kaydettiğinde alırsın.',
    'Your friend gets their Pro days once you log your first expense.':
      'Sen ilk harcamanı kaydettiğinde arkadaşın Pro günlerini alır.',
    '{count} new split bills': '{count} yeni bölüşülen hesap',
    '{name} wants to split a bill': '{name} bir hesabı bölüşmek istiyor',
    'Open the Split Bill list to review.': 'İncelemek için Hesap Bölüşme listesini aç.',
    '"{bill}" — tap to view.': '"{bill}" — görmek için dokun.',
  },
};
