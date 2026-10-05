// constants/i18n/paydayCatchUpStrings.ts
//
// The payday modal's line for a catch-up credit (lib/paydayCatchUp.ts, shown by
// components/PaydaySuccessModal.tsx): pay from an earlier day that was added
// when the app was next opened, instead of "landed today".
//   - one missed payday: names its day ("Your £800 from 25 Sep has been added")
//   - several at once: no day, since the total spans more than one payday
//
// English-source-keyed like every other module (see autoStrings.ts for the
// merge order). {amount} and {date} stay verbatim in every language and are
// filled after translation at the call site. Informal register throughout
// (tu / du / tú / je / sen). Feature modules only ADD sources.
// Pinned by __tests__/paydayCatchUpI18n.test.ts.

import type { LanguageCode } from './languages';

/** Every English source string this module translates. */
export const PAYDAY_CATCH_UP_UI_STRINGS = [
    'Your {amount} from {date} has been added',
    'Your {amount} of earlier pay has been added',
] as const;

export const PAYDAY_CATCH_UP_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
    ar: {
        'Your {amount} from {date} has been added': 'تمت إضافة {amount} من {date}',
        'Your {amount} of earlier pay has been added': 'تمت إضافة {amount} من دفعات الراتب السابقة',
    },
    de: {
        'Your {amount} from {date} has been added': 'Deine {amount} vom {date} wurden hinzugefügt',
        'Your {amount} of earlier pay has been added': 'Deine {amount} aus früheren Zahlungen wurden hinzugefügt',
    },
    fr: {
        'Your {amount} from {date} has been added': 'Tes {amount} du {date} ont été ajoutés',
        'Your {amount} of earlier pay has been added': 'Tes {amount} de paies précédentes ont été ajoutés',
    },
    es: {
        'Your {amount} from {date} has been added': 'Tus {amount} del {date} se han añadido',
        'Your {amount} of earlier pay has been added': 'Tus {amount} de pagos anteriores se han añadido',
    },
    it: {
        'Your {amount} from {date} has been added': 'I tuoi {amount} del {date} sono stati aggiunti',
        'Your {amount} of earlier pay has been added': 'I tuoi {amount} dei pagamenti precedenti sono stati aggiunti',
    },
    nl: {
        'Your {amount} from {date} has been added': 'Je {amount} van {date} is toegevoegd',
        'Your {amount} of earlier pay has been added': 'Je {amount} van eerdere uitbetalingen is toegevoegd',
    },
    tr: {
        'Your {amount} from {date} has been added': '{date} tarihli {amount} tutarın eklendi',
        'Your {amount} of earlier pay has been added': 'Önceki ödemelerden {amount} tutarın eklendi',
    },
};
