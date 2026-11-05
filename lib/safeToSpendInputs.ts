// lib/safeToSpendInputs.ts
//
// THE one place that fetches and assembles the inputs for deriveSafeToSpend
// (lib/safeToSpend.ts) outside the dashboard.
//
// Why this exists (audit 2026-09-29, B1/B2): the engine is the single source of
// truth for "daily safe to spend", but every non-dashboard consumer (Atlas text
// + voice, Solon's pre-check, the Money Profile pulse, the PDF export) fetched
// its own slimmer inputs. Transactions were selected WITHOUT
// merchant / description / exclude_from_budget, so excluded rows and linked
// credit-card repayments counted as spend and charge-day subscription smoothing
// (which matches on merchant + description) silently stopped working; two of
// them also omitted `liquidCash`, so the cash cap never applied and the figure
// could be 10x the hero. Now they all call loadSafeToSpendInputs, mirroring
// hooks/useDashboardData.ts query-for-query, and
// __tests__/safeToSpendInputsGuard.test.ts fails if a new caller bypasses it.
//
// FAILURE POLICY — identical to the dashboard (audit F8, FAIL CLOSED): a failed
// profile / transactions / subscriptions / bank_accounts read THROWS. Zero
// transactions reads as "nothing spent" and zero subscriptions as "no bills",
// both of which OVERSTATE what is safe, so a wrong figure is worse than none.
// Each caller catches at its own call site and degrades the way it already did.
// The goals read fails OPEN (loadGoalReserveInputs: empty = no reservation),
// exactly as on the dashboard.
//
// PLANS (2026-10-01) follow the same policy, with one carve-out: a MISSING `spend_plans`
// table (a database that predates the migration) reads as "no plans" — there truly are
// none — but ANY OTHER read failure THROWS like the reads above. A plan is a bigger day
// ahead that the other days pay for, so reading "no plans" on a day with a £60 plan
// ahead would OVERSTATE an ordinary day. loadActiveSpendPlans (lib/spendPlansLoader.ts)
// is the one read, and the dashboard calls the same function.
//
// PLAN HISTORY (2026-10-01): the plan state (the comeback's tally, yesterday's big-day
// result) reads days that can fall BEFORE the window above (payday or the 1st is today).
// fetchPlanHistoryTransactions fetches just those older rows, keeps them OUT of
// `transactions` (the engine and every month sum never see them) and returns them as
// `planHistory`. Like the dashboard it fails OPEN, but says so: `complete: false` makes
// buildPlanState withhold the tally instead of computing it over days read as £0.

import { getPayCycle } from '../utils/payCycle';
import { fetchLastCreditedPayday, withLastCreditedPayday } from './lastCreditedPayday';
import { fetchKeptAside } from './keptAside';
import { AUTO_BILLED_MARKER } from './unloggedDays';
import {
    deriveLiquidCash,
    deriveSafeToSpend,
    engineSubscriptionsFilter,
    hasLiveLinkedCash,
    walletKnownFromTransactions,
    type SafeToSpendInputs,
    type SafeToSpendProfile,
    type SafeToSpendResult,
    type SafeToSpendSubscription,
    type SafeToSpendTxn,
} from './safeToSpend';
import { manualWalletFromProfile } from './walletMath';
import { loadGoalReserveInputs, type GoalReserveInputsBundle } from './goalReserveLoader';
import { loadActiveSpendPlans } from './spendPlansLoader';
import { fetchCommitmentSources, loadCommitmentInventory, type CommitmentInventory } from './commitmentInventory';
import { getExchangeRate } from './exchangeRates';
import {
    latestActiveComeback,
    planHistoryNeedFrom,
    plannedDaysFromRows,
    yesterdayBigDayRow,
    type SpendPlanRow,
} from './spendPlans';
import { localDayNumber } from '../utils/calendarDays';
import { getCurrentDeclaredNoSpendDays } from './catchUpNoSpendDays';
import { deriveLastWeekResult, deriveYesterday, isFirstDayOfWeek, lastWeekStart } from './safeToSpendTrend';
import type { LastWeekResult } from './weeklySafeToSpend';

