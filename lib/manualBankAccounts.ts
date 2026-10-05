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
    /**
     * Agreed overdraft on a current account, entered in MAJOR units ("250").
     * Ignored for SAVINGS (a savings account never has an overdraft).
     */
    overdraftLimit?: string;
    /** Overdraft interest rate as an EAR percentage ("39.9"). Stored in `apr`. */
    overdraftEar?: string;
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
    overdraft_minor: number | null;
    credit_limit_minor: null;
    available_credit_minor: null;
    last_statement_balance_minor: null;
    last_statement_date: null;
    minimum_payment_minor: null;
    payment_due_date: null;
    apr: number | null;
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
    const parsed = parseMoneyInput(trimmed, currency);
    if (!Number.isFinite(parsed)) return null;
    // Currency-aware scale: x100 for 2-decimal currencies, x1000 for OMR (baisa).
    return Math.round(parsed * currencyMinorUnitFactor(currency));
}

/**
 * Overdraft interest as an EAR percentage. Mirrors parseOptionalApr in
 * manualCreditCards.ts (2dp rounding) but goes through parseMoneyInput so a
 * comma-decimal keyboard ("39,9") parses, and rejects anything outside 0–100 —
 * an out-of-range rate is user error, not something to persist.
 */
export function parseOverdraftEar(value: string): number | null {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const parsed = parseMoneyInput(trimmed);
    if (!Number.isFinite(parsed)) return null;
    if (parsed < 0 || parsed > 100) return null;
    return Math.round(parsed * 100) / 100;
}

export type ManualBalanceEdit =
    | { ok: true; balanceMinor: number }
    | { ok: false; error: string };

/**
 * The balance typed on a manual account's own screen. A current account can
 * be overdrawn, so a leading minus is kept ("-45.20", or the typographic
 * "−45.20" some keyboards insert); a savings account never goes below 0.
 * Anything that is not plainly a number ("12abc", "1e5") is refused rather
 * than read as a different amount. Errors are i18n source strings.
 */
export function parseManualBalanceEdit(
    text: string,
    accountType: string | null | undefined,
    currency: string,
): ManualBalanceEdit {
    const cleaned = text.trim().replace(/−/g, '-').replace(/[£$€¥₹\s]/g, '');
    // Digits, optional thousands groups ("1,234" / "1.234"), one decimal part.
    // "1.2.3" or "1,,5" would otherwise parse as a different amount.
    if (!/^-?(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,3}(?:\.\d{3})+)(?:[.,]\d+)?$|^-?[.,]\d+$/.test(cleaned)) {
        return { ok: false, error: 'Enter your balance as a number, like 212.40' };
    }
    // "1.250" is 1,250 to a German, Dutch or Turkish user and 1.25 to
    // parseMoneyInput. Only a 3-decimal currency (OMR) can mean it as decimals.
    if (/^-?\d{1,3}(?:\.\d{3})+$/.test(cleaned) && currencyMinorUnitFactor(currency) < 1000) {
        return { ok: false, error: 'Enter your balance as a number, like 212.40' };
    }
    const balanceMinor = parseMajorToMinor(cleaned, currency as CurrencyCode);
    if (balanceMinor == null) {
        return { ok: false, error: 'Enter your balance as a number, like 212.40' };
    }
    if (balanceMinor < 0 && accountType !== 'TRANSACTION') {
        return { ok: false, error: "A savings balance can't be below 0." };
    }
    // "-0" would otherwise be stored as -0 and read back as overdrawn.
    return { ok: true, balanceMinor: balanceMinor === 0 ? 0 : balanceMinor };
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

    // A SAVINGS account never carries an overdraft — force both fields null
    // rather than trusting whatever the form last held in state.
    const isTransaction = input.accountType === 'TRANSACTION';
    const overdraftMinorRaw = isTransaction
        ? parseMajorToMinor(input.overdraftLimit ?? '', input.currency)
        : null;
    // 0 (and anything unparseable/negative) means "no overdraft", stored as NULL.
    const overdraftMinor =
        overdraftMinorRaw != null && overdraftMinorRaw > 0 ? overdraftMinorRaw : null;
    const overdraftEar = isTransaction ? parseOverdraftEar(input.overdraftEar ?? '') : null;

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
        overdraft_minor: overdraftMinor,
        credit_limit_minor: null,
        available_credit_minor: null,
        last_statement_balance_minor: null,
        last_statement_date: null,
        minimum_payment_minor: null,
        payment_due_date: null,
        apr: overdraftEar,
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
