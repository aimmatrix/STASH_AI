/**
 * Self-contained builder for the Solon/Atlas financial context.
 *
 * This module reproduces the exact gather performed by the text chat screen
 * (`app/assistant/[id].tsx::fetchContext`) and returns the snake_case
 * `AtlasFinancialContext` directly, so the voice call (`app/solon-call.tsx`)
 * can feed the SAME brain + data the text Solon chat uses via
 * `getAtlasResponse(history, context, message, 'solon')`.
 *
 * It deliberately duplicates the two rollup fetchers (cashflow-summary,
 * net-worth) and their 60s in-memory caches from the chat screen so this
 * module has no dependency on that screen. The chat screen keeps its own
 * copies; the caches are independent (each call site warms its own).
 *
 * RESILIENCE: `buildAtlasContext` must NEVER throw. The entire gather is
 * wrapped in try/catch and degrades to a minimal valid context on failure
 * (zeros / empty arrays, `$`/`USD` defaults), so a voice call still works
 * with partial or no data. The rollup fetchers are already null-safe and
 * every optional source is omitted/zeroed rather than allowed to crash.
 */

import type { AtlasFinancialContext } from './gemini_v2';
import { currencyMinorUnitFactor } from '../constants/Currencies';
import { resolveCurrencyPair } from './currencyPair';
import { supabase } from './supabase';
import { fetchGoalsForAiContext } from './aiGoalsFetch';
import { fetchGoalPriorityPrefs } from './goals';
import { resolveGoalPriority } from './goalPriority';
import { goalHoldPerDayForAtlas } from './goalReserve';
import { fetchGoalPlans } from './goalPlans';
import { goalPlanFactsForAtlas } from './goalCoach/atlasFacts';
import { localDayKey } from './goalCoach/schedule';
import { buildAtlasPlansContext } from './atlasPlansContext';
import { coerceGoalKind } from './goalEvents';
import { isCountableSpend, isForeignLinkedTxn } from './transactionFilters';
import { buildCategorySpendingHistory } from './categorySpendingHistory';
import { hasIncomeEstimate, isIrregularFrequency } from '../utils/paydayLogic';
import { computeSafeToSpend, loadSafeToSpendInputs, type LoadedSafeToSpendInputs } from './safeToSpendInputs';
import { weeklyAiFigures } from './weeklySafeToSpend';
import { effectiveIncomeMode, incomeModeAiContextLine, type IncomeMode } from './incomeMode';
import { runwayAiContextLine } from './runway';
import { loadActiveRunwayState } from './runwayStore';
import type { CashflowSummary } from '../hooks/useCashflowSummary';
import type { NetWorthResponse } from '../hooks/useNetWorth';
import { manualWalletFromProfile } from './wallet';
import { resolveStretchEnd } from './stretchHorizon';
import { promptSafeName, resolvePreferredName } from './preferredName';

/** The name sent to the AI: preferred name, prompt-safe, '' when none. */
export function aiUserNameFrom(
    profile: { nickname?: string | null; full_name?: string | null } | null | undefined,
): string {
    return promptSafeName(resolvePreferredName(profile)) ?? '';
}

/* ------------------------------------------------------------------ *
 * Rollup fetchers + 60s caches (copied from app/assistant/[id].tsx so
 * this module is self-contained — see file header).
 * ------------------------------------------------------------------ */

const CHAT_CASHFLOW_CACHE_TTL_MS = 60 * 1000;
interface ChatCashflowCacheEntry { data: CashflowSummary; timestamp: number }
const chatCashflowCache: Map<string, ChatCashflowCacheEntry> = new Map();

async function fetchCashflowForChatContext(userId: string): Promise<CashflowSummary | null> {
    const cached = chatCashflowCache.get(userId);
    if (cached && Date.now() - cached.timestamp < CHAT_CASHFLOW_CACHE_TTL_MS) {
        return cached.data;
    }
    try {
        const { data, error } = await supabase.functions.invoke<CashflowSummary>(
            'cashflow-summary',
            { body: { cycle: 'current' } },
        );
        if (error || !data) return cached?.data ?? null;
        chatCashflowCache.set(userId, { data, timestamp: Date.now() });
        return data;
    } catch {
        return cached?.data ?? null;
    }
}

const CHAT_NET_WORTH_CACHE_TTL_MS = 60 * 1000;
interface ChatNetWorthCacheEntry { data: NetWorthResponse; timestamp: number }
const chatNetWorthCache: Map<string, ChatNetWorthCacheEntry> = new Map();

async function fetchNetWorthForChatContext(userId: string): Promise<NetWorthResponse | null> {
    const cached = chatNetWorthCache.get(userId);
    if (cached && Date.now() - cached.timestamp < CHAT_NET_WORTH_CACHE_TTL_MS) {
        return cached.data;
    }
    try {
        const { data, error } = await supabase.functions.invoke<NetWorthResponse>(
            'net-worth',
            { body: { window: '30d' } },
        );
        if (error || !data) return cached?.data ?? null;
        chatNetWorthCache.set(userId, { data, timestamp: Date.now() });
        return data;
    } catch {
        return cached?.data ?? null;
    }
}

/* ------------------------------------------------------------------ *
 * Minimal valid fallback context. Voice must still work with no data.
 * `currencySymbol` / `currencyCode` are overridable so a partial gather
 * (profile loaded, later read failed) can still honour the user's region.
 * ------------------------------------------------------------------ */

