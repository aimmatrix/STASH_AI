// supabase/functions/calculate-debt-payoff/index.ts
// Supabase Edge Function — Deno Runtime
//
// Runs a month-by-month debt amortization simulation using either the
// Snowball (lowest balance first) or Avalanche (highest rate first) strategy.
// Returns an exact payoff timeline for every debt + total interest saved.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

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
    debt_free_date: string;
    total_months: number;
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

    let month = 0;

    for (; month < maxMonths; month++) {
        const activeDebts = debts.filter(d => !d.is_paid_off);
        if (activeDebts.length === 0) break;

        // ── Sort active debts by strategy each month ─────────────────────
        // Re-sorting every month correctly handles debts that finish out of
        // the expected order due to differing starting balances.
        activeDebts.sort((a, b) =>
            strategy === 'snowball'
                ? a.balance - b.balance              // lowest balance first
                : b.annual_rate - a.annual_rate      // highest rate first
        );

        const focusDebt = activeDebts[0];
        const totalExtra = monthlyExtraPayment + freedMinimums;

        for (const debt of activeDebts) {
            // Step 1: accrue monthly interest
            const interest = round2(debt.balance * debt.monthly_rate);
            debt.total_interest_paid = round2(debt.total_interest_paid + interest);
            debt.balance = round2(debt.balance + interest);

            // Step 2: apply minimum payment (never overpay)
            const actualMin = Math.min(debt.min_payment, debt.balance);
            debt.balance = round2(debt.balance - actualMin);

            // Step 3: apply extra cash to the focus debt only
            if (debt.id === focusDebt.id && totalExtra > 0) {
                const extraApplied = Math.min(totalExtra, debt.balance);
                debt.balance = round2(debt.balance - extraApplied);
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

                // Roll this debt's minimum into the freed pool for all future months
                freedMinimums = round2(freedMinimums + debt.min_payment);
            }
        }
    }

    const totalInterest = round2(
        debts.reduce((sum, d) => sum + d.total_interest_paid, 0)
    );

    // Debt-free date = the month after the last payoff
    const absoluteFinalMonth = simStartMonth + month;
    const debtFreeYear       = simStartYear + Math.floor(absoluteFinalMonth / 12);
    const debtFreeMth        = absoluteFinalMonth % 12;

    return {
        payoff_schedule: payoffSchedule,
        total_interest_paid: totalInterest,
        debt_free_date:  formatMonthYear(debtFreeYear, debtFreeMth),
        total_months:    month,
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
        // ── 1. Authenticate ──────────────────────────────────────────────
        const authHeader = req.headers.get('Authorization');
        if (!authHeader) {
            return new Response(
                JSON.stringify({ error: 'Missing Authorization header' }),
                { status: 401, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } },
            );
        }

        const supabaseUrl     = Deno.env.get('SUPABASE_URL')!;
        const supabaseAnon    = Deno.env.get('SUPABASE_ANON_KEY')!;
        const supabaseService = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

        // Validate the caller's JWT
        const userClient = createClient(supabaseUrl, supabaseAnon, {
            global: { headers: { Authorization: authHeader } },
        });
        const { data: { user }, error: authError } = await userClient.auth.getUser();
        if (authError || !user) {
            return new Response(
                JSON.stringify({ error: 'Invalid or expired session' }),
                { status: 401, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } },
            );
        }

        // ── 1b. Require Pro ──────────────────────────────────────────────
        // The AI debt planner (snowball/avalanche optimization + payoff
        // projections) is a Stash Pro feature. Basic debt tracking (add/view/
        // edit debts) stays free and does not call this function. profiles.is_pro
        // is the canonical entitlement flag, kept current by the RevenueCat/
        // Stripe webhooks. RLS lets the user read their own row.
        const { data: profileRow } = await userClient
            .from('profiles')
            .select('is_pro')
            .eq('id', user.id)
            .maybeSingle();
        if (!profileRow?.is_pro) {
            return new Response(
                JSON.stringify({ error: 'pro_required', message: 'The AI debt planner is a Stash Pro feature.' }),
                { status: 402, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } },
            );
        }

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
        const serviceClient = createClient(supabaseUrl, supabaseService);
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
                }),
                { status: 200, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } },
            );
        }

        // ── 4. Shape into DebtPot objects ────────────────────────────────
        const debtPots: DebtPot[] = potRows.map(row => ({
            id:                 row.id,
            name:               row.name,
            balance:            round2(Number(row.amount_locked)),
            annual_rate:        Number(row.interest_rate),
            monthly_rate:       Number(row.interest_rate) / 100 / 12,
            min_payment:        round2(Number(row.minimum_payment)),
            total_interest_paid: 0,
            is_paid_off:        false,
        }));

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
        const monthsSaved = Math.max(0, minOnlyResult.total_months - stratResult.total_months);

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
                interest_saved_vs_minimum_only: Math.max(0, interestSaved),
                months_saved_vs_minimum_only:   monthsSaved,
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
