import { isSupportedLanguage } from '../../constants/i18n/languages';
/**
 * lib/plan/planPersist.ts
 *
 * Flush the weekly-plan draft onto the account. Ported from OnboardingFlow's
 * handleFinalSave, cut down to only what this flow actually collected:
 * balance, the date money has to last until, and the payments due before it.
 *
 * Everything here is idempotent: the UI shows "Account created · plan not
 * saved" on failure and calls savePlan again, so a partial first run must not
 * double a wallet or duplicate a bill.
 *
 * Spends from the spend step (D1 = A): the balance the student typed is what
 * they have NOW, with those spends already taken off. The spends are written
 * as expenses, and the Starting Balance row is balance + spends, so the ledger
 * nets back to the typed balance. They never go through the scanner's apply
 * path, which would take them off the wallet a second time.
 */

import { moneyKeptAside, parsePlanBudget } from './planBudget';
import { parseMoneyInput } from '../parseMoneyInput';
import { notifyProfileChanged } from '../profileEvents';
import { supabase } from '../supabase';
import { currencyCodeField, rememberWalletCurrency } from '../walletCurrency';
import type { PlanDraft } from '../../components/onboarding/plan/types';
import { categoryBudgetTotal, categoryTrackingLimits, isStarterAmounts, suggestCategoryBudget } from './planBudgetBuilder';
import { computePlan, daysBetweenIso } from './planMath';
import { ESTIMATE_ORIGIN_PREFIX, planDate } from '../plannedCashflows';
import { savePlanHomeToServer } from './planRecovery';
import { isSwipeRow, swipeCategoryBudget } from './swipeCards';
import { habitCategoryBudget, habitCount, habitRows, isHabitDraft, syncHabitPayments } from './swipeV3';
import { billsState, isEstimatedBillRow, isVNextDraft, parseReserve, syncBillPayments, vnextSaveProblem } from './planBills';
import { MAX_PLAN_SPENDS, isValidPlanSpend, spendMinorFactor, spendsTotal } from './planSpend';
import { STATEMENT_SCAN_SOURCE } from '../transactionSource';
import { TXN_EXTERNAL_ID_PREFIX, isDuplicateTxnInsertError } from '../txnIdempotency';

const STARTING_BALANCE_MERCHANT = 'Starting Balance';

/**
 * When a spend happened: local noon on its day, or now if that is earlier. A
 * spend dated today and saved in the morning would otherwise sit in the
 * future, where readers bounded by now skip it and it sorts above anything
 * logged later that morning.
 */
function spendCreatedAt(dateISO: string): string {
    return new Date(Math.min(new Date(`${dateISO}T12:00:00`).getTime(), Date.now())).toISOString();
}

