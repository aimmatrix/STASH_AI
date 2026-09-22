/**
 * The currency a user's own transactions are written in: their wallet
 * currency, `profiles.currency_code`.
 *
 * `transactions.currency_code` defaults to 'GBP' and, until 2026-09-22, no
 * client insert set it — so every row from a non-GBP wallet (NGN is the
 * largest group) was tagged GBP, and the readers that honour the tag
 * (lib/spendingReview.ts for Atlas, app/money-plan.tsx) dropped those rows as
 * foreign currency. Every client insert now spreads `currencyCodeField(...)`
 * (guard: __tests__/transactionCurrencyGuard.test.ts), and a wallet-currency
 * change keeps the tag in step with the amount (context/CurrencyContext.tsx).
 *
 * CurrencyProvider remembers the wallet currency per user (as does the
 * onboarding plan save, which writes it), so an insert needs no extra round
 * trip. resolveWalletCurrency() reads the profile when nothing is remembered
 * yet — e.g. a first session that began signed out. When the currency still
 * can't be known the field is omitted rather than guessed.
 *
 * No import of lib/supabase here: callers pass their client, which keeps this
 * module loadable from the offline queue and from tests.
 */

/**
 * `transactions.currency_code`'s column default. Client inserts never set the
 * column before 2026-09-22, so this tag on a manual row is not evidence that
 * the money was pounds.
 */
export const LEGACY_TXN_CURRENCY_DEFAULT = 'GBP';

/** The profiles read resolveWalletCurrency() needs from a Supabase client. */
export interface ProfilesReader {
    from(table: 'profiles'): any;
}

const RESOLVE_TIMEOUT_MS = 3000;

let remembered: { userId: string; code: string } | null = null;

/** Upper-cased ISO-4217-shaped code, or null for anything else. */
export function normalizeCurrencyCode(code: unknown): string | null {
    if (typeof code !== 'string') return null;
    const c = code.trim().toUpperCase();
    return /^[A-Z]{3}$/.test(c) ? c : null;
}

export function rememberWalletCurrency(userId: string | null | undefined, code: unknown): void {
    const c = normalizeCurrencyCode(code);
    if (!userId || !c) return;
    remembered = { userId, code: c };
}

/** The remembered wallet currency for this user — never another user's. */
export function knownWalletCurrency(userId: string | null | undefined): string | null {
    return userId && remembered?.userId === userId ? remembered.code : null;
}

/**
 * The remembered wallet currency, else `profiles.currency_code`. Null when the
 * read fails or takes longer than 3s, so a slow network can't strand a save.
 */
export async function resolveWalletCurrency(
    client: ProfilesReader,
    userId: string | null | undefined,
): Promise<string | null> {
    if (!userId) return null;
    const known = knownWalletCurrency(userId);
    if (known) return known;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        const read = Promise.resolve(
            client.from('profiles').select('currency_code').eq('id', userId).maybeSingle(),
        );
        const timeout = new Promise<null>((resolve) => {
            timer = setTimeout(() => resolve(null), RESOLVE_TIMEOUT_MS);
        });
        const res = await Promise.race([read, timeout]);
        const code = res && !res.error ? normalizeCurrencyCode(res.data?.currency_code) : null;
        // A currency switch that landed while the read was in flight wins.
        if (code && !knownWalletCurrency(userId)) rememberWalletCurrency(userId, code);
        return knownWalletCurrency(userId) ?? code;
    } catch {
        return null;
    } finally {
        if (timer) clearTimeout(timer);
    }
}

/**
 * Spread into a transactions insert payload. Empty when the currency is
 * unknown, so the column default applies instead of a guess.
 */
export function currencyCodeField(code: string | null | undefined): { currency_code?: string } {
    const c = normalizeCurrencyCode(code);
    return c ? { currency_code: c } : {};
}

export interface CurrencyTaggedTxn {
    currency_code?: string | null;
    bank_account_id?: string | null;
    external_id?: string | null;
}

/**
 * Is this row's amount in the wallet currency `walletCode`? Decides which rows
 * a wallet-currency change re-denominates and re-tags.
 *
 *  - Rows on a linked (open-banking) account are in the provider's currency,
 *    which a wallet switch doesn't change: never.
 *  - Untagged rows, and rows tagged with the wallet currency: yes.
 *  - Rows carrying the legacy 'GBP' default: yes — except split-bill ledger
 *    rows (external_id `split:…`), which supabase/functions/_shared/
 *    splitLedgerPure.ts stamps with the bill or payer currency on purpose.
 *  - Any other tag was written deliberately: no.
 *
 * Known limit, kept until the backfill has run: a row that a failed switch
 * already moved TO GBP reads as legacy on the retry and converts again.
 */
export function isWalletCurrencyTxn(
    row: CurrencyTaggedTxn,
    walletCode: string,
    linkedAccountIds: ReadonlySet<string>,
): boolean {
    if (row.bank_account_id && linkedAccountIds.has(row.bank_account_id)) return false;
    const tag = normalizeCurrencyCode(row.currency_code);
    if (!tag || tag === normalizeCurrencyCode(walletCode)) return true;
    const isSplitLedger = typeof row.external_id === 'string' && row.external_id.startsWith('split:');
    return tag === LEGACY_TXN_CURRENCY_DEFAULT && !isSplitLedger;
}