function minimalContext(
    currencySymbol = '',
    currencyCode = '',
    region = 'Unknown',
    userName = '',
    missing: string[] = ['all'],
): AtlasFinancialContext {
    return {
        // Every number below is a placeholder, not a reading. Saying so is the
        // whole point: without it the model quotes a £0 balance as fact.
        data_incomplete: missing.length > 0,
        data_incomplete_fields: missing,
        wallet_balance: 0,
        monthly_income: 0,
        currency_symbol: currencySymbol,
        currency_code: currencyCode,
        region,
        // Unknown, not "£0 left": null omits the key from the model payload.
        safe_to_spend_today: null,
        true_safe_to_spend: 0,
        // Same for the month's spend: never a fake "£0 spent".
        spent_this_month: null,
        total_locked_in_pots: 0,
        upcoming_obligations_total: 0,
        pots: [],
        goals: [],
        upcoming_obligations: [],
        all_obligations: [],
        subscriptions: [],
        user_name: userName,
        is_irregular_income: false,
        has_income_estimate: false,
        stretch_horizon_days: 30,
        income_mode: 'salary',
        income_mode_note: null,
        runway_note: null,
        total_credit_limit_minor: 0,
        total_credit_used_minor: 0,
        cards_with_payment_due_soon: 0,
        next_card_payment_date: null,
        next_card_payment_minor: null,
        card_spend_30d_minor: 0,
        top_card_category_30d: null,
        active_card_alerts: [],
        cycle_expenses_minor: 0,
        cycle_income_minor: 0,
        cycle_days_remaining: 0,
        top_growing_category: null,
        top_growing_category_delta_pct: null,
        net_worth_minor: undefined,
        net_worth_liquid_minor: undefined,
        net_worth_debt_minor: undefined,
        net_worth_change_30d_minor: null,
        net_worth_change_30d_pct: null,
        cards: [],
        cash_accounts: [],
        debit_cards: [],
        debts: [],
        category_spending_history: null,
    };
}

/* ------------------------------------------------------------------ *
 * Local narrowing types for the alert discriminated union, mirroring
 * the AtlasFinancialContext.active_card_alerts element type. Kept local
 * so we don't depend on the chat screen's `FinancialContext` type.
 * ------------------------------------------------------------------ */

type CardAlert = NonNullable<AtlasFinancialContext['active_card_alerts']>[number];
type CardAlertType = CardAlert['alert_type'];
type CardAlertSeverity = CardAlert['severity'];

/**
 * Build the snake_case `AtlasFinancialContext` for `userId`, faithfully
 * replicating the text chat's `fetchContext` gather (9 parallel reads, the
 * month/cycle transactions query, the per-card 30d transactions query, the
 * cashflow + net-worth rollups, and all derivations) followed by the
 * camelCase→snake_case mapping performed at the `getAtlasResponse` call site.
 *
 * NEVER throws — degrades to a minimal valid context on any failure.
 */
