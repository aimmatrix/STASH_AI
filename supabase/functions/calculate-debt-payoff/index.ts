// supabase/functions/calculate-debt-payoff/index.ts
// Supabase Edge Function — Deno Runtime
//
// Runs a month-by-month debt amortization simulation using either the
// Snowball (lowest balance first) or Avalanche (highest rate first) strategy.
// Returns an exact payoff timeline for every debt + total interest saved.

import { requireProUser, authErrorResponse } from '../_shared/auth.ts';

const ALLOWED_ORIGINS = [
    'https://stashai.app',
    'https://www.stashai.app',
    'http://localhost:8081',
    'http://localhost:19006',
];

function getCorsHeaders(req?: Request) {
    const origin = req?.headers.get('Origin') ?? '';
    const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
    return {
        'Access-Control-Allow-Origin': allowedOrigin,
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    };
}

// ── Types ──────────────────────────────────────────────────────────────────

interface DebtPot {
    id: string;
    name: string;
    balance: number;          // amount_locked = remaining principal
    annual_rate: number;      // interest_rate column (e.g. 23.49 for 23.49 %)
    monthly_rate: number;     // annual_rate / 100 / 12  (computed)
    min_payment: number;      // minimum_payment column
    total_interest_paid: number;
    is_paid_off: boolean;
}

interface PayoffResult {
    pot_id: string;
    name: string;
    original_balance: number;
    interest_rate: number;
    payoff_date: string;       // e.g. "March 2027"
    months_to_payoff: number;
    total_interest_paid: number;
}

interface SimulationOutput {
    payoff_schedule: PayoffResult[];
    total_interest_paid: number;
    /** NULL when the simulation hit the cap with debt still outstanding. */
    debt_free_date: string | null;
    total_months: number;
    /**
     * False when at least one debt never cleared inside maxMonths — e.g. a
     * minimum payment of 0, or a minimum smaller than the monthly interest so
     * the balance grows forever. Without this the caller would present a
     * 50-years-out date as a real projection.
     */
    all_debts_cleared: boolean;
    /** Names of the debts that never cleared, for an honest error message. */
    unresolved_debts: string[];
}

// ── Amortization Engine ────────────────────────────────────────────────────

const MONTH_NAMES = [
    'January','February','March','April','May','June',
    'July','August','September','October','November','December',
];

function formatMonthYear(year: number, month: number): string {
    // month is 0-indexed
    return `${MONTH_NAMES[month % 12]} ${year + Math.floor(month / 12)}`;
}

/**
 * Core simulation.
 *
 * Strategy loop:
 *   Each month —
 *   1. Accrue interest on every unpaid debt.
 *   2. Apply each debt's minimum payment.
 *   3. Apply all available extra cash to the current focus debt.
 *   4. When the focus debt hits zero, its minimum payment is freed and
 *      rolled into the available extra for every subsequent month
 *      (the "debt avalanche / snowball rollover" effect).
 *
 * @param rawDebts              Cloned debt pots (mutated internally)
 * @param strategy              'snowball' | 'avalanche'
 * @param monthlyExtraPayment   Additional cash above minimums, applied to focus debt
 * @param simStartYear          Current calendar year (for payoff date labels)
 * @param simStartMonth         Current calendar month, 0-indexed
 * @param maxMonths             Safety cap (default 600 = 50 years)
 */
