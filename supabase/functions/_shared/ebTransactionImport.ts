// supabase/functions/_shared/ebTransactionImport.ts
//
// PURE mapping helpers that turn Enable Banking transactions into rows for the
// money-critical `transactions` table. This module has ZERO Deno.* references
// and imports only the equally pure merchantCategoryRules.ts, on purpose: it is
// unit-tested from the RN jest suite (see __tests__/ebTransactionImport.test.ts),
// which cannot load the Deno edge runtime. The sibling client
// (_shared/enableBankingClient.ts) reads Deno.env at module top, so it must NOT
// be imported here.
//
// Cross-references kept in sync by hand:
//   - MINOR_EXPONENT below mirrors enableBankingClient.ts (same map, same intent:
//     zero-decimal + three-decimal currencies must not silently 100x/1000x).
//   - guessEbCategory() reads the same keyword rules as the app
//     (merchantCategoryRules.ts), so there is no second copy to drift.
//   - mapEbTransactionToRow() mirrors truelayer-cron-sync's classifyInternalTransfer
//     internal-transfer semantics ('Manual Stash' for the user's own accounts).

import { inferMerchantCategory } from './merchantCategoryRules.ts';

// ─── Minimal input type (structurally compatible with EBTransaction) ────────
// Kept intentionally narrow so the pure module owns no Deno-side dependency.
// enableBankingClient.ts's EBTransaction is assignable to this shape.
export interface EbTxnInput {
    entry_reference?: string;
    transaction_amount: { currency: string; amount: string };
    credit_debit_indicator: 'CRDT' | 'DBIT';
    status: string; // BOOK | PDNG | …
    booking_date?: string;
    value_date?: string;
    creditor?: { name?: string } | null;
    debtor?: { name?: string } | null;
    remittance_information?: string[];
}

// Minor-unit exponents. MIRRORS enableBankingClient.ts MINOR_EXPONENT — keep in
// sync. Most currencies are 2dp; the zero-decimal (JPY, KRW, …) and
// three-decimal (BHD, KWD, …) ones would misscale if we assumed 2.
const MINOR_EXPONENT: Readonly<Record<string, number>> = {
    JPY: 0, KRW: 0, CLP: 0, ISK: 0, HUF: 0, VND: 0,
    BHD: 3, KWD: 3, OMR: 3, TND: 3,
};

// Signed MAJOR-unit amount. Parses the decimal string into integer minor units
// first (no float accumulation), then divides by 10^exp. DBIT → negative,
// CRDT → positive. Enable Banking amounts are UNSIGNED; the indicator carries
// the sign. Returns null when the string is not a clean number.
export function ebAmountMajor(
    amount: string,
    currency: string,
    indicator: 'CRDT' | 'DBIT',
): number | null {
    if (amount == null) return null;
    const raw = String(amount).trim();
    if (raw === '') return null;
    // Enable Banking amounts are unsigned strings, but tolerate a leading sign.
    const body = raw.replace(/^[+-]/, '');
    if (!/^\d+(\.\d+)?$/.test(body)) return null;

    const exp = MINOR_EXPONENT[(currency ?? '').toUpperCase()] ?? 2;
    const [intPart, fracRaw = ''] = body.split('.');
    const frac = (fracRaw + '0'.repeat(exp)).slice(0, exp);
    const digits = `${intPart}${frac}`.replace(/^0+(?=\d)/, '');
    const minor = Number(digits);
    if (!Number.isFinite(minor)) return null;

    const major = minor / Math.pow(10, exp);
    if (!Number.isFinite(major)) return null;
    return indicator === 'DBIT' ? -major : major;
}

// FNV-1a 32-bit hash → 8-char lowercase hex. Pure, synchronous, no deps. Used
// to derive a stable dedupe key when Enable Banking omits entry_reference.
function fnv1a32hex(input: string): string {
    let h = 0x811c9dc5;
    for (let i = 0; i < input.length; i++) {
        h ^= input.charCodeAt(i);
        // 32-bit FNV prime multiply via shifts to stay in 32-bit range.
        h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
    }
    return (h >>> 0).toString(16).padStart(8, '0');
}

// Stable dedupe key: `eb_${accountUid}_${entry_reference}` when a non-empty
// entry_reference exists; otherwise `eb_${accountUid}_h${fnv1a32hex(fields)}`
// over booking_date|value_date|amount|currency|indicator|creditor|debtor|remittance.
//
// ACCEPTED TRADEOFF: without entry_reference, two genuinely distinct but
// byte-identical transactions (same day, amount, counterparty, no remittance)
// hash to the same key and the second is dropped. Positional suffixes would
// break dedupe across syncs (page order isn't stable), so content-hash wins.
// Most ASPSPs do supply entry_reference.
export function deriveEbExternalId(accountUid: string, txn: EbTxnInput): string {
    const ref = typeof txn.entry_reference === 'string' ? txn.entry_reference.trim() : '';
    if (ref !== '') return `eb_${accountUid}_${ref}`;

    const fields = [
        txn.booking_date ?? '',
        txn.value_date ?? '',
        txn.transaction_amount?.amount ?? '',
        txn.transaction_amount?.currency ?? '',
        txn.credit_debit_indicator ?? '',
        txn.creditor?.name ?? '',
        txn.debtor?.name ?? '',
        (txn.remittance_information ?? []).join(' '),
    ].join('|');
    return `eb_${accountUid}_h${fnv1a32hex(fields)}`;
}

