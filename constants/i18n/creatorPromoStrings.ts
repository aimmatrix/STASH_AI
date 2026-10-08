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
  'Your free month is saved',
  'Your free month starts {date} and ends {ends}.',
  'Everything in Stash is free right now, so your month is saved for later.',
  'Free Stash Pro from your creator. Enter the code they gave you.',
  'Have a creator code?',
  'Get one month of Stash Pro free with an eligible subscription. Review the renewal price before starting your trial.',
  '{days} days of Stash Pro free with an eligible subscription. Review the renewal price before starting your trial.',
  'One month of Stash Pro, free. This gift ends automatically with no charge.',
  '{days} days of Stash Pro, free. This gift ends automatically with no charge.',
  'From {creator} · {code}',
  'Your free month ends {date}.',
  'Your free month ended {date}.',
  'Your free trial ends {date}.',
  'Your free trial ended {date}.',
  'Offer access ends {date}.',
  'Offer access ended {date}.',
  'Your subscription renews at the price confirmed in the store unless cancelled. Manage or cancel it in your store subscription settings.',
  'Keeping Pro afterward is your choice. Any existing subscription keeps its own terms.',
  'Creator code (optional)',
  'e.g. CREATOR01',
  'Available to eligible new subscribers. Your store checks eligibility. Entering a code alone does not start a subscription.',
  '1 month free, then {price} per {period}. Renews automatically until cancelled. Cancel in your store subscription settings before the trial ends to avoid a charge.',
  '{days} days free, then {price} per {period}. Renews automatically until cancelled. Cancel in your store subscription settings before the trial ends to avoid a charge.',
  'Waiting for your store to confirm the offer. Confirmation can take a moment.',
  'Checking your offer…',
  'Start your free month',
  'Start your free trial',
  'Redeem gift in App Store',
  'Check creator code',
  'Check redemption',
  'Refresh offer terms',
  'Use a different code',
  'Could not change your creator code. Please try again.',
  "We'll keep this code with your plan while you create your account.",
  'Continue without this offer',
  'The renewal price changed since you last checked. The updated terms are shown above — review them, then start your free month.',
  'The renewal price changed since you last checked. The updated terms are shown above — review them, then start your free trial.',
  'A creator offer is already linked to this account, so the code you entered was not applied. Only one creator offer can be used per account.',
  'Already finished in your store? You can continue now. Your offer confirms in the background and will show under Creator offer in your profile.',
  // SavePlanScreen — the one merged code field shown before there is an account
  'Have a code?',
  'Your code',
  'Friend or creator code',
  'Codes are at least 4 characters. Check it, or leave it blank to continue.',
  // app/profile/creator-offer.tsx + Profile row + SavePlanScreen footer
  'Your creator offer',
  'Enter a creator code, finish a redemption, or check when your free access ends.',
  'Creator offer',
  'Redeem or skip your creator offer',
  'Your plan isn\'t saved yet. Finish your creator code above, or choose "Continue without this offer".',
  // lib/creatorPromo.ts statuses and errors
  "This account is not eligible for another free creator offer. Contact support if you think this is a mistake.",
  "Verify your email before redeeming a creator offer.",
  "We could not check trial eligibility. Please try again later.",

  'Update Stash to review this subscription offer.',
  'Check the code from your creator and try again.',
  'This creator code is not active right now.',
  'This creator code becomes available on {date}, after the current free-Pro promotion ends.',
  'This creator code has reached its redemption limit.',
  'Too many attempts. Please try again in 15 minutes.',
  'This code is very popular right now. Please try again in an hour.',
  'We are checking this offer for your account. Try the code again tomorrow.',
  'Creator offers are available during your first 30 days with Stash.',
  'You already have paid or unlimited Pro access. This offer does not change your billing.',
  'A creator offer is already linked to this account. Only one creator code can be used per account.',
  'You started this creator offer on another device. Open Stash on that device to finish it — an Apple offer cannot be completed on Google Play, or the other way round.',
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
  'This offer link is not valid. Please check your code and try again.',
  'Your store could not complete this purchase. No charge was made — please try again.',
  'Purchases are not allowed on this device. Check your store account settings and try again.',
  'Your store could not accept this payment method. No charge was made.',
  'You already have this subscription. Open Creator offer in your profile to check it.',
  'Your store account is not eligible for this free month.',
  'Your store is still processing this purchase. Check back in a few minutes.',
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
    'This code is very popular right now. Please try again in an hour.': 'هذا الرمز مطلوب جدًا الآن. يرجى المحاولة مرة أخرى بعد ساعة.',
    'We are checking this offer for your account. Try the code again tomorrow.': 'نتحقق من هذا العرض لحسابك. جرّب الرمز مرة أخرى غدًا.',
    'Have a code?':
      'هل لديك رمز؟',
    'Friend or creator code':
      'رمز صديق أو رمز منشئ محتوى',
    'Codes are at least 4 characters. Check it, or leave it blank to continue.':
      'يتكوّن الرمز من 4 أحرف على الأقل. تحقق منه، أو اتركه فارغًا للمتابعة.',
    "This account is not eligible for another free creator offer. Contact support if you think this is a mistake.": "هذا الحساب غير مؤهل لعرض مجاني آخر من منشئ محتوى. تواصل مع الدعم إذا كنت تعتقد أن هذا خطأ.",
    "Verify your email before redeeming a creator offer.": "تحقق من بريدك الإلكتروني قبل استخدام عرض منشئ المحتوى.",
    "We could not check trial eligibility. Please try again later.": "تعذر التحقق من أهلية الفترة التجريبية. يرجى المحاولة لاحقًا.",

    'Your creator offer has ended': 'انتهى عرض منشئ المحتوى الخاص بك',
    'Your creator offer is confirmed': 'تم تأكيد عرض منشئ المحتوى الخاص بك',
    'Your free month is saved': 'تم حفظ شهرك المجاني',
    'Your free month starts {date} and ends {ends}.': 'يبدأ شهرك المجاني في {date} وينتهي في {ends}.',
    'Everything in Stash is free right now, so your month is saved for later.': 'كل شيء في Stash مجاني حاليًا، لذا احتفظنا بشهرك لوقت لاحق.',
    'Free Stash Pro from your creator. Enter the code they gave you.': 'احصل على Stash Pro مجانًا من منشئ المحتوى. أدخل الرمز الذي أعطاك إياه.',
    'Have a creator code?': 'هل لديك رمز منشئ محتوى؟',
    'Get one month of Stash Pro free with an eligible subscription. Review the renewal price before starting your trial.':
      'احصل على شهر واحد مجانًا من Stash Pro مع اشتراك مؤهل. راجع سعر التجديد قبل بدء الفترة التجريبية.',
    '{days} days of Stash Pro free with an eligible subscription. Review the renewal price before starting your trial.':
      'احصل على {days} أيام مجانًا من Stash Pro مع اشتراك مؤهل. راجع سعر التجديد قبل بدء الفترة التجريبية.',
    'One month of Stash Pro, free. This gift ends automatically with no charge.':
      'شهر واحد من Stash Pro، مجانًا. تنتهي هذه الهدية تلقائيًا دون أي رسوم.',
    '{days} days of Stash Pro, free. This gift ends automatically with no charge.':
      '{days} أيام من Stash Pro، مجانًا. تنتهي هذه الهدية تلقائيًا دون أي رسوم.',
    'From {creator} · {code}': 'من {creator} · {code}',
    'Your free month ends {date}.': 'ينتهي شهرك المجاني في {date}.',
    'Your free month ended {date}.': 'انتهى شهرك المجاني في {date}.',
    'Your free trial ends {date}.': 'تنتهي تجربتك المجانية في {date}.',
    'Your free trial ended {date}.': 'انتهت تجربتك المجانية في {date}.',
    'Offer access ends {date}.': 'ينتهي الوصول إلى العرض في {date}.',
    'Offer access ended {date}.': 'انتهى الوصول إلى العرض في {date}.',
    'Your subscription renews at the price confirmed in the store unless cancelled. Manage or cancel it in your store subscription settings.':
      'يتجدد اشتراكك بالسعر المؤكد في المتجر ما لم يتم إلغاؤه. يمكنك إدارته أو إلغاؤه من إعدادات الاشتراك في متجرك.',
    'Keeping Pro afterward is your choice. Any existing subscription keeps its own terms.':
      'الاستمرار في Pro بعد ذلك هو خيارك. يحتفظ أي اشتراك حالي بشروطه الخاصة.',
    'Creator code (optional)': 'رمز منشئ المحتوى (اختياري)',
    'e.g. CREATOR01': 'مثال: CREATOR01',
    'Available to eligible new subscribers. Your store checks eligibility. Entering a code alone does not start a subscription.':
      'متاح للمشتركين الجدد المؤهلين. يتحقق متجرك من الأهلية. إدخال الرمز وحده لا يبدأ اشتراكًا.',
    '1 month free, then {price} per {period}. Renews automatically until cancelled. Cancel in your store subscription settings before the trial ends to avoid a charge.':
      'شهر واحد مجانًا، ثم {price} لكل {period}. يتجدد تلقائيًا حتى الإلغاء. ألغِ من إعدادات الاشتراك في متجرك قبل انتهاء الفترة التجريبية لتجنب أي رسوم.',
    '{days} days free, then {price} per {period}. Renews automatically until cancelled. Cancel in your store subscription settings before the trial ends to avoid a charge.':
      '{days} أيام مجانًا، ثم {price} لكل {period}. يتجدد تلقائيًا حتى الإلغاء. ألغِ من إعدادات الاشتراك في متجرك قبل انتهاء الفترة التجريبية لتجنب أي رسوم.',
    'Waiting for your store to confirm the offer. Confirmation can take a moment.':
      'في انتظار تأكيد المتجر للعرض. قد يستغرق التأكيد بعض الوقت.',
    'Checking your offer…': 'جارٍ التحقق من عرضك…',
    'Start your free month': 'ابدأ شهرك المجاني',
    'Start your free trial': 'ابدأ تجربتك المجانية',
    'Redeem gift in App Store': 'استرد الهدية في App Store',
    'Check creator code': 'تحقق من رمز منشئ المحتوى',
    'Check redemption': 'تحقق من الاسترداد',
    'Refresh offer terms': 'تحديث شروط العرض',
    'Use a different code': 'استخدم رمزًا آخر',
    'Could not change your creator code. Please try again.': 'تعذّر تغيير رمز المبدع. حاول مرة أخرى.',
    "We'll keep this code with your plan while you create your account.":
      'سنحتفظ بهذا الرمز مع خطتك أثناء إنشاء حسابك.',
    'Continue without this offer': 'المتابعة بدون هذا العرض',
    'The renewal price changed since you last checked. The updated terms are shown above — review them, then start your free month.':
      'تغيّر سعر التجديد منذ آخر مرة تحققت فيها. الشروط المحدّثة موضحة أعلاه — راجعها، ثم ابدأ شهرك المجاني.',
    'The renewal price changed since you last checked. The updated terms are shown above — review them, then start your free trial.':
      'تغيّر سعر التجديد منذ آخر مرة تحققت فيها. الشروط المحدّثة موضحة أعلاه — راجعها، ثم ابدأ تجربتك المجانية.',
    'A creator offer is already linked to this account, so the code you entered was not applied. Only one creator offer can be used per account.':
      'يوجد عرض منشئ محتوى مرتبط بهذا الحساب بالفعل، لذلك لم يُطبّق الرمز الذي أدخلته. يمكن استخدام عرض منشئ محتوى واحد فقط لكل حساب.',
    'Already finished in your store? You can continue now. Your offer confirms in the background and will show under Creator offer in your profile.':
      'هل أكملت العملية في متجرك؟ يمكنك المتابعة الآن. سيتم تأكيد عرضك في الخلفية وسيظهر ضمن "عرض منشئ المحتوى" في ملفك الشخصي.',
    'Your creator offer': 'عرض منشئ المحتوى الخاص بك',
    'Enter a creator code, finish a redemption, or check when your free access ends.':
      'أدخل رمز منشئ محتوى أو أكمل عملية الاسترداد أو تحقق من موعد انتهاء وصولك المجاني.',
    'Creator offer': 'عرض منشئ المحتوى',
    'Redeem or skip your creator offer': 'استرد عرض منشئ المحتوى الخاص بك أو تخطَّه',
    'Your plan isn\'t saved yet. Finish your creator code above, or choose "Continue without this offer".':
      'لم تُحفظ خطتك بعد. أكمل رمز منشئ المحتوى أعلاه أو اختر "المتابعة بدون هذا العرض".',
    'Update Stash to review this subscription offer.': 'قم بتحديث Stash لمراجعة عرض الاشتراك هذا.',
    'Check the code from your creator and try again.':
      'تحقق من الرمز الذي حصلت عليه من منشئ المحتوى وحاول مرة أخرى.',
    'This creator code is not active right now.': 'هذا الرمز غير نشط حاليًا.',
    'This creator code becomes available on {date}, after the current free-Pro promotion ends.':
      'يصبح رمز منشئ المحتوى هذا متاحًا في {date}، بعد انتهاء عرض Pro المجاني الحالي.',
    'This creator code has reached its redemption limit.': 'وصل هذا الرمز إلى حد الاسترداد الخاص به.',
    'Too many attempts. Please try again in 15 minutes.':
      'عدد كبير جدًا من المحاولات. يرجى المحاولة مرة أخرى خلال 15 دقيقة.',
    'Creator offers are available during your first 30 days with Stash.':
      'تتوفر عروض منشئي المحتوى خلال أول 30 يومًا لك مع Stash.',
    'You already have paid or unlimited Pro access. This offer does not change your billing.':
      'لديك بالفعل وصول مدفوع أو غير محدود إلى Pro. لا يغيّر هذا العرض فوترتك.',
    'A creator offer is already linked to this account. Only one creator code can be used per account.':
      'يوجد عرض منشئ محتوى مرتبط بهذا الحساب بالفعل. يمكن استخدام رمز منشئ محتوى واحد فقط لكل حساب.',
    'You started this creator offer on another device. Open Stash on that device to finish it — an Apple offer cannot be completed on Google Play, or the other way round.':
      'بدأت عرض منشئ المحتوى هذا على جهاز آخر. افتح Stash على ذلك الجهاز لإكماله — لا يمكن إكمال عرض Apple على Google Play، أو العكس.',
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
    'This offer link is not valid. Please check your code and try again.':
      'رابط العرض هذا غير صالح. تحقق من الرمز وحاول مرة أخرى.',
    'Your store could not complete this purchase. No charge was made — please try again.':
      'تعذّر على متجرك إكمال عملية الشراء. لم يتم تحصيل أي رسوم — حاول مرة أخرى.',
    'Purchases are not allowed on this device. Check your store account settings and try again.':
      'عمليات الشراء غير مسموح بها على هذا الجهاز. تحقق من إعدادات حساب متجرك وحاول مرة أخرى.',
    'Your store could not accept this payment method. No charge was made.':
      'تعذّر على متجرك قبول طريقة الدفع هذه. لم يتم تحصيل أي رسوم.',
    'You already have this subscription. Open Creator offer in your profile to check it.':
      'لديك هذا الاشتراك بالفعل. افتح "عرض منشئ المحتوى" في ملفك الشخصي للتحقق منه.',
    'Your store account is not eligible for this free month.':
      'حساب متجرك غير مؤهل لهذا الشهر المجاني.',
    'Your store is still processing this purchase. Check back in a few minutes.':
      'لا يزال متجرك يعالج عملية الشراء هذه. تحقق مرة أخرى بعد بضع دقائق.',
    week: 'أسبوع',
    '2 months': 'شهرين',
    '3 months': '3 أشهر',
    '6 months': '6 أشهر',
  },
  de: {
    'This code is very popular right now. Please try again in an hour.': 'Dieser Code ist gerade sehr gefragt. Bitte versuche es in einer Stunde erneut.',
    'We are checking this offer for your account. Try the code again tomorrow.': 'Wir prüfen dieses Angebot für dein Konto. Versuche den Code morgen erneut.',
    'Have a code?':
      'Hast du einen Code?',
    'Friend or creator code':
      'Freundes- oder Creator-Code',
    'Codes are at least 4 characters. Check it, or leave it blank to continue.':
      'Codes haben mindestens 4 Zeichen. Prüfe ihn, oder lass das Feld leer, um fortzufahren.',
    "This account is not eligible for another free creator offer. Contact support if you think this is a mistake.": "Dieses Konto ist nicht für ein weiteres kostenloses Creator-Angebot berechtigt. Wende dich an den Support, wenn du dies für einen Fehler hältst.",
    "Verify your email before redeeming a creator offer.": "Bestätige deine E-Mail-Adresse, bevor du ein Creator-Angebot einlöst.",
    "We could not check trial eligibility. Please try again later.": "Die Berechtigung für den Testzeitraum konnte nicht geprüft werden. Bitte versuche es später erneut.",

    'Your creator offer has ended': 'Dein Creator-Angebot ist abgelaufen',
    'Your creator offer is confirmed': 'Dein Creator-Angebot ist bestätigt',
    'Your free month is saved': 'Dein Gratismonat ist gesichert',
    'Your free month starts {date} and ends {ends}.': 'Dein Gratismonat startet am {date} und endet am {ends}.',
    'Everything in Stash is free right now, so your month is saved for later.': 'In Stash ist gerade alles kostenlos, deshalb heben wir deinen Monat für später auf.',
    'Free Stash Pro from your creator. Enter the code they gave you.': 'Stash Pro gratis von deinem Creator. Gib den Code ein, den du bekommen hast.',
    'Have a creator code?': 'Hast du einen Creator-Code?',
    'Get one month of Stash Pro free with an eligible subscription. Review the renewal price before starting your trial.':
      'Erhalte 1 Monat Stash Pro gratis mit einem berechtigten Abo. Prüfe den Verlängerungspreis, bevor du deine Testphase startest.',
    '{days} days of Stash Pro free with an eligible subscription. Review the renewal price before starting your trial.':
      'Erhalte {days} Tage Stash Pro gratis mit einem berechtigten Abo. Prüfe den Verlängerungspreis, bevor du deine Testphase startest.',
    'One month of Stash Pro, free. This gift ends automatically with no charge.':
      '1 Monat Stash Pro, gratis. Dieses Geschenk endet automatisch, ohne Kosten.',
    '{days} days of Stash Pro, free. This gift ends automatically with no charge.':
      '{days} Tage Stash Pro, gratis. Dieses Geschenk endet automatisch, ohne Kosten.',
    'From {creator} · {code}': 'Von {creator} · {code}',
    'Your free month ends {date}.': 'Dein Gratismonat endet am {date}.',
    'Your free month ended {date}.': 'Dein Gratismonat endete am {date}.',
    'Your free trial ends {date}.': 'Deine kostenlose Testphase endet am {date}.',
    'Your free trial ended {date}.': 'Deine kostenlose Testphase endete am {date}.',
    'Offer access ends {date}.': 'Der Zugang zum Angebot endet am {date}.',
    'Offer access ended {date}.': 'Der Zugang zum Angebot endete am {date}.',
    'Your subscription renews at the price confirmed in the store unless cancelled. Manage or cancel it in your store subscription settings.':
      'Dein Abo verlängert sich zum im Store bestätigten Preis, sofern du es nicht kündigst. Verwalte oder kündige es in deinen Store-Abo-Einstellungen.',
    'Keeping Pro afterward is your choice. Any existing subscription keeps its own terms.':
      'Ob du Pro danach behältst, ist deine Entscheidung. Ein bestehendes Abo behält seine eigenen Bedingungen.',
    'Creator code (optional)': 'Creator-Code (optional)',
    'e.g. CREATOR01': 'z. B. CREATOR01',
    'Available to eligible new subscribers. Your store checks eligibility. Entering a code alone does not start a subscription.':
      'Verfügbar für berechtigte Neuabonnenten. Dein Store prüft die Berechtigung. Das bloße Eingeben eines Codes startet kein Abo.',
    '1 month free, then {price} per {period}. Renews automatically until cancelled. Cancel in your store subscription settings before the trial ends to avoid a charge.':
      '1 Monat gratis, danach {price} pro {period}. Verlängert sich automatisch bis zur Kündigung. Kündige in deinen Store-Abo-Einstellungen, bevor die Testphase endet, um Kosten zu vermeiden.',
    '{days} days free, then {price} per {period}. Renews automatically until cancelled. Cancel in your store subscription settings before the trial ends to avoid a charge.':
      '{days} Tage gratis, danach {price} pro {period}. Verlängert sich automatisch bis zur Kündigung. Kündige in deinen Store-Abo-Einstellungen, bevor die Testphase endet, um Kosten zu vermeiden.',
    'Waiting for your store to confirm the offer. Confirmation can take a moment.':
      'Warte auf die Bestätigung des Angebots durch deinen Store. Die Bestätigung kann einen Moment dauern.',
    'Checking your offer…': 'Dein Angebot wird geprüft…',
    'Start your free month': 'Starte deinen Gratismonat',
    'Start your free trial': 'Starte deine kostenlose Testphase',
    'Redeem gift in App Store': 'Geschenk im App Store einlösen',
    'Check creator code': 'Creator-Code prüfen',
    'Check redemption': 'Einlösung prüfen',
    'Refresh offer terms': 'Angebotsbedingungen aktualisieren',
    'Use a different code': 'Anderen Code verwenden',
    'Could not change your creator code. Please try again.': 'Dein Creator-Code konnte nicht geändert werden. Bitte versuche es erneut.',
    "We'll keep this code with your plan while you create your account.":
      'Wir bewahren diesen Code bei deinem Plan auf, während du dein Konto erstellst.',
    'Continue without this offer': 'Ohne dieses Angebot fortfahren',
    'The renewal price changed since you last checked. The updated terms are shown above — review them, then start your free month.':
      'Der Verlängerungspreis hat sich seit deiner letzten Prüfung geändert. Die aktualisierten Bedingungen stehen oben — prüfe sie und starte dann deinen Gratismonat.',
    'The renewal price changed since you last checked. The updated terms are shown above — review them, then start your free trial.':
      'Der Verlängerungspreis hat sich seit deiner letzten Prüfung geändert. Die aktualisierten Bedingungen stehen oben — prüfe sie und starte dann deine kostenlose Testphase.',
    'A creator offer is already linked to this account, so the code you entered was not applied. Only one creator offer can be used per account.':
      'Mit diesem Konto ist bereits ein Creator-Angebot verknüpft, daher wurde dein eingegebener Code nicht angewendet. Pro Konto kann nur ein Creator-Angebot genutzt werden.',
    'Already finished in your store? You can continue now. Your offer confirms in the background and will show under Creator offer in your profile.':
      'Im Store schon abgeschlossen? Du kannst jetzt fortfahren. Dein Angebot wird im Hintergrund bestätigt und erscheint unter „Creator-Angebot“ in deinem Profil.',
    'Your creator offer': 'Dein Creator-Angebot',
    'Enter a creator code, finish a redemption, or check when your free access ends.':
      'Gib einen Creator-Code ein, schließe eine Einlösung ab oder prüfe, wann dein kostenloser Zugang endet.',
    'Creator offer': 'Creator-Angebot',
    'Redeem or skip your creator offer': 'Löse dein Creator-Angebot ein oder überspringe es',
    'Your plan isn\'t saved yet. Finish your creator code above, or choose "Continue without this offer".':
      'Dein Plan ist noch nicht gespeichert. Schließe oben deinen Creator-Code ab oder wähle „Ohne dieses Angebot fortfahren“.',
    'Update Stash to review this subscription offer.': 'Aktualisiere Stash, um dieses Abo-Angebot zu überprüfen.',
    'Check the code from your creator and try again.': 'Überprüfe den Code deines Creators und versuche es erneut.',
    'This creator code is not active right now.': 'Dieser Creator-Code ist derzeit nicht aktiv.',
    'This creator code becomes available on {date}, after the current free-Pro promotion ends.':
      'Dieser Creator-Code ist ab dem {date} verfügbar, nachdem die aktuelle kostenlose Pro-Aktion endet.',
    'This creator code has reached its redemption limit.': 'Dieser Creator-Code hat sein Einlöselimit erreicht.',
    'Too many attempts. Please try again in 15 minutes.': 'Zu viele Versuche. Bitte versuche es in 15 Minuten erneut.',
    'Creator offers are available during your first 30 days with Stash.':
      'Creator-Angebote sind während deiner ersten 30 Tage mit Stash verfügbar.',
    'You already have paid or unlimited Pro access. This offer does not change your billing.':
      'Du hast bereits bezahlten oder unbegrenzten Pro-Zugang. Dieses Angebot ändert nichts an deiner Abrechnung.',
    'A creator offer is already linked to this account. Only one creator code can be used per account.':
      'Mit diesem Konto ist bereits ein Creator-Angebot verknüpft. Pro Konto kann nur ein Creator-Code genutzt werden.',
    'You started this creator offer on another device. Open Stash on that device to finish it — an Apple offer cannot be completed on Google Play, or the other way round.':
      'Du hast dieses Creator-Angebot auf einem anderen Gerät begonnen. Öffne Stash auf diesem Gerät, um es abzuschließen — ein Apple-Angebot kann nicht bei Google Play abgeschlossen werden und umgekehrt.',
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
    'This offer link is not valid. Please check your code and try again.':
      'Dieser Angebotslink ist ungültig. Prüfe deinen Code und versuche es erneut.',
    'Your store could not complete this purchase. No charge was made — please try again.':
      'Dein Store konnte diesen Kauf nicht abschließen. Es wurde nichts berechnet — bitte versuche es erneut.',
    'Purchases are not allowed on this device. Check your store account settings and try again.':
      'Käufe sind auf diesem Gerät nicht erlaubt. Prüfe die Einstellungen deines Store-Kontos und versuche es erneut.',
    'Your store could not accept this payment method. No charge was made.':
      'Dein Store konnte diese Zahlungsmethode nicht akzeptieren. Es wurde nichts berechnet.',
    'You already have this subscription. Open Creator offer in your profile to check it.':
      'Du hast dieses Abo bereits. Öffne „Creator-Angebot“ in deinem Profil, um es zu prüfen.',
    'Your store account is not eligible for this free month.':
      'Dein Store-Konto ist für diesen Gratismonat nicht berechtigt.',
    'Your store is still processing this purchase. Check back in a few minutes.':
      'Dein Store verarbeitet diesen Kauf noch. Prüfe ihn in ein paar Minuten erneut.',
    week: 'Woche',
    '2 months': '2 Monate',
    '3 months': '3 Monate',
    '6 months': '6 Monate',
  },
  fr: {
    'This code is very popular right now. Please try again in an hour.': 'Ce code est très demandé en ce moment. Réessaie dans une heure.',
    'We are checking this offer for your account. Try the code again tomorrow.': 'Nous vérifions cette offre pour ton compte. Réessaie le code demain.',
    'Have a code?':
      'Tu as un code ?',
    'Friend or creator code':
      'Code ami ou créateur',
    'Codes are at least 4 characters. Check it, or leave it blank to continue.':
      'Les codes font au moins 4 caractères. Vérifie-le, ou laisse le champ vide pour continuer.',
    "This account is not eligible for another free creator offer. Contact support if you think this is a mistake.": "Ce compte ne peut pas bénéficier d’une autre offre créateur gratuite. Contacte l’assistance si tu penses qu’il s’agit d’une erreur.",
    "Verify your email before redeeming a creator offer.": "Vérifie ton adresse e-mail avant d’utiliser une offre créateur.",
    "We could not check trial eligibility. Please try again later.": "Nous n’avons pas pu vérifier ton éligibilité à l’essai. Réessaie plus tard.",

    'Your creator offer has ended': 'Ton offre créateur a expiré',
    'Your creator offer is confirmed': 'Ton offre créateur est confirmée',
    'Your free month is saved': 'Ton mois gratuit est réservé',
    'Your free month starts {date} and ends {ends}.': 'Ton mois gratuit commence le {date} et se termine le {ends}.',
    'Everything in Stash is free right now, so your month is saved for later.': 'Tout est gratuit dans Stash en ce moment, ton mois est donc gardé pour plus tard.',
    'Free Stash Pro from your creator. Enter the code they gave you.': 'Stash Pro offert par ton créateur. Saisis le code qu\'il t\'a donné.',
    'Have a creator code?': 'Tu as un code créateur ?',
    'Get one month of Stash Pro free with an eligible subscription. Review the renewal price before starting your trial.':
      'Obtiens 1 mois de Stash Pro gratuit avec un abonnement éligible. Vérifie le prix de renouvellement avant de démarrer ton essai.',
    '{days} days of Stash Pro free with an eligible subscription. Review the renewal price before starting your trial.':
      'Obtiens {days} jours de Stash Pro gratuits avec un abonnement éligible. Vérifie le prix de renouvellement avant de démarrer ton essai.',
    'One month of Stash Pro, free. This gift ends automatically with no charge.':
      '1 mois de Stash Pro, gratuit. Ce cadeau prend fin automatiquement, sans frais.',
    '{days} days of Stash Pro, free. This gift ends automatically with no charge.':
      '{days} jours de Stash Pro, gratuits. Ce cadeau prend fin automatiquement, sans frais.',
    'From {creator} · {code}': 'De {creator} · {code}',
    'Your free month ends {date}.': 'Ton mois gratuit se termine le {date}.',
    'Your free month ended {date}.': 'Ton mois gratuit s’est terminé le {date}.',
    'Your free trial ends {date}.': 'Ton essai gratuit se termine le {date}.',
    'Your free trial ended {date}.': 'Ton essai gratuit s’est terminé le {date}.',
    'Offer access ends {date}.': "L'accès à l'offre se termine le {date}.",
    'Offer access ended {date}.': "L'accès à l'offre s’est terminé le {date}.",
    'Your subscription renews at the price confirmed in the store unless cancelled. Manage or cancel it in your store subscription settings.':
      "Ton abonnement se renouvelle au prix confirmé dans le store, sauf annulation. Gère-le ou annule-le dans les paramètres d'abonnement de ton store.",
    'Keeping Pro afterward is your choice. Any existing subscription keeps its own terms.':
      'Conserver Pro par la suite est ton choix. Tout abonnement existant conserve ses propres conditions.',
    'Creator code (optional)': 'Code créateur (facultatif)',
    'e.g. CREATOR01': 'p. ex. CREATOR01',
    'Available to eligible new subscribers. Your store checks eligibility. Entering a code alone does not start a subscription.':
      "Disponible pour les nouveaux abonnés éligibles. Ton store vérifie l'éligibilité. Saisir un code seul ne démarre pas d'abonnement.",
    '1 month free, then {price} per {period}. Renews automatically until cancelled. Cancel in your store subscription settings before the trial ends to avoid a charge.':
      "1 mois gratuit, puis {price} par {period}. Renouvellement automatique jusqu'à annulation. Annule dans les paramètres d'abonnement de ton store avant la fin de l'essai pour éviter des frais.",
    '{days} days free, then {price} per {period}. Renews automatically until cancelled. Cancel in your store subscription settings before the trial ends to avoid a charge.':
      '{days} jours gratuits, puis {price} par {period}. Renouvellement automatique jusqu\'à annulation. Annule dans les paramètres d\'abonnement de ton store avant la fin de l\'essai pour éviter des frais.',
    'Waiting for your store to confirm the offer. Confirmation can take a moment.':
      'En attente de la confirmation de l’offre par ton store. La confirmation peut prendre un moment.',
    'Checking your offer…': 'Vérification de ton offre…',
    'Start your free month': 'Démarrer ton mois gratuit',
    'Start your free trial': 'Démarrer ton essai gratuit',
    'Redeem gift in App Store': "Utiliser le cadeau dans l'App Store",
    'Check creator code': 'Vérifier le code créateur',
    'Check redemption': "Vérifier l'utilisation",
    'Refresh offer terms': "Actualiser les conditions de l'offre",
    'Use a different code': 'Utiliser un autre code',
    'Could not change your creator code. Please try again.': 'Impossible de changer ton code créateur. Réessaie.',
    "We'll keep this code with your plan while you create your account.":
      'Nous conserverons ce code avec ton plan pendant que tu crées ton compte.',
    'Continue without this offer': 'Continuer sans cette offre',
    'The renewal price changed since you last checked. The updated terms are shown above — review them, then start your free month.':
      'Le prix de renouvellement a changé depuis ta dernière vérification. Les conditions mises à jour sont affichées ci-dessus — consulte-les, puis démarre ton mois gratuit.',
    'The renewal price changed since you last checked. The updated terms are shown above — review them, then start your free trial.':
      'Le prix de renouvellement a changé depuis ta dernière vérification. Les conditions mises à jour sont affichées ci-dessus — consulte-les, puis démarre ton essai gratuit.',
    'A creator offer is already linked to this account, so the code you entered was not applied. Only one creator offer can be used per account.':
      'Une offre créateur est déjà liée à ce compte ; le code saisi n’a donc pas été appliqué. Une seule offre créateur peut être utilisée par compte.',
    'Already finished in your store? You can continue now. Your offer confirms in the background and will show under Creator offer in your profile.':
      'Déjà terminé dans ton store ? Tu peux continuer dès maintenant. Ton offre sera confirmée en arrière-plan et apparaîtra sous « Offre créateur » dans ton profil.',
    'Your creator offer': 'Ton offre créateur',
    'Enter a creator code, finish a redemption, or check when your free access ends.':
      'Saisis un code créateur, termine une utilisation ou vérifie quand ton accès gratuit se termine.',
    'Creator offer': 'Offre créateur',
    'Redeem or skip your creator offer': 'Utilise ou ignore ton offre créateur',
    'Your plan isn\'t saved yet. Finish your creator code above, or choose "Continue without this offer".':
      'Ton plan n’est pas encore enregistré. Termine ton code créateur ci-dessus ou choisis « Continuer sans cette offre ».',
    'Update Stash to review this subscription offer.': "Mets à jour Stash pour consulter cette offre d'abonnement.",
    'Check the code from your creator and try again.': 'Vérifie le code de ton créateur et réessaie.',
    'This creator code is not active right now.': "Ce code créateur n'est pas actif pour le moment.",
    'This creator code becomes available on {date}, after the current free-Pro promotion ends.':
      'Ce code créateur sera disponible le {date}, après la fin de la promotion Pro gratuite actuelle.',
    'This creator code has reached its redemption limit.': "Ce code créateur a atteint sa limite d'utilisation.",
    'Too many attempts. Please try again in 15 minutes.': 'Trop de tentatives. Réessaie dans 15 minutes.',
    'Creator offers are available during your first 30 days with Stash.':
      'Les offres créateurs sont disponibles pendant tes 30 premiers jours avec Stash.',
    'You already have paid or unlimited Pro access. This offer does not change your billing.':
      "Tu disposes déjà d'un accès Pro payant ou illimité. Cette offre ne modifie pas ta facturation.",
    'A creator offer is already linked to this account. Only one creator code can be used per account.':
      'Une offre créateur est déjà liée à ce compte. Un seul code créateur peut être utilisé par compte.',
    'You started this creator offer on another device. Open Stash on that device to finish it — an Apple offer cannot be completed on Google Play, or the other way round.':
      'Tu as commencé cette offre créateur sur un autre appareil. Ouvre Stash sur cet appareil pour la terminer — une offre Apple ne peut pas être finalisée sur Google Play, ni l’inverse.',
    'This code is not available on your device yet.': "Ce code n'est pas encore disponible sur ton appareil.",
    'Sign in to redeem your creator code.': 'Connecte-toi pour utiliser ton code créateur.',
    'Your account is still being set up. Please try again shortly.':
      'Ton compte est encore en cours de configuration. Réessaie sous peu.',
    'Could not redeem your creator offer. Please try again.': 'Impossible d’utiliser ton offre créateur. Réessaie.',
    'Please check your connection and try again.': 'Vérifie ta connexion et réessaie.',
    'Could not check your creator offer. Please try again.': 'Impossible de vérifier ton offre créateur. Réessaie.',
    'Could not confirm the offer end date. Please try again.':
      "Impossible de confirmer la date de fin de l'offre. Réessaie.",
    'Redeem this offer in the installed Stash app.': "Utilise cette offre dans l'application Stash installée.",
    'Your account is still connecting. Please try again.':
      'Ton compte est encore en train de se connecter. Réessaie.',
    'Could not redeem your code. Please try again.': 'Impossible d’utiliser ton code. Réessaie.',
    'This trial is not configured yet.': "Cet essai n'est pas encore configuré.",
    'This subscription is unavailable in your store.': "Cet abonnement n'est pas disponible dans ton store.",
    'This free month is not available for your Google Play account. No purchase was started.':
      "Ce mois gratuit n'est pas disponible pour ton compte Google Play. Aucun achat n'a été démarré.",
    'Subscription terms are unavailable. Please try again later.':
      "Les conditions d'abonnement ne sont pas disponibles. Réessaie plus tard.",
    'Subscription terms changed. Check your code again to review them.':
      "Les conditions d'abonnement ont changé. Vérifie à nouveau ton code pour les consulter.",
    'Check your creator code first.': "Vérifie d'abord ton code créateur.",
    'This offer is unavailable on your device.': "Cette offre n'est pas disponible sur ton appareil.",
    'This offer link is not valid. Please check your code and try again.':
      'Ce lien d’offre n’est pas valide. Vérifie ton code et réessaie.',
    'Your store could not complete this purchase. No charge was made — please try again.':
      'Ton store n’a pas pu finaliser cet achat. Aucun montant n’a été débité — réessaie.',
    'Purchases are not allowed on this device. Check your store account settings and try again.':
      'Les achats ne sont pas autorisés sur cet appareil. Vérifie les paramètres de ton compte du store et réessaie.',
    'Your store could not accept this payment method. No charge was made.':
      'Ton store n’a pas pu accepter ce moyen de paiement. Aucun montant n’a été débité.',
    'You already have this subscription. Open Creator offer in your profile to check it.':
      'Tu as déjà cet abonnement. Ouvre « Offre créateur » dans ton profil pour le vérifier.',
    'Your store account is not eligible for this free month.':
      'Ton compte du store n’est pas éligible à ce mois gratuit.',
    'Your store is still processing this purchase. Check back in a few minutes.':
      'Ton store traite encore cet achat. Vérifie à nouveau dans quelques minutes.',
    week: 'semaine',
    '2 months': '2 mois',
    '3 months': '3 mois',
    '6 months': '6 mois',
  },
  es: {
    'This code is very popular right now. Please try again in an hour.': 'Este código está muy solicitado ahora mismo. Vuelve a intentarlo en una hora.',
    'We are checking this offer for your account. Try the code again tomorrow.': 'Estamos revisando esta oferta para tu cuenta. Vuelve a probar el código mañana.',
    'Have a code?':
      '¿Tienes un código?',
    'Friend or creator code':
      'Código de amistad o de creador',
    'Codes are at least 4 characters. Check it, or leave it blank to continue.':
      'Los códigos tienen al menos 4 caracteres. Revísalo, o déjalo en blanco para continuar.',
    "This account is not eligible for another free creator offer. Contact support if you think this is a mistake.": "Esta cuenta no puede recibir otra oferta gratuita de creador. Contacta con soporte si crees que es un error.",
    "Verify your email before redeeming a creator offer.": "Verifica tu correo electrónico antes de canjear una oferta de creador.",
    "We could not check trial eligibility. Please try again later.": "No pudimos comprobar si puedes acceder a la prueba. Inténtalo de nuevo más tarde.",

    'Your creator offer has ended': 'Tu oferta de creador ha finalizado',
    'Your creator offer is confirmed': 'Tu oferta de creador está confirmada',
    'Your free month is saved': 'Tu mes gratis está guardado',
    'Your free month starts {date} and ends {ends}.': 'Tu mes gratis empieza el {date} y termina el {ends}.',
    'Everything in Stash is free right now, so your month is saved for later.': 'Ahora mismo todo en Stash es gratis, así que guardamos tu mes para más adelante.',
    'Free Stash Pro from your creator. Enter the code they gave you.': 'Stash Pro gratis de tu creador. Introduce el código que te dio.',
    'Have a creator code?': '¿Tienes un código de creador?',
    'Get one month of Stash Pro free with an eligible subscription. Review the renewal price before starting your trial.':
      'Consigue 1 mes de Stash Pro gratis con una suscripción elegible. Revisa el precio de renovación antes de iniciar tu prueba.',
    '{days} days of Stash Pro free with an eligible subscription. Review the renewal price before starting your trial.':
      'Consigue {days} días de Stash Pro gratis con una suscripción elegible. Revisa el precio de renovación antes de iniciar tu prueba.',
    'One month of Stash Pro, free. This gift ends automatically with no charge.':
      '1 mes de Stash Pro, gratis. Este regalo termina automáticamente sin ningún cargo.',
    '{days} days of Stash Pro, free. This gift ends automatically with no charge.':
      '{days} días de Stash Pro, gratis. Este regalo termina automáticamente sin ningún cargo.',
    'From {creator} · {code}': 'De {creator} · {code}',
    'Your free month ends {date}.': 'Tu mes gratis termina el {date}.',
    'Your free month ended {date}.': 'Tu mes gratis terminó el {date}.',
    'Your free trial ends {date}.': 'Tu prueba gratis termina el {date}.',
    'Your free trial ended {date}.': 'Tu prueba gratis terminó el {date}.',
    'Offer access ends {date}.': 'El acceso a la oferta termina el {date}.',
    'Offer access ended {date}.': 'El acceso a la oferta terminó el {date}.',
    'Your subscription renews at the price confirmed in the store unless cancelled. Manage or cancel it in your store subscription settings.':
      'Tu suscripción se renueva al precio confirmado en la tienda, a menos que la canceles. Gestiónala o cancélala en la configuración de suscripciones de tu tienda.',
    'Keeping Pro afterward is your choice. Any existing subscription keeps its own terms.':
      'Conservar Pro después es tu elección. Cualquier suscripción existente mantiene sus propias condiciones.',
    'Creator code (optional)': 'Código de creador (opcional)',
    'e.g. CREATOR01': 'p. ej., CREATOR01',
    'Available to eligible new subscribers. Your store checks eligibility. Entering a code alone does not start a subscription.':
      'Disponible para nuevos suscriptores elegibles. Tu tienda verifica la elegibilidad. Introducir un código por sí solo no inicia una suscripción.',
    '1 month free, then {price} per {period}. Renews automatically until cancelled. Cancel in your store subscription settings before the trial ends to avoid a charge.':
      '1 mes gratis, luego {price} por {period}. Se renueva automáticamente hasta que lo canceles. Cancela en la configuración de suscripciones de tu tienda antes de que termine la prueba para evitar un cargo.',
    '{days} days free, then {price} per {period}. Renews automatically until cancelled. Cancel in your store subscription settings before the trial ends to avoid a charge.':
      '{days} días gratis, luego {price} por {period}. Se renueva automáticamente hasta que lo canceles. Cancela en la configuración de suscripciones de tu tienda antes de que termine la prueba para evitar un cargo.',
    'Waiting for your store to confirm the offer. Confirmation can take a moment.':
      'Esperando a que tu tienda confirme la oferta. La confirmación puede tardar un momento.',
    'Checking your offer…': 'Comprobando tu oferta…',
    'Start your free month': 'Inicia tu mes gratis',
    'Start your free trial': 'Inicia tu prueba gratis',
    'Redeem gift in App Store': 'Canjear el regalo en App Store',
    'Check creator code': 'Comprobar código de creador',
    'Check redemption': 'Comprobar el canje',
    'Refresh offer terms': 'Actualizar las condiciones de la oferta',
    'Use a different code': 'Usar otro código',
    'Could not change your creator code. Please try again.': 'No se pudo cambiar tu código de creador. Inténtalo de nuevo.',
    "We'll keep this code with your plan while you create your account.":
      'Guardaremos este código con tu plan mientras creas tu cuenta.',
    'Continue without this offer': 'Continuar sin esta oferta',
    'The renewal price changed since you last checked. The updated terms are shown above — review them, then start your free month.':
      'El precio de renovación ha cambiado desde la última vez que lo comprobaste. Las condiciones actualizadas aparecen arriba — revísalas y después inicia tu mes gratis.',
    'The renewal price changed since you last checked. The updated terms are shown above — review them, then start your free trial.':
      'El precio de renovación ha cambiado desde la última vez que lo comprobaste. Las condiciones actualizadas aparecen arriba — revísalas y después inicia tu prueba gratis.',
    'A creator offer is already linked to this account, so the code you entered was not applied. Only one creator offer can be used per account.':
      'Ya hay una oferta de creador vinculada a esta cuenta, por lo que no se aplicó el código que introdujiste. Solo se puede usar una oferta de creador por cuenta.',
    'Already finished in your store? You can continue now. Your offer confirms in the background and will show under Creator offer in your profile.':
      '¿Ya lo has completado en tu tienda? Puedes continuar ahora. Tu oferta se confirmará en segundo plano y aparecerá en «Oferta de creador» en tu perfil.',
    'Your creator offer': 'Tu oferta de creador',
    'Enter a creator code, finish a redemption, or check when your free access ends.':
      'Introduce un código de creador, termina un canje o comprueba cuándo finaliza tu acceso gratuito.',
    'Creator offer': 'Oferta de creador',
    'Redeem or skip your creator offer': 'Canjea u omite tu oferta de creador',
    'Your plan isn\'t saved yet. Finish your creator code above, or choose "Continue without this offer".':
      'Tu plan aún no está guardado. Termina el código de creador de arriba o elige «Continuar sin esta oferta».',
    'Update Stash to review this subscription offer.': 'Actualiza Stash para revisar esta oferta de suscripción.',
    'Check the code from your creator and try again.': 'Comprueba el código de tu creador e inténtalo de nuevo.',
    'This creator code is not active right now.': 'Este código de creador no está activo en este momento.',
    'This creator code becomes available on {date}, after the current free-Pro promotion ends.':
      'Este código de creador estará disponible el {date}, cuando termine la promoción Pro gratuita actual.',
    'This creator code has reached its redemption limit.': 'Este código de creador ha alcanzado su límite de canjes.',
    'Too many attempts. Please try again in 15 minutes.': 'Demasiados intentos. Vuelve a intentarlo en 15 minutos.',
    'Creator offers are available during your first 30 days with Stash.':
      'Las ofertas de creador están disponibles durante tus primeros 30 días con Stash.',
    'You already have paid or unlimited Pro access. This offer does not change your billing.':
      'Ya tienes acceso Pro de pago o ilimitado. Esta oferta no cambia tu facturación.',
    'A creator offer is already linked to this account. Only one creator code can be used per account.':
      'Ya hay una oferta de creador vinculada a esta cuenta. Solo se puede usar un código de creador por cuenta.',
    'You started this creator offer on another device. Open Stash on that device to finish it — an Apple offer cannot be completed on Google Play, or the other way round.':
      'Iniciaste esta oferta de creador en otro dispositivo. Abre Stash en ese dispositivo para terminarla — una oferta de Apple no se puede completar en Google Play, ni al revés.',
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
    'This offer link is not valid. Please check your code and try again.':
      'Este enlace de oferta no es válido. Comprueba tu código e inténtalo de nuevo.',
    'Your store could not complete this purchase. No charge was made — please try again.':
      'Tu tienda no pudo completar esta compra. No se realizó ningún cargo — inténtalo de nuevo.',
    'Purchases are not allowed on this device. Check your store account settings and try again.':
      'No se permiten compras en este dispositivo. Comprueba la configuración de tu cuenta de la tienda e inténtalo de nuevo.',
    'Your store could not accept this payment method. No charge was made.':
      'Tu tienda no pudo aceptar este método de pago. No se realizó ningún cargo.',
    'You already have this subscription. Open Creator offer in your profile to check it.':
      'Ya tienes esta suscripción. Abre «Oferta de creador» en tu perfil para comprobarla.',
    'Your store account is not eligible for this free month.':
      'Tu cuenta de la tienda no cumple los requisitos para este mes gratis.',
    'Your store is still processing this purchase. Check back in a few minutes.':
      'Tu tienda aún está procesando esta compra. Vuelve a comprobarlo en unos minutos.',
    week: 'semana',
    '2 months': '2 meses',
    '3 months': '3 meses',
    '6 months': '6 meses',
  },
  it: {
    'This code is very popular right now. Please try again in an hour.': 'Questo codice è molto richiesto in questo momento. Riprova tra un\'ora.',
    'We are checking this offer for your account. Try the code again tomorrow.': 'Stiamo verificando questa offerta per il tuo account. Riprova il codice domani.',
    'Have a code?':
      'Hai un codice?',
    'Friend or creator code':
      'Codice amico o creator',
    'Codes are at least 4 characters. Check it, or leave it blank to continue.':
      'I codici hanno almeno 4 caratteri. Controllalo, oppure lascialo vuoto per continuare.',
    "This account is not eligible for another free creator offer. Contact support if you think this is a mistake.": "Questo account non può ricevere un’altra offerta gratuita di un creator. Contatta l’assistenza se pensi che sia un errore.",
    "Verify your email before redeeming a creator offer.": "Verifica il tuo indirizzo email prima di riscattare un’offerta creator.",
    "We could not check trial eligibility. Please try again later.": "Non è stato possibile verificare l’idoneità alla prova. Riprova più tardi.",

    'Your creator offer has ended': 'La tua offerta creator è terminata',
    'Your creator offer is confirmed': 'La tua offerta creator è confermata',
    'Your free month is saved': 'Il tuo mese gratis è al sicuro',
    'Your free month starts {date} and ends {ends}.': 'Il tuo mese gratis inizia il {date} e finisce il {ends}.',
    'Everything in Stash is free right now, so your month is saved for later.': 'In questo momento tutto in Stash è gratis, quindi il tuo mese è conservato per dopo.',
    'Free Stash Pro from your creator. Enter the code they gave you.': 'Stash Pro gratis dal tuo creator. Inserisci il codice che ti ha dato.',
    'Have a creator code?': 'Hai un codice creator?',
    'Get one month of Stash Pro free with an eligible subscription. Review the renewal price before starting your trial.':
      "Ottieni 1 mese di Stash Pro gratis con un abbonamento idoneo. Controlla il prezzo di rinnovo prima di avviare la prova.",
    '{days} days of Stash Pro free with an eligible subscription. Review the renewal price before starting your trial.':
      'Ottieni {days} giorni di Stash Pro gratis con un abbonamento idoneo. Controlla il prezzo di rinnovo prima di avviare la prova.',
    'One month of Stash Pro, free. This gift ends automatically with no charge.':
      '1 mese di Stash Pro, gratis. Questo regalo termina automaticamente senza alcun addebito.',
    '{days} days of Stash Pro, free. This gift ends automatically with no charge.':
      '{days} giorni di Stash Pro, gratis. Questo regalo termina automaticamente senza alcun addebito.',
    'From {creator} · {code}': 'Da {creator} · {code}',
    'Your free month ends {date}.': 'Il tuo mese gratuito termina il {date}.',
    'Your free month ended {date}.': 'Il tuo mese gratuito è terminato il {date}.',
    'Your free trial ends {date}.': 'La tua prova gratuita termina il {date}.',
    'Your free trial ended {date}.': 'La tua prova gratuita è terminata il {date}.',
    'Offer access ends {date}.': "L'accesso all'offerta termina il {date}.",
    'Offer access ended {date}.': "L'accesso all'offerta è terminato il {date}.",
    'Your subscription renews at the price confirmed in the store unless cancelled. Manage or cancel it in your store subscription settings.':
      'Il tuo abbonamento si rinnova al prezzo confermato nello store, salvo disdetta. Gestiscilo o disdicilo nelle impostazioni degli abbonamenti del tuo store.',
    'Keeping Pro afterward is your choice. Any existing subscription keeps its own terms.':
      'Mantenere Pro in seguito è una tua scelta. Qualsiasi abbonamento esistente mantiene le proprie condizioni.',
    'Creator code (optional)': 'Codice creator (facoltativo)',
    'e.g. CREATOR01': 'ad es. CREATOR01',
    'Available to eligible new subscribers. Your store checks eligibility. Entering a code alone does not start a subscription.':
      "Disponibile per i nuovi abbonati idonei. Il tuo store verifica l'idoneità. Inserire solo il codice non avvia un abbonamento.",
    '1 month free, then {price} per {period}. Renews automatically until cancelled. Cancel in your store subscription settings before the trial ends to avoid a charge.':
      "1 mese gratis, poi {price} ogni {period}. Si rinnova automaticamente fino alla disdetta. Disdici nelle impostazioni degli abbonamenti del tuo store prima della fine della prova per evitare un addebito.",
    '{days} days free, then {price} per {period}. Renews automatically until cancelled. Cancel in your store subscription settings before the trial ends to avoid a charge.':
      '{days} giorni gratis, poi {price} ogni {period}. Si rinnova automaticamente fino alla disdetta. Disdici nelle impostazioni degli abbonamenti del tuo store prima della fine della prova per evitare un addebito.',
    'Waiting for your store to confirm the offer. Confirmation can take a moment.':
      'In attesa che il tuo store confermi l’offerta. La conferma può richiedere qualche istante.',
    'Checking your offer…': 'Verifica della tua offerta in corso…',
    'Start your free month': 'Avvia il tuo mese gratuito',
    'Start your free trial': 'Avvia la tua prova gratuita',
    'Redeem gift in App Store': 'Riscatta il regalo su App Store',
    'Check creator code': 'Controlla codice creator',
    'Check redemption': 'Controlla il riscatto',
    'Refresh offer terms': "Aggiorna i termini dell'offerta",
    'Use a different code': 'Usa un altro codice',
    'Could not change your creator code. Please try again.': 'Impossibile cambiare il tuo codice creator. Riprova.',
    "We'll keep this code with your plan while you create your account.":
      'Conserveremo questo codice con il tuo piano mentre crei il tuo account.',
    'Continue without this offer': 'Continua senza questa offerta',
    'The renewal price changed since you last checked. The updated terms are shown above — review them, then start your free month.':
      'Il prezzo di rinnovo è cambiato dall’ultima verifica. I termini aggiornati sono mostrati sopra — controllali, quindi avvia il tuo mese gratuito.',
    'The renewal price changed since you last checked. The updated terms are shown above — review them, then start your free trial.':
      'Il prezzo di rinnovo è cambiato dall’ultima verifica. I termini aggiornati sono mostrati sopra — controllali, quindi avvia la tua prova gratuita.',
    'A creator offer is already linked to this account, so the code you entered was not applied. Only one creator offer can be used per account.':
      'A questo account è già collegata un’offerta creator, quindi il codice inserito non è stato applicato. È possibile usare una sola offerta creator per account.',
    'Already finished in your store? You can continue now. Your offer confirms in the background and will show under Creator offer in your profile.':
      'Hai già completato nello store? Puoi continuare ora. La tua offerta verrà confermata in background e comparirà in “Offerta creator” nel tuo profilo.',
    'Your creator offer': 'La tua offerta creator',
    'Enter a creator code, finish a redemption, or check when your free access ends.':
      'Inserisci un codice creator, completa un riscatto o controlla quando termina il tuo accesso gratuito.',
    'Creator offer': 'Offerta creator',
    'Redeem or skip your creator offer': 'Riscatta o salta la tua offerta creator',
    'Your plan isn\'t saved yet. Finish your creator code above, or choose "Continue without this offer".':
      'Il tuo piano non è ancora salvato. Completa il codice creator qui sopra oppure scegli “Continua senza questa offerta”.',
    'Update Stash to review this subscription offer.': 'Aggiorna Stash per rivedere questa offerta di abbonamento.',
    'Check the code from your creator and try again.': 'Controlla il codice del tuo creator e riprova.',
    'This creator code is not active right now.': 'Questo codice creator non è attivo al momento.',
    'This creator code becomes available on {date}, after the current free-Pro promotion ends.':
      'Questo codice creator sarà disponibile dal {date}, dopo la fine dell’attuale promozione Pro gratuita.',
    'This creator code has reached its redemption limit.': 'Questo codice creator ha raggiunto il proprio limite di riscatto.',
    'Too many attempts. Please try again in 15 minutes.': 'Troppi tentativi. Riprova tra 15 minuti.',
    'Creator offers are available during your first 30 days with Stash.':
      'Le offerte creator sono disponibili durante i tuoi primi 30 giorni con Stash.',
    'You already have paid or unlimited Pro access. This offer does not change your billing.':
      'Hai già accesso Pro a pagamento o illimitato. Questa offerta non modifica la tua fatturazione.',
    'A creator offer is already linked to this account. Only one creator code can be used per account.':
      'A questo account è già collegata un’offerta creator. È possibile usare un solo codice creator per account.',
    'You started this creator offer on another device. Open Stash on that device to finish it — an Apple offer cannot be completed on Google Play, or the other way round.':
      'Hai iniziato questa offerta creator su un altro dispositivo. Apri Stash su quel dispositivo per completarla — un’offerta Apple non può essere completata su Google Play, né viceversa.',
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
    'This offer link is not valid. Please check your code and try again.':
      'Il link dell’offerta non è valido. Controlla il codice e riprova.',
    'Your store could not complete this purchase. No charge was made — please try again.':
      'Il tuo store non ha potuto completare l’acquisto. Non è stato effettuato alcun addebito — riprova.',
    'Purchases are not allowed on this device. Check your store account settings and try again.':
      'Gli acquisti non sono consentiti su questo dispositivo. Controlla le impostazioni del tuo account dello store e riprova.',
    'Your store could not accept this payment method. No charge was made.':
      'Il tuo store non ha potuto accettare questo metodo di pagamento. Non è stato effettuato alcun addebito.',
    'You already have this subscription. Open Creator offer in your profile to check it.':
      'Hai già questo abbonamento. Apri “Offerta creator” nel tuo profilo per controllarlo.',
    'Your store account is not eligible for this free month.':
      'Il tuo account dello store non è idoneo per questo mese gratuito.',
    'Your store is still processing this purchase. Check back in a few minutes.':
      'Il tuo store sta ancora elaborando questo acquisto. Controlla di nuovo tra qualche minuto.',
    week: 'settimana',
    '2 months': '2 mesi',
    '3 months': '3 mesi',
    '6 months': '6 mesi',
  },
  nl: {
    'This code is very popular right now. Please try again in an hour.': 'Deze code is nu erg populair. Probeer het over een uur opnieuw.',
    'We are checking this offer for your account. Try the code again tomorrow.': 'We controleren deze aanbieding voor je account. Probeer de code morgen opnieuw.',
    'Have a code?':
      'Heb je een code?',
    'Friend or creator code':
      'Vriend- of creatorcode',
    'Codes are at least 4 characters. Check it, or leave it blank to continue.':
      'Codes bestaan uit minstens 4 tekens. Controleer hem, of laat het veld leeg om door te gaan.',
    "This account is not eligible for another free creator offer. Contact support if you think this is a mistake.": "Dit account komt niet in aanmerking voor nog een gratis creatoraanbieding. Neem contact op met support als je denkt dat dit een fout is.",
    "Verify your email before redeeming a creator offer.": "Verifieer je e-mailadres voordat je een creatoraanbieding gebruikt.",
    "We could not check trial eligibility. Please try again later.": "We konden niet controleren of je in aanmerking komt voor de proefperiode. Probeer het later opnieuw.",

    'Your creator offer has ended': 'Je creator-aanbieding is verlopen',
    'Your creator offer is confirmed': 'Je creator-aanbieding is bevestigd',
    'Your free month is saved': 'Je gratis maand is bewaard',
    'Your free month starts {date} and ends {ends}.': 'Je gratis maand begint op {date} en eindigt op {ends}.',
    'Everything in Stash is free right now, so your month is saved for later.': 'Alles in Stash is nu gratis, dus we bewaren je maand voor later.',
    'Free Stash Pro from your creator. Enter the code they gave you.': 'Stash Pro gratis van je creator. Voer de code in die je hebt gekregen.',
    'Have a creator code?': 'Heb je een creator-code?',
    'Get one month of Stash Pro free with an eligible subscription. Review the renewal price before starting your trial.':
      'Krijg 1 maand Stash Pro gratis bij een geschikt abonnement. Bekijk de verlengingsprijs voordat je je proefperiode start.',
    '{days} days of Stash Pro free with an eligible subscription. Review the renewal price before starting your trial.':
      'Krijg {days} dagen Stash Pro gratis bij een geschikt abonnement. Bekijk de verlengingsprijs voordat je je proefperiode start.',
    'One month of Stash Pro, free. This gift ends automatically with no charge.':
      '1 maand Stash Pro, gratis. Dit cadeau eindigt automatisch, zonder kosten.',
    '{days} days of Stash Pro, free. This gift ends automatically with no charge.':
      '{days} dagen Stash Pro, gratis. Dit cadeau eindigt automatisch, zonder kosten.',
    'From {creator} · {code}': 'Van {creator} · {code}',
    'Your free month ends {date}.': 'Je gratis maand eindigt op {date}.',
    'Your free month ended {date}.': 'Je gratis maand eindigde op {date}.',
    'Your free trial ends {date}.': 'Je gratis proefperiode eindigt op {date}.',
    'Your free trial ended {date}.': 'Je gratis proefperiode eindigde op {date}.',
    'Offer access ends {date}.': 'Toegang tot de aanbieding eindigt op {date}.',
    'Offer access ended {date}.': 'Toegang tot de aanbieding eindigde op {date}.',
    'Your subscription renews at the price confirmed in the store unless cancelled. Manage or cancel it in your store subscription settings.':
      'Je abonnement wordt verlengd tegen de prijs die in de store is bevestigd, tenzij je opzegt. Beheer of annuleer het in de abonnementsinstellingen van je store.',
    'Keeping Pro afterward is your choice. Any existing subscription keeps its own terms.':
      'Pro daarna behouden is jouw keuze. Een bestaand abonnement behoudt zijn eigen voorwaarden.',
    'Creator code (optional)': 'Creator-code (optioneel)',
    'e.g. CREATOR01': 'bijv. CREATOR01',
    'Available to eligible new subscribers. Your store checks eligibility. Entering a code alone does not start a subscription.':
      'Beschikbaar voor geschikte nieuwe abonnees. Je store controleert de geschiktheid. Alleen een code invoeren start geen abonnement.',
    '1 month free, then {price} per {period}. Renews automatically until cancelled. Cancel in your store subscription settings before the trial ends to avoid a charge.':
      '1 maand gratis, daarna {price} per {period}. Wordt automatisch verlengd tot opzegging. Zeg op in de abonnementsinstellingen van je store voordat de proefperiode eindigt om kosten te vermijden.',
    '{days} days free, then {price} per {period}. Renews automatically until cancelled. Cancel in your store subscription settings before the trial ends to avoid a charge.':
      '{days} dagen gratis, daarna {price} per {period}. Wordt automatisch verlengd tot opzegging. Zeg op in de abonnementsinstellingen van je store voordat de proefperiode eindigt om kosten te vermijden.',
    'Waiting for your store to confirm the offer. Confirmation can take a moment.':
      'Wachten tot je store de aanbieding bevestigt. Bevestigen kan even duren.',
    'Checking your offer…': 'Je aanbieding wordt gecontroleerd…',
    'Start your free month': 'Start je gratis maand',
    'Start your free trial': 'Start je gratis proefperiode',
    'Redeem gift in App Store': 'Cadeau inwisselen in de App Store',
    'Check creator code': 'Creator-code controleren',
    'Check redemption': 'Verzilvering controleren',
    'Refresh offer terms': 'Aanbiedingsvoorwaarden vernieuwen',
    'Use a different code': 'Andere code gebruiken',
    'Could not change your creator code. Please try again.': 'Je creatorcode kon niet worden gewijzigd. Probeer het opnieuw.',
    "We'll keep this code with your plan while you create your account.":
      'We bewaren deze code bij je plan terwijl je je account aanmaakt.',
    'Continue without this offer': 'Doorgaan zonder deze aanbieding',
    'The renewal price changed since you last checked. The updated terms are shown above — review them, then start your free month.':
      'De verlengingsprijs is gewijzigd sinds je laatste controle. De bijgewerkte voorwaarden staan hierboven — bekijk ze en start daarna je gratis maand.',
    'The renewal price changed since you last checked. The updated terms are shown above — review them, then start your free trial.':
      'De verlengingsprijs is gewijzigd sinds je laatste controle. De bijgewerkte voorwaarden staan hierboven — bekijk ze en start daarna je gratis proefperiode.',
    'A creator offer is already linked to this account, so the code you entered was not applied. Only one creator offer can be used per account.':
      'Er is al een creator-aanbieding aan dit account gekoppeld, dus de ingevoerde code is niet toegepast. Per account kan maar één creator-aanbieding worden gebruikt.',
    'Already finished in your store? You can continue now. Your offer confirms in the background and will show under Creator offer in your profile.':
      'Al afgerond in je store? Je kunt nu doorgaan. Je aanbieding wordt op de achtergrond bevestigd en verschijnt onder ‘Creator-aanbieding’ in je profiel.',
    'Your creator offer': 'Je creator-aanbieding',
    'Enter a creator code, finish a redemption, or check when your free access ends.':
      'Voer een creator-code in, rond een verzilvering af of controleer wanneer je gratis toegang eindigt.',
    'Creator offer': 'Creator-aanbieding',
    'Redeem or skip your creator offer': 'Verzilver of sla je creator-aanbieding over',
    'Your plan isn\'t saved yet. Finish your creator code above, or choose "Continue without this offer".':
      'Je plan is nog niet opgeslagen. Rond hierboven je creator-code af of kies ‘Doorgaan zonder deze aanbieding’.',
    'Update Stash to review this subscription offer.': 'Werk Stash bij om deze abonnementsaanbieding te bekijken.',
    'Check the code from your creator and try again.': 'Controleer de code van je creator en probeer het opnieuw.',
    'This creator code is not active right now.': 'Deze creator-code is momenteel niet actief.',
    'This creator code becomes available on {date}, after the current free-Pro promotion ends.':
      'Deze creator-code is beschikbaar vanaf {date}, nadat de huidige gratis Pro-actie is afgelopen.',
    'This creator code has reached its redemption limit.': 'Deze creator-code heeft de verzilveringslimiet bereikt.',
    'Too many attempts. Please try again in 15 minutes.': 'Te veel pogingen. Probeer het over 15 minuten opnieuw.',
    'Creator offers are available during your first 30 days with Stash.':
      'Creator-aanbiedingen zijn beschikbaar tijdens je eerste 30 dagen met Stash.',
    'You already have paid or unlimited Pro access. This offer does not change your billing.':
      'Je hebt al betaalde of onbeperkte Pro-toegang. Deze aanbieding verandert niets aan je facturering.',
    'A creator offer is already linked to this account. Only one creator code can be used per account.':
      'Er is al een creator-aanbieding aan dit account gekoppeld. Per account kan maar één creator-code worden gebruikt.',
    'You started this creator offer on another device. Open Stash on that device to finish it — an Apple offer cannot be completed on Google Play, or the other way round.':
      'Je bent deze creator-aanbieding op een ander apparaat gestart. Open Stash op dat apparaat om deze af te ronden — een Apple-aanbieding kan niet via Google Play worden voltooid, en andersom.',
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
    'This offer link is not valid. Please check your code and try again.':
      'Deze aanbiedingslink is niet geldig. Controleer je code en probeer het opnieuw.',
    'Your store could not complete this purchase. No charge was made — please try again.':
      'Je store kon deze aankoop niet voltooien. Er is niets afgeschreven — probeer het opnieuw.',
    'Purchases are not allowed on this device. Check your store account settings and try again.':
      'Aankopen zijn niet toegestaan op dit apparaat. Controleer de instellingen van je store-account en probeer het opnieuw.',
    'Your store could not accept this payment method. No charge was made.':
      'Je store kon deze betaalmethode niet accepteren. Er is niets afgeschreven.',
    'You already have this subscription. Open Creator offer in your profile to check it.':
      'Je hebt dit abonnement al. Open ‘Creator-aanbieding’ in je profiel om het te controleren.',
    'Your store account is not eligible for this free month.':
      'Je store-account komt niet in aanmerking voor deze gratis maand.',
    'Your store is still processing this purchase. Check back in a few minutes.':
      'Je store verwerkt deze aankoop nog. Controleer het over een paar minuten opnieuw.',
    week: 'week',
    '2 months': '2 maanden',
    '3 months': '3 maanden',
    '6 months': '6 maanden',
  },
  tr: {
    'This code is very popular right now. Please try again in an hour.': 'Bu kod şu anda çok popüler. Lütfen bir saat sonra tekrar dene.',
    'We are checking this offer for your account. Try the code again tomorrow.': 'Bu teklifi hesabın için kontrol ediyoruz. Kodu yarın tekrar dene.',
    'Have a code?':
      'Kodun var mı?',
    'Friend or creator code':
      'Arkadaş ya da yaratıcı kodu',
    'Codes are at least 4 characters. Check it, or leave it blank to continue.':
      'Kodlar en az 4 karakterdir. Kontrol et ya da devam etmek için boş bırak.',
    "This account is not eligible for another free creator offer. Contact support if you think this is a mistake.": "Bu hesap başka bir ücretsiz içerik üreticisi teklifinden yararlanamaz. Bunun bir hata olduğunu düşünüyorsan destekle iletişime geç.",
    "Verify your email before redeeming a creator offer.": "İçerik üreticisi teklifini kullanmadan önce e-posta adresini doğrula.",
    "We could not check trial eligibility. Please try again later.": "Deneme uygunluğunu kontrol edemedik. Lütfen daha sonra tekrar dene.",

    'Your creator offer has ended': 'Yaratıcı teklifin sona erdi',
    'Your creator offer is confirmed': 'Yaratıcı teklifin onaylandı',
    'Your free month is saved': 'Ücretsiz ayın saklandı',
    'Your free month starts {date} and ends {ends}.': 'Ücretsiz ayın {date} tarihinde başlıyor ve {ends} tarihinde bitiyor.',
    'Everything in Stash is free right now, so your month is saved for later.': "Şu anda Stash'teki her şey ücretsiz, bu yüzden ayını sonrası için sakladık.",
    'Free Stash Pro from your creator. Enter the code they gave you.': 'Yaratıcından ücretsiz Stash Pro. Sana verdiği kodu gir.',
    'Have a creator code?': 'Bir yaratıcı kodun var mı?',
    'Get one month of Stash Pro free with an eligible subscription. Review the renewal price before starting your trial.':
      'Uygun bir abonelikle 1 ay ücretsiz Stash Pro kazan. Deneme süreni başlatmadan önce yenileme fiyatını incele.',
    '{days} days of Stash Pro free with an eligible subscription. Review the renewal price before starting your trial.':
      'Uygun bir abonelikle {days} gün ücretsiz Stash Pro kazan. Deneme süreni başlatmadan önce yenileme fiyatını incele.',
    'One month of Stash Pro, free. This gift ends automatically with no charge.':
      '1 ay Stash Pro, ücretsiz. Bu hediye herhangi bir ücret alınmadan otomatik olarak sona erer.',
    '{days} days of Stash Pro, free. This gift ends automatically with no charge.':
      '{days} gün Stash Pro, ücretsiz. Bu hediye herhangi bir ücret alınmadan otomatik olarak sona erer.',
    'From {creator} · {code}': '{creator} tarafından · {code}',
    'Your free month ends {date}.': 'Ücretsiz ayın {date} tarihinde sona eriyor.',
    'Your free month ended {date}.': 'Ücretsiz ayın {date} tarihinde sona erdi.',
    'Your free trial ends {date}.': 'Ücretsiz denemen {date} tarihinde sona eriyor.',
    'Your free trial ended {date}.': 'Ücretsiz denemen {date} tarihinde sona erdi.',
    'Offer access ends {date}.': 'Teklife erişim {date} tarihinde sona eriyor.',
    'Offer access ended {date}.': 'Teklife erişim {date} tarihinde sona erdi.',
    'Your subscription renews at the price confirmed in the store unless cancelled. Manage or cancel it in your store subscription settings.':
      'Aboneliğin, iptal edilmediği sürece mağazada onaylanan fiyattan yenilenir. Mağaza abonelik ayarlarından yönetebilir veya iptal edebilirsin.',
    'Keeping Pro afterward is your choice. Any existing subscription keeps its own terms.':
      "Daha sonra Pro'yu sürdürmek senin tercihin. Mevcut herhangi bir abonelik kendi koşullarını korur.",
    'Creator code (optional)': 'Yaratıcı kodu (isteğe bağlı)',
    'e.g. CREATOR01': 'ör. CREATOR01',
    'Available to eligible new subscribers. Your store checks eligibility. Entering a code alone does not start a subscription.':
      'Uygun yeni aboneler için geçerlidir. Uygunluğu mağazan kontrol eder. Sadece kod girmek bir abonelik başlatmaz.',
    '1 month free, then {price} per {period}. Renews automatically until cancelled. Cancel in your store subscription settings before the trial ends to avoid a charge.':
      "1 ay ücretsiz, ardından {period} başına {price}. İptal edilene kadar otomatik olarak yenilenir. Ücretlendirmeyi önlemek için deneme süresi bitmeden mağaza abonelik ayarlarından iptal et.",
    '{days} days free, then {price} per {period}. Renews automatically until cancelled. Cancel in your store subscription settings before the trial ends to avoid a charge.':
      '{days} gün ücretsiz, ardından {period} başına {price}. İptal edilene kadar otomatik olarak yenilenir. Ücretlendirmeyi önlemek için deneme süresi bitmeden mağaza abonelik ayarlarından iptal et.',
    'Waiting for your store to confirm the offer. Confirmation can take a moment.':
      'Mağazanın teklifi onaylaması bekleniyor. Onay biraz zaman alabilir.',
    'Checking your offer…': 'Teklifin kontrol ediliyor…',
    'Start your free month': 'Ücretsiz ayını başlat',
    'Start your free trial': 'Ücretsiz denemeni başlat',
    'Redeem gift in App Store': "Hediyeyi App Store'da kullan",
    'Check creator code': 'Yaratıcı kodunu kontrol et',
    'Check redemption': 'Kullanımı kontrol et',
    'Refresh offer terms': 'Teklif şartlarını yenile',
    'Use a different code': 'Farklı bir kod kullan',
    'Could not change your creator code. Please try again.': 'İçerik üreticisi kodun değiştirilemedi. Lütfen tekrar dene.',
    "We'll keep this code with your plan while you create your account.":
      'Hesabını oluştururken bu kodu planınla birlikte saklayacağız.',
    'Continue without this offer': 'Bu teklif olmadan devam et',
    'The renewal price changed since you last checked. The updated terms are shown above — review them, then start your free month.':
      'Yenileme fiyatı son kontrolünden bu yana değişti. Güncel koşullar yukarıda gösteriliyor — koşulları inceleyip ücretsiz ayını başlat.',
    'The renewal price changed since you last checked. The updated terms are shown above — review them, then start your free trial.':
      'Yenileme fiyatı son kontrolünden bu yana değişti. Güncel koşullar yukarıda gösteriliyor — koşulları inceleyip ücretsiz denemeni başlat.',
    'A creator offer is already linked to this account, so the code you entered was not applied. Only one creator offer can be used per account.':
      'Bu hesaba zaten bir yaratıcı teklifi bağlı olduğu için girdiğin kod uygulanmadı. Her hesapta yalnızca bir yaratıcı teklifi kullanılabilir.',
    'Already finished in your store? You can continue now. Your offer confirms in the background and will show under Creator offer in your profile.':
      'Mağazada işlemi tamamladın mı? Şimdi devam edebilirsin. Teklifin arka planda onaylanır ve profilindeki “Yaratıcı teklifi” bölümünde görünür.',
    'Your creator offer': 'Yaratıcı teklifin',
    'Enter a creator code, finish a redemption, or check when your free access ends.':
      'Bir yaratıcı kodu gir, kullanımı tamamla veya ücretsiz erişiminin ne zaman sona ereceğini kontrol et.',
    'Creator offer': 'Yaratıcı teklifi',
    'Redeem or skip your creator offer': 'Yaratıcı teklifini kullan veya atla',
    'Your plan isn\'t saved yet. Finish your creator code above, or choose "Continue without this offer".':
      'Planın henüz kaydedilmedi. Yukarıdaki yaratıcı kodunu tamamla veya “Bu teklif olmadan devam et” seçeneğini seç.',
    'Update Stash to review this subscription offer.': "Bu abonelik teklifini incelemek için Stash'i güncelle.",
    'Check the code from your creator and try again.': 'Yaratıcından aldığın kodu kontrol et ve tekrar dene.',
    'This creator code is not active right now.': 'Bu yaratıcı kodu şu anda aktif değil.',
    'This creator code becomes available on {date}, after the current free-Pro promotion ends.':
      'Bu yaratıcı kodu, mevcut ücretsiz Pro kampanyası sona erdikten sonra {date} tarihinde kullanılabilir.',
    'This creator code has reached its redemption limit.': 'Bu yaratıcı kodu kullanım sınırına ulaştı.',
    'Too many attempts. Please try again in 15 minutes.': 'Çok fazla deneme yapıldı. Lütfen 15 dakika sonra tekrar dene.',
    'Creator offers are available during your first 30 days with Stash.':
      "Yaratıcı teklifleri, Stash'teki ilk 30 günün boyunca geçerlidir.",
    'You already have paid or unlimited Pro access. This offer does not change your billing.':
      'Zaten ücretli veya sınırsız Pro erişimin var. Bu teklif faturalandırmanı değiştirmez.',
    'A creator offer is already linked to this account. Only one creator code can be used per account.':
      'Bu hesaba zaten bir yaratıcı teklifi bağlı. Her hesapta yalnızca bir yaratıcı kodu kullanılabilir.',
    'You started this creator offer on another device. Open Stash on that device to finish it — an Apple offer cannot be completed on Google Play, or the other way round.':
      'Bu yaratıcı teklifini başka bir cihazda başlattın. Tamamlamak için o cihazda Stash uygulamasını aç — bir Apple teklifi Google Play üzerinde tamamlanamaz; tersi de geçerlidir.',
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
    'This offer link is not valid. Please check your code and try again.':
      'Bu teklif bağlantısı geçerli değil. Kodunu kontrol edip tekrar dene.',
    'Your store could not complete this purchase. No charge was made — please try again.':
      'Mağazan bu satın alma işlemini tamamlayamadı. Herhangi bir ücret alınmadı — tekrar dene.',
    'Purchases are not allowed on this device. Check your store account settings and try again.':
      'Bu cihazda satın alma işlemlerine izin verilmiyor. Mağaza hesabı ayarlarını kontrol edip tekrar dene.',
    'Your store could not accept this payment method. No charge was made.':
      'Mağazan bu ödeme yöntemini kabul edemedi. Herhangi bir ücret alınmadı.',
    'You already have this subscription. Open Creator offer in your profile to check it.':
      'Bu aboneliğe zaten sahipsin. Kontrol etmek için profilindeki “Yaratıcı teklifi”ni aç.',
    'Your store account is not eligible for this free month.':
      'Mağaza hesabın bu ücretsiz ay için uygun değil.',
    'Your store is still processing this purchase. Check back in a few minutes.':
      'Mağazan bu satın alma işlemini hâlâ işliyor. Birkaç dakika sonra tekrar kontrol et.',
    week: 'hafta',
    '2 months': '2 ay',
    '3 months': '3 ay',
    '6 months': '6 ay',
  },
};
