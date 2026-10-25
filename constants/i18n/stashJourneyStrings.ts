// constants/i18n/stashJourneyStrings.ts
//
// Copy for the 25 Oct 2026 journey design pass (the "Stash 14-day journey" canvas): the
// weekly number on the onboarding reveal, the one-line ending-soon strip on Home, the
// recap's comparison with the person's own plan, and the expense form's one locked link.
//
// Owning surfaces: components/onboarding/plan/screens/VNextScreens.tsx,
// components/access/AccessStatusBanner.tsx, components/access/AccessPriceBlock.tsx,
// app/access/recap.tsx and components/ExpenseEntry.tsx.
//
// English-source-keyed like every other module (see autoStrings.ts for the merge
// order); only NEW sources, never a generic one. {placeholders} stay verbatim and
// Pro stays Pro. Informal register (du, tu, tú, tu, je, sen). The non-English text is
// a first pass written with the build and needs a native speaker's review before any
// release, like the rest of the journey's copy.

import type { LanguageCode } from './languages';

/** Every English source string this module translates. */
export const STASH_JOURNEY_UI_STRINGS = [
    'Estimated weekly spending',
    'About {amount} a day',
    'Free Pro ends {date} at {time}',
    '{first} first month, then {renewal} a month',
    '{renewal} a month',
    "You've spent {amount} less than your plan allowed",
    'Going by the spending you logged.',
    'Days you logged spending',
    '{count} of {total}',
    'Scan or speak it with Pro',
] as const;

export const STASH_JOURNEY_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
    ar: {
        'Estimated weekly spending': 'إنفاق أسبوعي تقديري',
        'About {amount} a day': 'نحو {amount} في اليوم',
        'Free Pro ends {date} at {time}': 'ينتهي Pro المجاني {date} الساعة {time}',
        '{first} first month, then {renewal} a month': '{first} للشهر الأول، ثم {renewal} شهريًا',
        '{renewal} a month': '{renewal} شهريًا',
        "You've spent {amount} less than your plan allowed": 'أنفقت {amount} أقل مما سمحت به خطتك',
        'Going by the spending you logged.': 'بحسب المصاريف التي سجّلتها.',
        'Days you logged spending': 'أيام سجّلت فيها مصاريف',
        '{count} of {total}': '{count} من {total}',
        'Scan or speak it with Pro': 'امسحها ضوئيًا أو قلها بصوتك مع Pro',
    },
    de: {
        'Estimated weekly spending': 'Geschätzte Ausgaben pro Woche',
        'About {amount} a day': 'Etwa {amount} pro Tag',
        'Free Pro ends {date} at {time}': 'Dein kostenloses Pro endet am {date} um {time}',
        '{first} first month, then {renewal} a month': '{first} im ersten Monat, danach {renewal} pro Monat',
        '{renewal} a month': '{renewal} pro Monat',
        "You've spent {amount} less than your plan allowed": 'Du hast {amount} weniger ausgegeben, als dein Plan erlaubt',
        'Going by the spending you logged.': 'Nach den Ausgaben, die du erfasst hast.',
        'Days you logged spending': 'Tage mit erfassten Ausgaben',
        '{count} of {total}': '{count} von {total}',
        'Scan or speak it with Pro': 'Mit Pro scannen oder einsprechen',
    },
    es: {
        'Estimated weekly spending': 'Gasto semanal estimado',
        'About {amount} a day': 'Unos {amount} al día',
        'Free Pro ends {date} at {time}': 'Tu Pro gratis termina el {date} a las {time}',
        '{first} first month, then {renewal} a month': '{first} el primer mes, después {renewal} al mes',
        '{renewal} a month': '{renewal} al mes',
        "You've spent {amount} less than your plan allowed": 'Has gastado {amount} menos de lo que permitía tu plan',
        'Going by the spending you logged.': 'Según los gastos que has registrado.',
        'Days you logged spending': 'Días con gastos registrados',
        '{count} of {total}': '{count} de {total}',
        'Scan or speak it with Pro': 'Escanéalo o díctalo con Pro',
    },
    fr: {
        'Estimated weekly spending': 'Dépenses hebdomadaires estimées',
        'About {amount} a day': 'Environ {amount} par jour',
        'Free Pro ends {date} at {time}': 'Ton Pro gratuit se termine le {date} à {time}',
        '{first} first month, then {renewal} a month': '{first} le premier mois, puis {renewal} par mois',
        '{renewal} a month': '{renewal} par mois',
        "You've spent {amount} less than your plan allowed": 'Tu as dépensé {amount} de moins que ce que ton plan prévoyait',
        'Going by the spending you logged.': "D'après les dépenses que tu as enregistrées.",
        'Days you logged spending': 'Jours avec des dépenses enregistrées',
        '{count} of {total}': '{count} sur {total}',
        'Scan or speak it with Pro': 'Scanne-la ou dicte-la avec Pro',
    },
    it: {
        'Estimated weekly spending': 'Spesa settimanale stimata',
        'About {amount} a day': 'Circa {amount} al giorno',
        'Free Pro ends {date} at {time}': 'Il tuo Pro gratuito finisce {date} alle {time}',
        '{first} first month, then {renewal} a month': '{first} il primo mese, poi {renewal} al mese',
        '{renewal} a month': '{renewal} al mese',
        "You've spent {amount} less than your plan allowed": 'Hai speso {amount} in meno di quanto prevedeva il tuo piano',
        'Going by the spending you logged.': 'In base alle spese che hai registrato.',
        'Days you logged spending': 'Giorni con spese registrate',
        '{count} of {total}': '{count} su {total}',
        'Scan or speak it with Pro': 'Scansionala o dettala con Pro',
    },
    nl: {
        'Estimated weekly spending': 'Geschatte uitgaven per week',
        'About {amount} a day': 'Ongeveer {amount} per dag',
        'Free Pro ends {date} at {time}': 'Je gratis Pro eindigt op {date} om {time}',
        '{first} first month, then {renewal} a month': '{first} de eerste maand, daarna {renewal} per maand',
        '{renewal} a month': '{renewal} per maand',
        "You've spent {amount} less than your plan allowed": 'Je hebt {amount} minder uitgegeven dan je plan toestond',
        'Going by the spending you logged.': 'Op basis van de uitgaven die je hebt vastgelegd.',
        'Days you logged spending': 'Dagen met vastgelegde uitgaven',
        '{count} of {total}': '{count} van {total}',
        'Scan or speak it with Pro': 'Scan of spreek het in met Pro',
    },
    tr: {
        'Estimated weekly spending': 'Tahmini haftalık harcama',
        'About {amount} a day': 'Günde yaklaşık {amount}',
        'Free Pro ends {date} at {time}': "Ücretsiz Pro'n {date}, saat {time} itibarıyla sona eriyor",
        '{first} first month, then {renewal} a month': 'İlk ay {first}, sonra ayda {renewal}',
        '{renewal} a month': 'Ayda {renewal}',
        "You've spent {amount} less than your plan allowed": 'Planının izin verdiğinden {amount} daha az harcadın',
        'Going by the spending you logged.': 'Kaydettiğin harcamalara göre.',
        'Days you logged spending': 'Harcama kaydettiğin günler',
        '{count} of {total}': '{count} / {total}',
        'Scan or speak it with Pro': 'Pro ile tara veya sesle söyle',
    },
};
