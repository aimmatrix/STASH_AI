import { supabase } from './supabase';
import { isSolonCallMounted } from './solonCallRoute';
import { suggestCategory } from './categorySuggest';
import { fetchRecentMerchants, type RecentMerchant } from './recentMerchants';
import { EXPENSE_CATEGORIES, parseSiriExpense, SiriInputError, type SpokenExpense } from './siriExpense';
import { subscriptionReply } from './siriSubscriptions';
import { emitDashboardInvalidate } from './offlineEvents';
import { canUseSolonCall } from './subscription';
import { afterVoiceExpenseLogged, type VoiceExpenseSource } from './voiceExpenseEffects';
import type { ExpenseLoggedContext, SiriSaveStage } from './afterExpenseLogged';
import { loadSolonCharacter } from '../hooks/useSolonCharacter';
import type { SiriRequest } from './siriMailbox';

export interface SavedVoiceExpense extends SpokenExpense { id: string }
export interface SiriActionResult {
    reply: string;
    route?: '/solon-call' | '/solon-call?freeCall=1' | '/voice-expense';
    saved?: SavedVoiceExpense;
}
export class SiriSaveUnconfirmedError extends SiriInputError {}

const UNCONFIRMED = 'I could not confirm whether that expense was saved. Check your Stash AI activity before trying again.';
const HISTORY_WAIT_MS = 1500;
// Symbols Siri reads unambiguously ("£4.20" is "four pounds twenty"). Other
// wallets use the currency name, so a Canadian "$" is never heard as US dollars.
const SPOKEN_SYMBOL = new Set(['GBP', 'EUR']);

/** "£15", "£4.20", "15 US dollars": a whole amount drops its ".00". */
export function sayMoney(amount: number, currency: string): string {
    const whole = Number.isInteger(amount);
    return new Intl.NumberFormat('en-GB', {
        style: 'currency',
        currency,
        currencyDisplay: SPOKEN_SYMBOL.has(currency) ? 'symbol' : 'name',
        minimumFractionDigits: whole ? 0 : 2,
        maximumFractionDigits: whole ? 0 : 2,
    }).format(amount);
}

/** What Siri says and the voice screen shows: "Logged £15 at Tesco, under Food." */
export function loggedReply(expense: Pick<SpokenExpense, 'amount' | 'currency' | 'merchant' | 'category' | 'via'>): string {
    return `Logged ${sayMoney(expense.amount, expense.currency)} ${expense.via === 'place' ? 'at' : 'for'} ${expense.merchant}, under ${expense.category}.`;
}

/**
 * The user's own history beats keyword rules: someone who files Boots under
 * Shopping keeps Shopping. Never delays a save by more than HISTORY_WAIT_MS.
 */
async function personalCategory(userId: string, expense: SpokenExpense): Promise<string> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        const recents = await Promise.race([
            fetchRecentMerchants(userId),
            new Promise<RecentMerchant[]>(resolve => { timer = setTimeout(() => resolve([]), HISTORY_WAIT_MS); }),
        ]);
        const suggestion = await suggestCategory(expense.merchant, recents);
        if (suggestion && suggestion.source !== 'rule' && EXPENSE_CATEGORIES.includes(suggestion.category)) {
            return suggestion.category;
        }
    } catch {
        // Keep the parser's reading.
    } finally {
        clearTimeout(timer);
    }
    return expense.category;
}

/**
 * A Postgres or PostgREST refusal (it carries a code) rolled the RPC back, so
 * nothing was saved and the user can simply try again. Anything else - a lost
 * response, a gateway error, a dropped database connection (class 08) - may
 * have committed, and must be reported as unconfirmed.
 */
function refusalReply(error: unknown): string | null {
    const { code, message } = (error ?? {}) as { code?: unknown; message?: unknown };
    if (typeof code !== 'string' || code.startsWith('08') || !(/^[0-9A-Z]{5}$/.test(code) || code.startsWith('PGRST'))) return null;
    if (code === '42501' || code.startsWith('PGRST3')) return 'Please open Stash AI, sign in, and try again. Nothing was saved.';
    if (typeof message === 'string' && /currency/i.test(message)) return 'Your wallet currency changed, so nothing was saved. Please try again.';
    return 'Stash could not save that expense, so nothing was saved. Please try again or add it in the app.';
}

/** Analytics only: report how far the save got. Never throws into the save. */
function noteStage(ctx: ExpenseLoggedContext | undefined, stage: SiriSaveStage): void {
    try {
        ctx?.onStage?.(stage);
    } catch {
        // analytics never reaches the Siri reply
    }
}

/** Runs only after session, onboarding, and vault gates. Rechecks identity after reads. */
export async function performSiriAction(
    request: SiriRequest,
    userId: string,
    isCurrent: () => boolean,
    source: VoiceExpenseSource = 'siri',
    /** Analytics only: the expense journey a logged expense belongs to. */
    ctx?: ExpenseLoggedContext,
): Promise<SiriActionResult> {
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
    noteStage(ctx, 'parsing');
    const parsed = parseSiriExpense(request.text, profile.currency_code);
    noteStage(ctx, 'parsed');
    const expense: SpokenExpense = { ...parsed, category: await personalCategory(userId, parsed) };
    await assertCurrent();
    let data: unknown;
    let error: unknown;
    noteStage(ctx, 'save_sent');
    try {
        ({ data, error } = await supabase.rpc('log_siri_expense', {
            p_request_id: request.id, p_expected_user_id: userId,
            p_amount: expense.amount, p_merchant: expense.merchant,
            p_category: expense.category, p_currency: expense.currency,
        }));
    } catch {
        // A transport exception can arrive after the database committed.
        // Treat it exactly like a missing RPC response.
        throw new SiriSaveUnconfirmedError(UNCONFIRMED);
    }
    if (error) {
        const refusal = refusalReply(error);
        throw refusal ? new SiriInputError(refusal) : new SiriSaveUnconfirmedError(UNCONFIRMED);
    }
    // A response can be lost AFTER commit. Do not claim failure or retry
    // under a new ID; the user should check activity before another request.
    if (typeof data !== 'string' || !data) throw new SiriSaveUnconfirmedError(UNCONFIRMED);
    try {
        emitDashboardInvalidate('siri-expense');
        await assertCurrent();
    } catch {
        // The RPC may already have committed before the vault, session, or
        // mailbox changed. Never describe that write as either successful or
        // safely retryable: a new spoken request would carry a new UUID.
        throw new SiriSaveUnconfirmedError(UNCONFIRMED);
    }
    const saved: SavedVoiceExpense = { ...expense, id: data };
    afterVoiceExpenseLogged(userId, saved, source, ctx);
    return { reply: loggedReply(saved), saved };
}