function runSimulation(
    rawDebts: DebtPot[],
    strategy: 'snowball' | 'avalanche',
    monthlyExtraPayment: number,
    simStartYear: number,
    simStartMonth: number,
    maxMonths = 600,
): SimulationOutput {
    // Deep-clone so we can run multiple simulations without side effects
    const debts: DebtPot[] = rawDebts.map(d => ({ ...d }));

    const payoffSchedule: PayoffResult[] = [];
    let freedMinimums = 0; // Cumulative released minimums from fully-paid debts
    let lastPayoffMonth = -1; // 0-indexed month the final debt cleared

    let month = 0;

    for (; month < maxMonths; month++) {
        const activeDebts = debts.filter(d => !d.is_paid_off);
        if (activeDebts.length === 0) break;

        // ── Sort active debts by strategy each month ─────────────────────
        // Re-sorting every month correctly handles debts that finish out of
        // the expected order due to differing starting balances.
        //
        // Both comparators carry an explicit tie-break. Without one, equal
        // balances (snowball) or equal APRs (avalanche — very common, since
        // every 0 % debt ties with every other 0 % debt) fall back to whatever
        // order Postgres happened to return the rows in, so the same inputs
        // could produce different plans on different requests. Snowball breaks
        // ties toward the costlier debt, avalanche toward the smaller one.
        activeDebts.sort((a, b) =>
            strategy === 'snowball'
                ? (a.balance - b.balance) || (b.annual_rate - a.annual_rate)
                : (b.annual_rate - a.annual_rate) || (a.balance - b.balance)
        );

        // Extra cash for the month. It is a POOL, not a per-debt allowance:
        // whatever is left after clearing the focus debt cascades to the next
        // target in strategy order. Previously the surplus on a final payment
        // was silently discarded, which understated the plan — paying £500
        // extra into a £40 remaining balance threw away £460 that month.
        let extraPool = monthlyExtraPayment + freedMinimums;

        for (const debt of activeDebts) {
            // Step 1: accrue monthly interest
            const interest = round2(debt.balance * debt.monthly_rate);
            debt.total_interest_paid = round2(debt.total_interest_paid + interest);
            debt.balance = round2(debt.balance + interest);

            // Step 2: apply minimum payment (never overpay)
            const actualMin = Math.min(debt.min_payment, debt.balance);
            debt.balance = round2(debt.balance - actualMin);

            // Step 3: apply extra cash, focus debt first, surplus cascading
            if (extraPool > 0 && debt.balance > 0) {
                const extraApplied = Math.min(extraPool, debt.balance);
                debt.balance = round2(debt.balance - extraApplied);
                extraPool = round2(extraPool - extraApplied);
            }

            // Step 4: mark as paid off when balance reaches pennies
            if (debt.balance <= 0.005) {
                debt.balance    = 0;
                debt.is_paid_off = true;

                // Calendar date of payoff (month is 0-indexed offset from start)
                const absoluteMonth = simStartMonth + month;
                const payoffYear    = simStartYear + Math.floor(absoluteMonth / 12);
                const payoffMth     = absoluteMonth % 12;

                const originalDebt = rawDebts.find(d => d.id === debt.id)!;
                payoffSchedule.push({
                    pot_id:              debt.id,
                    name:                debt.name,
                    original_balance:    originalDebt.balance,
                    interest_rate:       debt.annual_rate,
                    payoff_date:         formatMonthYear(payoffYear, payoffMth),
                    months_to_payoff:    month + 1,
                    total_interest_paid: debt.total_interest_paid,
                });

                lastPayoffMonth = month;

                // Roll this debt's minimum into the freed pool for all future months
                freedMinimums = round2(freedMinimums + debt.min_payment);
            }
        }
    }

    const totalInterest = round2(
        debts.reduce((sum, d) => sum + d.total_interest_paid, 0)
    );

    const unresolved = debts.filter(d => !d.is_paid_off);
    const allCleared = unresolved.length === 0;

    // Debt-free date = the month the LAST debt actually cleared, so it agrees
    // with the final row of payoff_schedule. It previously used the loop's exit
    // month, which is one past the last payoff — the schedule said "March 2027"
    // while the headline said "April 2027".
    //
    // When the cap was hit with debt still outstanding there is no honest date
    // to give: a minimum payment of 0, or one below the monthly interest, means
    // the balance never amortises. Return null rather than a fictional
    // 50-years-out month.
    let debtFreeDate: string | null = null;
    if (allCleared && lastPayoffMonth >= 0) {
        const absoluteFinalMonth = simStartMonth + lastPayoffMonth;
        debtFreeDate = formatMonthYear(
            simStartYear + Math.floor(absoluteFinalMonth / 12),
            absoluteFinalMonth % 12,
        );
    }

    return {
        payoff_schedule: payoffSchedule,
        total_interest_paid: totalInterest,
        debt_free_date: debtFreeDate,
        total_months: month,
        all_debts_cleared: allCleared,
        unresolved_debts: unresolved.map(d => d.name),
    };
}

/** Round a number to 2 decimal places (avoids float drift over hundreds of months) */
function round2(n: number): number {
    return Math.round(n * 100) / 100;
}