/** How many manual ledger rows resolveWalletKnown reads to find one that is not auto-billed. */
const WALLET_PROBE_ROWS = 50;

/**
 * Every transactions column the engine and its filters read:
 *  - amount, created_at, category, bank_account_id, currency_code: spend sums,
 *    internal-transfer + foreign-linked-row exclusion (isCountableSpend,
 *    isForeignLinkedTxn);
 *  - merchant, description: isLinkedCreditCardRepayment (text match) and
 *    charge-day subscription smoothing (merchant match + auto-billed marker);
 *  - exclude_from_budget: "keep visible, but out of my budgets" rows
 *    (migration 20260824210000);
 *  - is_sample: walletKnownFromTransactions must not treat a first-run SAMPLE
 *    row as proof the manual wallet was ever used (audit 2026-09-29: without the
 *    column a sample row read as real, so a never-set £0 wallet became a
 *    "known £0" and capped the headline to nothing).
 * Any new column a filter starts reading MUST be added here — the guard test
 * pins this list.
 */
export const STS_TXN_COLUMNS =
    'amount, category, created_at, currency_code, bank_account_id, merchant, description, is_sample, exclude_from_budget';

/** STS_TXN_COLUMNS minus the optional exclude_from_budget column, for a DB that
 *  predates its migration (42703 / PGRST204 → refetch with this). */
export const STS_TXN_COLUMNS_LEGACY =
    'amount, category, created_at, currency_code, bank_account_id, merchant, description, is_sample';

/** Subscription columns sumUpcomingBills + sumTrackedSubscriptionCharges read.
 *  `merchant` is what makes charge-day smoothing possible. */
export const STS_SUBSCRIPTION_COLUMNS =
    'id, name, merchant, amount, cycle, billing_day, next_billing_date, is_active, is_sample, currency_code, is_bnpl, bnpl_installment_count, bnpl_installments_paid';

/** Profile columns getPayCycle / deriveSafeToSpend / deriveLiquidCash read. */
export const STS_PROFILE_COLUMNS =
    'monthly_income, monthly_budget, currency_code, next_payday, pay_day, working_days_only, pay_frequency, stretch_horizon_days, manual_wallet_balance, wallet_balance';

/** The dashboard's narrower fallback profile select (used when the full list
 *  errors, e.g. a client build ahead of a migration). */
const STS_PROFILE_COLUMNS_FALLBACK =
    'monthly_income, currency_code, monthly_budget, manual_wallet_balance, wallet_balance, pay_frequency';

/** deriveLiquidCash only needs these; the dashboard selects more for its pager. */
const STS_BANK_COLUMNS = 'id, account_type, balance_minor, currency, is_hidden';

const MISSING_COLUMN_CODES = new Set(['42703', 'PGRST204']);

/** A transactions row as the engine consumes it (SafeToSpendTxn plus the flag
 *  isCountableSpend reads but the engine's own type doesn't declare). */
export type SafeToSpendTxnRow = SafeToSpendTxn & {
    exclude_from_budget?: boolean | null;
    is_sample?: boolean | null;
};

export type SafeToSpendProfileRow = SafeToSpendProfile & {
    currency_code?: string | null;
    manual_wallet_balance?: number | string | null;
    wallet_balance?: number | string | null;
};

export interface SafeToSpendBankRow {
    account_type?: string | null;
    balance_minor?: number | string | null;
    currency?: string | null;
    is_hidden?: boolean | null;
}

/** Spend from days before a caller's transaction window, for the plan state only
 *  (the comeback's earlier days, yesterday's big day). Never an engine input. */
export interface PlanHistory {
    /** Negative-amount rows from planHistoryNeedFrom up to the window's start. */
    transactions: SafeToSpendTxnRow[];
    /** false = the read FAILED: the plan state withholds the comeback's tally and yesterday's result. */
    complete: boolean;
}

