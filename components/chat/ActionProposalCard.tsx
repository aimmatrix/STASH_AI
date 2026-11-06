import { ShoppingProposalCard } from '../shopping/ShoppingProposalCard';
/**
 * components/chat/ActionProposalCard.tsx
 *
 * Atlas proposed a concrete money action; this is where the user says yes.
 *
 * The rule this card exists to enforce: the model NEVER writes. It can only
 * describe an action precisely enough that a human can approve it in one tap.
 * So the card states the exact numbers that will be written — amount, name,
 * category — and nothing happens until the button is pressed. The card IS the
 * confirmation: there is no second dialog, so it must say exactly what changes.
 *
 * Every confirm routes through the app's ordinary write paths, not a shortcut:
 *   • log_transaction /   → log_manual_transaction RPC, one call per row: the
 *     log_transactions      insert and the wallet move commit together, and an
 *                           external_id derived from the message id means a
 *                           double-tap or a retry after a lost response can
 *                           never log twice. Expenses then run
 *                           afterExpenseLogged (streak, activation, recents...).
 *   • create_pot /        → atlas_apply_plan_action RPC (row + receipt in one
 *     create_goal /         transaction, replay-safe on the same reference).
 *     update_budget /       add_planned_bill is a one-off bill on the calendar; it
 *     add_planned_bill      moves no money. A memory_id links the new record to the
 *                           Atlas memory it came from, in the same transaction.
 *   • contribute_to_goal  → saveToGoal (add_personal_goal_savings RPC), which
 *                           owns the currency conversion, the positive-amount
 *                           contract on goal_contributions, and the wallet debit.
 *   • set_category_budget → applyCategoryBudget: category_budgets upsert (the
 *                           category canonicalised by lib/budgetCategories,
 *                           mandatory for that table), then profiles.monthly_budget
 *                           re-synced to the spendable total, as the budget
 *                           editor and the update_budget RPC keep it.
 *   • delete_transaction /→ lib/transactionEdit (deleteTransaction /
 *     edit_transaction      editTransactionAmount), which keep the wallet or
 *                           card balance right and scope every query to
 *                           .eq('id').eq('user_id'). The row is re-read first:
 *                           if it no longer matches what the card states, the
 *                           card refuses rather than change something else.
 *   • plan_day            → lib/spendPlanStore.planBigDay (a plain write to
 *                           spend_plans; the store refreshes the dashboard). The
 *                           card prices the plan itself from a FRESH engine result
 *                           (lib/planDayCard.ts, previewPlannedDay): the server does
 *                           not clamp the amount to the plan room, so an amount over
 *                           the limit offers "Plan {max}" and writes the max.
 *
 * A goal is matched by EXACT name against the list the chat screen already
 * loaded (which includes shared goals — never re-query with .eq('user_id')).
 * No match means an inline "couldn't find that goal", never a guess.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, useWindowDimensions, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { CalendarDays, Check, Pencil, PiggyBank, Receipt, Target, Trash2, Wallet } from 'lucide-react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { C, RADIUS, MONO } from './chatTokens';
import { fillTokens, getActiveTranslationLanguage, translateUiString } from '../../lib/i18n/translationStore';
import { formatIsolatedAmount } from '../../lib/currencyBidi';
import { formatMoneyAnyCurrency } from '../../constants/Currencies';
import { supabase } from '../../lib/supabase';
import { allowanceEditRefused } from '../../lib/access/accessAllowance';
import { isAccessRequiredError } from '../../lib/access/admissionWrites';
import { USER_FACING_MESSAGES } from '../../lib/userFacingError';
import { noteReturnAction } from '../../lib/access/accessNotes';
import { canCreatePot, canCreateGoal } from '../../lib/subscription';
import { useGoalWithdrawals } from '../../hooks/useGoalWithdrawals';
import { txnExternalIdForLocalId } from '../../lib/txnIdempotency';
import { emitDashboardInvalidate } from '../../lib/offlineEvents';
import { emitGoalsChanged } from '../../lib/goals';
import { canonicalizeBudgetCategory, isSavingsCategory, splitBudgetBySpendable } from '../../lib/budgetCategories';
import { deleteTransaction, editTransactionAmount, signedAmountForMagnitudeEdit } from '../../lib/transactionEdit';
import { afterExpenseLogged, trackTransactionLogged, type ExpenseLogSurface } from '../../lib/afterExpenseLogged';
import { beginExpenseJourney, classifyExpenseError, type JourneyHandle, type SaveTry } from '../../lib/expenseJourney';
import type { ErrorCode } from '../../lib/analyticsPolicy';
import { PLAN_LABEL_DEFAULT, sameProposalAmount, type ActionProposal, type ProposedLogItem } from '../../lib/api/geminiWrapper';
import {
    appliedProposalKey,
    beginProposalWrite,
    clearProposalWrite,
    hydrateAppliedProposals,
    isProposalApplied,
    markProposalApplied,
    proposalAttempt,
    proposalStateRevision,
    settleProposalWrite,
} from '../../lib/appliedProposals';
import { loadPlanDayCheck, planDayView, samePlanDayView, type PlanDayCheck, type PlanDayReady, type PlanDayView } from '../../lib/planDayCard';
import { requestPlanDaySheet } from '../../lib/planDaySheetEvents';
import { pickedDateLabel } from '../../lib/planCopy';
import { planBigDay } from '../../lib/spendPlanStore';
import { dismissMemorySuggestion, emitMemoriesChanged, noteRecordForMessage, savedMemoryIdForMessage } from '../../lib/atlasMemory';
import { PLAN_WRITE_STALE } from '../../lib/spendPlans';

import {
    cardWriteCount,
    cardWriteStateAfterRead,
    goalContributionRequestId,
    hasProposalReceipt,
    readProposalReceipts,
    type CardWriteState,
} from '../../lib/solonCardPersistence';
import { EXPIRED_CARD_TEXT, isProposalExpired, logTimestampFor } from '../../lib/proposalTiming';

/** Minimal goal shape the card needs to resolve a name to a row. */
export interface ProposalGoalRef {
    id: string;
    name: string;
}

interface ActionProposalCardProps {
    proposal: ActionProposal;
    userId: string;
    /**
     * Stable id for the proposal — the assistant message's row id. Used as the
     * transactions idempotency key so confirming the same card twice (even
     * after an app restart) hits the dedup index instead of logging twice.
     */
    proposalRef: string;
    /** ISO code of the user's money: formatting, and the currency guard on plan actions. */
    currencyCode: string;
    /**
     * Owned + joined-shared goals already loaded by the screen. Passed in
     * rather than re-fetched so the card can never disagree with the list the
     * model was shown.
     */
    goals: ProposalGoalRef[];
    /** Called after a successful write so the screen can refresh balances/goals. */
    onCompleted?: () => void;
    /** Called when the user dismisses the proposal. */
    onDismiss?: () => void;
    /**
     * A card rebuilt from a stored reply (the chat was left and reopened, or opened
     * on another device): read the write's own receipts and open as what they say:
     * done (even if this device never saw the confirm), partly logged with "Try
     * again" for the rest, or "Couldn't check" when they can't be read.
     */
    verifyReceipt?: boolean;
    /**
     * When the reply carrying this card was written (the chat row's created_at).
     * A log is dated then, not at the tap; a stale contribution or a plan for a
     * past day expires instead of applying (lib/proposalTiming.ts).
     */
    proposedAt?: string | null;
}

