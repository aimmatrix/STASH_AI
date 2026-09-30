// constants/i18n/goalOptionsStrings.ts
//
// New goal form (app/(tabs)/goals/new.tsx): the optional emoji and Shared Goal
// choices sit behind one "More goal options" row, whose summary reads
// "<emoji> · Shared Goal" or "<emoji> · Personal Goal".
//
// English-source-keyed like every other module (see autoStrings.ts for the
// merge order). Feature modules only ADD sources: "Shared Goal" (the toggle's
// own label, capital G) is already translated in the generic layers, so the
// summary re-uses it and only "Personal Goal" is new here. The summary is built
// from separately translated pieces, never a translated template literal.
// Pinned by __tests__/goalOptionsI18n.test.ts.

import type { LanguageCode } from './languages';

/** Every English source string this module translates. */
export const GOAL_OPTIONS_UI_STRINGS = [
    'More goal options',
    'Personal Goal',
] as const;

export const GOAL_OPTIONS_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
    ar: {
        'More goal options': 'المزيد من خيارات الهدف',
        'Personal Goal': 'هدف شخصي',
    },
    de: {
        'More goal options': 'Weitere Zieloptionen',
        'Personal Goal': 'Persönliches Ziel',
    },
    fr: {
        'More goal options': 'Plus d’options pour l’objectif',
        'Personal Goal': 'Objectif personnel',
    },
    es: {
        'More goal options': 'Más opciones del objetivo',
        'Personal Goal': 'Objetivo personal',
    },
    it: {
        'More goal options': 'Altre opzioni per l’obiettivo',
        'Personal Goal': 'Obiettivo personale',
    },
    nl: {
        'More goal options': 'Meer doelopties',
        'Personal Goal': 'Persoonlijk Doel',
    },
    tr: {
        'More goal options': 'Daha fazla hedef seçeneği',
        'Personal Goal': 'Kişisel Hedef',
    },
};