/** Everything deriveSafeToSpend needs EXCEPT `now`, plus the raw plan rows the loader
 *  read (the engine ignores them; plannedDays is the part it consumes). */
export type LoadedSafeToSpendInputs = Omit<SafeToSpendInputs, 'now'> & {
    /** Whose inputs these are (set by loadSafeToSpendInputs), so shared per-account data is never another login's. */
    userId?: string;
    /** Every ACTIVE `spend_plans` row from the last 40 days (home or foreign currency). */
    spendPlans?: SpendPlanRow[];
    /** The plan state's older rows (see PlanHistory). Pass `planHistory?.transactions` as
     *  buildPlanState's `olderTransactions` and `planHistory?.complete !== false` as its
     *  `historyComplete`. */
    planHistory?: PlanHistory;
    /** The latest active comeback, which may already be finished (see comebackProgress). */
    activeComeback?: SpendPlanRow | null;
    /** The active big day dated yesterday, for the morning-after line. */
    yesterdayBigDay?: SpendPlanRow | null;
};

/** The slice of the supabase client the loader uses (lets tests inject a mock). */
export interface SupabaseLike {
    from: (table: string) => any;
}

export interface LoadSafeToSpendOptions {
    /** The instant the figure is for. Defaults to new Date(). Pass the caller's
     *  own `now` so its month/cycle windows and this fetch agree. */
    now?: Date;
}

/**
 * Assemble deriveSafeToSpend's inputs from already-fetched rows. The ONE place
 * that decides homeCurrency, walletBalance and liquidCash — both the loader
 * below and any test go through it.
 *
 * homeCurrency is the RAW profile currency (null when unset), passed identically
 * to every home-currency aggregate on the dashboard, so the hero, its tiles and
 * every other surface agree on which foreign linked rows are excluded.
 */
export function buildSafeToSpendInputs(rows: {
    profile: SafeToSpendProfileRow | null | undefined;
    transactions: SafeToSpendTxnRow[] | null | undefined;
    subscriptions: SafeToSpendSubscription[] | null | undefined;
    bankAccounts: SafeToSpendBankRow[] | null | undefined;
    goals?: GoalReserveInputsBundle['goals'];
    goalPriorityPrefs?: GoalReserveInputsBundle['prefs'];
    /** goal_contributions rows for the cycle hold (GoalReserveInputsBundle.contributions). */
    goalContributions?: GoalReserveInputsBundle['contributions'];
    /** profiles.sts_reserve_basis opt-out (GoalReserveInputsBundle.reserveForTargets):
     *  false = do not subtract the goal hold. Anything else reserves. */
    reserveForTargets?: GoalReserveInputsBundle['reserveForTargets'];
    /** fetchWalletKnown(): the manual wallet has been used, so a £0 wallet is a
     *  real £0 (audit A4). The window's own rows also count as proof. */
    walletKnown?: boolean;
    /** fetchKeptAside(): profiles.kept_aside_amount. Omitted = 0. */
    keptAside?: number;
    /** loadActiveSpendPlans(): the active plan rows. Omitted = no plans. */
    spendPlans?: SpendPlanRow[] | null;
    /** fetchPlanHistoryTransactions(): the plan state's older rows. Omitted = none needed. */
    planHistory?: PlanHistory;
    /** loadCommitmentInventory(): obligations, standalone recurring payments and planned
     *  expenses, reconciled against `subscriptions`. Omitted = subscriptions only. */
    commitments?: CommitmentInventory | null;
    /** The instant "yesterday" is read at for `yesterdayBigDay`. Default: now. */
    now?: Date;
}): LoadedSafeToSpendInputs {
    const { profile } = rows;
    const homeCurrency: string | null = profile?.currency_code || null;
    const walletBalance = manualWalletFromProfile(profile);
    // Hidden accounts never count (the dashboard filters .eq('is_hidden', false)).
    const visibleBanks = (rows.bankAccounts ?? []).filter(a => a.is_hidden !== true);
    return {
        profile,
        transactions: rows.transactions ?? [],
        // Engine ignores totalLocked (audit F4: the wallet is already net of
        // pot money); kept on the input shape only.
        totalLocked: 0,
        walletBalance,
        homeCurrency,
        subscriptions: rows.subscriptions ?? [],
        ...(rows.commitments ? { commitments: rows.commitments } : {}),
        liquidCash: deriveLiquidCash({
            profile,
            cashAccounts: visibleBanks,
            homeCurrency,
            walletKnown: rows.walletKnown === true || walletKnownFromTransactions(rows.transactions),
        }),
        goals: rows.goals ?? [],
        goalPriorityPrefs: rows.goalPriorityPrefs,
        goalContributions: rows.goalContributions ?? null,
        // Gates the SUBTRACTION only (same rule as cashflow-summary): every
        // non-dashboard surface honours the opt-out, or Atlas / Solon / the export
        // would quote a lower figure than the dashboard for an opted-out user.
        reserveForTargets: rows.reserveForTargets,
        // Money kept in the account until payday (lib/keptAside.ts): off the cash side.
        keptAside: rows.keptAside ?? 0,
        // Live bank cash vs the manual wallet alone: decides whether the unlogged
        // days are also taken off the cash (lib/safeToSpend.ts, CASH note).
        hasLinkedCashAccount: hasLiveLinkedCash(visibleBanks, homeCurrency),
        // Planned days (2026-10-01): active, home-currency big days. The engine
        // applies the window and ignores them in stretch mode.
        plannedDays: plannedDaysFromRows(rows.spendPlans, homeCurrency),
        spendPlans: rows.spendPlans ?? [],
        ...(rows.planHistory ? { planHistory: rows.planHistory } : {}),
        activeComeback: latestActiveComeback(rows.spendPlans),
        yesterdayBigDay: yesterdayBigDayRow(rows.spendPlans, rows.now ?? new Date()),
    };
}

