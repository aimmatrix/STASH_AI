// lib/debtKinds.ts
//
// What KIND of thing you owe. Display-only: there is no column for it on
// `pots`, and adding one is not worth a migration — the kind exists to change
// the labels, placeholders and helper copy of the add-debt form so a student
// who is £500 into a Monzo overdraft recognises themselves in it.
//
// The one thing the kind leaves behind is the name: an overdraft saved as
// "Monzo" reads as a bank, not a debt, so `resolveDebtName` makes sure the
// word survives into the row the user sees forever after.

export type DebtKind = 'credit_card' | 'loan' | 'overdraft' | 'other';

export const DEBT_KINDS: Array<{ value: DebtKind; label: string }> = [
    { value: 'credit_card', label: 'Credit card' },
    { value: 'loan', label: 'Loan' },
    { value: 'overdraft', label: 'Overdraft' },
    { value: 'other', label: 'Other' },
];

/** Placeholder for the name field, per kind. */
export function debtNamePlaceholder(kind: DebtKind): string {
    switch (kind) {
        case 'overdraft':
            return 'e.g., Monzo student overdraft';
        case 'loan':
            return 'e.g., Student loan, Car finance';
        case 'other':
            return 'e.g., Money owed to a friend';
        default:
            return 'e.g., Barclaycard, Student loan';
    }
}

/**
 * The name actually stored on the pot.
 *
 * For an overdraft we append the (translated) word unless the user already
 * said it, so the list never shows a bare bank name sitting among credit
 * cards. Case-insensitive on purpose: "Monzo Overdraft" is already fine.
 */
export function resolveDebtName(kind: DebtKind, name: string, overdraftWord = 'Overdraft'): string {
    const trimmed = name.trim();
    if (kind !== 'overdraft' || !trimmed) return trimmed;
    const word = overdraftWord.trim() || 'Overdraft';
    const lower = trimmed.toLowerCase();
    // Already said it — in English or in the user's language.
    if (lower.includes('overdraft') || lower.includes(word.toLowerCase())) return trimmed;
    return trimmed + ' ' + word.toLowerCase();
}
