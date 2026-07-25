// lib/hourlyCheckin.ts
//
// Payday check-in for hourly-paid weekly/bi-weekly earners.
//
// Fixed-pay users get auto-credited on payday (lib/paydayTrigger.ts). Hourly
// users' pay varies with hours worked, so instead of crediting a guess the app
// raises a 3-second check-in sheet on payday: hours worked x hourly_rate ->
// one income transaction + wallet credit. Confirming (or skipping) advances
// the next_payday anchor with the same compare-and-swap discipline as
// paydayTrigger, so "anchor <= today" IS the pending state — no extra
// bookkeeping column.
//
// Pre-migration safety: the pay_basis / hourly_rate / typical_hours_per_week
// columns may not exist yet on prod. fetchPaydayProfile falls back to the
// legacy column list on 42703 and reports pay_basis 'fixed', so every caller
// (including paydayTrigger) behaves exactly as before until the migration
// lands.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { parseLocalDate, toAppPayFrequency, toDateString } from '../utils/paydayLogic';
import { schedulePaydayCheckinNotification } from './notificationService';
import { supabase } from './supabase';

export interface PaydayProfileRow {
    next_payday: string | null;
    monthly_income: number | null;
    income_amount: number | null;
    currency_symbol: string | null;
    last_income_processed_at: string | null;
    pay_day: number | null;
    working_days_only: boolean | null;
    pay_frequency: string | null;
    pay_basis: 'fixed' | 'hourly' | null;
    hourly_rate: number | null;
    typical_hours_per_week: number | null;
}

const LEGACY_COLS =
    'next_payday, monthly_income, income_amount, currency_symbol, last_income_processed_at, pay_day, working_days_only, pay_frequency';
const HOURLY_COLS = `${LEGACY_COLS}, pay_basis, hourly_rate, typical_hours_per_week`;

/** AsyncStorage key: last confirmed hours, used to prefill the next check-in. */
const LAST_HOURS_KEY = '@stashai:last_checkin_hours';

/** Runaway guard mirroring paydayTrigger: never credit more than this many
 *  missed cycles' worth of hours in one check-in. */
const MAX_CATCH_UP_CYCLES = 12;

/**
 * Fetch the payday-relevant profile columns, tolerating a prod schema that
 * predates the hourly-pay migration (20260721120000). On "column does not
 * exist" (42703) it retries with the legacy column list and stamps the hourly
 * fields as fixed/null, so the feature is silently dormant until the
 * migration is applied.
 */
/** Session cache: once the hourly columns are known to be missing (42703),
 *  skip straight to the legacy select instead of paying a failed round-trip
 *  on every unlock until the migration lands. */
let hourlyColumnsMissing = false;

export async function fetchPaydayProfile(
    userId: string,
): Promise<{ profile: PaydayProfileRow | null; error: { message: string } | null }> {
    if (!hourlyColumnsMissing) {
        const { data, error } = await supabase
            .from('profiles')
            .select(HOURLY_COLS)
            .eq('id', userId)
            .single();

        if (!error) return { profile: data as unknown as PaydayProfileRow, error: null };

        const missingColumn = error.code === '42703' || /column .* does not exist/i.test(error.message || '');
        if (!missingColumn) return { profile: null, error };
        hourlyColumnsMissing = true;
    }

    const { data: legacy, error: legacyError } = await supabase
        .from('profiles')
        .select(LEGACY_COLS)
        .eq('id', userId)
        .single();

    if (legacyError || !legacy) return { profile: null, error: legacyError };

    return {
        profile: {
            ...(legacy as unknown as Omit<PaydayProfileRow, 'pay_basis' | 'hourly_rate' | 'typical_hours_per_week'>),
            pay_basis: 'fixed',
            hourly_rate: null,
            typical_hours_per_week: null,
        },
        error: null,
    };
}

/** Hourly basis on a supported cadence — gates OFF the fixed auto-credit even
 *  if the rate is misconfigured (never auto-credit an estimate for someone who
 *  told us their pay varies). */