/**
 * Audit A4: has this user's MANUAL wallet ever been used? manual_wallet_balance
 * is NUMERIC DEFAULT 0 with no "was set" marker, so a real £0 (spent to zero)
 * and a never-touched wallet read identically. The ledger is the signal: any
 * manual (bank_account_id IS NULL), non-sample transaction proves the balance
 * trigger has moved the wallet.
 *
 * Cheap by construction: it only matters when the wallet reads 0 or below, so
 * a positive wallet answers false without a query (deriveLiquidCash ignores the
 * flag then) and rows already in hand count first. Only the residual case —
 * wallet <= 0, no manual row in the window — runs one indexed query over all
 * history (a wallet spent to £0 last cycle leaves no rows this cycle). Auto-billed
 * subscription rows never count as proof (a never-set wallet the biller took to
 * -£30 is unknown, not a known -£30).
 * Fails to FALSE (the old "unknown, don't cap" behaviour), never throws. The
 * dashboard makes this same call (hooks/useDashboardData.ts).
 */
export async function resolveWalletKnown(
    client: SupabaseLike,
    userId: string,
    ctx: {
        walletBalance: number;
        transactions: (SafeToSpendTxn & { is_sample?: boolean | null })[] | null | undefined;
    },
): Promise<boolean> {
    if (walletKnownFromTransactions(ctx.transactions)) return true;
    // A positive wallet needs no proof (deriveLiquidCash never treats it as the
    // column default). Zero AND negative do: a negative wallet is either a real
    // overdrawn balance or the auto-biller debiting a wallet that was never set.
    if (ctx.walletBalance > 0) return false;
    try {
        // The biller's own rows say nothing about the wallet, so they must not
        // satisfy the probe: read a few rows and drop them here (the marker is a
        // regex the server cannot apply, and a NULL description must still count).
        const res = await client
            .from('transactions')
            .select('id, description')
            .eq('user_id', userId)
            .is('bank_account_id', null)
            .eq('is_sample', false)
            // Oldest first: the wallet's setup / check-in row (the proof) precedes the
            // biller's recurring rows, so it is inside the window however many there are.
            .order('created_at', { ascending: true })
            .limit(WALLET_PROBE_ROWS);
        return !res.error
            && Array.isArray(res.data)
            && res.data.some((row: { description?: string | null }) => !AUTO_BILLED_MARKER.test(row?.description ?? ''));
    } catch {
        return false;
    }
}

