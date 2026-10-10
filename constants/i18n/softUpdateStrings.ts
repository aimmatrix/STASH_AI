// constants/i18n/softUpdateStrings.ts
//
// Copy for the once-per-release "a new version is ready" prompt on Home
// (components/SoftUpdatePrompt.tsx). "Update now" and "Not now" are generic strings that
// already exist elsewhere (the update banner and the notification asks), so they are
// deliberately not redeclared here: a feature module may only add its own sources.
//
// English-source-keyed like every other module here (see autoStrings.ts for the merge
// order). The brand name Stash is never translated.

import type { LanguageCode } from './languages';

/** Every English source string this module translates. */
export const SOFT_UPDATE_UI_STRINGS = [
    'A new version of Stash is ready',
    'Updating takes about a minute and your data stays as it is.',
] as const;

export const SOFT_UPDATE_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
    ar: {
        'A new version of Stash is ready': 'إصدار جديد من Stash جاهز',
        'Updating takes about a minute and your data stays as it is.': 'يستغرق التحديث دقيقة تقريبًا وتبقى بياناتك كما هي.',
    },
    de: {
        'A new version of Stash is ready': 'Eine neue Version von Stash ist bereit',
        'Updating takes about a minute and your data stays as it is.': 'Das Update dauert etwa eine Minute und deine Daten bleiben unverändert.',
    },
    es: {
        'A new version of Stash is ready': 'Hay una nueva versión de Stash lista',
        'Updating takes about a minute and your data stays as it is.': 'Actualizar lleva aproximadamente un minuto y tus datos se quedan como están.',
    },
    fr: {
        'A new version of Stash is ready': 'Une nouvelle version de Stash est prête',
        'Updating takes about a minute and your data stays as it is.': 'La mise à jour prend environ une minute et tes données restent telles quelles.',
    },
    it: {
        'A new version of Stash is ready': 'È pronta una nuova versione di Stash',
        'Updating takes about a minute and your data stays as it is.': "L'aggiornamento richiede circa un minuto e i tuoi dati restano com'erano.",
    },
    nl: {
        'A new version of Stash is ready': 'Er is een nieuwe versie van Stash klaar',
        'Updating takes about a minute and your data stays as it is.': 'Updaten duurt ongeveer een minuut en je gegevens blijven zoals ze zijn.',
    },
    tr: {
        'A new version of Stash is ready': "Stash'in yeni sürümü hazır",
        'Updating takes about a minute and your data stays as it is.': 'Güncelleme yaklaşık bir dakika sürer ve verilerin olduğu gibi kalır.',
    },
};
