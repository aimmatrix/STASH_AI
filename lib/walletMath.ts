// lib/walletMath.ts
//
// Pure wallet derivation — NO supabase import, so pure libraries
// (lib/safeToSpend.ts) and their tests can use the rule without dragging the
// client (and its native storage adapters) into module scope. lib/wallet.ts
// re-exports this, so `import { manualWalletFromProfile } from './wallet'`
// keeps working everywhere.

/**
 * Pure: derive the wallet balance from an already-fetched profile row.
 *
 * manual_wallet_balance is the source of truth whenever it has been set
 * (including explicitly 0). Only fall back to legacy wallet_balance when
 * manual_wallet_balance is NULL (user hasn't migrated yet).
 *
 * THE single rule for wallet derivation — use this everywhere instead of
 * re-deriving inline, so the dashboard and the Atlas context builders never
 * disagree (some previously treated an explicit 0 as "fall back to legacy").
 *
 * The value is SPENDABLE cash: pot/goal transfers already removed stashed
 * money via the transfer RPCs, so consumers must never subtract pot totals
 * from it again (see lib/safeToSpend.ts, 2026-07 audit F4).
 */
export function manualWalletFromProfile(
    profile:
        | { manual_wallet_balance?: number | string | null; wallet_balance?: number | string | null }
        | null
        | undefined,
): number {
    const rawManual = profile?.manual_wallet_balance;
    if (rawManual !== null && rawManual !== undefined) {
        const manual = Number(rawManual);
        if (!isNaN(manual)) return manual;
    }
    return Number(profile?.wallet_balance) || 0;
}
