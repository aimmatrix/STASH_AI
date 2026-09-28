/**
 * Solon — impulse-purchase guard heuristic.
 *
 * Reactive mode: after a user-initiated outflow transaction is inserted,
 * call evaluateTransactionForSolon(transactionId) to apply 4 hard-coded
 * rules. Any one tripping flips the transaction's solon_status to
 * 'flagged_pending' and fires a push notification.
 *
 * Idempotent — re-evaluating an already-flagged txn is a no-op.
 *
 * The push is gated (launch review 2026-09-27): a free account, or one still
 * in its first weeks, gets the in-app flag only. "Past its first weeks" is
 * lib/firstDaysGate's hasEnoughActiveDays(14): 14 distinct active days, or an
 * activated account (it has logged) that is at least 14 days old. A new user who does exactly what we ask (log a spend)
 * must not be told off for it by a "Heads up" push that evening.
 *
 * Rule set (V1, OR-combined — any one trips):
 *   R1 — Amount    : txn.amount > 30% of safe_to_spend_today
 *   R2 — Velocity  : 3+ txns in same category over the last 7 days
 *   R3 — Overrun   : month spend in this category > 130% of historical avg
 *   R4 — Late-night: shopping/entertainment txn between 22:00–04:00 local time
 *
 * V1 keeps everything client-side and trustless. Once multi-bank linking
 * lands, this should move into a Postgres trigger / edge function so flags
 * fire for txns we never see in the client.
 */

import { supabase } from './supabase';
import { scheduleSolonFlagNotification } from './notificationService';
import { hasEnoughActiveDays } from './firstDaysGate';
import {
    countSameCategoryOutflowsIn24hWindow,
    isSinglePurchaseOverSafeFraction,
    purchaseFractionOfSafe,
    severityForAmountRatio,
    severityForVelocity,
    RULE_VELOCITY_24H_COUNT,
    type SolonSeverity,
} from './solon/impulseRules';
import { loadSolonSpendContext } from './solon/loadSpendContext';
import { isForeignLinkedTxn } from './transactionFilters';

// ── Constants ───────────────────────────────────────────────────────────────

/** Categories Solon considers "discretionary" for the late-night rule. */
const LATE_NIGHT_CATEGORIES = new Set<string>([
    'Shopping',
    'Entertainment',
    'Food',
]);

/** Late-night window (22:00 inclusive – 04:00 exclusive, local time). */
const LATE_NIGHT_START_HOUR = 22;
const LATE_NIGHT_END_HOUR = 4;

/** hasEnoughActiveDays threshold before a flag may also push (the in-app flag has no gate). */
export const SOLON_PUSH_MIN_ACTIVE_DAYS = 14;

/**
 * Pure: whether a flag may push, on top of the in-app card. Pro only (the
 * impulse guard is a coaching feature), and only once the account is past its
 * first weeks. Unknown (a failed read) counts as no.
 */
export function shouldPushSolonFlag(opts: { isPro: boolean; established: boolean }): boolean {
    return opts.isPro && opts.established;
}

/** R1 — % of safe-to-spend that defines a "big" purchase. */
const RULE_AMOUNT_FRACTION = 0.30;

/** R3 — multiplier above historical category average that signals overrun. */
const RULE_OVERRUN_MULTIPLIER = 1.3;
/** R3 — number of past months to average over. */
const RULE_OVERRUN_HISTORY_MONTHS = 3;

// ── Types ───────────────────────────────────────────────────────────────────

export type SolonRule = 'amount' | 'velocity' | 'category_overrun' | 'late_night';

export interface SolonEvalContext {
    transactionId: string;
    amount: number;       // POSITIVE absolute value of the outflow
    category: string;
    merchant: string;
    createdAt: Date;
    safeToSpendToday: number;
    monthCategorySpend: number;            // current calendar month
    monthlyHistoricalCategoryAvg: number;  // avg of last RULE_OVERRUN_HISTORY_MONTHS months
    weekCategoryTxnCount: number;          // same-category outflows in rolling 24h window
}

export interface SolonRuleResult {
    tripped: SolonRule[];
    reasons: string[];
    /** Single human-readable summary picked for `solon_reason` storage. */
    summaryReason: string;
    /** Highest-priority rule that tripped — becomes solon_flags.rule_code. */
    topRule: SolonRule;
    /** Severity of the top rule — becomes solon_flags.severity. */
    severity: SolonSeverity;
}

// ── Pure rule evaluation (testable, no I/O) ─────────────────────────────────

/**
 * Apply the 4 rules to a context. Returns null if nothing tripped.
 * Pure function — no DB access, no side effects. Easy to unit-test.
 */