async function fetchProfile(client: SupabaseLike, userId: string): Promise<SafeToSpendProfileRow> {
    // The credited-payday marker rides a SEPARATE, error-tolerant query in
    // parallel (lib/lastCreditedPayday.ts): it must never enter STS_PROFILE_COLUMNS,
    // or a database that predates its migration would fail this select and
    // degrade every user's pay cycle.
    const markerPromise = fetchLastCreditedPayday(client, userId);
    const full = await client.from('profiles').select(STS_PROFILE_COLUMNS).eq('id', userId).single();
    if (!full.error && full.data) {
        return withLastCreditedPayday(full.data as SafeToSpendProfileRow, await markerPromise);
    }
    // Same narrower fallback the dashboard tries before giving up (no marker: it
    // carries no pay_day to judge one against).
    const fallback = await client.from('profiles').select(STS_PROFILE_COLUMNS_FALLBACK).eq('id', userId).single();
    if (fallback.error || !fallback.data) {
        throw new Error(`safe-to-spend profile read failed: ${(fallback.error ?? full.error)?.message ?? 'no row'}`);
    }
    return fallback.data as SafeToSpendProfileRow;
}

async function fetchTransactions(
    client: SupabaseLike,
    userId: string,
    sinceISO: string,
    /** Exclusive upper bound: set only by the plan-history read (the rows BEFORE the window). */
    untilISO?: string,
): Promise<SafeToSpendTxnRow[]> {
    const run = (cols: string) => {
        let query = client
            .from('transactions')
            .select(cols)
            .eq('user_id', userId)
            .gte('created_at', sinceISO);
        if (untilISO) query = query.lt('created_at', untilISO);
        return query
            // Positive rows never count (isCountableSpend) — don't ship them.
            .lt('amount', 0)
            .order('created_at', { ascending: false });
    };

    let res = await run(STS_TXN_COLUMNS);
    if (res.error && MISSING_COLUMN_CODES.has(res.error.code ?? '')) {
        res = await run(STS_TXN_COLUMNS_LEGACY);
    }
    if (res.error) throw new Error(`safe-to-spend transactions read failed: ${res.error.message}`);
    return (res.data ?? []) as SafeToSpendTxnRow[];
}

/**
 * The plan state's older rows (see PlanHistory): the transactions from planHistoryNeedFrom
 * (the active comeback's first day, or yesterday when a big day was planned for it) up to
 * `windowStart`, only when that day falls before the caller's own window — otherwise
 * nothing is fetched. The dashboard and loadSafeToSpendInputs both call this, with their
 * own window start, so every plan-state consumer sees the comeback's full range.
 *
 * FAILS OPEN (the dashboard's policy: the plan lines still show, only the replay is
 * short of data) but reports it: `complete: false` tells buildPlanState to withhold the
 * kept / missed tally rather than count the unread days as £0 and 'kept'. Never throws.
 */
export async function fetchPlanHistoryTransactions(
    client: SupabaseLike,
    userId: string,
    args: { rows: readonly SpendPlanRow[] | null | undefined; now: Date; windowStart: Date },
): Promise<PlanHistory> {
    const needFrom = planHistoryNeedFrom(args.rows, args.now);
    if (!needFrom || localDayNumber(needFrom) >= localDayNumber(args.windowStart)) {
        return { transactions: [], complete: true };
    }
    try {
        const transactions = await fetchTransactions(client, userId, needFrom.toISOString(), args.windowStart.toISOString());
        return { transactions, complete: true };
    } catch (err) {
        console.warn('[spend-plans] older transactions read failed:', err instanceof Error ? err.message : err);
        return { transactions: [], complete: false };
    }
}

