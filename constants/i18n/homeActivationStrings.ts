// constants/i18n/homeActivationStrings.ts
//
// Home copy from the UK activation build (W5, 23 Sep 2026):
//   - components/plan/PlanWeekCard.tsx: the plan card now shows the DAILY
//     number the onboarding reveal showed ("You can spend ... a day").
//   - components/dashboard/RemindersOffBanner.tsx: the "Reminders are off" card
//     for users who denied notifications.
//
// English-source-keyed like every other module here (autoStrings.ts merges
// them). Reused, deliberately NOT repeated here: "a day" (feedbackStrings.ts),
// "Short by", "Open Settings" and the plan period "{count} week(s)/day(s)"
// (supplementalStrings.ts). Brand names (Stash) are never translated.

import type { LanguageCode } from './languages';

/** Every English source string this module translates. */
export const HOME_ACTIVATION_UI_STRINGS = [
    'Your plan, at a glance.',
    'You can spend',
    'Reminders are off',
    'Turn them on in Settings so Stash can remind you to log.',
    'Hide for now',
] as const;

export const HOME_ACTIVATION_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
    ar: {
        'Your plan, at a glance.': 'خطتك في لمحة.',
        'You can spend': 'يمكنك إنفاق',
        'Reminders are off': 'التذكيرات متوقفة',
        'Turn them on in Settings so Stash can remind you to log.':
            'فعّلها من الإعدادات ليتمكن Stash من تذكيرك بتسجيل مصاريفك.',
        'Hide for now': 'إخفاء مؤقتًا',
    },
    de: {
        'Your plan, at a glance.': 'Dein Plan auf einen Blick.',
        'You can spend': 'Du kannst ausgeben',
        'Reminders are off': 'Erinnerungen sind aus',
        'Turn them on in Settings so Stash can remind you to log.':
            'Schalte sie in den Einstellungen ein, damit Stash dich ans Eintragen erinnern kann.',
        'Hide for now': 'Vorerst ausblenden',
    },
    es: {
        'Your plan, at a glance.': 'Tu plan, de un vistazo.',
        'You can spend': 'Puedes gastar',
        'Reminders are off': 'Los recordatorios están desactivados',
        'Turn them on in Settings so Stash can remind you to log.':
            'Actívalos en Configuración para que Stash pueda recordarte que registres tus gastos.',
        'Hide for now': 'Ocultar por ahora',
    },
    fr: {
        'Your plan, at a glance.': "Votre plan en un coup d'œil.",
        'You can spend': 'Vous pouvez dépenser',
        'Reminders are off': 'Les rappels sont désactivés',
        'Turn them on in Settings so Stash can remind you to log.':
            'Activez-les dans les réglages pour que Stash puisse vous rappeler de noter vos dépenses.',
        'Hide for now': "Masquer pour l'instant",
    },
    it: {
        'Your plan, at a glance.': "Il tuo piano, a colpo d'occhio.",
        'You can spend': 'Puoi spendere',
        'Reminders are off': 'I promemoria sono disattivati',
        'Turn them on in Settings so Stash can remind you to log.':
            'Attivali nelle Impostazioni così Stash può ricordarti di registrare le spese.',
        'Hide for now': 'Nascondi per ora',
    },
    nl: {
        'Your plan, at a glance.': 'Je plan in één oogopslag.',
        'You can spend': 'Je kunt uitgeven',
        'Reminders are off': 'Herinneringen staan uit',
        'Turn them on in Settings so Stash can remind you to log.':
            'Zet ze aan in Instellingen, zodat Stash je kan herinneren je uitgaven bij te houden.',
        'Hide for now': 'Voorlopig verbergen',
    },
    tr: {
        'Your plan, at a glance.': 'Planın bir bakışta.',
        'You can spend': 'Harcayabileceğin',
        'Reminders are off': 'Hatırlatıcılar kapalı',
        'Turn them on in Settings so Stash can remind you to log.':
            "Stash'in sana harcamalarını kaydetmeyi hatırlatabilmesi için Ayarlar'dan aç.",
        'Hide for now': 'Şimdilik gizle',
    },
};
