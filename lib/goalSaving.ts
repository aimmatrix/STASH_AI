// lib/goalSaving.ts
//
// The ONE place a personal-goal saving is recorded. The goals-list "+", the Home
// top-goal "+", the goal screen and (later) a reminder tap all open the same
// review sheet (components/AddSavingsBottomSheet), and the sheet, useGoals.addSavings
// and the goal screen all call recordPersonalGoalSaving below, so every entry
// point gets the same checks, the same idempotency and the same after-effects.
//
// Stash tracks savings; it never moves bank money. Recording a saving adds to the
// goal's saved total and lowers the tracked Stash balance by the amount typed,
// atomically, in public.record_personal_goal_saving (one transaction keyed by a
// request id). Shared goals keep their own RPC (record_shared_goal_contribution /
// add_shared_goal_contribution) and are NOT routed through here: a shared goal
// returns `refused: shared_goal` so a caller can send it to the shared flow.
//
// Not a contribution: the starting balance entered when a goal is created is
// written to goals.current_amount by app/(tabs)/goals/new.tsx and has no
// goal_contributions row, no wallet debit and no request id. Nothing here touches
// it, and the wallet is only ever debited by the RPC (never twice).
//
// Result contract (never throws):
//   ok        the RPC confirmed (or replayed) the contribution
//   refused   nothing was recorded; `reason` says the one thing to fix
//   uncertain the response was lost (network error, timeout): the contribution
//             may or may not have landed. The caller keeps the draft AND its
//             request id (SavingDraftKeeper does) and retries with the same id,
//             so a retry can never record the money twice.

import { formatMoney, formatMoneyAnyCurrency, roundMoney, type CurrencyCode } from '../constants/Currencies';
import { accessRefusalSource } from './access/accessGateRegistry';
import { Analytics } from './analytics';
import { convertAmount } from './exchangeRates';
import { coachActivityFrom, lastDueKey, type CoachActivity } from './goalCoach/coach';
import { localDayKey, storedDateToKey, toMajor, toMinor } from './goalCoach/schedule';
import type { GoalPlan } from './goalCoach/types';
import { emitGoalsChanged } from './goals';
import { fetchGoalPlan, newRequestId } from './goalPlans';
import { fillTokens, translateUiString } from './i18n/translationStore';
import { scheduleGoalReachedNotification } from './notificationService';
import { emitDashboardInvalidate } from './offlineEvents';
import { getSessionUser } from './sessionUser';
import { supabase } from './supabase';
import { USER_FACING_MESSAGES } from './userFacingError';
import { manualWalletFromProfile } from './walletMath';
import { dayNumberFromKey } from '../utils/calendarDays';

// ── Result contract ──────────────────────────────────────────────────────────

export type SavingRefusal =
    | 'access'
    | 'insufficient_balance'
    | 'goal_complete'
    | 'goal_archived'
    | 'goal_not_found'
    | 'shared_goal'
    | 'invalid_amount'
    | 'rate_unavailable'
    | 'currency_changed'
    | 'stale_total'
    | 'not_signed_in'
    | 'unavailable';

export interface SavingRecorded {
    goalId: string;
    goalName: string;
    goalEmoji: string;
    /** What landed in the goal, in the goal's currency (major units). */
    recordedAmount: number;
    /** The amount typed, in the wallet currency (what left the tracked balance). */
    sourceAmount: number;
    sourceCurrency: string;
    goalCurrency: string;
    /** Saved total BEFORE and AFTER, goal currency. */
    previousTotal: number;
    newTotal: number;
    targetAmount: number;
    contributionId?: string;
    /** A replay of a request that had already landed (a retry after a lost response). */
    duplicate: boolean;
    /** This contribution carried the goal across its target. */
    goalReached: boolean;
}

export type SavingResult =
    | ({ status: 'ok' } & SavingRecorded)
    | { status: 'refused'; reason: SavingRefusal; message: string; freshTotal?: number }
    | { status: 'uncertain'; message: string };

const t = translateUiString;

const refused = (reason: SavingRefusal, message: string, extra: { freshTotal?: number } = {}): SavingResult =>
    ({ status: 'refused', reason, message: t(message), ...extra });

/** Said once, plainly, when the answer was lost. The same request id makes the retry safe. */
export const UNCERTAIN_SAVING_MESSAGE =
    "We couldn't confirm this was recorded. Check your connection and tap Record savings again. It won't be recorded twice.";

