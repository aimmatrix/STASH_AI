// constants/i18n/goalDetailStrings.ts
//
// Personal goal detail (app/(tabs)/goals/[id].tsx, components/goalCoach/
// GoalCoachSection, GoalMoreOptions, GoalActivityList): the one filled action per
// state, the "More goal options" summary, the merged Activity list and the
// retention labels the summary reads. Stash TRACKS savings: copy says "record",
// never "save" or "move" money.
//
// English-source-keyed like every other module (see autoStrings.ts for the merge
// order). Feature modules only ADD sources: "Record savings", "Adjust plan",
// "More goal options", "{amount} left", "{amount} to go", "Withdrawn" and the
// rest of the screen's words already live in the shared tables and are
// deliberately NOT repeated here. The summary is built from separately translated
// pieces, never a translated template literal. Pinned by
// __tests__/goalDetailI18n.test.ts.

import type { LanguageCode } from './languages';

/** Every English source string this module translates. */
export const GOAL_DETAIL_UI_STRINGS = [
    'Set up a saving plan',
    'Choose an amount',
    'Record {amount} saved',
    'Review plan and date',
    'Priority: {priority}',
    'Keep {period} after',
    'Keep forever',
    'Next checkpoint: {amount}',
    'Recorded',
    'Refund {amount} to your spending balance?',
    'Nothing recorded yet. Tap Record savings to start.',
    '1 year',
    'Forever',
] as const;

