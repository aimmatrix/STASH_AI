// constants/i18n/loggingPassStrings.ts
//
// Launch logging pass copy (2026-09-28, docs/audits/launch-review-2026-09-27):
//   - components/ExpenseEntry.tsx: the optional name field and the "When" row
//     (Today / Yesterday reuse the app's existing translations).
//   - components/ExpenseLoggedToast.tsx: "{amount} logged" and the Undo
//     failure line ("Undo" itself is the generic word, not redeclared).
//   - app/assistant/[id].tsx: Atlas's "Can I afford…" starter and the
//     half-sentence it puts in the composer (note the trailing space).
//   - components/plan/PlanWeekCard.tsx: the checked-in line with the week count.
//
// English-source-keyed like every other module (see autoStrings.ts for the
// merge order). {amount} and {n} stay verbatim; they are filled after
// translation. Feature modules only ADD sources: When, Today, Yesterday,
// Undo, Expense, Add money and Log expense belong to the generic layers.

import type { LanguageCode } from './languages';

/** Every English source string this module translates. */
export const LOGGING_PASS_UI_STRINGS = [
    'What was it? (optional)',
    'Change day',
    '{amount} logged',
    'Could not undo that. Open Activity to remove it.',
    'Can I afford…',
    'Can I afford ',
    'Balance updated today · {n} days this week',
] as const;

export const LOGGING_PASS_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
    ar: {
        'What was it? (optional)': 'ما هو؟ (اختياري)',
        'Change day': 'تغيير اليوم',
        '{amount} logged': 'تم تسجيل {amount}',
        'Could not undo that. Open Activity to remove it.': 'تعذّر التراجع. افتح النشاط لحذفه.',
        'Can I afford…': 'هل أستطيع تحمّل تكلفة…',
        'Can I afford ': 'هل أستطيع تحمّل تكلفة ',
        'Balance updated today · {n} days this week': 'تم تحديث الرصيد اليوم · {n} أيام هذا الأسبوع',
    },
    de: {
        'What was it? (optional)': 'Wofür war es? (optional)',
        'Change day': 'Tag ändern',
        '{amount} logged': '{amount} eingetragen',
        'Could not undo that. Open Activity to remove it.': 'Das ließ sich nicht rückgängig machen. Öffne Aktivität, um es zu entfernen.',
        'Can I afford…': 'Kann ich mir … leisten?',
        'Can I afford ': 'Kann ich mir ',
        'Balance updated today · {n} days this week': 'Kontostand heute aktualisiert · {n} Tage diese Woche',
    },
    fr: {
        'What was it? (optional)': 'C’était quoi ? (facultatif)',
        'Change day': 'Changer le jour',
        '{amount} logged': '{amount} enregistré',
        'Could not undo that. Open Activity to remove it.': 'Impossible d’annuler. Ouvre Activité pour le supprimer.',
        'Can I afford…': 'Est-ce que je peux me payer…',
        'Can I afford ': 'Est-ce que je peux me payer ',
        'Balance updated today · {n} days this week': 'Solde mis à jour aujourd’hui · {n} jours cette semaine',
    },
    es: {
        'What was it? (optional)': '¿Qué era? (opcional)',
        'Change day': 'Cambiar el día',
        '{amount} logged': '{amount} registrado',
        'Could not undo that. Open Activity to remove it.': 'No se pudo deshacer. Abre Actividad para eliminarlo.',
        'Can I afford…': '¿Me puedo permitir…',
        'Can I afford ': '¿Me puedo permitir ',
        'Balance updated today · {n} days this week': 'Saldo actualizado hoy · {n} días esta semana',
    },
    it: {
        'What was it? (optional)': 'Cos’era? (facoltativo)',
        'Change day': 'Cambia giorno',
        '{amount} logged': '{amount} registrato',
        'Could not undo that. Open Activity to remove it.': 'Impossibile annullare. Apri Attività per rimuoverlo.',
        'Can I afford…': 'Posso permettermi…',
        'Can I afford ': 'Posso permettermi ',
        'Balance updated today · {n} days this week': 'Saldo aggiornato oggi · {n} giorni questa settimana',
    },
    nl: {
        'What was it? (optional)': 'Wat was het? (optioneel)',
        'Change day': 'Dag wijzigen',
        '{amount} logged': '{amount} vastgelegd',
        'Could not undo that. Open Activity to remove it.': 'Ongedaan maken lukte niet. Open Activiteit om het te verwijderen.',
        'Can I afford…': 'Kan ik me … veroorloven?',
        'Can I afford ': 'Kan ik me ',
        'Balance updated today · {n} days this week': 'Saldo vandaag bijgewerkt · {n} dagen deze week',
    },
    tr: {
        'What was it? (optional)': 'Ne içindi? (isteğe bağlı)',
        'Change day': 'Günü değiştir',
        '{amount} logged': '{amount} kaydedildi',
        'Could not undo that. Open Activity to remove it.': 'Geri alınamadı. Kaldırmak için Aktivite’yi aç.',
        'Can I afford…': 'Gücüm yeter mi: …',
        'Can I afford ': 'Gücüm yeter mi: ',
        'Balance updated today · {n} days this week': 'Bakiye bugün güncellendi · bu hafta {n} gün',
    },
};