// ── Draft: one request id per review, reused on retry ───────────────────────

/** Everything one write sends, kept whole so a retry repeats exactly what was first sent. */
export interface SavingAttempt {
    goalId: string;
    requestId: string;
    goalName: string;
    goalEmoji: string;
    goalAmount: number;
    sourceAmount: number;
    sourceCurrency: string;
    goalCurrency: string;
    exchangeRate: number;
    previousTotal: number;
    targetAmount: number;
}

export interface SavingDraftKeeper {
    /**
     * The request id for this attempt: minted on first use, the same while the goal
     * and amount stay the same, and a new one for a different amount (one id can
     * only ever mean one amount, because the server replays by id alone).
     */
    idFor(goalId: string, amount: number): string;
    /** The attempt whose answer was lost, if any. It must be resolved before anything else is sent. */
    pending(goalId: string): SavingAttempt | null;
    /** Remember an attempt whose answer was lost: it may have landed. */
    hold(attempt: SavingAttempt): void;
    /** Feed every result back: a confirmed saving ends the draft (the next one gets a new id). */
    settle(result: SavingResult): void;
    /** Start over (the review was opened again, or the server answered a held attempt). */
    reset(): void;
    /** The id currently held, if any (tests, diagnostics). */
    peek(): string | null;
}

export function createSavingDraftKeeper(mint: () => string = newRequestId): SavingDraftKeeper {
    let current: { goalId: string; amount: number; id: string } | null = null;
    let held: SavingAttempt | null = null;
    return {
        idFor(goalId, amount) {
            if (!current || current.goalId !== goalId || current.amount !== amount) {
                current = { goalId, amount, id: mint() };
            }
            return current.id;
        },
        pending(goalId) {
            return held && held.goalId === goalId ? held : null;
        },
        hold(attempt) { held = attempt; },
        settle(result) {
            // refused: nothing was written, so keeping the id is harmless and keeps a
            // double tap idempotent. ok: the draft is done.
            if (result.status === 'ok') { current = null; held = null; }
        },
        reset() { current = null; held = null; },
        peek() { return held?.requestId ?? current?.id ?? null; },
    };
}

// ── Pure helpers ─────────────────────────────────────────────────────────────

/** True when a contribution carried the goal from under its target to at or over it. */
export function crossedTarget(previousTotal: number, newTotal: number, targetAmount: number): boolean {
    return targetAmount > 0 && previousTotal < targetAmount && newTotal >= targetAmount;
}

export function amountBucket(amount: number): string {
    if (amount < 10) return 'under_10';
    if (amount < 50) return '10_49';
    if (amount < 100) return '50_99';
    if (amount < 500) return '100_499';
    return '500_plus';
}

/**
 * Definite server refusals carry a Postgres / PostgREST code, and the whole call
 * rolled back. A missing code (network failure, dropped connection, gateway text)
 * says nothing about whether the write landed.
 */
export function isDefiniteRpcError(error: { code?: string | null } | null | undefined): boolean {
    if (!error) return false;
    return /^(PGRST\d+|[0-9A-Z]{5})$/.test(String(error.code ?? ''));
}

/** Map the RPC's own `error` strings to a refusal. */
function refusalFromRpc(error: string | undefined, message: string | undefined): SavingResult {
    switch (error) {
        case 'not_authenticated': return refused('not_signed_in', 'Please sign in again.');
        case 'goal_not_found': return refused('goal_not_found', "We couldn't find that goal.");
        case 'goal_archived': return refused('goal_archived', 'This goal is archived.');
        case 'goal_complete': return refused('goal_complete', 'This goal has already reached its target.');
        case 'currency_mismatch': return refused('currency_changed', 'Your currency changed. Please review the amount again.');
        case 'invalid_amount': return refused('invalid_amount', 'Please enter a valid amount.');
        default: return refused('unavailable', message || 'Please try again.');
    }
}

const RPC_TIMEOUT_MS = 20_000;

class RpcTimeout extends Error {}

function withTimeout<T>(p: PromiseLike<T>, ms: number): Promise<T> {
    return new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => reject(new RpcTimeout('timeout')), ms);
        Promise.resolve(p).then(
            (v) => { clearTimeout(timer); resolve(v); },
            (e) => { clearTimeout(timer); reject(e); },
        );
    });
}

// ── After-effects (every caller, once, on ok) ───────────────────────────────

type SavedListener = (event: SavingRecorded) => void;
const savedListeners = new Set<SavedListener>();

