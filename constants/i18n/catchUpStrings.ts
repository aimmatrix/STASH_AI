// constants/i18n/catchUpStrings.ts
//
// Logging habit pilot (flag loggingCatchUp; docs/strategy/logging-habit-plan-2026-11-03.md):
//   - components/CatchUpSheet.tsx, components/CatchUpRow.tsx, hooks/useCatchUp.ts,
//     hooks/useBalanceFreshness.ts and the flag-on ExpenseLoggedToast copy.
//   - components/QuickExpenseModal.tsx: the "before or after your balance
//     update?" question for an expense on the day the balance was updated.
//
// English-source-keyed like every other module here; {date} and {count} stay
// verbatim and are filled after translation. Generic words already owned by
// earlier modules ("Close", "Undo", "Add more", "Update balance",
// "Scanning needs internet.", "{count} expenses saved") are not redeclared.

import type { LanguageCode } from './languages';

export const CATCH_UP_UI_STRINGS = [
    'Anything to add from {date}?',
    'Scan a screenshot',
    'Type a spend',
    'Nothing today',
    'Nothing that day',
    "No spending today in Stash's tracked accounts and cash",
    "No spending on {date} in Stash's tracked accounts and cash",
    'All spending added',
    'Saved on this phone, will sync',
    'Couldn’t save that. Check your connection and try again.',
    'No spending today, noted',
    'No spending that day, noted',
    'All spending added, noted',
    '{count} expense saved',
    'Screenshot reviewed',
    'Statement reviewed',
    'Catch up today',
    'Today’s catch-up done',
    'Add anything you spent today',
    'Balance checked {date}',
    'Opens a quick catch-up where you can update your balance',
    'Expense saved',
    'Was this before or after you updated your balance?',
    'You updated your balance that day. Anything bought before the update is already in it.',
    'Before',
    'After',
] as const;

type Row = readonly [
    string, string, string, string, string, string, string, string, string, string, string, string, string,
    string, string, string, string, string, string, string, string, string, string, string, string, string,
];

