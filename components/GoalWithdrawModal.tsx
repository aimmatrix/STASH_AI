import BottomSheet, { BottomSheetScrollView, BottomSheetTextInput } from '@gorhom/bottom-sheet';
import * as Haptics from 'expo-haptics';
import { forwardRef, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import { translateUiString } from '../lib/i18n/translationStore';
import { parseMoneyInput } from '../lib/parseMoneyInput';
import type { PersonalGoalContribution } from '../hooks/useGoalWithdrawals';
import { KeyboardDoneBar } from './KeyboardDoneBar';
import { MathWithdrawChallenge } from './MathWithdrawChallenge';

/**
 * Goal withdraw modal — implements spec section Q2 ("both modes"):
 *
 *   1. Free-amount field + Max button. Calls `onWithdrawFree(amount)` which
 *      triggers the FIFO-oldest-first slicing RPC on the server. This is
 *      the spec's "(a) free-amount" mode.
 *
 *   2. A list of the caller's own contributions with an Undo button per row.
 *      Calls `onUndoContribution(contributionId)` for single-row refunds.
 *      This is the spec's "(b) per-contribution undo list" mode.
 *
 * The modal is deliberately read-only on history (no edits) — the RPC is
 * the authoritative gate for what can be undone, and the UI just filters
 * visually (fully-withdrawn rows are collapsed behind a "Show withdrawn"
 * toggle so they don't disappear entirely).
 */

const WITHDRAW_INPUT_ID = 'goalWithdrawAmountInput';

export interface GoalWithdrawModalRef {
    open: () => void;
    close: () => void;
}

interface GoalWithdrawModalProps {
    mode?: 'personal' | 'shared';
    goalName: string;
    goalEmoji: string;
    /** Goal total, in the goal's currency. The free-amount input is capped to this. */
    goalCurrentAmount: number;
    /** The currency the goal is denominated in. Used for all money formatting. */
    currencyCode: CurrencyCode;
    /** Currency symbol prefix for the amount input. */
    currencySymbol: string;
    /** All of the caller's contributions to this goal. Fully-refunded rows stay in the list behind a toggle. */
    contributions: PersonalGoalContribution[];
    /** RPC caller for free-amount withdraw. Return `true` to close the sheet on success. */
    onWithdrawFree: (amount: number) => Promise<boolean>;
    /** RPC caller for per-row undo. Return `true` on success. */
    onUndoContribution: (contributionId: string) => Promise<boolean>;
}

function formatDate(iso: string): string {
    const d = new Date(iso);
    return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export const GoalWithdrawModal = forwardRef<GoalWithdrawModalRef, GoalWithdrawModalProps>(
    function GoalWithdrawModal(
        {
            goalName,
            goalEmoji,
            mode = 'personal',
            goalCurrentAmount,
            currencyCode,
            currencySymbol,
            contributions,
            onWithdrawFree,
            onUndoContribution,
        },
        ref,
    ) {
        const sheetRef = useRef<BottomSheet>(null);
        const [amount, setAmount] = useState('');
        const [submitting, setSubmitting] = useState(false);
        const [undoingId, setUndoingId] = useState<string | null>(null);
        const [showWithdrawn, setShowWithdrawn] = useState(false);
        const [gatePhase, setGatePhase] = useState<'main' | 'withdraw_math' | 'undo_math'>('main');
        const [pendingFreeAmount, setPendingFreeAmount] = useState<number | null>(null);
        const [pendingUndoRow, setPendingUndoRow] = useState<PersonalGoalContribution | null>(null);

        const resetGate = () => {
            setGatePhase('main');
            setPendingFreeAmount(null);
            setPendingUndoRow(null);
        };

        useImperativeHandle(ref, () => ({
            open: () => {
                setAmount('');
                resetGate();
                sheetRef.current?.expand();
            },
            close: () => {
                sheetRef.current?.close();
            },
        }));

        // Sum of refundable source amount across caller's own contributions.
        // Used to size the Max button and guard free-amount input.
        const totalAvailable = useMemo(
            () =>
                contributions.reduce(
                    (sum, c) => c.amount > 0
                        ? sum + Math.max(0, (c.amount || 0) - (c.withdrawn_amount || 0))
                        : sum,
                    0,
                ),
            [contributions],
        );

        // Cap at what's actually refundable — min(goal balance, caller's
        // own contribution-slice sum). Older saves without contribution rows
        // aren't refundable, and the server enforces this anyway.
        const maxWithdrawable = useMemo(
            () => Math.min(goalCurrentAmount, totalAvailable),
            [goalCurrentAmount, totalAvailable],
        );

        const { refundableRows, withdrawnRows } = useMemo(() => {
            const refundable: PersonalGoalContribution[] = [];
            const withdrawn: PersonalGoalContribution[] = [];
            for (const c of contributions) {
                if (c.amount <= 0) continue;
                if ((c.amount || 0) - (c.withdrawn_amount || 0) > 0) refundable.push(c);
                else withdrawn.push(c);
            }
            return { refundableRows: refundable, withdrawnRows: withdrawn };
        }, [contributions]);

        const confirmFreeWithdraw = (value: number) => {
            Alert.alert(
                'Refund to spending balance?',
                `Refund ${formatMoney(value, currencyCode)} back to your spending balance? This is tracking-only — no real money moves.`,
                [
                    { text: 'Cancel', style: 'cancel' },
                    {
                        text: 'Refund',
                        style: 'destructive',
                        onPress: async () => {
                            Keyboard.dismiss();
                            setSubmitting(true);
                            try {
                                const ok = await onWithdrawFree(value);
                                if (ok) {
                                    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                                    setAmount('');
                                    sheetRef.current?.close();
                                }
                            } finally {
                                setSubmitting(false);
                            }
                        },
                    },
                ],
            );
        };

        const handleFreeSubmit = async () => {
            const value = parseMoneyInput(amount);
            if (isNaN(value) || value <= 0) {
                Alert.alert('Invalid Amount', 'Please enter an amount greater than zero.');
                return;
            }
            if (value > maxWithdrawable + 1e-9) {
                Alert.alert(
                    'Amount Too High',
                    `You can withdraw up to ${formatMoney(maxWithdrawable, currencyCode)} from ${mode === 'shared' ? 'your own contributions' : 'your reversible saves'}.`,
                );
                return;
            }

            if (value > 5) {
                setPendingFreeAmount(value);
                setGatePhase('withdraw_math');
                Keyboard.dismiss();
                return;
            }

            confirmFreeWithdraw(value);
        };

        const confirmUndoRow = (row: PersonalGoalContribution) => {
            const remaining = (row.amount || 0) - (row.withdrawn_amount || 0);
            if (remaining <= 0) return;
            Alert.alert(
                'Undo this save?',
                `Refund ${formatMoney(remaining, currencyCode)} to your spending balance?`,
                [
                    { text: 'Cancel', style: 'cancel' },
                    {
                        text: 'Undo',
                        style: 'destructive',
                        onPress: async () => {
                            setUndoingId(row.id);
                            try {
                                const ok = await onUndoContribution(row.id);
                                if (ok) {
                                    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                                }
                            } finally {
                                setUndoingId(null);
                            }
                        },
                    },
                ],
            );
        };

        const handleRowUndo = (row: PersonalGoalContribution) => {
            const remaining = (row.amount || 0) - (row.withdrawn_amount || 0);
            if (remaining <= 0) return;
            if (remaining > 5) {
                setPendingUndoRow(row);
                setGatePhase('undo_math');
                return;
            }
            confirmUndoRow(row);
        };

        const handleMathLockedOut = () => {
            Alert.alert('Withdrawal cancelled', 'Too many incorrect answers.');
            resetGate();
            sheetRef.current?.close();
        };

        const undoRemaining =
            pendingUndoRow != null
                ? Math.max(0, (pendingUndoRow.amount || 0) - (pendingUndoRow.withdrawn_amount || 0))
                : 0;

        return (
            <>
                <BottomSheet
                    ref={sheetRef}
                    index={-1}
                    snapPoints={['75%']}
                    enablePanDownToClose
                    backgroundStyle={styles.sheetBg}
                    handleIndicatorStyle={styles.handleIndicator}
                    keyboardBehavior="interactive"
                    keyboardBlurBehavior="restore"
                    android_keyboardInputMode="adjustResize"
                    onChange={(idx) => {
                        if (idx === -1) resetGate();
                    }}
                >
                    <BottomSheetScrollView
                        contentContainerStyle={styles.content}
                        keyboardShouldPersistTaps="handled"
                    >
                        <View style={styles.header}>
                            <View style={styles.headerLeft}>
                                <Text style={styles.emoji}>{goalEmoji}</Text>
                                <View style={{ flexShrink: 1 }}>
                                    <Text style={styles.title}>
                                        {gatePhase === 'main' ? 'Withdraw' : 'Verify withdrawal'}
                                    </Text>
                                    <Text style={styles.subtitle} numberOfLines={1}>{goalName}</Text>
                                </View>
                            </View>
                            <Pressable
                                onPress={() => { Keyboard.dismiss(); resetGate(); sheetRef.current?.close(); }}
                                style={styles.cancelBtn}
                            >
                                <Text style={styles.cancelText}>Cancel</Text>
                            </Pressable>
                        </View>

                        {gatePhase === 'withdraw_math' && pendingFreeAmount != null ? (
                            <>
                                <Text style={styles.mathLead}>
                                    Quick check before refunding{' '}
                                    {formatMoney(pendingFreeAmount, currencyCode)}.
                                </Text>
                                <MathWithdrawChallenge
                                    key={`wf-${pendingFreeAmount}`}
                                    amountMajor={pendingFreeAmount}
                                    onVerified={() => {
                                        const v = pendingFreeAmount;
                                        resetGate();
                                        confirmFreeWithdraw(v);
                                    }}
                                    onLockedOut={handleMathLockedOut}
                                />
                                <Pressable
                                    style={styles.backLink}
                                    onPress={resetGate}
                                    accessibilityRole="button"
                                    accessibilityLabel="Back to withdrawal form"
                                >
                                    <Text style={styles.backLinkText}>Back</Text>
                                </Pressable>
                            </>
                        ) : gatePhase === 'undo_math' && pendingUndoRow != null && undoRemaining > 0 ? (
                            <>
                                <Text style={styles.mathLead}>
                                    Quick check before undoing{' '}
                                    {formatMoney(undoRemaining, currencyCode)}.
                                </Text>
                                <MathWithdrawChallenge
                                    key={`uo-${pendingUndoRow.id}`}
                                    amountMajor={undoRemaining}
                                    onVerified={() => {
                                        const row = pendingUndoRow;
                                        resetGate();
                                        if (row) confirmUndoRow(row);
                                    }}
                                    onLockedOut={handleMathLockedOut}
                                />
                                <Pressable
                                    style={styles.backLink}
                                    onPress={resetGate}
                                    accessibilityRole="button"
                                    accessibilityLabel="Back to withdrawal form"
                                >
                                    <Text style={styles.backLinkText}>Back</Text>
                                </Pressable>
                            </>
                        ) : (
                            <>
                        <View style={styles.trackingNotice}>
                            <Text style={styles.trackingNoticeText}>
                                Tracking only - money returns to your spending balance. No bank transfer.
                            </Text>
                        </View>

                        {/* ── Free-amount mode ──────────────────────────────── */}
                        <View style={styles.inputGroup}>
                            <View style={styles.labelRow}>
                                <Text style={styles.label}>Amount to withdraw</Text>
                                <Text style={styles.availableText}>
                                    Available {formatMoney(maxWithdrawable, currencyCode)}
                                </Text>
                            </View>
                            <View style={styles.inputWithPrefix}>
                                <Text style={styles.prefix}>{currencySymbol}</Text>
                                <BottomSheetTextInput
                                    style={[styles.input, styles.inputWithPrefixField]}
                                    placeholder={translateUiString("0.00")}
                                    placeholderTextColor="#666666"
                                    value={amount}
                                    onChangeText={setAmount}
                                    keyboardType="decimal-pad"
                                    returnKeyType="done"
                                    onSubmitEditing={() => Keyboard.dismiss()}
                                    inputAccessoryViewID={WITHDRAW_INPUT_ID}
                                />
                                <Pressable
                                    onPress={() => setAmount(maxWithdrawable > 0 ? maxWithdrawable.toFixed(2) : '')}
                                    style={styles.maxBtn}
                                    accessibilityRole="button"
                                    accessibilityLabel="Fill amount with maximum withdrawable"
                                    disabled={maxWithdrawable <= 0}
                                >
                                    <Text style={[styles.maxBtnText, maxWithdrawable <= 0 && styles.maxBtnTextDisabled]}>MAX</Text>
                                </Pressable>
                            </View>
                            <Text style={styles.helperText}>
                                {mode === 'shared'
                                    ? 'Oldest personal contributions refund first. You cannot withdraw other members\' money.'
                                    : 'Oldest saves refund first.'}
                            </Text>

                            <Pressable
                                style={[
                                    styles.submitBtn,
                                    (submitting || maxWithdrawable <= 0) && styles.submitBtnDisabled,
                                ]}
                                onPress={handleFreeSubmit}
                                disabled={submitting || maxWithdrawable <= 0}
                            >
                                {submitting ? (
                                    <ActivityIndicator color="#000" />
                                ) : (
                                    <Text style={styles.submitBtnText}>Refund this amount</Text>
                                )}
                            </Pressable>
                        </View>

                        <View style={styles.divider} />

                        {/* ── Per-row undo list ─────────────────────────────── */}
                        <View style={styles.listHeader}>
                            <Text style={styles.listHeaderTitle}>
                                {mode === 'shared' ? 'Undo a specific contribution' : 'Undo a specific save'}
                            </Text>
                            <Text style={styles.listHeaderSubtitle}>
                                Each row refunds the full remaining amount.
                            </Text>
                        </View>

                        {refundableRows.length === 0 && withdrawnRows.length === 0 ? (
                            <View style={styles.emptyState}>
                                <Text style={styles.emptyStateText}>
                                    {mode === 'shared'
                                        ? 'No contributions yet. Add to this goal first.'
                                        : 'No saves yet. Add some savings to this goal first.'}
                                </Text>
                            </View>
                        ) : refundableRows.length === 0 ? (
                            <View style={styles.emptyState}>
                                <Text style={styles.emptyStateText}>
                                    {mode === 'shared' ? 'All contributions have been refunded.' : 'All saves have been refunded.'}
                                </Text>
                            </View>
                        ) : (
                            <View style={styles.rowList}>
                                {refundableRows.map((row) => {
                                    const remaining = (row.amount || 0) - (row.withdrawn_amount || 0);
                                    const isPartial = (row.withdrawn_amount || 0) > 0;
                                    const isLoading = undoingId === row.id;
                                    return (
                                        <View key={row.id} style={styles.row}>
                                            <View style={{ flex: 1 }}>
                                                <Text style={styles.rowAmount}>
                                                    {formatMoney(row.amount, currencyCode)}
                                                </Text>
                                                <Text style={styles.rowMeta}>
                                                    {formatDate(row.created_at)}
                                                </Text>
                                                {isPartial && (
                                                    <Text style={styles.rowPartial}>
                                                        Partially refunded · {formatMoney(remaining, currencyCode)} remaining
                                                    </Text>
                                                )}
                                            </View>
                                            <Pressable
                                                style={[styles.rowUndoBtn, isLoading && styles.rowUndoBtnLoading]}
                                                onPress={() => handleRowUndo(row)}
                                                disabled={isLoading || submitting}
                                                accessibilityRole="button"
                                                accessibilityLabel={`Undo save of ${formatMoney(row.amount, currencyCode)}`}
                                            >
                                                {isLoading ? (
                                                    <ActivityIndicator size="small" color="#10B981" />
                                                ) : (
                                                    <Text style={styles.rowUndoText}>Undo</Text>
                                                )}
                                            </Pressable>
                                        </View>
                                    );
                                })}
                            </View>
                        )}

                        {withdrawnRows.length > 0 && (
                            <View style={styles.withdrawnSection}>
                                <Pressable
                                    onPress={() => setShowWithdrawn((v) => !v)}
                                    style={styles.disclosureBtn}
                                    accessibilityRole="button"
                                >
                                    <Text style={styles.disclosureText}>
                                        {showWithdrawn ? 'Hide' : 'Show'} refunded {mode === 'shared' ? 'contributions' : 'saves'} ({withdrawnRows.length})
                                    </Text>
                                </Pressable>
                                {showWithdrawn && (
                                    <View style={styles.rowList}>
                                        {withdrawnRows.map((row) => (
                                            <View key={row.id} style={[styles.row, styles.rowRefunded]}>
                                                <View style={{ flex: 1 }}>
                                                    <Text style={[styles.rowAmount, styles.rowRefundedText]}>
                                                        {formatMoney(row.amount, currencyCode)}
                                                    </Text>
                                                    <Text style={styles.rowMeta}>{formatDate(row.created_at)}</Text>
                                                    <Text style={styles.rowPartial}>Fully refunded</Text>
                                                </View>
                                            </View>
                                        ))}
                                    </View>
                                )}
                            </View>
                        )}

                        <View style={{ height: 32 }} />
                            </>
                        )}
                    </BottomSheetScrollView>
                </BottomSheet>
                <KeyboardDoneBar nativeID={WITHDRAW_INPUT_ID} />
            </>
        );
    },
);

GoalWithdrawModal.displayName = 'GoalWithdrawModal';

const styles = StyleSheet.create({
    sheetBg: {
        backgroundColor: '#1F2937',
    },
    handleIndicator: {
        backgroundColor: '#666666',
    },
    content: {
        padding: 20,
        gap: 16,
        paddingBottom: 40,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        flex: 1,
    },
    emoji: {
        fontSize: 28,
    },
    title: {
        fontSize: 20,
        fontFamily: 'Inter_700Bold',
        color: '#FFFFFF',
    },
    subtitle: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
    },
    cancelBtn: {
        paddingVertical: 6,
        paddingHorizontal: 4,
    },
    cancelText: {
        fontSize: 15,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
    },
    trackingNotice: {
        backgroundColor: '#1E3A2F',
        borderRadius: 10,
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderWidth: 1,
        borderColor: '#10B98140',
    },
    trackingNoticeText: {
        fontSize: 13,
        color: '#6EE7B7',
        fontFamily: 'Inter_400Regular',
        lineHeight: 18,
        textAlign: 'center',
    },
    inputGroup: {
        gap: 8,
    },
    labelRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 4,
    },
    label: {
        fontSize: 14,
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
    },
    availableText: {
        fontSize: 12,
        color: '#9CA3AF',
        fontFamily: 'Inter_500Medium',
    },
    inputWithPrefix: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#111827',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#222222',
    },
    prefix: {
        fontSize: 16,
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
        paddingLeft: 16,
    },
    input: {
        backgroundColor: '#111827',
        borderRadius: 12,
        paddingHorizontal: 16,
        paddingVertical: 14,
        fontSize: 16,
        color: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#222222',
    },
    inputWithPrefixField: {
        flex: 1,
        borderWidth: 0,
        backgroundColor: 'transparent',
    },
    maxBtn: {
        paddingHorizontal: 14,
        paddingVertical: 10,
    },
    maxBtnText: {
        fontSize: 13,
        color: '#10B981',
        fontFamily: 'Inter_700Bold',
        letterSpacing: 0.5,
    },
    maxBtnTextDisabled: {
        color: '#4B5563',
    },
    helperText: {
        fontSize: 12,
        color: '#6B7280',
        fontFamily: 'Inter_400Regular',
        paddingHorizontal: 4,
    },
    submitBtn: {
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 14,
        alignItems: 'center',
        marginTop: 4,
    },
    submitBtnDisabled: {
        opacity: 0.5,
    },
    submitBtnText: {
        color: '#000000',
        fontSize: 15,
        fontFamily: 'Inter_700Bold',
    },
    divider: {
        height: 1,
        backgroundColor: '#1F2937',
        marginVertical: 4,
    },
    listHeader: {
        gap: 4,
        paddingHorizontal: 4,
    },
    listHeaderTitle: {
        fontSize: 15,
        fontFamily: 'Inter_600SemiBold',
        color: '#FFFFFF',
    },
    listHeaderSubtitle: {
        fontSize: 12,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        lineHeight: 16,
    },
    emptyState: {
        paddingVertical: 20,
        alignItems: 'center',
    },
    emptyStateText: {
        fontSize: 13,
        color: '#6B7280',
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
    },
    rowList: {
        gap: 8,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#111827',
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 12,
        gap: 12,
        borderWidth: 1,
        borderColor: '#1F2937',
    },
    rowRefunded: {
        opacity: 0.65,
    },
    rowAmount: {
        fontSize: 15,
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    rowRefundedText: {
        color: '#9CA3AF',
    },
    rowMeta: {
        fontSize: 12,
        color: '#6B7280',
        fontFamily: 'Inter_400Regular',
        marginTop: 2,
    },
    rowPartial: {
        fontSize: 11,
        color: '#F59E0B',
        fontFamily: 'Inter_500Medium',
        marginTop: 3,
    },
    rowUndoBtn: {
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#10B981',
        backgroundColor: 'transparent',
        minWidth: 68,
        alignItems: 'center',
        justifyContent: 'center',
    },
    rowUndoBtnLoading: {
        opacity: 0.6,
    },
    rowUndoText: {
        fontSize: 13,
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
    withdrawnSection: {
        gap: 8,
    },
    disclosureBtn: {
        alignSelf: 'flex-start',
        paddingVertical: 6,
        paddingHorizontal: 4,
    },
    disclosureText: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_500Medium',
    },
    mathLead: {
        fontSize: 15,
        color: '#D1D5DB',
        fontFamily: 'Inter_400Regular',
        lineHeight: 22,
    },
    backLink: {
        alignSelf: 'flex-start',
        paddingVertical: 8,
    },
    backLinkText: {
        fontSize: 15,
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
});