export function isHourlyBasis(profile: Pick<PaydayProfileRow, 'pay_basis' | 'pay_frequency'> | null | undefined): boolean {
    if (!profile || profile.pay_basis !== 'hourly') return false;
    const cadence = toAppPayFrequency(profile.pay_frequency);
    return cadence === 'weekly' || cadence === 'biweekly';
}

export interface HourlyCheckinPending {
    cadence: 'weekly' | 'biweekly';
    stepDays: 7 | 14;
    hourlyRate: number;
    currencySymbol: string;
    /** Prefill: last confirmed hours (AsyncStorage) wins at the call site;
     *  this is the profile-level fallback. */
    typicalHours: number | null;
    /** The most recent payday that came due (local midnight). */
    paydayDate: Date;
    /** How many paydays are being covered by this one check-in (capped). */
    missedCount: number;
    /** Anchor advanced past today — written on confirm/skip. */
    newNextPayday: Date;
    /** CAS predicate snapshot. */
    priorNextPayday: string;
    priorLastProcessed: string | null;
}

function derivePending(profile: PaydayProfileRow, now: Date): HourlyCheckinPending | null {
    if (!isHourlyBasis(profile)) return null;

    const rate = Number(profile.hourly_rate);
    if (!Number.isFinite(rate) || rate <= 0) return null;
    if (!profile.next_payday) return null;

    const cadence = toAppPayFrequency(profile.pay_frequency) as 'weekly' | 'biweekly';
    const stepDays = cadence === 'weekly' ? 7 : 14;

    // parseLocalDate, NOT new Date(): next_payday is a date-only string and
    // UTC parsing lands on the previous local day in UTC-negative timezones
    // (same bug class as paydayTrigger review M2).
    const anchor = parseLocalDate(String(profile.next_payday));
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    let cursor = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate());
    if (cursor > today) return null;

    // Idempotency day-guard (mirrors paydayTrigger's already-processed check):
    // a payday on or before the day of last_income_processed_at has already
    // been settled — by a check-in, a skip, or a fixed-pay auto-credit before
    // the user switched to hourly. Without this, a stale profile-tab save that
    // reverts next_payday would re-open an already-credited payday and a
    // second check-in would double-credit it (review P1).
    let lastProcessedDay: Date | null = null;
    if (profile.last_income_processed_at) {
        const lp = new Date(profile.last_income_processed_at);
        lastProcessedDay = new Date(lp.getFullYear(), lp.getMonth(), lp.getDate());
    }

    let missedCount = 0;
    let paydayDate: Date | null = null;
    // Fixed-step advance from the unshifted anchor (same rule as
    // utils/payCycle.ts) — the anchor must always land strictly in the future.
    // Only paydays strictly AFTER the last-processed day count as unpaid.
    while (cursor <= today) {
        if (!lastProcessedDay || cursor > lastProcessedDay) {
            if (missedCount < MAX_CATCH_UP_CYCLES) missedCount++;
            paydayDate = cursor;
        }
        cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + stepDays);
    }

    // Every due payday was already settled — nothing pending.
    if (missedCount === 0 || !paydayDate) return null;

    const typicalHours = Number(profile.typical_hours_per_week);

    return {
        cadence,
        stepDays,
        hourlyRate: rate,
        currencySymbol: profile.currency_symbol || '$',
        typicalHours: Number.isFinite(typicalHours) && typicalHours > 0 ? typicalHours : null,
        paydayDate,
        missedCount,
        newNextPayday: cursor,
        priorNextPayday: String(profile.next_payday),
        priorLastProcessed: profile.last_income_processed_at,
    };
}

/**
 * Is a payday check-in due right now? Null when the user isn't an hourly
 * earner, isn't configured, or the anchor is still in the future.
 * Display-only — submit/skip refetch and re-derive their own snapshot.
 */
export async function getPendingHourlyCheckin(now = new Date()): Promise<HourlyCheckinPending | null> {
    try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return null;

        const { profile } = await fetchPaydayProfile(user.id);
        if (!profile) return null;

        return derivePending(profile, now);
    } catch {
        return null;
    }
}

export type HourlyCheckinResult =
    | { status: 'success'; amount: number; currencySymbol: string; hours: number }
    | { status: 'skipped' }
    | { status: 'not_due' }
    | { status: 'already_processed' }
    | { status: 'invalid_hours'; message: string }
    | { status: 'error'; message: string };

