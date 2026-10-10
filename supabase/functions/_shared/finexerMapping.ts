// BEST-KNOWN SOURCE, NOT VERIFIED against production (2026-10-10): shared module of the Finexer v5 functions; see supabase/functions/finexer-connect/index.ts header.
// supabase/functions/_shared/finexerMapping.ts
//
// PURE mapping helpers that turn Finexer API objects into rows for
// bank_accounts and the money-critical `transactions` table. ZERO Deno.*
// references on purpose: it is unit-tested from the RN jest suite
// (__tests__/finexerMapping.test.ts), which cannot load the Deno edge runtime.
// The sibling client (_shared/finexerClient.ts) reads Deno.env, so it must NOT
// be imported here. Same split as ebTransactionImport.ts / enableBankingClient.ts.
//
// Finexer differs from Enable Banking in three ways that matter here:
//   - amounts are JSON DECIMAL NUMBERS (e.g. -23.61), not strings, and are
//     already signed; `type` ('debit' | 'credit') is the authoritative sign.
//   - currency codes are lowercase ('gbp'); the app stores ISO uppercase.
//   - booked transaction ids (trn_…) are stable across syncs and bank-side
//     amendments, so the dedupe key is just the id. Pending transactions get a
//     NEW id when they book, so they are never imported.

import { inferMerchantCategory } from './merchantCategoryRules.ts';

// Minor-unit exponents. MIRRORS ebTransactionImport.ts / enableBankingClient.ts
// MINOR_EXPONENT — keep in sync. Most currencies are 2dp.
const MINOR_EXPONENT: Readonly<Record<string, number>> = {
    JPY: 0, KRW: 0, CLP: 0, ISK: 0, HUF: 0, VND: 0,
    BHD: 3, KWD: 3, OMR: 3, TND: 3,
};

export function fxCurrency(currency: string | null | undefined): string {
    const c = (currency ?? '').trim().toUpperCase();
    return c === '' ? 'GBP' : c;
}

// Decimal (number or numeric string) → integer minor units, currency-aware.
// Goes through the decimal STRING so 0.1 + 0.2 style float noise can't leak in:
// 23.61 → "23.61" → 2361, never 2360.9999. Returns null for non-numbers.
export function fxToMinor(
    amount: number | string | null | undefined,
    currency: string | null | undefined,
): number | null {
    if (amount == null) return null;
    let raw: string;
    if (typeof amount === 'number') {
        if (!Number.isFinite(amount)) return null;
        // toFixed(6) avoids exponent notation for tiny/huge values; the
        // fraction is truncated to the currency exponent below.
        raw = amount.toFixed(6);
    } else {
        raw = String(amount).trim();
    }
    const neg = raw.startsWith('-');
    const body = raw.replace(/^[+-]/, '');
    if (!/^\d+(\.\d+)?$/.test(body)) return null;

    const exp = MINOR_EXPONENT[fxCurrency(currency)] ?? 2;
    const [intPart, fracRaw = ''] = body.split('.');
    // Round half-up on the first dropped digit (bank decimals are already at
    // currency precision, so this only matters for malformed input).
    const kept = (fracRaw + '0'.repeat(exp)).slice(0, exp);
    const next = fracRaw.length > exp ? Number(fracRaw[exp]) : 0;
    const digits = `${intPart}${kept}`.replace(/^0+(?=\d)/, '');
    let minor = Number(digits);
    if (!Number.isFinite(minor)) return null;
    if (next >= 5) minor += 1;
    if (minor === 0) return 0;
    return neg ? -minor : minor;
}

// Finexer bank_account.class → bank_accounts.account_type
// ('TRANSACTION' | 'SAVINGS' | 'CREDIT_CARD' | 'LOAN', same set as TrueLayer).
// Unlike Enable Banking's ISO "CARD", Finexer says `credit_card` explicitly, so
// it maps straight to CREDIT_CARD. emoney/current/unknown → TRANSACTION.
export function mapFinexerAccountType(accountClass: string | null | undefined): string {
    switch ((accountClass ?? '').trim().toLowerCase()) {
        case 'savings': return 'SAVINGS';
        case 'credit_card': return 'CREDIT_CARD';
        case 'loan':
        case 'mortgage': return 'LOAN';
        default: return 'TRANSACTION';
    }
}