function firstRemittanceLine(txn: EbTxnInput): string | null {
    for (const line of txn.remittance_information ?? []) {
        if (typeof line === 'string' && line.trim() !== '') return line.trim();
    }
    return null;
}

// merchant is NOT NULL in the DB, so this never returns empty. Precedence:
//   DBIT → creditor (money went out, to the creditor)
//   CRDT → debtor   (money came in, from the debtor)
//   → first non-empty remittance line → 'Bank transaction'.
export function ebMerchant(txn: EbTxnInput): string {
    const counterparty = txn.credit_debit_indicator === 'DBIT'
        ? txn.creditor?.name
        : txn.debtor?.name;
    const name = typeof counterparty === 'string' ? counterparty.trim() : '';
    if (name !== '') return name;

    const remittance = firstRemittanceLine(txn);
    if (remittance) return remittance;

    return 'Bank transaction';
}

// remittance_information joined with a space; null when empty.
export function ebDescription(txn: EbTxnInput): string | null {
    const joined = (txn.remittance_information ?? [])
        .filter((l): l is string => typeof l === 'string' && l.trim() !== '')
        .join(' ')
        .trim();
    return joined === '' ? null : joined;
}

// Keyword → canonical category, shared with the app (merchantCategoryRules.ts).
// Returns null when nothing matches — the client AI enrichment and the DB
// apply_transaction_rules trigger handle the long tail.
export function guessEbCategory(merchant: string, description: string | null): string | null {
    return inferMerchantCategory(`${merchant ?? ''} ${description ?? ''}`.trim());
}

// ─── Row shape written to `transactions` ────────────────────────────────────
export interface EbTransactionRow {
    user_id: string;
    bank_account_id: string;
    external_id: string;
    amount: number; // signed MAJOR units
    type: 'income' | 'expense';
    currency_code: string;
    merchant: string;
    description: string | null;
    category: string | null;
    created_at: string; // ISO midnight-UTC of the booking/value date
    is_verified: boolean;
}

// Convert a YYYY-MM-DD (or ISO-ish) date to ISO midnight-UTC. Returns null when
// the date is missing/unparseable.
function toMidnightUtcIso(date: string | undefined): string | null {
    if (!date || typeof date !== 'string') return null;
    const trimmed = date.trim();
    if (trimmed === '') return null;
    // Take just the date part so we always land on midnight UTC regardless of
    // whether Enable Banking sent a bare date or a full timestamp.
    const datePart = trimmed.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return null;
    const iso = `${datePart}T00:00:00.000Z`;
    const t = new Date(iso).getTime();
    if (!Number.isFinite(t)) return null;
    return iso;
}

// Map one Enable Banking transaction to a transactions row, or null when it
// must be skipped:
//   - status !== 'BOOK': pending (PDNG) txns change identity when they book,
//     which would create duplicate rows. Only import booked transactions.
//   - no usable booking/value date, or unparseable amount.
//
// Internal-transfer parity with truelayer-cron-sync's classifyInternalTransfer:
// when the counterparty name case-insensitively matches one of the user's own
// account names, the row gets category 'Manual Stash' so it is excluded from
// spend totals + the review queue. type stays as mapped (mirrors TL exactly).
export function mapEbTransactionToRow(args: {
    userId: string;
    bankAccountId: string;
    accountUid: string;
    txn: EbTxnInput;
    ownAccountNames: string[];
}): EbTransactionRow | null {
    const { userId, bankAccountId, accountUid, txn, ownAccountNames } = args;

    if (txn.status !== 'BOOK') return null;

    const createdAt = toMidnightUtcIso(txn.booking_date ?? txn.value_date);
    if (!createdAt) return null;

    const currency = txn.transaction_amount?.currency;
    const amount = ebAmountMajor(
        txn.transaction_amount?.amount,
        currency,
        txn.credit_debit_indicator,
    );
    if (amount == null) return null;

    const merchant = ebMerchant(txn);
    const description = ebDescription(txn);

    // Internal transfer detection: match the counterparty against the user's
    // own account names (case-insensitive). Mirrors classifyInternalTransfer.
    const ownNamesLower = new Set(
        ownAccountNames
            .filter((n): n is string => typeof n === 'string' && n.trim() !== '')
            .map((n) => n.trim().toLowerCase()),
    );
    const counterpartyLower = merchant.trim().toLowerCase();
    const isInternal = ownNamesLower.has(counterpartyLower);

    const category = isInternal ? 'Manual Stash' : guessEbCategory(merchant, description);

    return {
        user_id: userId,
        bank_account_id: bankAccountId,
        external_id: deriveEbExternalId(accountUid, txn),
        amount,
        type: txn.credit_debit_indicator === 'DBIT' ? 'expense' : 'income',
        currency_code: currency,
        merchant,
        description,
        category,
        created_at: createdAt,
        is_verified: true,
    };
}