type Status =
    | { state: 'idle' }
    | { state: 'working' }
    | { state: 'done'; alreadyRecorded?: true }
    | { state: 'error'; message: string }
    /**
     * Rebuilt card whose receipts could not be read and that this device cannot
     * vouch for: neither done nor a fresh Confirm on a guess. `checking` while
     * "Check again" reads them.
     */
    | { state: 'unknown'; checking?: true };

const failed = (): Status => ({ state: 'error', message: translateUiString("That didn't work. Try again.") });
/** Some rows of a multi-log landed: the same card's retry logs only the rest. */
const partlyLogged = (done: number, total: number): Status => ({
    state: 'error',
    message: fillTokens(translateUiString('Logged {done} of {total}. Try again to finish.'), {
        '{done}': String(done),
        '{total}': String(total),
    }),
});
/**
 * What a rebuilt card shows for what is known about it. null = keep what it
 * shows (a write is running on this device).
 */
function statusForCardState(state: CardWriteState, total: number): Status | null {
    switch (state.state) {
        case 'confirmed': return { state: 'done' };
        case 'partial': return partlyLogged(state.items.filter((o) => o === 'saved').length, total);
        case 'unknown': return { state: 'unknown' };
        case 'unconfirmed': return { state: 'idle' };
        case 'in_flight': return null;
    }
}
/**
 * The free-Pro pilot refused the write (PT402 access_required, inside the same
 * transaction, so nothing landed). Retrying cannot change that, so the card says
 * what QuickExpenseModal and userFacingError say, never "Try again".
 */
const accessRefused = (): Status => ({ state: 'error', message: translateUiString(USER_FACING_MESSAGES.accessRequired) });

/** The text scale from which the action buttons stack, one to a row (same threshold as the dashboard's plan line). */
const LARGE_TEXT_SCALE = 1.3;

/** "Fri 26 Sep" for a YYYY-MM-DD day, in the user's language; the raw date if the runtime can't. */
export function shortDate(ymd: string): string {
    try {
        // Plain 'en' is US order ("Sat, Nov 7"); Stash's English is British.
        const language = getActiveTranslationLanguage();
        return new Date(`${ymd}T12:00:00`).toLocaleDateString(language === 'en' ? 'en-GB' : language, {
            weekday: 'short', day: 'numeric', month: 'short',
        });
    } catch {
        return ymd;
    }
}

/** Case/whitespace-insensitive exact match — "japan trip" must find "Japan Trip". */
const normalizeName = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

/**
 * One row to log, with the reference its idempotency key is derived from, and
 * the time it is recorded at (default: now).
 */
export type LogRequest = ProposedLogItem & { reference: string; createdAt?: string };

/**
 * Log rows through log_manual_transaction: the insert and the wallet move in
 * one transaction, keyed by `local:<reference>`, so a retry is a no-op for
 * every row that already landed. Expense rows then run afterExpenseLogged, but
 * only when THIS call inserted them, so a retry never counts a log twice. Rows
 * are independent: one failure does not stop the rest, and the caller retries
 * with the same references.
 *
 * Shared by this card and AffordabilityResultCard's "Log {amount}" button.
 */
export async function logProposedItems(opts: {
    userId: string;
    currencyCode: string;
    items: LogRequest[];
    surface: ExpenseLogSurface;
    /** Analytics only: the expense journey these rows are logged under. */
    analytics?: { journeyId: string };
}): Promise<{
    logged: number;
    failed: number;
    /** Positions (in `items`) whose row is confirmed saved, this call or an earlier one. */
    savedIndexes: number[];
    /** Analytics: rows an earlier attempt had already committed (counted in `logged`). */
    duplicates: number;
    /** Analytics: the first failure's closed code. */
    errorCode?: ErrorCode;
    /** A row was refused by the free-Pro pilot (access_required): a retry cannot land it. */
    accessRefused?: true;
}> {
    let logged = 0;
    let failedCount = 0;
    let duplicates = 0;
    let firstError: ErrorCode | undefined;
    let refused = false;
    const savedIndexes: number[] = [];
    const noteFailure = (err: unknown) => {
        if (firstError === undefined) firstError = classifyExpenseError(err).error_code;
        if (isAccessRequiredError(err)) refused = true;
    };
    const ctx = opts.analytics?.journeyId ? { journeyId: opts.analytics.journeyId } : undefined;
    for (const [index, item] of opts.items.entries()) {
        const signed = item.type === 'expense' ? -Math.abs(item.amount) : Math.abs(item.amount);
        try {
            const { data, error } = await supabase.rpc('log_manual_transaction', {
                p_user_id: opts.userId,
                p_amount: signed,
                p_merchant: item.description,
                p_category: item.category,
                p_type: item.type,
                p_created_at: item.createdAt ?? new Date().toISOString(),
                p_external_id: txnExternalIdForLocalId(item.reference),
            });
            const row = (Array.isArray(data) ? data[0] : data) as { transaction_id?: string; inserted?: boolean } | null;
            if (error || !row?.transaction_id) {
                failedCount += 1;
                noteFailure(error);
                continue;
            }
            logged += 1;
            savedIndexes.push(index);
            // inserted:false = an earlier attempt of this same row committed
            // and its response was lost. The row is there; its effects ran then.
            if (row.inserted !== true) {
                duplicates += 1;
                continue;
            }
            if (item.type === 'expense') {
                afterExpenseLogged(opts.userId, {
                    id: row.transaction_id,
                    amount: item.amount,
                    currency: opts.currencyCode,
                    merchant: item.description,
                    category: item.category,
                }, opts.surface, ctx);
            } else {
                try {
                    trackTransactionLogged(
                        { category: item.category, amount: item.amount, currency: opts.currencyCode, surface: opts.surface },
                        { journey_id: ctx?.journeyId, direction: 'income', currency_iso: opts.currencyCode, persistence: 'server_confirmed' },
                    );
                } catch { /* best-effort */ }
            }
        } catch (err) {
            failedCount += 1;
            noteFailure(err);
        }
    }
    if (logged > 0) emitDashboardInvalidate('atlas-log');
    return { logged, failed: failedCount, savedIndexes, duplicates, ...(firstError ? { errorCode: firstError } : {}), ...(refused ? { accessRefused: true as const } : {}) };
}

/**
 * Analytics: one logProposedItems call as a save try of an Atlas journey.
 * Everything new landed (some may have been there already): server_confirmed,
 * and the journey is done. Only rows that were already there: duplicates_only,
 * done. Some landed, some failed: partial; nothing landed: failed. Either way
 * the card offers "Try again", so the journey stays open for the retry.
 *
 * `cardGone`: the card unmounted while the log was in flight. Its unmount end
 * waited for this save (the journey was at saving_server), so whatever is
 * still open ends now, exit unmount.
 */
export function noteAtlasLogResult(
    journey: JourneyHandle,
    saveTry: SaveTry,
    result: { logged: number; failed: number; duplicates: number; errorCode?: ErrorCode },
    cardGone = false,
): void {
    try {
        const inserted = result.logged - result.duplicates;
        const items = { saved: inserted, duplicate: result.duplicates, notSaved: result.failed };
        if (result.failed === 0 && inserted > 0) {
            saveTry.result({ outcome: 'server_confirmed', items, logDelayNewest: 'same_day' });
            journey.end();
        } else if (result.failed === 0 && result.duplicates > 0) {
            saveTry.result({ outcome: 'duplicates_only', items });
            journey.end();
        } else if (result.logged > 0) {
            saveTry.result({ outcome: 'partial', items, errorCode: result.errorCode, logDelayNewest: 'same_day' });
        } else {
            saveTry.result({ outcome: 'failed', items, errorCode: result.errorCode });
        }
        if (cardGone) journey.end({ exitVia: 'unmount' });
    } catch {
        // analytics never reaches the card
    }
}

