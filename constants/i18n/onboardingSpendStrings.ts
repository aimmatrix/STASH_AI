// constants/i18n/onboardingSpendStrings.ts
//
// Copy for the v6 student onboarding (UK activation, 23 Sep 2026): the new
// spend step ("What did you spend today?", screenshots / Type it instead /
// Nothing yet), its scan and type sheets, the daily-number reveal, and the
// D18 rewording of the money, date, payments and save screens. Also carries
// the 2026-09-24 simplified-onboarding copy (welcome goal picker, the
// generalised money/date questions, and the shortened save-plan screen) that
// widened the flow beyond students.
//
// Owning surfaces (components/onboarding/plan/):
//   PlanOnboardingFlow.tsx, screens/SpendTodayScreen.tsx,
//   sheets/SpendReviewSheet.tsx, sheets/TypeSpendSheet.tsx,
//   screens/MoneyTodayScreen.tsx, screens/DateToReachScreen.tsx,
//   screens/RevealScreen.tsx, screens/SavePlanScreen.tsx,
//   screens/PaymentsScreen.tsx, sheets/AddUpSheet.tsx, sheets/HowSheet.tsx,
//   screens/WelcomeScreen.tsx, ui/PlanField.tsx.
// The four STARTER_CATEGORIES labels (lib/plan/planBudgetBuilder.ts) are here
// because the Type it instead chips are the first place a new student sees them.
//
// English-source-keyed like every other module (see autoStrings.ts for the
// merge order). {placeholders} stay verbatim; they are filled after
// translation. Brand names (Stash, Monzo, Starling, Revolut, Santander) are
// never translated. "What did you spend today?" lives ONLY here; the reminder
// step reuses it without redeclaring it.

import type { LanguageCode } from './languages';

/** Every English source string this module translates. */
export const ONBOARDING_SPEND_UI_STRINGS = [
    // Spend step
    'What did you spend today?',
    'Type what you spent today.',
    'Privacy',
    'Remove {merchant}',
    'Total {amount}',
    'See my daily number',
    'Add one by hand',
    'Choose screenshots',
    'Type it instead',
    'Nothing yet',
    // Scan sheet
    'Reading your screenshots…',
    'Finding each payment…',
    'Almost there. Long lists can take up to a minute.',
    'Looks like a repeat',
    'Add this one',
    'Add these {count}',
    'None of these',
    // Type sheet
    'Enter an amount, like 4.50',
    'Add spending',
    'Food & groceries',
    'Getting around',
    'Going out & fun',
    'Other spending',
    // Scan problems
    'Your free scan has been used. Type it instead.',
    "We couldn't find spending from today or yesterday in those screenshots. Type it instead.",
    'Scanning is busy right now. Type it instead, or try again later.',
    "We couldn't read those screenshots. Try again, or type it instead.",
    "We couldn't start the scan. Check your connection and try again, or type it instead.",
    "Scanning isn't available on this phone. Type it instead.",
    "You've used your free statement check. Tap Add a payment to add what you pay.",
    "We couldn't check a statement just now. Tap Add a payment, or try again in a minute.",
    // Reveal and save
    'You spent {amount} today',
    'You spent {amount} since yesterday',
    'until {date}',
    "Here's your number.",
    'Add rent or bills',
    'Change rent or bills',
    'a day until {date}',
    'Each day',
    "Rounded down, never up. Payments you've already made aren't counted, and money you expect later isn't added until it arrives.",
    "You can't create an account yet. Your daily number stays on the previous screen for as long as you keep the app open.",
    'Back to my number',
    "We can't work out your daily number without today's balance.",
    // Money, date, payments (D18)
    'Money you have now',
    'Bank accounts',
    'Your money needs to last until then.',
    "Your daily number covers anything you don't add here, such as food.",
    'Show my daily number',
    // Welcome
    'What would you like help with?',
    "Pick one. In a minute you'll know what you can spend each day.",
    'Make my money last',
    'Keep some money aside',
    'Feel in control',
    // Money
    'How much is in your bank right now?',
    'Leave out any unused overdraft.',
    'Change currency',
    // Date
    'When does your money land?',
    'Not sure? Plan for the next 4 weeks',
    // Spend
    "Add screenshots from your banking app. Stash's AI picks out what you spent.",
    'We keep the amount, shop, date and category, never the screenshot.',
    // Reveal
    'For a truer number',
    'Your budget',
    // Save
    'Save your plan.',
    'Create an account to keep it. Then try Pro free for 7 days.',
    'Before rent and bills',
    '{amount} stays outside your plan.',
    'short by {date}',
    'Sending…',
    'Hide code',
    'Use Apple or Google instead',
    "By continuing you confirm you're 13 or over and agree to the",
    'Under 13?',
    "I'm 13 or over after all",
    'Sign-in failed. Please try again.',
    'Sign-in could not complete. Please try again.',
    'Could not create your account. Please try again.',
    'Could not resend the confirmation email. Please try again.',
    "Sign-in didn't complete. Your answers are still here; try again or use another method.",
    'Try Google again',
    // Shared field
    'Show password',
    'Hide password',
] as const;

