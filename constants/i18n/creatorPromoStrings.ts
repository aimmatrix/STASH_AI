// constants/i18n/creatorPromoStrings.ts
//
// Creator promo program copy: components/CreatorPromoCard.tsx,
// app/profile/creator-offer.tsx, the Profile "Creator offer" row, the save-plan
// footer button, and every message lib/creatorPromo.ts can surface.
//
// English-source-keyed like every other module here (see autoStrings.ts for the
// merge order). Placeholder tokens ({creator}, {code}, {date}, {price},
// {period}) stay verbatim in every language; they are filled via tf() at the
// call site. Brand names (Stash, Pro, App Store, Google Play) are never
// translated. "One month" is the promise; no translation may say two weeks.

import type { LanguageCode } from './languages';

/** Every English source string the creator promo UI can render. */
export const CREATOR_PROMO_UI_STRINGS = [
  // CreatorPromoCard
  'Your creator offer has ended',
  'Your creator offer is confirmed',
  'Have a creator code?',
  'Get one month of Stash Pro free with an eligible subscription. Review the renewal price before starting your trial.',
  'One month of Stash Pro, free. This gift ends automatically with no charge.',
  'From {creator} · {code}',
  'Your free month ends {date}.',
  'Offer access ends {date}.',
  'Your subscription renews at the price confirmed in the store unless cancelled. Manage or cancel it in your store subscription settings.',
  'Keeping Pro afterward is your choice. Any existing subscription keeps its own terms.',
  'Creator code (optional)',
  'Available to eligible new subscribers. Your store checks eligibility. Entering a code alone does not start a subscription.',
  '1 month free, then {price} per {period}. Renews automatically until cancelled. Cancel in your store subscription settings before the trial ends to avoid a charge.',
  'Waiting for your store to confirm the offer. Confirmation can take a moment.',
  'Checking your offer…',
  'Start your free month',
  'Redeem gift in App Store',
  'Check creator code',
  'Check redemption',
  'Refresh offer terms',
  "We'll keep this code with your plan while you create your account.",
  'Continue without this offer',
  // app/profile/creator-offer.tsx + Profile row + SavePlanScreen footer
  'Your creator offer',
  'Finish a redemption or check when your free access ends.',
  'Creator offer',
  'Redeem or skip your creator offer',
  // lib/creatorPromo.ts statuses and errors
  'Update Stash to review this subscription offer.',
  'Check the code from your creator and try again.',
  'This creator code is not active right now.',
  'This creator code has reached its redemption limit.',
  'Too many attempts. Please try again in 15 minutes.',
  'Creator offers are available during your first 30 days with Stash.',
  'You already have paid or unlimited Pro access. This offer does not change your billing.',
  'Another creator offer is already linked to this account. Open Creator offer in your profile to finish it.',
  'This code is not available on your device yet.',
  'Sign in to redeem your creator code.',
  'Your account is still being set up. Please try again shortly.',
  'Could not redeem your creator offer. Please try again.',
  'Please check your connection and try again.',
  'Could not check your creator offer. Please try again.',
  'Could not confirm the offer end date. Please try again.',
  'Redeem this offer in the installed Stash app.',
  'Your account is still connecting. Please try again.',
  'Please sign in again.',
  'Could not redeem your code. Please try again.',
  'This trial is not configured yet.',
  'This subscription is unavailable in your store.',
  'This free month is not available for your Google Play account. No purchase was started.',
  'Subscription terms are unavailable. Please try again later.',
  'Subscription terms changed. Check your code again to review them.',
  'Check your creator code first.',
  'This offer is unavailable on your device.',
  'Please try again.',
  // Renewal period labels ({period} in the disclosure)
  'week',
  'month',
  '2 months',
  '3 months',
  '6 months',
  'year',
] as const;

