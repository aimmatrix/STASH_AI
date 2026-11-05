// constants/i18n/reminderStrings.ts
//
// Daily logging reminder copy (UK activation, W4, 23 Sep 2026):
//   - components/onboarding/ReminderStep.tsx: the last sign-up step, which sets
//     up the 8:30pm reminder and offers "Allow notifications".
//   - lib/loggingReminder.ts: the reminder save errors. The notification's
//     own words ("What’s in your account now?" / "Update it in 5 seconds.",
//     since the tap opens the balance check-in) live in
//     balanceCheckInStrings.ts.
//   - app/logging-reminder.tsx: the reminder settings screen.
//
// English-source-keyed like every other module here (see autoStrings.ts for the
// merge order). {time} stays verbatim in every language; it is filled after
// translation at the call site. "Daily logging reminder" lives in
// profileScreensStrings.ts (with "Notifications are off for Stash"), and
// "Not now", "Back", "Saving…", "Open Settings" and "Please try again." in
// earlier modules; none are redeclared here.

import type { LanguageCode } from './languages';

/** Every English source string this module translates. */
export const REMINDER_UI_STRINGS = [
    // ReminderStep
    'We’ll remind you at {time} to log today.',
    'Want a reminder at {time} to log today?',
    'Allow notifications so the reminder shows on your lock screen. You can change the time in Profile.',
    'Allow notifications so we can remind you.',
    'Allow notifications',
    // app/logging-reminder.tsx
    'Your daily check-in',
    'Could not load your reminder · Try again',
    'Pick a time that suits you. Logging what you spent takes a few seconds.',
    'Remind me every day',
    '{time} · Change time',
    'This reminder uses this device’s local time and repeats even after you log an expense. You can turn it off here whenever you like.',
    'Save reminder',
    'Reminder not saved',
    // lib/loggingReminder.ts save errors (shown in an Alert)
    'Choose a valid reminder time.',
    'Allow notifications in your device settings to receive reminders.',
    // components/NotificationPrePrompt.tsx (the bottom sheet before the OS prompt).
    // {0} is the reminder time, filled after translation with fillTokens.
    'One nudge each evening',
    'Keeps your safe-to-spend right. We’ll also tell you before a bill or subscription charges.',
    'Remind me at {0}',
    // Logging catch-up pilot (lib/loggingReminder.ts, app/logging-reminder.tsx; flag loggingCatchUp)
    'Anything to add from today?',
    'Anything to add from this week?',
    'A quick catch-up keeps your number right.',
    'Your reminder',
    'Reminder frequency',
    'Which day?',
    'Daily',
    'This reminder now asks if you have anything to add from today, not your balance. Choose Off if you would rather not get it.',
    'This reminder uses this device’s local time and skips a day you have already checked in. You can turn it off here whenever you like.',
] as const;

