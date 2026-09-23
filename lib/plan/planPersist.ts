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
 */

import { moneyKeptAside, parsePlanBudget } from './planBudget';
import { parseMoneyInput } from '../parseMoneyInput';
import { notifyProfileChanged } from '../profileEvents';
import { supabase } from '../supabase';
import { currencyCodeField, rememberWalletCurrency } from '../walletCurrency';
import type { PlanDraft } from '../../components/onboarding/plan/types';
import { categoryBudgetTotal, categoryTrackingLimits, isStarterAmounts, suggestCategoryBudget } from './planBudgetBuilder';
import { computePlan, daysBetweenIso } from './planMath';
import { planDate } from '../plannedCashflows';
import { savePlanHomeToServer } from './planRecovery';

const STARTING_BALANCE_MERCHANT = 'Starting Balance';

export async function savePlan(
    userId: string,
    draft: PlanDraft,
    opts: { today: string },
): Promise<boolean> {
    try {
        const { today } = opts;
        // Locale-aware: "1.234,56" is 1234.56, not 1. An unparseable non-empty
        // balance means the draft is corrupt — never flush a guessed wallet.
        const balance = parseMoneyInput(draft.balanceText);
        const budget = parsePlanBudget(draft.budgetText, balance);
        if (budget === null) throw new Error('plan_save_failed');
        const protectedAmount = moneyKeptAside(balance, budget);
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

        const plan = computePlan({ today, balance, protectedAmount, endDate: draft.endDate,
            dateMode: draft.dateMode, payments: draft.payments, paymentsMode: draft.paymentsMode });
        if (draft.buildBudget && plan.kind === 'estimate' && !draft.categoryBudget) throw new Error('budget_review_required');
        if (draft.categoryBudget && (!isStarterAmounts(draft.categoryBudget) || plan.kind !== 'estimate' ||
            Math.round(categoryBudgetTotal(draft.categoryBudget) * 100) !== Math.round((plan.left ?? 0) * 100))) {
            throw new Error('budget_review_required');
        }
        const categoryLimits = categoryTrackingLimits(draft.categoryBudget ?? suggestCategoryBudget(0),
            draft.categoryBudget && draft.paymentsMode === 'added' ? plan.paymentsInPeriod : [], days);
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

        // transactions.user_id FKs profiles(id); the auto-create trigger may
        // not have fired yet. ON CONFLICT DO NOTHING.
        const { error: ensureProfileError } = await supabase
            .from('profiles')
            .upsert({ id: userId }, { onConflict: 'id', ignoreDuplicates: true });
        if (ensureProfileError) throw ensureProfileError;

        // ── Starting balance ──────────────────────────────────────────────
        // MUST run before the profile update (the insert trigger sets the
        // balance, the profile seed trigger then reaffirms the same value
        // rather than doubling it) and MUST set `type` or the balance trigger
        // no-ops. Check-before-insert keeps a retry from doubling the wallet.
        const { data: existingTx, error: balanceReadError } = await supabase
            .from('transactions').select('id').eq('user_id', userId)
            .eq('merchant', STARTING_BALANCE_MERCHANT).limit(1);
        if (balanceReadError) throw balanceReadError;
        const startingRow = {
            amount: balance,
            type: balance < 0 ? 'expense' : 'income',
            category: 'Initial Setup',
            is_verified: true,
            // The balance was typed in the currency this plan saves to the profile.
            ...currencyCodeField(draft.currencyCode),
        };
        if (existingTx?.[0]) {
            // An edited balance on retry must agree with the ledger as well
            // as the final profile. Zero is an explicit correction too.
            const { error } = await supabase.from('transactions').update(startingRow)
                .eq('user_id', userId).eq('id', existingTx[0].id);
            if (error) throw error;
        } else if (balance !== 0) {
            const { error } = await supabase.from('transactions').insert({
                ...startingRow, user_id: userId, merchant: STARTING_BALANCE_MERCHANT,
            });
            if (error) throw error;
        }

        // Save dated commitments without inventing a monthly recurrence. The
        // stable origin key makes retries safe, including same-name instalments.
        const accepted = draft.paymentsMode === 'added' ? draft.payments : [];
        const rows = accepted.map(p => ({
            user_id: userId,
            origin_key: `weekly-plan:${p.id}`,
            label: p.name.trim(),
            amount: p.amount,
            currency_code: draft.currencyCode,
            direction: 'expense',
            source: p.kind,
            due_date: p.due,
            status: 'planned',
        }));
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

        await savePlanHomeToServer({ userId, endDate: draft.endDate, dateMode: draft.dateMode,
            paymentsMode: draft.paymentsMode, protectedAmount, savedAt: new Date().toISOString() });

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