/**
 * Subscribe to confirmed savings from ANY entry point. The goal screen uses this
 * to move its coach into the "just recorded" state, whichever sheet recorded it.
 */
export function subscribeGoalSaved(listener: SavedListener): () => void {
    savedListeners.add(listener);
    return () => { savedListeners.delete(listener); };
}

function runAfterEffects(event: SavingRecorded, analytics: { source: 'quick_add' | 'custom' | 'detail'; priority?: string }): void {
    // The home ring, balance and safe-to-spend move from this; realtime alone is not guaranteed.
    emitDashboardInvalidate('goal-savings');
    // Every mounted goals store (list, Home, Chat tab) and the goal screen refetch.
    emitGoalsChanged({ reason: 'contribution_changed', goalId: event.goalId });
    if (!event.duplicate) {
        Analytics.goalSavingsAdded({
            is_shared: false,
            source: analytics.source,
            amount_bucket: amountBucket(event.sourceAmount),
            priority: analytics.priority,
        });
    }
    if (event.goalReached) {
        scheduleGoalReachedNotification(event.goalName, event.goalEmoji || '🎯', event.goalId).catch(() => {});
    }
    for (const listener of Array.from(savedListeners)) {
        try { listener(event); } catch (e) { console.warn('[goal-saving] listener failed', e); }
    }
}

// ── Recording ────────────────────────────────────────────────────────────────

export interface RecordSavingInput {
    goalId: string;
    /** Typed in the WALLET (profile) currency, major units. */
    amount: number;
    keeper: SavingDraftKeeper;
    /** The saved total the review showed; a different current total asks the person to look again. */
    expectedTotal?: number | null;
    analytics?: { source: 'quick_add' | 'custom' | 'detail'; priority?: string };
}

export async function recordPersonalGoalSaving(input: RecordSavingInput): Promise<SavingResult> {
    const result = await recordOnce(input);
    input.keeper.settle(result);
    if (result.status === 'ok') {
        runAfterEffects(result, input.analytics ?? { source: 'quick_add' });
    } else {
        Analytics.goalSavingNotRecorded({ status: result.status, cause: result.status === 'refused' ? result.reason : 'no_answer' });
    }
    return result;
}