/** Analytics: logProposedItems threw, so the try failed (see noteAtlasLogResult for `cardGone`). */
export function noteAtlasLogThrew(journey: JourneyHandle, saveTry: SaveTry, err: unknown, cardGone = false): void {
    try {
        const code = classifyExpenseError(err);
        saveTry.result({ outcome: 'failed', errorCode: code.error_code, errorStatus: code.error_status });
        if (cardGone) journey.end({ exitVia: 'unmount' });
    } catch {
        // analytics never reaches the card
    }
}

const roundCents = (n: number) => Math.round(n * 100) / 100;

/**
 * Set one category's monthly limit (0 clears it) and keep profiles.monthly_budget
 * equal to the spendable total: every category limit except Savings. That is the
 * invariant the budget editor (EditBudgetModal.handleSaveAll) and the
 * update_budget RPC keep, computed with the editor's own splitter
 * (lib/budgetCategories::splitBudgetBySpendable).
 *
 * A user with a headline budget but no category limits yet (about half of the
 * budgeted accounts in prod on 2026-09-23) keeps that headline: the rest of it
 * goes to Other in the same upsert, the way the update_budget RPC puts a whole
 * budget into Other, instead of the budget shrinking to this one category.
 *
 * Every step is safe to repeat, so a failure anywhere returns false and a retry
 * of the card finishes the job. `category` must already be canonical and not
 * Savings. The profile write is update().eq('id'): an upsert on profiles is 42501.
 */
export async function applyCategoryBudget(userId: string, category: string, monthlyLimit: number): Promise<boolean> {
    const { data: rows, error: readError } = await supabase
        .from('category_budgets')
        .select('category_name, monthly_limit')
        .eq('user_id', userId);
    if (readError) return false;
    const limits: Record<string, number> = {};
    for (const row of (rows ?? []) as { category_name: string; monthly_limit: unknown }[]) {
        limits[row.category_name] = Number(row.monthly_limit) || 0;
    }

    const writes = [{ user_id: userId, category_name: category, monthly_limit: roundCents(monthlyLimit) }];
    if (splitBudgetBySpendable(limits).spendable <= 0 && category !== 'Other') {
        const { data: profile, error: profileError } = await supabase
            .from('profiles')
            .select('monthly_budget')
            .eq('id', userId)
            .maybeSingle();
        if (profileError) return false;
        const rest = roundCents((Number((profile as { monthly_budget?: unknown } | null)?.monthly_budget) || 0) - monthlyLimit);
        if (rest > 0) writes.push({ user_id: userId, category_name: 'Other', monthly_limit: rest });
    }

    // One statement, so the carried-over Other row and the new limit land together.
    const { error: upsertError } = await supabase
        .from('category_budgets')
        .upsert(writes, { onConflict: 'user_id,category_name' });
    if (upsertError) return false;

    for (const write of writes) limits[write.category_name] = write.monthly_limit;
    const { spendable } = splitBudgetBySpendable(limits);
    const { error: syncError } = await supabase
        .from('profiles')
        .update({ monthly_budget: roundCents(spendable) })
        .eq('id', userId);
    return !syncError;
}

/** The row a delete/edit card names, only if it still matches what the card states. */
async function readProposedRow(userId: string, transactionId: string, statedAmount: number):
    Promise<{ row: { amount: number; type: string | null } } | { status: Status }> {
    const { data, error } = await supabase
        .from('transactions')
        .select('id, amount, type')
        .eq('id', transactionId)
        .eq('user_id', userId)
        .maybeSingle();
    if (error) return { status: failed() };
    if (!data) return { status: { state: 'error', message: translateUiString("I couldn't find that transaction.") } };
    const amount = Number((data as { amount: unknown }).amount);
    // The card promised to change THIS row at THIS amount. If it moved since
    // Atlas read it, touch nothing: the user confirmed something else.
    if (!Number.isFinite(amount) || !sameProposalAmount(Math.abs(amount), statedAmount)) {
        return { status: { state: 'error', message: translateUiString('That transaction has changed. Ask Atlas again.') } };
    }
    return { row: { amount, type: (data as { type?: string | null }).type ?? null } };
}

