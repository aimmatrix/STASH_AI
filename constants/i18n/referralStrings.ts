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
    'Your friend gets a free week of Pro to try when they join. You get your Pro days once they log their first expense.':
      'يحصل صديقك على أسبوع مجاني من Pro ليجرّبه عند انضمامه. وتحصل أنت على أيام Pro الخاصة بك بمجرد تسجيله أول مصروف.',
    'Your friend gets their Pro days once you log your first expense.':
      'يحصل صديقك على أيام Pro الخاصة به بمجرد تسجيلك أول مصروف.',
    '{count} new split bills': '{count} فواتير مقسّمة جديدة',
    '{name} wants to split a bill': '{name} يريد تقسيم فاتورة',
    'Open the Split Bill list to review.': 'افتح قائمة تقسيم الفواتير للمراجعة.',
    '"{bill}" — tap to view.': '"{bill}" — اضغط للعرض.',
    'Your friend sent you a free week of Pro 🎁': 'صديقك أرسل لك أسبوعًا مجانيًا من Pro 🎁',
    "Start your {days}-day free trial. You won't be charged until it ends, and you can cancel any time before then.":
      'ابدأ تجربتك المجانية لمدة {days} يومًا. لن يتم تحصيل أي رسوم منك حتى تنتهي، ويمكنك الإلغاء في أي وقت قبل ذلك.',
    'Start my free week': 'ابدأ أسبوعي المجاني',
  },
  de: {
    'Your friend gets a free week of Pro to try when they join. You get your Pro days once they log their first expense.':
      'Dein Freund bekommt eine kostenlose Woche Pro zum Ausprobieren, sobald er beitritt. Du bekommst deine Pro-Tage, sobald er seine erste Ausgabe erfasst.',
    'Your friend gets their Pro days once you log your first expense.':
      'Dein Freund bekommt seine Pro-Tage, sobald du deine erste Ausgabe erfasst.',
    '{count} new split bills': '{count} neue geteilte Rechnungen',
    '{name} wants to split a bill': '{name} möchte eine Rechnung teilen',
    'Open the Split Bill list to review.': 'Öffne die Liste der geteilten Rechnungen zum Prüfen.',
    '"{bill}" — tap to view.': '„{bill}“ — tippen zum Ansehen.',
    'Your friend sent you a free week of Pro 🎁': 'Dein Freund hat dir eine kostenlose Woche Pro geschickt 🎁',
    "Start your {days}-day free trial. You won't be charged until it ends, and you can cancel any time before then.":
      'Starte deine {days}-tägige kostenlose Testphase. Du wirst erst berechnet, wenn sie endet, und kannst jederzeit vorher kündigen.',
    'Start my free week': 'Meine kostenlose Woche starten',
  },
  fr: {
    'Your friend gets a free week of Pro to try when they join. You get your Pro days once they log their first expense.':
      'Ton ami reçoit une semaine gratuite de Pro à essayer dès son inscription. Tu reçois tes jours de Pro dès qu’il enregistre sa première dépense.',
    'Your friend gets their Pro days once you log your first expense.':
      'Ton ami recevra ses jours Pro dès que tu enregistreras ta première dépense.',
    '{count} new split bills': '{count} nouvelles notes partagées',
    '{name} wants to split a bill': '{name} veut partager une note',
    'Open the Split Bill list to review.': 'Ouvre la liste des notes partagées pour vérifier.',
    '"{bill}" — tap to view.': '« {bill} » — appuie pour voir.',
    'Your friend sent you a free week of Pro 🎁': 'Ton ami t’a envoyé une semaine gratuite de Pro 🎁',
    "Start your {days}-day free trial. You won't be charged until it ends, and you can cancel any time before then.":
      'Commence ton essai gratuit de {days} jours. Tu ne seras débité qu’à la fin, et tu peux annuler à tout moment avant.',
    'Start my free week': 'Démarrer ma semaine gratuite',
  },
  es: {
    'Your friend gets a free week of Pro to try when they join. You get your Pro days once they log their first expense.':
      'Tu amigo recibe una semana gratis de Pro para probarlo al unirse. Tú recibes tus días de Pro cuando registre su primer gasto.',
    'Your friend gets their Pro days once you log your first expense.':
      'Tu amigo recibirá sus días de Pro cuando registres tu primer gasto.',
    '{count} new split bills': '{count} cuentas divididas nuevas',
    '{name} wants to split a bill': '{name} quiere dividir una cuenta',
    'Open the Split Bill list to review.': 'Abre la lista de cuentas divididas para revisar.',
    '"{bill}" — tap to view.': '"{bill}" — toca para ver.',
    'Your friend sent you a free week of Pro 🎁': 'Tu amigo te ha enviado una semana gratis de Pro 🎁',
    "Start your {days}-day free trial. You won't be charged until it ends, and you can cancel any time before then.":
      'Empieza tu prueba gratuita de {days} días. No se te cobrará hasta que termine, y puedes cancelar en cualquier momento antes de eso.',
    'Start my free week': 'Empezar mi semana gratis',
  },
  it: {
    'Your friend gets a free week of Pro to try when they join. You get your Pro days once they log their first expense.':
      'Il tuo amico riceve una settimana gratuita di Pro da provare quando si iscrive. Tu ricevi i tuoi giorni di Pro quando registra la sua prima spesa.',
    'Your friend gets their Pro days once you log your first expense.':
      'Il tuo amico riceverà i suoi giorni Pro quando registrerai la tua prima spesa.',
    '{count} new split bills': '{count} nuovi conti divisi',
    '{name} wants to split a bill': '{name} vuole dividere un conto',
    'Open the Split Bill list to review.': 'Apri l’elenco dei conti divisi per controllare.',
    '"{bill}" — tap to view.': '"{bill}" — tocca per vedere.',
    'Your friend sent you a free week of Pro 🎁': 'Il tuo amico ti ha inviato una settimana gratuita di Pro 🎁',
    "Start your {days}-day free trial. You won't be charged until it ends, and you can cancel any time before then.":
      'Inizia la tua prova gratuita di {days} giorni. Non ti verrà addebitato nulla finché non finisce, e puoi annullare in qualsiasi momento prima.',
    'Start my free week': 'Inizia la mia settimana gratuita',
  },
  nl: {
    'Your friend gets a free week of Pro to try when they join. You get your Pro days once they log their first expense.':
      'Je vriend krijgt een gratis week Pro om te proberen zodra hij meedoet. Jij krijgt je Pro-dagen zodra hij zijn eerste uitgave vastlegt.',
    'Your friend gets their Pro days once you log your first expense.':
      'Je vriend krijgt zijn Pro-dagen zodra jij je eerste uitgave vastlegt.',
    '{count} new split bills': '{count} nieuwe gedeelde rekeningen',
    '{name} wants to split a bill': '{name} wil een rekening delen',
    'Open the Split Bill list to review.': 'Open de lijst met gedeelde rekeningen om te bekijken.',
    '"{bill}" — tap to view.': '"{bill}" — tik om te bekijken.',
    'Your friend sent you a free week of Pro 🎁': 'Je vriend heeft je een gratis week Pro gestuurd 🎁',
    "Start your {days}-day free trial. You won't be charged until it ends, and you can cancel any time before then.":
      'Start je gratis proefperiode van {days} dagen. Je wordt pas in rekening gebracht als deze afloopt, en je kunt op elk moment daarvoor opzeggen.',
    'Start my free week': 'Start mijn gratis week',
  },
  tr: {
    'Your friend gets a free week of Pro to try when they join. You get your Pro days once they log their first expense.':
      'Arkadaşın katıldığında bir hafta ücretsiz Pro deneme hakkı kazanır. Sen ise o ilk harcamasını kaydettiğinde Pro günlerini alırsın.',
    'Your friend gets their Pro days once you log your first expense.':
      'Sen ilk harcamanı kaydettiğinde arkadaşın Pro günlerini alır.',
    '{count} new split bills': '{count} yeni bölüşülen hesap',
    '{name} wants to split a bill': '{name} bir hesabı bölüşmek istiyor',
    'Open the Split Bill list to review.': 'İncelemek için Hesap Bölüşme listesini aç.',
    '"{bill}" — tap to view.': '"{bill}" — görmek için dokun.',
    'Your friend sent you a free week of Pro 🎁': 'Arkadaşın sana bir hafta ücretsiz Pro gönderdi 🎁',
    "Start your {days}-day free trial. You won't be charged until it ends, and you can cancel any time before then.":
      '{days} günlük ücretsiz denemeni başlat. Süre bitene kadar ücret alınmaz, bitmeden istediğin an iptal edebilirsin.',
    'Start my free week': 'Ücretsiz haftamı başlat',
  },
};