export interface FxBalanceInput {
    current?: number | string | null;
    available?: number | string | null;
    currency?: string | null;
    type?: string | null; // 'actual' | 'interim'
    overdraft?: { limit?: number | string | null } | null;
}

// Pick current/available/overdraft from GET /bank_accounts/{id}/balance.
// current  ← the 'actual' entry (settled), else the first entry.
// available← the 'interim' entry's available (intraday), else actual's.
// Credit cards: stored as the POSITIVE amount owed, matching truelayer-sync's
// card rows (balance_minor = amount owed). Finexer may report a card balance
// negative; abs() normalises either convention.
export function pickFinexerBalances(
    balances: FxBalanceInput[],
    fallbackCurrency: string,
    accountType: string,
): {
    currency: string;
    balanceMinor: number | null;
    availableMinor: number | null;
    overdraftMinor: number | null;
} {
    const list = Array.isArray(balances) ? balances : [];
    const actual = list.find((b) => (b.type ?? '').toLowerCase() === 'actual') ?? list[0];
    const interim = list.find((b) => (b.type ?? '').toLowerCase() === 'interim');
    const currency = fxCurrency(actual?.currency ?? interim?.currency ?? fallbackCurrency);

    let balanceMinor = fxToMinor(actual?.current ?? null, currency);
    let availableMinor = fxToMinor(interim?.available ?? actual?.available ?? null, currency);
    if (accountType === 'CREDIT_CARD') {
        if (balanceMinor != null) balanceMinor = Math.abs(balanceMinor);
        if (availableMinor != null) availableMinor = Math.abs(availableMinor);
    }
    const od = actual?.overdraft?.limit ?? interim?.overdraft?.limit ?? null;
    const overdraftMinor = od == null ? null : fxToMinor(od, currency);

    return { currency, balanceMinor, availableMinor, overdraftMinor };
}

export interface FxBankAccountInput {
    id: string;
    nickname?: string | null;
    holder_name?: string | null;
    currency?: string | null;
    class?: string | null;
    identification?: {
        sort_code?: string | null;
        account_number?: string | null;
        pan?: string | null;
    } | null;
}

// Display name + masked identifiers for a bank_accounts row. Only the last 4 of
// the account number / PAN and last 2 of the sort code are ever stored.
export function describeFinexerAccount(a: FxBankAccountInput): {
    accountName: string;
    last4: string | null;
    sortCodeLast2: string | null;
} {
    const name = [a.nickname, a.holder_name]
        .map((v) => (typeof v === 'string' ? v.trim() : ''))
        .find((v) => v !== '');
    const digitsOnly = (v: string | null | undefined) => (v ?? '').replace(/\D/g, '');
    const acct = digitsOnly(a.identification?.account_number) || digitsOnly(a.identification?.pan);
    const sort = digitsOnly(a.identification?.sort_code);
    return {
        accountName: name ?? 'Account',
        last4: acct.length >= 4 ? acct.slice(-4) : null,
        sortCodeLast2: sort.length >= 2 ? sort.slice(-2) : null,
    };
}

export interface FxTxnInput {
    id: string;
    timestamp?: string | number | null;
    amount: number | string;
    currency?: string | null;
    type?: string | null; // 'debit' | 'credit'
    description?: string | null;
    reference?: string | null;
    merchant?: string | null;
    status?: string | null; // 'booked' | 'pending'
    metadata?: Record<string, unknown> | null;
}

// Row shape written to `transactions` — identical to EbTransactionRow so both
// providers land the same columns.
export interface FxTransactionRow {
    user_id: string;
    bank_account_id: string;
    external_id: string;
    amount: number; // signed MAJOR units: expense negative, income positive
    type: 'income' | 'expense';
    currency_code: string;
    merchant: string;
    description: string | null;
    category: string | null;
    created_at: string;
    is_verified: boolean;
}

