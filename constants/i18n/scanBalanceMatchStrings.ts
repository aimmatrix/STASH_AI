// constants/i18n/scanBalanceMatchStrings.ts
//
// Copy for the screenshot scanner's balance match (app/scan-expenses.tsx):
//   - the done step's "Match my bank" card, its confirmation, and the quiet
//     "Matches your bank" line;
//   - the "Saved, but your balance didn’t update." line;
//   - the review step's hint under a row that resembles one logged on a nearby
//     day (included by default; the user unticks it if it is the same).
// "Not now", and the two failure lines the card reuses from the balance check-in
// ("Couldn’t save your balance. Check your connection and try again." and "Some
// spends are still saving. Try again in a moment."), are already translated
// elsewhere, so they are deliberately not redeclared here (a feature module may
// only add its own sources).
//
// English-source-keyed like every other module here (see autoStrings.ts for the
// merge order). {bank}, {stash} and {date} stay verbatim; they are filled after
// translation. The brand name Stash is never translated.

import type { LanguageCode } from './languages';

/** Every English source string this module translates. */
export const SCAN_BALANCE_MATCH_UI_STRINGS = [
    'Your bank shows {bank}',
    'Stash has {stash}.',
    'Match my bank',
    'Balance matched to your bank.',
    'Matches your bank ✓',
    'Saved, but your balance didn’t update.',
    'You logged one like this on {date} — untick if it’s the same.',
] as const;

export const SCAN_BALANCE_MATCH_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
    ar: {
        'Your bank shows {bank}': 'يعرض بنكك {bank}',
        'Stash has {stash}.': 'لدى Stash {stash}.',
        'Match my bank': 'طابِق رصيد بنكي',
        'Balance matched to your bank.': 'تمت مطابقة رصيدك مع بنكك.',
        'Matches your bank ✓': 'يطابق بنكك ✓',
        'Saved, but your balance didn’t update.': 'تم الحفظ، لكن رصيدك لم يتحدّث.',
        'You logged one like this on {date} — untick if it’s the same.': 'سجّلت عملية مشابهة في {date} — ألغِ التحديد إن كانت نفسها.',
    },
    de: {
        'Your bank shows {bank}': 'Deine Bank zeigt {bank}',
        'Stash has {stash}.': 'Stash hat {stash}.',
        'Match my bank': 'An meine Bank angleichen',
        'Balance matched to your bank.': 'Dein Kontostand stimmt jetzt mit deiner Bank überein.',
        'Matches your bank ✓': 'Stimmt mit deiner Bank überein ✓',
        'Saved, but your balance didn’t update.': 'Gespeichert, aber dein Kontostand wurde nicht aktualisiert.',
        'You logged one like this on {date} — untick if it’s the same.': 'Du hast am {date} etwas Ähnliches erfasst — entferne den Haken, wenn es dasselbe ist.',
    },
    es: {
        'Your bank shows {bank}': 'Tu banco muestra {bank}',
        'Stash has {stash}.': 'Stash tiene {stash}.',
        'Match my bank': 'Igualar con mi banco',
        'Balance matched to your bank.': 'Tu saldo ya coincide con tu banco.',
        'Matches your bank ✓': 'Coincide con tu banco ✓',
        'Saved, but your balance didn’t update.': 'Guardado, pero tu saldo no se actualizó.',
        'You logged one like this on {date} — untick if it’s the same.': 'Registraste uno parecido el {date} — desmárcalo si es el mismo.',
    },
    fr: {
        'Your bank shows {bank}': 'Ta banque affiche {bank}',
        'Stash has {stash}.': 'Stash affiche {stash}.',
        'Match my bank': 'Aligner sur ma banque',
        'Balance matched to your bank.': 'Ton solde correspond maintenant à ta banque.',
        'Matches your bank ✓': 'Correspond à ta banque ✓',
        'Saved, but your balance didn’t update.': 'Enregistré, mais ton solde n’a pas été mis à jour.',
        'You logged one like this on {date} — untick if it’s the same.': 'Tu en as enregistré un semblable le {date} — décoche-le si c’est le même.',
    },
    it: {
        'Your bank shows {bank}': 'La tua banca mostra {bank}',
        'Stash has {stash}.': 'Stash ha {stash}.',
        'Match my bank': 'Allinea alla mia banca',
        'Balance matched to your bank.': 'Il tuo saldo ora coincide con la banca.',
        'Matches your bank ✓': 'Coincide con la tua banca ✓',
        'Saved, but your balance didn’t update.': 'Salvato, ma il tuo saldo non si è aggiornato.',
        'You logged one like this on {date} — untick if it’s the same.': 'Ne hai registrata una simile il {date} — togli la spunta se è la stessa.',
    },
    nl: {
        'Your bank shows {bank}': 'Je bank toont {bank}',
        'Stash has {stash}.': 'Stash heeft {stash}.',
        'Match my bank': 'Gelijktrekken met mijn bank',
        'Balance matched to your bank.': 'Je saldo komt nu overeen met je bank.',
        'Matches your bank ✓': 'Komt overeen met je bank ✓',
        'Saved, but your balance didn’t update.': 'Opgeslagen, maar je saldo is niet bijgewerkt.',
        'You logged one like this on {date} — untick if it’s the same.': 'Je hebt op {date} iets soortgelijks vastgelegd — vink uit als het dezelfde is.',
    },
    tr: {
        'Your bank shows {bank}': 'Bankan {bank} gösteriyor',
        'Stash has {stash}.': 'Stash’te {stash} var.',
        'Match my bank': 'Bankamla eşitle',
        'Balance matched to your bank.': 'Bakiyen bankanla eşitlendi.',
        'Matches your bank ✓': 'Bankanla eşleşiyor ✓',
        'Saved, but your balance didn’t update.': 'Kaydedildi ama bakiyen güncellenmedi.',
        'You logged one like this on {date} — untick if it’s the same.': '{date} tarihinde buna benzer bir kayıt eklemiştin — aynıysa işareti kaldır.',
    },
};