export const CREATOR_PROMO_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
  ar: {
    'Your creator offer has ended': 'انتهى عرض منشئ المحتوى الخاص بك',
    'Your creator offer is confirmed': 'تم تأكيد عرض منشئ المحتوى الخاص بك',
    'Have a creator code?': 'هل لديك رمز منشئ محتوى؟',
    'Get one month of Stash Pro free with an eligible subscription. Review the renewal price before starting your trial.':
      'احصل على شهر واحد مجانًا من Stash Pro مع اشتراك مؤهل. راجع سعر التجديد قبل بدء الفترة التجريبية.',
    'One month of Stash Pro, free. This gift ends automatically with no charge.':
      'شهر واحد من Stash Pro، مجانًا. تنتهي هذه الهدية تلقائيًا دون أي رسوم.',
    'From {creator} · {code}': 'من {creator} · {code}',
    'Your free month ends {date}.': 'ينتهي شهرك المجاني في {date}.',
    'Offer access ends {date}.': 'ينتهي الوصول إلى العرض في {date}.',
    'Your subscription renews at the price confirmed in the store unless cancelled. Manage or cancel it in your store subscription settings.':
      'يتجدد اشتراكك بالسعر المؤكد في المتجر ما لم يتم إلغاؤه. يمكنك إدارته أو إلغاؤه من إعدادات الاشتراك في متجرك.',
    'Keeping Pro afterward is your choice. Any existing subscription keeps its own terms.':
      'الاستمرار في Pro بعد ذلك هو خيارك. يحتفظ أي اشتراك حالي بشروطه الخاصة.',
    'Creator code (optional)': 'رمز منشئ المحتوى (اختياري)',
    'Available to eligible new subscribers. Your store checks eligibility. Entering a code alone does not start a subscription.':
      'متاح للمشتركين الجدد المؤهلين. يتحقق متجرك من الأهلية. إدخال الرمز وحده لا يبدأ اشتراكًا.',
    '1 month free, then {price} per {period}. Renews automatically until cancelled. Cancel in your store subscription settings before the trial ends to avoid a charge.':
      'شهر واحد مجانًا، ثم {price} لكل {period}. يتجدد تلقائيًا حتى الإلغاء. ألغِ من إعدادات الاشتراك في متجرك قبل انتهاء الفترة التجريبية لتجنب أي رسوم.',
    'Waiting for your store to confirm the offer. Confirmation can take a moment.':
      'في انتظار تأكيد المتجر للعرض. قد يستغرق التأكيد بعض الوقت.',
    'Checking your offer…': 'جارٍ التحقق من عرضك…',
    'Start your free month': 'ابدأ شهرك المجاني',
    'Redeem gift in App Store': 'استرد الهدية في App Store',
    'Check creator code': 'تحقق من رمز منشئ المحتوى',
    'Check redemption': 'تحقق من الاسترداد',
    'Refresh offer terms': 'تحديث شروط العرض',
    "We'll keep this code with your plan while you create your account.":
      'سنحتفظ بهذا الرمز مع خطتك أثناء إنشاء حسابك.',
    'Continue without this offer': 'المتابعة بدون هذا العرض',
    'Your creator offer': 'عرض منشئ المحتوى الخاص بك',
    'Finish a redemption or check when your free access ends.':
      'أكمل عملية الاسترداد أو تحقق من موعد انتهاء وصولك المجاني.',
    'Creator offer': 'عرض منشئ المحتوى',
    'Redeem or skip your creator offer': 'استرد عرض منشئ المحتوى الخاص بك أو تخطَّه',
    'Update Stash to review this subscription offer.': 'قم بتحديث Stash لمراجعة عرض الاشتراك هذا.',
    'Check the code from your creator and try again.':
      'تحقق من الرمز الذي حصلت عليه من منشئ المحتوى وحاول مرة أخرى.',
    'This creator code is not active right now.': 'هذا الرمز غير نشط حاليًا.',
    'This creator code has reached its redemption limit.': 'وصل هذا الرمز إلى حد الاسترداد الخاص به.',
    'Too many attempts. Please try again in 15 minutes.':
      'عدد كبير جدًا من المحاولات. يرجى المحاولة مرة أخرى خلال 15 دقيقة.',
    'Creator offers are available during your first 30 days with Stash.':
      'تتوفر عروض منشئي المحتوى خلال أول 30 يومًا لك مع Stash.',
    'You already have paid or unlimited Pro access. This offer does not change your billing.':
      'لديك بالفعل وصول مدفوع أو غير محدود إلى Pro. لا يغيّر هذا العرض فوترتك.',
    'Another creator offer is already linked to this account. Open Creator offer in your profile to finish it.':
      'يوجد بالفعل عرض منشئ محتوى آخر مرتبط بهذا الحساب. افتح "عرض منشئ المحتوى" في ملفك الشخصي لإكماله.',
    'This code is not available on your device yet.': 'هذا الرمز غير متاح على جهازك بعد.',
    'Sign in to redeem your creator code.': 'سجّل الدخول لاسترداد رمز منشئ المحتوى الخاص بك.',
    'Your account is still being set up. Please try again shortly.':
      'لا يزال يتم إعداد حسابك. يرجى المحاولة مرة أخرى بعد قليل.',
    'Could not redeem your creator offer. Please try again.':
      'تعذّر استرداد عرض منشئ المحتوى الخاص بك. يرجى المحاولة مرة أخرى.',
    'Please check your connection and try again.': 'يرجى التحقق من اتصالك والمحاولة مرة أخرى.',
    'Could not check your creator offer. Please try again.':
      'تعذّر التحقق من عرض منشئ المحتوى الخاص بك. يرجى المحاولة مرة أخرى.',
    'Could not confirm the offer end date. Please try again.':
      'تعذّر تأكيد تاريخ انتهاء العرض. يرجى المحاولة مرة أخرى.',
    'Redeem this offer in the installed Stash app.': 'استرد هذا العرض في تطبيق Stash المثبت.',
    'Your account is still connecting. Please try again.': 'لا يزال حسابك قيد الاتصال. يرجى المحاولة مرة أخرى.',
    'Please sign in again.': 'يرجى تسجيل الدخول مرة أخرى.',
    'Could not redeem your code. Please try again.': 'تعذّر استرداد الرمز الخاص بك. يرجى المحاولة مرة أخرى.',
    'This trial is not configured yet.': 'لم يتم إعداد هذه الفترة التجريبية بعد.',
    'This subscription is unavailable in your store.': 'هذا الاشتراك غير متاح في متجرك.',
    'This free month is not available for your Google Play account. No purchase was started.':
      'هذا الشهر المجاني غير متاح لحساب Google Play الخاص بك. لم يتم بدء أي عملية شراء.',
    'Subscription terms are unavailable. Please try again later.':
      'شروط الاشتراك غير متاحة. يرجى المحاولة مرة أخرى لاحقًا.',
    'Subscription terms changed. Check your code again to review them.':
      'تغيّرت شروط الاشتراك. تحقق من رمزك مرة أخرى لمراجعتها.',
    'Check your creator code first.': 'تحقق من رمز منشئ المحتوى الخاص بك أولاً.',
    'This offer is unavailable on your device.': 'هذا العرض غير متاح على جهازك.',
    'Please try again.': 'يرجى المحاولة مرة أخرى.',
    week: 'أسبوع',
    month: 'شهر',
    '2 months': 'شهرين',
    '3 months': '3 أشهر',
    '6 months': '6 أشهر',
    year: 'سنة',
  },
  de: {
    'Your creator offer has ended': 'Dein Creator-Angebot ist abgelaufen',
    'Your creator offer is confirmed': 'Dein Creator-Angebot ist bestätigt',
    'Have a creator code?': 'Hast du einen Creator-Code?',
    'Get one month of Stash Pro free with an eligible subscription. Review the renewal price before starting your trial.':
      'Erhalte 1 Monat Stash Pro gratis mit einem berechtigten Abo. Prüfe den Verlängerungspreis, bevor du deine Testphase startest.',
    'One month of Stash Pro, free. This gift ends automatically with no charge.':
      '1 Monat Stash Pro, gratis. Dieses Geschenk endet automatisch, ohne Kosten.',
    'From {creator} · {code}': 'Von {creator} · {code}',
    'Your free month ends {date}.': 'Dein Gratismonat endet am {date}.',
    'Offer access ends {date}.': 'Der Zugang zum Angebot endet am {date}.',
    'Your subscription renews at the price confirmed in the store unless cancelled. Manage or cancel it in your store subscription settings.':
      'Dein Abo verlängert sich zum im Store bestätigten Preis, sofern du es nicht kündigst. Verwalte oder kündige es in deinen Store-Abo-Einstellungen.',
    'Keeping Pro afterward is your choice. Any existing subscription keeps its own terms.':
      'Ob du Pro danach behältst, ist deine Entscheidung. Ein bestehendes Abo behält seine eigenen Bedingungen.',
    'Creator code (optional)': 'Creator-Code (optional)',
    'Available to eligible new subscribers. Your store checks eligibility. Entering a code alone does not start a subscription.':
      'Verfügbar für berechtigte Neuabonnenten. Dein Store prüft die Berechtigung. Das bloße Eingeben eines Codes startet kein Abo.',
    '1 month free, then {price} per {period}. Renews automatically until cancelled. Cancel in your store subscription settings before the trial ends to avoid a charge.':
      '1 Monat gratis, danach {price} pro {period}. Verlängert sich automatisch bis zur Kündigung. Kündige in deinen Store-Abo-Einstellungen, bevor die Testphase endet, um Kosten zu vermeiden.',
    'Waiting for your store to confirm the offer. Confirmation can take a moment.':
      'Warte auf die Bestätigung des Angebots durch deinen Store. Die Bestätigung kann einen Moment dauern.',
    'Checking your offer…': 'Dein Angebot wird geprüft…',
    'Start your free month': 'Starte deinen Gratismonat',
    'Redeem gift in App Store': 'Geschenk im App Store einlösen',
    'Check creator code': 'Creator-Code prüfen',
    'Check redemption': 'Einlösung prüfen',
    'Refresh offer terms': 'Angebotsbedingungen aktualisieren',
    "We'll keep this code with your plan while you create your account.":
      'Wir bewahren diesen Code bei deinem Plan auf, während du dein Konto erstellst.',
    'Continue without this offer': 'Ohne dieses Angebot fortfahren',
    'Your creator offer': 'Dein Creator-Angebot',
    'Finish a redemption or check when your free access ends.':
      'Schließe eine Einlösung ab oder prüfe, wann dein kostenloser Zugang endet.',
    'Creator offer': 'Creator-Angebot',
    'Redeem or skip your creator offer': 'Löse dein Creator-Angebot ein oder überspringe es',
    'Update Stash to review this subscription offer.': 'Aktualisiere Stash, um dieses Abo-Angebot zu überprüfen.',
    'Check the code from your creator and try again.': 'Überprüfe den Code deines Creators und versuche es erneut.',
    'This creator code is not active right now.': 'Dieser Creator-Code ist derzeit nicht aktiv.',
    'This creator code has reached its redemption limit.': 'Dieser Creator-Code hat sein Einlöselimit erreicht.',
    'Too many attempts. Please try again in 15 minutes.': 'Zu viele Versuche. Bitte versuche es in 15 Minuten erneut.',
    'Creator offers are available during your first 30 days with Stash.':
      'Creator-Angebote sind während deiner ersten 30 Tage mit Stash verfügbar.',
    'You already have paid or unlimited Pro access. This offer does not change your billing.':
      'Du hast bereits bezahlten oder unbegrenzten Pro-Zugang. Dieses Angebot ändert nichts an deiner Abrechnung.',
    'Another creator offer is already linked to this account. Open Creator offer in your profile to finish it.':
      'Ein anderes Creator-Angebot ist bereits mit diesem Konto verknüpft. Öffne „Creator-Angebot" in deinem Profil, um es abzuschließen.',
    'This code is not available on your device yet.': 'Dieser Code ist auf deinem Gerät noch nicht verfügbar.',
    'Sign in to redeem your creator code.': 'Melde dich an, um deinen Creator-Code einzulösen.',
    'Your account is still being set up. Please try again shortly.':
      'Dein Konto wird noch eingerichtet. Bitte versuche es in Kürze erneut.',
    'Could not redeem your creator offer. Please try again.':
      'Dein Creator-Angebot konnte nicht eingelöst werden. Bitte versuche es erneut.',
    'Please check your connection and try again.': 'Bitte überprüfe deine Verbindung und versuche es erneut.',
    'Could not check your creator offer. Please try again.':
      'Dein Creator-Angebot konnte nicht geprüft werden. Bitte versuche es erneut.',
    'Could not confirm the offer end date. Please try again.':
      'Das Enddatum des Angebots konnte nicht bestätigt werden. Bitte versuche es erneut.',
    'Redeem this offer in the installed Stash app.': 'Löse dieses Angebot in der installierten Stash-App ein.',
    'Your account is still connecting. Please try again.': 'Dein Konto verbindet sich noch. Bitte versuche es erneut.',
    'Please sign in again.': 'Bitte melde dich erneut an.',
    'Could not redeem your code. Please try again.': 'Dein Code konnte nicht eingelöst werden. Bitte versuche es erneut.',
    'This trial is not configured yet.': 'Diese Testphase ist noch nicht eingerichtet.',
    'This subscription is unavailable in your store.': 'Dieses Abo ist in deinem Store nicht verfügbar.',
    'This free month is not available for your Google Play account. No purchase was started.':
      'Dieser Gratismonat ist für dein Google Play-Konto nicht verfügbar. Es wurde kein Kauf gestartet.',
    'Subscription terms are unavailable. Please try again later.':
      'Abo-Bedingungen sind nicht verfügbar. Bitte versuche es später erneut.',
    'Subscription terms changed. Check your code again to review them.':
      'Die Abo-Bedingungen haben sich geändert. Überprüfe deinen Code erneut, um sie einzusehen.',
    'Check your creator code first.': 'Überprüfe zuerst deinen Creator-Code.',
    'This offer is unavailable on your device.': 'Dieses Angebot ist auf deinem Gerät nicht verfügbar.',
    'Please try again.': 'Bitte versuche es erneut.',
    week: 'Woche',
    month: 'Monat',
    '2 months': '2 Monate',
    '3 months': '3 Monate',
    '6 months': '6 Monate',
    year: 'Jahr',
  },
  fr: {
    'Your creator offer has ended': 'Votre offre créateur a expiré',
    'Your creator offer is confirmed': 'Votre offre créateur est confirmée',
    'Have a creator code?': 'Vous avez un code créateur ?',
    'Get one month of Stash Pro free with an eligible subscription. Review the renewal price before starting your trial.':
      'Obtenez 1 mois de Stash Pro gratuit avec un abonnement éligible. Vérifiez le prix de renouvellement avant de démarrer votre essai.',
    'One month of Stash Pro, free. This gift ends automatically with no charge.':
      '1 mois de Stash Pro, gratuit. Ce cadeau prend fin automatiquement, sans frais.',
    'From {creator} · {code}': 'De {creator} · {code}',
    'Your free month ends {date}.': 'Votre mois gratuit se termine le {date}.',
    'Offer access ends {date}.': "L'accès à l'offre se termine le {date}.",
    'Your subscription renews at the price confirmed in the store unless cancelled. Manage or cancel it in your store subscription settings.':
      "Votre abonnement se renouvelle au prix confirmé dans le store, sauf annulation. Gérez-le ou annulez-le dans les paramètres d'abonnement de votre store.",
    'Keeping Pro afterward is your choice. Any existing subscription keeps its own terms.':
      'Conserver Pro par la suite est votre choix. Tout abonnement existant conserve ses propres conditions.',
    'Creator code (optional)': 'Code créateur (facultatif)',
    'Available to eligible new subscribers. Your store checks eligibility. Entering a code alone does not start a subscription.':
      "Disponible pour les nouveaux abonnés éligibles. Votre store vérifie l'éligibilité. Saisir un code seul ne démarre pas d'abonnement.",
    '1 month free, then {price} per {period}. Renews automatically until cancelled. Cancel in your store subscription settings before the trial ends to avoid a charge.':
      "1 mois gratuit, puis {price} par {period}. Renouvellement automatique jusqu'à annulation. Annulez dans les paramètres d'abonnement de votre store avant la fin de l'essai pour éviter des frais.",
    'Waiting for your store to confirm the offer. Confirmation can take a moment.':
      'En attente de la confirmation de l’offre par votre store. La confirmation peut prendre un moment.',
    'Checking your offer…': 'Vérification de votre offre…',
    'Start your free month': 'Démarrer votre mois gratuit',
    'Redeem gift in App Store': "Utiliser le cadeau dans l'App Store",
    'Check creator code': 'Vérifier le code créateur',
    'Check redemption': "Vérifier l'utilisation",
    'Refresh offer terms': "Actualiser les conditions de l'offre",
    "We'll keep this code with your plan while you create your account.":
      'Nous conserverons ce code avec votre plan pendant que vous créez votre compte.',
    'Continue without this offer': 'Continuer sans cette offre',
    'Your creator offer': 'Votre offre créateur',
    'Finish a redemption or check when your free access ends.':
      'Terminez une utilisation ou vérifiez quand votre accès gratuit se termine.',
    'Creator offer': 'Offre créateur',
    'Redeem or skip your creator offer': 'Utilisez ou ignorez votre offre créateur',
    'Update Stash to review this subscription offer.': "Mettez à jour Stash pour consulter cette offre d'abonnement.",
    'Check the code from your creator and try again.': 'Vérifiez le code de votre créateur et réessayez.',
    'This creator code is not active right now.': "Ce code créateur n'est pas actif pour le moment.",
    'This creator code has reached its redemption limit.': "Ce code créateur a atteint sa limite d'utilisation.",
    'Too many attempts. Please try again in 15 minutes.': 'Trop de tentatives. Veuillez réessayer dans 15 minutes.',
    'Creator offers are available during your first 30 days with Stash.':
      'Les offres créateurs sont disponibles pendant vos 30 premiers jours avec Stash.',
    'You already have paid or unlimited Pro access. This offer does not change your billing.':
      "Vous disposez déjà d'un accès Pro payant ou illimité. Cette offre ne modifie pas votre facturation.",
    'Another creator offer is already linked to this account. Open Creator offer in your profile to finish it.':
      'Une autre offre créateur est déjà liée à ce compte. Ouvrez « Offre créateur » dans votre profil pour la terminer.',
    'This code is not available on your device yet.': "Ce code n'est pas encore disponible sur votre appareil.",
    'Sign in to redeem your creator code.': 'Connectez-vous pour utiliser votre code créateur.',
    'Your account is still being set up. Please try again shortly.':
      'Votre compte est encore en cours de configuration. Veuillez réessayer sous peu.',
    'Could not redeem your creator offer. Please try again.': 'Impossible d’utiliser votre offre créateur. Veuillez réessayer.',
    'Please check your connection and try again.': 'Veuillez vérifier votre connexion et réessayer.',
    'Could not check your creator offer. Please try again.': 'Impossible de vérifier votre offre créateur. Veuillez réessayer.',
    'Could not confirm the offer end date. Please try again.':
      "Impossible de confirmer la date de fin de l'offre. Veuillez réessayer.",
    'Redeem this offer in the installed Stash app.': "Utilisez cette offre dans l'application Stash installée.",
    'Your account is still connecting. Please try again.':
      'Votre compte est encore en train de se connecter. Veuillez réessayer.',
    'Please sign in again.': 'Veuillez vous reconnecter.',
    'Could not redeem your code. Please try again.': 'Impossible d’utiliser votre code. Veuillez réessayer.',
    'This trial is not configured yet.': "Cet essai n'est pas encore configuré.",
    'This subscription is unavailable in your store.': "Cet abonnement n'est pas disponible dans votre store.",
    'This free month is not available for your Google Play account. No purchase was started.':
      "Ce mois gratuit n'est pas disponible pour votre compte Google Play. Aucun achat n'a été démarré.",
    'Subscription terms are unavailable. Please try again later.':
      "Les conditions d'abonnement ne sont pas disponibles. Veuillez réessayer plus tard.",
    'Subscription terms changed. Check your code again to review them.':
      "Les conditions d'abonnement ont changé. Vérifiez à nouveau votre code pour les consulter.",
    'Check your creator code first.': "Vérifiez d'abord votre code créateur.",
    'This offer is unavailable on your device.': "Cette offre n'est pas disponible sur votre appareil.",
    'Please try again.': 'Veuillez réessayer.',
    week: 'semaine',
    month: 'mois',
    '2 months': '2 mois',
    '3 months': '3 mois',
    '6 months': '6 mois',
    year: 'an',
  },
  es: {
    'Your creator offer has ended': 'Tu oferta de creador ha finalizado',
    'Your creator offer is confirmed': 'Tu oferta de creador está confirmada',
    'Have a creator code?': '¿Tienes un código de creador?',
    'Get one month of Stash Pro free with an eligible subscription. Review the renewal price before starting your trial.':
      'Consigue 1 mes de Stash Pro gratis con una suscripción elegible. Revisa el precio de renovación antes de iniciar tu prueba.',
    'One month of Stash Pro, free. This gift ends automatically with no charge.':
      '1 mes de Stash Pro, gratis. Este regalo termina automáticamente sin ningún cargo.',
    'From {creator} · {code}': 'De {creator} · {code}',
    'Your free month ends {date}.': 'Tu mes gratis termina el {date}.',
    'Offer access ends {date}.': 'El acceso a la oferta termina el {date}.',
    'Your subscription renews at the price confirmed in the store unless cancelled. Manage or cancel it in your store subscription settings.':
      'Tu suscripción se renueva al precio confirmado en la tienda, a menos que la canceles. Gestiónala o cancélala en la configuración de suscripciones de tu tienda.',
    'Keeping Pro afterward is your choice. Any existing subscription keeps its own terms.':
      'Conservar Pro después es tu elección. Cualquier suscripción existente mantiene sus propias condiciones.',
    'Creator code (optional)': 'Código de creador (opcional)',
    'Available to eligible new subscribers. Your store checks eligibility. Entering a code alone does not start a subscription.':
      'Disponible para nuevos suscriptores elegibles. Tu tienda verifica la elegibilidad. Introducir un código por sí solo no inicia una suscripción.',
    '1 month free, then {price} per {period}. Renews automatically until cancelled. Cancel in your store subscription settings before the trial ends to avoid a charge.':
      'Consigue 1 mes gratis, luego {price} por {period}. Se renueva automáticamente hasta que lo canceles. Cancela en la configuración de suscripciones de tu tienda antes de que termine la prueba para evitar un cargo.',
    'Waiting for your store to confirm the offer. Confirmation can take a moment.':
      'Esperando a que tu tienda confirme la oferta. La confirmación puede tardar un momento.',
    'Checking your offer…': 'Comprobando tu oferta…',
    'Start your free month': 'Inicia tu mes gratis',
    'Redeem gift in App Store': 'Canjear el regalo en App Store',
    'Check creator code': 'Comprobar código de creador',
    'Check redemption': 'Comprobar el canje',
    'Refresh offer terms': 'Actualizar las condiciones de la oferta',
    "We'll keep this code with your plan while you create your account.":
      'Guardaremos este código con tu plan mientras creas tu cuenta.',
    'Continue without this offer': 'Continuar sin esta oferta',
    'Your creator offer': 'Tu oferta de creador',
    'Finish a redemption or check when your free access ends.':
      'Termina un canje o comprueba cuándo finaliza tu acceso gratuito.',
    'Creator offer': 'Oferta de creador',
    'Redeem or skip your creator offer': 'Canjea u omite tu oferta de creador',
    'Update Stash to review this subscription offer.': 'Actualiza Stash para revisar esta oferta de suscripción.',
    'Check the code from your creator and try again.': 'Comprueba el código de tu creador e inténtalo de nuevo.',
    'This creator code is not active right now.': 'Este código de creador no está activo en este momento.',
    'This creator code has reached its redemption limit.': 'Este código de creador ha alcanzado su límite de canjes.',
    'Too many attempts. Please try again in 15 minutes.': 'Demasiados intentos. Vuelve a intentarlo en 15 minutos.',
    'Creator offers are available during your first 30 days with Stash.':
      'Las ofertas de creador están disponibles durante tus primeros 30 días con Stash.',
    'You already have paid or unlimited Pro access. This offer does not change your billing.':
      'Ya tienes acceso Pro de pago o ilimitado. Esta oferta no cambia tu facturación.',
    'Another creator offer is already linked to this account. Open Creator offer in your profile to finish it.':
      'Ya hay otra oferta de creador vinculada a esta cuenta. Abre "Oferta de creador" en tu perfil para terminarla.',
    'This code is not available on your device yet.': 'Este código aún no está disponible en tu dispositivo.',
    'Sign in to redeem your creator code.': 'Inicia sesión para canjear tu código de creador.',
    'Your account is still being set up. Please try again shortly.':
      'Tu cuenta todavía se está configurando. Vuelve a intentarlo en breve.',
    'Could not redeem your creator offer. Please try again.': 'No se pudo canjear tu oferta de creador. Inténtalo de nuevo.',
    'Please check your connection and try again.': 'Comprueba tu conexión e inténtalo de nuevo.',
    'Could not check your creator offer. Please try again.': 'No se pudo comprobar tu oferta de creador. Inténtalo de nuevo.',
    'Could not confirm the offer end date. Please try again.':
      'No se pudo confirmar la fecha de finalización de la oferta. Inténtalo de nuevo.',
    'Redeem this offer in the installed Stash app.': 'Canjea esta oferta en la aplicación Stash instalada.',
    'Your account is still connecting. Please try again.': 'Tu cuenta todavía se está conectando. Inténtalo de nuevo.',
    'Please sign in again.': 'Inicia sesión de nuevo.',
    'Could not redeem your code. Please try again.': 'No se pudo canjear tu código. Inténtalo de nuevo.',
    'This trial is not configured yet.': 'Esta prueba aún no está configurada.',
    'This subscription is unavailable in your store.': 'Esta suscripción no está disponible en tu tienda.',
    'This free month is not available for your Google Play account. No purchase was started.':
      'Este mes gratis no está disponible para tu cuenta de Google Play. No se inició ninguna compra.',
    'Subscription terms are unavailable. Please try again later.':
      'Las condiciones de suscripción no están disponibles. Inténtalo de nuevo más tarde.',
    'Subscription terms changed. Check your code again to review them.':
      'Las condiciones de suscripción han cambiado. Vuelve a comprobar tu código para revisarlas.',
    'Check your creator code first.': 'Comprueba primero tu código de creador.',
    'This offer is unavailable on your device.': 'Esta oferta no está disponible en tu dispositivo.',
    'Please try again.': 'Inténtalo de nuevo.',
    week: 'semana',
    month: 'mes',
    '2 months': '2 meses',
    '3 months': '3 meses',
    '6 months': '6 meses',
    year: 'año',
  },
  it: {
    'Your creator offer has ended': 'La tua offerta creator è terminata',
    'Your creator offer is confirmed': 'La tua offerta creator è confermata',
    'Have a creator code?': 'Hai un codice creator?',
    'Get one month of Stash Pro free with an eligible subscription. Review the renewal price before starting your trial.':
      "Ottieni 1 mese di Stash Pro gratis con un abbonamento idoneo. Controlla il prezzo di rinnovo prima di avviare la prova.",
    'One month of Stash Pro, free. This gift ends automatically with no charge.':
      '1 mese di Stash Pro, gratis. Questo regalo termina automaticamente senza alcun addebito.',
    'From {creator} · {code}': 'Da {creator} · {code}',
    'Your free month ends {date}.': 'Il tuo mese gratuito termina il {date}.',
    'Offer access ends {date}.': "L'accesso all'offerta termina il {date}.",
    'Your subscription renews at the price confirmed in the store unless cancelled. Manage or cancel it in your store subscription settings.':
      'Il tuo abbonamento si rinnova al prezzo confermato nello store, salvo disdetta. Gestiscilo o disdicilo nelle impostazioni degli abbonamenti del tuo store.',
    'Keeping Pro afterward is your choice. Any existing subscription keeps its own terms.':
      'Mantenere Pro in seguito è una tua scelta. Qualsiasi abbonamento esistente mantiene le proprie condizioni.',
    'Creator code (optional)': 'Codice creator (facoltativo)',
    'Available to eligible new subscribers. Your store checks eligibility. Entering a code alone does not start a subscription.':
      "Disponibile per i nuovi abbonati idonei. Il tuo store verifica l'idoneità. Inserire solo il codice non avvia un abbonamento.",
    '1 month free, then {price} per {period}. Renews automatically until cancelled. Cancel in your store subscription settings before the trial ends to avoid a charge.':
      "1 mese gratis, poi {price} ogni {period}. Si rinnova automaticamente fino alla disdetta. Disdici nelle impostazioni degli abbonamenti del tuo store prima della fine della prova per evitare un addebito.",
    'Waiting for your store to confirm the offer. Confirmation can take a moment.':
      'In attesa che il tuo store confermi l’offerta. La conferma può richiedere qualche istante.',
    'Checking your offer…': 'Verifica della tua offerta in corso…',
    'Start your free month': 'Avvia il tuo mese gratuito',
    'Redeem gift in App Store': 'Riscatta il regalo su App Store',
    'Check creator code': 'Controlla codice creator',
    'Check redemption': 'Controlla il riscatto',
    'Refresh offer terms': "Aggiorna i termini dell'offerta",
    "We'll keep this code with your plan while you create your account.":
      'Conserveremo questo codice con il tuo piano mentre crei il tuo account.',
    'Continue without this offer': 'Continua senza questa offerta',
    'Your creator offer': 'La tua offerta creator',
    'Finish a redemption or check when your free access ends.':
      'Completa un riscatto o controlla quando termina il tuo accesso gratuito.',
    'Creator offer': 'Offerta creator',
    'Redeem or skip your creator offer': 'Riscatta o salta la tua offerta creator',
    'Update Stash to review this subscription offer.': 'Aggiorna Stash per rivedere questa offerta di abbonamento.',
    'Check the code from your creator and try again.': 'Controlla il codice del tuo creator e riprova.',
    'This creator code is not active right now.': 'Questo codice creator non è attivo al momento.',
    'This creator code has reached its redemption limit.': 'Questo codice creator ha raggiunto il proprio limite di riscatto.',
    'Too many attempts. Please try again in 15 minutes.': 'Troppi tentativi. Riprova tra 15 minuti.',
    'Creator offers are available during your first 30 days with Stash.':
      'Le offerte creator sono disponibili durante i tuoi primi 30 giorni con Stash.',
    'You already have paid or unlimited Pro access. This offer does not change your billing.':
      'Hai già accesso Pro a pagamento o illimitato. Questa offerta non modifica la tua fatturazione.',
    'Another creator offer is already linked to this account. Open Creator offer in your profile to finish it.':
      'Un\'altra offerta creator è già collegata a questo account. Apri "Offerta creator" nel tuo profilo per completarla.',
    'This code is not available on your device yet.': 'Questo codice non è ancora disponibile sul tuo dispositivo.',
    'Sign in to redeem your creator code.': 'Accedi per riscattare il tuo codice creator.',
    'Your account is still being set up. Please try again shortly.':
      'Il tuo account è ancora in fase di configurazione. Riprova a breve.',
    'Could not redeem your creator offer. Please try again.': 'Impossibile riscattare la tua offerta creator. Riprova.',
    'Please check your connection and try again.': 'Controlla la tua connessione e riprova.',
    'Could not check your creator offer. Please try again.': 'Impossibile controllare la tua offerta creator. Riprova.',
    'Could not confirm the offer end date. Please try again.':
      'Impossibile confermare la data di fine dell\'offerta. Riprova.',
    'Redeem this offer in the installed Stash app.': "Riscatta questa offerta nell'app Stash installata.",
    'Your account is still connecting. Please try again.': 'Il tuo account si sta ancora connettendo. Riprova.',
    'Please sign in again.': 'Accedi di nuovo.',
    'Could not redeem your code. Please try again.': 'Impossibile riscattare il tuo codice. Riprova.',
    'This trial is not configured yet.': 'Questa prova non è ancora configurata.',
    'This subscription is unavailable in your store.': 'Questo abbonamento non è disponibile nel tuo store.',
    'This free month is not available for your Google Play account. No purchase was started.':
      'Questo mese gratuito non è disponibile per il tuo account Google Play. Non è stato avviato alcun acquisto.',
    'Subscription terms are unavailable. Please try again later.':
      'I termini dell\'abbonamento non sono disponibili. Riprova più tardi.',
    'Subscription terms changed. Check your code again to review them.':
      'I termini dell\'abbonamento sono cambiati. Controlla di nuovo il tuo codice per rivederli.',
    'Check your creator code first.': 'Controlla prima il tuo codice creator.',
    'This offer is unavailable on your device.': 'Questa offerta non è disponibile sul tuo dispositivo.',
    'Please try again.': 'Riprova.',
    week: 'settimana',
    month: 'mese',
    '2 months': '2 mesi',
    '3 months': '3 mesi',
    '6 months': '6 mesi',
    year: 'anno',
  },
  nl: {
    'Your creator offer has ended': 'Je creator-aanbieding is verlopen',
    'Your creator offer is confirmed': 'Je creator-aanbieding is bevestigd',
    'Have a creator code?': 'Heb je een creator-code?',
    'Get one month of Stash Pro free with an eligible subscription. Review the renewal price before starting your trial.':
      'Krijg 1 maand Stash Pro gratis bij een geschikt abonnement. Bekijk de verlengingsprijs voordat je je proefperiode start.',
    'One month of Stash Pro, free. This gift ends automatically with no charge.':
      '1 maand Stash Pro, gratis. Dit cadeau eindigt automatisch, zonder kosten.',
    'From {creator} · {code}': 'Van {creator} · {code}',
    'Your free month ends {date}.': 'Je gratis maand eindigt op {date}.',
    'Offer access ends {date}.': 'Toegang tot de aanbieding eindigt op {date}.',
    'Your subscription renews at the price confirmed in the store unless cancelled. Manage or cancel it in your store subscription settings.':
      'Je abonnement wordt verlengd tegen de prijs die in de store is bevestigd, tenzij je opzegt. Beheer of annuleer het in de abonnementsinstellingen van je store.',
    'Keeping Pro afterward is your choice. Any existing subscription keeps its own terms.':
      'Pro daarna behouden is jouw keuze. Een bestaand abonnement behoudt zijn eigen voorwaarden.',
    'Creator code (optional)': 'Creator-code (optioneel)',
    'Available to eligible new subscribers. Your store checks eligibility. Entering a code alone does not start a subscription.':
      'Beschikbaar voor geschikte nieuwe abonnees. Je store controleert de geschiktheid. Alleen een code invoeren start geen abonnement.',
    '1 month free, then {price} per {period}. Renews automatically until cancelled. Cancel in your store subscription settings before the trial ends to avoid a charge.':
      'Krijg 1 maand gratis, daarna {price} per {period}. Wordt automatisch verlengd tot opzegging. Zeg op in de abonnementsinstellingen van je store voordat de proefperiode eindigt om kosten te vermijden.',
    'Waiting for your store to confirm the offer. Confirmation can take a moment.':
      'Wachten tot je store de aanbieding bevestigt. Bevestigen kan even duren.',
    'Checking your offer…': 'Je aanbieding wordt gecontroleerd…',
    'Start your free month': 'Start je gratis maand',
    'Redeem gift in App Store': 'Cadeau inwisselen in de App Store',
    'Check creator code': 'Creator-code controleren',
    'Check redemption': 'Verzilvering controleren',
    'Refresh offer terms': 'Aanbiedingsvoorwaarden vernieuwen',
    "We'll keep this code with your plan while you create your account.":
      'We bewaren deze code bij je plan terwijl je je account aanmaakt.',
    'Continue without this offer': 'Doorgaan zonder deze aanbieding',
    'Your creator offer': 'Je creator-aanbieding',
    'Finish a redemption or check when your free access ends.':
      'Rond een verzilvering af of controleer wanneer je gratis toegang eindigt.',
    'Creator offer': 'Creator-aanbieding',
    'Redeem or skip your creator offer': 'Verzilver of sla je creator-aanbieding over',
    'Update Stash to review this subscription offer.': 'Werk Stash bij om deze abonnementsaanbieding te bekijken.',
    'Check the code from your creator and try again.': 'Controleer de code van je creator en probeer het opnieuw.',
    'This creator code is not active right now.': 'Deze creator-code is momenteel niet actief.',
    'This creator code has reached its redemption limit.': 'Deze creator-code heeft de verzilveringslimiet bereikt.',
    'Too many attempts. Please try again in 15 minutes.': 'Te veel pogingen. Probeer het over 15 minuten opnieuw.',
    'Creator offers are available during your first 30 days with Stash.':
      'Creator-aanbiedingen zijn beschikbaar tijdens je eerste 30 dagen met Stash.',
    'You already have paid or unlimited Pro access. This offer does not change your billing.':
      'Je hebt al betaalde of onbeperkte Pro-toegang. Deze aanbieding verandert niets aan je facturering.',
    'Another creator offer is already linked to this account. Open Creator offer in your profile to finish it.':
      "Er is al een andere creator-aanbieding gekoppeld aan dit account. Open 'Creator-aanbieding' in je profiel om deze af te ronden.",
    'This code is not available on your device yet.': 'Deze code is nog niet beschikbaar op je apparaat.',
    'Sign in to redeem your creator code.': 'Log in om je creator-code te verzilveren.',
    'Your account is still being set up. Please try again shortly.':
      'Je account wordt nog ingesteld. Probeer het straks opnieuw.',
    'Could not redeem your creator offer. Please try again.':
      'Je creator-aanbieding kon niet worden verzilverd. Probeer het opnieuw.',
    'Please check your connection and try again.': 'Controleer je verbinding en probeer het opnieuw.',
    'Could not check your creator offer. Please try again.':
      'Je creator-aanbieding kon niet worden gecontroleerd. Probeer het opnieuw.',
    'Could not confirm the offer end date. Please try again.':
      'De einddatum van de aanbieding kon niet worden bevestigd. Probeer het opnieuw.',
    'Redeem this offer in the installed Stash app.': 'Verzilver deze aanbieding in de geïnstalleerde Stash-app.',
    'Your account is still connecting. Please try again.': 'Je account is nog aan het verbinden. Probeer het opnieuw.',
    'Please sign in again.': 'Log opnieuw in.',
    'Could not redeem your code. Please try again.': 'Je code kon niet worden verzilverd. Probeer het opnieuw.',
    'This trial is not configured yet.': 'Deze proefperiode is nog niet geconfigureerd.',
    'This subscription is unavailable in your store.': 'Dit abonnement is niet beschikbaar in je store.',
    'This free month is not available for your Google Play account. No purchase was started.':
      'Deze gratis maand is niet beschikbaar voor je Google Play-account. Er is geen aankoop gestart.',
    'Subscription terms are unavailable. Please try again later.':
      'Abonnementsvoorwaarden zijn niet beschikbaar. Probeer het later opnieuw.',
    'Subscription terms changed. Check your code again to review them.':
      'Abonnementsvoorwaarden zijn gewijzigd. Controleer je code opnieuw om ze te bekijken.',
    'Check your creator code first.': 'Controleer eerst je creator-code.',
    'This offer is unavailable on your device.': 'Deze aanbieding is niet beschikbaar op je apparaat.',
    'Please try again.': 'Probeer het opnieuw.',
    week: 'week',
    month: 'maand',
    '2 months': '2 maanden',
    '3 months': '3 maanden',
    '6 months': '6 maanden',
    year: 'jaar',
  },
  tr: {
    'Your creator offer has ended': 'Yaratıcı teklifin sona erdi',
    'Your creator offer is confirmed': 'Yaratıcı teklifin onaylandı',
    'Have a creator code?': 'Bir yaratıcı kodun var mı?',
    'Get one month of Stash Pro free with an eligible subscription. Review the renewal price before starting your trial.':
      'Uygun bir abonelikle 1 ay ücretsiz Stash Pro kazan. Deneme süreni başlatmadan önce yenileme fiyatını incele.',
    'One month of Stash Pro, free. This gift ends automatically with no charge.':
      '1 ay Stash Pro, ücretsiz. Bu hediye herhangi bir ücret alınmadan otomatik olarak sona erer.',
    'From {creator} · {code}': '{creator} tarafından · {code}',
    'Your free month ends {date}.': 'Ücretsiz ayın {date} tarihinde sona eriyor.',
    'Offer access ends {date}.': 'Teklife erişim {date} tarihinde sona eriyor.',
    'Your subscription renews at the price confirmed in the store unless cancelled. Manage or cancel it in your store subscription settings.':
      'Aboneliğin, iptal edilmediği sürece mağazada onaylanan fiyattan yenilenir. Mağaza abonelik ayarlarından yönetebilir veya iptal edebilirsin.',
    'Keeping Pro afterward is your choice. Any existing subscription keeps its own terms.':
      "Daha sonra Pro'yu sürdürmek senin tercihin. Mevcut herhangi bir abonelik kendi koşullarını korur.",
    'Creator code (optional)': 'Yaratıcı kodu (isteğe bağlı)',
    'Available to eligible new subscribers. Your store checks eligibility. Entering a code alone does not start a subscription.':
      'Uygun yeni aboneler için geçerlidir. Uygunluğu mağazan kontrol eder. Sadece kod girmek bir abonelik başlatmaz.',
    '1 month free, then {price} per {period}. Renews automatically until cancelled. Cancel in your store subscription settings before the trial ends to avoid a charge.':
      "1 ay ücretsiz, ardından {period} başına {price}. İptal edilene kadar otomatik olarak yenilenir. Ücretlendirmeyi önlemek için deneme süresi bitmeden mağaza abonelik ayarlarından iptal et.",
    'Waiting for your store to confirm the offer. Confirmation can take a moment.':
      'Mağazanın teklifi onaylaması bekleniyor. Onay biraz zaman alabilir.',
    'Checking your offer…': 'Teklifin kontrol ediliyor…',
    'Start your free month': 'Ücretsiz ayını başlat',
    'Redeem gift in App Store': "Hediyeyi App Store'da kullan",
    'Check creator code': 'Yaratıcı kodunu kontrol et',
    'Check redemption': 'Kullanımı kontrol et',
    'Refresh offer terms': 'Teklif şartlarını yenile',
    "We'll keep this code with your plan while you create your account.":
      'Hesabını oluştururken bu kodu planınla birlikte saklayacağız.',
    'Continue without this offer': 'Bu teklif olmadan devam et',
    'Your creator offer': 'Yaratıcı teklifin',
    'Finish a redemption or check when your free access ends.':
      'Bir kullanımı tamamla veya ücretsiz erişiminin ne zaman sona ereceğini kontrol et.',
    'Creator offer': 'Yaratıcı teklifi',
    'Redeem or skip your creator offer': 'Yaratıcı teklifini kullan veya atla',
    'Update Stash to review this subscription offer.': "Bu abonelik teklifini incelemek için Stash'i güncelle.",
    'Check the code from your creator and try again.': 'Yaratıcından aldığın kodu kontrol et ve tekrar dene.',
    'This creator code is not active right now.': 'Bu yaratıcı kodu şu anda aktif değil.',
    'This creator code has reached its redemption limit.': 'Bu yaratıcı kodu kullanım sınırına ulaştı.',
    'Too many attempts. Please try again in 15 minutes.': 'Çok fazla deneme yapıldı. Lütfen 15 dakika sonra tekrar dene.',
    'Creator offers are available during your first 30 days with Stash.':
      "Yaratıcı teklifleri, Stash'teki ilk 30 günün boyunca geçerlidir.",
    'You already have paid or unlimited Pro access. This offer does not change your billing.':
      'Zaten ücretli veya sınırsız Pro erişimin var. Bu teklif faturalandırmanı değiştirmez.',
    'Another creator offer is already linked to this account. Open Creator offer in your profile to finish it.':
      'Bu hesaba zaten başka bir yaratıcı teklifi bağlı. Tamamlamak için profilindeki "Yaratıcı teklifi"ni aç.',
    'This code is not available on your device yet.': 'Bu kod cihazında henüz kullanılamıyor.',
    'Sign in to redeem your creator code.': 'Yaratıcı kodunu kullanmak için giriş yap.',
    'Your account is still being set up. Please try again shortly.':
      'Hesabın hâlâ ayarlanıyor. Lütfen kısa süre sonra tekrar dene.',
    'Could not redeem your creator offer. Please try again.': 'Yaratıcı teklifin kullanılamadı. Lütfen tekrar dene.',
    'Please check your connection and try again.': 'Lütfen bağlantını kontrol edip tekrar dene.',
    'Could not check your creator offer. Please try again.': 'Yaratıcı teklifin kontrol edilemedi. Lütfen tekrar dene.',
    'Could not confirm the offer end date. Please try again.': 'Teklifin bitiş tarihi onaylanamadı. Lütfen tekrar dene.',
    'Redeem this offer in the installed Stash app.': 'Bu teklifi yüklü olan Stash uygulamasında kullan.',
    'Your account is still connecting. Please try again.': 'Hesabın hâlâ bağlanıyor. Lütfen tekrar dene.',
    'Please sign in again.': 'Lütfen tekrar giriş yap.',
    'Could not redeem your code. Please try again.': 'Kodun kullanılamadı. Lütfen tekrar dene.',
    'This trial is not configured yet.': 'Bu deneme süresi henüz yapılandırılmadı.',
    'This subscription is unavailable in your store.': 'Bu abonelik mağazanda kullanılamıyor.',
    'This free month is not available for your Google Play account. No purchase was started.':
      'Bu ücretsiz ay Google Play hesabın için kullanılamıyor. Herhangi bir satın alma başlatılmadı.',
    'Subscription terms are unavailable. Please try again later.':
      'Abonelik şartları şu anda kullanılamıyor. Lütfen daha sonra tekrar dene.',
    'Subscription terms changed. Check your code again to review them.':
      'Abonelik şartları değişti. İncelemek için kodunu tekrar kontrol et.',
    'Check your creator code first.': 'Önce yaratıcı kodunu kontrol et.',
    'This offer is unavailable on your device.': 'Bu teklif cihazında kullanılamıyor.',
    'Please try again.': 'Lütfen tekrar dene.',
    week: 'hafta',
    month: 'ay',
    '2 months': '2 ay',
    '3 months': '3 ay',
    '6 months': '6 ay',
    year: 'yıl',
  },
};