export async function buildAtlasContext(userId: string): Promise<AtlasFinancialContext> {
    if (!userId) return minimalContext();

    // Captured from the profile so a mid-gather failure can still honour the
    // user's currency/region in the fallback context.
    // Unknown stays '' (never '$'/'USD'): the server then resolves the profile.
    let currencySymbol = '';
    let currencyCode = '';
    let region = 'Unknown';
    let firstName = '';

    // Every read below fails soft (a null/empty result rather than a throw), and
    // a swallowed failure is indistinguishable from a genuine zero once it
    // reaches the model. This ledger names each one that failed so the prompt
    // can say "I can't see your goals right now" instead of "you have no goals".
    const missing: string[] = [];
    const noteMissing = (field: string) => {
        if (!missing.includes(field)) missing.push(field);
    };

    try {
        // Fetch all data in parallel
        const fourteenDaysAgo = new Date();
        fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 14);
        const [profileRes, potsRes, goalsRes, obligationsRes, subsRes, cardsRes, alertsRes, cashAccountsRes, debitCardsRes, debtPotsRes] = await Promise.all([
            supabase
                .from('profiles')
                .select('monthly_income, monthly_budget, manual_wallet_balance, wallet_balance, currency_symbol, currency_code, region, full_name, nickname, pay_day, next_payday, working_days_only, pay_frequency, stretch_horizon_days, income_mode')
                .eq('id', userId)
                .single(),
            supabase
                .from('pots')
                .select('name, amount_locked')
                .eq('user_id', userId)
                .neq('goal_type', 'debt_payoff'),
            // Owned + joined-shared goals (see lib/aiGoalsFetch). Querying
            // .eq('user_id') alone would drop goals the user contributes to but
            // doesn't own, hiding real commitments from Atlas.
            // `priority` and `is_shared` come along so Atlas can lead with the
            // goals the user marked HIGH — and stay quiet about LOW ones. Shared
            // goals resolve against the viewer's goal_member_prefs below.
            fetchGoalsForAiContext<{ id: string; name: string; target_amount: number; current_amount: number; target_date: string | null; is_shared: boolean | null; priority?: string | null; kind?: string | null; currency_code?: string | null }>(
                userId,
                'id, name, target_amount, current_amount, target_date, is_shared',
                // `priority`, `kind` and `currency_code` are requested separately so a
                // pre-migration DB drops them instead of failing the whole goals
                // fetch and leaving Atlas blind to the user's goals.
                ['priority', 'kind', 'currency_code'],
            ),
            supabase
                .from('obligations')
                .select('name, total_amount, next_due_date, frequency')
                .eq('user_id', userId)
                .eq('is_active', true)
                .order('next_due_date', { ascending: true }),
            // Billing-schedule columns included so deriveSafeToSpend can
            // reserve upcoming charges exactly like the dashboard fetch does.
            supabase
                .from('subscriptions')
                .select('merchant, amount, cycle, billing_day, next_billing_date, is_active, is_sample, currency_code, is_bnpl, bnpl_installment_count, bnpl_installments_paid')
                .eq('user_id', userId)
                .eq('is_active', true),
            // Credit cards live in bank_accounts with account_type='CREDIT_CARD'.
            // We only want non-hidden cards. balance_minor here is DEBT, not cash.
            // Full per-card detail is forwarded to Atlas so it can answer
            // single-card questions ("what's on my Amex?", "due date on
            // my Visa?") rather than only see aggregates.
            supabase
                .from('bank_accounts')
                .select('id, account_name, card_name, card_network, account_number_last4, is_manual, currency, balance_minor, credit_limit_minor, available_credit_minor, payment_due_date, minimum_payment_minor, last_statement_balance_minor, last_statement_date, apr')
                .eq('user_id', userId)
                .eq('account_type', 'CREDIT_CARD')
                .eq('is_hidden', false),
            // Active smart card alerts — undismissed, last 14d.
            // Populated by `notify-card-alerts`. Atlas uses these
            // to open with the most critical one.
            supabase
                .from('card_alerts')
                .select('alert_type, severity, title, body')
                .eq('user_id', userId)
                .is('dismissed_at', null)
                .gte('created_at', fourteenDaysAgo.toISOString())
                .order('created_at', { ascending: false }),
            // Non-card cash accounts (current, savings, manual cash).
            // balance_minor is CASH (positive = available). Hidden
            // accounts are excluded so they don't bias Atlas's
            // per-account answers. institution_name joins through
            // bank_connections so Atlas can refer to "Monzo current
            // account", "Chase savings", etc.
            supabase
                .from('bank_accounts')
                .select('id, account_name, account_type, account_number_last4, is_manual, currency, balance_minor, overdraft_minor, apr, bank_connections(institution_name)')
                .eq('user_id', userId)
                .neq('account_type', 'CREDIT_CARD')
                .neq('account_type', 'DEBIT_CARD')
                .eq('is_hidden', false),
            // Debit cards live in bank_accounts with account_type='DEBIT_CARD'.
            // Currently only manual; TrueLayer Open Banking surfaces the
            // underlying account, not a debit-card row. balance_minor here
            // is CASH (positive = available). Atlas treats this list
            // separately from cash_accounts so it can answer
            // "how much is on my Halifax debit?" precisely.
            supabase
                .from('bank_accounts')
                .select('id, account_name, card_name, card_network, account_number_last4, is_manual, currency, balance_minor, available_balance_minor, bank_connections(institution_name)')
                .eq('user_id', userId)
                .eq('account_type', 'DEBIT_CARD')
                .eq('is_hidden', false),
            // Debt pots — `pots` rows with goal_type='debt_payoff'. The savings
            // query above deliberately EXCLUDES these (a debt is not money
            // saved), so they need their own read. amount_locked here is the
            // remaining principal in MAJOR units, exactly like a savings pot;
            // interest_rate is the annual rate as a percentage.
            supabase
                .from('pots')
                .select('id, name, amount_locked, interest_rate, minimum_payment, strategy')
                .eq('user_id', userId)
                .eq('goal_type', 'debt_payoff'),
        ]);

        // Name every read that came back with an error. Nothing here changes
        // control flow — the derivations below still degrade exactly as before.
        if (profileRes.error || !profileRes.data) noteMissing('profile');
        if (potsRes.error) noteMissing('pots');
        if (!goalsRes) noteMissing('goals');
        if (obligationsRes.error) noteMissing('obligations');
        if (subsRes.error) noteMissing('subscriptions');
        if (cardsRes.error) noteMissing('credit_cards');
        if (alertsRes.error) noteMissing('card_alerts');
        if (cashAccountsRes.error) noteMissing('cash_accounts');
        if (debitCardsRes.error) noteMissing('debit_cards');
        if (debtPotsRes.error) noteMissing('debts');

        const profile = profileRes.data;
        const pots = potsRes.data;
        // Resolve each goal's priority for THIS viewer (shared goals prefer
        // their pref row) before it reaches the model.
        const priorityPrefs = await fetchGoalPriorityPrefs(userId);
        const goals = (goalsRes ?? []).map((g) => ({
            // The id lets the model context match a goal to the safe-to-spend
            // engine's hold for it (goal_hold_per_day below); never sent to the model.
            id: g.id,
            name: g.name,
            target_amount: g.target_amount,
            current_amount: g.current_amount,
            target_date: g.target_date,
            is_shared: g.is_shared,
            priority: resolveGoalPriority(g, priorityPrefs),
            // Lets buildFinancialContext swap months-remaining for the
            // countdown + per-week figure an event is actually judged on.
            kind: coerceGoalKind(g.kind),
            currency_code: g.currency_code ?? null,
        }));
        const obligations = obligationsRes.data;
        const subscriptions = subsRes.data ?? [];
        const cards = (cardsRes.data ?? []) as {
            id: string;
            account_name: string | null;
            card_name: string | null;
            card_network: 'visa' | 'mastercard' | 'amex' | 'other' | null;
            account_number_last4: string | null;
            is_manual: boolean | null;
            currency: string;
            balance_minor: number | null;
            credit_limit_minor: number | null;
            available_credit_minor: number | null;
            payment_due_date: string | null;
            minimum_payment_minor: number | null;
            last_statement_balance_minor: number | null;
            last_statement_date: string | null;
            apr: number | null;
        }[];
        // Supabase types this join as an array even when the FK is
        // 1:1, so accept both shapes and normalise to one object.
        const cashAccountRows = (cashAccountsRes.data ?? []) as unknown as {
            id: string;
            account_name: string | null;
            account_type: string | null;
            account_number_last4: string | null;
            is_manual: boolean | null;
            currency: string;
            balance_minor: number | null;
            // Agreed overdraft limit (MINOR units, nullable) and the account's
            // overdraft EAR. Both feed Atlas's `overdrafts` section only.
            overdraft_minor: number | null;
            apr: number | null;
            bank_connections:
                | { institution_name: string | null }
                | { institution_name: string | null }[]
                | null;
        }[];
        const debitCardRows = (debitCardsRes.data ?? []) as unknown as {
            id: string;
            account_name: string | null;
            card_name: string | null;
            card_network: 'visa' | 'mastercard' | 'amex' | 'other' | null;
            account_number_last4: string | null;
            is_manual: boolean | null;
            currency: string;
            balance_minor: number | null;
            available_balance_minor: number | null;
            bank_connections:
                | { institution_name: string | null }
                | { institution_name: string | null }[]
                | null;
        }[];

        // Capture currency/region/name as soon as the profile is available so
        // any later failure still degrades to a region-correct fallback.
        const resolvedCurrency = resolveCurrencyPair(profile?.currency_symbol, profile?.currency_code);
        currencySymbol = resolvedCurrency.symbol;
        currencyCode = resolvedCurrency.code;
        region = profile?.region ?? 'Unknown';
        firstName = aiUserNameFrom(profile);

        // Filter + narrow card alerts to the discriminated-union type
        // we forward to Atlas. Defensive against unexpected DB values.
        const validAlertTypes: readonly CardAlertType[] = [
            'utilization',
            'sub_price_increase',
            'overdue_payment',
        ];
        const validSeverities: readonly CardAlertSeverity[] = [
            'info',
            'warning',
            'critical',
        ];
        const rawAlerts = (alertsRes.data ?? []) as {
            alert_type: string;
            severity: string;
            title: string;
            body: string;
        }[];
        const activeCardAlerts: CardAlert[] = rawAlerts
            .filter(a => validAlertTypes.includes(a.alert_type as CardAlertType))
            .filter(a => validSeverities.includes(a.severity as CardAlertSeverity))
            .map(a => ({
                alert_type: a.alert_type as CardAlertType,
                severity: a.severity as CardAlertSeverity,
                title: a.title,
                body: a.body,
            }));

        // Fetch spending. We need calendar-month spend for AI
        // context ("you've spent X this month") AND pay-cycle
        // spend for safe-to-spend math (which must spread the
        // remaining budget across days-until-the-user's-next-payday).
        const now = new Date();
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        // Shared loader (lib/safeToSpendInputs.ts): the SAME transactions
        // (full column set), subscriptions, visible bank accounts and goals the
        // dashboard feeds the engine, so voice Solon can never quote a figure
        // the hero disagrees with (audit 2026-09-29 B1). The window is the
        // same month-or-cycle start as before, so `spent` below is unchanged
        // apart from now honouring exclude_from_budget / card repayments.
        let stsInputs: LoadedSafeToSpendInputs | null = null;
        // True when the loader threw: `spent` below is then a placeholder, not a
        // real £0, and goes to the model as null (omitted) — see the return.
        let spendUnknown = false;
        try {
            stsInputs = await loadSafeToSpendInputs(supabase, userId, { now });
        } catch (error) {
            spendUnknown = true;
            // A failed spend read makes spent_this_month AND safe-to-spend
            // fiction — fail closed on both and let the ledger name them.
            noteMissing('transactions');
            noteMissing('safe_to_spend_today');
            if (__DEV__) console.warn('buildAtlasContext: safe-to-spend inputs failed; spend figures marked incomplete:', error);
        }
        const transactions = stsInputs?.transactions ?? [];

        // Internal transfers (Manual Stash / Goal) and foreign-currency
        // linked-account rows are excluded exactly like the dashboard's
        // month total, so "spent this month" can't disagree with it.
        const homeCurrency: string | null = (profile as any)?.currency_code || null;
        const realSpend = transactions.filter(
            t => isCountableSpend(t) && !isForeignLinkedTxn(t, homeCurrency),
        );
        const spent = realSpend
            .filter(t => new Date(t.created_at) >= startOfMonth)
            .reduce((sum, t) => sum + Math.abs(Number(t.amount)), 0);
        const totalLocked = pots?.reduce((sum, p) => sum + p.amount_locked, 0) ?? 0;

        // Wallet balance (manual_wallet_balance with legacy fallback)
        const walletBalance = manualWalletFromProfile(profile);

        const income = profile?.monthly_income ?? 0;
        const isIrregularIncome = isIrregularFrequency((profile as any)?.pay_frequency);
        const hasEstimate = hasIncomeEstimate(profile);
        const stretchHorizonDays = resolveStretchEnd(profile as any, now).daysLeft;

        // THE single source of truth for daily safe-to-spend
        // (lib/safeToSpend.ts) — the same call the dashboard
        // (useDashboardData) and text Atlas (useChatContext /
        // app/assistant/[id].tsx) make, with the same subscription reserve,
        // foreign-currency exclusion and liquid-cash cap, so voice Solon can
        // never quote a different figure than the screen shows (audit F7).
        // Strict on purpose: a runway read that FAILS must not fall back to the
        // non-runway figure (a runway user would be quoted a number the
        // dashboard never shows). But a failed read must not sink the whole
        // context either — degrade the two spend figures alone and let the
        // ledger name them, like every other read in this gather.
        let activeRunway: Awaited<ReturnType<typeof loadActiveRunwayState>> = null;
        let runwayUnavailable = false;
        try {
            activeRunway = await loadActiveRunwayState(userId, true);
        } catch (error) {
            runwayUnavailable = true;
            noteMissing('runway');
            noteMissing('safe_to_spend_today');
            noteMissing('true_safe_to_spend');
            if (__DEV__) console.warn('buildAtlasContext: runway read failed; spend figures marked incomplete:', error);
        }
        const derivedSafe = runwayUnavailable || activeRunway || !stsInputs
            ? null
            : computeSafeToSpend(stsInputs, now);
        // Per-goal pace the ENGINE holds (budget mode: the per-cycle hold spread
        // over the cycle; stretch mode: the legacy per-day line), scaled by the cap
        // and limited to what the headline actually loses (goalHoldToday: the cash
        // side holds less than the cap when cash is short), so it is what is
        // really taken off, not what the goal asked for. Atlas's days-to-goal
        // then matches the dashboard. Omitted when there is no engine
        // result, and when the user opted out of reserving (sts_reserve_basis =
        // false): the engine reports the targets' ask but holds none of it, so
        // there is no held pace to quote. See goalHoldPerDayForAtlas.
        const reserveForTargets = stsInputs?.reserveForTargets !== false;
        const goalHoldPerDay = goalHoldPerDayForAtlas(derivedSafe, reserveForTargets);
        // The viewer's accepted goal plans + checked capacity (same builder as
        // text Atlas), so voice explains code-computed amounts, never invents them.
        const goalPlanFacts = goalPlanFactsForAtlas({
            goals,
            plans: await fetchGoalPlans(userId, goals.map((g) => g.id)),
            stsInputs: runwayUnavailable || activeRunway ? null : stsInputs,
            homeCurrency: homeCurrency || stsInputs?.homeCurrency || 'GBP',
            todayKey: localDayKey(now),
            now,
        });
        // Planned days, the room to plan today, the comeback and whether plans exist for
        // this user, from the SAME engine result: the builder text Atlas uses too
        // (app/assistant/[id].tsx), so the two never describe different plans. {} when
        // unknown (the runway read failed, or the spend inputs never loaded).
        const plansContext = buildAtlasPlansContext({
            result: derivedSafe,
            inputs: stsInputs,
            activeRunway: !!activeRunway,
            runwayUnknown: runwayUnavailable,
            now,
            currencyCode: homeCurrency,
        });
        // null = UNKNOWN (runway read failed, or the spend inputs never loaded so
        // no figure could be derived). Never a 0 placeholder: the model would
        // quote "£0 left today" as fact. The payload builder omits the key and
        // the ledger (noteMissing above) already names it.
        const safeToSpend: number | null = runwayUnavailable
            ? null
            : (activeRunway?.todaySafeToSpend ?? derivedSafe?.safeToSpend ?? null);
        if (safeToSpend === null && !runwayUnavailable) noteMissing('safe_to_spend_today');
        // The day's whole allowance before today's spending (safeToSpend is
        // what is LEFT today); null when the runway read failed.
        const dailyAllowance = runwayUnavailable ? null : (activeRunway?.dailyAllowance ?? derivedSafe?.dailyAllowance ?? null);
        // Today's spend against THAT allowance: discretionary only (tracked bills
        // excluded, as the engine excludes them from the daily drain).
        const spentTodayDiscretionary = runwayUnavailable
            ? null
            : (activeRunway ? activeRunway.everydaySpentToday : (derivedSafe?.todaySpending ?? null));

        // Active lump-sum runway, if any. Best-effort and null-safe: a user
        // without one (or before the migration is applied) is unaffected.
        const runwayNote = runwayAiContextLine(activeRunway);

        // Upcoming obligations (due within 30 days)
        const todayMidnight = new Date(); todayMidnight.setHours(0, 0, 0, 0);
        const horizon = new Date(todayMidnight); horizon.setDate(horizon.getDate() + 30);

        const obligationsList = (obligations ?? []).map(o => ({
            name: o.name,
            total_amount: Number(o.total_amount),
            next_due_date: o.next_due_date,
            frequency: o.frequency,
        }));

        const upcomingObs = obligationsList.filter(o => {
            const due = new Date(o.next_due_date);
            return due >= todayMidnight && due <= horizon;
        });
        const upcomingObsTotal = upcomingObs.reduce((sum, o) => sum + o.total_amount, 0);

        // True safe-to-spend: what's left in the wallet after covering imminent bills
        // Clamped like every other spendable figure: a negative spendable is
        // "nothing to spend", never a number the affordability prompt can use.
        const trueSafeToSpend = runwayUnavailable ? 0 : Math.max(0, activeRunway?.spendableRemaining ?? (walletBalance - upcomingObsTotal));

        // Credit-card aggregates. balance_minor here is DEBT, not cash.
        const totalCreditLimitMinor = cards.reduce(
            (sum, c) => sum + (Number(c.credit_limit_minor) || 0),
            0,
        );
        const totalCreditUsedMinor = cards.reduce(
            (sum, c) => sum + (Number(c.balance_minor) || 0),
            0,
        );

        const dueSoonCutoff = new Date(todayMidnight);
        dueSoonCutoff.setDate(dueSoonCutoff.getDate() + 14);
        const cardsWithPaymentDueSoon = cards.filter(c => {
            if (!c.payment_due_date) return false;
            const due = new Date(c.payment_due_date);
            return due >= todayMidnight && due <= dueSoonCutoff;
        }).length;

        const upcomingDueCards = cards
            .filter(c => c.payment_due_date && new Date(c.payment_due_date) >= todayMidnight)
            .sort((a, b) => new Date(a.payment_due_date as string).getTime() - new Date(b.payment_due_date as string).getTime());
        const nextDueCard = upcomingDueCards[0];
        const nextCardPaymentDate: string | null = nextDueCard?.payment_due_date ?? null;
        const nextCardPaymentMinor: number | null = nextDueCard?.minimum_payment_minor ?? null;

        // 30-day card-spend aggregates. We fetch transactions for
        // BOTH credit and debit card IDs in one query, then split
        // the rollups: credit-only totals feed the aggregate
        // credit_cards block (the historical fields), while the
        // per-card maps cover both types so Atlas can answer
        // single-card questions for either ("Amex this month?",
        // "Halifax debit this month?") without re-fetching.
        const creditCardIds = cards.map(c => c.id).filter((id): id is string => !!id);
        const debitCardIds = debitCardRows.map(d => d.id).filter((id): id is string => !!id);
        const allCardIds = [...creditCardIds, ...debitCardIds];
        const creditIdSet = new Set(creditCardIds);
        // Per-card currency lookup — each card's own currency (not the user's
        // primary currency_code) so a transaction's minor-unit derivation uses
        // the right minor-unit factor (e.g. an OMR card is x1000, not x100).
        const cardCurrencyById = new Map<string, string>();
        for (const c of cards) if (c.id) cardCurrencyById.set(c.id, c.currency || 'GBP');
        for (const d of debitCardRows) if (d.id) cardCurrencyById.set(d.id, d.currency || 'GBP');
        let cardSpend30dMinor = 0;
        let topCardCategory30d: string | null = null;
        const spendByCardId = new Map<string, number>();
        const topCategoryByCardId = new Map<string, string | null>();
        if (allCardIds.length > 0) {
            const thirtyDaysAgo = new Date();
            thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
            const { data: cardTxData } = await supabase
                .from('transactions')
                .select('amount, category, bank_account_id')
                .eq('user_id', userId)
                .in('bank_account_id', allCardIds)
                .lt('amount', 0)
                .gte('created_at', thirtyDaysAgo.toISOString());
            const cardTx = (cardTxData ?? []) as {
                amount: number;
                category: string | null;
                bank_account_id: string | null;
            }[];
            const creditCategoryTotals: Record<string, number> = {};
            const perCardCategoryTotals = new Map<string, Map<string, number>>();
            for (const t of cardTx) {
                const cardId = t.bank_account_id;
                const txCurrency = (cardId && cardCurrencyById.get(cardId)) || 'GBP';
                const minor = Math.round(Math.abs(Number(t.amount)) * currencyMinorUnitFactor(txCurrency));
                const cat = t.category || 'Other';
                // Credit-only aggregate fields keep their original
                // semantics (used by `card_spend_30d` / `top_card_category_30d`).
                if (cardId && creditIdSet.has(cardId)) {
                    cardSpend30dMinor += minor;
                    creditCategoryTotals[cat] = (creditCategoryTotals[cat] || 0) + minor;
                }
                if (!cardId) continue;
                spendByCardId.set(cardId, (spendByCardId.get(cardId) ?? 0) + minor);
                if (!perCardCategoryTotals.has(cardId)) {
                    perCardCategoryTotals.set(cardId, new Map());
                }
                const m = perCardCategoryTotals.get(cardId)!;
                m.set(cat, (m.get(cat) ?? 0) + minor);
            }
            const sortedCats = Object.entries(creditCategoryTotals).sort(([, a], [, b]) => b - a);
            topCardCategory30d = sortedCats[0]?.[0] ?? null;
            for (const [cardId, catMap] of perCardCategoryTotals) {
                const top = [...catMap.entries()].sort(([, a], [, b]) => b - a)[0]?.[0] ?? null;
                topCategoryByCardId.set(cardId, top);
            }
        }

        // Build the per-card list forwarded to Atlas. Sorted by
        // utilization descending so the most-stressed card sits
        // first — makes Atlas's prompt-side priority work cleanly.
        const cardsForAtlas = cards.map(c => {
            const limit = Number(c.credit_limit_minor) || 0;
            const used = Number(c.balance_minor) || 0;
            const utilization_pct = limit > 0
                ? Math.round((used / limit) * 100)
                : null;
            return {
                id: c.id,
                name: (c.card_name ?? c.account_name ?? 'Credit card').toString(),
                network: c.card_network,
                is_manual: c.is_manual === true,
                last4: c.account_number_last4,
                // Each card's own currency so Atlas formats per-card
                // amounts in the right symbol — vital for users with
                // a UK Amex AND a US Visa, etc.
                currency: c.currency,
                balance_minor: c.balance_minor,
                credit_limit_minor: c.credit_limit_minor,
                available_credit_minor: c.available_credit_minor,
                utilization_pct,
                apr: c.apr,
                last_statement_balance_minor: c.last_statement_balance_minor,
                last_statement_date: c.last_statement_date,
                minimum_payment_minor: c.minimum_payment_minor,
                payment_due_date: c.payment_due_date,
                spend_30d_minor: spendByCardId.get(c.id) ?? 0,
                top_category_30d: topCategoryByCardId.get(c.id) ?? null,
            };
        }).sort((a, b) => (b.utilization_pct ?? -1) - (a.utilization_pct ?? -1));

        // Build the per-cash-account list forwarded to Atlas.
        const cashAccountsForAtlas = cashAccountRows.map(a => {
            const conn = Array.isArray(a.bank_connections)
                ? a.bank_connections[0] ?? null
                : a.bank_connections;
            return {
                id: a.id,
                name: a.account_name ?? 'Account',
                account_type: a.account_type,
                institution: conn?.institution_name ?? null,
                is_manual: a.is_manual === true,
                last4: a.account_number_last4,
                balance_minor: a.balance_minor,
                currency: a.currency,
                // Arranged overdraft limit + EAR. Null for accounts with no
                // overdraft facility; Atlas's `overdrafts` section skips those
                // unless the balance is actually negative.
                overdraft_minor: a.overdraft_minor,
                apr: a.apr,
            };
        });

        // Build the per-debit-card list. Debit cards are cash you
        // can spend (positive balance) so they DON'T have a
        // utilization / credit-limit concept — but they DO have
        // per-card 30d spend, which is useful for "where did my
        // Halifax debit money go?" questions.
        const debitCardsForAtlas = debitCardRows.map(d => {
            const conn = Array.isArray(d.bank_connections)
                ? d.bank_connections[0] ?? null
                : d.bank_connections;
            return {
                id: d.id,
                name: (d.card_name ?? d.account_name ?? 'Debit card').toString(),
                network: d.card_network,
                institution: conn?.institution_name ?? null,
                is_manual: d.is_manual === true,
                last4: d.account_number_last4,
                balance_minor: d.balance_minor,
                available_balance_minor: d.available_balance_minor,
                currency: d.currency,
                spend_30d_minor: spendByCardId.get(d.id) ?? 0,
                top_category_30d: topCategoryByCardId.get(d.id) ?? null,
            };
        });

        // Debt pots. MAJOR units throughout (`amount_locked` /
        // `minimum_payment` are the same scale as a savings pot's
        // amount_locked, NOT minor units like the bank_accounts rows above).
        // `interest_rate` is the annual rate as a percentage (23.49 = 23.49%).
        const debtsForAtlas = ((debtPotsRes.data ?? []) as {
            id: string;
            name: string | null;
            amount_locked: number | null;
            interest_rate: number | null;
            minimum_payment: number | null;
            strategy: string | null;
        }[]).map(d => ({
            name: (d.name ?? 'Debt').toString().trim() || 'Debt',
            amount_locked: Number(d.amount_locked) || 0,
            interest_rate: d.interest_rate != null ? Number(d.interest_rate) : null,
            minimum_payment: d.minimum_payment != null ? Number(d.minimum_payment) : null,
            strategy: (d.strategy === 'snowball' || d.strategy === 'avalanche' ? d.strategy : null) as 'avalanche' | 'snowball' | null,
        }));

        // Cashflow Hub rollup — 60s cache. Atlas grounds
        // "where is my money going" / "save more" answers here.
        const cashflow = await fetchCashflowForChatContext(userId);
        if (!cashflow) noteMissing('cashflow');
        const cycleExpensesMinor = cashflow?.expenses.totalMinor ?? 0;
        const cycleIncomeMinor = cashflow?.income.actualMinor ?? 0;
        const cycleDaysRemaining = cashflow?.daysRemaining ?? 0;
        const topGrowingCategory = cashflow?.comparison?.topGrowingCategory?.category ?? null;
        const topGrowingCategoryDeltaPct = cashflow?.comparison?.topGrowingCategory?.deltaPct ?? null;

        // Net Worth Hub rollup — 60s cache. Atlas grounds
        // "how am I doing financially" / "what's my net worth"
        // answers and reinforces / diagnoses 30d direction.
        const netWorth = await fetchNetWorthForChatContext(userId);
        if (!netWorth) noteMissing('net_worth');
        const netWorthMinor = netWorth?.netWorthMinor ?? null;
        const netWorthLiquidMinor = netWorth?.liquidMinor ?? null;
        const netWorthDebtMinor = netWorth?.debtMinor ?? null;
        const netWorthChange30dMinor = netWorth?.change.change30d?.deltaMinor ?? null;
        const netWorthChange30dPct = netWorth?.change.change30d?.deltaPct ?? null;

        // Trailing 3-calendar-month per-category spend history — same dedicated
        // lightweight query the text chat uses, kept separate from the
        // cycle/month query above so it can't perturb safe-to-spend. Lets voice
        // Solon answer multi-month "where am I overspending" questions too.
        const historyStart = new Date(now.getFullYear(), now.getMonth() - 2, 1);
        const { data: historyTx, error: historyTxError } = await supabase
            .from('transactions')
            .select('amount, category, created_at')
            .eq('user_id', userId)
            .lt('amount', 0)
            .gte('created_at', historyStart.toISOString());
        if (historyTxError) noteMissing('spending_history');
        const categorySpendingHistory = buildCategorySpendingHistory(
            (historyTx ?? []) as { amount: number; category: string | null; created_at: string }[],
            now,
            3,
            currencyCode,
        );

        // camelCase → snake_case mapping (mirrors the getAtlasResponse call
        // site in app/assistant/[id].tsx). Returns AtlasFinancialContext directly.
        return {
            data_incomplete: missing.length > 0,
            data_incomplete_fields: missing,
            wallet_balance: walletBalance,
            monthly_income: income,
            currency_symbol: currencySymbol,
            currency_code: currencyCode,
            region,
            safe_to_spend_today: safeToSpend,
            // The week the home hero headlines. Absent with a runway (a per-day hero),
            // or when the figure could not be derived: left out, never sent as £0.
            safe_to_spend_week: weeklyAiFigures(derivedSafe?.weekly),
            daily_allowance: dailyAllowance,
            spent_today_discretionary: spentTodayDiscretionary,
            true_safe_to_spend: trueSafeToSpend,
            spent_this_month: spendUnknown ? null : spent,
            total_locked_in_pots: totalLocked,
            upcoming_obligations_total: upcomingObsTotal,
            pots: pots ?? [],
            goals: goals ?? [],
            reserve_for_targets: reserveForTargets,
            ...(goalHoldPerDay ? { goal_hold_per_day: goalHoldPerDay } : {}),
            ...(goalPlanFacts ? { goal_plan_facts: goalPlanFacts } : {}),
            ...plansContext,
            upcoming_obligations: upcomingObs,
            all_obligations: obligationsList,
            subscriptions: subscriptions.map(s => ({
                merchant: s.merchant,
                amount: Number(s.amount),
                cycle: s.cycle || 'monthly',
                currency_code: (s as { currency_code?: string | null }).currency_code ?? null,
            })),
            user_name: firstName,
            is_irregular_income: isIrregularIncome,
            has_income_estimate: hasEstimate,
            stretch_horizon_days: stretchHorizonDays,
            // How money actually reaches this user, so the assistant stops assuming
            // a salary. `income_mode_note` is the instruction the prompt renders.
            income_mode: effectiveIncomeMode(profile?.income_mode as IncomeMode | null | undefined),
            income_mode_note: incomeModeAiContextLine(profile?.income_mode as IncomeMode | null | undefined),
            // An active runway is the dominant frame for anyone running one:
            // "can I afford this" becomes "does this fit in today's number".
            runway_note: runwayNote,
            total_credit_limit_minor: totalCreditLimitMinor,
            total_credit_used_minor: totalCreditUsedMinor,
            cards_with_payment_due_soon: cardsWithPaymentDueSoon,
            next_card_payment_date: nextCardPaymentDate,
            next_card_payment_minor: nextCardPaymentMinor,
            card_spend_30d_minor: cardSpend30dMinor,
            top_card_category_30d: topCardCategory30d,
            active_card_alerts: activeCardAlerts,
            cycle_expenses_minor: cycleExpensesMinor,
            cycle_income_minor: cycleIncomeMinor,
            cycle_days_remaining: cycleDaysRemaining,
            top_growing_category: topGrowingCategory,
            top_growing_category_delta_pct: topGrowingCategoryDeltaPct,
            net_worth_minor: netWorthMinor ?? undefined,
            net_worth_liquid_minor: netWorthLiquidMinor ?? undefined,
            net_worth_debt_minor: netWorthDebtMinor ?? undefined,
            net_worth_change_30d_minor: netWorthChange30dMinor,
            net_worth_change_30d_pct: netWorthChange30dPct,
            cards: cardsForAtlas,
            cash_accounts: cashAccountsForAtlas,
            debit_cards: debitCardsForAtlas,
            debts: debtsForAtlas,
            category_spending_history: categorySpendingHistory,
        };
    } catch (error) {
        if (__DEV__) console.error('buildAtlasContext failed; using minimal context:', error);
        // Degrade to a minimal valid context. Use whatever profile fields we
        // managed to capture before the failure so currency/region stay right.
        // Keep whatever the gather already proved missing, and mark the rest
        // wholesale — every number in the minimal context is a placeholder.
        return minimalContext(currencySymbol, currencyCode, region, firstName, [...new Set([...missing, 'all'])]);
    }
}
