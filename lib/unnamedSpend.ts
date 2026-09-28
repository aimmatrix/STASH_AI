// lib/unnamedSpend.ts
//
// Quick Expense saves a spend with only an amount (launch review 2026-09-27,
// 5.2). Such a row has no merchant of its own, so it is filed under its
// category's name, in the user's language. That name is NOT a merchant:
// nothing that learns from merchants (recent chips, recurring-payment
// detection) may treat "Food" as a place the user keeps paying.

import { translateUiString } from './i18n/translationStore';

/** The merchant an amount-only spend is saved under: its category, in the user's language. */
export function unnamedSpendMerchant(category: string): string {
    return translateUiString(category);
}

/**
 * True when a row's merchant is just its category's name (English or the
 * current language): an amount-only spend, or a name that says no more than
 * the category does. Case- and space-insensitive.
 */
export function isUnnamedSpend(merchant: string | null | undefined, category: string | null | undefined): boolean {
    const name = (merchant ?? '').trim().toLowerCase();
    const cat = (category ?? '').trim();
    if (!name || !cat) return false;
    return name === cat.toLowerCase() || name === translateUiString(cat).trim().toLowerCase();
}