// ── Main Handler ───────────────────────────────────────────────────────────

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: getCorsHeaders(req) });
    }

    try {
        // ── 1. Authenticate + require an ACTIVE Pro entitlement ──────────
        // The AI debt planner (snowball/avalanche optimization + payoff
        // projections) is a Stash Pro feature; basic debt tracking stays free
        // and never calls this function. requireProUser honours
        // subscription_status + subscription_current_period_end (not just a bare
        // is_pro read), so a lapsed-but-stale is_pro flag can no longer keep
        // using it. See _shared/auth.ts.
        let ctx;
        try {
            ctx = await requireProUser(req);
        } catch (err) {
            return authErrorResponse(err, getCorsHeaders(req));
        }
        const { user, serviceClient } = ctx;

        // ── 2. Parse and validate request body ───────────────────────────
        const body = await req.json();
        const strategy: string = body.strategy ?? 'avalanche';
        const monthlyExtra: number = Number(body.monthly_extra_contribution ?? 0);

        if (!['snowball', 'avalanche'].includes(strategy)) {
            return new Response(
                JSON.stringify({ error: 'strategy must be "snowball" or "avalanche"' }),
                { status: 400, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } },
            );
        }
        if (isNaN(monthlyExtra) || monthlyExtra < 0) {
            return new Response(
                JSON.stringify({ error: 'monthly_extra_contribution must be a non-negative number' }),
                { status: 400, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } },
            );
        }

        // ── 3. Fetch all debt pots for this user ─────────────────────────
        const { data: potRows, error: potsError } = await serviceClient
            .from('pots')
            .select('id, name, amount_locked, interest_rate, minimum_payment')
            .eq('user_id', user.id)
            .eq('goal_type', 'debt_payoff')
            .gt('amount_locked', 0);   // skip already-cleared debts

        if (potsError) throw new Error(`Failed to fetch pots: ${potsError.message}`);

        if (!potRows || potRows.length === 0) {
            return new Response(
                JSON.stringify({
                    success: true,
                    message: 'No active debt pots found.',
                    strategy,
                    payoff_schedule: [],
                    total_interest_paid: 0,
                    interest_saved_vs_minimum_only: 0,
                    months_saved_vs_minimum_only: 0,
                    debt_free_date: null,
                    all_debts_cleared: true,
                    unresolved_debts: [],
                }),
                { status: 200, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } },
            );
        }

        // ── 4. Shape into DebtPot objects ────────────────────────────────
        // interest_rate and minimum_payment are both NULLABLE on pots. A NULL
        // rate is a legitimate 0 % debt (BNPL, a friend loan) and must simulate
        // cleanly; a NULL/absent value must never leak NaN into the arithmetic,
        // which would poison every subsequent month with NaN balances and make
        // the debt look "not paid off" forever.
        const safeNumber = (v: unknown): number => {
            const n = Number(v);
            return Number.isFinite(n) ? n : 0;
        };
        const debtPots: DebtPot[] = potRows.map(row => {
            const annualRate = Math.max(0, safeNumber(row.interest_rate));
            return {
                id:                 row.id,
                name:               row.name,
                balance:            round2(safeNumber(row.amount_locked)),
                annual_rate:        annualRate,
                monthly_rate:       annualRate / 100 / 12,
                min_payment:        round2(Math.max(0, safeNumber(row.minimum_payment))),
                total_interest_paid: 0,
                is_paid_off:        false,
            };
        });

        const now        = new Date();
        const startYear  = now.getFullYear();
        const startMonth = now.getMonth();   // 0-indexed

        // ── 5. Run chosen strategy simulation ────────────────────────────
        const stratResult = runSimulation(
            debtPots,
            strategy as 'snowball' | 'avalanche',
            monthlyExtra,
            startYear,
            startMonth,
        );

        // ── 6. Run minimum-only baseline for the "interest saved" delta ──
        // Same strategy ordering, zero extra contribution, rollover still applies.
        // With no extra contribution the baseline is IDENTICAL to the strategy
        // run (same ordering, same 0 extra), so both deltas are always 0 — skip
        // the second simulation entirely and report null (the client suppresses
        // the "saved" line for null/0).
        // NOTE: when another extra lever is added (one-off overpayments, a
        // different focus order), this baseline should switch to neutral
        // ordering so the comparison stays meaningful.
        let interestSavedOut: number | null = null;
        let monthsSaved: number | null = null;
        if (monthlyExtra > 0) {
            const minOnlyResult = runSimulation(
                debtPots,
                strategy as 'snowball' | 'avalanche',
                0,              // no extra payment
                startYear,
                startMonth,
            );

            const interestSaved = round2(
                minOnlyResult.total_interest_paid - stratResult.total_interest_paid
            );
            // A capped baseline (minimums alone never clear the debt) makes the
            // "months saved" delta meaningless — 600 minus anything is just the
            // cap. Only report a saving when BOTH runs actually finished.
            const bothFinished = stratResult.all_debts_cleared && minOnlyResult.all_debts_cleared;
            interestSavedOut = bothFinished ? Math.max(0, interestSaved) : null;
            monthsSaved = bothFinished
                ? Math.max(0, minOnlyResult.total_months - stratResult.total_months)
                : null;
        }

        // ── 7. Return the full projection ────────────────────────────────
        return new Response(
            JSON.stringify({
                success:                        true,
                strategy,
                monthly_extra_contribution:     monthlyExtra,
                payoff_schedule:                stratResult.payoff_schedule,
                total_interest_paid:            stratResult.total_interest_paid,
                debt_free_date:                 stratResult.debt_free_date,
                total_months_to_debt_free:      stratResult.total_months,
                interest_saved_vs_minimum_only: interestSavedOut,
                months_saved_vs_minimum_only:   monthsSaved,
                // Additive honesty flags. `debt_free_date` is already nullable
                // in the no-debts branch above, so clients handle null.
                all_debts_cleared:              stratResult.all_debts_cleared,
                unresolved_debts:               stratResult.unresolved_debts,
            }),
            { status: 200, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } },
        );

    } catch (err: any) {
        console.error('[calculate-debt-payoff] Error:', err.message);
        return new Response(
            JSON.stringify({ error: err.message || 'Internal server error' }),
            { status: 500, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } },
        );
    }
});