function MoneyActionProposalCard({
    proposal,
    userId,
    proposalRef,
    currencyCode,
    goals,
    onCompleted,
    onDismiss,
    verifyReceipt,
    proposedAt,
}: Omit<ActionProposalCardProps, 'proposal'> & { proposal: Exclude<ActionProposal, { kind: 'shopping_list' }> }) {
    // A card confirmed before (this row remounted: a conversation switch or a
    // far scroll) opens as done, never with a live Confirm to tap again.
    const appliedKey = appliedProposalKey(userId, proposalRef);
    const [status, setStatus] = useState<Status>(() => (isProposalApplied(appliedKey) ? { state: 'done' } : { state: 'idle' }));
    const [dismissed, setDismissed] = useState(false);
    useEffect(() => {
        let live = true;
        void hydrateAppliedProposals().then(() => {
            if (live && isProposalApplied(appliedKey)) setStatus({ state: 'done' });
        });
        return () => { live = false; };
    }, [appliedKey]);
    /**
     * Synchronous double-write latch. `disabled` and the `status` check are both
     * driven by React state, which does NOT update until the next render — two
     * taps dispatched in the same frame therefore both read `idle` and both run
     * the write. Logs survive that on their external_id, but create_pot and
     * contribute_to_goal have no idempotency key at all, so a double-tap creates
     * two pots or debits the wallet twice. This ref flips before the first
     * await, which is the only place that can't be raced.
     */
    const inFlightRef = useRef(false);
    // Analytics: the expense journey a log card's taps belong to (a retry reuses
    // it). Leaving the card with a log still unfinished ends it; leaving while a
    // log is in flight leaves the end to that log (runLog, once it settles).
    const logJourneyRef = useRef<{ ref: string; journey: JourneyHandle } | null>(null);
    const mountedRef = useRef(true);
    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
            logJourneyRef.current?.journey.end({ exitVia: 'unmount' });
        };
    }, []);

    // goalId null: this hook is used purely for its saveToGoal writer, so it
    // must not subscribe to (or fetch) any one goal's contribution list.
    const { saveToGoal } = useGoalWithdrawals(null);

    // At the largest accessibility text sizes the buttons cannot share a row (the confirm label
    // broke a letter per line while "Not now" grew into a circle), so each takes a row of its own.
    // Ordinary sizes keep the row exactly as it was.
    const { fontScale } = useWindowDimensions();
    const largeText = fontScale > LARGE_TEXT_SCALE;

    const money = useCallback(
        (amount: number) => formatIsolatedAmount('', formatMoneyAnyCurrency(amount, currencyCode)),
        [currencyCode],
    );

    const matchedGoal = useMemo(() => {
        if (proposal.kind !== 'contribute_to_goal') return null;
        const wanted = normalizeName(proposal.goal_name);
        return goals.find((g) => normalizeName(g.name) === wanted) ?? null;
    }, [proposal, goals]);

    // A rebuilt card (reopened, or opened on another device): the receipts, plus any
    // write this device started, say where it stands: done, partly logged (the same
    // card's "Try again" finishes it, on the same keys), still to confirm, or unknown
    // when the receipts can't be read (never done or a fresh Confirm on a guess). Only
    // moves a card the user is not acting on (idle or unknown). plan_day has no receipt
    // and re-planning the same date changes the same row, so it keeps its own flow.
    const matchedGoalId = matchedGoal?.id ?? null;
    const [receiptCheck, setReceiptCheck] = useState(0);
    useEffect(() => {
        if ((!verifyReceipt && receiptCheck === 0) || !hasProposalReceipt(proposal)) return;
        let live = true;
        const settle = (next: Status) => setStatus((prev) => (prev.state === 'idle' || prev.state === 'unknown' ? next : prev));
        void (async () => {
            await hydrateAppliedProposals();
            if (!live) return;
            if (isProposalApplied(appliedKey)) { settle({ state: 'done' }); return; }
            const revision = proposalStateRevision(appliedKey);
            const receipts = await readProposalReceipts(userId, proposalRef, proposal, { goalId: matchedGoalId });
            if (!live) return;
            if (isProposalApplied(appliedKey)) { settle({ state: 'done' }); return; }
            const total = cardWriteCount(proposal);
            // The device's state as it is now: a write may have started or settled while the read was out.
            const { state, stale } = cardWriteStateAfterRead(appliedKey, total, receipts, revision);
            if (state.state === 'confirmed') markProposalApplied(appliedKey);
            // Read after everything this device did, and nothing landed: no write is outstanding any more.
            if (state.state === 'unconfirmed' && receipts.read && !stale) clearProposalWrite(appliedKey);
            const next = statusForCardState(state, total);
            if (next) settle(next);
        })();
        return () => { live = false; };
    }, [verifyReceipt, appliedKey, userId, proposalRef, proposal, matchedGoalId, receiptCheck]);
    const checkAgain = useCallback(() => {
        setStatus({ state: 'unknown', checking: true });
        setReceiptCheck((n) => n + 1);
    }, []);

    /**
     * Recorded on the device right BEFORE a write leaves it (lib/appliedProposals):
     * a lost response or an app killed mid-write then reads as "outcome unknown"
     * until the receipts say otherwise, never as "nothing was saved".
     */
    const writeStartedRef = useRef(false);
    const beginWrite = useCallback(async () => {
        writeStartedRef.current = true;
        await beginProposalWrite(appliedKey);
    }, [appliedKey]);

    // plan_day: the card prices the plan itself from a FRESH engine result, loaded
    // when the card shows and again at the tap. This row is rendered whenever the chat
    // opens, which can be a day after Atlas wrote it, so nothing here is read from the
    // message or from the screen's earlier context.
    const isPlanDay = proposal.kind === 'plan_day';
    const planIsDone = status.state === 'done';

    const [planCheck, setPlanCheck] = useState<PlanDayCheck | null>(null);
    const [planLoadFailed, setPlanLoadFailed] = useState(false);
    const [planLoadNonce, setPlanLoadNonce] = useState(0);
    useEffect(() => {
        // An already-planned card opens as done and needs no numbers.
        if (!isPlanDay || planIsDone) return;
        let live = true;
        setPlanLoadFailed(false);
        loadPlanDayCheck(userId)
            .then((check) => { if (live) setPlanCheck(check); })
            .catch(() => { if (live) setPlanLoadFailed(true); });
        return () => { live = false; };
    }, [isPlanDay, planIsDone, userId, planLoadNonce]);
    const planView = useMemo(
        () => (proposal.kind === 'plan_day' && planCheck ? planDayView(planCheck, proposal) : null),
        [proposal, planCheck],
    );
    const planReady: PlanDayReady | null = planView?.kind === 'ready' ? planView : null;
    // Read at render, so a card left open past midnight expires on the next render;
    // the confirm checks again at the tap. A plan's day is judged on the plan engine's
    // own clock (the loaded check), the same clock planDayView prices it on.
    const pastExpiry = status.state !== 'done' && isProposalExpired(proposal, {
        proposedAt,
        now: isPlanDay ? planCheck?.now : undefined,
    }) && (!isPlanDay || planCheck != null);
    // A started write whose outcome is not known yet: past its expiry it may still have landed, so it
    // shows "Couldn't check" rather than "This offer has expired. Nothing was changed."
    const outcomeOpen = status.state !== 'done' && hasProposalReceipt(proposal) && proposalAttempt(appliedKey) != null;
    const expired = pastExpiry && !outcomeOpen;

    const runLog = useCallback(async (): Promise<Status> => {
        if (proposal.kind !== 'log_transaction' && proposal.kind !== 'log_transactions') return { state: 'idle' };
        // A single log keeps the key it always had (the message id); each row
        // of a multi-log gets its own, so a retry finishes only what is missing.
        // Dated when they told Stash about it (the reply's time), never at the tap.
        const createdAt = logTimestampFor(proposedAt);
        const items: LogRequest[] = proposal.kind === 'log_transaction'
            ? [{ amount: proposal.amount, type: proposal.type, description: proposal.description, category: proposal.category, reference: proposalRef, createdAt }]
            : proposal.items.map((item, i) => ({ ...item, reference: `${proposalRef}:${i}`, createdAt }));
        // Analytics: the tap is the journey; a "Try again" tap is its next save try.
        const held = logJourneyRef.current;
        const journey = held && held.ref === proposalRef && !held.journey.isEnded()
            ? held.journey
            : beginExpenseJourney({ surface: 'atlas_proposal', startKind: 'commit_tap', entryPoint: 'atlas_proposal_card', userId });
        logJourneyRef.current = { ref: proposalRef, journey };
        const saveTry = (journey.currentAttempt() ?? journey.beginAttempt('atlas_proposal')).beginSave();
        journey.stage('saving_server');
        let result: Awaited<ReturnType<typeof logProposedItems>>;
        await beginWrite();
        try {
            result = await logProposedItems({ userId, currencyCode, items, surface: 'atlas_proposal', analytics: { journeyId: journey.id } });
        } catch (err) {
            settleProposalWrite(appliedKey);
            noteAtlasLogThrew(journey, saveTry, err, !mountedRef.current);
            throw err;
        }
        // Which rows came back saved; the rest are not known to have failed (a
        // failure response can hide a committed row), so they stay unrecorded.
        settleProposalWrite(appliedKey, result.savedIndexes);
        noteAtlasLogResult(journey, saveTry, result, !mountedRef.current);
        if (result.failed === 0) return { state: 'done' };
        if (result.logged === 0) return result.accessRefused ? accessRefused() : failed();
        return partlyLogged(result.logged, items.length);
    }, [proposal, userId, proposalRef, currencyCode, proposedAt, beginWrite, appliedKey]);

    const runPlanAction = useCallback(async (): Promise<Status> => {
        if (proposal.kind !== 'create_pot' && proposal.kind !== 'create_goal' && proposal.kind !== 'update_budget' && proposal.kind !== 'add_planned_bill') return { state: 'idle' };
        if (proposal.kind === 'create_pot' && !(await canCreatePot(userId))) return { state: 'error', message: translateUiString('You have reached your pot limit.') };
        if (proposal.kind === 'create_goal' && !(await canCreateGoal(userId))) return { state: 'error', message: translateUiString('You have reached your goal limit.') };
        // The server commits the action and its receipt together. Reopening the
        // same chat or retrying after a lost response cannot create it twice.
        // Opt-in and this proposal under the same reply: the server could not
        // link them (the memory did not exist yet), so the memory the user just
        // saved rides in the action.
        const savedMemoryId = (proposal.kind === 'create_goal' || proposal.kind === 'add_planned_bill') && !proposal.memory_id
            ? savedMemoryIdForMessage(appliedKey)
            : null;
        const action = savedMemoryId ? { ...proposal, memory_id: savedMemoryId } : proposal;
        await beginWrite();
        const { error, data } = await supabase.rpc('atlas_apply_plan_action', {
            p_reference: proposalRef, p_action: action, p_currency: currencyCode,
        });
        // The memory this came from is already linked to a record: the work is
        // done, so show it as done rather than as a failure.
        const alreadyRecorded = !!error && /already recorded/i.test(String((error as { message?: unknown }).message ?? ''));
        if (error && !alreadyRecorded) return isAccessRequiredError(error) ? accessRefused() : failed();
        emitDashboardInvalidate('atlas-plan-action');
        const linkedMemory = (proposal.kind === 'create_goal' || proposal.kind === 'add_planned_bill') ? (proposal.memory_id ?? savedMemoryId) : null;
        if (linkedMemory) emitMemoriesChanged();
        // Proposal applied BEFORE the opt-in: keep the record so saving the
        // memory can link it afterwards. Never claimed; a failed link is silent.
        if (!linkedMemory && !alreadyRecorded && (proposal.kind === 'create_goal' || proposal.kind === 'add_planned_bill') && typeof data?.id === 'string') {
            noteRecordForMessage(appliedKey, proposal.kind === 'create_goal' ? 'goal' : 'planned_cashflow', data.id);
        }
        if (alreadyRecorded) return { state: 'done', alreadyRecorded: true };
        // Priority and kind are set inside atlas_apply_plan_action itself (migration
        // 20260929123403_atlas_create_goal_priority.sql): HIGH for a goal dated
        // within 8 weeks, and kind 'event' for any dated goal. Until that migration
        // is applied, Atlas goals start medium, which is safe.
        if (proposal.kind === 'create_goal') emitGoalsChanged({ reason: 'created', goalId: data?.id });
        return { state: 'done' };
    }, [proposal, proposalRef, userId, currencyCode, appliedKey, beginWrite]);

    const runContributeToGoal = useCallback(async (): Promise<Status> => {
        if (proposal.kind !== 'contribute_to_goal') return { state: 'idle' };
        if (!matchedGoal) {
            return { state: 'error', message: translateUiString("I couldn't find that goal.") };
        }
        // A request id derived from THIS card (user + proposal + goal) makes the
        // write idempotent across double taps, retries and reopening the chat:
        // the server records it at most once (record_personal_goal_saving).
        const requestId = goalContributionRequestId(userId, proposalRef, matchedGoal.id);
        await beginWrite();
        const res = await saveToGoal(matchedGoal.id, proposal.amount, { name: matchedGoal.name }, { requestId });
        if (!res.success) {
            return {
                state: 'error',
                message: res.message || translateUiString("That didn't work. Try again."),
            };
        }
        return { state: 'done' };
    }, [proposal, matchedGoal, saveToGoal, userId, proposalRef, beginWrite]);

    const runSetCategoryBudget = useCallback(async (): Promise<Status> => {
        if (proposal.kind !== 'set_category_budget') return { state: 'idle' };
        // Canonicalised again at the write: every category_budgets row must be
        // one of the canonical names, whatever reached this card.
        const category = canonicalizeBudgetCategory(proposal.category);
        if (isSavingsCategory(category)) return failed();
        // 0 is how the budget editor clears a category too.
        if (!(await applyCategoryBudget(userId, category, proposal.monthly_limit))) return failed();
        emitDashboardInvalidate('atlas-category-budget');
        return { state: 'done' };
    }, [proposal, userId]);

    const runDeleteTransaction = useCallback(async (): Promise<Status> => {
        if (proposal.kind !== 'delete_transaction') return { state: 'idle' };
        const read = await readProposedRow(userId, proposal.transaction_id, proposal.amount);
        if ('status' in read) return read.status;
        const { error } = await deleteTransaction({ userId, id: proposal.transaction_id, analytics: { surface: 'atlas_card' } });
        if (error) return failed();
        return { state: 'done' };
    }, [proposal, userId]);

    const runEditTransaction = useCallback(async (): Promise<Status> => {
        if (proposal.kind !== 'edit_transaction') return { state: 'idle' };
        const read = await readProposedRow(userId, proposal.transaction_id, proposal.amount);
        if ('status' in read) return read.status;
        const { changes } = proposal;
        // The row keeps its direction: a new size on an expense stays an
        // expense (the same rule the review queue uses).
        const newSignedAmount = changes.amount != null
            ? signedAmountForMagnitudeEdit({ parsedMagnitude: changes.amount, currentSignedAmount: read.row.amount, type: read.row.type })
            : read.row.amount;
        const { error } = await editTransactionAmount({
            userId,
            id: proposal.transaction_id,
            newSignedAmount,
            ...(changes.description ? { merchant: changes.description } : {}),
            ...(changes.category ? { category: changes.category } : {}),
            analytics: { surface: 'atlas_card' },
        });
        if (error) {
            // The server refused to turn a free-allowance expense into money in (D26): the row is untouched, so the
            // card says why in one plain line instead of the generic failure.
            if (isAccessRequiredError(error)) return { state: 'error', message: allowanceEditRefused() };
            return failed();
        }
        return { state: 'done' };
    }, [proposal, userId]);

    const runPlanDay = useCallback(async (): Promise<Status> => {
        if (proposal.kind !== 'plan_day') return { state: 'idle' };
        // Only a card that showed its numbers can write them.
        if (!planReady) return failed();
        // The card promised these numbers; read them again at the tap. Midnight may have
        // passed, or a log / another plan may have moved them since the card drew.
        let fresh: PlanDayCheck;
        try {
            fresh = await loadPlanDayCheck(userId);
        } catch {
            return failed();
        }
        const now = planDayView(fresh, proposal);
        if (now.kind !== 'ready') {
            // The day went by, or plans stopped being possible: the card redraws as its one plain line.
            setPlanCheck(fresh);
            return { state: 'idle' };
        }
        if (!samePlanDayView(planReady, now, fresh.minorUnitFactor)) {
            setPlanCheck(fresh);
            return { state: 'error', message: translateUiString('Your numbers just changed. Check the card and tap again.') };
        }
        // One date, one plan: re-tapping (or a retry after a lost response) changes the
        // same row, never adds a second. The store refreshes the dashboard itself.
        await beginWrite();
        const res = await planBigDay({
            day: now.date,
            amount: now.amount,
            label: proposal.label,
            currencyCode: fresh.homeCurrency || currencyCode,
            dailyAmount: now.otherDaily,
            normalDaily: now.normalDaily,
            source: 'atlas',
            expectedPlan: now.existingPlan,
        });
        if (res.ok) return { state: 'done' };
        if (res.error === PLAN_WRITE_STALE) {
            // The server refused before writing: nothing is outstanding for this card.
            clearProposalWrite(appliedKey);
            writeStartedRef.current = false;
            // Another device planned this date between our read and our write, so nothing was
            // written. Load the numbers again (they now include that plan), redraw, and ask for
            // another tap: never the generic failure, and never overwrite a plan the user has
            // not seen.
            try {
                setPlanCheck(await loadPlanDayCheck(userId));
            } catch {
                setPlanLoadNonce((n) => n + 1);
            }
            return { state: 'error', message: translateUiString('Your numbers just changed. Check the card and tap again.') };
        }
        return failed();
    }, [proposal, planReady, userId, currencyCode, beginWrite, appliedKey]);

    const handleChangeAmount = useCallback(() => {
        if (proposal.kind !== 'plan_day' || !planReady) return;
        // Opens the plan sheet pre-filled with what the card would write; the sheet owns
        // the limit and the save from here.
        requestPlanDaySheet({
            date: planReady.date,
            amount: planReady.amount,
            ...(proposal.label !== PLAN_LABEL_DEFAULT ? { label: proposal.label } : {}),
            source: 'atlas',
        });
    }, [proposal, planReady]);

    const handleConfirm = useCallback(async () => {
        if (inFlightRef.current) return;
        if (status.state === 'working' || status.state === 'done') return;
        // Checked again at the tap: the day may have turned since the card drew. (A plan's
        // day is checked again in runPlanDay against the fresh engine read.)
        if (proposal.kind !== 'plan_day' && isProposalExpired(proposal, { proposedAt })) return;
        inFlightRef.current = true;
        writeStartedRef.current = false;
        setStatus({ state: 'working' });
        let next: Status;
        try {
            await hydrateAppliedProposals();
            if (isProposalApplied(appliedKey)) {
                setStatus({ state: 'done' });
                return;
            }
            try {
                switch (proposal.kind) {
                    case 'log_transaction':
                    case 'log_transactions': next = await runLog(); break;
                    case 'contribute_to_goal': next = await runContributeToGoal(); break;
                    case 'set_category_budget': next = await runSetCategoryBudget(); break;
                    case 'delete_transaction': next = await runDeleteTransaction(); break;
                    case 'edit_transaction': next = await runEditTransaction(); break;
                    case 'plan_day': next = await runPlanDay(); break;
                    default: next = await runPlanAction();
                }
            } catch {
                next = failed();
            }
            // The write came back (or threw). A failure is not proof nothing landed:
            // the response of a committed write can be lost. The receipts settle it,
            // so a committed card shows done and a partly logged one says how far it got.
            if (writeStartedRef.current) settleProposalWrite(appliedKey, next.state === 'done' ? [0] : []);
            if (next.state === 'error' && writeStartedRef.current && hasProposalReceipt(proposal)) {
                const revision = proposalStateRevision(appliedKey);
                const receipts = await readProposalReceipts(userId, proposalRef, proposal, { goalId: matchedGoal?.id ?? null });
                const total = cardWriteCount(proposal);
                const { state: known } = cardWriteStateAfterRead(appliedKey, total, receipts, revision);
                if (known.state === 'confirmed') next = { state: 'done' };
                else if (known.state === 'partial') next = partlyLogged(known.items.filter((o) => o === 'saved').length, total);
            }
        } catch {
            next = failed();
        } finally {
            // Released so a FAILED write can be retried; a successful one is
            // held shut by the status === 'done' guard above.
            inFlightRef.current = false;
        }
        setStatus(next);
        if (next.state === 'done') {
            markProposalApplied(appliedKey);
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
            // An approved Atlas action is a completed money action (meaningful return, EXPERIMENT.md).
            noteReturnAction(userId, 'action_approved');
            onCompleted?.();
        }
    }, [status.state, appliedKey, userId, proposal.kind, runLog, runPlanAction, runContributeToGoal, runSetCategoryBudget, runDeleteTransaction, runEditTransaction, runPlanDay, onCompleted, proposal, proposedAt, proposalRef, matchedGoal]);

    const memoryId = (proposal.kind === 'create_goal' || proposal.kind === 'add_planned_bill') ? proposal.memory_id : undefined;
    const handleDismiss = useCallback(() => {
        setDismissed(true);
        // Turning the suggestion down means "don't offer this again", never "forget it".
        if (memoryId) void dismissMemorySuggestion(memoryId);
        onDismiss?.();
    }, [onDismiss, memoryId]);

    if (dismissed) return null;

    const planMoney = (amount: number) => formatIsolatedAmount('', formatMoneyAnyCurrency(amount, planCheck?.homeCurrency || currencyCode));
    const { title, Icon, doneLabel, confirmLabel } = describe(proposal);
    // plan_day shows "Plan it" only for a plan it can price; every other state is one plain line.
    const showConfirm = proposal.kind !== 'plan_day' || planReady !== null;
    const planNote = planView && planView.kind !== 'ready' ? planViewLine(planView) : null;

    // Resolved BEFORE the tap, so a proposal naming a goal the user doesn't
    // have never shows a Confirm button it would only fail behind.
    const unresolvedGoal = proposal.kind === 'contribute_to_goal' && !matchedGoal;
    const perMonth = (amount: number) => fillTokens(translateUiString('{amount} / month'), { '{amount}': money(amount) });

    return (
        <View style={styles.card}>
            <View style={styles.headerRow}>
                <Icon size={14} color={C.aiAccent} />
                <Text style={styles.eyebrow}>{title}</Text>
            </View>

            {proposal.kind === 'update_budget' && <>
                <Text style={styles.amount}>{perMonth(proposal.monthly_budget)}</Text>
                <Text style={styles.detailLabel}>{translateUiString('Spending categories will scale to this total. Your savings allocation stays the same.')}</Text>
            </>}
            {proposal.kind === 'create_goal' && <>
                <Text style={styles.primary} translate={false}>{proposal.name}</Text>
                <Text style={styles.amount}>{money(proposal.target_amount)}</Text>
                {proposal.target_date && <Text style={styles.detailValue}>{proposal.target_date}</Text>}
            </>}
            {proposal.kind === 'add_planned_bill' && <>
                <Text style={styles.primary} translate={false}>{proposal.label}</Text>
                <View style={styles.amountRow}>
                    <Text style={styles.amount}>{money(proposal.amount)}</Text>
                    <Text style={styles.detailLabel} translate={false}>{currencyCode}</Text>
                </View>
                <View style={styles.detailRow}>
                    <Text style={styles.detailValue} translate={false}>{shortDate(proposal.due_date)}</Text>
                    <Text style={styles.detailLabel}>{translateUiString('One-off')}</Text>
                </View>
                <Text style={styles.detailLabel}>{translateUiString("Adds a planned bill to your calendar. It doesn't move money.")}</Text>
            </>}
            {proposal.kind === 'log_transaction' && (
                <>
                    <Text style={styles.primary} translate={false}>{proposal.description}</Text>
                    <View style={styles.detailRow}>
                        <Text style={styles.detailLabel}>{translateUiString('Category')}</Text>
                        <Text style={styles.detailValue}>{proposal.category}</Text>
                    </View>
                    <Text style={styles.amount}>{money(proposal.amount)}</Text>
                </>
            )}

            {proposal.kind === 'log_transactions' && proposal.items.map((item, i) => (
                <View key={i} style={styles.itemRow}>
                    <View style={styles.itemText}>
                        <Text style={styles.itemName} numberOfLines={1} translate={false}>{item.description}</Text>
                        <Text style={styles.detailLabel}>{item.category}</Text>
                    </View>
                    {/* Income reads "+", so a mixed list says which way each row moves money. */}
                    <Text style={styles.itemAmount}>{item.type === 'income' ? `+${money(item.amount)}` : money(item.amount)}</Text>
                </View>
            ))}

            {proposal.kind === 'create_pot' && (
                <>
                    <Text style={styles.primary} translate={false}>{proposal.name}</Text>
                    {/* No target row: pots have no target column, so a target
                        shown here would be a number the confirm never writes. */}
                    {proposal.initial_amount != null && (
                        <View style={styles.detailRow}>
                            <Text style={styles.detailLabel}>{translateUiString('Starting with')}</Text>
                            <Text style={styles.detailValue}>{money(proposal.initial_amount)}</Text>
                        </View>
                    )}
                </>
            )}

            {proposal.kind === 'contribute_to_goal' && (
                <>
                    <Text style={styles.primary} translate={false}>{proposal.goal_name}</Text>
                    <Text style={styles.amount}>{money(proposal.amount)}</Text>
                </>
            )}

            {proposal.kind === 'set_category_budget' && (
                <>
                    <Text style={styles.primary}>{proposal.category}</Text>
                    {proposal.monthly_limit > 0
                        ? <Text style={styles.amount}>{perMonth(proposal.monthly_limit)}</Text>
                        : <Text style={styles.detailValue}>{translateUiString('Removes the limit on this category.')}</Text>}
                </>
            )}

            {proposal.kind === 'delete_transaction' && (
                <>
                    <Text style={styles.primary} translate={false}>{proposal.description}</Text>
                    <Text style={styles.detailValue} translate={false}>{shortDate(proposal.date)}</Text>
                    <Text style={styles.amount}>{money(proposal.amount)}</Text>
                </>
            )}

            {proposal.kind === 'edit_transaction' && (
                <>
                    <Text style={styles.primary} translate={false}>{proposal.description}</Text>
                    {proposal.changes.amount != null && (
                        <View style={styles.detailRow}>
                            <Text style={styles.detailLabel}>{translateUiString('Amount')}</Text>
                            <Text style={styles.changeValue}>{`${money(proposal.amount)} → ${money(proposal.changes.amount)}`}</Text>
                        </View>
                    )}
                    {proposal.changes.category != null && (
                        <View style={styles.detailRow}>
                            <Text style={styles.detailLabel}>{translateUiString('Category')}</Text>
                            <Text style={styles.changeValue}>{`→ ${translateUiString(proposal.changes.category)}`}</Text>
                        </View>
                    )}
                    {proposal.changes.description != null && (
                        <View style={styles.detailRow}>
                            <Text style={styles.detailLabel}>{translateUiString('Name')}</Text>
                            <Text style={styles.changeValue} numberOfLines={1} translate={false}>{`→ ${proposal.changes.description}`}</Text>
                        </View>
                    )}
                </>
            )}

            {proposal.kind === 'plan_day' && !expired && (
                planReady ? (
                    <>
                        {/* Never a refusal: the plan is written as asked. Past the comfortable room the
                            card says the other days will be lower, and past the whole pool by how much. */}
                        {planReady.beyondRoom && (
                            <Text style={styles.noticeText} translate={false}>
                                {planReady.shortfall > 0
                                    ? fillTokens(translateUiString('That’s {shortfall} more than you have left until payday.'), { '{shortfall}': planMoney(planReady.shortfall) })
                                    : translateUiString('That’s a big day, so your other days will be lower.')}
                            </Text>
                        )}
                        <Text style={styles.primary} translate={false}>
                            {fillTokens(translateUiString('{day}: {amount} (usually {normal})'), {
                                '{day}': planDayName(planReady),
                                '{amount}': planMoney(planReady.amount),
                                '{normal}': planMoney(planReady.normalDaily),
                            })}
                        </Text>
                        {planReady.otherDays > 0 && (
                            <Text style={styles.detailValue} translate={false}>
                                {fillTokens(translateUiString('Every other day until payday: {amount} ({days})'), {
                                    '{amount}': planMoney(planReady.otherDaily),
                                    '{days}': fillTokens(
                                        planReady.otherDays === 1 ? translateUiString('{count} day') : translateUiString('{count} days'),
                                        { '{count}': String(planReady.otherDays) },
                                    ),
                                })}
                            </Text>
                        )}
                    </>
                ) : planNote ? (
                    <Text style={styles.detailValue}>{planNote}</Text>
                ) : planLoadFailed ? (
                    <Text style={styles.errorText}>{translateUiString("That didn't work. Try again.")}</Text>
                ) : (
                    <ActivityIndicator size="small" color={C.muted} style={styles.planLoading} />
                )
            )}

            {status.state === 'done' ? (
                <View style={styles.doneRow}>
                    <Check size={14} color={C.mint} />
                    <Text style={styles.doneText}>
                        {status.alreadyRecorded ? translateUiString('Already in Stash') : doneLabel}
                    </Text>
                </View>
            ) : status.state === 'unknown' || (pastExpiry && outcomeOpen) ? (
                // Receipts unreadable: say so, and offer the one thing that helps. Never a
                // fresh Confirm (it may already be saved) and never "expired, nothing changed".
                <>
                    <Text style={styles.noticeText}>{translateUiString("Couldn't check if this was saved.")}</Text>
                    <View style={styles.actionRow}>
                        <Pressable
                            style={styles.confirmButton}
                            onPress={checkAgain}
                            disabled={status.state === 'unknown' && status.checking === true}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Check again')}
                        >
                            {status.state === 'unknown' && status.checking ? (
                                <ActivityIndicator size="small" color="#0B1220" />
                            ) : (
                                <Text style={styles.confirmText}>{translateUiString('Check again')}</Text>
                            )}
                        </Pressable>
                        <Pressable
                            style={[styles.dismissButton, largeText && styles.dismissButtonLarge]}
                            onPress={handleDismiss}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Dismiss suggestion')}
                        >
                            <Text style={styles.dismissText}>{translateUiString('Not now')}</Text>
                        </Pressable>
                    </View>
                </>
            ) : expired ? (
                <Text style={styles.noticeText}>{translateUiString(EXPIRED_CARD_TEXT)}</Text>
            ) : unresolvedGoal ? (
                <Text style={styles.errorText}>{translateUiString("I couldn't find that goal.")}</Text>
            ) : (
                <>
                    {status.state === 'error' && (
                        <Text style={styles.errorText}>{status.message}</Text>
                    )}
                    <View style={styles.actionRow}>
                        {showConfirm && (
                            <Pressable
                                style={[styles.confirmButton, proposal.kind === 'delete_transaction' && styles.destructiveButton]}
                                onPress={handleConfirm}
                                disabled={status.state === 'working'}
                                accessibilityRole="button"
                                accessibilityLabel={confirmLabel}
                            >
                                {status.state === 'working' ? (
                                    <ActivityIndicator size="small" color="#0B1220" />
                                ) : (
                                    <Text style={styles.confirmText}>{confirmLabel}</Text>
                                )}
                            </Pressable>
                        )}
                        {proposal.kind === 'plan_day' && planLoadFailed && !planView && (
                            <Pressable
                                style={[styles.dismissButton, largeText && styles.dismissButtonLarge]}
                                onPress={() => setPlanLoadNonce((n) => n + 1)}
                                accessibilityRole="button"
                                accessibilityLabel={translateUiString('Try again')}
                            >
                                <Text style={styles.dismissText}>{translateUiString('Try again')}</Text>
                            </Pressable>
                        )}
                        <Pressable
                            style={[styles.dismissButton, largeText && styles.dismissButtonLarge]}
                            onPress={handleDismiss}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Dismiss suggestion')}
                        >
                            <Text style={styles.dismissText}>{translateUiString('Not now')}</Text>
                        </Pressable>
                    </View>
                    {planReady && status.state !== 'working' && (
                        <Pressable
                            style={styles.changeLink}
                            onPress={handleChangeAmount}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Change amount')}
                        >
                            <Text style={styles.dismissText}>{translateUiString('Change amount')}</Text>
                        </Pressable>
                    )}
                </>
            )}
        </View>
    );
}

