// constants/i18n/balanceCheckInStrings.ts
//
// Balance check-in copy (2026-09-27): the "type the balance your bank app
// shows" daily habit that replaced itemising every purchase.
//   - components/BalanceCheckInModal.tsx: the full check-in sheet — the
//     balance field, the save button, the result (spent/came in/same as last
//     time), the plan line, and the optional "What was it on?" category step.
//   - components/plan/PlanWeekCard.tsx: the "Update balance" primary action
//     and the "Balance updated today" checked-in row.
//   - lib/loggingReminder.ts: the daily reminder notification title and body,
//     which now point at the balance check-in instead of a spend list.
//
// English-source-keyed like every other module here (see autoStrings.ts for
// the merge order). {amount} and {date} stay verbatim; they are filled after
// translation. Reused, deliberately NOT redeclared here: "Skip" and "Close"
// (bulkStrings.ts / supplementalStrings.ts — the modal reuses the app's own
// Skip and Close words), "Saving…" (bulkStrings.ts / supplementalStrings.ts),
// and the CHECK_IN_CATEGORIES names Food/Transport/Shopping/Entertainment/
// Other (already curated CATEGORIES translations). Brand names (Stash) are
// never translated.

import type { LanguageCode } from './languages';

/** Every English source string this module translates. */
export const BALANCE_CHECKIN_UI_STRINGS = [
    'What’s in your account now?',
    'Update it in 5 seconds.',
    'Open your bank app and type the balance you see.',
    'Your balance',
    'Last time: {amount}',
    'Save balance',
    'Log one spend instead',
    'Couldn’t save your balance. Check your connection and try again.',
    'Balance updated',
    'Spent since last time',
    'Came in since last time',
    'Same as last time',
    'You can spend {amount} a day until {date}.',
    'Short by {amount} until {date}.',
    'What was it on?',
    'Couldn’t save that. Try again, or tap Skip.',
    'Update balance',
    'Balance updated today',
    'Enter your balance as a number, like 212.40',
    'In your overdraft? Type 0.',
    'Some spends are still saving. Try again in a moment.',
    '{amount} less than last time',
    '{amount} more than last time',
] as const;