const ROWS: Partial<Record<LanguageCode, Row>> = {
    ar: [
        'هل لديك ما تضيفه من {date}؟', 'امسح لقطة شاشة', 'أضف مصروفًا', 'لا شيء اليوم', 'لا شيء في ذلك اليوم',
        'لا إنفاق اليوم في الحسابات والنقد الذي يتتبعه Stash', 'لا إنفاق في {date} في الحسابات والنقد الذي يتتبعه Stash',
        'أُضيف كل الإنفاق', 'حُفظ على هذا الهاتف، وستتم المزامنة', 'تعذّر الحفظ. تحقّق من اتصالك وحاول مرة أخرى.',
        'لا إنفاق اليوم، تم التسجيل', 'لا إنفاق في ذلك اليوم، تم التسجيل', 'أُضيف كل الإنفاق، تم التسجيل',
        'حُفظ {count} مصروف', 'تمت مراجعة لقطة الشاشة', 'تمت مراجعة الكشف', 'راجع يومك', 'تمت مراجعة اليوم',
        'أضف أي شيء أنفقته اليوم', 'آخر تحديث للرصيد {date}', 'يفتح مراجعة سريعة يمكنك فيها تحديث رصيدك', 'حُفظ المصروف',
        'هل كان هذا قبل تحديث رصيدك أم بعده؟', 'حدّثت رصيدك في ذلك اليوم. أي شيء اشتريته قبل التحديث مشمول فيه بالفعل.',
        'قبل', 'بعد',
    ],
    de: [
        'Gibt es vom {date} etwas nachzutragen?', 'Screenshot scannen', 'Ausgabe eintragen', 'Heute nichts', 'An dem Tag nichts',
        'Heute keine Ausgaben auf den Konten und beim Bargeld, die Stash erfasst', 'Am {date} keine Ausgaben auf den Konten und beim Bargeld, die Stash erfasst',
        'Alle Ausgaben eingetragen', 'Auf diesem Handy gespeichert, wird synchronisiert', 'Konnte nicht gespeichert werden. Prüfe deine Verbindung und versuche es erneut.',
        'Heute keine Ausgaben, notiert', 'An dem Tag keine Ausgaben, notiert', 'Alle Ausgaben eingetragen, notiert',
        '{count} Ausgabe gespeichert', 'Screenshot geprüft', 'Kontoauszug geprüft', 'Heute nachtragen', 'Heute nachgetragen',
        'Trag alles ein, was du heute ausgegeben hast', 'Kontostand geprüft am {date}', 'Öffnet ein kurzes Nachtragen, bei dem du deinen Kontostand aktualisieren kannst', 'Ausgabe gespeichert',
        'War das vor oder nach der Aktualisierung deines Kontostands?', 'Du hast deinen Kontostand an dem Tag aktualisiert. Alles, was du davor gekauft hast, ist schon darin enthalten.',
        'Davor', 'Danach',
    ],
    es: [
        '¿Algo que añadir del {date}?', 'Escanear una captura', 'Añadir un gasto', 'Nada hoy', 'Nada ese día',
        'Sin gastos hoy en las cuentas y el efectivo que sigue Stash', 'Sin gastos el {date} en las cuentas y el efectivo que sigue Stash',
        'Todos los gastos añadidos', 'Guardado en este teléfono, se sincronizará', 'No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.',
        'Sin gastos hoy, anotado', 'Sin gastos ese día, anotado', 'Todos los gastos añadidos, anotado',
        '{count} gasto guardado', 'Captura revisada', 'Extracto revisado', 'Ponte al día hoy', 'Hoy ya estás al día',
        'Añade lo que hayas gastado hoy', 'Saldo revisado el {date}', 'Abre una puesta al día rápida en la que puedes actualizar tu saldo', 'Gasto guardado',
        '¿Fue antes o después de actualizar tu saldo?', 'Actualizaste tu saldo ese día. Lo que compraste antes de la actualización ya está incluido.',
        'Antes', 'Después',
    ],
    fr: [
        'Quelque chose à ajouter pour le {date} ?', 'Scanner une capture', 'Ajouter une dépense', 'Rien aujourd’hui', 'Rien ce jour-là',
        'Aucune dépense aujourd’hui sur les comptes et l’argent liquide suivis par Stash', 'Aucune dépense le {date} sur les comptes et l’argent liquide suivis par Stash',
        'Toutes les dépenses ajoutées', 'Enregistré sur ce téléphone, sera synchronisé', 'Impossible d’enregistrer. Vérifie ta connexion et réessaie.',
        'Aucune dépense aujourd’hui, noté', 'Aucune dépense ce jour-là, noté', 'Toutes les dépenses ajoutées, noté',
        '{count} dépense enregistrée', 'Capture vérifiée', 'Relevé vérifié', 'Faire le point aujourd’hui', 'Point du jour fait',
        'Ajoute ce que tu as dépensé aujourd’hui', 'Solde vérifié le {date}', 'Ouvre un point rapide où tu peux mettre à jour ton solde', 'Dépense enregistrée',
        'C’était avant ou après la mise à jour de ton solde ?', 'Tu as mis à jour ton solde ce jour-là. Ce que tu as acheté avant la mise à jour y est déjà inclus.',
        'Avant', 'Après',
    ],
    it: [
        'Qualcosa da aggiungere del {date}?', 'Scansiona uno screenshot', 'Aggiungi una spesa', 'Niente oggi', 'Niente quel giorno',
        'Nessuna spesa oggi sui conti e sul contante seguiti da Stash', 'Nessuna spesa il {date} sui conti e sul contante seguiti da Stash',
        'Tutte le spese aggiunte', 'Salvato su questo telefono, verrà sincronizzato', 'Impossibile salvare. Controlla la connessione e riprova.',
        'Nessuna spesa oggi, annotato', 'Nessuna spesa quel giorno, annotato', 'Tutte le spese aggiunte, annotato',
        '{count} spesa salvata', 'Screenshot controllato', 'Estratto conto controllato', 'Aggiorna la giornata', 'Giornata aggiornata',
        'Aggiungi quello che hai speso oggi', 'Saldo controllato il {date}', 'Apre un rapido aggiornamento in cui puoi aggiornare il saldo', 'Spesa salvata',
        'Era prima o dopo l’aggiornamento del saldo?', 'Hai aggiornato il saldo quel giorno. Quello che hai comprato prima dell’aggiornamento è già incluso.',
        'Prima', 'Dopo',
    ],
    nl: [
        'Nog iets toe te voegen van {date}?', 'Screenshot scannen', 'Uitgave toevoegen', 'Niets vandaag', 'Niets die dag',
        'Vandaag geen uitgaven op de rekeningen en het contant geld die Stash bijhoudt', 'Geen uitgaven op {date} op de rekeningen en het contant geld die Stash bijhoudt',
        'Alle uitgaven toegevoegd', 'Opgeslagen op deze telefoon, wordt gesynchroniseerd', 'Opslaan lukte niet. Controleer je verbinding en probeer het opnieuw.',
        'Vandaag geen uitgaven, genoteerd', 'Die dag geen uitgaven, genoteerd', 'Alle uitgaven toegevoegd, genoteerd',
        '{count} uitgave opgeslagen', 'Screenshot nagekeken', 'Afschrift nagekeken', 'Vandaag bijwerken', 'Vandaag bijgewerkt',
        'Voeg toe wat je vandaag hebt uitgegeven', 'Saldo gecontroleerd op {date}', 'Opent een snelle update waarin je je saldo kunt bijwerken', 'Uitgave opgeslagen',
        'Was dit voor of na het bijwerken van je saldo?', 'Je hebt je saldo die dag bijgewerkt. Wat je daarvoor kocht, zit er al in.',
        'Ervoor', 'Erna',
    ],
    tr: [
        '{date} için eklemek istediğin bir şey var mı?', 'Ekran görüntüsü tara', 'Harcama ekle', 'Bugün yok', 'O gün yok',
        'Stash’in takip ettiği hesaplarda ve nakitte bugün harcama yok', 'Stash’in takip ettiği hesaplarda ve nakitte {date} tarihinde harcama yok',
        'Tüm harcamalar eklendi', 'Bu telefona kaydedildi, eşitlenecek', 'Kaydedilemedi. Bağlantını kontrol edip tekrar dene.',
        'Bugün harcama yok, not edildi', 'O gün harcama yok, not edildi', 'Tüm harcamalar eklendi, not edildi',
        '{count} harcama kaydedildi', 'Ekran görüntüsü incelendi', 'Hesap özeti incelendi', 'Bugünü güncelle', 'Bugün güncellendi',
        'Bugün harcadığın her şeyi ekle', 'Bakiye {date} tarihinde kontrol edildi', 'Bakiyeni güncelleyebileceğin hızlı bir güncelleme açar', 'Harcama kaydedildi',
        'Bu, bakiyeni güncellemeden önce miydi, sonra mı?', 'Bakiyeni o gün güncelledin. Güncellemeden önce aldığın her şey zaten içinde.',
        'Önce', 'Sonra',
    ],
};

export const CATCH_UP_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = Object.fromEntries(
    Object.entries(ROWS).map(([code, row]) => [
        code,
        Object.fromEntries(CATCH_UP_UI_STRINGS.map((source, i) => [source, (row as Row)[i]])),
    ]),
);