export async function savePlan(
    userId: string,
    draft: PlanDraft,
    opts: { today: string },
): Promise<boolean> {
    try {
        const { today } = opts;
        if (isHabitDraft(draft)) {
            if (habitCount(draft.swipeAnswers) !== 6 || !draft.currencyConfirmed ||
                habitRows(draft, today).some(row => row.unit === null || !Number.isFinite(row.unit) || row.unit < 0 || row.unit > 10_000_000) ||
                daysBetweenIso(today, draft.endDate) > 182 || parseMoneyInput(draft.balanceText, draft.currencyCode) < 0 || parseMoneyInput(draft.balanceText, draft.currencyCode) > 10_000_000) throw new Error('plan_save_failed');
            draft = { ...draft, payments: syncHabitPayments(draft, today), paymentsMode: 'added' };
        }
        // vNext (lib/plan/planBills.ts): its bills are the answer; the dated rows
        // are rebuilt here from them, at the one place that writes them, and the
        // money kept outside the plan is its own field (never a budget). Its
        // category split comes from the budget step (VNextBudgetScreen) and is
        // checked against the plan below.
        const vnext = isVNextDraft(draft);
        let vnextBillsUnknown = false;
        if (vnext) {
            if (vnextSaveProblem(draft, today) !== null) throw new Error('plan_save_failed');
            draft = { ...draft, ...syncBillPayments(draft, today), budgetText: undefined, buildBudget: false };
            const state = billsState(draft.billsAnswer, draft.bills ?? [], today, draft.endDate, draft.currencyCode);
            vnextBillsUnknown = state === 'partial' || state === 'unknown';
        }
        // Locale-aware: "1.234,56" is 1234.56, not 1. An unparseable non-empty
        // balance means the draft is corrupt — never flush a guessed wallet.
        const balance = parseMoneyInput(draft.balanceText, draft.currencyCode);
        const budget = parsePlanBudget(draft.budgetText, balance, draft.currencyCode);
        if (budget === null) throw new Error('plan_save_failed');
        const protectedAmount = vnext
            ? parseReserve(draft.reserveText, balance, draft.currencyCode).amount
            : moneyKeptAside(balance, budget);
        const days = daysBetweenIso(today, draft.endDate);
        if (!draft.balanceText.trim() || !Number.isFinite(balance) ||
            !planDate(draft.endDate) || !Number.isFinite(days) || days <= 0 ||
            draft.paymentsMode === null) throw new Error('plan_save_failed');
        for (const payment of draft.payments) {
            if (!planDate(payment.due) || !payment.name.trim() || payment.name.trim().length > 120 ||
                !Number.isFinite(payment.amount) || payment.amount <= 0 || payment.amount > 10000000) {
                throw new Error('plan_save_failed');
            }
        }
        // A bad spend row is dropped, never a reason to fail the whole save.
        // So is a second row with the same id (the first wins): it would count
        // twice in the Starting Balance but land once, and the ledger would no
        // longer net back to the typed balance.
        const draftSpends = Array.isArray(draft.spends) ? draft.spends : [];
        const spendIds = new Set<string>();
        const spends = draftSpends.filter(s => {
            if (!isValidPlanSpend(s, today) || spendIds.has(s.id)) return false;
            spendIds.add(s.id);
            return true;
        }).slice(0, MAX_PLAN_SPENDS);
        if (spends.length !== draftSpends.length) {
            console.warn('[planPersist] dropped invalid spends', { dropped: draftSpends.length - spends.length });
        }

        const plan = computePlan({ today, balance, protectedAmount, endDate: draft.endDate,
            dateMode: draft.dateMode, payments: draft.payments, paymentsMode: draft.paymentsMode,
            ...(vnext ? { currencyCode: draft.currencyCode } : {}) });
        // The swipe variant (lib/plan/swipeCards.ts) never builds a budget on
        // screen: its category lines are whatever the user said yes to, so
        // they are derived here, at the one place that writes them, and they
        // do not have to add up to what is left (they are what the user
        // plans to spend OUT of it; the hero is untouched). A shortfall has no
        // per-category plan, as in the live flow.
        const swipe = draft.variant === 'swipe';
        // vNext: a split may plan less than is left, never more (VNextBudgetScreen). One that no
        // longer fits (the plan changed after it) is dropped rather than fail the save.
        const vnextBudget = vnext && plan.kind === 'estimate' && draft.categoryBudget && isStarterAmounts(draft.categoryBudget) &&
            Math.round(categoryBudgetTotal(draft.categoryBudget) * 100) <= Math.round((plan.left ?? 0) * 100)
            ? draft.categoryBudget : undefined;
        const categoryBudget = swipe
            ? (plan.kind === 'estimate' ? isHabitDraft(draft) ? habitCategoryBudget(draft, today) : swipeCategoryBudget(draft) : undefined)
            : vnext ? vnextBudget : draft.categoryBudget;
        if (draft.buildBudget && plan.kind === 'estimate' && !categoryBudget) throw new Error('budget_review_required');
        if (categoryBudget && (!isStarterAmounts(categoryBudget) || plan.kind !== 'estimate' ||
            (!swipe && !vnext && Math.round(categoryBudgetTotal(categoryBudget) * 100) !== Math.round((plan.left ?? 0) * 100)))) {
            throw new Error('budget_review_required');
        }
        const categoryLimits = categoryTrackingLimits(categoryBudget ?? suggestCategoryBudget(0),
            categoryBudget && draft.paymentsMode === 'added' ? plan.paymentsInPeriod : [], days);
        const monthlyBudget = Object.values(categoryLimits).reduce((sum, amount) => sum + Math.round(amount * 100), 0) / 100;

        // ── Double-flush guard ────────────────────────────────────────────
        // Re-read server-side rather than trusting local state: flushing plan
        // answers onto a profile that already finished onboarding would
        // corrupt a live wallet with a second Starting Balance.
        const { data: existing, error: existingError } = await supabase
            .from('profiles').select('has_completed_onboarding').eq('id', userId).maybeSingle();
        if (existingError) throw existingError;
        if (existing?.has_completed_onboarding === true) {
            // Nothing to write. But a first attempt whose profile write landed
            // while its response was lost ends here on retry, and the root
            // providers still hold what they read at sign-in.
            notifyProfileChanged();
            return false;
        }

        // Auth owns profile creation. Never client-upsert profiles: that would
        // re-run profile insert logic. If creation has not settled, preserve the
        // draft and let the existing save error offer a retry.
        if (!existing) throw new Error('plan_save_failed');

        // ── Starting balance ──────────────────────────────────────────────
        // MUST run before the profile update (the insert trigger sets the
        // balance, the profile seed trigger then reaffirms the same value
        // rather than doubling it) and MUST set `type` or the balance trigger
        // no-ops. Check-before-insert keeps a retry from doubling the wallet.
        const { data: existingTx, error: balanceReadError } = await supabase
            .from('transactions').select('id').eq('user_id', userId)
            .eq('merchant', STARTING_BALANCE_MERCHANT).limit(1);
        if (balanceReadError) throw balanceReadError;
        // D1 = A: balance + spends, so after the spends below the ledger ends
        // at the typed balance. Backdated to the earliest spend's day so it
        // sorts before them in Activity.
        // In the plan's minor unit (OMR keeps the baisa; every 2-decimal currency rounds to the penny as before).
        const minorFactor = spendMinorFactor(draft.currencyCode);
        const startingAmount = Math.round((balance + spendsTotal(spends, draft.currencyCode)) * minorFactor) / minorFactor;
        const earliestSpendDate = spends.reduce<string | null>(
            (min, s) => (min === null || s.dateISO < min ? s.dateISO : min), null);
        const startingRow = {
            amount: startingAmount,
            type: startingAmount < 0 ? 'expense' : 'income',
            category: 'Initial Setup',
            is_verified: true,
            ...(earliestSpendDate ? { created_at: new Date(`${earliestSpendDate}T00:00:00`).toISOString() } : {}),
            // The balance was typed in the currency this plan saves to the profile.
            ...currencyCodeField(draft.currencyCode),
        };
        if (existingTx?.[0]) {
            // An edited balance on retry must agree with the ledger as well
            // as the final profile. Zero is an explicit correction too.
            const { error } = await supabase.from('transactions').update(startingRow)
                .eq('user_id', userId).eq('id', existingTx[0].id);
            if (error) throw error;
        } else if (startingAmount !== 0) {
            const { error } = await supabase.from('transactions').insert({
                ...startingRow, user_id: userId, merchant: STARTING_BALANCE_MERCHANT,
            });
            if (error) throw error;
        }

        // ── Spends from the spend step ────────────────────────────────────
        // Each spend carries the external_id minted when it entered the draft,
        // so a retry inserts only what is missing. A spend the student removed
        // after a failed save is deleted through spendIdsSent — only ids this
        // draft minted, and only now that the completed-account guard passed.
        const currentIds = new Set(spends.map(s => s.id));
        const staleSpendIds = (draft.spendIdsSent ?? [])
            .filter(id => typeof id === 'string' && id.startsWith(TXN_EXTERNAL_ID_PREFIX) && !currentIds.has(id));
        if (staleSpendIds.length) {
            const { error } = await supabase.from('transactions').delete()
                .eq('user_id', userId).in('external_id', staleSpendIds);
            if (error) throw error;
        }
        if (spends.length) {
            const { data: have, error: readErr } = await supabase.from('transactions')
                .select('external_id').eq('user_id', userId).in('external_id', spends.map(s => s.id));
            if (readErr) throw readErr;
            const present = new Set((have ?? []).map((r: { external_id: string | null }) => r.external_id));
            const spendRows = spends.filter(s => !present.has(s.id)).map(s => ({
                user_id: userId,
                amount: -s.amount,
                type: 'expense',
                merchant: s.merchant.trim(),
                category: s.category,
                created_at: spendCreatedAt(s.dateISO),
                source: s.source === 'scan' ? STATEMENT_SCAN_SOURCE : 'manual',
                external_id: s.id,
                is_verified: true,
                ...currencyCodeField(draft.currencyCode),
            }));
            if (spendRows.length) {
                // Never upsert with onConflict: the dedup index is partial, so
                // PostgREST's ON CONFLICT fails with 42P10. A lost response
                // shows up as 23505 on retry; fall back to row by row so one
                // already-landed row cannot block the rest.
                const { error } = await supabase.from('transactions').insert(spendRows);
                if (error) {
                    if (!isDuplicateTxnInsertError(error, { sentExternalId: true })) throw error;
                    for (const row of spendRows) {
                        const { error: rowError } = await supabase.from('transactions').insert(row);
                        if (rowError && !isDuplicateTxnInsertError(rowError, { sentExternalId: true })) throw rowError;
                    }
                }
            }
        }

        // Save dated commitments without inventing a monthly recurrence. The
        // stable origin key makes retries safe, including same-name instalments.
        const accepted = draft.paymentsMode === 'added' ? draft.payments : [];
        const rows = accepted.map(p => {
            // The six-habit flow never asks a due day, so its rows are ESTIMATES for this plan
            // window: dated at the payday, which is when the window ends, and marked as estimates
            // so every reader stops reserving them after that date (lib/plannedCashflows). A
            // statement row, or anything typed, is a dated commitment and stays one.
            // vNext rows that rest on an estimated amount or an assumed date are
            // estimates too (their id says so, never their name). They keep the
            // date they were reserved on: an undated bill's rows are already
            // dated at the end date by lib/plan/planBills. One already past (a
            // draft resumed days later) is due now: Home drops an estimate the
            // day after its date, and the reveal just counted it.
            const estimate = (isHabitDraft(draft) && isSwipeRow(p)) || (vnext && isEstimatedBillRow(p));
            return {
                user_id: userId,
                origin_key: `${estimate ? ESTIMATE_ORIGIN_PREFIX : 'weekly-plan:'}${p.id}`,
                label: p.name.trim(),
                amount: p.amount,
                currency_code: draft.currencyCode,
                direction: 'expense',
                source: p.kind,
                due_date: estimate && !vnext ? draft.endDate : estimate && p.due < today ? today : p.due,
                status: 'planned',
            };
        });
        if (rows.length) {
            const { error } = await supabase.from('planned_cashflows')
                .upsert(rows, { onConflict: 'user_id,origin_key' });
            if (error) throw error;
        }
        // Remove only this unfinished onboarding's stale rows after an edit
        // and retry. Never touch recorded payments or other money dates.
        const { data: savedRows, error: savedReadError } = await supabase.from('planned_cashflows')
            .select('id,origin_key').eq('user_id', userId).like('origin_key', 'weekly-plan:%').eq('status', 'planned');
        if (savedReadError) throw savedReadError;
        const wanted = new Set(rows.map(row => row.origin_key));
        const stale = (savedRows ?? []).filter(row => !wanted.has(row.origin_key)).map(row => row.id);
        if (stale.length) {
            const { error } = await supabase.from('planned_cashflows').delete()
                .eq('user_id', userId).in('id', stale).eq('status', 'planned');
            if (error) throw error;
        }

        // Initialise the accepted category plan in the existing tracker. Explicit
        // zeros clear categories from an earlier failed onboarding save when the
        // user switches to a total-only plan before retrying. The completed-account
        // guard above ensures this never resets a live user's category budgets.
        const { error: categoriesError } = await supabase.from('category_budgets').upsert(
            Object.entries(categoryLimits).map(([category, amount]) => ({
                user_id: userId, category_name: category, monthly_limit: amount,
            })), { onConflict: 'user_id,category_name' });
        if (categoriesError) throw categoriesError;

        const savedAt = new Date().toISOString();
        await savePlanHomeToServer({ userId, endDate: draft.endDate, dateMode: draft.dateMode,
            paymentsMode: draft.paymentsMode, protectedAmount, savedAt,
            ...(vnext ? {
                flow: 'vnext' as const, billsUnknown: vnextBillsUnknown, openingBalance: balance,
                // Never later than the save (a clock moved back, or a stale stamp).
                openingBalanceAt: draft.balanceAt && draft.balanceAt < savedAt ? draft.balanceAt : savedAt,
            } : {}) });

        // Completion comes last, after every commitment and the Home metadata are saved.
        // ── Profile ───────────────────────────────────────────────────────
        // income_mode / pay_frequency: this flow never asks about income, and
        // an unset income_mode resolves to 'salary' everywhere behaviour
        // branches (lib/incomeMode.effectiveIncomeMode), which would give a
        // student with no confirmed paycheck payday reveals, payday sweeps and
        // payday reminders keyed off a date that is a "make it last until"
        // date, not a payday. 'irregular' + pay_frequency 'irregular' is the
        // no-confirmed-income shape: suppressesPaydayFeatures() is true, and
        // utils/payCycle returns early on an irregular frequency, so
        // next_payday survives purely as the runway/stretch end anchor.
        // Deliberately NOT written: monthly_income / income_amount (we never
        // asked, and profiles stores income in BOTH — a half-write reverts on
        // the next save). monthly_budget uses only the accepted spending limits.
        const { error: profileError } = await supabase
            .from('profiles')
            .update({
                manual_wallet_balance: balance,
                monthly_budget: monthlyBudget,
                currency_code: draft.currencyCode,
                currency_symbol: draft.currencySymbol,
                ...(isSupportedLanguage(draft.languageCode) ? { language: draft.languageCode } : {}),
                next_payday: draft.dateMode === 'date' ? draft.endDate : null,
                stretch_horizon_days: days,
                income_mode: 'irregular',
                pay_frequency: 'irregular',
                has_completed_onboarding: true,
            })
            .eq('id', userId);
        if (profileError) throw profileError;
        // CurrencyProvider and IncomeModeProvider read this profile at sign-in,
        // before this save set its currency and income mode. Remember the
        // currency first so transaction inserts stamp it straight away, then
        // tell the providers to re-read.
        rememberWalletCurrency(userId, draft.currencyCode);
        notifyProfileChanged();

        return true;
    } catch (err) {
        console.error('[planPersist] savePlan failed', err);
        throw new Error('plan_save_failed');
    }
}