export const ONBOARDING_SPEND_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
    ar: {
        'What did you spend today?': 'ماذا أنفقت اليوم؟',
        'Type what you spent today.': 'اكتب ما أنفقته اليوم.',
        'Privacy': 'الخصوصية',
        'Remove {merchant}': 'إزالة {merchant}',
        'Total {amount}': 'الإجمالي {amount}',
        'See my daily number': 'اعرض رقمي اليومي',
        'Add one by hand': 'أضف واحدًا يدويًا',
        'Choose screenshots': 'اختر لقطات الشاشة',
        'Type it instead': 'اكتبه بدلًا من ذلك',
        'Nothing yet': 'لا شيء بعد',
        'Reading your screenshots…': 'نقرأ لقطات الشاشة…',
        'Finding each payment…': 'نبحث عن كل دفعة…',
        'Almost there. Long lists can take up to a minute.': 'اقتربنا. قد تستغرق القوائم الطويلة حتى دقيقة.',
        'Looks like a repeat': 'يبدو مكررًا',
        'Add this one': 'أضف هذا',
        'Add these {count}': 'أضف هذه الـ{count}',
        'None of these': 'لا شيء من هذه',
        'Enter an amount, like 4.50': 'أدخل مبلغًا، مثل 4.50',
        'Add spending': 'أضف الإنفاق',
        'Food & groceries': 'الطعام والبقالة',
        'Getting around': 'التنقل',
        'Going out & fun': 'الخروج والترفيه',
        'Other spending': 'نفقات أخرى',
        'Your free scan has been used. Type it instead.': 'تم استخدام المسح المجاني. اكتبه بدلًا من ذلك.',
        "We couldn't find spending from today or yesterday in those screenshots. Type it instead.":
            'لم نجد إنفاقًا من اليوم أو أمس في لقطات الشاشة هذه. اكتبه بدلًا من ذلك.',
        'Scanning is busy right now. Type it instead, or try again later.':
            'المسح مشغول الآن. اكتبه بدلًا من ذلك، أو حاول مرة أخرى لاحقًا.',
        "We couldn't read those screenshots. Try again, or type it instead.":
            'تعذّر علينا قراءة لقطات الشاشة هذه. حاول مرة أخرى، أو اكتبه بدلًا من ذلك.',
        "Scanning isn't available on this phone. Type it instead.": 'المسح غير متاح على هذا الهاتف. اكتبه بدلًا من ذلك.',
        "You've used your free statement check. Tap Add a payment to add what you pay.":
            'لقد استخدمت فحص كشف الحساب المجاني. اضغط «إضافة دفعة» لتضيف ما تدفعه.',
        "We couldn't check a statement just now. Tap Add a payment, or try again in a minute.":
            'تعذّر علينا فحص كشف الحساب الآن. اضغط «إضافة دفعة»، أو حاول مرة أخرى بعد دقيقة.',
        'You spent {amount} today': 'أنفقت {amount} اليوم',
        'You spent {amount} since yesterday': 'أنفقت {amount} منذ أمس',
        'until {date}': 'حتى {date}',
        "Here's your number.": 'إليك رقمك.',
        'Add rent or bills': 'أضف الإيجار أو الفواتير',
        'Change rent or bills': 'غيّر الإيجار أو الفواتير',
        'a day until {date}': 'في اليوم حتى {date}',
        'Each day': 'كل يوم',
        "Rounded down, never up. Payments you've already made aren't counted, and money you expect later isn't added until it arrives.":
            'يُقرَّب دائمًا إلى الأسفل، لا إلى الأعلى. المدفوعات التي قمت بها بالفعل لا تُحتسب، والمال الذي تتوقعه لاحقًا لا يُضاف حتى يصل.',
        'Money you have now': 'المال الذي لديك الآن',
        'Bank accounts': 'الحسابات المصرفية',
        'Your money needs to last until then.': 'يجب أن يكفيك مالك حتى ذلك الحين.',
        "Your daily number covers anything you don't add here, such as food.":
            'يغطي رقمك اليومي كل ما لا تضيفه هنا، مثل الطعام.',
        'Show my daily number': 'أظهر رقمي اليومي',
        "We couldn't start the scan. Check your connection and try again, or type it instead.":
            'تعذّر علينا بدء المسح. تحقّق من اتصالك وحاول مرة أخرى، أو اكتبه بدلًا من ذلك.',
        "You can't create an account yet. Your daily number stays on the previous screen for as long as you keep the app open.":
            'لا يمكنك إنشاء حساب بعد. يبقى رقمك اليومي في الشاشة السابقة طالما أبقيت التطبيق مفتوحًا.',
        'Back to my number':
            'العودة إلى رقمي',
        "We can't work out your daily number without today's balance.":
            'لا يمكننا حساب رقمك اليومي دون رصيد اليوم.',
        'What would you like help with?': 'بماذا تحتاج إلى مساعدة؟',
        "Pick one. In a minute you'll know what you can spend each day.": 'اختر واحدًا. خلال دقيقة ستعرف كم يمكنك أن تنفق كل يوم.',
        'Make my money last': 'جعل مالي يدوم',
        'Keep some money aside': 'ادخار بعض المال جانبًا',
        'Feel in control': 'الشعور بالسيطرة',
        'How much is in your bank right now?': 'كم لديك في البنك الآن؟',
        'Leave out any unused overdraft.': 'استثنِ أي سحب على المكشوف غير مستخدم.',
        'Change currency': 'تغيير العملة',
        'When does your money land?': 'متى يصل مالك؟',
        'Not sure? Plan for the next 4 weeks': 'غير متأكد؟ خطط لـ4 أسابيع قادمة',
        "Add screenshots from your banking app. Stash's AI picks out what you spent.":
            'أضف لقطات شاشة من تطبيق البنك الخاص بك. يحدد الذكاء الاصطناعي في Stash ما أنفقته.',
        'We keep the amount, shop, date and category, never the screenshot.':
            'نحتفظ بالمبلغ والتاجر والتاريخ والفئة فقط، ولا نحتفظ أبدًا بلقطة الشاشة.',
        'For a truer number': 'للحصول على رقم أدق',
        'Your budget': 'ميزانيتك',
        'Save your plan.': 'احفظ خطتك.',
        'Create an account to keep it. Then try Pro free for 7 days.': 'أنشئ حسابًا للاحتفاظ بها. ثم جرّب Pro مجانًا لمدة 7 أيام.',
        'Before rent and bills': 'قبل الإيجار أو الفواتير',
        '{amount} stays outside your plan.': '{amount} يبقى خارج خطتك.',
        'short by {date}': 'عجز بحلول {date}',
        'Sending…': 'جارٍ الإرسال…',
        'Hide code': 'إخفاء الرمز',
        'Use Apple or Google instead': 'استخدام Apple أو Google بدلاً من ذلك',
        "By continuing you confirm you're 13 or over and agree to the":
            'بالمتابعة، تؤكد أنك في الثالثة عشرة من العمر أو أكثر وتوافق على',
        'Under 13?': 'أقل من 13؟',
        "I'm 13 or over after all": 'في الواقع، أنا في الثالثة عشرة أو أكثر',
        'Sign-in failed. Please try again.': 'فشل تسجيل الدخول. يرجى المحاولة مرة أخرى.',
        'Sign-in could not complete. Please try again.': 'تعذّر إكمال تسجيل الدخول. يرجى المحاولة مرة أخرى.',
        'Could not create your account. Please try again.': 'تعذّر إنشاء حسابك. يرجى المحاولة مرة أخرى.',
        'Could not resend the confirmation email. Please try again.':
            'تعذّر إعادة إرسال رسالة التأكيد. يرجى المحاولة مرة أخرى.',
        "Sign-in didn't complete. Your answers are still here; try again or use another method.":
            'لم يكتمل تسجيل الدخول. إجاباتك لا تزال هنا؛ حاول مرة أخرى أو استخدم طريقة أخرى.',
        'Try Google again': 'إعادة المحاولة مع Google',
        'Show password': 'إظهار كلمة المرور',
        'Hide password': 'إخفاء كلمة المرور',
    },
    de: {
        'What did you spend today?': 'Was hast du heute ausgegeben?',
        'Type what you spent today.': 'Gib ein, was du heute ausgegeben hast.',
        'Privacy': 'Datenschutz',
        'Remove {merchant}': '{merchant} entfernen',
        'Total {amount}': 'Gesamt {amount}',
        'See my daily number': 'Meinen Tagesbetrag ansehen',
        'Add one by hand': 'Eine von Hand hinzufügen',
        'Choose screenshots': 'Screenshots auswählen',
        'Type it instead': 'Lieber eintippen',
        'Nothing yet': 'Noch nichts',
        'Reading your screenshots…': 'Deine Screenshots werden gelesen…',
        'Finding each payment…': 'Jede Zahlung wird gesucht…',
        'Almost there. Long lists can take up to a minute.': 'Fast fertig. Lange Listen können bis zu einer Minute dauern.',
        'Looks like a repeat': 'Sieht nach einer Wiederholung aus',
        'Add this one': 'Diese hinzufügen',
        'Add these {count}': 'Diese {count} hinzufügen',
        'None of these': 'Keine davon',
        'Enter an amount, like 4.50': 'Gib einen Betrag ein, z. B. 4,50',
        'Add spending': 'Ausgabe hinzufügen',
        'Food & groceries': 'Essen & Lebensmittel',
        'Getting around': 'Unterwegs',
        'Going out & fun': 'Ausgehen & Spaß',
        'Other spending': 'Sonstige Ausgaben',
        'Your free scan has been used. Type it instead.': 'Dein kostenloser Scan ist aufgebraucht. Tipp es lieber ein.',
        "We couldn't find spending from today or yesterday in those screenshots. Type it instead.":
            'Wir haben in diesen Screenshots keine Ausgaben von heute oder gestern gefunden. Tipp sie lieber ein.',
        'Scanning is busy right now. Type it instead, or try again later.':
            'Das Scannen ist gerade ausgelastet. Tipp es ein oder versuch es später erneut.',
        "We couldn't read those screenshots. Try again, or type it instead.":
            'Wir konnten diese Screenshots nicht lesen. Versuch es erneut oder tipp es ein.',
        "Scanning isn't available on this phone. Type it instead.":
            'Scannen ist auf diesem Handy nicht verfügbar. Tipp es lieber ein.',
        "You've used your free statement check. Tap Add a payment to add what you pay.":
            'Du hast deinen kostenlosen Kontoauszug-Check schon genutzt. Tippe auf „Zahlung hinzufügen“, um einzutragen, was du zahlst.',
        "We couldn't check a statement just now. Tap Add a payment, or try again in a minute.":
            'Wir konnten gerade keinen Kontoauszug prüfen. Tippe auf „Zahlung hinzufügen“ oder versuch es in einer Minute erneut.',
        'You spent {amount} today': 'Du hast heute {amount} ausgegeben',
        'You spent {amount} since yesterday': 'Du hast seit gestern {amount} ausgegeben',
        'until {date}': 'bis {date}',
        "Here's your number.": 'Das ist deine Zahl.',
        'Add rent or bills': 'Miete oder Rechnungen hinzufügen',
        'Change rent or bills': 'Miete oder Rechnungen ändern',
        'a day until {date}': 'pro Tag bis {date}',
        'Each day': 'Pro Tag',
        "Rounded down, never up. Payments you've already made aren't counted, and money you expect later isn't added until it arrives.":
            'Immer abgerundet, nie aufgerundet. Bereits getätigte Zahlungen werden nicht mitgezählt, und Geld, das du später erwartest, wird erst hinzugefügt, wenn es eintrifft.',
        'Money you have now': 'Geld, das du jetzt hast',
        'Bank accounts': 'Bankkonten',
        'Your money needs to last until then.': 'Dein Geld muss bis dahin reichen.',
        "Your daily number covers anything you don't add here, such as food.":
            'Dein Tagesbetrag deckt alles ab, was du hier nicht einträgst, zum Beispiel Essen.',
        'Show my daily number': 'Meinen Tagesbetrag zeigen',
        "We couldn't start the scan. Check your connection and try again, or type it instead.":
            'Wir konnten den Scan nicht starten. Prüf deine Verbindung und versuch es erneut, oder tipp es ein.',
        "You can't create an account yet. Your daily number stays on the previous screen for as long as you keep the app open.":
            'Du kannst noch kein Konto erstellen. Dein Tagesbetrag bleibt auf dem vorherigen Bildschirm, solange du die App geöffnet lässt.',
        'Back to my number':
            'Zurück zu meinem Betrag',
        "We can't work out your daily number without today's balance.":
            'Ohne deinen heutigen Kontostand können wir deinen Tagesbetrag nicht berechnen.',
        'What would you like help with?': 'Wobei können wir dir helfen?',
        "Pick one. In a minute you'll know what you can spend each day.": 'Wähle eins aus. In einer Minute weißt du, wie viel du jeden Tag ausgeben kannst.',
        'Make my money last': 'Mein Geld reichen lassen',
        'Keep some money aside': 'Etwas Geld zurücklegen',
        'Feel in control': 'Alles im Griff haben',
        'How much is in your bank right now?': 'Wie viel ist gerade auf deinem Konto?',
        'Leave out any unused overdraft.': 'Lass ungenutzten Dispo weg.',
        'Change currency': 'Währung ändern',
        'When does your money land?': 'Wann kommt dein Geld?',
        'Not sure? Plan for the next 4 weeks': 'Nicht sicher? Plane für die nächsten 4 Wochen',
        "Add screenshots from your banking app. Stash's AI picks out what you spent.":
            'Mach Screenshots von deiner Banking-App. Die KI von Stash findet heraus, was du ausgegeben hast.',
        'We keep the amount, shop, date and category, never the screenshot.':
            'Wir behalten nur den Betrag, Händler, Datum und Kategorie – nie den Screenshot.',
        'For a truer number': 'Für eine genauere Zahl',
        'Your budget': 'Dein Budget',
        'Save your plan.': 'Speichere deinen Plan.',
        'Create an account to keep it. Then try Pro free for 7 days.': 'Erstelle ein Konto, um ihn zu behalten. Teste danach Pro 7 Tage kostenlos.',
        'Before rent and bills': 'Vor Miete oder Rechnungen',
        '{amount} stays outside your plan.': '{amount} bleibt außerhalb deines Plans.',
        'short by {date}': 'fehlen bis {date}',
        'Sending…': 'Wird gesendet…',
        'Hide code': 'Code ausblenden',
        'Use Apple or Google instead': 'Stattdessen Apple oder Google verwenden',
        "By continuing you confirm you're 13 or over and agree to the":
            'Mit dem Fortfahren bestätigst du, dass du 13 oder älter bist, und akzeptierst die',
        'Under 13?': 'Unter 13?',
        "I'm 13 or over after all": 'Ich bin doch 13 oder älter',
        'Sign-in failed. Please try again.': 'Anmeldung fehlgeschlagen. Bitte versuche es erneut.',
        'Sign-in could not complete. Please try again.':
            'Die Anmeldung konnte nicht abgeschlossen werden. Bitte versuche es erneut.',
        'Could not create your account. Please try again.':
            'Dein Konto konnte nicht erstellt werden. Bitte versuche es erneut.',
        'Could not resend the confirmation email. Please try again.':
            'Die Bestätigungs-E-Mail konnte nicht erneut gesendet werden. Bitte versuche es erneut.',
        "Sign-in didn't complete. Your answers are still here; try again or use another method.":
            'Die Anmeldung wurde nicht abgeschlossen. Deine Angaben sind noch da; versuche es erneut oder nutze eine andere Methode.',
        'Try Google again': 'Google erneut versuchen',
        'Show password': 'Passwort anzeigen',
        'Hide password': 'Passwort ausblenden',
    },
    es: {
        'What did you spend today?': '¿Qué has gastado hoy?',
        'Type what you spent today.': 'Escribe lo que gastaste hoy.',
        'Privacy': 'Privacidad',
        'Remove {merchant}': 'Quitar {merchant}',
        'Total {amount}': 'Total: {amount}',
        'See my daily number': 'Ver mi cifra diaria',
        'Add one by hand': 'Añadir uno a mano',
        'Choose screenshots': 'Elegir capturas',
        'Type it instead': 'Escribirlo a mano',
        'Nothing yet': 'Nada todavía',
        'Reading your screenshots…': 'Leyendo tus capturas…',
        'Finding each payment…': 'Buscando cada pago…',
        'Almost there. Long lists can take up to a minute.': 'Ya casi está. Las listas largas pueden tardar hasta un minuto.',
        'Looks like a repeat': 'Parece repetido',
        'Add this one': 'Añadir este',
        'Add these {count}': 'Añadir estos {count}',
        'None of these': 'Ninguno de estos',
        'Enter an amount, like 4.50': 'Escribe un importe, como 4,50',
        'Add spending': 'Añadir gasto',
        'Food & groceries': 'Comida y supermercado',
        'Getting around': 'Transporte',
        'Going out & fun': 'Salir y ocio',
        'Other spending': 'Otros gastos',
        'Your free scan has been used. Type it instead.': 'Ya has usado tu escaneo gratis. Escríbelo a mano.',
        "We couldn't find spending from today or yesterday in those screenshots. Type it instead.":
            'No encontramos gastos de hoy ni de ayer en esas capturas. Escríbelos a mano.',
        'Scanning is busy right now. Type it instead, or try again later.':
            'El escaneo está ocupado ahora mismo. Escríbelo a mano o inténtalo más tarde.',
        "We couldn't read those screenshots. Try again, or type it instead.":
            'No pudimos leer esas capturas. Inténtalo de nuevo o escríbelo a mano.',
        "Scanning isn't available on this phone. Type it instead.":
            'El escaneo no está disponible en este teléfono. Escríbelo a mano.',
        "You've used your free statement check. Tap Add a payment to add what you pay.":
            'Ya has usado tu revisión gratis de extracto. Toca «Añadir un pago» para añadir lo que pagas.',
        "We couldn't check a statement just now. Tap Add a payment, or try again in a minute.":
            'No pudimos revisar un extracto ahora mismo. Toca «Añadir un pago» o inténtalo de nuevo en un minuto.',
        'You spent {amount} today': 'Hoy has gastado {amount}',
        'You spent {amount} since yesterday': 'Has gastado {amount} desde ayer',
        'until {date}': 'hasta el {date}',
        "Here's your number.": 'Esta es tu cifra.',
        'Add rent or bills': 'Añadir alquiler o facturas',
        'Change rent or bills': 'Cambiar alquiler o facturas',
        'a day until {date}': 'al día hasta el {date}',
        'Each day': 'Cada día',
        "Rounded down, never up. Payments you've already made aren't counted, and money you expect later isn't added until it arrives.":
            'Siempre redondeado hacia abajo, nunca hacia arriba. Los pagos que ya hiciste no se cuentan, y el dinero que esperas más adelante no se suma hasta que llega.',
        'Money you have now': 'Dinero que tienes ahora',
        'Bank accounts': 'Cuentas bancarias',
        'Your money needs to last until then.': 'Tu dinero tiene que durar hasta entonces.',
        "Your daily number covers anything you don't add here, such as food.":
            'Tu cifra diaria cubre todo lo que no añadas aquí, como la comida.',
        'Show my daily number': 'Mostrar mi cifra diaria',
        "We couldn't start the scan. Check your connection and try again, or type it instead.":
            'No pudimos iniciar el escaneo. Revisa tu conexión e inténtalo de nuevo, o escríbelo a mano.',
        "You can't create an account yet. Your daily number stays on the previous screen for as long as you keep the app open.":
            'Todavía no puedes crear una cuenta. Tu cifra diaria se queda en la pantalla anterior mientras mantengas la app abierta.',
        'Back to my number':
            'Volver a mi cifra',
        "We can't work out your daily number without today's balance.":
            'No podemos calcular tu cifra diaria sin el saldo de hoy.',
        'What would you like help with?': '¿Con qué quieres ayuda?',
        "Pick one. In a minute you'll know what you can spend each day.": 'Elige una. En un minuto sabrás cuánto puedes gastar cada día.',
        'Make my money last': 'Hacer que mi dinero dure',
        'Keep some money aside': 'Ahorrar algo de dinero',
        'Feel in control': 'Sentir que tengo el control',
        'How much is in your bank right now?': '¿Cuánto tienes ahora mismo en el banco?',
        'Leave out any unused overdraft.': 'No incluyas el descubierto que no hayas usado.',
        'Change currency': 'Cambiar moneda',
        'When does your money land?': '¿Cuándo llega tu dinero?',
        'Not sure? Plan for the next 4 weeks': '¿No estás seguro? Planea para las próximas 4 semanas',
        "Add screenshots from your banking app. Stash's AI picks out what you spent.":
            'Haz capturas de tu app del banco. La IA de Stash detecta lo que gastaste.',
        'We keep the amount, shop, date and category, never the screenshot.':
            'Solo guardamos el importe, el comercio, la fecha y la categoría, nunca la captura de pantalla.',
        'For a truer number': 'Para una cifra más precisa',
        'Your budget': 'Tu presupuesto',
        'Save your plan.': 'Guarda tu plan.',
        'Create an account to keep it. Then try Pro free for 7 days.': 'Crea una cuenta para conservarlo. Luego prueba Pro gratis durante 7 días.',
        'Before rent and bills': 'Antes del alquiler o las facturas',
        '{amount} stays outside your plan.': '{amount} queda fuera de tu plan.',
        'short by {date}': 'faltarán para el {date}',
        'Sending…': 'Enviando…',
        'Hide code': 'Ocultar código',
        'Use Apple or Google instead': 'Usar Apple o Google en su lugar',
        "By continuing you confirm you're 13 or over and agree to the":
            'Al continuar, confirmas que tienes 13 años o más y aceptas los',
        'Under 13?': '¿Menos de 13?',
        "I'm 13 or over after all": 'En realidad, tengo 13 años o más',
        'Sign-in failed. Please try again.': 'Error al iniciar sesión. Inténtalo de nuevo.',
        'Sign-in could not complete. Please try again.': 'No se pudo completar el inicio de sesión. Inténtalo de nuevo.',
        'Could not create your account. Please try again.': 'No se pudo crear tu cuenta. Inténtalo de nuevo.',
        'Could not resend the confirmation email. Please try again.':
            'No se pudo reenviar el correo de confirmación. Inténtalo de nuevo.',
        "Sign-in didn't complete. Your answers are still here; try again or use another method.":
            'El inicio de sesión no se completó. Tus respuestas siguen aquí; inténtalo de nuevo o usa otro método.',
        'Try Google again': 'Intentar de nuevo con Google',
        'Show password': 'Mostrar contraseña',
        'Hide password': 'Ocultar contraseña',
    },
    fr: {
        'What did you spend today?': "Qu'as-tu dépensé aujourd'hui ?",
        'Type what you spent today.': "Saisis ce que tu as dépensé aujourd'hui.",
        'Privacy': 'Confidentialité',
        'Remove {merchant}': 'Retirer {merchant}',
        'Total {amount}': 'Total : {amount}',
        'See my daily number': 'Voir mon montant quotidien',
        'Add one by hand': 'En ajouter une à la main',
        'Choose screenshots': "Choisir des captures d'écran",
        'Type it instead': 'Le saisir plutôt',
        'Nothing yet': 'Rien pour le moment',
        'Reading your screenshots…': "Lecture de tes captures d'écran…",
        'Finding each payment…': 'Recherche de chaque paiement…',
        'Almost there. Long lists can take up to a minute.': "Presque fini. Les longues listes peuvent prendre jusqu'à une minute.",
        'Looks like a repeat': 'Semble être un doublon',
        'Add this one': 'Ajouter celui-ci',
        'Add these {count}': 'Ajouter ces {count}',
        'None of these': 'Aucun de ceux-ci',
        'Enter an amount, like 4.50': 'Saisis un montant, par exemple 4,50',
        'Add spending': 'Ajouter la dépense',
        'Food & groceries': 'Repas & courses',
        'Getting around': 'Déplacements',
        'Going out & fun': 'Sorties & loisirs',
        'Other spending': 'Autres dépenses',
        'Your free scan has been used. Type it instead.': 'Ton scan gratuit a été utilisé. Saisis-le plutôt.',
        "We couldn't find spending from today or yesterday in those screenshots. Type it instead.":
            "Nous n'avons trouvé aucune dépense d'aujourd'hui ou d'hier sur ces captures d'écran. Saisis-les plutôt.",
        'Scanning is busy right now. Type it instead, or try again later.':
            'Le scan est surchargé pour le moment. Saisis-le plutôt, ou réessaie plus tard.',
        "We couldn't read those screenshots. Try again, or type it instead.":
            "Nous n'avons pas pu lire ces captures d'écran. Réessaie, ou saisis-le plutôt.",
        "Scanning isn't available on this phone. Type it instead.":
            "Le scan n'est pas disponible sur ce téléphone. Saisis-le plutôt.",
        "You've used your free statement check. Tap Add a payment to add what you pay.":
            'Tu as déjà utilisé ta vérification de relevé gratuite. Touche « Ajouter un paiement » pour ajouter ce que tu paies.',
        "We couldn't check a statement just now. Tap Add a payment, or try again in a minute.":
            "On n'a pas pu vérifier un relevé à l'instant. Touche « Ajouter un paiement » ou réessaie dans une minute.",
        'You spent {amount} today': "Tu as dépensé {amount} aujourd'hui",
        'You spent {amount} since yesterday': 'Tu as dépensé {amount} depuis hier',
        'until {date}': "jusqu'au {date}",
        "Here's your number.": 'Voici ton chiffre.',
        'Add rent or bills': 'Ajouter loyer ou factures',
        'Change rent or bills': 'Modifier loyer ou factures',
        'a day until {date}': "par jour jusqu'au {date}",
        'Each day': 'Par jour',
        "Rounded down, never up. Payments you've already made aren't counted, and money you expect later isn't added until it arrives.":
            "Toujours arrondi à l'inférieur, jamais au supérieur. Les paiements déjà effectués ne sont pas comptés, et l'argent attendu plus tard n'est ajouté qu'à son arrivée.",
        'Money you have now': "L'argent que tu as maintenant",
        'Bank accounts': 'Comptes bancaires',
        'Your money needs to last until then.': "Ton argent doit tenir jusque-là.",
        "Your daily number covers anything you don't add here, such as food.":
            "Ton montant quotidien couvre tout ce que tu n'ajoutes pas ici, comme la nourriture.",
        'Show my daily number': 'Afficher mon montant quotidien',
        "We couldn't start the scan. Check your connection and try again, or type it instead.":
            "Nous n'avons pas pu lancer le scan. Vérifie ta connexion et réessaie, ou saisis-le plutôt.",
        "You can't create an account yet. Your daily number stays on the previous screen for as long as you keep the app open.":
            "Tu ne peux pas encore créer de compte. Ton montant quotidien reste sur l'écran précédent tant que tu gardes l'appli ouverte.",
        'Back to my number':
            'Retour à mon montant',
        "We can't work out your daily number without today's balance.":
            "On ne peut pas calculer ton montant quotidien sans le solde d'aujourd'hui.",
        'What would you like help with?': "Avec quoi veux-tu de l'aide ?",
        "Pick one. In a minute you'll know what you can spend each day.": 'Choisis-en un. Dans une minute, tu sauras combien tu peux dépenser chaque jour.',
        'Make my money last': 'Faire durer mon argent',
        'Keep some money aside': "Mettre un peu d'argent de côté",
        'Feel in control': 'Garder le contrôle',
        'How much is in your bank right now?': 'Combien as-tu en banque en ce moment ?',
        'Leave out any unused overdraft.': 'Ne compte pas le découvert non utilisé.',
        'Change currency': 'Changer de devise',
        'When does your money land?': 'Quand arrive ton argent ?',
        'Not sure? Plan for the next 4 weeks': 'Pas sûr ? Prévois pour les 4 prochaines semaines',
        "Add screenshots from your banking app. Stash's AI picks out what you spent.":
            "Fais des captures d'écran de ton appli bancaire. L'IA de Stash repère ce que tu as dépensé.",
        'We keep the amount, shop, date and category, never the screenshot.':
            "Nous ne gardons que le montant, le commerçant, la date et la catégorie, jamais la capture d'écran.",
        'For a truer number': 'Pour un chiffre plus juste',
        'Your budget': 'Ton budget',
        'Save your plan.': 'Enregistre ton plan.',
        'Create an account to keep it. Then try Pro free for 7 days.': 'Crée un compte pour le garder. Puis essaie Pro gratuitement pendant 7 jours.',
        'Before rent and bills': 'Avant le loyer ou les factures',
        '{amount} stays outside your plan.': '{amount} reste en dehors de ton plan.',
        'short by {date}': 'manquants d’ici le {date}',
        'Sending…': 'Envoi…',
        'Hide code': 'Masquer le code',
        'Use Apple or Google instead': 'Utiliser Apple ou Google à la place',
        "By continuing you confirm you're 13 or over and agree to the":
            'En continuant, tu confirmes avoir 13 ans ou plus et acceptes les',
        'Under 13?': 'Moins de 13 ans ?',
        "I'm 13 or over after all": "En fait, j'ai 13 ans ou plus",
        'Sign-in failed. Please try again.': 'Échec de la connexion. Réessaie.',
        'Sign-in could not complete. Please try again.': 'Impossible de terminer la connexion. Réessaie.',
        'Could not create your account. Please try again.': 'Impossible de créer ton compte. Réessaie.',
        'Could not resend the confirmation email. Please try again.':
            "Impossible de renvoyer l'e-mail de confirmation. Réessaie.",
        "Sign-in didn't complete. Your answers are still here; try again or use another method.":
            "La connexion ne s'est pas terminée. Tes réponses sont toujours là ; réessaie ou utilise une autre méthode.",
        'Try Google again': 'Réessayer avec Google',
        'Show password': 'Afficher le mot de passe',
        'Hide password': 'Masquer le mot de passe',
    },
    it: {
        'What did you spend today?': 'Cosa hai speso oggi?',
        'Type what you spent today.': 'Scrivi quanto hai speso oggi.',
        'Privacy': 'Informativa privacy',
        'Remove {merchant}': 'Rimuovi {merchant}',
        'Total {amount}': 'Totale {amount}',
        'See my daily number': 'Vedi la mia cifra giornaliera',
        'Add one by hand': 'Aggiungine uno a mano',
        'Choose screenshots': 'Scegli gli screenshot',
        'Type it instead': 'Scrivilo invece',
        'Nothing yet': 'Ancora niente',
        'Reading your screenshots…': 'Lettura dei tuoi screenshot…',
        'Finding each payment…': 'Ricerca di ogni pagamento…',
        'Almost there. Long lists can take up to a minute.': 'Quasi fatto. Gli elenchi lunghi possono richiedere fino a un minuto.',
        'Looks like a repeat': 'Sembra un doppione',
        'Add this one': 'Aggiungi questo',
        'Add these {count}': 'Aggiungi questi {count}',
        'None of these': 'Nessuno di questi',
        'Enter an amount, like 4.50': 'Inserisci un importo, ad esempio 4,50',
        'Add spending': 'Aggiungi spesa',
        'Food & groceries': 'Cibo e spesa',
        'Getting around': 'Spostamenti',
        'Going out & fun': 'Uscite e svago',
        'Other spending': 'Altre spese',
        'Your free scan has been used. Type it instead.': 'Hai già usato la tua scansione gratuita. Scrivilo invece.',
        "We couldn't find spending from today or yesterday in those screenshots. Type it instead.":
            'Non abbiamo trovato spese di oggi o di ieri in questi screenshot. Scrivile invece.',
        'Scanning is busy right now. Type it instead, or try again later.':
            'La scansione è occupata in questo momento. Scrivilo invece, o riprova più tardi.',
        "We couldn't read those screenshots. Try again, or type it instead.":
            'Non siamo riusciti a leggere questi screenshot. Riprova o scrivilo invece.',
        "Scanning isn't available on this phone. Type it instead.":
            'La scansione non è disponibile su questo telefono. Scrivilo invece.',
        "You've used your free statement check. Tap Add a payment to add what you pay.":
            "Hai già usato il controllo gratuito dell'estratto conto. Tocca «Aggiungi un pagamento» per aggiungere cosa paghi.",
        "We couldn't check a statement just now. Tap Add a payment, or try again in a minute.":
            'Non siamo riusciti a controllare un estratto conto proprio ora. Tocca «Aggiungi un pagamento» o riprova tra un minuto.',
        'You spent {amount} today': 'Oggi hai speso {amount}',
        'You spent {amount} since yesterday': 'Hai speso {amount} da ieri',
        'until {date}': 'fino al {date}',
        "Here's your number.": 'Ecco la tua cifra.',
        'Add rent or bills': 'Aggiungi affitto o bollette',
        'Change rent or bills': 'Modifica affitto o bollette',
        'a day until {date}': 'al giorno fino al {date}',
        'Each day': 'Ogni giorno',
        "Rounded down, never up. Payments you've already made aren't counted, and money you expect later isn't added until it arrives.":
            'Sempre arrotondato per difetto, mai per eccesso. I pagamenti che hai già fatto non vengono contati, e i soldi che aspetti più avanti non vengono aggiunti finché non arrivano.',
        'Money you have now': 'Soldi che hai ora',
        'Bank accounts': 'Conti bancari',
        'Your money needs to last until then.': 'I tuoi soldi devono bastare fino ad allora.',
        "Your daily number covers anything you don't add here, such as food.":
            'La tua cifra giornaliera copre tutto ciò che non aggiungi qui, come il cibo.',
        'Show my daily number': 'Mostra la mia cifra giornaliera',
        "We couldn't start the scan. Check your connection and try again, or type it instead.":
            'Non siamo riusciti ad avviare la scansione. Controlla la connessione e riprova, o scrivilo invece.',
        "You can't create an account yet. Your daily number stays on the previous screen for as long as you keep the app open.":
            "Non puoi ancora creare un account. La tua cifra giornaliera resta nella schermata precedente finché tieni l'app aperta.",
        'Back to my number':
            'Torna alla mia cifra',
        "We can't work out your daily number without today's balance.":
            'Non possiamo calcolare la tua cifra giornaliera senza il saldo di oggi.',
        'What would you like help with?': 'Con cosa possiamo aiutarti?',
        "Pick one. In a minute you'll know what you can spend each day.": 'Scegline uno. Tra un minuto saprai quanto puoi spendere ogni giorno.',
        'Make my money last': 'Far durare i miei soldi',
        'Keep some money aside': 'Mettere via un po\' di soldi',
        'Feel in control': 'Avere tutto sotto controllo',
        'How much is in your bank right now?': 'Quanto hai in banca adesso?',
        'Leave out any unused overdraft.': 'Non includere lo scoperto non utilizzato.',
        'Change currency': 'Cambia valuta',
        'When does your money land?': 'Quando arrivano i tuoi soldi?',
        'Not sure? Plan for the next 4 weeks': 'Non sei sicuro? Pianifica per le prossime 4 settimane',
        "Add screenshots from your banking app. Stash's AI picks out what you spent.":
            "Fai degli screenshot della tua app bancaria. L'IA di Stash trova cosa hai speso.",
        'We keep the amount, shop, date and category, never the screenshot.':
            "Conserviamo solo l'importo, l'esercente, la data e la categoria, mai lo screenshot.",
        'For a truer number': 'Per una cifra più precisa',
        'Your budget': 'Il tuo budget',
        'Save your plan.': 'Salva il tuo piano.',
        'Create an account to keep it. Then try Pro free for 7 days.': 'Crea un account per conservarlo. Poi prova Pro gratis per 7 giorni.',
        'Before rent and bills': 'Prima di affitto o bollette',
        '{amount} stays outside your plan.': '{amount} resta fuori dal tuo piano.',
        'short by {date}': 'mancanti entro il {date}',
        'Sending…': 'Invio…',
        'Hide code': 'Nascondi codice',
        'Use Apple or Google instead': 'Usa invece Apple o Google',
        "By continuing you confirm you're 13 or over and agree to the":
            'Continuando, confermi di avere almeno 13 anni e accetti i',
        'Under 13?': 'Meno di 13 anni?',
        "I'm 13 or over after all": 'In realtà, ho almeno 13 anni',
        'Sign-in failed. Please try again.': 'Accesso non riuscito. Riprova.',
        'Sign-in could not complete. Please try again.': "Impossibile completare l'accesso. Riprova.",
        'Could not create your account. Please try again.': 'Impossibile creare il tuo account. Riprova.',
        'Could not resend the confirmation email. Please try again.':
            "Impossibile reinviare l'email di conferma. Riprova.",
        "Sign-in didn't complete. Your answers are still here; try again or use another method.":
            "L'accesso non è stato completato. Le tue risposte sono ancora qui; riprova o usa un altro metodo.",
        'Try Google again': 'Riprova con Google',
        'Show password': 'Mostra password',
        'Hide password': 'Nascondi password',
    },
    nl: {
        'What did you spend today?': 'Wat heb je vandaag uitgegeven?',
        'Type what you spent today.': 'Typ wat je vandaag hebt uitgegeven.',
        'Privacy': 'Privacybeleid',
        'Remove {merchant}': '{merchant} verwijderen',
        'Total {amount}': 'Totaal {amount}',
        'See my daily number': 'Bekijk mijn dagbedrag',
        'Add one by hand': 'Eén handmatig toevoegen',
        'Choose screenshots': 'Screenshots kiezen',
        'Type it instead': 'Liever typen',
        'Nothing yet': 'Nog niets',
        'Reading your screenshots…': 'Je screenshots worden gelezen…',
        'Finding each payment…': 'Elke betaling wordt gezocht…',
        'Almost there. Long lists can take up to a minute.': 'Bijna klaar. Lange lijsten kunnen tot een minuut duren.',
        'Looks like a repeat': 'Lijkt een herhaling',
        'Add this one': 'Deze toevoegen',
        'Add these {count}': 'Deze {count} toevoegen',
        'None of these': 'Geen van deze',
        'Enter an amount, like 4.50': 'Vul een bedrag in, zoals 4,50',
        'Add spending': 'Uitgave toevoegen',
        'Food & groceries': 'Eten & boodschappen',
        'Getting around': 'Vervoer',
        'Going out & fun': 'Uitgaan & plezier',
        'Other spending': 'Overige uitgaven',
        'Your free scan has been used. Type it instead.': 'Je gratis scan is gebruikt. Typ het liever in.',
        "We couldn't find spending from today or yesterday in those screenshots. Type it instead.":
            'We vonden in die screenshots geen uitgaven van vandaag of gisteren. Typ ze liever in.',
        'Scanning is busy right now. Type it instead, or try again later.':
            'Scannen is nu even druk. Typ het in, of probeer het later opnieuw.',
        "We couldn't read those screenshots. Try again, or type it instead.":
            'We konden die screenshots niet lezen. Probeer het opnieuw, of typ het in.',
        "Scanning isn't available on this phone. Type it instead.":
            'Scannen is niet beschikbaar op deze telefoon. Typ het liever in.',
        "You've used your free statement check. Tap Add a payment to add what you pay.":
            'Je hebt je gratis afschriftcheck al gebruikt. Tik op ‘Betaling toevoegen’ om toe te voegen wat je betaalt.',
        "We couldn't check a statement just now. Tap Add a payment, or try again in a minute.":
            'We konden nu geen afschrift controleren. Tik op ‘Betaling toevoegen’ of probeer het over een minuut opnieuw.',
        'You spent {amount} today': 'Je hebt vandaag {amount} uitgegeven',
        'You spent {amount} since yesterday': 'Je hebt sinds gisteren {amount} uitgegeven',
        'until {date}': 'tot {date}',
        "Here's your number.": 'Dit is je getal.',
        'Add rent or bills': 'Huur of rekeningen toevoegen',
        'Change rent or bills': 'Huur of rekeningen wijzigen',
        'a day until {date}': 'per dag tot {date}',
        'Each day': 'Per dag',
        "Rounded down, never up. Payments you've already made aren't counted, and money you expect later isn't added until it arrives.":
            'Altijd naar beneden afgerond, nooit naar boven. Betalingen die je al hebt gedaan tellen niet mee, en geld dat je later verwacht wordt pas meegeteld als het binnen is.',
        'Money you have now': 'Geld dat je nu hebt',
        'Bank accounts': 'Bankrekeningen',
        'Your money needs to last until then.': 'Je geld moet tot dan meegaan.',
        "Your daily number covers anything you don't add here, such as food.":
            'Je dagbedrag dekt alles wat je hier niet toevoegt, zoals eten.',
        'Show my daily number': 'Toon mijn dagbedrag',
        "We couldn't start the scan. Check your connection and try again, or type it instead.":
            'We konden de scan niet starten. Controleer je verbinding en probeer het opnieuw, of typ het in.',
        "You can't create an account yet. Your daily number stays on the previous screen for as long as you keep the app open.":
            'Je kunt nog geen account maken. Je dagbedrag blijft op het vorige scherm staan zolang je de app open houdt.',
        'Back to my number':
            'Terug naar mijn bedrag',
        "We can't work out your daily number without today's balance.":
            'We kunnen je dagbedrag niet berekenen zonder het saldo van vandaag.',
        'What would you like help with?': 'Waarmee kunnen we je helpen?',
        "Pick one. In a minute you'll know what you can spend each day.": 'Kies er een. Over een minuut weet je hoeveel je elke dag kunt uitgeven.',
        'Make my money last': 'Mijn geld laten strekken',
        'Keep some money aside': 'Wat geld opzij zetten',
        'Feel in control': 'Alles onder controle hebben',
        'How much is in your bank right now?': 'Hoeveel staat er nu op je bank?',
        'Leave out any unused overdraft.': 'Laat ongebruikte roodstand weg.',
        'Change currency': 'Valuta wijzigen',
        'When does your money land?': 'Wanneer komt je geld binnen?',
        'Not sure? Plan for the next 4 weeks': 'Niet zeker? Plan voor de komende 4 weken',
        "Add screenshots from your banking app. Stash's AI picks out what you spent.":
            'Maak screenshots van je bankapp. De AI van Stash zoekt uit wat je hebt uitgegeven.',
        'We keep the amount, shop, date and category, never the screenshot.':
            'We bewaren alleen het bedrag, de winkel, de datum en de categorie, nooit de screenshot.',
        'For a truer number': 'Voor een preciezer getal',
        'Your budget': 'Je budget',
        'Save your plan.': 'Sla je plan op.',
        'Create an account to keep it. Then try Pro free for 7 days.': 'Maak een account om het te bewaren. Probeer daarna Pro 7 dagen gratis.',
        'Before rent and bills': 'Vóór huur of rekeningen',
        '{amount} stays outside your plan.': '{amount} blijft buiten je plan.',
        'short by {date}': 'tekort tegen {date}',
        'Sending…': 'Versturen…',
        'Hide code': 'Code verbergen',
        'Use Apple or Google instead': 'In plaats daarvan Apple of Google gebruiken',
        "By continuing you confirm you're 13 or over and agree to the":
            'Door verder te gaan bevestig je dat je 13 of ouder bent en akkoord gaat met de',
        'Under 13?': 'Jonger dan 13?',
        "I'm 13 or over after all": 'Ik ben toch 13 of ouder',
        'Sign-in failed. Please try again.': 'Inloggen mislukt. Probeer het opnieuw.',
        'Sign-in could not complete. Please try again.': 'Inloggen kon niet worden voltooid. Probeer het opnieuw.',
        'Could not create your account. Please try again.': 'Je account kon niet worden aangemaakt. Probeer het opnieuw.',
        'Could not resend the confirmation email. Please try again.':
            'De bevestigingsmail kon niet opnieuw worden verzonden. Probeer het opnieuw.',
        "Sign-in didn't complete. Your answers are still here; try again or use another method.":
            'Inloggen is niet voltooid. Je antwoorden staan er nog; probeer het opnieuw of gebruik een andere methode.',
        'Try Google again': 'Probeer Google opnieuw',
        'Show password': 'Wachtwoord tonen',
        'Hide password': 'Wachtwoord verbergen',
    },
    tr: {
        'What did you spend today?': 'Bugün ne harcadın?',
        'Type what you spent today.': 'Bugün harcadığını yaz.',
        'Privacy': 'Gizlilik',
        'Remove {merchant}': 'Kaldır: {merchant}',
        'Total {amount}': 'Toplam {amount}',
        'See my daily number': 'Günlük tutarımı gör',
        'Add one by hand': 'Elle bir tane ekle',
        'Choose screenshots': 'Ekran görüntülerini seç',
        'Type it instead': 'Bunun yerine yaz',
        'Nothing yet': 'Henüz bir şey yok',
        'Reading your screenshots…': 'Ekran görüntülerin okunuyor…',
        'Finding each payment…': 'Her ödeme bulunuyor…',
        'Almost there. Long lists can take up to a minute.': 'Neredeyse bitti. Uzun listeler bir dakikaya kadar sürebilir.',
        'Looks like a repeat': 'Tekrar gibi görünüyor',
        'Add this one': 'Bunu ekle',
        'Add these {count}': 'Bu {count} tanesini ekle',
        'None of these': 'Hiçbiri',
        'Enter an amount, like 4.50': 'Bir tutar gir, örneğin 4,50',
        'Add spending': 'Harcamayı ekle',
        'Food & groceries': 'Yemek ve market',
        'Getting around': 'Ulaşım',
        'Going out & fun': 'Dışarı çıkma ve eğlence',
        'Other spending': 'Diğer harcamalar',
        'Your free scan has been used. Type it instead.': 'Ücretsiz taramanı kullandın. Bunun yerine yaz.',
        "We couldn't find spending from today or yesterday in those screenshots. Type it instead.":
            'Bu ekran görüntülerinde bugüne veya düne ait harcama bulamadık. Bunun yerine yaz.',
        'Scanning is busy right now. Type it instead, or try again later.':
            'Tarama şu an yoğun. Bunun yerine yaz ya da daha sonra tekrar dene.',
        "We couldn't read those screenshots. Try again, or type it instead.":
            'Bu ekran görüntülerini okuyamadık. Tekrar dene ya da bunun yerine yaz.',
        "Scanning isn't available on this phone. Type it instead.": 'Bu telefonda tarama kullanılamıyor. Bunun yerine yaz.',
        "You've used your free statement check. Tap Add a payment to add what you pay.":
            'Ücretsiz hesap özeti kontrolünü kullandın. Ödediklerini eklemek için "Ödeme ekle"ye dokun.',
        "We couldn't check a statement just now. Tap Add a payment, or try again in a minute.":
            'Şu an hesap özetini kontrol edemedik. "Ödeme ekle"ye dokun ya da bir dakika sonra tekrar dene.',
        'You spent {amount} today': 'Bugün {amount} harcadın',
        'You spent {amount} since yesterday': 'Dünden beri {amount} harcadın',
        'until {date}': '{date} tarihine kadar',
        "Here's your number.": 'İşte rakamın.',
        'Add rent or bills': 'Kira veya fatura ekle',
        'Change rent or bills': 'Kira veya faturayı değiştir',
        'a day until {date}': '{date} tarihine kadar günde',
        'Each day': 'Her gün',
        "Rounded down, never up. Payments you've already made aren't counted, and money you expect later isn't added until it arrives.":
            'Her zaman aşağı yuvarlanır, asla yukarı değil. Zaten yaptığın ödemeler sayılmaz ve ileride beklediğin para gelene kadar eklenmez.',
        'Money you have now': 'Şu an sahip olduğun para',
        'Bank accounts': 'Banka hesapları',
        'Your money needs to last until then.': 'Paranın o zamana kadar yetmesi gerekiyor.',
        "Your daily number covers anything you don't add here, such as food.":
            'Günlük tutarın, buraya eklemediğin her şeyi karşılar; örneğin yemek.',
        'Show my daily number': 'Günlük tutarımı göster',
        "We couldn't start the scan. Check your connection and try again, or type it instead.":
            'Taramayı başlatamadık. Bağlantını kontrol edip tekrar dene ya da bunun yerine yaz.',
        "You can't create an account yet. Your daily number stays on the previous screen for as long as you keep the app open.":
            'Henüz hesap oluşturamazsın. Günlük tutarın, uygulamayı açık tuttuğun sürece önceki ekranda kalır.',
        'Back to my number':
            'Tutarıma dön',
        "We can't work out your daily number without today's balance.":
            'Bugünkü bakiyen olmadan günlük tutarını hesaplayamayız.',
        'What would you like help with?': 'Ne konuda yardım istersin?',
        "Pick one. In a minute you'll know what you can spend each day.": 'Birini seç. Bir dakika içinde her gün ne kadar harcayabileceğini öğreneceksin.',
        'Make my money last': 'Paramın yetmesini sağlamak',
        'Keep some money aside': 'Biraz para biriktirmek',
        'Feel in control': 'Kontrolü elimde hissetmek',
        'How much is in your bank right now?': 'Şu an bankanda ne kadar var?',
        'Leave out any unused overdraft.': 'Kullanılmayan kredili mevduatı dahil etme.',
        'Change currency': 'Para birimini değiştir',
        'When does your money land?': 'Paran ne zaman yatıyor?',
        'Not sure? Plan for the next 4 weeks': 'Emin değil misin? Önümüzdeki 4 hafta için planla',
        "Add screenshots from your banking app. Stash's AI picks out what you spent.":
            "Bankacılık uygulamandan ekran görüntüleri ekle. Stash'in yapay zekâsı ne harcadığını bulur.",
        'We keep the amount, shop, date and category, never the screenshot.':
            'Yalnızca tutarı, işyerini, tarihi ve kategoriyi saklarız; ekran görüntüsünü asla.',
        'For a truer number': 'Daha doğru bir rakam için',
        'Your budget': 'Bütçen',
        'Save your plan.': 'Planını kaydet.',
        'Create an account to keep it. Then try Pro free for 7 days.': 'Onu saklamak için bir hesap oluştur. Sonra Pro’yu 7 gün ücretsiz dene.',
        'Before rent and bills': 'Kira veya fatura öncesi',
        '{amount} stays outside your plan.': '{amount} planının dışında kalıyor.',
        'short by {date}': '{date} tarihine kadar eksik',
        'Sending…': 'Gönderiliyor…',
        'Hide code': 'Kodu gizle',
        'Use Apple or Google instead': 'Bunun yerine Apple veya Google kullan',
        "By continuing you confirm you're 13 or over and agree to the":
            'Devam ederek 13 yaşında veya daha büyük olduğunu onaylar ve şunu kabul edersin:',
        'Under 13?': "13'ten küçük mü?",
        "I'm 13 or over after all": 'Aslında 13 yaşında veya daha büyüğüm',
        'Sign-in failed. Please try again.': 'Giriş başarısız oldu. Lütfen tekrar dene.',
        'Sign-in could not complete. Please try again.': 'Giriş tamamlanamadı. Lütfen tekrar dene.',
        'Could not create your account. Please try again.': 'Hesabın oluşturulamadı. Lütfen tekrar dene.',
        'Could not resend the confirmation email. Please try again.':
            'Onay e-postası yeniden gönderilemedi. Lütfen tekrar dene.',
        "Sign-in didn't complete. Your answers are still here; try again or use another method.":
            'Giriş tamamlanmadı. Cevapların hâlâ burada; tekrar dene ya da başka bir yöntem kullan.',
        'Try Google again': "Google'ı tekrar dene",
        'Show password': 'Şifreyi göster',
        'Hide password': 'Şifreyi gizle',
    },
};