async function recordOnce(input: RecordSavingInput): Promise<SavingResult> {
    const { goalId, amount } = input;
    // An attempt whose answer was lost comes first, and is repeated exactly as sent. The
    // checks below would read the goal and balance it may already have changed, refuse,
    // and let a different amount go out under the id the server replays.
    const held = goalId ? input.keeper.pending(goalId) : null;
    if (held) return sendAttempt(held, input.keeper);

    if (!goalId || !Number.isFinite(amount) || amount <= 0) {
        return refused('invalid_amount', 'Please enter a valid amount.');
    }

    // Free Pro (the 14-day pilot): a contribution is new work, refused before anything is read or written.
    const accessRefusal = accessRefusalSource('coreWrite');
    if (accessRefusal) return refused('access', accessRefusal);

    try {
        const user = await getSessionUser();
        if (!user) return refused('not_signed_in', 'Please sign in again.');

        const [goalRes, profileRes] = await Promise.all([
            supabase
                .from('goals')
                .select('id, user_id, name, emoji, current_amount, target_amount, currency_code, is_shared, archived_at')
                .eq('id', goalId)
                .maybeSingle(),
            supabase
                .from('profiles')
                .select('currency_code, manual_wallet_balance, wallet_balance')
                .eq('id', user.id)
                .maybeSingle(),
        ]);
        const goal = goalRes.data as null | {
            id: string; user_id: string; name: string | null; emoji: string | null;
            current_amount: number | string | null; target_amount: number | string | null;
            currency_code: string | null; is_shared: boolean | null; archived_at: string | null;
        };
        const profile = profileRes.data as null | { currency_code?: string | null; manual_wallet_balance?: number | string | null; wallet_balance?: number | string | null };
        // Nothing has been written yet, so a failed read is a plain "try again", not an uncertain save.
        if (goalRes.error || profileRes.error || !profile) return refused('unavailable', 'Please try again.');
        if (!goal) return refused('goal_not_found', "We couldn't find that goal.");
        if (goal.is_shared) return refused('shared_goal', 'This is a shared goal.');
        if (goal.user_id !== user.id) return refused('goal_not_found', 'You do not have access to add savings to that goal.');
        if (goal.archived_at) return refused('goal_archived', 'This goal is archived.');

        // Same rule as the RPC: a blank profile currency reads as GBP; a blank goal currency as the profile's.
        const sourceCurrency = (profile.currency_code || 'GBP').toUpperCase();
        const goalCurrency = (goal.currency_code || sourceCurrency).toUpperCase();
        const previousTotal = Number(goal.current_amount) || 0;
        const targetAmount = Number(goal.target_amount) || 0;
        if (targetAmount > 0 && previousTotal >= targetAmount) {
            return refused('goal_complete', 'This goal has already reached its target.');
        }
        if (input.expectedTotal != null && Math.abs(previousTotal - input.expectedTotal) > 0.0005) {
            return refused(
                'stale_total',
                fillTokens(t('This goal now has {amount} saved. Check the amount and tap again.'), {
                    '{amount}': formatMoneyAnyCurrency(previousTotal, goalCurrency),
                }),
                { freshTotal: previousTotal },
            );
        }

        const sourceAmount = roundMoney(amount, sourceCurrency);
        if (sourceAmount <= 0) return refused('invalid_amount', 'Please enter a valid amount.');

        // The balance guard every entry point now shares. An unreadable balance does not block.
        const balance = manualWalletFromProfile(profile);
        if (Number.isFinite(balance) && sourceAmount > balance) {
            return refused(
                'insufficient_balance',
                fillTokens(t('You only have {balance} in your Stash balance. Enter a smaller amount.'), {
                    '{balance}': formatMoney(Math.max(0, balance), sourceCurrency as CurrencyCode),
                }),
            );
        }

        let goalAmount = sourceAmount;
        let exchangeRate = 1;
        if (goalCurrency !== sourceCurrency) {
            const converted = await convertAmount(sourceAmount, sourceCurrency, goalCurrency);
            if (!converted) return refused('rate_unavailable', 'Couldn’t get today’s exchange rate. Try again in a moment.');
            goalAmount = roundMoney(converted.converted, goalCurrency);
            exchangeRate = converted.rate;
        }
        if (goalAmount <= 0) {
            return refused('invalid_amount', 'After conversion the amount rounded to zero. Try a larger amount.');
        }

        return await sendAttempt({
            goalId,
            requestId: input.keeper.idFor(goalId, sourceAmount),
            goalName: goal.name || 'Goal',
            goalEmoji: goal.emoji || '🎯',
            goalAmount,
            sourceAmount,
            sourceCurrency,
            goalCurrency,
            exchangeRate,
            previousTotal,
            targetAmount,
        }, input.keeper);
    } catch (error) {
        // Before the RPC was sent (reads, conversion): nothing could have been recorded.
        console.error('[goal-saving] failed before recording', error);
        return refused('unavailable', 'Please try again.');
    }
}

/** The one write. Never throws: a lost answer is held on the keeper for the retry. */
async function sendAttempt(attempt: SavingAttempt, keeper: SavingDraftKeeper): Promise<SavingResult> {
    const { goalId, goalAmount, sourceAmount, sourceCurrency, goalCurrency, previousTotal, targetAmount } = attempt;
    const lost = (): SavingResult => {
        keeper.hold(attempt);
        return { status: 'uncertain', message: t(UNCERTAIN_SAVING_MESSAGE) };
    };

    let rec: Record<string, unknown> | null;
    let recError: { code?: string | null; message?: string } | null;
    try {
        const res = await withTimeout(
            supabase.rpc('record_personal_goal_saving', {
                p_goal_id: goalId,
                p_goal_amount: goalAmount,
                p_source_amount: sourceAmount,
                p_source_currency: sourceCurrency,
                p_exchange_rate: attempt.exchangeRate,
                p_request_id: attempt.requestId,
            }),
            RPC_TIMEOUT_MS,
        );
        rec = (res.data ?? null) as Record<string, unknown> | null;
        recError = res.error ?? null;
    } catch {
        // Thrown fetch or our own timeout: the write may have landed.
        return lost();
    }

    if (recError && !isDefiniteRpcError(recError)) return lost();
    // The server answered, so this attempt is resolved either way.
    if (recError) {
        keeper.reset();
        console.error('[goal-saving] record_personal_goal_saving', recError);
        if (recError.code === '42501') return refused('access', 'Stash could not record that right now. Nothing was changed.');
        // The access pilot's database refusal, when the app had not refused it first.
        if (recError.code === 'PT402') return refused('access', USER_FACING_MESSAGES.accessRequired);
        return refused('unavailable', 'Please try again.');
    }
    if (!rec?.success) {
        keeper.reset();
        console.error('[goal-saving] record_personal_goal_saving refused', rec);
        // The balance moved since the app read it (another device, a stale screen).
        if (rec?.error === 'insufficient_balance') {
            return refused(
                'insufficient_balance',
                fillTokens(t('You only have {balance} in your Stash balance. Enter a smaller amount.'), {
                    '{balance}': formatMoney(Math.max(0, Number(rec.available) || 0), sourceCurrency as CurrencyCode),
                }),
            );
        }
        return refusalFromRpc(rec?.error as string | undefined, rec?.message as string | undefined);
    }

    const recorded = Number(rec.recorded_amount) || goalAmount;
    const newTotal = Number(rec.new_total);
    const total = Number.isFinite(newTotal) && newTotal > 0 ? newTotal : roundMoney(previousTotal + recorded, goalCurrency);
    // Derived from the confirmed total, so a replay and a first write answer the same way.
    const before = roundMoney(total - recorded, goalCurrency);
    return {
        status: 'ok',
        goalId,
        goalName: attempt.goalName,
        goalEmoji: attempt.goalEmoji,
        recordedAmount: recorded,
        sourceAmount,
        sourceCurrency,
        goalCurrency,
        previousTotal: before,
        newTotal: total,
        targetAmount,
        contributionId: typeof rec.contribution_id === 'string' ? rec.contribution_id : undefined,
        duplicate: !!rec.duplicate,
        goalReached: crossedTarget(before, total, targetAmount),
    };
}

