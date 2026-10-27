// constants/i18n/signupBasicsStrings.ts
//
// The sign-up basics vNext had left out (owner's sim check, 27 Oct 2026): the budget step
// between "Your plan" and Save (components/onboarding/plan/screens/VNextBudgetScreen.tsx) and
// the "What should we call you?" step after the plan saves (components/onboarding/NameStep.tsx).
//
// English-source-keyed like every other module (autoStrings.ts merges them); only NEW sources.
// Reused, NOT repeated here: "Your budget", the four starter category labels, "What should we
// call you?", the name's length errors and "Optional. Friends see this name too."
// (onboardingIdentityStrings.ts), "Not now", "Enter the amount as a number, like 50".
// {placeholders} stay verbatim. Informal register (du, tu, tú, tu, je, sen). A first pass
// written with the build: a native speaker's review is a release prerequisite.

import type { LanguageCode } from './languages';

/** Every English source string this module translates. */
export const SIGNUP_BASICS_UI_STRINGS = [
    '{amount} to spend until {date}. We split it for you. Change any amount.',
    'Use this budget',
    '{planned} of {left} planned',
    'That’s {amount} more than you have. Lower an amount.',
    'Save my name',
] as const;

export const SIGNUP_BASICS_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
    ar: {
        '{amount} to spend until {date}. We split it for you. Change any amount.': '{amount} للإنفاق حتى {date}. قسّمناه لك. غيّر أي مبلغ.',
        'Use this budget': 'استخدم هذه الميزانية',
        '{planned} of {left} planned': 'تم توزيع {planned} من {left}',
        'That’s {amount} more than you have. Lower an amount.': 'هذا أكثر مما لديك بـ {amount}. خفّض مبلغًا.',
        'Save my name': 'احفظ اسمي',
    },
    de: {
        '{amount} to spend until {date}. We split it for you. Change any amount.': '{amount} zum Ausgeben bis {date}. Wir haben es für dich aufgeteilt. Ändere jeden Betrag, wie du willst.',
        'Use this budget': 'Dieses Budget nutzen',
        '{planned} of {left} planned': '{planned} von {left} verplant',
        'That’s {amount} more than you have. Lower an amount.': 'Das sind {amount} mehr, als du hast. Senke einen Betrag.',
        'Save my name': 'Meinen Namen speichern',
    },
    fr: {
        '{amount} to spend until {date}. We split it for you. Change any amount.': '{amount} à dépenser jusqu’au {date}. On l’a réparti pour toi. Modifie n’importe quel montant.',
        'Use this budget': 'Utiliser ce budget',
        '{planned} of {left} planned': '{planned} sur {left} répartis',
        'That’s {amount} more than you have. Lower an amount.': 'C’est {amount} de plus que ce que tu as. Baisse un montant.',
        'Save my name': 'Enregistrer mon prénom',
    },
    es: {
        '{amount} to spend until {date}. We split it for you. Change any amount.': '{amount} para gastar hasta el {date}. Lo hemos repartido por ti. Cambia cualquier cantidad.',
        'Use this budget': 'Usar este presupuesto',
        '{planned} of {left} planned': '{planned} de {left} repartido',
        'That’s {amount} more than you have. Lower an amount.': 'Son {amount} más de lo que tienes. Baja alguna cantidad.',
        'Save my name': 'Guardar mi nombre',
    },
    it: {
        '{amount} to spend until {date}. We split it for you. Change any amount.': '{amount} da spendere fino al {date}. L’abbiamo diviso per te. Cambia qualsiasi importo.',
        'Use this budget': 'Usa questo budget',
        '{planned} of {left} planned': '{planned} su {left} pianificati',
        'That’s {amount} more than you have. Lower an amount.': 'Sono {amount} in più di quanto hai. Abbassa un importo.',
        'Save my name': 'Salva il mio nome',
    },
    nl: {
        '{amount} to spend until {date}. We split it for you. Change any amount.': '{amount} te besteden tot {date}. We hebben het voor je verdeeld. Pas elk bedrag aan.',
        'Use this budget': 'Dit budget gebruiken',
        '{planned} of {left} planned': '{planned} van {left} ingepland',
        'That’s {amount} more than you have. Lower an amount.': 'Dat is {amount} meer dan je hebt. Verlaag een bedrag.',
        'Save my name': 'Mijn naam opslaan',
    },
    tr: {
        '{amount} to spend until {date}. We split it for you. Change any amount.': '{date} tarihine kadar harcayacağın {amount}. Senin için böldük. İstediğin tutarı değiştir.',
        'Use this budget': 'Bu bütçeyi kullan',
        '{planned} of {left} planned': '{left} tutarın {planned} kadarı planlandı',
        'That’s {amount} more than you have. Lower an amount.': 'Bu, elindekinden {amount} fazla. Bir tutarı düşür.',
        'Save my name': 'Adımı kaydet',
    },
};
