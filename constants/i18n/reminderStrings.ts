// constants/i18n/reminderStrings.ts
//
// Daily logging reminder copy (UK activation, W4, 23 Sep 2026):
//   - components/onboarding/ReminderStep.tsx: the last sign-up step, which sets
//     up the 8:30pm reminder and offers "Allow notifications".
//   - lib/loggingReminder.ts and lib/notificationService.ts: the reminder body
//     and the reminder save errors.
//   - app/logging-reminder.tsx: the reminder settings screen.
//
// English-source-keyed like every other module here (see autoStrings.ts for the
// merge order). {time} stays verbatim in every language; it is filled after
// translation at the call site. The notification title "What did you spend
// today?" lives in onboardingSpendStrings.ts, "Daily logging reminder" in
// profileScreensStrings.ts, and "Not now", "Back", "Saving…" and "Please try
// again." in earlier modules; none are redeclared here.

import type { LanguageCode } from './languages';

/** Every English source string this module translates. */
export const REMINDER_UI_STRINGS = [
    // Notification body (lib/loggingReminder.ts, lib/notificationService.ts)
    'Log it in 10 seconds.',
    // ReminderStep
    'We’ll remind you every day at {time} to log what you spent.',
    'Want a reminder every day at {time}?',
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
] as const;

export const REMINDER_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
    ar: {
        'Log it in 10 seconds.': 'سجّله في 10 ثوانٍ.',
        'We’ll remind you every day at {time} to log what you spent.': 'سنذكّرك كل يوم عند {time} لتسجيل ما أنفقته.',
        'Want a reminder every day at {time}?': 'هل تريد تذكيرًا كل يوم عند {time}؟',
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
    },
    de: {
        'Log it in 10 seconds.': 'In 10 Sekunden erfasst.',
        'We’ll remind you every day at {time} to log what you spent.': 'Wir erinnern dich jeden Tag um {time}, deine Ausgaben zu erfassen.',
        'Want a reminder every day at {time}?': 'Möchtest du jeden Tag um {time} eine Erinnerung?',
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
    },
    es: {
        'Log it in 10 seconds.': 'Regístralo en 10 segundos.',
        'We’ll remind you every day at {time} to log what you spent.': 'Te recordaremos cada día a las {time} que registres lo que has gastado.',
        'Want a reminder every day at {time}?': '¿Quieres un recordatorio cada día a las {time}?',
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
    },
    fr: {
        'Log it in 10 seconds.': 'Notez-le en 10 secondes.',
        'We’ll remind you every day at {time} to log what you spent.': 'Nous vous rappellerons chaque jour à {time} de noter vos dépenses.',
        'Want a reminder every day at {time}?': 'Voulez-vous un rappel chaque jour à {time} ?',
        'Allow notifications so the reminder shows on your lock screen. You can change the time in Profile.':
            'Autorisez les notifications pour que le rappel s’affiche sur votre écran verrouillé. Vous pouvez changer l’heure dans Profil.',
        'Allow notifications so we can remind you.': 'Autorisez les notifications pour que nous puissions vous le rappeler.',
        'Allow notifications': 'Autoriser les notifications',
        'Your daily check-in': 'Votre point quotidien',
        'Could not load your reminder · Try again': 'Impossible de charger votre rappel · Réessayer',
        'Pick a time that suits you. Logging what you spent takes a few seconds.':
            'Choisissez l’heure qui vous convient. Noter vos dépenses ne prend que quelques secondes.',
        'Remind me every day': 'Me le rappeler chaque jour',
        '{time} · Change time': '{time} · Changer l’heure',
        'This reminder uses this device’s local time and repeats even after you log an expense. You can turn it off here whenever you like.':
            'Ce rappel utilise l’heure locale de cet appareil et revient même après que vous avez noté une dépense. Vous pouvez le désactiver ici quand vous le souhaitez.',
        'Save reminder': 'Enregistrer le rappel',
        'Reminder not saved': 'Rappel non enregistré',
        'Choose a valid reminder time.': 'Choisissez une heure de rappel valide.',
        'Allow notifications in your device settings to receive reminders.':
            'Autorisez les notifications dans les réglages de votre appareil pour recevoir les rappels.',
    },
    it: {
        'Log it in 10 seconds.': 'Registralo in 10 secondi.',
        'We’ll remind you every day at {time} to log what you spent.': 'Ti ricorderemo ogni giorno alle {time} di registrare quello che hai speso.',
        'Want a reminder every day at {time}?': 'Vuoi un promemoria ogni giorno alle {time}?',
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
    },
    nl: {
        'Log it in 10 seconds.': 'Leg het vast in 10 seconden.',
        'We’ll remind you every day at {time} to log what you spent.': 'We herinneren je elke dag om {time} eraan bij te houden wat je hebt uitgegeven.',
        'Want a reminder every day at {time}?': 'Wil je elke dag om {time} een herinnering?',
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
    },
    tr: {
        'Log it in 10 seconds.': '10 saniyede kaydet.',
        'We’ll remind you every day at {time} to log what you spent.': 'Harcadıklarını kaydetmen için sana her gün {time} saatinde hatırlatacağız.',
        'Want a reminder every day at {time}?': 'Her gün {time} saatinde hatırlatma ister misin?',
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
    },
};
