// constants/i18n/onboardingSpendStrings.ts
//
// Copy for the v6 student onboarding (UK activation, 23 Sep 2026): the new
// spend step ("What did you spend today?", screenshots / Type it instead /
// Nothing yet), its scan and type sheets, the daily-number reveal, and the
// D18 rewording of the money, date, payments and save screens.
//
// Owning surfaces (components/onboarding/plan/):
//   PlanOnboardingFlow.tsx, screens/SpendTodayScreen.tsx,
//   sheets/SpendReviewSheet.tsx, sheets/TypeSpendSheet.tsx,
//   screens/MoneyTodayScreen.tsx, screens/DateToReachScreen.tsx,
//   screens/RevealScreen.tsx, screens/SavePlanScreen.tsx,
//   screens/PaymentsScreen.tsx, sheets/AddUpSheet.tsx, sheets/HowSheet.tsx.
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
    'Screenshot your banking app: Monzo, Starling, Revolut, Santander or any bank. Up to 6.',
    'Type what you spent today.',
    'Stash’s AI reads the payments, then the screenshots are deleted. We keep the amount, merchant, date and category.',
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
    'Keep your daily number.',
    "You can't create an account yet. Your daily number stays on the previous screen for as long as you keep the app open.",
    'Back to my number',
    "We can't work out your daily number without today's balance.",
    // Money, date, payments (D18)
    "How much is in your bank right now? Include what's left of your loan.",
    'Money you have now',
    'Bank accounts',
    'When does your next student loan land?',
    'Your money needs to last until then.',
    'Next loan lands',
    "Your daily number covers anything you don't add here, such as food.",
    'Show my daily number',
] as const;