/** "Today", "Tomorrow", or "Fri 3 Oct": the day a plan is for, in the user's words. ("Today",
 *  never "Tonight": the card is read in the morning too.) The date is the plan sheet's own
 *  chip label (pickedDateLabel), so the card and the sheet name a day the same way, in the
 *  user's language, never the US "Fri, Oct 3" that shortDate gave. */
function planDayName(view: PlanDayReady): string {
    if (view.dayLabel === 'today') return translateUiString('Today');
    if (view.dayLabel === 'tomorrow') return translateUiString('Tomorrow');
    return pickedDateLabel(view.date);
}

/** The one plain line for a plan the card cannot offer. */
function planViewLine(view: Exclude<PlanDayView, { kind: 'ready' }>): string {
    switch (view.kind) {
        case 'unsupported':
            return view.reason === 'runway'
                ? translateUiString("Plans aren't available while you're making your money last.")
                : translateUiString('Plans need a payday set.');
        case 'outside':
            return translateUiString('Plans only cover the days until payday.');
    }
}

/**
 * Eyebrow, icon, done line and button label per kind. The v2 kinds name what
 * the button does ("Delete", not "Confirm"); the v1 kinds keep their label.
 */
function describe(proposal: Exclude<ActionProposal, { kind: 'shopping_list' }>) {
    const confirm = translateUiString('Confirm');
    switch (proposal.kind) {
        case 'update_budget':
            return { title: translateUiString('Update monthly budget'), Icon: Target, doneLabel: translateUiString('Monthly budget updated.'), confirmLabel: confirm };
        case 'create_goal':
            return { title: translateUiString('Create goal'), Icon: Target, doneLabel: translateUiString('Goal created.'), confirmLabel: confirm };
        case 'add_planned_bill':
            return { title: translateUiString('Add planned bill'), Icon: CalendarDays, doneLabel: translateUiString('Added to your calendar.'), confirmLabel: translateUiString('Add to calendar') };
        case 'log_transaction':
            return {
                title: proposal.type === 'income' ? translateUiString('Log income') : translateUiString('Log expense'),
                Icon: Receipt,
                doneLabel: translateUiString('Logged to your spending.'),
                confirmLabel: confirm,
            };
        case 'create_pot':
            return { title: translateUiString('Create pot'), Icon: PiggyBank, doneLabel: translateUiString('Pot created.'), confirmLabel: confirm };
        case 'contribute_to_goal':
            return { title: translateUiString('Add to goal'), Icon: Target, doneLabel: translateUiString('Added to your goal.'), confirmLabel: confirm };
        case 'log_transactions':
            return {
                title: fillTokens(translateUiString('Log {count} items'), { '{count}': String(proposal.items.length) }),
                Icon: Receipt,
                doneLabel: translateUiString('Logged to your spending.'),
                confirmLabel: translateUiString('Log all'),
            };
        case 'set_category_budget':
            return proposal.monthly_limit > 0
                ? { title: translateUiString('Set category budget'), Icon: Wallet, doneLabel: translateUiString('Budget set.'), confirmLabel: translateUiString('Set budget') }
                : { title: translateUiString('Set category budget'), Icon: Wallet, doneLabel: translateUiString('Limit removed.'), confirmLabel: translateUiString('Remove limit') };
        case 'delete_transaction':
            return { title: translateUiString('Delete transaction'), Icon: Trash2, doneLabel: translateUiString('Deleted.'), confirmLabel: translateUiString('Delete') };
        case 'edit_transaction':
            return { title: translateUiString('Edit transaction'), Icon: Pencil, doneLabel: translateUiString('Updated.'), confirmLabel: translateUiString('Save change') };
        case 'plan_day':
            return {
                title: translateUiString('Plan a day'),
                Icon: CalendarDays,
                doneLabel: translateUiString('Planned.'),
                // "Plan {max}" when the ask was over the room (built by the card, which holds the money formatter).
                confirmLabel: translateUiString('Plan it'),
            };
    }
}