export const BALANCE_CHECKIN_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
    ar: {
        'What’s in your account now?': 'كم لديك في حسابك الآن؟',
        'Update it in 5 seconds.': 'حدّثه في 5 ثوانٍ.',
        'Open your bank app and type the balance you see.':
            'افتح تطبيق البنك الخاص بك واكتب الرصيد الذي تراه.',
        'Your balance': 'رصيدك',
        'Last time: {amount}': 'آخر مرة: {amount}',
        'Save balance': 'حفظ الرصيد',
        'Log one spend instead': 'سجّل مصروفًا واحدًا بدلاً من ذلك',
        'Couldn’t save your balance. Check your connection and try again.':
            'تعذّر حفظ رصيدك. تحقق من اتصالك وحاول مرة أخرى.',
        'Balance updated': 'تم تحديث الرصيد',
        'Spent since last time': 'أُنفق منذ آخر مرة',
        'Came in since last time': 'ورد منذ آخر مرة',
        'Same as last time': 'كما في آخر مرة',
        'You can spend {amount} a day until {date}.': 'يمكنك إنفاق {amount} في اليوم حتى {date}.',
        'Short by {amount} until {date}.': 'العجز بمقدار {amount} حتى {date}.',
        'What was it on?': 'على ماذا كان؟',
        'Couldn’t save that. Try again, or tap Skip.': 'تعذّر حفظ ذلك. حاول مرة أخرى، أو اضغط تخطّي.',
        'Update balance': 'تحديث الرصيد',
        'Balance updated today': 'تم تحديث الرصيد اليوم',
        'Enter your balance as a number, like 212.40': 'اكتب رصيدك كرقم، مثل 212.40',
        'In your overdraft? Type 0.': 'رصيدك بالسالب؟ اكتب 0.',
        'Some spends are still saving. Try again in a moment.': 'بعض المصروفات لا تزال قيد الحفظ. حاول مرة أخرى بعد قليل.',
        '{amount} less than last time': '{amount} أقل من آخر مرة',
        '{amount} more than last time': '{amount} أكثر من آخر مرة',
    },
    de: {
        'What’s in your account now?': 'Was ist gerade auf deinem Konto?',
        'Update it in 5 seconds.': 'In 5 Sekunden aktualisiert.',
        'Open your bank app and type the balance you see.':
            'Öffne deine Banking-App und gib den Kontostand ein, den du siehst.',
        'Your balance': 'Dein Kontostand',
        'Last time: {amount}': 'Letztes Mal: {amount}',
        'Save balance': 'Kontostand speichern',
        'Log one spend instead': 'Stattdessen eine Ausgabe erfassen',
        'Couldn’t save your balance. Check your connection and try again.':
            'Dein Kontostand konnte nicht gespeichert werden. Prüfe deine Verbindung und versuche es erneut.',
        'Balance updated': 'Kontostand aktualisiert',
        'Spent since last time': 'Ausgegeben seit letztem Mal',
        'Came in since last time': 'Eingegangen seit letztem Mal',
        'Same as last time': 'Wie beim letzten Mal',
        'You can spend {amount} a day until {date}.': 'Du kannst {amount} pro Tag bis {date} ausgeben.',
        'Short by {amount} until {date}.': 'Fehlbetrag von {amount} bis {date}.',
        'What was it on?': 'Wofür war das?',
        'Couldn’t save that. Try again, or tap Skip.':
            'Das konnte nicht gespeichert werden. Versuche es erneut oder tippe auf Überspringen.',
        'Update balance': 'Kontostand aktualisieren',
        'Balance updated today': 'Kontostand heute aktualisiert',
        'Enter your balance as a number, like 212.40': 'Gib deinen Kontostand als Zahl ein, z. B. 212,40',
        'In your overdraft? Type 0.': 'Im Dispo? Gib 0 ein.',
        'Some spends are still saving. Try again in a moment.': 'Einige Ausgaben werden noch gespeichert. Versuch es gleich noch einmal.',
        '{amount} less than last time': '{amount} weniger als letztes Mal',
        '{amount} more than last time': '{amount} mehr als letztes Mal',
    },
    es: {
        'What’s in your account now?': '¿Qué tienes ahora en tu cuenta?',
        'Update it in 5 seconds.': 'Actualízalo en 5 segundos.',
        'Open your bank app and type the balance you see.':
            'Abre tu app bancaria y escribe el saldo que ves.',
        'Your balance': 'Tu saldo',
        'Last time: {amount}': 'La última vez: {amount}',
        'Save balance': 'Guardar saldo',
        'Log one spend instead': 'Registrar un gasto en su lugar',
        'Couldn’t save your balance. Check your connection and try again.':
            'No se pudo guardar tu saldo. Comprueba tu conexión e inténtalo de nuevo.',
        'Balance updated': 'Saldo actualizado',
        'Spent since last time': 'Gastado desde la última vez',
        'Came in since last time': 'Ingresado desde la última vez',
        'Same as last time': 'Igual que la última vez',
        'You can spend {amount} a day until {date}.': 'Puedes gastar {amount} al día hasta el {date}.',
        'Short by {amount} until {date}.': 'Te faltan {amount} hasta el {date}.',
        'What was it on?': '¿En qué fue?',
        'Couldn’t save that. Try again, or tap Skip.':
            'No se pudo guardar eso. Inténtalo de nuevo o toca Omitir.',
        'Update balance': 'Actualizar saldo',
        'Balance updated today': 'Saldo actualizado hoy',
        'Enter your balance as a number, like 212.40': 'Escribe tu saldo como un número, por ejemplo 212,40',
        'In your overdraft? Type 0.': '¿En descubierto? Escribe 0.',
        'Some spends are still saving. Try again in a moment.': 'Algunos gastos aún se están guardando. Inténtalo de nuevo en un momento.',
        '{amount} less than last time': '{amount} menos que la última vez',
        '{amount} more than last time': '{amount} más que la última vez',
    },
    fr: {
        'What’s in your account now?': 'Combien as-tu sur ton compte en ce moment ?',
        'Update it in 5 seconds.': 'Mets-le à jour en 5 secondes.',
        'Open your bank app and type the balance you see.':
            'Ouvre ton appli bancaire et saisis le solde que tu vois.',
        'Your balance': 'Ton solde',
        'Last time: {amount}': 'La dernière fois : {amount}',
        'Save balance': 'Enregistrer le solde',
        'Log one spend instead': 'Noter une dépense à la place',
        'Couldn’t save your balance. Check your connection and try again.':
            'Impossible d’enregistrer ton solde. Vérifie ta connexion et réessaie.',
        'Balance updated': 'Solde mis à jour',
        'Spent since last time': 'Dépensé depuis la dernière fois',
        'Came in since last time': 'Reçu depuis la dernière fois',
        'Same as last time': 'Comme la dernière fois',
        'You can spend {amount} a day until {date}.': 'Tu peux dépenser {amount} par jour jusqu’au {date}.',
        'Short by {amount} until {date}.': 'Il te manque {amount} jusqu’au {date}.',
        'What was it on?': 'C’était pour quoi ?',
        'Couldn’t save that. Try again, or tap Skip.':
            'Impossible d’enregistrer ça. Réessaie, ou appuie sur Passer.',
        'Update balance': 'Mettre à jour le solde',
        'Balance updated today': 'Solde mis à jour aujourd’hui',
        'Enter your balance as a number, like 212.40': 'Saisis ton solde en chiffres, par exemple 212,40',
        'In your overdraft? Type 0.': 'À découvert ? Saisis 0.',
        'Some spends are still saving. Try again in a moment.': 'Certaines dépenses sont encore en cours d’enregistrement. Réessaie dans un instant.',
        '{amount} less than last time': '{amount} de moins que la dernière fois',
        '{amount} more than last time': '{amount} de plus que la dernière fois',
    },
    it: {
        'What’s in your account now?': 'Quanto hai sul tuo conto adesso?',
        'Update it in 5 seconds.': 'Aggiornalo in 5 secondi.',
        'Open your bank app and type the balance you see.':
            'Apri la tua app bancaria e inserisci il saldo che vedi.',
        'Your balance': 'Il tuo saldo',
        'Last time: {amount}': "L'ultima volta: {amount}",
        'Save balance': 'Salva saldo',
        'Log one spend instead': 'Registra una spesa invece',
        'Couldn’t save your balance. Check your connection and try again.':
            'Impossibile salvare il tuo saldo. Controlla la connessione e riprova.',
        'Balance updated': 'Saldo aggiornato',
        'Spent since last time': "Speso dall'ultima volta",
        'Came in since last time': "Ricevuto dall'ultima volta",
        'Same as last time': "Come l'ultima volta",
        'You can spend {amount} a day until {date}.': 'Puoi spendere {amount} al giorno fino al {date}.',
        'Short by {amount} until {date}.': 'Ti mancano {amount} fino al {date}.',
        'What was it on?': 'Per cosa era?',
        'Couldn’t save that. Try again, or tap Skip.':
            'Impossibile salvare quello. Riprova, oppure tocca Salta.',
        'Update balance': 'Aggiorna saldo',
        'Balance updated today': 'Saldo aggiornato oggi',
        'Enter your balance as a number, like 212.40': 'Scrivi il tuo saldo come numero, ad esempio 212,40',
        'In your overdraft? Type 0.': 'In scoperto? Scrivi 0.',
        'Some spends are still saving. Try again in a moment.': 'Alcune spese si stanno ancora salvando. Riprova tra un momento.',
        '{amount} less than last time': '{amount} in meno dell’ultima volta',
        '{amount} more than last time': '{amount} in più dell’ultima volta',
    },
    nl: {
        'What’s in your account now?': 'Wat staat er nu op je rekening?',
        'Update it in 5 seconds.': 'Werk het bij in 5 seconden.',
        'Open your bank app and type the balance you see.':
            'Open je bank-app en voer het saldo in dat je ziet.',
        'Your balance': 'Je saldo',
        'Last time: {amount}': 'Vorige keer: {amount}',
        'Save balance': 'Saldo opslaan',
        'Log one spend instead': 'In plaats daarvan een uitgave vastleggen',
        'Couldn’t save your balance. Check your connection and try again.':
            'Je saldo kon niet worden opgeslagen. Controleer je verbinding en probeer het opnieuw.',
        'Balance updated': 'Saldo bijgewerkt',
        'Spent since last time': 'Uitgegeven sinds vorige keer',
        'Came in since last time': 'Binnengekomen sinds vorige keer',
        'Same as last time': 'Hetzelfde als vorige keer',
        'You can spend {amount} a day until {date}.': 'Je kunt {amount} per dag uitgeven tot {date}.',
        'Short by {amount} until {date}.': 'Tekort van {amount} tot {date}.',
        'What was it on?': 'Waar was het voor?',
        'Couldn’t save that. Try again, or tap Skip.':
            'Dat kon niet worden opgeslagen. Probeer het opnieuw, of tik op Overslaan.',
        'Update balance': 'Saldo bijwerken',
        'Balance updated today': 'Saldo vandaag bijgewerkt',
        'Enter your balance as a number, like 212.40': 'Typ je saldo als getal, bijvoorbeeld 212,40',
        'In your overdraft? Type 0.': 'Sta je rood? Typ 0.',
        'Some spends are still saving. Try again in a moment.': 'Sommige uitgaven worden nog opgeslagen. Probeer het zo opnieuw.',
        '{amount} less than last time': '{amount} minder dan vorige keer',
        '{amount} more than last time': '{amount} meer dan vorige keer',
    },
    tr: {
        'What’s in your account now?': 'Hesabında şu an ne kadar var?',
        'Update it in 5 seconds.': '5 saniyede güncelle.',
        'Open your bank app and type the balance you see.':
            'Banka uygulamanı aç ve gördüğün bakiyeyi yaz.',
        'Your balance': 'Bakiyen',
        'Last time: {amount}': 'Geçen sefer: {amount}',
        'Save balance': 'Bakiyeyi kaydet',
        'Log one spend instead': 'Bunun yerine bir harcama kaydet',
        'Couldn’t save your balance. Check your connection and try again.':
            'Bakiyen kaydedilemedi. Bağlantını kontrol edip tekrar dene.',
        'Balance updated': 'Bakiye güncellendi',
        'Spent since last time': 'Geçen seferden bu yana harcanan',
        'Came in since last time': 'Geçen seferden bu yana gelen',
        'Same as last time': 'Geçen seferle aynı',
        'You can spend {amount} a day until {date}.': '{date} tarihine kadar günde {amount} harcayabilirsin.',
        'Short by {amount} until {date}.': '{date} tarihine kadar {amount} eksik.',
        'What was it on?': 'Ne içindi?',
        'Couldn’t save that. Try again, or tap Skip.':
            "Bunu kaydedemedik. Tekrar dene ya da Atla'ya dokun.",
        'Update balance': 'Bakiyeyi güncelle',
        'Balance updated today': 'Bakiye bugün güncellendi',
        'Enter your balance as a number, like 212.40': 'Bakiyeni sayı olarak yaz, örneğin 212,40',
        'In your overdraft? Type 0.': 'Eksi bakiyede misin? 0 yaz.',
        'Some spends are still saving. Try again in a moment.': 'Bazı harcamalar hâlâ kaydediliyor. Birazdan tekrar dene.',
        '{amount} less than last time': 'Son seferden {amount} az',
        '{amount} more than last time': 'Son seferden {amount} fazla',
    },
};
