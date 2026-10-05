// lib/manualDebitCards.ts
//
// Manual debit-card tracking. Mirrors `manualCreditCards.ts` but stripped of
// credit-only fields (APR, limit, statement, payment due). A debit card is
// just cash you have access to that happens to be backed by a card — so the
// row is account_type='DEBIT_CARD' with balance_minor = current available
// balance (positive = money you can spend).
//
// The DB schema is permissive: `account_type` is plain text with no enum
// constraint, so DEBIT_CARD slots in alongside CREDIT_CARD / TRANSACTION /
// SAVINGS without a migration. Net-worth treats anything that isn't
// CREDIT_CARD as liquid, which is the correct accounting for debit balances.

import { currencyMinorUnitFactor, type CurrencyCode } from '../constants/Currencies';
import { sanitizeCardColor } from './manualCreditCards';
import { parseMoneyInput } from './parseMoneyInput';

export type ManualDebitCardNetwork = 'visa' | 'mastercard' | 'amex' | 'other';

export interface ManualDebitCardInput {
    userId: string;
    connectionId: string;
    cardName: string;
    cardNetwork: ManualDebitCardNetwork;
    balance: string;
    currency: CurrencyCode;
    last4?: string | null;
    cardColor?: string | null;
}

export interface ManualDebitCardPayload {
    user_id: string;
    connection_id: string;
    external_account_id: string;
    account_name: string;
    account_type: 'DEBIT_CARD';
    currency: CurrencyCode;
    balance_minor: number;
    available_balance_minor: number;
    overdraft_minor: null;
    credit_limit_minor: null;
    available_credit_minor: null;
    last_statement_balance_minor: null;
    last_statement_date: null;
    minimum_payment_minor: null;
    payment_due_date: null;
    apr: null;
    card_network: ManualDebitCardNetwork;
    card_name: string;
    account_number_last4: string | null;
    sort_code_last2: null;
    is_manual: true;
    is_hidden: false;
    last_balance_at: string;
    card_color: string | null;
}

export function parseMajorToMinor(value: string, currency: CurrencyCode = 'GBP'): number | null {
    const trimmed = value.trim();
    if (!trimmed) return null;
    // Locale-aware: "12,50" (EU) must parse as 12.50, not 1250. See parseMoneyInput.
    const parsed = parseMoneyInput(trimmed, currency);
    if (!Number.isFinite(parsed)) return null;
    // Currency-aware scale: x100 for 2-decimal currencies, x1000 for OMR (baisa).
    return Math.round(parsed * currencyMinorUnitFactor(currency));
}

export function manualDebitCardExternalId(userId: string): string {
    return `manual-debit-${userId}-${Date.now()}`;
}

function sanitizeLast4(input: string | null | undefined): string | null {
    if (!input) return null;
    const digits = input.trim().replace(/\D/g, '');
    if (digits.length === 0) return null;
    // Keep only the last 4 even if the user pasted the full PAN. This way
    // we never persist anything that looks like a card number.
    return digits.slice(-4);
}

export function buildManualDebitCardPayload(input: ManualDebitCardInput): ManualDebitCardPayload {
    const balanceMinor = parseMajorToMinor(input.balance, input.currency);
    if (balanceMinor == null || balanceMinor < 0) {
        throw new Error('Balance must be zero or greater.');
    }

    const cardName = input.cardName.trim();
    if (!cardName) {
        throw new Error('Card name is required.');
    }

    const last4 = sanitizeLast4(input.last4 ?? null);

    return {
        user_id: input.userId,
        connection_id: input.connectionId,
        external_account_id: manualDebitCardExternalId(input.userId),
        account_name: cardName,
        account_type: 'DEBIT_CARD',
        currency: input.currency,
        balance_minor: balanceMinor,
        available_balance_minor: balanceMinor,
        overdraft_minor: null,
        credit_limit_minor: null,
        available_credit_minor: null,
        last_statement_balance_minor: null,
        last_statement_date: null,
        minimum_payment_minor: null,
        payment_due_date: null,
        apr: null,
        card_network: input.cardNetwork,
        card_name: cardName,
        account_number_last4: last4,
        sort_code_last2: null,
        is_manual: true,
        is_hidden: false,
        last_balance_at: new Date().toISOString(),
        card_color: sanitizeCardColor(input.cardColor),
    };
}
