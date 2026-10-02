// constants/i18n/homeActivationStrings.ts
//
// Home copy from the UK activation build (W5, 23 Sep 2026):
//   - components/plan/PlanHomeRow.tsx: the quiet expired-plan next step.
//   - components/dashboard/RemindersOffBanner.tsx: the "Reminders are off" card
//     for users who denied notifications.
//   - app/profile/app-security.tsx: the note under the Face ID lock while its
//     default waits out the first days (lib/vaultLockPolicy.ts).
//
// English-source-keyed like every other module here (autoStrings.ts merges
// them). Reused, deliberately NOT repeated here: "a day" (feedbackStrings.ts),
// "Short by", "Open Settings" and the plan period "{count} week(s)/day(s)"
// (supplementalStrings.ts). Brand names (Stash) are never translated.

import type { LanguageCode } from './languages';

/** Every English source string this module translates. */
export const HOME_ACTIVATION_UI_STRINGS = [
    "Keep your plan current with Pro",
    "Improve your plan",
    'Before rent and bills — add upcoming payments to complete your plan.',
    "Could not save the new date. Please try again.",
    "Everything is free until 30 September",
    "7 days free · ends {date}",
    "7 days free",
    "See plans",
    "PRO TRIAL",
    'Your plan ended {date} · Set a new date',
    'Reminders are off',
    'Turn them on in Settings so Stash can remind you to log.',
    'Hide for now',
    'Turns on by itself after your first 3 days.',
] as const;