export function evaluateRules(ctx: SolonEvalContext): SolonRuleResult | null {
    const tripped: SolonRule[] = [];
    const reasons: string[] = [];

    // R1 — Amount. Shared predicate with the pre-check engine (impulseRules):
    // safe-to-spend <= 0 means ANY further spend trips — being over budget is
    // the highest-risk moment, not a reason to disable the rule.
    if (isSinglePurchaseOverSafeFraction(ctx.amount, ctx.safeToSpendToday, RULE_AMOUNT_FRACTION)) {
        const ratio = purchaseFractionOfSafe(ctx.amount, ctx.safeToSpendToday);
        tripped.push('amount');
        reasons.push(
            Number.isFinite(ratio)
                ? `That's ${Math.round(ratio * 100)}% of what you can spend today.`
                : `You're already past today's safe number — tomorrow's number drops if this goes through.`,
        );
    }

    // R2 — Velocity (rolling 24h, includes the just-inserted txn once spend context loaded it)
    if (ctx.weekCategoryTxnCount >= RULE_VELOCITY_24H_COUNT) {
        tripped.push('velocity');
        reasons.push(`Your ${ordinal(ctx.weekCategoryTxnCount)} ${ctx.category.toLowerCase()} spend in 24 hours.`);
    }

    // R3 — Category overrun
    if (
        ctx.monthlyHistoricalCategoryAvg > 0 &&
        ctx.monthCategorySpend > ctx.monthlyHistoricalCategoryAvg * RULE_OVERRUN_MULTIPLIER
    ) {
        const overPct = Math.round(
            ((ctx.monthCategorySpend - ctx.monthlyHistoricalCategoryAvg) / ctx.monthlyHistoricalCategoryAvg) * 100,
        );
        tripped.push('category_overrun');
        reasons.push(`You're ${overPct}% over your typical ${ctx.category.toLowerCase()} spend this month.`);
    }

    // R4 — Late-night
    const hour = ctx.createdAt.getHours();
    const isLateNight = hour >= LATE_NIGHT_START_HOUR || hour < LATE_NIGHT_END_HOUR;
    if (isLateNight && LATE_NIGHT_CATEGORIES.has(ctx.category)) {
        tripped.push('late_night');
        reasons.push(`Late-night impulse window — these decisions don't always age well.`);
    }

    if (tripped.length === 0) return null;

    // Pick the most "concerning" reason for the one-line summary stored on the row.
    // Priority: amount > overrun > velocity > late_night.
    const priority: SolonRule[] = ['amount', 'category_overrun', 'velocity', 'late_night'];
    const top = priority.find(r => tripped.includes(r))!;
    const summaryReason = reasons[tripped.indexOf(top)];

    // Severity of the top rule, using the same scales as the pre-check engine
    // so the dashboard flag card colors agree with the pre-purchase modal.
    const severity: SolonSeverity =
        top === 'amount' ? severityForAmountRatio(purchaseFractionOfSafe(ctx.amount, ctx.safeToSpendToday))
        : top === 'velocity' ? severityForVelocity(ctx.weekCategoryTxnCount)
        : top === 'category_overrun' ? 'warn'
        : 'caution'; // late_night

    return { tripped, reasons, summaryReason, topRule: top, severity };
}

// ── Live evaluator (DB-backed, the entrypoint trigger sites call) ───────────

/**
 * Fetch the data needed to build a SolonEvalContext for the given transaction,
 * apply the rules, and if anything trips: write the flag to the row and fire
 * a push notification. Idempotent — checks solon_status before doing work.
 *
 * Failure modes are non-fatal — Solon is a behaviour layer, never block the
 * user's actual transaction-add path on its results.
 */
