import { ShoppingProposalCard } from '../shopping/ShoppingProposalCard';
/**
 * components/chat/ActionProposalCard.tsx
 *
 * Atlas proposed a concrete money action; this is where the user says yes.
 *
 * The rule this card exists to enforce: the model NEVER writes. It can only
 * describe an action precisely enough that a human can approve it in one tap.
 * So the card states the exact numbers that will be written — amount, name,
 * category — and nothing happens until Confirm is pressed.
 *
 * Every confirm routes through the app's ordinary write paths, not a shortcut:
 *   • log_transaction    → transactions insert with an explicit `type`
 *                          (the balance trigger no-ops without it) and a derived
 *                          external_id so a double-tap can't log twice.
 *   • create_pot         → canCreatePot gate → pots insert → moveMoneyToPot
 *                          (the same three steps PotBottomSheet performs).
 *   • contribute_to_goal → saveToGoal (add_personal_goal_savings RPC), which
 *                          owns the currency conversion, the positive-amount
 *                          contract on goal_contributions, and the wallet debit.
 *
 * A goal is matched by EXACT name against the list the chat screen already
 * loaded (which includes shared goals — never re-query with .eq('user_id')).
 * No match means an inline "couldn't find that goal", never a guess.
 */

import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Check, PiggyBank, Receipt, Target } from 'lucide-react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { C, RADIUS, MONO } from './chatTokens';
import { translateUiString } from '../../lib/i18n/translationStore';
import { formatIsolatedAmount } from '../../lib/currencyBidi';
import { formatMoneyAnyCurrency } from '../../constants/Currencies';
import { supabase } from '../../lib/supabase';
import { canCreatePot, canCreateGoal } from '../../lib/subscription';
import { useGoalWithdrawals } from '../../hooks/useGoalWithdrawals';
import { isDuplicateTxnInsertError, txnExternalIdForLocalId } from '../../lib/txnIdempotency';
import { currencyCodeField, resolveWalletCurrency } from '../../lib/walletCurrency';
import { maybeSweepRoundup } from '../../lib/roundupSweep';
import { emitDashboardInvalidate } from '../../lib/offlineEvents';
import { emitGoalsChanged } from '../../lib/goals';
import { Analytics } from '../../lib/analytics';
import type { ActionProposal } from '../../lib/api/geminiWrapper';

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
    /** ISO code of the user's money, for formatting only. */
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
}

type Status =
    | { state: 'idle' }
    | { state: 'working' }
    | { state: 'done' }
    | { state: 'error'; message: string };

/** Case/whitespace-insensitive exact match — "japan trip" must find "Japan Trip". */
const normalizeName = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