/**
 * The Monday line, with last week fully read (review 2026-10-28 P2). The dashboard's
 * transaction read starts at this week, the month or the pay cycle, whichever is earliest,
 * so on the first Monday after a month start a stretch user's last week (Monday to Sunday)
 * begins before it. The days in between are read here, only on the first day of a week and
 * only when they are missing, and yesterday is derived again over the whole week.
 *
 * If that read fails, deriveLastWeekResult sees the short window and says nothing: a week
 * with its spending missing would read as money kept. Never throws.
 */
export async function loadLastWeekResult(
    client: SupabaseLike,
    userId: string,
    args: {
        inputs: SafeToSpendInputs;
        today: Parameters<typeof deriveLastWeekResult>[1];
        now: Date;
        yesterday: SafeToSpendResult | undefined;
        /** Where `inputs.transactions` starts. */
        windowStart: Date;
        recordedTotal?: number | null;
    },
): Promise<LastWeekResult | null> {
    const { inputs, today, now, yesterday, windowStart, recordedTotal } = args;
    if (!yesterday?.weekly || !isFirstDayOfWeek(today)) return null;
    const weekStart = lastWeekStart(yesterday, now);
    if (localDayNumber(weekStart) >= localDayNumber(windowStart)) {
        return deriveLastWeekResult(inputs, today, now, yesterday, windowStart, recordedTotal);
    }
    let older: SafeToSpendTxnRow[];
    try {
        older = await fetchTransactions(client, userId, weekStart.toISOString(), windowStart.toISOString());
    } catch (err) {
        console.warn('[weekly] last week\'s older transactions read failed:', err instanceof Error ? err.message : err);
        return deriveLastWeekResult(inputs, today, now, yesterday, windowStart, recordedTotal);
    }
    // Both lists are newest first and `older` ends where `inputs.transactions` begins.
    const whole: SafeToSpendInputs = { ...inputs, transactions: [...(inputs.transactions ?? []), ...older] };
    return deriveLastWeekResult(whole, today, now, deriveYesterday(whole, today, now), weekStart, recordedTotal);
}

/**
 * Fetch everything deriveSafeToSpend needs (except `now`), mirroring
 * hooks/useDashboardData.ts: the profile, transactions from the start of the
 * calendar month or pay cycle (whichever is earlier), active subscriptions,
 * visible bank accounts → liquid cash, and owned + joined-shared goals with the
 * viewer's shared-goal priorities. Throws on a failed critical read (see the
 * failure policy at the top of the file).
 */