// ── Review prefill: what is still due this period ────────────────────────────

export interface SavingSuggestionInput {
    plan: GoalPlan | null;
    goal: { target_amount: number; current_amount: number; currency: string };
    /** The viewer's own contributions net of withdrawals; null = unreadable. */
    activity: CoachActivity[] | null;
    /** The LOCAL calendar day, 'YYYY-MM-DD'. */
    todayKey: string;
}

export interface SavingSuggestion {
    /** The plan's amount for one contribution, capped at what is left. Null with no plan or a finished goal. */
    planAmount: number | null;
    /** Still due this plan period (plan amount minus what was recorded in it), capped at what is left. 0 = nothing to suggest. */
    dueAmount: number;
}

const NO_SUGGESTION: SavingSuggestion = { planAmount: null, dueAmount: 0 };

function recordedSince(activity: CoachActivity[], sinceKey: string): number {
    const since = dayNumberFromKey(sinceKey);
    if (since === null) return 0;
    let total = 0;
    for (const a of activity) {
        const key = storedDateToKey(a.created_at);
        const n = key ? dayNumberFromKey(key) : null;
        if (n !== null && n >= since) total += Number(a.amount) || 0;
    }
    return total;
}

/**
 * The amount to prefill. Pure; amounts are goal currency, major units.
 *   - no plan, or a goal that is already complete: nothing (never a positive
 *     suggestion on a finished goal);
 *   - a dated plan: its amount, less what was recorded since the current period
 *     began (the latest scheduled date on or before today, or the day the plan
 *     was accepted when none has come yet);
 *   - "when money comes in" (no dates): its amount, less what was recorded today;
 *   - always capped at what the goal still needs.
 */
export function suggestSavingAmount(input: SavingSuggestionInput): SavingSuggestion {
    const { plan, goal, activity, todayKey } = input;
    const cur = goal.currency;
    const targetMinor = toMinor(goal.target_amount, cur);
    const remainingMinor = Math.max(0, targetMinor - toMinor(goal.current_amount, cur));
    if (!plan || targetMinor <= 0 || remainingMinor <= 0) return NO_SUGGESTION;

    const planMinor = toMinor(plan.amount, cur);
    if (planMinor <= 0) return NO_SUGGESTION;

    const periodStart = plan.cadence === 'when_paid'
        ? todayKey
        : lastDueKey(plan, todayKey) ?? storedDateToKey(plan.acceptedAt) ?? todayKey;
    const paidMinor = activity ? toMinor(recordedSince(activity, periodStart), cur) : 0;
    const dueMinor = Math.max(0, Math.min(planMinor - paidMinor, remainingMinor));
    return { planAmount: toMajor(Math.min(planMinor, remainingMinor), cur), dueAmount: toMajor(dueMinor, cur) };
}

