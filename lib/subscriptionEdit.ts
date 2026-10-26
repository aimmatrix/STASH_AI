// lib/subscriptionEdit.ts
//
// The one place a tracked subscription is changed or removed.
//
// Two surfaces edit subscriptions — the dashboard carousel's full editor and
// the focused sheet on Bills & Subscriptions — and both have to do the same
// three things in the same order: write the row, re-schedule the reminders
// that were keyed to the old amount and date, and tell every other list to
// reload. When that lived inside one screen's component, the second surface
// could only be built by copying it, and a copy drifts: the day one of them
// forgets to cancel a free-trial reminder, a user gets pinged about a trial
// that no longer exists.
//
// The patch is partial ON PURPOSE. The Bills sheet does not show free-trial,
// BNPL or paying-account fields, so it must not send them — an editor that
// writes every column would silently wipe whatever it does not render.

import * as Haptics from 'expo-haptics';
import { supabase } from './supabase';
import { noteReturnAction } from './access/accessNotes';
import { notifySubscriptionsChanged } from './subscriptionEvents';
import { emitDashboardInvalidate } from './offlineEvents';
import { nameColumnForRename } from './storeBilledSubscription';
import {
    cancelFreeTrialEndingReminder,
    cancelSubscriptionReminder,
    scheduleFreeTrialEndingReminder,
    scheduleSubscriptionReminder,
} from './subscriptionNotifications';

export type SubscriptionCycle = 'weekly' | 'biweekly' | 'monthly' | 'yearly';

export interface SubscriptionEditPatch {
    /** Display + identity name. Trimmed and required. */
    merchant: string;
    amount: number;
    cycle: SubscriptionCycle;
    /** The next charge date, as a Date in the user's own timezone. */
    nextBillingDate: Date;
    category?: string;
    /** Omit to leave the row's free-trial state untouched. */
    freeTrial?: { isFreeTrial: boolean; trialEndDate: Date | null };
    /** Omit to leave the paying account untouched. */
    sourceBankAccountId?: string | null;
    /**
     * The row's labels before this edit. Lets a store-billed row ("Apple")
     * keep the bank's label in `name` when the user says which app it is.
     */
    previous?: { merchant?: string | null; name?: string | null };
}

export type SubscriptionEditResult =
    | { ok: true }
    | { ok: false; reason: 'invalid_name' | 'invalid_amount' | 'invalid_trial_date' | 'invalid_date'; message: string }
    | { ok: false; reason: 'save_failed'; message: string };

/**
 * Validate a patch without touching the database. Exported so a form can show
 * the same message the save would have produced, before it tries.
 */
export function validateSubscriptionEdit(patch: SubscriptionEditPatch): SubscriptionEditResult {
    if (!patch.merchant.trim()) {
        return { ok: false, reason: 'invalid_name', message: 'Please enter a subscription name.' };
    }
    if (!Number.isFinite(patch.amount) || patch.amount <= 0) {
        return { ok: false, reason: 'invalid_amount', message: 'Please enter a valid amount.' };
    }
    if (!Number.isFinite(patch.nextBillingDate.getTime())) {
        return { ok: false, reason: 'invalid_date', message: 'Please choose a valid date.' };
    }
    if (
        patch.freeTrial?.isFreeTrial &&
        (!patch.freeTrial.trialEndDate || !Number.isFinite(patch.freeTrial.trialEndDate.getTime()) || patch.freeTrial.trialEndDate.getTime() <= Date.now())
    ) {
        return { ok: false, reason: 'invalid_trial_date', message: 'The free-trial end date must be in the future.' };
    }
    return { ok: true };
}

/**
 * Write the change, re-key the reminders, and broadcast.
 *
 * `accountLabel` is only used for the reminder copy ("from Monzo"); pass what
 * the surface already knows, or null.
 */
export async function saveSubscriptionEdit(
    subscriptionId: string,
    patch: SubscriptionEditPatch,
    opts: { currencySymbol: string; accountLabel?: string | null; userId?: string | null },
): Promise<SubscriptionEditResult> {
    const validation = validateSubscriptionEdit(patch);
    if (!validation.ok) return validation;

    const merchant = patch.merchant.trim();
    const nextIso = patch.nextBillingDate.toISOString();
    const trialActive = !!patch.freeTrial?.isFreeTrial;
    const trialEndIso = trialActive ? patch.freeTrial!.trialEndDate!.toISOString() : null;

    const row: Record<string, unknown> = {
        // `name` follows `merchant` (the identity column every matcher keys
        // on; name is what older writers populated), except on a store-billed
        // row, where name keeps the bank's label ("Apple") once the user has
        // said which app it is.
        name: nameColumnForRename(patch.previous, merchant),
        merchant,
        amount: patch.amount,
        cycle: patch.cycle,
        billing_day: patch.nextBillingDate.getDate(),
        next_billing_date: nextIso,
    };
    if (patch.category !== undefined) row.category = patch.category;
    if (patch.freeTrial !== undefined) {
        row.is_free_trial = trialActive;
        row.trial_end_date = trialEndIso;
    }
    if (patch.sourceBankAccountId !== undefined) row.source_bank_account_id = patch.sourceBankAccountId;

    const { error } = await supabase.from('subscriptions').update(row).eq('id', subscriptionId);
    if (error) {
        return { ok: false, reason: 'save_failed', message: error.message };
    }

    // The old reminder was scheduled against the previous amount and date, so
    // it has to be replaced even when only one of them changed.
    await scheduleSubscriptionReminder(
        subscriptionId,
        merchant,
        patch.amount,
        nextIso,
        opts.currencySymbol,
        opts.accountLabel ?? null,
    );
    if (patch.freeTrial !== undefined) {
        if (trialActive) {
            await scheduleFreeTrialEndingReminder(
                subscriptionId,
                merchant,
                patch.amount,
                trialEndIso!,
                opts.currencySymbol,
                opts.accountLabel ?? null,
            );
        } else {
            await cancelFreeTrialEndingReminder(subscriptionId);
        }
    }

    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    notifySubscriptionsChanged();
    // Amount / date / cycle set the bill reserve, so today's figure moves.
    emitDashboardInvalidate('subscription-edited');
    // A bill reviewed and saved is a completed money action (meaningful return, EXPERIMENT.md).
    noteReturnAction(opts.userId, 'bill_reviewed');
    return { ok: true };
}

/**
 * Stop tracking a subscription. Soft delete (`is_active = false`) so the
 * billing history that references it stays intact — and, as the confirm copy
 * says, this does not cancel anything with the company.
 */
export async function removeSubscription(subscriptionId: string): Promise<SubscriptionEditResult> {
    const { error } = await supabase
        .from('subscriptions')
        .update({ is_active: false })
        .eq('id', subscriptionId);
    if (error) {
        return { ok: false, reason: 'save_failed', message: error.message };
    }
    await cancelSubscriptionReminder(subscriptionId);
    await cancelFreeTrialEndingReminder(subscriptionId);
    notifySubscriptionsChanged();
    emitDashboardInvalidate('subscription-removed');
    return { ok: true };
}