export async function loadSafeToSpendInputs(
    client: SupabaseLike,
    userId: string,
    opts: LoadSafeToSpendOptions = {},
): Promise<LoadedSafeToSpendInputs> {
    const now = opts.now ?? new Date();

    // Round 1: everything that doesn't depend on the profile.
    const profilePromise = fetchProfile(client, userId);
    const subsPromise = client
        .from('subscriptions')
        .select(STS_SUBSCRIPTION_COLUMNS)
        .eq('user_id', userId)
        // Active rows PLUS a BNPL plan that just finished (audit B5): billing
        // flips it inactive before its final charge posts. Same filter string as
        // the dashboard — see engineSubscriptionsFilter.
        .or(engineSubscriptionsFilter(now));
    const bankPromise = client
        .from('bank_accounts')
        .select(STS_BANK_COLUMNS)
        .eq('user_id', userId)
        .eq('is_hidden', false);
    const goalsPromise = loadGoalReserveInputs(userId);
    // A missing table = no plans; any other failure rejects (see the header). The
    // dashboard makes this same call, so both read the same rows.
    const plansPromise = loadActiveSpendPlans(client, userId, now);
    // Every other bill table (review 2026-10-28 finding 4). Rejects on a failed
    // read, like the subscriptions read: a missing bill would read as spendable.
    const commitmentSourcesPromise = fetchCommitmentSources(client, userId);
    // Never rejects: an unreadable amount is 0 (lib/keptAside.ts).
    const keptAsidePromise = fetchKeptAside(client, userId);

    const [profile, subsRes, bankRes, goalInputs, spendPlans, commitmentSources, keptAside] = await Promise.all([
        profilePromise,
        subsPromise,
        bankPromise,
        goalsPromise,
        plansPromise,
        commitmentSourcesPromise,
        keptAsidePromise,
    ]);
    if (subsRes.error) throw new Error(`safe-to-spend subscriptions read failed: ${subsRes.error.message}`);
    if (bankRes.error) throw new Error(`safe-to-spend bank_accounts read failed: ${bankRes.error.message}`);
    const subscriptions = (subsRes.data ?? []) as SafeToSpendSubscription[];
    // No profile currency = no home currency to reserve in; GBP is the app default.
    const commitments = await loadCommitmentInventory(client, userId, {
        homeCurrency: profile?.currency_code || 'GBP',
        subscriptions,
        now,
        getRate: getExchangeRate,
        sources: Promise.resolve(commitmentSources),
    });

    // Round 2: the transaction window depends on the pay cycle. The engine only
    // reads cycleStart → now; the calendar-month bound keeps parity with the
    // dashboard's month totals for callers that also sum the month.
    const payCycle = getPayCycle(profile, now);
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const since = new Date(Math.min(startOfMonth.getTime(), payCycle.cycleStart.getTime()));
    const transactions = await fetchTransactions(client, userId, since.toISOString());
    // Plan state only (never an engine input): the comeback's / yesterday's days that
    // fall before `since`. Same helper the dashboard calls with its own window start.
    const planHistory = await fetchPlanHistoryTransactions(client, userId, { rows: spendPlans, now, windowStart: since });
    const walletKnown = await resolveWalletKnown(client, userId, {
        walletBalance: manualWalletFromProfile(profile),
        transactions,
    });

    const built = buildSafeToSpendInputs({
        profile,
        transactions,
        subscriptions,
        commitments,
        bankAccounts: (bankRes.data ?? []) as SafeToSpendBankRow[],
        goals: goalInputs.goals,
        goalPriorityPrefs: goalInputs.prefs,
        goalContributions: goalInputs.contributions,
        reserveForTargets: goalInputs.reserveForTargets,
        walletKnown,
        keptAside,
        spendPlans,
        planHistory,
        now,
    });
    // Catch-up pilot: say whose inputs these are only when declared "nothing spent" days exist, so
    // computeSafeToSpend can check them against this account. With the flag off nothing is ever held and the
    // inputs are exactly what they were.
    return getCurrentDeclaredNoSpendDays() !== undefined ? { ...built, userId } : built;
}

/**
 * Run the engine over loaded inputs. Every consumer goes through this (or
 * loadSafeToSpend) rather than calling deriveSafeToSpend itself, so the guard
 * test can pin "only the dashboard and this file call the engine".
 */
export function computeSafeToSpend(
    inputs: LoadedSafeToSpendInputs,
    now: Date = new Date(),
): SafeToSpendResult {
    // Catch-up check-ins: the same declared "nothing spent" days the Home figure uses (undefined with the flag off,
    // so the inputs are exactly what they were). The explicit key wins only when the caller did not set one.
    const noSpendDays = inputs.noSpendDays ?? getCurrentDeclaredNoSpendDays(inputs.userId);
    return deriveSafeToSpend(noSpendDays ? { ...inputs, noSpendDays, now } : { ...inputs, now });
}

/** Convenience: load the inputs and run the engine. */
export async function loadSafeToSpend(
    client: SupabaseLike,
    userId: string,
    now: Date = new Date(),
): Promise<SafeToSpendResult> {
    const inputs = await loadSafeToSpendInputs(client, userId, { now });
    return computeSafeToSpend(inputs, now);
}
