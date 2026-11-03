/**
 * The kept-aside amount: money the user keeps in their account, untouched, until
 * payday (docs/design/bills-reserve-buffer/BUILD-PLAN.md, step 2).
 *
 * ONE amount, two homes:
 *  - a weekly-plan account keeps it in weekly_plans.protected_amount (the sign-up
 *    question "Anything you want to keep aside?"), which lib/plan/planMath.ts
 *    computePlan takes off;
 *  - everyone else keeps it in profiles.kept_aside_amount
 *    (supabase/migrations/20261103120000_profiles_kept_aside_amount.sql), which
 *    lib/safeToSpend.ts takes off the cash side (`keptAside` input).
 * The editor writes whichever home the account uses, never both, so it is never
 * taken off twice.
 *
 * WHY A SEPARATE READ, never a column added to a profile select list: the app can
 * ship before the migration is applied, and one unknown column in the dashboard's
 * full profile select would push every user onto its degraded fallback (same rule
 * as lib/lastCreditedPayday.ts). ANY failure here reads as 0: the figure is exactly
 * what it was before this existed.
 */

import { roundMoney } from '../constants/Currencies';
import { parseMoneyInput } from './parseMoneyInput';

/** The slice of the supabase client the reader uses (lets tests inject a mock). */
export interface KeptAsideReaderClient {
    from: (table: string) => any;
}

/** Same type and rule as weekly_plans.protected_amount: numeric(14,2), ≥ 0. */
export const KEPT_ASIDE_MAX = 999_999_999_999.99;

/** A finite, non-negative amount rounded to the column's 2 decimals; anything else is 0. */
export function cleanKeptAside(value: unknown): number {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return Math.min(KEPT_ASIDE_MAX, Math.round(n * 100) / 100);
}

/** profiles.kept_aside_amount, or 0 when unset / unreadable. Never throws. */
export async function fetchKeptAside(client: KeptAsideReaderClient, userId: string): Promise<number> {
    try {
        const res = await client
            .from('profiles')
            .select('kept_aside_amount')
            .eq('id', userId)
            .maybeSingle();
        if (!res || res.error) return 0;
        return cleanKeptAside(res.data?.kept_aside_amount);
    } catch {
        return 0;
    }
}

export type KeptAsideParse = { ok: true; value: number } | { ok: false; error: 'blank' | 'not_a_number' | 'too_large' };

/** The editor's typed amount. 0 is allowed: it stops keeping money aside. */
export function parseKeptAside(raw: string, currency: string): KeptAsideParse {
    if (!raw.trim()) return { ok: false, error: 'blank' };
    const n = parseMoneyInput(raw, currency);
    if (!Number.isFinite(n) || n < 0) return { ok: false, error: 'not_a_number' };
    const value = roundMoney(n, currency);
    if (value > KEPT_ASIDE_MAX) return { ok: false, error: 'too_large' };
    return { ok: true, value };
}

/** One line in the user's words. */
export const KEPT_ASIDE_ERROR_COPY: Record<'blank' | 'not_a_number' | 'too_large', string> = {
    blank: 'Enter an amount, like 80. Enter 0 to keep nothing aside.',
    not_a_number: 'Enter the amount as a number, like 80',
    too_large: 'Enter a smaller amount',
};
