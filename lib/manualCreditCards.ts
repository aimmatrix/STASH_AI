import { currencyMinorUnitFactor, type CurrencyCode } from '../constants/Currencies';
import { parseMoneyInput } from './parseMoneyInput';

export type ManualCardNetwork = 'visa' | 'mastercard' | 'amex' | 'other';

export interface ManualCreditCardInput {
    userId: string;
    connectionId: string;
    cardName: string;
    cardNetwork: ManualCardNetwork;
    balance: string;
    creditLimit: string;
    apr: string;
    statementBalance: string;
    statementDate: string;
    minimumPayment: string;
    paymentDueDate: string;
    currency: CurrencyCode;
    cardColor?: string | null;
}

export interface ManualCreditCardPayload {
    user_id: string;
    connection_id: string;
    external_account_id: string;
    account_name: string;
    account_type: 'CREDIT_CARD';
    currency: CurrencyCode;
    balance_minor: number;
    available_balance_minor: null;
    overdraft_minor: null;
    credit_limit_minor: number | null;
    available_credit_minor: number | null;
    last_statement_balance_minor: number | null;
    last_statement_date: string | null;
    minimum_payment_minor: number | null;
    payment_due_date: string | null;
    apr: number | null;
    card_network: ManualCardNetwork;
    card_name: string;
    account_number_last4: null;
    sort_code_last2: null;
    is_manual: true;
    is_hidden: false;
    last_balance_at: string;
    card_color: string | null;
}

const HEX_RE = /^#[0-9A-Fa-f]{6}$/;
export function sanitizeCardColor(input: string | null | undefined): string | null {
    if (!input) return null;
    return HEX_RE.test(input) ? input : null;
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

export function parseOptionalApr(value: string): number | null {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) return null;
    return Math.round(parsed * 100) / 100;
}

export function cleanDate(value: string): string | null {
    const trimmed = value.trim();
    if (!trimmed) return null;
    return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : null;
}

export function manualCardExternalId(userId: string): string {
    return `manual-${userId}-${Date.now()}`;
}

export function buildManualCreditCardPayload(input: ManualCreditCardInput): ManualCreditCardPayload {
    const balanceMinor = parseMajorToMinor(input.balance, input.currency);
    if (balanceMinor == null || balanceMinor <= 0) {
        throw new Error('Balance owed must be greater than zero.');
    }

    const cardName = input.cardName.trim();
    if (!cardName) {
        throw new Error('Card name is required.');
    }

    const creditLimitMinor = parseMajorToMinor(input.creditLimit, input.currency);
    const statementMinor = parseMajorToMinor(input.statementBalance, input.currency);
    const minimumMinor = parseMajorToMinor(input.minimumPayment, input.currency);
    const apr = parseOptionalApr(input.apr);

    if (apr != null && (apr < 0 || apr > 100)) {
        throw new Error('APR must be between 0 and 100.');
    }

    const availableCreditMinor =
        creditLimitMinor != null && creditLimitMinor > 0
            ? Math.max(0, creditLimitMinor - balanceMinor)
            : null;

    return {
        user_id: input.userId,
        connection_id: input.connectionId,
        external_account_id: manualCardExternalId(input.userId),
        account_name: cardName,
        account_type: 'CREDIT_CARD',
        currency: input.currency,
        balance_minor: balanceMinor,
        available_balance_minor: null,
        overdraft_minor: null,
        credit_limit_minor: creditLimitMinor,
        available_credit_minor: availableCreditMinor,
        last_statement_balance_minor: statementMinor,
        last_statement_date: cleanDate(input.statementDate),
        minimum_payment_minor: minimumMinor,
        payment_due_date: cleanDate(input.paymentDueDate),
        apr,
        card_network: input.cardNetwork,
        card_name: cardName,
        account_number_last4: null,
        sort_code_last2: null,
        is_manual: true,
        is_hidden: false,
        last_balance_at: new Date().toISOString(),
        card_color: sanitizeCardColor(input.cardColor),
    };
}
