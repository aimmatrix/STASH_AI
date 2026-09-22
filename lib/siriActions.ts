import { supabase } from './supabase';
import { isSolonCallMounted } from './solonCallRoute';
import { parseSiriExpense, SiriInputError } from './siriExpense';
import { spokenMoney, subscriptionReply } from './siriSubscriptions';
import { emitDashboardInvalidate } from './offlineEvents';
import { canUseSolonCall } from './subscription';
import { loadSolonCharacter } from '../hooks/useSolonCharacter';
import type { SiriRequest } from './siriMailbox';

export interface SiriActionResult { reply: string; route?: '/solon-call' | '/solon-call?freeCall=1' | '/voice-expense' }
export class SiriSaveUnconfirmedError extends SiriInputError {}

/** Runs only after session, onboarding, and vault gates. Rechecks identity after reads. */
export async function performSiriAction(request: SiriRequest, userId: string, isCurrent: () => boolean): Promise<SiriActionResult> {
    const assertCurrent = async () => {
        const { data: { session } } = await supabase.auth.getSession();
        if (!isCurrent() || request.expiresAt <= Date.now() || session?.user.id !== userId || session.user.is_anonymous) {
            throw new SiriInputError('Please unlock Stash AI and try again.');
        }
    };
    await assertCurrent();
    if (request.action === 'dictate-expense') {
        return { reply: 'Opening voice logging. Say one expense when Stash is listening.', route: '/voice-expense' };
    }
    if (request.action === 'call-solon') {
        if (isSolonCallMounted()) return { reply: 'You are already on a call with Solon.' };
        const access = await canUseSolonCall();
        await assertCurrent();
        if (!access.allowed) return { reply: 'A Solon call is not available on your plan right now. Open Stash AI to see your call options.' };
        // Siri can cold-launch straight into a call, before any screen has
        // loaded the saved voice. Prime it before the call's first greeting.
        await loadSolonCharacter(userId);
        await assertCurrent();
        return { reply: 'Calling Solon.', route: access.isFreeCall ? '/solon-call?freeCall=1' : '/solon-call' };
    }
    const { data: profile, error: profileError } = await supabase.from('profiles').select('currency_code').eq('id', userId).single();
    if (profileError || !profile?.currency_code) throw new SiriInputError('I could not load your wallet currency. Please open Stash AI and try again.');
    if (request.action === 'subscription') {
        const { data, error } = await supabase.from('subscriptions')
            .select('merchant, name, amount, currency_code, next_billing_date, billing_day, cycle, is_active, is_sample, is_bnpl, is_free_trial, trial_end_date')
            .eq('user_id', userId).eq('is_active', true);
        if (error) throw new SiriInputError('I could not load your subscriptions. Please check your connection and try again.');
        await assertCurrent();
        return { reply: subscriptionReply(data ?? [], profile.currency_code) };
    }
    if (request.action !== 'expense') throw new SiriInputError('Please try that request again in Stash AI.');
    const expense = parseSiriExpense(request.text, profile.currency_code);
    await assertCurrent();
    let data: unknown;
    let error: unknown;
    try {
        ({ data, error } = await supabase.rpc('log_siri_expense', {
            p_request_id: request.id, p_expected_user_id: userId,
            p_amount: expense.amount, p_merchant: expense.merchant,
            p_category: expense.category, p_currency: expense.currency,
        }));
    } catch {
        // A transport exception can arrive after the database committed.
        // Treat it exactly like a missing RPC response.
        throw new SiriSaveUnconfirmedError('I could not confirm whether that expense was saved. Check your Stash AI activity before trying again.');
    }
    if (error || !data) {
        // A response can be lost AFTER commit. Do not claim failure or retry
        // under a new ID; the user should check activity before another request.
        throw new SiriSaveUnconfirmedError('I could not confirm whether that expense was saved. Check your Stash AI activity before trying again.');
    }
    try {
        emitDashboardInvalidate('siri-expense');
        await assertCurrent();
    } catch {
        // The RPC may already have committed before the vault, session, or
        // mailbox changed. Never describe that write as either successful or
        // safely retryable: a new spoken request would carry a new UUID.
        throw new SiriSaveUnconfirmedError('I could not confirm whether that expense was saved. Check your Stash AI activity before trying again.');
    }
    return { reply: `Logged ${spokenMoney(expense.amount, expense.currency)} at ${expense.merchant} from your manual wallet.` };
}
