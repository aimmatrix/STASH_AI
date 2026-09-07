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

import { parseMoneyInput } from '../parseMoneyInput';
import { supabase } from '../supabase';
import type { PlanDraft } from '../../components/onboarding/plan/types';
import { daysBetweenIso } from './planMath';

const STARTING_BALANCE_MERCHANT = 'Starting Balance';

export async function savePlan(
    userId: string,
    draft: PlanDraft,
    opts: { today: string },
): Promise<void> {
    try {
        const { today } = opts;
        // Locale-aware: "1.234,56" is 1234.56, not 1. An unparseable non-empty
        // balance means the draft is corrupt — never flush a guessed wallet.
        const balance = draft.balanceText.trim() === '' ? 0 : parseMoneyInput(draft.balanceText);
        if (Number.isNaN(balance)) throw new Error('plan_save_failed');
        const days = Math.max(1, daysBetweenIso(today, draft.endDate));

        // ── Double-flush guard ────────────────────────────────────────────
        // Re-read server-side rather than trusting local state: flushing plan
        // answers onto a profile that already finished onboarding would
        // corrupt a live wallet with a second Starting Balance.
        try {
            const { data: existing } = await supabase
                .from('profiles')
                .select('has_completed_onboarding')
                .eq('id', userId)
                .single();
            if (existing?.has_completed_onboarding === true) return;
        } catch {
            /* no profile row yet IS the new-user path */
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
        if (balance > 0) {
            const { data: existingTx } = await supabase
                .from('transactions')
                .select('id')
                .eq('user_id', userId)
                .eq('merchant', STARTING_BALANCE_MERCHANT)
                .limit(1);
            if (!existingTx || existingTx.length === 0) {
                const { error: txError } = await supabase.from('transactions').insert({
                    user_id: userId,
                    merchant: STARTING_BALANCE_MERCHANT,
                    amount: balance,
                    type: 'income',
                    category: 'Initial Setup',
                    is_verified: true,
                });
                if (txError) throw txError;
            }
        }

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
        // the next save) and monthly_budget (NOT NULL money columns must never
        // receive a guess).
        const { error: profileError } = await supabase
            .from('profiles')
            .update({
                manual_wallet_balance: balance,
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

        // ── Payments ──────────────────────────────────────────────────────
        // Only future-dated rows: a payment already gone is history, and
        // recurring_payments.next_due_date must be a real next charge.
        const upcoming = draft.payments.filter((p) => p.due >= today);
        if (upcoming.length > 0) {
            const recurringRows = upcoming.map((p) => ({
                user_id: userId,
                name: p.name,
                amount: p.amount,
                // A termly rent is one dated payment; 'monthly' is the closest
                // supported cadence and next_due_date carries the real date.
                frequency: 'monthly',
                next_due_date: p.due,
                source: p.source === 'statement' ? 'ai_detected' : 'manual',
                source_bank_account_id: null,
            }));

            const { error: recurringError } = await supabase
                .from('recurring_payments')
                .upsert(recurringRows, { onConflict: 'user_id,name', ignoreDuplicates: true });
            if (recurringError) throw recurringError;

            // Mirror into subscriptions so the billing/audit tabs show them.
            for (const p of upcoming) {
                const { data: existingSub } = await supabase
                    .from('subscriptions')
                    .select('id')
                    .eq('user_id', userId)
                    .eq('merchant', p.name)
                    .limit(1);
                if (!existingSub || existingSub.length === 0) {
                    await supabase.from('subscriptions').insert({
                        user_id: userId,
                        name: p.name,
                        merchant: p.name,
                        amount: p.amount,
                        cycle: 'monthly',
                        category: 'Subscriptions',
                        billing_day: Number(p.due.slice(8, 10)),
                        next_billing_date: p.due,
                        is_active: true,
                        source_bank_account_id: null,
                    });
                }
            }
        }
    } catch (err) {
        console.error('[planPersist] savePlan failed', err);
        throw new Error('plan_save_failed');
    }
}