export const REMINDER_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
    ar: {
        'We’ll remind you at {time} to log today.': 'سنذكّرك عند {time} لتسجيل مصروف اليوم.',
        'Want a reminder at {time} to log today?': 'هل تريد تذكيرًا عند {time} لتسجيل مصروف اليوم؟',
        'Allow notifications so the reminder shows on your lock screen. You can change the time in Profile.':
            'اسمح بالإشعارات ليظهر التذكير على شاشة القفل. يمكنك تغيير الوقت من الملف الشخصي.',
        'Allow notifications so we can remind you.': 'اسمح بالإشعارات حتى نتمكن من تذكيرك.',
        'Allow notifications': 'السماح بالإشعارات',
        'Your daily check-in': 'تذكيرك اليومي',
        'Could not load your reminder · Try again': 'تعذّر تحميل التذكير · حاول مرة أخرى',
        'Pick a time that suits you. Logging what you spent takes a few seconds.':
            'اختر وقتًا يناسبك. تسجيل ما أنفقته يستغرق بضع ثوانٍ.',
        'Remind me every day': 'ذكّرني كل يوم',
        '{time} · Change time': '{time} · تغيير الوقت',
        'This reminder uses this device’s local time and repeats even after you log an expense. You can turn it off here whenever you like.':
            'يستخدم هذا التذكير التوقيت المحلي لهذا الجهاز ويتكرر حتى بعد تسجيل مصروف. يمكنك إيقافه من هنا متى شئت.',
        'Save reminder': 'حفظ التذكير',
        'Reminder not saved': 'لم يُحفظ التذكير',
        'Choose a valid reminder time.': 'اختر وقتًا صالحًا للتذكير.',
        'Allow notifications in your device settings to receive reminders.':
            'اسمح بالإشعارات من إعدادات جهازك لتصلك التذكيرات.',
        'One nudge each evening': 'تذكير واحد كل مساء',
        'Keeps your safe-to-spend right. We’ll also tell you before a bill or subscription charges.':
            'يُبقي مبلغك الآمن للإنفاق دقيقًا. وسنخبرك أيضًا قبل أن تُخصم فاتورة أو اشتراك.',
        'Remind me at {0}': 'ذكّرني عند {0}',
        'Anything to add from today?': 'هل لديك ما تضيفه من اليوم؟',
        'Anything to add from this week?': 'هل لديك ما تضيفه من هذا الأسبوع؟',
        'A quick catch-up keeps your number right.': 'مراجعة سريعة تُبقي رقمك دقيقًا.',
        'Your reminder': 'تذكيرك',
        'Reminder frequency': 'عدد مرات التذكير',
        'This reminder now asks if you have anything to add from today, not your balance. Choose Off if you would rather not get it.': 'يسألك هذا التذكير الآن إن كان لديك ما تضيفه من اليوم، وليس عن رصيدك. اختر «إيقاف» إن كنت لا تريده.',
        'This reminder uses this device’s local time and skips a day you have already checked in. You can turn it off here whenever you like.': 'يستخدم هذا التذكير التوقيت المحلي لهذا الجهاز ويتخطى أي يوم سجّلت فيه بالفعل. يمكنك إيقافه من هنا متى شئت.',
        'Which day?': 'أي يوم؟',
        'Daily': 'يوميًا',
    },
    de: {
        'We’ll remind you at {time} to log today.': 'Wir erinnern dich um {time}, den heutigen Tag zu erfassen.',
        'Want a reminder at {time} to log today?': 'Möchtest du um {time} eine Erinnerung, den heutigen Tag zu erfassen?',
        'Allow notifications so the reminder shows on your lock screen. You can change the time in Profile.':
            'Erlaube Mitteilungen, damit die Erinnerung auf deinem Sperrbildschirm erscheint. Die Uhrzeit kannst du im Profil ändern.',
        'Allow notifications so we can remind you.': 'Erlaube Mitteilungen, damit wir dich erinnern können.',
        'Allow notifications': 'Mitteilungen erlauben',
        'Your daily check-in': 'Dein täglicher Check-in',
        'Could not load your reminder · Try again': 'Erinnerung konnte nicht geladen werden · Erneut versuchen',
        'Pick a time that suits you. Logging what you spent takes a few seconds.':
            'Wähle eine Uhrzeit, die dir passt. Deine Ausgaben zu erfassen dauert nur ein paar Sekunden.',
        'Remind me every day': 'Jeden Tag erinnern',
        '{time} · Change time': '{time} · Uhrzeit ändern',
        'This reminder uses this device’s local time and repeats even after you log an expense. You can turn it off here whenever you like.':
            'Diese Erinnerung nutzt die Ortszeit dieses Geräts und kommt auch, wenn du schon eine Ausgabe erfasst hast. Du kannst sie hier jederzeit ausschalten.',
        'Save reminder': 'Erinnerung speichern',
        'Reminder not saved': 'Erinnerung nicht gespeichert',
        'Choose a valid reminder time.': 'Wähle eine gültige Uhrzeit für die Erinnerung.',
        'Allow notifications in your device settings to receive reminders.':
            'Erlaube Mitteilungen in den Geräteeinstellungen, um Erinnerungen zu erhalten.',
        'One nudge each evening': 'Jeden Abend eine Erinnerung',
        'Keeps your safe-to-spend right. We’ll also tell you before a bill or subscription charges.':
            'Hält dein verfügbares Geld genau. Wir sagen dir außerdem Bescheid, bevor eine Rechnung oder ein Abo abgebucht wird.',
        'Remind me at {0}': 'Erinnere mich um {0}',
        'Anything to add from today?': 'Gibt es heute etwas nachzutragen?',
        'Anything to add from this week?': 'Gibt es diese Woche etwas nachzutragen?',
        'A quick catch-up keeps your number right.': 'Ein kurzes Nachtragen hält deine Zahl richtig.',
        'Your reminder': 'Deine Erinnerung',
        'Reminder frequency': 'Wie oft erinnern',
        'This reminder now asks if you have anything to add from today, not your balance. Choose Off if you would rather not get it.': 'Diese Erinnerung fragt jetzt, ob du heute etwas nachzutragen hast, nicht nach deinem Kontostand. Wähle Aus, wenn du sie nicht möchtest.',
        'This reminder uses this device’s local time and skips a day you have already checked in. You can turn it off here whenever you like.': 'Diese Erinnerung nutzt die Ortszeit dieses Geräts und entfällt an Tagen, an denen du schon nachgetragen hast. Du kannst sie hier jederzeit ausschalten.',
        'Which day?': 'Welcher Tag?',
        'Daily': 'Täglich',
    },
    es: {
        'We’ll remind you at {time} to log today.': 'Te recordaremos a las {time} que registres lo de hoy.',
        'Want a reminder at {time} to log today?': '¿Quieres un recordatorio a las {time} para registrar lo de hoy?',
        'Allow notifications so the reminder shows on your lock screen. You can change the time in Profile.':
            'Permite las notificaciones para que el recordatorio aparezca en tu pantalla de bloqueo. Puedes cambiar la hora en Perfil.',
        'Allow notifications so we can remind you.': 'Permite las notificaciones para que podamos recordártelo.',
        'Allow notifications': 'Permitir notificaciones',
        'Your daily check-in': 'Tu registro diario',
        'Could not load your reminder · Try again': 'No se pudo cargar tu recordatorio · Reintentar',
        'Pick a time that suits you. Logging what you spent takes a few seconds.':
            'Elige la hora que mejor te venga. Registrar lo que gastaste lleva unos segundos.',
        'Remind me every day': 'Recordármelo cada día',
        '{time} · Change time': '{time} · Cambiar hora',
        'This reminder uses this device’s local time and repeats even after you log an expense. You can turn it off here whenever you like.':
            'Este recordatorio usa la hora local de este dispositivo y se repite aunque ya hayas registrado un gasto. Puedes desactivarlo aquí cuando quieras.',
        'Save reminder': 'Guardar recordatorio',
        'Reminder not saved': 'Recordatorio no guardado',
        'Choose a valid reminder time.': 'Elige una hora válida para el recordatorio.',
        'Allow notifications in your device settings to receive reminders.':
            'Permite las notificaciones en los ajustes del dispositivo para recibir recordatorios.',
        'One nudge each evening': 'Un aviso cada tarde',
        'Keeps your safe-to-spend right. We’ll also tell you before a bill or subscription charges.':
            'Mantiene tu cantidad segura de gastar al día. También te avisaremos antes de que se cobre una factura o suscripción.',
        'Remind me at {0}': 'Recuérdamelo a las {0}',
        'Anything to add from today?': '¿Algo que añadir de hoy?',
        'Anything to add from this week?': '¿Algo que añadir de esta semana?',
        'A quick catch-up keeps your number right.': 'Ponerte al día un momento mantiene tu cifra correcta.',
        'Your reminder': 'Tu recordatorio',
        'Reminder frequency': 'Frecuencia del recordatorio',
        'This reminder now asks if you have anything to add from today, not your balance. Choose Off if you would rather not get it.': 'Este recordatorio ahora te pregunta si tienes algo que añadir de hoy, no tu saldo. Elige Desactivado si prefieres no recibirlo.',
        'This reminder uses this device’s local time and skips a day you have already checked in. You can turn it off here whenever you like.': 'Este recordatorio usa la hora local de este dispositivo y se salta los días en que ya te pusiste al día. Puedes desactivarlo aquí cuando quieras.',
        'Which day?': '¿Qué día?',
        'Daily': 'Diario',
    },
    fr: {
        'We’ll remind you at {time} to log today.': 'Nous te rappellerons à {time} de noter tes dépenses du jour.',
        'Want a reminder at {time} to log today?': 'Veux-tu un rappel à {time} pour noter tes dépenses du jour ?',
        'Allow notifications so the reminder shows on your lock screen. You can change the time in Profile.':
            'Autorise les notifications pour que le rappel s’affiche sur ton écran verrouillé. Tu peux changer l’heure dans Profil.',
        'Allow notifications so we can remind you.': 'Autorise les notifications pour que nous puissions te le rappeler.',
        'Allow notifications': 'Autoriser les notifications',
        'Your daily check-in': 'Ton point quotidien',
        'Could not load your reminder · Try again': 'Impossible de charger ton rappel · Réessayer',
        'Pick a time that suits you. Logging what you spent takes a few seconds.':
            'Choisis l’heure qui te convient. Noter tes dépenses ne prend que quelques secondes.',
        'Remind me every day': 'Me le rappeler chaque jour',
        '{time} · Change time': '{time} · Changer l’heure',
        'This reminder uses this device’s local time and repeats even after you log an expense. You can turn it off here whenever you like.':
            'Ce rappel utilise l’heure locale de cet appareil et revient même après que tu as noté une dépense. Tu peux le désactiver ici quand tu le souhaites.',
        'Save reminder': 'Enregistrer le rappel',
        'Reminder not saved': 'Rappel non enregistré',
        'Choose a valid reminder time.': 'Choisis une heure de rappel valide.',
        'Allow notifications in your device settings to receive reminders.':
            'Autorise les notifications dans les réglages de ton appareil pour recevoir les rappels.',
        'One nudge each evening': 'Un rappel chaque soir',
        'Keeps your safe-to-spend right. We’ll also tell you before a bill or subscription charges.':
            'Garde ton montant sûr à dépenser à jour. On te préviendra aussi avant le prélèvement d’une facture ou d’un abonnement.',
        'Remind me at {0}': 'Me rappeler à {0}',
        'Anything to add from today?': 'Quelque chose à ajouter aujourd’hui ?',
        'Anything to add from this week?': 'Quelque chose à ajouter cette semaine ?',
        'A quick catch-up keeps your number right.': 'Une mise à jour rapide garde ton chiffre juste.',
        'Your reminder': 'Ton rappel',
        'Reminder frequency': 'Fréquence du rappel',
        'This reminder now asks if you have anything to add from today, not your balance. Choose Off if you would rather not get it.': 'Ce rappel te demande désormais si tu as quelque chose à ajouter aujourd’hui, et non ton solde. Choisis Désactivé si tu préfères ne pas le recevoir.',
        'This reminder uses this device’s local time and skips a day you have already checked in. You can turn it off here whenever you like.': 'Ce rappel utilise l’heure locale de cet appareil et saute les jours où tu as déjà fait le point. Tu peux le désactiver ici quand tu veux.',
        'Which day?': 'Quel jour ?',
        'Daily': 'Quotidien',
    },
    it: {
        'We’ll remind you at {time} to log today.': 'Ti ricorderemo alle {time} di registrare la giornata.',
        'Want a reminder at {time} to log today?': 'Vuoi un promemoria alle {time} per registrare la giornata?',
        'Allow notifications so the reminder shows on your lock screen. You can change the time in Profile.':
            'Consenti le notifiche per vedere il promemoria sulla schermata di blocco. Puoi cambiare l’orario in Profilo.',
        'Allow notifications so we can remind you.': 'Consenti le notifiche così possiamo ricordartelo.',
        'Allow notifications': 'Consenti notifiche',
        'Your daily check-in': 'Il tuo check-in quotidiano',
        'Could not load your reminder · Try again': 'Impossibile caricare il promemoria · Riprova',
        'Pick a time that suits you. Logging what you spent takes a few seconds.':
            'Scegli l’orario che preferisci. Registrare quello che hai speso richiede pochi secondi.',
        'Remind me every day': 'Ricordamelo ogni giorno',
        '{time} · Change time': '{time} · Cambia orario',
        'This reminder uses this device’s local time and repeats even after you log an expense. You can turn it off here whenever you like.':
            'Questo promemoria usa l’ora locale del dispositivo e si ripete anche dopo che hai registrato una spesa. Puoi disattivarlo qui quando vuoi.',
        'Save reminder': 'Salva promemoria',
        'Reminder not saved': 'Promemoria non salvato',
        'Choose a valid reminder time.': 'Scegli un orario valido per il promemoria.',
        'Allow notifications in your device settings to receive reminders.':
            'Consenti le notifiche nelle impostazioni del dispositivo per ricevere i promemoria.',
        'One nudge each evening': 'Un promemoria ogni sera',
        'Keeps your safe-to-spend right. We’ll also tell you before a bill or subscription charges.':
            'Tiene aggiornato il tuo importo spendibile in sicurezza. Ti avviseremo anche prima che venga addebitata una bolletta o un abbonamento.',
        'Remind me at {0}': 'Ricordamelo alle {0}',
        'Anything to add from today?': 'Qualcosa da aggiungere di oggi?',
        'Anything to add from this week?': 'Qualcosa da aggiungere di questa settimana?',
        'A quick catch-up keeps your number right.': 'Un rapido aggiornamento mantiene giusta la tua cifra.',
        'Your reminder': 'Il tuo promemoria',
        'Reminder frequency': 'Frequenza del promemoria',
        'This reminder now asks if you have anything to add from today, not your balance. Choose Off if you would rather not get it.': 'Questo promemoria ora ti chiede se hai qualcosa da aggiungere di oggi, non il tuo saldo. Scegli Disattivato se preferisci non riceverlo.',
        'This reminder uses this device’s local time and skips a day you have already checked in. You can turn it off here whenever you like.': 'Questo promemoria usa l’ora locale di questo dispositivo e salta i giorni in cui hai già fatto il punto. Puoi disattivarlo qui quando vuoi.',
        'Which day?': 'Quale giorno?',
        'Daily': 'Ogni giorno',
    },
    nl: {
        'We’ll remind you at {time} to log today.': 'We herinneren je om {time} eraan om vandaag bij te houden.',
        'Want a reminder at {time} to log today?': 'Wil je om {time} een herinnering om vandaag bij te houden?',
        'Allow notifications so the reminder shows on your lock screen. You can change the time in Profile.':
            'Sta meldingen toe zodat de herinnering op je vergrendelscherm verschijnt. Je kunt de tijd wijzigen in Profiel.',
        'Allow notifications so we can remind you.': 'Sta meldingen toe zodat we je kunnen herinneren.',
        'Allow notifications': 'Meldingen toestaan',
        'Your daily check-in': 'Je dagelijkse check-in',
        'Could not load your reminder · Try again': 'Je herinnering kon niet worden geladen · Opnieuw proberen',
        'Pick a time that suits you. Logging what you spent takes a few seconds.':
            'Kies een tijd die jou uitkomt. Bijhouden wat je hebt uitgegeven kost maar een paar seconden.',
        'Remind me every day': 'Herinner me elke dag',
        '{time} · Change time': '{time} · Tijd wijzigen',
        'This reminder uses this device’s local time and repeats even after you log an expense. You can turn it off here whenever you like.':
            'Deze herinnering gebruikt de lokale tijd van dit apparaat en komt ook als je al een uitgave hebt vastgelegd. Je kunt hem hier altijd uitzetten.',
        'Save reminder': 'Herinnering opslaan',
        'Reminder not saved': 'Herinnering niet opgeslagen',
        'Choose a valid reminder time.': 'Kies een geldige tijd voor de herinnering.',
        'Allow notifications in your device settings to receive reminders.':
            'Sta meldingen toe in de instellingen van je apparaat om herinneringen te ontvangen.',
        'One nudge each evening': 'Elke avond één herinnering',
        'Keeps your safe-to-spend right. We’ll also tell you before a bill or subscription charges.':
            'Houdt je veilig te besteden bedrag kloppend. We waarschuwen je ook voordat een rekening of abonnement wordt afgeschreven.',
        'Remind me at {0}': 'Herinner me om {0}',
        'Anything to add from today?': 'Nog iets toe te voegen van vandaag?',
        'Anything to add from this week?': 'Nog iets toe te voegen van deze week?',
        'A quick catch-up keeps your number right.': 'Even bijwerken houdt je bedrag kloppend.',
        'Your reminder': 'Je herinnering',
        'Reminder frequency': 'Hoe vaak herinneren',
        'This reminder now asks if you have anything to add from today, not your balance. Choose Off if you would rather not get it.': 'Deze herinnering vraagt nu of je iets van vandaag wilt toevoegen, niet naar je saldo. Kies Uit als je hem liever niet krijgt.',
        'This reminder uses this device’s local time and skips a day you have already checked in. You can turn it off here whenever you like.': 'Deze herinnering gebruikt de lokale tijd van dit apparaat en slaat een dag over waarop je al hebt bijgewerkt. Je kunt hem hier altijd uitzetten.',
        'Which day?': 'Welke dag?',
        'Daily': 'Dagelijks',
    },
    tr: {
        'We’ll remind you at {time} to log today.': 'Bugünü kaydetmen için sana {time} saatinde hatırlatacağız.',
        'Want a reminder at {time} to log today?': 'Bugünü kaydetmen için {time} saatinde hatırlatma ister misin?',
        'Allow notifications so the reminder shows on your lock screen. You can change the time in Profile.':
            'Hatırlatmanın kilit ekranında görünmesi için bildirimlere izin ver. Saati Profil’den değiştirebilirsin.',
        'Allow notifications so we can remind you.': 'Sana hatırlatabilmemiz için bildirimlere izin ver.',
        'Allow notifications': 'Bildirimlere izin ver',
        'Your daily check-in': 'Günlük kontrolün',
        'Could not load your reminder · Try again': 'Hatırlatman yüklenemedi · Tekrar dene',
        'Pick a time that suits you. Logging what you spent takes a few seconds.':
            'Sana uygun bir saat seç. Harcadıklarını kaydetmek birkaç saniye sürer.',
        'Remind me every day': 'Her gün hatırlat',
        '{time} · Change time': '{time} · Saati değiştir',
        'This reminder uses this device’s local time and repeats even after you log an expense. You can turn it off here whenever you like.':
            'Bu hatırlatma bu cihazın yerel saatini kullanır ve bir harcama kaydetsen bile tekrarlanır. İstediğin zaman buradan kapatabilirsin.',
        'Save reminder': 'Hatırlatmayı kaydet',
        'Reminder not saved': 'Hatırlatma kaydedilmedi',
        'Choose a valid reminder time.': 'Geçerli bir hatırlatma saati seç.',
        'Allow notifications in your device settings to receive reminders.':
            'Hatırlatmaları almak için cihaz ayarlarından bildirimlere izin ver.',
        'One nudge each evening': 'Her akşam tek bir hatırlatma',
        'Keeps your safe-to-spend right. We’ll also tell you before a bill or subscription charges.':
            'Güvenle harcayabileceğin tutarı doğru tutar. Bir fatura veya abonelik tahsil edilmeden önce de sana haber veririz.',
        'Remind me at {0}': 'Bana {0} saatinde hatırlat',
        'Anything to add from today?': 'Bugünden eklemek istediğin bir şey var mı?',
        'Anything to add from this week?': 'Bu haftadan eklemek istediğin bir şey var mı?',
        'A quick catch-up keeps your number right.': 'Kısa bir güncelleme rakamını doğru tutar.',
        'Your reminder': 'Hatırlatıcın',
        'Reminder frequency': 'Hatırlatma sıklığı',
        'This reminder now asks if you have anything to add from today, not your balance. Choose Off if you would rather not get it.': 'Bu hatırlatıcı artık bakiyeni değil, bugünden eklemek istediğin bir şey olup olmadığını soruyor. İstemiyorsan Kapalı’yı seç.',
        'This reminder uses this device’s local time and skips a day you have already checked in. You can turn it off here whenever you like.': 'Bu hatırlatıcı bu cihazın yerel saatini kullanır ve zaten güncellediğin günleri atlar. İstediğin zaman buradan kapatabilirsin.',
        'Which day?': 'Hangi gün?',
        'Daily': 'Her gün',
    },
};