export function deriveFinexerExternalId(txn: Pick<FxTxnInput, 'id'>): string {
    return `fx_${txn.id}`;
}

function clean(v: unknown): string {
    return typeof v === 'string' ? v.trim() : '';
}

// merchant is NOT NULL in the DB. Precedence: Finexer's normalised merchant →
// the bank-supplied counterparty (metadata.party_name) → description →
// 'Bank transaction'.
export function finexerMerchant(txn: FxTxnInput): string {
    return clean(txn.merchant)
        || clean(txn.metadata?.party_name)
        || clean(txn.description)
        || 'Bank transaction';
}

export function finexerDescription(txn: FxTxnInput): string | null {
    const d = clean(txn.description);
    return d === '' ? null : d;
}

// ISO string (documented) or unix time (seconds or ms), defensively — a format
// surprise must not silently drop every transaction or date a consent to 1970.
export function fxToIso(ts: string | number | null | undefined): string | null {
    if (ts == null || ts === '') return null;
    let t: number;
    if (typeof ts === 'number') {
        if (!Number.isFinite(ts) || ts <= 0) return null;
        t = ts < 1e12 ? ts * 1000 : ts;
    } else if (typeof ts === 'string') {
        const trimmed = ts.trim();
        t = /^\d{9,13}$/.test(trimmed)
            ? (Number(trimmed) < 1e12 ? Number(trimmed) * 1000 : Number(trimmed))
            : new Date(trimmed).getTime();
    } else {
        return null;
    }
    return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

// Map one Finexer transaction to a `transactions` row, or null when it must be
// skipped: not booked (pending ids change on settlement), no usable timestamp,
// unparseable amount, or a zero amount.
//
// Internal-transfer parity with ebTransactionImport / truelayer-cron-sync: a
// counterparty that matches one of the user's own account names gets category
// 'Manual Stash' so it drops out of spend totals and the review queue.
export function mapFinexerTransactionToRow(args: {
    userId: string;
    bankAccountId: string;
    txn: FxTxnInput;
    ownAccountNames: string[];
}): FxTransactionRow | null {
    const { userId, bankAccountId, txn, ownAccountNames } = args;
    if (!txn || typeof txn.id !== 'string' || txn.id.trim() === '') return null;
    if ((txn.status ?? 'booked').toLowerCase() !== 'booked') return null;

    const createdAt = fxToIso(txn.timestamp);
    if (!createdAt) return null;

    const currency = fxCurrency(txn.currency);
    const minor = fxToMinor(txn.amount, currency);
    if (minor == null || minor === 0) return null;

    // `type` is authoritative for the sign; fall back to the amount's own sign
    // if Finexer ever omits it.
    const kind = (txn.type ?? '').toLowerCase();
    const isDebit = kind === 'debit' ? true : kind === 'credit' ? false : minor < 0;
    const exp = MINOR_EXPONENT[currency] ?? 2;
    const major = Math.abs(minor) / Math.pow(10, exp);

    const merchant = finexerMerchant(txn);
    const description = finexerDescription(txn);

    const ownNamesLower = new Set(
        ownAccountNames
            .filter((n): n is string => typeof n === 'string' && n.trim() !== '')
            .map((n) => n.trim().toLowerCase()),
    );
    const isInternal = ownNamesLower.has(merchant.trim().toLowerCase());
    const category = isInternal
        ? 'Manual Stash'
        : inferMerchantCategory(`${merchant} ${description ?? ''}`.trim());

    return {
        user_id: userId,
        bank_account_id: bankAccountId,
        external_id: deriveFinexerExternalId(txn),
        amount: isDebit ? -major : major,
        type: isDebit ? 'expense' : 'income',
        currency_code: currency,
        merchant,
        description,
        category,
        created_at: createdAt,
        is_verified: true,
    };
}
