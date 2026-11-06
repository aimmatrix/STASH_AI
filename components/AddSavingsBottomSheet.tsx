import BottomSheet, { BottomSheetFooter, BottomSheetScrollView, type BottomSheetFooterProps, type BottomSheetScrollViewMethods } from '@gorhom/bottom-sheet';
import { BottomSheetTextInput } from './BottomSheetTextInput';
import * as Haptics from 'expo-haptics';
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Keyboard, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import {
    formatMoney,
    formatMoneyAnyCurrency,
    formatMoneyWholeAnyCurrency,
    roundMoney,
    type CurrencyCode,
} from '../constants/Currencies';
import { GoalReachedCelebration } from './animations/GoalReachedCelebration';
import { useSavingFxPreview } from '../hooks/useSavingFxPreview';
import { accessBlocks, openAccessFor } from '../lib/access/accessGateRegistry';
import { convertAmount } from '../lib/exchangeRates';
import {
    createSavingDraftKeeper,
    loadSavingContext,
    quickChipAmounts,
    recordPersonalGoalSaving,
    type SavingRecorded,
    type SavingResult,
} from '../lib/goalSaving';
import { fillTokens, translateUiString } from '../lib/i18n/translationStore';
import { parseMoneyInput } from '../lib/parseMoneyInput';
import { getSessionUser } from '../lib/sessionUser';

/**
 * The goal as the review needs it. The goals list and Home pass a full `Goal`;
 * the goal screen passes its own row; a reminder route can pass a fetched row.
 */
export interface SavingGoal {
    id: string;
    name: string;
    emoji: string;
    target_amount: number;
    current_amount: number;
    currency_code?: string | null;
    is_shared?: boolean | null;
    priority?: string;
}

export interface OpenSavingsOptions {
    /** Amount to start the field with, in the GOAL's currency (a reminder's amount). Beats the plan's. */
    prefillAmount?: number | null;
}

interface AddSavingsBottomSheetProps {
    /**
     * Shared goals only: they keep their own flow (useGoals.addSavings ->
     * add_shared_goal_contribution), unchanged. Personal goals are recorded by
     * lib/goalSaving and never call this.
     */
    onSavingsAdded?: (goalId: string, amount: number) => Promise<boolean>;
    currencySymbol?: string;
    /** The wallet currency: the amount is typed in it. */
    currencyCode: string;
    /** Shared-goal pre-check only; personal goals read the live balance when recording. */
    walletBalance?: number;
    /** A confirmed personal saving: caller-specific follow-ups (analytics, earmark, a feed refresh). */
    onRecorded?: (event: SavingRecorded) => void;
    /** Extra controls above the confirm button (the goal screen's sub-goal picker). */
    extra?: ReactNode;
    /** The caller shows its own "goal reached" moment. */
    suppressCelebration?: boolean;
    analyticsSource?: 'quick_add' | 'custom' | 'detail';
    /** Open for this goal as soon as it is set (a reminder route); changing its id opens it again. */
    initialGoal?: SavingGoal | null;
    initialPrefillAmount?: number | null;
    /** The sheet closed, however it closed. */
    onClosed?: () => void;
}

export interface AddSavingsBottomSheetRef {
    open: (goal: SavingGoal, options?: OpenSavingsOptions) => void;
    close: () => void;
}

const t = translateUiString;

function chipLabel(amount: number, currency: string): string {
    return Number.isInteger(amount) ? formatMoneyWholeAnyCurrency(amount, currency) : formatMoneyAnyCurrency(amount, currency);
}