function MoneyActionProposalCard({
    proposal,
    userId,
    proposalRef,
    currencyCode,
    goals,
    onCompleted,
    onDismiss,
}: Omit<ActionProposalCardProps, 'proposal'> & { proposal: Exclude<ActionProposal, { kind: 'shopping_list' }> }) {
    const [status, setStatus] = useState<Status>({ state: 'idle' });
    const [dismissed, setDismissed] = useState(false);
    /**
     * Synchronous double-write latch. `disabled` and the `status` check are both
     * driven by React state, which does NOT update until the next render — two
     * taps dispatched in the same frame therefore both read `idle` and both run
     * the write. log_transaction survives that on its external_id dedup index,
     * but create_pot and contribute_to_goal have no idempotency key at all, so a
     * double-tap creates two pots or debits the wallet twice. This ref flips
     * before the first await, which is the only place that can't be raced.
     */
    const inFlightRef = useRef(false);

    // goalId null: this hook is used purely for its saveToGoal writer, so it
    // must not subscribe to (or fetch) any one goal's contribution list.
    const { saveToGoal } = useGoalWithdrawals(null);

    const money = useCallback(
        (amount: number) => formatIsolatedAmount('', formatMoneyAnyCurrency(amount, currencyCode)),
        [currencyCode],
    );

    const matchedGoal = useMemo(() => {
        if (proposal.kind !== 'contribute_to_goal') return null;
        const wanted = normalizeName(proposal.goal_name);
        return goals.find((g) => normalizeName(g.name) === wanted) ?? null;
    }, [proposal, goals]);

    const runLogTransaction = useCallback(async (): Promise<Status> => {
        if (proposal.kind !== 'log_transaction') return { state: 'idle' };
        const signed = proposal.type === 'expense'
            ? -Math.abs(proposal.amount)
            : Math.abs(proposal.amount);
        // One key per CARD, derived from the persisted message id — the same
        // contract addPlannedExpense uses. A second confirm (or a re-entry to
        // the thread next week) hits the dedup index rather than logging twice.
        const externalId = txnExternalIdForLocalId(proposalRef);
        const walletCurrency = await resolveWalletCurrency(supabase, userId);
        const { error } = await supabase.from('transactions').insert({
            user_id: userId,
            amount: signed,
            merchant: proposal.description,
            category: proposal.category,
            // WITHOUT `type` the balance trigger no-ops and the wallet silently
            // never moves. Never omit it on a transactions insert.
            type: proposal.type,
            is_one_off: true,
            created_at: new Date().toISOString(),
            external_id: externalId,
            ...currencyCodeField(walletCurrency),
        });
        if (error && isDuplicateTxnInsertError(error, { sentExternalId: true })) {
            return { state: 'error', message: translateUiString('Already logged.') };
        }
        if (error) return { state: 'error', message: translateUiString("That didn't work. Try again.") };

        try {
            Analytics.transactionLogged({
                category: proposal.category,
                amount: proposal.amount,
                currency: currencyCode,
            });
        } catch { /* best-effort */ }
        if (proposal.type === 'expense') {
            void maybeSweepRoundup(userId, proposal.amount, proposal.category);
        }
        return { state: 'done' };
    }, [proposal, userId, proposalRef, currencyCode]);

    const runPlanAction = useCallback(async (): Promise<Status> => {
        if (proposal.kind !== 'create_pot' && proposal.kind !== 'create_goal' && proposal.kind !== 'update_budget') return { state: 'idle' };
        if (proposal.kind === 'create_pot' && !(await canCreatePot(userId))) return { state: 'error', message: 'You have reached your pot limit.' };
        if (proposal.kind === 'create_goal' && !(await canCreateGoal(userId))) return { state: 'error', message: 'You have reached your goal limit.' };
        // The server commits the action and its receipt together. Reopening the
        // same chat or retrying after a lost response cannot create it twice.
        const { error, data } = await supabase.rpc('atlas_apply_plan_action', {
            p_reference: proposalRef, p_action: proposal, p_currency: currencyCode,
        });
        if (error) return { state: 'error', message: translateUiString("That didn't work. Try again.") };
        emitDashboardInvalidate('atlas-plan-action');
        if (proposal.kind === 'create_goal') emitGoalsChanged({ reason: 'created', goalId: data?.id });
        return { state: 'done' };
    }, [proposal, proposalRef, userId, currencyCode]);

    const runContributeToGoal = useCallback(async (): Promise<Status> => {
        if (proposal.kind !== 'contribute_to_goal') return { state: 'idle' };
        if (!matchedGoal) {
            return { state: 'error', message: translateUiString("I couldn't find that goal.") };
        }
        const res = await saveToGoal(matchedGoal.id, proposal.amount, { name: matchedGoal.name });
        if (!res.success) {
            return {
                state: 'error',
                message: res.message || translateUiString("That didn't work. Try again."),
            };
        }
        return { state: 'done' };
    }, [proposal, matchedGoal, saveToGoal]);

    const handleConfirm = useCallback(async () => {
        if (inFlightRef.current) return;
        if (status.state === 'working' || status.state === 'done') return;
        inFlightRef.current = true;
        setStatus({ state: 'working' });
        let next: Status;
        try {
            next = proposal.kind === 'log_transaction'
                ? await runLogTransaction()
                : proposal.kind !== 'contribute_to_goal'
                    ? await runPlanAction()
                    : await runContributeToGoal();
        } catch {
            next = { state: 'error', message: translateUiString("That didn't work. Try again.") };
        } finally {
            // Released so a FAILED write can be retried; a successful one is
            // held shut by the status === 'done' guard above.
            inFlightRef.current = false;
        }
        setStatus(next);
        if (next.state === 'done') {
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
            onCompleted?.();
        }
    }, [status.state, proposal.kind, runLogTransaction, runPlanAction, runContributeToGoal, onCompleted]);

    const handleDismiss = useCallback(() => {
        setDismissed(true);
        onDismiss?.();
    }, [onDismiss]);

    if (dismissed) return null;

    const title =
        proposal.kind === 'update_budget' ? translateUiString('Update monthly budget')
        : proposal.kind === 'create_goal' ? translateUiString('Create goal')
        :         proposal.kind === 'log_transaction'
            ? proposal.type === 'income'
                ? translateUiString('Log income')
                : translateUiString('Log expense')
            : proposal.kind === 'create_pot'
                ? translateUiString('Create pot')
                : translateUiString('Add to goal');

    const Icon =
        proposal.kind === 'log_transaction' ? Receipt
        : proposal.kind === 'create_pot' ? PiggyBank
        : Target;

    const doneLabel =
        proposal.kind === 'update_budget' ? translateUiString('Monthly budget updated.')
        : proposal.kind === 'create_goal' ? translateUiString('Goal created.')
        :         proposal.kind === 'log_transaction'
            ? translateUiString('Logged to your spending.')
            : proposal.kind === 'create_pot'
                ? translateUiString('Pot created.')
                : translateUiString('Added to your goal.');

    // Resolved BEFORE the tap, so a proposal naming a goal the user doesn't
    // have never shows a Confirm button it would only fail behind.
    const unresolvedGoal = proposal.kind === 'contribute_to_goal' && !matchedGoal;

    return (
        <View style={styles.card}>
            <View style={styles.headerRow}>
                <Icon size={14} color={C.aiAccent} />
                <Text style={styles.eyebrow}>{title}</Text>
            </View>

            {proposal.kind === 'update_budget' && <>
                <Text style={styles.amount}>{money(proposal.monthly_budget)} / month</Text>
                <Text style={styles.detailLabel}>Spending categories will scale to this total. Your savings allocation stays the same.</Text>
            </>}
            {proposal.kind === 'create_goal' && <>
                <Text style={styles.primary}>{proposal.name}</Text>
                <Text style={styles.amount}>{money(proposal.target_amount)}</Text>
                {proposal.target_date && <Text style={styles.detailValue}>{proposal.target_date}</Text>}
            </>}
            {proposal.kind === 'log_transaction' && (
                <>
                    <Text style={styles.primary}>{proposal.description}</Text>
                    <View style={styles.detailRow}>
                        <Text style={styles.detailLabel}>{translateUiString('Category')}</Text>
                        <Text style={styles.detailValue}>{proposal.category}</Text>
                    </View>
                    <Text style={styles.amount}>{money(proposal.amount)}</Text>
                </>
            )}

            {proposal.kind === 'create_pot' && (
                <>
                    <Text style={styles.primary}>{proposal.name}</Text>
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
                    <Text style={styles.primary}>{proposal.goal_name}</Text>
                    <Text style={styles.amount}>{money(proposal.amount)}</Text>
                </>
            )}

            {status.state === 'done' ? (
                <View style={styles.doneRow}>
                    <Check size={14} color={C.mint} />
                    <Text style={styles.doneText}>{doneLabel}</Text>
                </View>
            ) : unresolvedGoal ? (
                <Text style={styles.errorText}>{translateUiString("I couldn't find that goal.")}</Text>
            ) : (
                <>
                    {status.state === 'error' && (
                        <Text style={styles.errorText}>{status.message}</Text>
                    )}
                    <View style={styles.actionRow}>
                        <Pressable
                            style={styles.confirmButton}
                            onPress={handleConfirm}
                            disabled={status.state === 'working'}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Confirm')}
                        >
                            {status.state === 'working' ? (
                                <ActivityIndicator size="small" color="#0B1220" />
                            ) : (
                                <Text style={styles.confirmText}>{translateUiString('Confirm')}</Text>
                            )}
                        </Pressable>
                        <Pressable
                            style={styles.dismissButton}
                            onPress={handleDismiss}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Dismiss suggestion')}
                        >
                            <Text style={styles.dismissText}>{translateUiString('Not now')}</Text>
                        </Pressable>
                    </View>
                </>
            )}
        </View>
    );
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
    detailRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    detailLabel: { color: C.mutedDim, fontSize: 12 },
    detailValue: { color: C.muted, fontSize: 12 },
    amount: { color: C.mint, fontSize: 20, fontFamily: MONO },
    actionRow: { flexDirection: 'row', gap: 8, marginTop: 6 },
    confirmButton: {
        flex: 1,
        minHeight: 38,
        borderRadius: RADIUS.pill,
        backgroundColor: C.mint,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 14,
    },
    confirmText: { color: '#0B1220', fontSize: 13, fontWeight: '700' },
    dismissButton: {
        minHeight: 38,
        borderRadius: RADIUS.pill,
        borderWidth: 1,
        borderColor: C.surfaceHighest,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 16,
    },
    dismissText: { color: C.muted, fontSize: 13, fontWeight: '600' },
    doneRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
    doneText: { color: C.mint, fontSize: 13, fontWeight: '600' },
    errorText: { color: C.danger, fontSize: 12, marginTop: 4 },
});

function ActionProposalCard(props: ActionProposalCardProps) {
    if (props.proposal.kind === 'shopping_list') return <ShoppingProposalCard proposal={props.proposal} proposalRef={props.proposalRef} />;
    return <MoneyActionProposalCard {...props} proposal={props.proposal} />;
}

export default ActionProposalCard;
export { ActionProposalCard };