/** Last confirmed hours, for prefilling the sheet. */
export async function getLastCheckinHours(): Promise<number | null> {
    try {
        const raw = await AsyncStorage.getItem(LAST_HOURS_KEY);
        const value = raw ? Number(raw) : NaN;
        return Number.isFinite(value) && value > 0 ? value : null;
    } catch {
        return null;
    }
}

/**
 * Advance the payday bookkeeping with a compare-and-swap predicated on the
 * pre-read next_payday / last_income_processed_at, exactly like paydayTrigger:
 * only the first concurrent run wins the UPDATE; the loser gets zero rows and
 * must abort with no credit. Returns 'claimed' | 'lost' | error message.
 */
async function claimCheckin(
    userId: string,
    pending: HourlyCheckinPending,
    now: Date,
): Promise<{ outcome: 'claimed' | 'lost'; message?: string }> {
    let claimQuery = supabase
        .from('profiles')
        .update({
            last_income_processed_at: now.toISOString(),
            // Local 'YYYY-MM-DD' via toDateString, never toISOString (audit F10).
            next_payday: toDateString(pending.newNextPayday),
        })
        .eq('id', userId)
        .eq('next_payday', pending.priorNextPayday);

    claimQuery = pending.priorLastProcessed
        ? claimQuery.eq('last_income_processed_at', pending.priorLastProcessed)
        : claimQuery.is('last_income_processed_at', null);

    const { data: claimedRows, error: claimError } = await claimQuery.select('id');
    if (claimError) return { outcome: 'lost', message: claimError.message };
    if (!claimedRows || claimedRows.length === 0) return { outcome: 'lost' };
    return { outcome: 'claimed' };
}

/** Restore the pre-claim bookkeeping so a later run can retry cleanly. */
async function releaseClaim(userId: string, pending: HourlyCheckinPending): Promise<void> {
    await supabase
        .from('profiles')
        .update({
            last_income_processed_at: pending.priorLastProcessed,
            next_payday: pending.priorNextPayday,
        })
        .eq('id', userId);
}

/**
 * Confirm the check-in: hours worked -> hours x rate credited to the wallet
 * as one income transaction, anchor advanced past today.
 *
 * `amountOverride` is the "my payslip says something else" escape hatch — tips,
 * overtime rates, deductions. When present it REPLACES hours x rate as the
 * credited amount; `hours` is still recorded on the transaction so the next
 * check-in can prefill from it. Capped at twice the straight-time ceiling so a
 * fat-fingered extra digit can't credit a fortune.
 *
 * Refetches the profile at submit time (the sheet may have been open a while /
 * another device may have acted) — the passed-in values are the only trusted
 * input from the UI.
 */