export const AddSavingsBottomSheet = forwardRef<AddSavingsBottomSheetRef, AddSavingsBottomSheetProps>(
    function AddSavingsBottomSheet(
        {
            onSavingsAdded,
            currencySymbol = '$',
            currencyCode,
            walletBalance,
            onRecorded,
            extra,
            suppressCelebration = false,
            analyticsSource = 'quick_add',
            initialGoal,
            initialPrefillAmount,
            onClosed,
        },
        ref,
    ) {
        const [amount, setAmount] = useState('');
        const [loading, setLoading] = useState(false);
        const [currentGoal, setCurrentGoal] = useState<SavingGoal | null>(null);
        const [showCelebration, setShowCelebration] = useState(false);
        // The one thing to fix or retry, in plain words.
        const [notice, setNotice] = useState<string | null>(null);
        // The last attempt's answer was lost: the amount stays fixed until the retry settles it.
        const [awaitingAnswer, setAwaitingAnswer] = useState(false);
        // The plan's amount for one contribution, in the WALLET currency (the first chip).
        const [planChip, setPlanChip] = useState<number | null>(null);
        const bottomSheetRef = useRef<BottomSheet>(null);
        const scrollRef = useRef<BottomSheetScrollViewMethods>(null);
        const amountYRef = useRef(0);
        // One request id per review: kept across an uncertain answer, so a retry can never record twice.
        const keeperRef = useRef(createSavingDraftKeeper());
        // The saved total the review showed; a different total at confirm time asks the person to look again.
        const expectedTotalRef = useRef<number | null>(null);
        // Bumped on every open so a slow load for the previous goal cannot fill this one.
        const openTokenRef = useRef(0);

        const goalCurrency = ((currentGoal?.currency_code || currencyCode) as string).toUpperCase();
        const walletCurrency = currencyCode.toUpperCase();
        const typed = parseMoneyInput(amount, currencyCode);
        const fxPreview = useSavingFxPreview(typed, walletCurrency, goalCurrency);

        const openFor = (goal: SavingGoal, options?: OpenSavingsOptions) => {
            // Free Pro (the 14-day pilot): adding to a goal is new work. Once the free days
            // are over (or before they start) the one right screen opens instead of a sheet
            // whose save would be refused.
            if (accessBlocks('coreWrite')) {
                openAccessFor('goal_contribution');
                onClosed?.();
                return;
            }
            const token = ++openTokenRef.current;
            keeperRef.current.reset();
            setAwaitingAnswer(false);
            expectedTotalRef.current = goal.current_amount;
            setCurrentGoal(goal);
            setAmount('');
            setNotice(null);
            setPlanChip(null);
            setShowCelebration(false);
            bottomSheetRef.current?.expand();
            void hydrate(goal, token, options);
        };

        // The freshest total, the plan and what was already recorded this period.
        const hydrate = async (goal: SavingGoal, token: number, options?: OpenSavingsOptions) => {
            try {
                const user = await getSessionUser();
                if (!user || token !== openTokenRef.current) return;
                const gCur = (goal.currency_code || currencyCode).toUpperCase();
                const ctx = await loadSavingContext(user.id, goal, currencyCode);
                if (token !== openTokenRef.current) return;

                const total = ctx.currentAmount ?? goal.current_amount;
                if (ctx.currentAmount != null) {
                    expectedTotalRef.current = ctx.currentAmount;
                    setCurrentGoal((g) => (g && g.id === goal.id ? { ...g, current_amount: ctx.currentAmount as number } : g));
                }
                const remaining = Math.max(0, roundMoney(goal.target_amount - total, gCur));
                if (remaining <= 0) return; // a finished goal never gets a suggestion

                const planGoalAmount = ctx.suggestion.planAmount;
                const dueGoalAmount = options?.prefillAmount != null && options.prefillAmount > 0
                    ? Math.min(options.prefillAmount, remaining)
                    : ctx.suggestion.dueAmount;

                const toWallet = async (goalAmount: number): Promise<number | null> => {
                    if (gCur === walletCurrency) return roundMoney(goalAmount, walletCurrency);
                    const conv = await convertAmount(goalAmount, gCur, walletCurrency);
                    return conv ? roundMoney(conv.converted, walletCurrency) : null;
                };
                const [planW, dueW] = await Promise.all([
                    planGoalAmount != null && planGoalAmount > 0 ? toWallet(planGoalAmount) : Promise.resolve(null),
                    dueGoalAmount > 0 ? toWallet(dueGoalAmount) : Promise.resolve(null),
                ]);
                if (token !== openTokenRef.current) return;
                if (planW != null && planW > 0) setPlanChip(planW);
                // Never overwrite what the person has already typed.
                if (dueW != null && dueW > 0) setAmount((prev) => (prev === '' ? String(dueW) : prev));
            } catch {
                // No suggestion is fine: the field is still editable.
            }
        };

        // Latest-closure handle so effects and the imperative API always open with current props.
        const openForRef = useRef(openFor);
        openForRef.current = openFor;

        useImperativeHandle(ref, () => ({
            open: (goal, options) => openForRef.current(goal, options),
            close: () => {
                bottomSheetRef.current?.close();
            },
        }));

        useEffect(() => {
            if (initialGoal?.id) openForRef.current(initialGoal, { prefillAmount: initialPrefillAmount });
            // eslint-disable-next-line react-hooks/exhaustive-deps -- re-open only when the goal changes
        }, [initialGoal?.id]);

        const finishRecorded = async (reached: boolean, newTotal: number) => {
            setAmount('');
            if (reached && !suppressCelebration) {
                // Extra celebration haptics!
                await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
                setCurrentGoal((prev) => (prev ? { ...prev, current_amount: newTotal } : null));
                setShowCelebration(true);
                return;
            }
            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            bottomSheetRef.current?.close();
        };

        const runShared = async (goal: SavingGoal, value: number) => {
            if (!onSavingsAdded) return;
            // Shared goals keep the existing flow: the balance guard here, then useGoals.addSavings.
            if (walletBalance !== undefined && value > walletBalance) {
                setNotice(fillTokens(t('You only have {balance} in your Stash balance. Enter a smaller amount.'), {
                    '{balance}': formatMoney(Math.max(0, walletBalance), walletCurrency as CurrencyCode),
                }));
                return;
            }
            const success = await onSavingsAdded(goal.id, value);
            if (success) {
                const newTotal = goal.current_amount + value;
                await finishRecorded(goal.target_amount > 0 && goal.current_amount < goal.target_amount && newTotal >= goal.target_amount, newTotal);
            }
        };

        const handleResult = async (res: SavingResult) => {
            setAwaitingAnswer(res.status === 'uncertain');
            if (res.status === 'ok') {
                onRecorded?.(res);
                await finishRecorded(res.goalReached, res.newTotal);
                return;
            }
            if (res.status === 'refused' && res.reason === 'stale_total' && res.freshTotal != null) {
                // Show the new figure, then let the person confirm it.
                expectedTotalRef.current = res.freshTotal;
                setCurrentGoal((g) => (g ? { ...g, current_amount: res.freshTotal as number } : g));
            }
            // Refused: the one thing to fix. Uncertain: the draft and its request id stay, so tapping again is safe.
            setNotice(res.message);
        };

        const handleSubmit = async () => {
            if (loading || !currentGoal) return;
            const value = parseMoneyInput(amount, currencyCode);
            if (isNaN(value) || value <= 0) {
                setNotice(t('Please enter a valid amount.'));
                return;
            }
            Keyboard.dismiss();
            setNotice(null);
            setLoading(true);
            try {
                if (currentGoal.is_shared) {
                    await runShared(currentGoal, value);
                    return;
                }
                const res = await recordPersonalGoalSaving({
                    goalId: currentGoal.id,
                    amount: value,
                    keeper: keeperRef.current,
                    expectedTotal: expectedTotalRef.current,
                    analytics: { source: analyticsSource, priority: currentGoal.priority },
                });
                if (res.status === 'refused' && res.reason === 'shared_goal' && onSavingsAdded) {
                    await runShared(currentGoal, value);
                    return;
                }
                await handleResult(res);
            } finally {
                setLoading(false);
            }
        };

        // A notice makes the pinned footer taller: bring what it refers to back into view.
        useEffect(() => {
            if (!notice) return;
            const timer = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 150);
            return () => clearTimeout(timer);
        }, [notice]);

        const handleCloseCelebration = async () => {
            await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setShowCelebration(false);
            setAmount('');
            bottomSheetRef.current?.close();
        };

        const remaining = currentGoal
            ? Math.max(0, currentGoal.target_amount - currentGoal.current_amount)
            : 0;
        const completed = !!currentGoal && currentGoal.target_amount > 0 && remaining <= 0;

        const chips = useMemo(
            () => (completed ? [] : quickChipAmounts({
                currency: walletCurrency,
                // The remainder is only comparable when the goal is in the wallet's currency.
                remaining: currentGoal && goalCurrency === walletCurrency ? remaining : null,
                planAmount: planChip,
            })),
            [completed, walletCurrency, goalCurrency, remaining, planChip, currentGoal],
        );

        const sameCurrency = goalCurrency === walletCurrency;
        const goalAdd = typed > 0 ? (sameCurrency ? typed : fxPreview && fxPreview !== 'failed' ? fxPreview.goalAmount : null) : null;
        const goalCurrencyCode = goalCurrency as CurrencyCode;

        // Pinned to the sheet, so the one action stays reachable on the smallest phone:
        // with the keyboard up, and when a warning makes the content longer than the sheet.
        const renderFooter = (props: BottomSheetFooterProps) => (currentGoal ? (
            <BottomSheetFooter {...props}>
                <View style={styles.footer}>
                    {notice ? (
                        <Text style={styles.reviewNotice} translate={false} accessibilityLiveRegion="polite">{notice}</Text>
                    ) : null}
                    <Pressable
                        ph-label="goal.savings-sheet-confirm"
                        style={[styles.button, (loading || completed) && styles.buttonDisabled]}
                        onPress={handleSubmit}
                        disabled={loading || completed}
                    >
                        {loading ? (
                            <ActivityIndicator color="#000000" />
                        ) : (
                            <Text style={styles.buttonText}>Record savings</Text>
                        )}
                    </Pressable>
                </View>
            </BottomSheetFooter>
        ) : null);

        return (
            <>
                <BottomSheet
                    ref={bottomSheetRef}
                    index={-1}
                    enableDynamicSizing
                    enablePanDownToClose
                    onClose={() => onClosed?.()}
                    backgroundStyle={styles.bottomSheetBackground}
                    handleIndicatorStyle={styles.handleIndicator}
                    keyboardBehavior="interactive"
                    keyboardBlurBehavior="restore"
                    android_keyboardInputMode="adjustResize"
                    footerComponent={renderFooter}
                >
                    <BottomSheetScrollView
                        ref={scrollRef}
                        contentContainerStyle={[styles.content, notice ? styles.contentWithNotice : null]}
                        keyboardShouldPersistTaps="handled"
                    >
                        {currentGoal && (
                            <>
                                <View style={styles.header}>
                                    <View style={styles.headerLeft}>
                                        <Text style={styles.emoji}>{currentGoal.emoji}</Text>
                                        <Text style={styles.title}>{currentGoal.name}</Text>
                                    </View>
                                    <Pressable onPress={() => { Keyboard.dismiss(); bottomSheetRef.current?.close(); }} style={styles.doneButton}>
                                        <Text style={styles.doneButtonText}>Done</Text>
                                    </Pressable>
                                </View>

                                <View style={styles.progressInfo}>
                                    <Text style={styles.progressText}>
                                        {formatMoney(currentGoal.current_amount, goalCurrencyCode)} of {formatMoney(currentGoal.target_amount, goalCurrencyCode)}
                                    </Text>
                                    <Text style={styles.remainingText}>
                                        {remaining > 0 ? `${formatMoney(remaining, goalCurrencyCode)} ${t('remaining')}` : 'Goal complete! 🎉'}
                                    </Text>
                                </View>

                                <Text style={styles.explainer}>
                                    Record money you've already set aside. Stash doesn't move money.
                                </Text>

                                {/* Amount Input */}
                                <View style={styles.inputGroup} onLayout={(e) => { amountYRef.current = e.nativeEvent.layout.y; }}>
                                    <Text style={styles.label}>Amount</Text>
                                    <View style={styles.inputWithPrefix}>
                                        <Text style={styles.prefix}>{currencySymbol}</Text>
                                        <BottomSheetTextInput
                                            style={[styles.input, styles.inputWithPrefixField]}
                                            placeholder={translateUiString("0.00")}
                                            placeholderTextColor="#666666"
                                            value={amount}
                                            editable={!awaitingAnswer}
                                            onChangeText={(v: string) => { setAmount(v); if (notice) setNotice(null); }}
                                            keyboardType="decimal-pad"
                                            returnKeyType="done"
                                            onSubmitEditing={() => Keyboard.dismiss()}
                                            // On a small phone the keyboard leaves little room: keep the amount in view.
                                            onFocus={() => { setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, amountYRef.current - 8), animated: true }), 300); }}
                                        />
                                    </View>

                                    {/* The first chip is the plan's amount when there is a plan; the
                                        rest scale with the currency. One tap fills the field, the
                                        button below commits, so a mis-tap never records anything. */}
                                    {chips.length > 0 && !awaitingAnswer ? (
                                        <View style={styles.quickRow}>
                                            {chips.map((chip) => {
                                                const selected = typed === chip.amount;
                                                const label = chipLabel(chip.amount, walletCurrency);
                                                const text = chip.isPlan ? fillTokens(t('Plan {amount}'), { '{amount}': label }) : label;
                                                return (
                                                    <Pressable
                                                        key={`${chip.isPlan ? 'plan' : 'step'}-${chip.amount}`}
                                                        style={[styles.quickChip, selected && styles.quickChipActive]}
                                                        onPress={() => {
                                                            Haptics.selectionAsync();
                                                            setNotice(null);
                                                            setAmount(String(chip.amount));
                                                        }}
                                                        accessibilityRole="button"
                                                        accessibilityLabel={fillTokens(t(chip.isPlan ? 'Use plan amount {amount}' : 'Fill in {amount}'), { '{amount}': label })}
                                                    >
                                                        <Text
                                                            style={[styles.quickChipText, selected && styles.quickChipTextActive]}
                                                            translate={false}
                                                            numberOfLines={1}
                                                            adjustsFontSizeToFit
                                                        >
                                                            {text}
                                                        </Text>
                                                    </Pressable>
                                                );
                                            })}
                                        </View>
                                    ) : null}
                                </View>

                                {/* Consequences before confirming: what lands in the goal and what
                                    the tracked balance does. Nothing here moves bank money. */}
                                {typed > 0 && !completed ? (
                                    <View style={styles.reviewBox} accessible>
                                        {!sameCurrency ? (
                                            <Text style={styles.reviewLine} translate={false}>
                                                {fxPreview === 'failed'
                                                    ? t('Couldn’t get today’s exchange rate. Try again in a moment.')
                                                    : goalAdd != null
                                                        ? fillTokens(t('{typed} from your wallet adds about {goal} to this goal.'), {
                                                            '{typed}': formatMoney(typed, walletCurrency as CurrencyCode),
                                                            '{goal}': formatMoney(goalAdd, goalCurrencyCode),
                                                        })
                                                        : t('Checking the exchange rate…')}
                                            </Text>
                                        ) : null}
                                        {goalAdd != null ? (
                                            <Text style={styles.reviewStrong} translate={false}>
                                                {fillTokens(t('New saved total: {total} of {target}'), {
                                                    '{total}': formatMoney(roundMoney(currentGoal.current_amount + goalAdd, goalCurrency), goalCurrencyCode),
                                                    '{target}': formatMoney(currentGoal.target_amount, goalCurrencyCode),
                                                })}
                                            </Text>
                                        ) : null}
                                        <Text style={styles.reviewLine} translate={false}>
                                            {fillTokens(t('Your Stash balance goes down by {amount}.'), {
                                                '{amount}': formatMoney(typed, walletCurrency as CurrencyCode),
                                            })}
                                        </Text>
                                    </View>
                                ) : null}

                                {completed ? (
                                    <Text style={styles.reviewNotice}>This goal has already reached its target.</Text>
                                ) : null}

                                {extra}
                            </>
                        )}
                    </BottomSheetScrollView>
                </BottomSheet>

                {/* B6 — full Goal Reached celebration (same as the goal detail screen) */}
                <GoalReachedCelebration
                    visible={showCelebration}
                    goalName={currentGoal?.name}
                    onDone={handleCloseCelebration}
                />
            </>
        );
    }
);

