import { currencyMinorUnitFactor, type CurrencyCode } from '../constants/Currencies';
import { sanitizeCardColor } from './manualCreditCards';
import { parseMoneyInput } from './parseMoneyInput';

export type ManualBankAccountType = 'TRANSACTION' | 'SAVINGS';

export interface ManualBankAccountInput {
    userId: string;
    connectionId: string;
    accountLabel: string;
    /** Halifax, Barclays, etc. — stored on bank_connections.institution_name via RPC */
    institutionDisplayName: string;
    accountType: ManualBankAccountType;
    balance: string;
    currency: CurrencyCode;
    cardColor?: string | null;
}

export interface ManualBankAccountPayload {
    user_id: string;
    connection_id: string;
    external_account_id: string;
    account_name: string;
    account_type: ManualBankAccountType;
    currency: CurrencyCode;
    balance_minor: number;
    available_balance_minor: null;
    overdraft_minor: null;
    credit_limit_minor: null;
    available_credit_minor: null;
    last_statement_balance_minor: null;
    last_statement_date: null;
    minimum_payment_minor: null;
    payment_due_date: null;
    apr: null;
    card_network: null;
    card_name: null;
    account_number_last4: null;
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
    const parsed = parseMoneyInput(trimmed);
    if (!Number.isFinite(parsed)) return null;
    // Currency-aware scale: x100 for 2-decimal currencies, x1000 for OMR (baisa).
    return Math.round(parsed * currencyMinorUnitFactor(currency));
}

export function manualBankExternalId(userId: string): string {
    return `manual-bank-${userId}-${Date.now()}`;
}

/** Builds insert payload for a manually tracked bank account (current/savings). */
export function buildManualBankAccountPayload(input: ManualBankAccountInput): ManualBankAccountPayload {
    const balanceMinor = parseMajorToMinor(input.balance, input.currency);
    if (balanceMinor == null || balanceMinor < 0) {
        throw new Error('Starting balance must be zero or greater.');
    }

    const label = input.accountLabel.trim();
    if (!label) {
        throw new Error('Account name is required.');
    }

    const institution = input.institutionDisplayName.trim();
    const composedName = institution ? `${institution} · ${label}` : label;

    return {
        user_id: input.userId,
        connection_id: input.connectionId,
        external_account_id: manualBankExternalId(input.userId),
        account_name: composedName,
        account_type: input.accountType,
        currency: input.currency,
        balance_minor: balanceMinor,
        available_balance_minor: null,
        overdraft_minor: null,
        credit_limit_minor: null,
        available_credit_minor: null,
        last_statement_balance_minor: null,
        last_statement_date: null,
        minimum_payment_minor: null,
        payment_due_date: null,
        apr: null,
        card_network: null,
        card_name: null,
        account_number_last4: null,
        sort_code_last2: null,
        is_manual: true,
        is_hidden: false,
        last_balance_at: new Date().toISOString(),
        card_color: sanitizeCardColor(input.cardColor),
    };
}