export async function evaluateTransactionForSolon(transactionId: string): Promise<void> {
    try {
        // 1. Fetch the txn. Bail if already flagged or non-outflow.
        const { data: txn, error: txnErr } = await supabase
            .from('transactions')
            .select('id, user_id, amount, merchant, category, created_at, solon_status, currency_code, bank_account_id')
            .eq('id', transactionId)
            .single();
        if (txnErr || !txn) return;
        if (txn.solon_status !== 'unflagged') return; // idempotent guard
        if (Number(txn.amount) >= 0) return;          // outflows only (negative)

        const userId = txn.user_id as string;
        const absAmount = Math.abs(Number(txn.amount));
        const category = (txn.category as string) ?? 'Other';
        const createdAt = new Date(txn.created_at as string);

        const spendCtx = await loadSolonSpendContext(userId);
        if (!spendCtx) return;

        // A foreign-currency linked-account txn can't be compared against a
        // home-currency safe-to-spend or category totals (a €50 charge is NOT
        // £50) — skip evaluation entirely rather than flag on garbage math.
        if (isForeignLinkedTxn(txn, spendCtx.homeCurrency)) return;

        const { data: recentTxnsRaw } = await supabase
            .from('transactions')
            .select('amount, category, created_at, currency_code, bank_account_id')
            .eq('user_id', userId)
            .lt('amount', 0)
            .gte('created_at', new Date(Date.now() - RULE_OVERRUN_HISTORY_MONTHS * 31 * 24 * 60 * 60 * 1000).toISOString())
            .order('created_at', { ascending: false });

        // Same exclusion for the R3 aggregates — month totals and historical
        // averages must be single-currency to be comparable.
        const recentTxns = (recentTxnsRaw ?? []).filter(
            t => !isForeignLinkedTxn(t, spendCtx.homeCurrency),
        );

        const safeToSpendToday = spendCtx.safeToSpendToday;
        const weekCategoryTxnCount = countSameCategoryOutflowsIn24hWindow(
            category,
            createdAt,
            spendCtx.recentOutflows,
        );

        // Aggregate this-month + historical-avg in a single pass (R3).
        const startOfMonth = new Date(createdAt.getFullYear(), createdAt.getMonth(), 1);

        let monthCategorySpend = 0;
        const monthlyTotalsByYM: Record<string, number> = {};

        for (const t of recentTxns) {
            if ((t.category as string) !== category) continue;
            const ts = new Date(t.created_at as string);
            const amt = Math.abs(Number(t.amount));
            if (ts >= startOfMonth) {
                monthCategorySpend += amt;
            } else {
                const ym = `${ts.getFullYear()}-${ts.getMonth()}`;
                monthlyTotalsByYM[ym] = (monthlyTotalsByYM[ym] || 0) + amt;
            }
        }

        // Average of last N completed months (excluding current month's partial spend).
        const monthValues = Object.values(monthlyTotalsByYM);
        const monthlyHistoricalCategoryAvg = monthValues.length > 0
            ? monthValues.reduce((s, v) => s + v, 0) / monthValues.length
            : 0;

        const ctx: SolonEvalContext = {
            transactionId,
            amount: absAmount,
            category,
            merchant: (txn.merchant as string) ?? '',
            createdAt,
            safeToSpendToday,
            monthCategorySpend,
            monthlyHistoricalCategoryAvg,
            weekCategoryTxnCount,
        };

        // 3. Run the rules. Bail if nothing tripped.
        const result = evaluateRules(ctx);
        if (!result) return;

        // 4. Write the flag (single UPDATE, atomic).
        const flaggedAt = new Date().toISOString();
        const { error: updErr } = await supabase
            .from('transactions')
            .update({
                solon_status: 'flagged_pending',
                solon_reason: result.summaryReason,
                solon_flagged_at: flaggedAt,
            })
            .eq('id', transactionId)
            .eq('solon_status', 'unflagged'); // race-safe: another path may have flipped it

        if (updErr) {
            console.warn('[solon-write-failed] transactions flag update', updErr.message);
            return;
        }

        // 5. Mirror the flag into solon_flags — the ONLY table the dashboard
        // SolonFlagsCard reads. RLS: solon_flags_insert_own (auth.uid() =
        // user_id) allows this client-side. One row per txn (top rule only) so
        // a single purchase can't spam the card. The partial unique index
        // (user_id, transaction_id, rule_code WHERE active) makes a re-run a
        // 23505, which we swallow — the transactions.solon_status guard above
        // already makes re-entry unlikely.
        const { error: flagInsErr } = await supabase.from('solon_flags').insert({
            user_id: userId,
            transaction_id: transactionId,
            rule_code: result.topRule,
            severity: result.severity,
            reason: result.summaryReason,
            status: 'active',
            metadata: {
                tripped: result.tripped,
                safe_to_spend_ref: safeToSpendToday,
                amount: absAmount,
                category,
            },
        });
        if (flagInsErr && flagInsErr.code !== '23505') {
            console.warn('[solon-write-failed] solon_flags insert', flagInsErr.message);
        }

        // 6. Fire the push notification (best-effort — caller does not block),
        // only for an established Pro account. Both reads are local: the
        // last-known-Pro cache and the active-day log, never the network.
        // lib/subscription loads RevenueCat, so it is imported lazily, here.
        const [isPro, established] = await Promise.all([
            import('./subscription').then(({ readLastKnownPro }) => readLastKnownPro(userId)).catch(() => false),
            hasEnoughActiveDays(SOLON_PUSH_MIN_ACTIVE_DAYS, { userId }).catch(() => false),
        ]);
        if (!shouldPushSolonFlag({ isPro, established })) return;
        await scheduleSolonFlagNotification({
            transactionId,
            merchant: ctx.merchant,
            amount: absAmount,
            reason: result.summaryReason,
            currencyCode: spendCtx.homeCurrency,
        });
    } catch (err: unknown) {
        // Solon must never break the underlying transaction flow.
        const msg = err instanceof Error ? err.message : String(err);
        console.warn('[solon] evaluator error:', msg);
    }
}

// ── Helpers ─────────────────────────────────────────────────────────────────

function ordinal(n: number): string {
    const s = ['th', 'st', 'nd', 'rd'];
    const v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
