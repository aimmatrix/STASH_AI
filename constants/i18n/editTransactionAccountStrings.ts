// constants/i18n/editTransactionAccountStrings.ts
//
// Edit transaction › "Paid from" (components/EditTransactionSheet.tsx): the
// field label and the one line that says what moving a transaction to another
// wallet will do, shown before Save.
//
// English-source-keyed like every other module here (see autoStrings.ts for the
// merge order). Feature modules only ADD sources: 'Change', 'Change account',
// 'Account', 'Debit card' and 'Credit card' already have translations and are
// not repeated. {amount}, {oldAmount}, {newAmount}, {from} and {to} are filled
// AFTER translation (fillTokens), so they must survive verbatim. Pinned by
// __tests__/editTransactionAccountI18n.test.ts.

import type { LanguageCode } from './languages';

/** Every English source string this module translates. */
export const EDIT_TRANSACTION_ACCOUNT_UI_STRINGS = [
    'Paid from',
    'Paid into',
    '{amount} goes back to {from} and comes off {to}.',
    '{oldAmount} goes back to {from} and {newAmount} comes off {to}.',
    '{amount} comes off {from} and goes onto {to}.',
    '{oldAmount} comes off {from} and {newAmount} goes onto {to}.',
] as const;

export const EDIT_TRANSACTION_ACCOUNT_TRANSLATIONS: Partial<Record<LanguageCode, Record<string, string>>> = {
    ar: {
        'Paid from': 'مدفوع من',
        'Paid into': 'مُضاف إلى',
        '{amount} goes back to {from} and comes off {to}.': 'يعود {amount} إلى {from} ويُخصم من {to}.',
        '{oldAmount} goes back to {from} and {newAmount} comes off {to}.': 'يعود {oldAmount} إلى {from} ويُخصم {newAmount} من {to}.',
        '{amount} comes off {from} and goes onto {to}.': 'يُخصم {amount} من {from} ويُضاف إلى {to}.',
        '{oldAmount} comes off {from} and {newAmount} goes onto {to}.': 'يُخصم {oldAmount} من {from} ويُضاف {newAmount} إلى {to}.',
    },
    de: {
        'Paid from': 'Bezahlt mit',
        'Paid into': 'Eingegangen auf',
        '{amount} goes back to {from} and comes off {to}.': '{amount} geht zurück an {from} und wird von {to} abgezogen.',
        '{oldAmount} goes back to {from} and {newAmount} comes off {to}.': '{oldAmount} geht zurück an {from} und {newAmount} wird von {to} abgezogen.',
        '{amount} comes off {from} and goes onto {to}.': '{amount} wird von {from} abgezogen und {to} gutgeschrieben.',
        '{oldAmount} comes off {from} and {newAmount} goes onto {to}.': '{oldAmount} wird von {from} abgezogen und {newAmount} {to} gutgeschrieben.',
    },
    fr: {
        'Paid from': 'Payé avec',
        'Paid into': 'Versé sur',
        '{amount} goes back to {from} and comes off {to}.': '{amount} revient sur {from} et est retiré de {to}.',
        '{oldAmount} goes back to {from} and {newAmount} comes off {to}.': '{oldAmount} revient sur {from} et {newAmount} est retiré de {to}.',
        '{amount} comes off {from} and goes onto {to}.': '{amount} est retiré de {from} et ajouté à {to}.',
        '{oldAmount} comes off {from} and {newAmount} goes onto {to}.': '{oldAmount} est retiré de {from} et {newAmount} est ajouté à {to}.',
    },
    es: {
        'Paid from': 'Pagado con',
        'Paid into': 'Ingresado en',
        '{amount} goes back to {from} and comes off {to}.': '{amount} vuelve a {from} y se descuenta de {to}.',
        '{oldAmount} goes back to {from} and {newAmount} comes off {to}.': '{oldAmount} vuelve a {from} y {newAmount} se descuenta de {to}.',
        '{amount} comes off {from} and goes onto {to}.': '{amount} se descuenta de {from} y se suma a {to}.',
        '{oldAmount} comes off {from} and {newAmount} goes onto {to}.': '{oldAmount} se descuenta de {from} y {newAmount} se suma a {to}.',
    },
    it: {
        'Paid from': 'Pagato con',
        'Paid into': 'Accreditato su',
        '{amount} goes back to {from} and comes off {to}.': '{amount} torna su {from} e viene tolto da {to}.',
        '{oldAmount} goes back to {from} and {newAmount} comes off {to}.': '{oldAmount} torna su {from} e {newAmount} viene tolto da {to}.',
        '{amount} comes off {from} and goes onto {to}.': '{amount} viene tolto da {from} e aggiunto a {to}.',
        '{oldAmount} comes off {from} and {newAmount} goes onto {to}.': '{oldAmount} viene tolto da {from} e {newAmount} viene aggiunto a {to}.',
    },
    nl: {
        'Paid from': 'Betaald met',
        'Paid into': 'Ontvangen op',
        '{amount} goes back to {from} and comes off {to}.': '{amount} gaat terug naar {from} en gaat af van {to}.',
        '{oldAmount} goes back to {from} and {newAmount} comes off {to}.': '{oldAmount} gaat terug naar {from} en {newAmount} gaat af van {to}.',
        '{amount} comes off {from} and goes onto {to}.': '{amount} gaat af van {from} en komt op {to}.',
        '{oldAmount} comes off {from} and {newAmount} goes onto {to}.': '{oldAmount} gaat af van {from} en {newAmount} komt op {to}.',
    },
    tr: {
        'Paid from': 'Ödeme kaynağı',
        'Paid into': 'Yatırılan hesap',
        '{amount} goes back to {from} and comes off {to}.': '{amount} {from} hesabına geri döner ve {to} hesabından düşülür.',
        '{oldAmount} goes back to {from} and {newAmount} comes off {to}.': '{oldAmount} {from} hesabına geri döner ve {newAmount} {to} hesabından düşülür.',
        '{amount} comes off {from} and goes onto {to}.': '{amount} {from} hesabından düşülür ve {to} hesabına eklenir.',
        '{oldAmount} comes off {from} and {newAmount} goes onto {to}.': '{oldAmount} {from} hesabından düşülür ve {newAmount} {to} hesabına eklenir.',
    },
};