export interface SavingContext {
    /** Fresh saved total from the database, goal currency; null when unreadable. */
    currentAmount: number | null;
    suggestion: SavingSuggestion;
}

/**
 * Everything the review sheet needs when it opens: the freshest saved total,
 * the viewer's active plan and their contributions. Failures degrade to "no
 * suggestion"; the person can still type an amount.
 */
export async function loadSavingContext(
    userId: string,
    goal: { id: string; target_amount: number; current_amount: number; currency_code?: string | null },
    fallbackCurrency: string,
    todayKey: string = localDayKey(new Date()),
): Promise<SavingContext> {
    const currency = goal.currency_code || fallbackCurrency;
    try {
        const [planRead, contribRes, goalRes] = await Promise.all([
            fetchGoalPlan(userId, goal.id),
            supabase
                .from('goal_contributions')
                .select('id, amount, withdrawn_amount, fully_withdrawn_at, created_at')
                .eq('goal_id', goal.id)
                .eq('contributor_id', userId),
            supabase.from('goals').select('current_amount').eq('id', goal.id).maybeSingle(),
        ]);
        const fresh = goalRes.data ? Number((goalRes.data as { current_amount: number | string | null }).current_amount) : NaN;
        const currentAmount = Number.isFinite(fresh) ? fresh : null;
        const plan = planRead.status === 'ok' ? planRead.plan : null;
        const activity = contribRes.error
            ? null
            : coachActivityFrom((contribRes.data ?? []) as Parameters<typeof coachActivityFrom>[0]);
        return {
            currentAmount,
            suggestion: suggestSavingAmount({
                plan,
                goal: { target_amount: goal.target_amount, current_amount: currentAmount ?? goal.current_amount, currency },
                activity,
                todayKey,
            }),
        };
    } catch {
        return { currentAmount: null, suggestion: NO_SUGGESTION };
    }
}

// ── Quick chips ──────────────────────────────────────────────────────────────

/**
 * Round-number steps per currency, roughly what £10 / £25 / £50 feel like in
 * each (so ₦ and ر.ع. are not stuck with 10 / 25 / 50). Anything unlisted
 * falls back to 10 / 25 / 50.
 */
const CHIP_STEPS: Record<string, readonly [number, number, number]> = {
    GBP: [10, 25, 50],
    EUR: [10, 25, 50],
    USD: [10, 25, 50],
    CAD: [20, 50, 100],
    AUD: [20, 50, 100],
    AED: [50, 100, 250],
    OMR: [5, 10, 25],
    TRY: [500, 1000, 2500],
    EGP: [500, 1000, 2500],
    GMD: [500, 1000, 2500],
    NGN: [10000, 25000, 50000],
};

export const MAX_SAVING_CHIPS = 3;

export function chipStepsFor(currency: string): readonly number[] {
    return CHIP_STEPS[currency.toUpperCase()] ?? CHIP_STEPS.GBP;
}

/**
 * The amounts shown as one-tap chips, in the currency the field is typed in.
 *   - the first chip is the plan's amount, when there is one;
 *   - the others are the currency's steps, leaving out any that would overshoot
 *     what is left (when known, and in the same currency);
 *   - when nothing but the remainder fits, the remainder itself is offered.
 * A chip only fills the field. It never records.
 */
export function quickChipAmounts(input: {
    currency: string;
    /** Amount still needed, in `currency`; null/undefined when unknown (a different goal currency). */
    remaining?: number | null;
    /** The plan's amount, in `currency`. */
    planAmount?: number | null;
}): { amount: number; isPlan: boolean }[] {
    const { currency } = input;
    const remaining = input.remaining != null && Number.isFinite(input.remaining) ? input.remaining : null;
    if (remaining !== null && remaining <= 0) return [];
    const out: { amount: number; isPlan: boolean }[] = [];
    const seen = new Set<number>();
    const push = (amount: number, isPlan: boolean) => {
        const v = roundMoney(amount, currency);
        if (v <= 0 || seen.has(v) || out.length >= MAX_SAVING_CHIPS) return;
        seen.add(v);
        out.push({ amount: v, isPlan });
    };
    if (input.planAmount && input.planAmount > 0) {
        push(remaining !== null ? Math.min(input.planAmount, remaining) : input.planAmount, true);
    }
    const steps = chipStepsFor(currency).filter((s) => remaining === null || s < remaining);
    for (const s of steps) push(s, false);
    if (out.length === 0 && remaining !== null) push(remaining, false);
    return out;
}