const styles = StyleSheet.create({
    card: {
        width: '100%',
        maxWidth: 320,
        marginTop: 8,
        padding: 14,
        borderRadius: RADIUS.card,
        backgroundColor: C.surface1,
        borderWidth: 1,
        borderColor: C.hairline,
        gap: 6,
    },
    headerRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    eyebrow: {
        color: C.aiAccent,
        fontSize: 11,
        letterSpacing: 0.8,
        textTransform: 'uppercase',
        fontWeight: '700',
    },
    primary: { color: C.onSurface, fontSize: 15, fontWeight: '600' },
    detailRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    detailLabel: { color: C.mutedDim, fontSize: 12 },
    detailValue: { color: C.muted, fontSize: 12 },
    changeValue: { color: C.onSurface, fontSize: 12, fontFamily: MONO, flexShrink: 1 },
    amount: { color: C.mint, fontSize: 20, fontFamily: MONO },
    amountRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' },
    itemRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
    itemText: { flex: 1 },
    itemName: { color: C.onSurface, fontSize: 14, fontWeight: '600' },
    itemAmount: { color: C.mint, fontSize: 14, fontFamily: MONO },
    // flexWrap: the buttons size to their labels and wrap onto a row of their own when the
    // labels don't fit side by side (largest text sizes, long translations); the confirm
    // button takes whatever room is left on its row. Never flex: 1 (a zero basis never wraps,
    // so "Plan it" was squeezed to a letter a line instead).
    actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
    // minHeight + vertical padding, not a fixed height: a bigger label grows the button.
    confirmButton: {
        flexGrow: 1,
        flexShrink: 1,
        flexBasis: 'auto',
        minHeight: 38,
        borderRadius: RADIUS.pill,
        backgroundColor: C.mint,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 14,
        paddingVertical: 8,
    },
    // A delete is the one confirm the card cannot take back, so it does not
    // wear the same green as "yes, log it".
    destructiveButton: { backgroundColor: C.danger },
    confirmText: { color: '#0B1220', fontSize: 13, fontWeight: '700' },
    dismissButton: {
        minHeight: 38,
        borderRadius: RADIUS.pill,
        borderWidth: 1,
        borderColor: C.surfaceHighest,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 16,
        paddingVertical: 8,
    },
    // Largest text sizes: each button is a full-width row of its own.
    dismissButtonLarge: { flexGrow: 1 },
    dismissText: { color: C.muted, fontSize: 13, fontWeight: '600' },
    doneRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
    doneText: { color: C.mint, fontSize: 13, fontWeight: '600' },
    errorText: { color: C.danger, fontSize: 12, marginTop: 4 },
    // The plan limit is information, not a failure: amber, not the error red.
    noticeText: { color: C.amber, fontSize: 12 },
    planLoading: { alignSelf: 'flex-start', marginVertical: 6 },
    // A quiet text link under the buttons (docs/design/PRINCIPLES.md rule 2).
    changeLink: { alignSelf: 'center', minHeight: 36, justifyContent: 'center', paddingHorizontal: 12 },
});

function ActionProposalCard(props: ActionProposalCardProps) {
    if (props.proposal.kind === 'shopping_list') return <ShoppingProposalCard proposal={props.proposal} proposalRef={props.proposalRef} />;
    return <MoneyActionProposalCard {...props} proposal={props.proposal} />;
}

export default ActionProposalCard;
export { ActionProposalCard };