export const HOME_ACTIVATION_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
    ar: {
        'Before rent and bills — add upcoming payments to complete your plan.': 'قبل الإيجار والفواتير — أضف المدفوعات القادمة لإكمال خطتك.',
        "Keep your plan current with Pro": "حافظ على تحديث خطتك مع Pro",
        "Improve your plan": "حسّن خطتك",
        "Could not save the new date. Please try again.": "تعذّر حفظ التاريخ الجديد. حاول مرة أخرى.",
        "Everything is free until 30 September": "كل شيء مجاني حتى 30 سبتمبر",
        "7 days free · ends {date}": "7 أيام مجانًا · تنتهي في {date}",
        "7 days free": "7 أيام مجانًا",
        "See plans": "عرض الخطط",
        "PRO TRIAL": "تجربة PRO",
        "Your plan ended {date} · Set a new date": "انتهت خطتك في {date} · حدّد تاريخًا جديدًا",
        'Reminders are off': 'التذكيرات متوقفة',
        'Turn them on in Settings so Stash can remind you to log.':
            'فعّلها من الإعدادات ليتمكن Stash من تذكيرك بتسجيل مصاريفك.',
        'Hide for now': 'إخفاء مؤقتًا',
        'Turns on by itself after your first 3 days.': 'يعمل تلقائيًا بعد أيامك الثلاثة الأولى.',
    },
    de: {
        'Before rent and bills — add upcoming payments to complete your plan.': 'Vor Miete und Rechnungen — füge anstehende Zahlungen hinzu, um deinen Plan zu vervollständigen.',
        "Keep your plan current with Pro": "Halte deinen Plan mit Pro aktuell",
        "Improve your plan": "Verbessere deinen Plan",
        "Could not save the new date. Please try again.": "Das neue Datum konnte nicht gespeichert werden. Versuche es erneut.",
        "Everything is free until 30 September": "Alles ist bis zum 30. September kostenlos",
        "7 days free · ends {date}": "7 Tage kostenlos · endet am {date}",
        "7 days free": "7 Tage kostenlos",
        "See plans": "Pläne ansehen",
        "PRO TRIAL": "PRO-TESTPHASE",
        "Your plan ended {date} · Set a new date": "Dein Plan endete am {date} · Neues Datum wählen",
        'Reminders are off': 'Erinnerungen sind aus',
        'Turn them on in Settings so Stash can remind you to log.':
            'Schalte sie in den Einstellungen ein, damit Stash dich ans Eintragen erinnern kann.',
        'Hide for now': 'Vorerst ausblenden',
        'Turns on by itself after your first 3 days.': 'Schaltet sich nach deinen ersten 3 Tagen von selbst ein.',
    },
    es: {
        'Before rent and bills — add upcoming payments to complete your plan.': 'Antes del alquiler y las facturas — añade los próximos pagos para completar tu plan.',
        "Keep your plan current with Pro": "Mantén tu plan al día con Pro",
        "Improve your plan": "Mejora tu plan",
        "Could not save the new date. Please try again.": "No se pudo guardar la nueva fecha. Inténtalo de nuevo.",
        "Everything is free until 30 September": "Todo es gratis hasta el 30 de septiembre",
        "7 days free · ends {date}": "7 días gratis · termina el {date}",
        "7 days free": "7 días gratis",
        "See plans": "Ver planes",
        "PRO TRIAL": "PRUEBA DE PRO",
        "Your plan ended {date} · Set a new date": "Tu plan terminó el {date} · Elige una nueva fecha",
        'Reminders are off': 'Los recordatorios están desactivados',
        'Turn them on in Settings so Stash can remind you to log.':
            'Actívalos en Configuración para que Stash pueda recordarte que registres tus gastos.',
        'Hide for now': 'Ocultar por ahora',
        'Turns on by itself after your first 3 days.': 'Se activa solo después de tus primeros 3 días.',
    },
    fr: {
        'Before rent and bills — add upcoming payments to complete your plan.': 'Avant le loyer et les factures — ajoute les paiements à venir pour compléter ton plan.',
        "Keep your plan current with Pro": "Garde ton plan à jour avec Pro",
        "Improve your plan": "Améliore ton plan",
        "Could not save the new date. Please try again.": "Impossible d’enregistrer la nouvelle date. Réessaie.",
        "Everything is free until 30 September": "Tout est gratuit jusqu’au 30 septembre",
        "7 days free · ends {date}": "7 jours gratuits · se termine le {date}",
        "7 days free": "7 jours gratuits",
        "See plans": "Voir les offres",
        "PRO TRIAL": "ESSAI PRO",
        "Your plan ended {date} · Set a new date": "Ton plan a pris fin le {date} · Choisir une nouvelle date",
        'Reminders are off': 'Les rappels sont désactivés',
        'Turn them on in Settings so Stash can remind you to log.':
            'Active-les dans les réglages pour que Stash puisse te rappeler de noter tes dépenses.',
        'Hide for now': "Masquer pour l'instant",
        'Turns on by itself after your first 3 days.': "S'active tout seul après tes 3 premiers jours.",
    },
    it: {
        'Before rent and bills — add upcoming payments to complete your plan.': 'Prima di affitto e bollette — aggiungi i prossimi pagamenti per completare il tuo piano.',
        "Keep your plan current with Pro": "Mantieni il tuo piano aggiornato con Pro",
        "Improve your plan": "Migliora il tuo piano",
        "Could not save the new date. Please try again.": "Impossibile salvare la nuova data. Riprova.",
        "Everything is free until 30 September": "Tutto è gratis fino al 30 settembre",
        "7 days free · ends {date}": "7 giorni gratis · termina il {date}",
        "7 days free": "7 giorni gratis",
        "See plans": "Vedi i piani",
        "PRO TRIAL": "PROVA PRO",
        "Your plan ended {date} · Set a new date": "Il tuo piano è terminato il {date} · Scegli una nuova data",
        'Reminders are off': 'I promemoria sono disattivati',
        'Turn them on in Settings so Stash can remind you to log.':
            'Attivali nelle Impostazioni così Stash può ricordarti di registrare le spese.',
        'Hide for now': 'Nascondi per ora',
        'Turns on by itself after your first 3 days.': 'Si attiva da solo dopo i tuoi primi 3 giorni.',
    },
    nl: {
        'Before rent and bills — add upcoming payments to complete your plan.': 'Vóór huur en rekeningen — voeg komende betalingen toe om je plan compleet te maken.',
        "Keep your plan current with Pro": "Houd je plan actueel met Pro",
        "Improve your plan": "Verbeter je plan",
        "Could not save the new date. Please try again.": "De nieuwe datum kon niet worden opgeslagen. Probeer het opnieuw.",
        "Everything is free until 30 September": "Alles is gratis tot 30 september",
        "7 days free · ends {date}": "7 dagen gratis · eindigt op {date}",
        "7 days free": "7 dagen gratis",
        "See plans": "Bekijk plannen",
        "PRO TRIAL": "PRO-PROEFPERIODE",
        "Your plan ended {date} · Set a new date": "Je plan eindigde op {date} · Kies een nieuwe datum",
        'Reminders are off': 'Herinneringen staan uit',
        'Turn them on in Settings so Stash can remind you to log.':
            'Zet ze aan in Instellingen, zodat Stash je kan herinneren je uitgaven bij te houden.',
        'Hide for now': 'Voorlopig verbergen',
        'Turns on by itself after your first 3 days.': 'Gaat vanzelf aan na je eerste 3 dagen.',
    },
    tr: {
        'Before rent and bills — add upcoming payments to complete your plan.': 'Kira ve faturalar öncesi — planını tamamlamak için yaklaşan ödemeleri ekle.',
        "Keep your plan current with Pro": "Pro ile planını güncel tut",
        "Improve your plan": "Planını iyileştir",
        "Could not save the new date. Please try again.": "Yeni tarih kaydedilemedi. Tekrar dene.",
        "Everything is free until 30 September": "30 Eylül’e kadar her şey ücretsiz",
        "7 days free · ends {date}": "7 gün ücretsiz · {date} tarihinde biter",
        "7 days free": "7 gün ücretsiz",
        "See plans": "Planları gör",
        "PRO TRIAL": "PRO DENEMESİ",
        "Your plan ended {date} · Set a new date": "Planın {date} tarihinde sona erdi · Yeni tarih seç",
        'Reminders are off': 'Hatırlatıcılar kapalı',
        'Turn them on in Settings so Stash can remind you to log.':
            "Stash'in sana harcamalarını kaydetmeyi hatırlatabilmesi için Ayarlar'dan aç.",
        'Hide for now': 'Şimdilik gizle',
        'Turns on by itself after your first 3 days.': 'İlk 3 gününden sonra kendiliğinden açılır.',
    },
};