export const ONBOARDING_SPEND_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
    ar: {
        'What did you spend today?': 'ماذا أنفقت اليوم؟',
        'Screenshot your banking app: Monzo, Starling, Revolut, Santander or any bank. Up to 6.':
            'التقط لقطة شاشة لتطبيق البنك: Monzo أو Starling أو Revolut أو Santander أو أي بنك. حتى 6.',
        'Type what you spent today.': 'اكتب ما أنفقته اليوم.',
        'Stash’s AI reads the payments, then the screenshots are deleted. We keep the amount, merchant, date and category.':
            'يقرأ الذكاء الاصطناعي في Stash المدفوعات، ثم تُحذف لقطات الشاشة. نحتفظ بالمبلغ والتاجر والتاريخ والفئة.',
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
        "How much is in your bank right now? Include what's left of your loan.":
            'كم لديك في البنك الآن؟ أضف ما تبقى من قرضك.',
        'Money you have now': 'المال الذي لديك الآن',
        'Bank accounts': 'الحسابات المصرفية',
        'When does your next student loan land?': 'متى يصل قرضك الطلابي التالي؟',
        'Your money needs to last until then.': 'يجب أن يكفيك مالك حتى ذلك الحين.',
        'Next loan lands': 'موعد وصول القرض التالي',
        "Your daily number covers anything you don't add here, such as food.":
            'يغطي رقمك اليومي كل ما لا تضيفه هنا، مثل الطعام.',
        'Show my daily number': 'أظهر رقمي اليومي',
        "We couldn't start the scan. Check your connection and try again, or type it instead.":
            'تعذّر علينا بدء المسح. تحقّق من اتصالك وحاول مرة أخرى، أو اكتبه بدلًا من ذلك.',
        'Keep your daily number.':
            'احتفظ برقمك اليومي.',
        "You can't create an account yet. Your daily number stays on the previous screen for as long as you keep the app open.":
            'لا يمكنك إنشاء حساب بعد. يبقى رقمك اليومي في الشاشة السابقة طالما أبقيت التطبيق مفتوحًا.',
        'Back to my number':
            'العودة إلى رقمي',
        "We can't work out your daily number without today's balance.":
            'لا يمكننا حساب رقمك اليومي دون رصيد اليوم.',
    },
    de: {
        'What did you spend today?': 'Was hast du heute ausgegeben?',
        'Screenshot your banking app: Monzo, Starling, Revolut, Santander or any bank. Up to 6.':
            'Mach Screenshots deiner Banking-App: Monzo, Starling, Revolut, Santander oder jede andere Bank. Bis zu 6.',
        'Type what you spent today.': 'Gib ein, was du heute ausgegeben hast.',
        'Stash’s AI reads the payments, then the screenshots are deleted. We keep the amount, merchant, date and category.':
            'Die KI von Stash liest die Zahlungen, danach werden die Screenshots gelöscht. Wir behalten Betrag, Händler, Datum und Kategorie.',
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
        "How much is in your bank right now? Include what's left of your loan.":
            'Wie viel ist gerade auf deinem Konto? Zähl mit, was von deinem Darlehen übrig ist.',
        'Money you have now': 'Geld, das du jetzt hast',
        'Bank accounts': 'Bankkonten',
        'When does your next student loan land?': 'Wann kommt dein nächstes Studiendarlehen?',
        'Your money needs to last until then.': 'Dein Geld muss bis dahin reichen.',
        'Next loan lands': 'Nächstes Darlehen kommt',
        "Your daily number covers anything you don't add here, such as food.":
            'Dein Tagesbetrag deckt alles ab, was du hier nicht einträgst, zum Beispiel Essen.',
        'Show my daily number': 'Meinen Tagesbetrag zeigen',
        "We couldn't start the scan. Check your connection and try again, or type it instead.":
            'Wir konnten den Scan nicht starten. Prüf deine Verbindung und versuch es erneut, oder tipp es ein.',
        'Keep your daily number.':
            'Behalte deinen Tagesbetrag.',
        "You can't create an account yet. Your daily number stays on the previous screen for as long as you keep the app open.":
            'Du kannst noch kein Konto erstellen. Dein Tagesbetrag bleibt auf dem vorherigen Bildschirm, solange du die App geöffnet lässt.',
        'Back to my number':
            'Zurück zu meinem Betrag',
        "We can't work out your daily number without today's balance.":
            'Ohne deinen heutigen Kontostand können wir deinen Tagesbetrag nicht berechnen.',
    },
    es: {
        'What did you spend today?': '¿Qué has gastado hoy?',
        'Screenshot your banking app: Monzo, Starling, Revolut, Santander or any bank. Up to 6.':
            'Haz capturas de tu app del banco: Monzo, Starling, Revolut, Santander o cualquier banco. Hasta 6.',
        'Type what you spent today.': 'Escribe lo que gastaste hoy.',
        'Stash’s AI reads the payments, then the screenshots are deleted. We keep the amount, merchant, date and category.':
            'La IA de Stash lee los pagos y luego se borran las capturas. Guardamos el importe, el comercio, la fecha y la categoría.',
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
        "How much is in your bank right now? Include what's left of your loan.":
            '¿Cuánto tienes ahora mismo en el banco? Incluye lo que te queda del préstamo.',
        'Money you have now': 'Dinero que tienes ahora',
        'Bank accounts': 'Cuentas bancarias',
        'When does your next student loan land?': '¿Cuándo llega tu próximo préstamo de estudiante?',
        'Your money needs to last until then.': 'Tu dinero tiene que durar hasta entonces.',
        'Next loan lands': 'Llega el próximo préstamo',
        "Your daily number covers anything you don't add here, such as food.":
            'Tu cifra diaria cubre todo lo que no añadas aquí, como la comida.',
        'Show my daily number': 'Mostrar mi cifra diaria',
        "We couldn't start the scan. Check your connection and try again, or type it instead.":
            'No pudimos iniciar el escaneo. Revisa tu conexión e inténtalo de nuevo, o escríbelo a mano.',
        'Keep your daily number.':
            'Guarda tu cifra diaria.',
        "You can't create an account yet. Your daily number stays on the previous screen for as long as you keep the app open.":
            'Todavía no puedes crear una cuenta. Tu cifra diaria se queda en la pantalla anterior mientras mantengas la app abierta.',
        'Back to my number':
            'Volver a mi cifra',
        "We can't work out your daily number without today's balance.":
            'No podemos calcular tu cifra diaria sin el saldo de hoy.',
    },
    fr: {
        'What did you spend today?': "Qu'as-tu dépensé aujourd'hui ?",
        'Screenshot your banking app: Monzo, Starling, Revolut, Santander or any bank. Up to 6.':
            "Fais des captures d'écran de ton appli bancaire : Monzo, Starling, Revolut, Santander ou toute autre banque. Jusqu'à 6.",
        'Type what you spent today.': "Saisis ce que tu as dépensé aujourd'hui.",
        'Stash’s AI reads the payments, then the screenshots are deleted. We keep the amount, merchant, date and category.':
            "L'IA de Stash lit les paiements, puis les captures d'écran sont supprimées. Nous gardons le montant, le commerçant, la date et la catégorie.",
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
        "How much is in your bank right now? Include what's left of your loan.":
            "Combien as-tu en banque en ce moment ? Compte ce qu'il reste de ton prêt.",
        'Money you have now': "L'argent que tu as maintenant",
        'Bank accounts': 'Comptes bancaires',
        'When does your next student loan land?': 'Quand arrive ton prochain prêt étudiant ?',
        'Your money needs to last until then.': "Ton argent doit tenir jusque-là.",
        'Next loan lands': 'Arrivée du prochain prêt',
        "Your daily number covers anything you don't add here, such as food.":
            "Ton montant quotidien couvre tout ce que tu n'ajoutes pas ici, comme la nourriture.",
        'Show my daily number': 'Afficher mon montant quotidien',
        "We couldn't start the scan. Check your connection and try again, or type it instead.":
            "Nous n'avons pas pu lancer le scan. Vérifie ta connexion et réessaie, ou saisis-le plutôt.",
        'Keep your daily number.':
            'Garde ton montant quotidien.',
        "You can't create an account yet. Your daily number stays on the previous screen for as long as you keep the app open.":
            "Tu ne peux pas encore créer de compte. Ton montant quotidien reste sur l'écran précédent tant que tu gardes l'appli ouverte.",
        'Back to my number':
            'Retour à mon montant',
        "We can't work out your daily number without today's balance.":
            "On ne peut pas calculer ton montant quotidien sans le solde d'aujourd'hui.",
    },
    it: {
        'What did you spend today?': 'Cosa hai speso oggi?',
        'Screenshot your banking app: Monzo, Starling, Revolut, Santander or any bank. Up to 6.':
            'Fai uno screenshot della tua app bancaria: Monzo, Starling, Revolut, Santander o qualsiasi banca. Fino a 6.',
        'Type what you spent today.': 'Scrivi quanto hai speso oggi.',
        'Stash’s AI reads the payments, then the screenshots are deleted. We keep the amount, merchant, date and category.':
            "L'IA di Stash legge i pagamenti, poi gli screenshot vengono eliminati. Conserviamo l'importo, l'esercente, la data e la categoria.",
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
        "How much is in your bank right now? Include what's left of your loan.":
            'Quanto hai in banca adesso? Includi quello che resta del tuo prestito.',
        'Money you have now': 'Soldi che hai ora',
        'Bank accounts': 'Conti bancari',
        'When does your next student loan land?': 'Quando arriva il tuo prossimo prestito studentesco?',
        'Your money needs to last until then.': 'I tuoi soldi devono bastare fino ad allora.',
        'Next loan lands': 'Arrivo del prossimo prestito',
        "Your daily number covers anything you don't add here, such as food.":
            'La tua cifra giornaliera copre tutto ciò che non aggiungi qui, come il cibo.',
        'Show my daily number': 'Mostra la mia cifra giornaliera',
        "We couldn't start the scan. Check your connection and try again, or type it instead.":
            'Non siamo riusciti ad avviare la scansione. Controlla la connessione e riprova, o scrivilo invece.',
        'Keep your daily number.':
            'Tieni la tua cifra giornaliera.',
        "You can't create an account yet. Your daily number stays on the previous screen for as long as you keep the app open.":
            "Non puoi ancora creare un account. La tua cifra giornaliera resta nella schermata precedente finché tieni l'app aperta.",
        'Back to my number':
            'Torna alla mia cifra',
        "We can't work out your daily number without today's balance.":
            'Non possiamo calcolare la tua cifra giornaliera senza il saldo di oggi.',
    },
    nl: {
        'What did you spend today?': 'Wat heb je vandaag uitgegeven?',
        'Screenshot your banking app: Monzo, Starling, Revolut, Santander or any bank. Up to 6.':
            'Maak screenshots van je bankapp: Monzo, Starling, Revolut, Santander of elke andere bank. Tot 6.',
        'Type what you spent today.': 'Typ wat je vandaag hebt uitgegeven.',
        'Stash’s AI reads the payments, then the screenshots are deleted. We keep the amount, merchant, date and category.':
            'De AI van Stash leest de betalingen, daarna worden de screenshots verwijderd. We bewaren het bedrag, de winkel, de datum en de categorie.',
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
        "How much is in your bank right now? Include what's left of your loan.":
            'Hoeveel staat er nu op je bank? Tel mee wat er over is van je lening.',
        'Money you have now': 'Geld dat je nu hebt',
        'Bank accounts': 'Bankrekeningen',
        'When does your next student loan land?': 'Wanneer komt je volgende studielening binnen?',
        'Your money needs to last until then.': 'Je geld moet tot dan meegaan.',
        'Next loan lands': 'Volgende lening komt binnen',
        "Your daily number covers anything you don't add here, such as food.":
            'Je dagbedrag dekt alles wat je hier niet toevoegt, zoals eten.',
        'Show my daily number': 'Toon mijn dagbedrag',
        "We couldn't start the scan. Check your connection and try again, or type it instead.":
            'We konden de scan niet starten. Controleer je verbinding en probeer het opnieuw, of typ het in.',
        'Keep your daily number.':
            'Bewaar je dagbedrag.',
        "You can't create an account yet. Your daily number stays on the previous screen for as long as you keep the app open.":
            'Je kunt nog geen account maken. Je dagbedrag blijft op het vorige scherm staan zolang je de app open houdt.',
        'Back to my number':
            'Terug naar mijn bedrag',
        "We can't work out your daily number without today's balance.":
            'We kunnen je dagbedrag niet berekenen zonder het saldo van vandaag.',
    },
    tr: {
        'What did you spend today?': 'Bugün ne harcadın?',
        'Screenshot your banking app: Monzo, Starling, Revolut, Santander or any bank. Up to 6.':
            'Bankacılık uygulamanın ekran görüntüsünü al: Monzo, Starling, Revolut, Santander veya herhangi bir banka. En fazla 6.',
        'Type what you spent today.': 'Bugün harcadığını yaz.',
        'Stash’s AI reads the payments, then the screenshots are deleted. We keep the amount, merchant, date and category.':
            "Stash'in yapay zekâsı ödemeleri okur, ardından ekran görüntüleri silinir. Tutarı, işyerini, tarihi ve kategoriyi saklarız.",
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
        "How much is in your bank right now? Include what's left of your loan.":
            'Şu an bankanda ne kadar var? Kredinden kalanı da dahil et.',
        'Money you have now': 'Şu an sahip olduğun para',
        'Bank accounts': 'Banka hesapları',
        'When does your next student loan land?': 'Bir sonraki öğrenci kredin ne zaman yatıyor?',
        'Your money needs to last until then.': 'Paranın o zamana kadar yetmesi gerekiyor.',
        'Next loan lands': 'Sonraki kredi yatışı',
        "Your daily number covers anything you don't add here, such as food.":
            'Günlük tutarın, buraya eklemediğin her şeyi karşılar; örneğin yemek.',
        'Show my daily number': 'Günlük tutarımı göster',
        "We couldn't start the scan. Check your connection and try again, or type it instead.":
            'Taramayı başlatamadık. Bağlantını kontrol edip tekrar dene ya da bunun yerine yaz.',
        'Keep your daily number.':
            'Günlük tutarını sakla.',
        "You can't create an account yet. Your daily number stays on the previous screen for as long as you keep the app open.":
            'Henüz hesap oluşturamazsın. Günlük tutarın, uygulamayı açık tuttuğun sürece önceki ekranda kalır.',
        'Back to my number':
            'Tutarıma dön',
        "We can't work out your daily number without today's balance.":
            'Bugünkü bakiyen olmadan günlük tutarını hesaplayamayız.',
    },
};