export const GOAL_DETAIL_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
    ar: {
        'Set up a saving plan': 'ضع خطة ادخار',
        'Choose an amount': 'اختر مبلغًا',
        'Record {amount} saved': 'سجّل ادخار {amount}',
        'Review plan and date': 'راجع الخطة والموعد',
        'Priority: {priority}': 'الأولوية: {priority}',
        'Keep {period} after': 'احتفظ به {period} بعد ذلك',
        'Keep forever': 'احتفظ به دائمًا',
        'Next checkpoint: {amount}': 'المحطة التالية: {amount}',
        'Recorded': 'تم تسجيله',
        'Refund {amount} to your spending balance?': 'هل تريد إعادة {amount} إلى رصيد إنفاقك؟',
        'Nothing recorded yet. Tap Record savings to start.': 'لم يُسجَّل شيء بعد. اضغط «سجّل المدّخرات» للبدء.',
        '1 year': 'سنة',
        'Forever': 'للأبد',
    },
    de: {
        'Set up a saving plan': 'Sparplan einrichten',
        'Choose an amount': 'Betrag wählen',
        'Record {amount} saved': '{amount} Erspartes erfassen',
        'Review plan and date': 'Plan und Datum prüfen',
        'Priority: {priority}': 'Priorität: {priority}',
        'Keep {period} after': '{period} danach behalten',
        'Keep forever': 'Für immer behalten',
        'Next checkpoint: {amount}': 'Nächstes Zwischenziel: {amount}',
        'Recorded': 'Erfasst',
        'Refund {amount} to your spending balance?': '{amount} auf dein Ausgabenguthaben zurückbuchen?',
        'Nothing recorded yet. Tap Record savings to start.': 'Noch nichts erfasst. Tippe auf „Erspartes erfassen“, um zu starten.',
        '1 year': '1 Jahr',
        'Forever': 'Für immer',
    },
    fr: {
        'Set up a saving plan': 'Créer un plan d’épargne',
        'Choose an amount': 'Choisir un montant',
        'Record {amount} saved': 'Enregistrer {amount} d’épargne',
        'Review plan and date': 'Revoir le plan et la date',
        'Priority: {priority}': 'Priorité : {priority}',
        'Keep {period} after': 'Garder {period} après',
        'Keep forever': 'Garder pour toujours',
        'Next checkpoint: {amount}': 'Prochaine étape : {amount}',
        'Recorded': 'Enregistré',
        'Refund {amount} to your spending balance?': 'Rendre {amount} à ton solde de dépenses ?',
        'Nothing recorded yet. Tap Record savings to start.': 'Rien d’enregistré pour l’instant. Touche « Enregistrer l’épargne » pour commencer.',
        '1 year': '1 an',
        'Forever': 'Pour toujours',
    },
    es: {
        'Set up a saving plan': 'Crear un plan de ahorro',
        'Choose an amount': 'Elegir una cantidad',
        'Record {amount} saved': 'Registrar {amount} ahorrados',
        'Review plan and date': 'Revisar plan y fecha',
        'Priority: {priority}': 'Prioridad: {priority}',
        'Keep {period} after': 'Conservar {period} después',
        'Keep forever': 'Conservar para siempre',
        'Next checkpoint: {amount}': 'Próximo hito: {amount}',
        'Recorded': 'Registrado',
        'Refund {amount} to your spending balance?': '¿Devolver {amount} a tu saldo de gastos?',
        'Nothing recorded yet. Tap Record savings to start.': 'Aún no hay nada registrado. Toca «Registrar ahorro» para empezar.',
        '1 year': '1 año',
        'Forever': 'Para siempre',
    },
    it: {
        'Set up a saving plan': 'Crea un piano di risparmio',
        'Choose an amount': 'Scegli un importo',
        'Record {amount} saved': 'Registra {amount} risparmiati',
        'Review plan and date': 'Rivedi piano e data',
        'Priority: {priority}': 'Priorità: {priority}',
        'Keep {period} after': 'Conserva per {period} dopo',
        'Keep forever': 'Conserva per sempre',
        'Next checkpoint: {amount}': 'Prossimo traguardo: {amount}',
        'Recorded': 'Registrato',
        'Refund {amount} to your spending balance?': 'Vuoi riportare {amount} al tuo saldo per le spese?',
        'Nothing recorded yet. Tap Record savings to start.': 'Ancora niente di registrato. Tocca «Registra risparmio» per iniziare.',
        '1 year': '1 anno',
        'Forever': 'Per sempre',
    },
    nl: {
        'Set up a saving plan': 'Spaarplan opstellen',
        'Choose an amount': 'Kies een bedrag',
        'Record {amount} saved': '{amount} gespaard vastleggen',
        'Review plan and date': 'Plan en datum bekijken',
        'Priority: {priority}': 'Prioriteit: {priority}',
        'Keep {period} after': '{period} daarna bewaren',
        'Keep forever': 'Altijd bewaren',
        'Next checkpoint: {amount}': 'Volgend tussendoel: {amount}',
        'Recorded': 'Vastgelegd',
        'Refund {amount} to your spending balance?': '{amount} terugzetten op je uitgavensaldo?',
        'Nothing recorded yet. Tap Record savings to start.': 'Nog niets vastgelegd. Tik op “Spaargeld vastleggen” om te beginnen.',
        '1 year': '1 jaar',
        'Forever': 'Voor altijd',
    },
    tr: {
        'Set up a saving plan': 'Birikim planı oluştur',
        'Choose an amount': 'Bir tutar seç',
        'Record {amount} saved': '{amount} biriktirdiğini kaydet',
        'Review plan and date': 'Planı ve tarihi gözden geçir',
        'Priority: {priority}': 'Öncelik: {priority}',
        'Keep {period} after': 'Sonrasında {period} sakla',
        'Keep forever': 'Sonsuza kadar sakla',
        'Next checkpoint: {amount}': 'Sonraki ara hedef: {amount}',
        'Recorded': 'Kaydedildi',
        'Refund {amount} to your spending balance?': '{amount} harcama bakiyene iade edilsin mi?',
        'Nothing recorded yet. Tap Record savings to start.': 'Henüz kayıt yok. Başlamak için “Birikimi kaydet”e dokun.',
        '1 year': '1 yıl',
        'Forever': 'Sonsuza kadar',
    },
};