export async function submitHourlyCheckin(hours: number, amountOverride?: number): Promise<HourlyCheckinResult> {
    try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return { status: 'error', message: 'Not authenticated' };

        const { profile, error: profileError } = await fetchPaydayProfile(user.id);
        if (profileError || !profile) {
            return { status: 'error', message: profileError?.message || 'Profile not found' };
        }

        const now = new Date();
        const pending = derivePending(profile, now);
        if (!pending) return { status: 'not_due' };

        // Physical ceiling: 24h/day across every day this check-in covers.
        const maxHours = 24 * pending.stepDays * pending.missedCount;
        if (!Number.isFinite(hours) || hours <= 0) {
            return { status: 'invalid_hours', message: 'Enter the hours you worked' };
        }
        if (hours > maxHours) {
            return { status: 'invalid_hours', message: `That's more than ${maxHours} hours — double-check?` };
        }

        const straightPay = Math.round(hours * pending.hourlyRate * 100) / 100;
        let amount = straightPay;
        if (amountOverride != null) {
            const override = Math.round(amountOverride * 100) / 100;
            if (!Number.isFinite(override) || override <= 0) {
                return { status: 'invalid_hours', message: 'Enter the amount you were paid' };
            }
            // Generous ceiling (2x straight time on the physical max hours) —
            // room for tips/overtime, none for a stray extra digit.
            const maxAmount = Math.round(maxHours * pending.hourlyRate * 2 * 100) / 100;
            if (override > maxAmount) {
                return {
                    status: 'invalid_hours',
                    message: `That's more than ${pending.currencySymbol}${maxAmount.toFixed(2)} — double-check?`,
                };
            }
            amount = override;
        }
        if (!Number.isFinite(amount) || amount <= 0) {
            return { status: 'invalid_hours', message: 'Enter the hours you worked' };
        }

        // 1. Claim before crediting a penny (CAS — see claimCheckin).
        const claim = await claimCheckin(user.id, pending, now);
        if (claim.outcome === 'lost') {
            return claim.message
                ? { status: 'error', message: claim.message }
                : { status: 'already_processed' };
        }

        // 2. Credit the wallet with an atomic DELTA (never an absolute write).
        const { error: creditError } = await supabase.rpc('adjust_wallet_balance', {
            p_user_id: user.id,
            p_delta: amount,
        });

        if (creditError) {
            if (__DEV__) console.error('[HourlyCheckin] Wallet credit failed; releasing claim:', creditError);
            await releaseClaim(user.id, pending);
            return { status: 'error', message: creditError.message };
        }

        // 3. Record the income AFTER the balance is credited. `type` MUST be
        // set explicitly — the column defaults to 'expense' and the balance
        // trigger would otherwise subtract the pay.
        const catchUp = pending.missedCount > 1 ? ` (catch-up ${pending.missedCount} paydays)` : '';
        const adjusted = amount !== straightPay ? ' · adjusted' : '';
        const { error: txError } = await supabase.from('transactions').insert({
            user_id: user.id,
            amount,
            description: `Hourly Pay - Payday (${hours}h)${adjusted}${catchUp}`,
            merchant: 'Income',
            category: 'Income',
            type: 'income',
            is_one_off: false,
            created_at: pending.paydayDate.toISOString(),
        });

        if (txError) {
            if (__DEV__) console.error('[HourlyCheckin] Transaction insert failed; rolling back:', txError);
            // Reverse the credit AND release the claim — wallet and bookkeeping
            // return to their pre-run state so a later attempt can retry.
            await supabase.rpc('adjust_wallet_balance', { p_user_id: user.id, p_delta: -amount });
            await releaseClaim(user.id, pending);
            return { status: 'error', message: 'Failed to record income transaction' };
        }

        // 4. Remember the hours for next time's prefill; schedule the next
        // payday's check-in nudge. Both best-effort.
        AsyncStorage.setItem(LAST_HOURS_KEY, String(hours)).catch(() => {});
        schedulePaydayCheckinNotification(pending.newNextPayday, pending.cadence).catch(() => {});

        return { status: 'success', amount, currencySymbol: pending.currencySymbol, hours };
    } catch (err: any) {
        if (__DEV__) console.error('[HourlyCheckin] Unexpected error:', err);
        return { status: 'error', message: err?.message || 'Unknown error' };
    }
}

/**
 * "I wasn't paid" — advance the anchor with the same CAS, credit nothing.
 * Keeps the cycle math honest without forcing a fake entry.
 */
export async function skipHourlyCheckin(): Promise<HourlyCheckinResult> {
    try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return { status: 'error', message: 'Not authenticated' };

        const { profile, error: profileError } = await fetchPaydayProfile(user.id);
        if (profileError || !profile) {
            return { status: 'error', message: profileError?.message || 'Profile not found' };
        }

        const now = new Date();
        const pending = derivePending(profile, now);
        if (!pending) return { status: 'not_due' };

        const claim = await claimCheckin(user.id, pending, now);
        if (claim.outcome === 'lost') {
            return claim.message
                ? { status: 'error', message: claim.message }
                : { status: 'already_processed' };
        }

        schedulePaydayCheckinNotification(pending.newNextPayday, pending.cadence).catch(() => {});
        return { status: 'skipped' };
    } catch (err: any) {
        if (__DEV__) console.error('[HourlyCheckin] Unexpected error:', err);
        return { status: 'error', message: err?.message || 'Unknown error' };
    }
}

/** Exposed for unit tests. */
export const __internal = {
    derivePending,
    resetSchemaCache: () => { hourlyColumnsMissing = false; },
};