AddSavingsBottomSheet.displayName = 'AddSavingsBottomSheet';

const styles = StyleSheet.create({
    bottomSheetBackground: {
        backgroundColor: '#1F2937',
    },
    handleIndicator: {
        backgroundColor: '#666666',
    },
    content: {
        padding: 20,
        gap: 20,
        // Clears the pinned footer.
        paddingBottom: 96,
    },
    contentWithNotice: {
        // A two-line notice joins the pinned footer.
        paddingBottom: 156,
    },
    footer: {
        paddingHorizontal: 20,
        paddingTop: 8,
        paddingBottom: 12,
        gap: 8,
        backgroundColor: '#1F2937',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    quickRow: {
        flexDirection: 'row',
        gap: 8,
        marginTop: 10,
    },
    quickChip: {
        flex: 1,
        height: 44,
        paddingHorizontal: 6,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.14)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    quickChipActive: {
        backgroundColor: 'rgba(16,185,129,0.14)',
        borderColor: 'rgba(16,185,129,0.5)',
    },
    quickChipText: {
        fontSize: 14,
        color: '#94A3B8',
        fontFamily: 'Inter_600SemiBold',
    },
    quickChipTextActive: {
        color: '#34D399',
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        flex: 1,
    },
    doneButton: {
        paddingVertical: 8,
        paddingHorizontal: 12,
    },
    doneButtonText: {
        fontSize: 16,
        fontWeight: '600',
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
    emoji: {
        fontSize: 32,
    },
    title: {
        fontSize: 24,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    progressInfo: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    progressText: {
        fontSize: 16,
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
    },
    remainingText: {
        fontSize: 14,
        color: '#10B981',
        fontFamily: 'Inter_400Regular',
    },
    explainer: {
        fontSize: 13,
        lineHeight: 18,
        color: '#94A3B8',
        fontFamily: 'Inter_400Regular',
    },
    reviewBox: {
        gap: 4,
        padding: 12,
        borderRadius: 12,
        backgroundColor: 'rgba(255,255,255,0.04)',
    },
    reviewLine: {
        fontSize: 13,
        lineHeight: 18,
        color: '#94A3B8',
        fontFamily: 'Inter_400Regular',
    },
    reviewStrong: {
        fontSize: 14,
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
    },
    reviewNotice: {
        fontSize: 14,
        lineHeight: 20,
        color: '#FBBF24',
        fontFamily: 'Inter_600SemiBold',
    },
    inputGroup: {
        gap: 8,
    },
    label: {
        fontSize: 14,
        color: '#FFFFFF',
        fontWeight: '600',
        marginLeft: 4,
        fontFamily: 'Inter_600SemiBold',
    },
    input: {
        backgroundColor: '#111827',
        borderRadius: 12,
        paddingHorizontal: 16,
        paddingVertical: 16,
        fontSize: 16,
        color: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#222222',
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
        fontWeight: '600',
        paddingLeft: 16,
        fontFamily: 'Inter_600SemiBold',
    },
    inputWithPrefixField: {
        flex: 1,
        borderWidth: 0,
        backgroundColor: 'transparent',
    },
    button: {
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 16,
        alignItems: 'center',
    },
    buttonDisabled: {
        opacity: 0.7,
    },
    buttonText: {
        color: '#000000',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
});
