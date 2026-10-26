// components/QuickSubscriptionModal.tsx
//
// The one-tap subscription / BNPL logger. Root-mounted in app/_layout.tsx
// (inside BiometricVault) beside QuickExpenseModal, and reached the same way:
// from outside the app, via the Siri App Intent and the
// `stashai://quick-subscription` deep link that app/quick-subscription.tsx
// turns into an open request, plus the shared notification/event-bus path.
//
// It presents through components/ScreenOverlay, never a transparent native RN
// Modal. A deep link can open it while the launch splash and the Face ID gate
// are still up — precisely when a transparent Modal gets orphaned as an
// invisible native window that keeps eating taps after its children stop
// painting, leaving the screen underneath looking normal and frozen (the class
// documented in ScreenOverlay.tsx). In-tree there is no window to orphan.
//
// Deltas from the Modal it replaced (the same four as QuickExpenseModal, whose
// header explains each in full):
//
//  • No exit animation, by ScreenOverlay's design; entry is 260ms of opacity +
//    a 40pt rise rather than the native full-height slide-up.
//  • `statusBarTranslucent` has no equivalent — the overlay covers the screen's
//    content box. At this mount that box is BiometricVault's root flex:1 View,
//    which is the full window, so the backdrop still reaches the status bar.
//  • A raised keyboard does not shrink that box (iOS never resizes the root
//    view; app.json sets Android `softwareKeyboardLayoutMode: "pan"`), so the
//    sheet is measured against the same frame the Modal window had.
//  • Hardware Back still closes it — ScreenOverlay owns and consumes it.
//
// One thing deliberately NOT changed: SiriShortcutSetupSheet below is still a
// transparent native Modal of its own. It is tap-triggered from inside this
// sheet, never auto-presented, so it is not in the freeze class, and a native
// modal presented from an in-tree overlay still covers the whole window.

import DateTimePicker from '@react-native-community/datetimepicker';
import * as Haptics from 'expo-haptics';
import { Calendar, CreditCard, Gift, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, Platform, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { OverlayKeyboardAvoidingView, ScreenOverlay } from './ScreenOverlay';
import { Pressable } from './Pressable';
import { TextInput } from './TextInput';
import { Text } from './Text';
import { CATEGORY_NAMES } from '../constants/Categories';
import { useAuth } from '../context/AuthContext';
import { noteReturnAction } from '../lib/access/accessNotes';
import { useCurrency } from '../context/CurrencyContext';
import { useFeatureNudge } from '../hooks/useFeatureNudge';
import { NUDGE_KEYS } from '../lib/featureNudges';
import { parseMoneyInput } from '../lib/parseMoneyInput';
import { resolveBnplTotal, bnplExtraOverSimpleSum, planTotal } from '../lib/bnpl';
import { confirmSubscription } from '../lib/subscriptionDetector';
import { notifySubscriptionsChanged } from '../lib/subscriptionEvents';
import { Analytics } from '../lib/analytics';
import { safeEmit } from '../lib/analyticsPolicy';
import { translateUiString } from '../lib/i18n/translationStore';
import { supabase } from '../lib/supabase';
import { invalidate, buildKey } from '../lib/cache/persistentCache';
import { FeatureNudgeCard } from './FeatureNudgeCard';
import { SiriShortcutSetupSheet } from './SiriShortcutSetupSheet';

const CYCLE_OPTIONS: { label: string; value: 'weekly' | 'biweekly' | 'monthly' | 'yearly' }[] = [
    { label: 'Weekly', value: 'weekly' },
    { label: 'Bi-weekly', value: 'biweekly' },
    { label: 'Monthly', value: 'monthly' },
    { label: 'Yearly', value: 'yearly' },
];

interface QuickSubscriptionModalProps {
    /** The open request. The form resets each time this turns true. */
    visible: boolean;
    onClose: () => void;
    /**
     * Hide the sheet without closing it (the biometric vault re-locked while
     * it was open). The typed draft survives; it shows again when this clears.
     */
    suspended?: boolean;
}

export function QuickSubscriptionModal({ visible, onClose, suspended = false }: QuickSubscriptionModalProps) {
    const shown = visible && !suspended;
    const { user } = useAuth();
    const { currencySymbol, currencyCode } = useCurrency();
    const [siriSheetOpen, setSiriSheetOpen] = useState(false);
    // Shares the same key as the TransactionBottomSheet tip — once a user
    // learns the Siri setup it's not shown on either modal again.
    const siriNudge = useFeatureNudge(NUDGE_KEYS.siriQuickExpense, {
        enabled: Platform.OS === 'ios',
        surface: 'quick_subscription_modal',
    });

    const [merchant, setMerchant] = useState('');
    const [amount, setAmount] = useState('');
    const [category, setCategory] = useState('Subscriptions');
    const [cycle, setCycle] = useState<'weekly' | 'biweekly' | 'monthly' | 'yearly'>('monthly');
    const [isFreeTrial, setIsFreeTrial] = useState(false);
    const [isBnpl, setIsBnpl] = useState(false);
    const [bnplProvider, setBnplProvider] = useState('');
    const [bnplInstallments, setBnplInstallments] = useState('');
    // Optional total-to-repay override. Blank → total is per-payment × count.
    // Lets the user enter an interest-bearing total their provider quoted
    // instead of the app assuming a clean split.
    const [bnplTotal, setBnplTotal] = useState('');
    const [trialEndDate, setTrialEndDate] = useState<Date>(() => {
        // Default trial end: 7 days from now (most common free-trial length).
        const d = new Date();
        d.setDate(d.getDate() + 7);
        return d;
    });
    const [showDatePicker, setShowDatePicker] = useState(false);
    const [loading, setLoading] = useState(false);

    const merchantRef = useRef<TextInput>(null);

    useEffect(() => {
        if (visible) {
            setMerchant('');
            setAmount('');
            setCategory('Subscriptions');
            setCycle('monthly');
            setIsFreeTrial(false);
            setIsBnpl(false);
            setBnplProvider('');
            setBnplInstallments('');
            setBnplTotal('');
            setShowDatePicker(false);
            const fresh = new Date();
            fresh.setDate(fresh.getDate() + 7);
            setTrialEndDate(fresh);
            setLoading(false);
        }
    }, [visible]);

    useEffect(() => {
        if (!shown) return;
        const timer = setTimeout(() => merchantRef.current?.focus(), 350);
        return () => clearTimeout(timer);
    }, [shown]);

    const handleClose = () => {
        Keyboard.dismiss();
        onClose();
    };

    const handleSave = async () => {
        const amountValue = parseMoneyInput(amount, currencyCode);
        if (!merchant.trim()) {
            Alert.alert('Missing Name', 'Please enter the subscription name.');
            return;
        }
        if (isNaN(amountValue) || amountValue <= 0) {
            Alert.alert('Invalid Amount', 'Please enter an amount greater than zero.');
            return;
        }
        if (isFreeTrial && trialEndDate.getTime() <= Date.now()) {
            Alert.alert('Invalid Trial Date', 'The free-trial end date must be in the future.');
            return;
        }
        const bnplCount = isBnpl ? parseInt(bnplInstallments, 10) : 0;
        if (isBnpl && (!Number.isFinite(bnplCount) || bnplCount < 1)) {
            Alert.alert('How many payments?', 'Enter the number of installments for this Buy Now, Pay Later plan.');
            return;
        }
        if (!user) return;

        Keyboard.dismiss();

        // Optimistic: close modal immediately, run confirmSubscription in
        // background, invalidate caches that show subscription/cashflow data
        // so they refetch on next focus.
        const snapshot = { merchant: merchant.trim(), amountValue };
        const anchorDate = isFreeTrial ? trialEndDate : new Date();
        const billingDay = anchorDate.getDate();
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        handleClose();
        notifySubscriptionsChanged();

        void invalidate(buildKey(user.id, 'cashflow'));
        void invalidate(buildKey(user.id, 'subscriptions'));

        try {
            const ok = await confirmSubscription(
                snapshot.merchant,
                snapshot.amountValue,
                category,
                billingDay,
                cycle,
                isFreeTrial ? trialEndDate : undefined,
                isFreeTrial
                    ? { isFreeTrial: true, trialEndDate }
                    : { isFreeTrial: false, trialEndDate: null },
                isBnpl && bnplCount >= 1
                    ? {
                        provider: bnplProvider.trim() || null,
                        installmentCount: bnplCount,
                        // `amount` is the per-installment charge. An explicit
                        // total (e.g. an interest-bearing plan) wins; otherwise
                        // the total is per-payment × count.
                        totalAmount: resolveBnplTotal(snapshot.amountValue, bnplCount, parseMoneyInput(bnplTotal, currencyCode), currencyCode),
                    }
                    : undefined
            );

            if (!ok) {
                Alert.alert(
                    "Couldn't save subscription",
                    `${snapshot.merchant} (${currencySymbol}${snapshot.amountValue}) failed to save. Tap Quick Subscription to retry.`,
                );
                return;
            }
            // Re-emit so any listeners that mounted after handleClose still get it.
            notifySubscriptionsChanged();
            // A bill set up is a completed money action (meaningful return, EXPERIMENT.md).
            noteReturnAction(user.id, 'bill_reviewed');

            // Write BNPL flag to recurring_payments (billing tracker).
            if (isBnpl) {
                const nextDueDate = isFreeTrial ? trialEndDate : anchorDate;
                const nextDueDateIso = nextDueDate.toISOString().slice(0, 10);
                try {
                    await supabase.from('recurring_payments').insert({
                        user_id: user.id,
                        name: snapshot.merchant,
                        amount: snapshot.amountValue,
                        frequency: cycle,
                        next_due_date: nextDueDateIso,
                        source: 'manual',
                        is_bnpl: true,
                        bnpl_provider: bnplProvider.trim() || null,
                    });
                } catch {
                    // Best-effort — BNPL metadata write failure does not block the main save.
                }
                // Whether a provider was named, never the typed name.
                safeEmit(() => Analytics.bnplMarked({ has_provider: !!bnplProvider.trim() }));
            }
        } catch {
            Alert.alert(
                "Couldn't save subscription",
                `${snapshot.merchant} (${currencySymbol}${snapshot.amountValue}) failed to save. Tap Quick Subscription to retry.`,
            );
        } finally {
            setLoading(false);
        }
    };

    return (
        <ScreenOverlay
            visible={shown}
            animationType="slide"
            onRequestClose={handleClose}
            testID="quick-subscription-overlay"
        >
            <Pressable style={() => styles.backdrop} /* no press-dim: this is a modal backdrop/scrim, dimming it on tap looks wrong */ onPress={handleClose} />

            <OverlayKeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={styles.sheet}
            >
                <View style={styles.handle} />

                <ScrollView
                    contentContainerStyle={styles.content}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                >
                    <View style={styles.header}>
                        <View style={styles.headerLeft}>
                            <CreditCard color="#10B981" size={18} />
                            <Text style={styles.title}>Quick Subscription</Text>
                        </View>
                        <Pressable onPress={handleClose} style={styles.closeBtn} hitSlop={8} testID="quick-subscription-close">
                            <X color="#9CA3AF" size={20} />
                        </Pressable>
                    </View>

                    {/* Siri Shortcut tip — iOS only, dismissible, shared key with
                        the TransactionBottomSheet so once you learn it once you
                        don't see it on either modal. */}
                    {siriNudge.visible && (
                        <FeatureNudgeCard
                            emoji="💡"
                            body="Say 'Hey Siri, add subscription' from anywhere — set it up in 30 seconds"
                            ctaLabel="Set up Siri Shortcut"
                            onPressCta={() => {
                                siriNudge.markActed();
                                setSiriSheetOpen(true);
                            }}
                            onDismiss={siriNudge.dismiss}
                            variant="inline-strip"
                        />
                    )}

                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Name</Text>
                        <TextInput
                            ref={merchantRef}
                            style={styles.input}
                            placeholder="e.g. Netflix, Spotify, Gym…"
                            placeholderTextColor="#555555"
                            value={merchant}
                            onChangeText={setMerchant}
                            returnKeyType="next"                            maxLength={60}
                        />
                    </View>

                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>{isBnpl ? translateUiString('Amount per payment') : 'Amount'}</Text>
                        <View style={styles.amountRow}>
                            <Text style={styles.currencyPrefix}>{currencySymbol}</Text>
                            <TextInput
                                style={[styles.input, styles.amountInput]}
                                placeholder="0.00"
                                placeholderTextColor="#555555"
                                value={amount}
                                onChangeText={setAmount}
                                keyboardType="decimal-pad"
                                returnKeyType="done"                            />
                        </View>
                    </View>

                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Billing cycle</Text>
                        <View style={styles.cycleRow}>
                            {CYCLE_OPTIONS.map(opt => (
                                <Pressable
                                    key={opt.value}
                                    style={[styles.cycleChip, cycle === opt.value && styles.cycleChipActive]}
                                    onPress={() => setCycle(opt.value)}
                                >
                                    <Text style={[styles.cycleChipText, cycle === opt.value && styles.cycleChipTextActive]}>
                                        {opt.label}
                                    </Text>
                                </Pressable>
                            ))}
                        </View>
                    </View>

                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Category</Text>
                        <View style={styles.chipsWrap}>
                            {CATEGORY_NAMES.map(cat => {
                                const active = category === cat;
                                return (
                                    <Pressable
                                        key={cat}
                                        style={[styles.chip, active && styles.chipActive]}
                                        onPress={() => setCategory(cat)}
                                    >
                                        <Text style={[styles.chipText, active && styles.chipTextActive]}>{cat}</Text>
                                    </Pressable>
                                );
                            })}
                        </View>
                    </View>

                    <View style={styles.trialCard}>
                        <View style={styles.trialHeader}>
                            <View style={styles.trialHeaderLeft}>
                                <Gift color="#10B981" size={18} />
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.trialTitle}>Free trial</Text>
                                    <Text style={styles.trialHint}>
                                        We'll remind you 3 days and 1 day before it ends.
                                    </Text>
                                </View>
                            </View>
                            <Switch
                                value={isFreeTrial}
                                onValueChange={setIsFreeTrial}
                                trackColor={{ false: '#374151', true: '#10B981' }}
                                thumbColor={Platform.OS === 'android' ? (isFreeTrial ? '#FFFFFF' : '#9CA3AF') : undefined}
                            />
                        </View>

                        {isFreeTrial && (
                            <>
                                <Pressable
                                    style={styles.datePickerBtn}
                                    onPress={() => setShowDatePicker(v => !v)}
                                >
                                    <Calendar size={16} color="#10B981" />
                                    <Text style={styles.datePickerBtnText}>
                                        Trial ends {trialEndDate.toLocaleDateString('en-GB', {
                                            day: 'numeric',
                                            month: 'short',
                                            year: 'numeric',
                                        })}
                                    </Text>
                                </Pressable>
                                {showDatePicker && (
                                    <View style={styles.datePickerContainer}>
                                        <DateTimePicker
                                            value={trialEndDate}
                                            mode="date"
                                            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                                            onChange={(_event, date) => {
                                                if (Platform.OS === 'android') setShowDatePicker(false);
                                                if (date) setTrialEndDate(date);
                                            }}
                                            minimumDate={new Date()}
                                            themeVariant="dark"
                                        />
                                    </View>
                                )}
                            </>
                        )}
                    </View>

                    {/* BNPL toggle */}
                    <View style={styles.trialCard}>
                        <View style={styles.trialHeader}>
                            <View style={styles.trialHeaderLeft}>
                                <CreditCard color="#F59E0B" size={18} />
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.trialTitle}>{translateUiString('Buy Now, Pay Later')}</Text>
                                    <Text style={styles.trialHint}>
                                        Klarna, Clearpay, Paidy, etc.
                                    </Text>
                                </View>
                            </View>
                            <Switch
                                value={isBnpl}
                                onValueChange={setIsBnpl}
                                trackColor={{ false: '#374151', true: '#F59E0B' }}
                                thumbColor={Platform.OS === 'android' ? (isBnpl ? '#FFFFFF' : '#9CA3AF') : undefined}
                            />
                        </View>
                        {isBnpl && (
                            <View style={styles.bnplProviderRow}>
                                <TextInput
                                    style={styles.input}
                                    placeholder={translateUiString('BNPL provider (optional)')}
                                    placeholderTextColor="#555555"
                                    value={bnplProvider}
                                    onChangeText={setBnplProvider}
                                    returnKeyType="next"                                    maxLength={40}
                                />
                                <TextInput
                                    style={[styles.input, { marginTop: 8 }]}
                                    placeholder={translateUiString('Number of payments (e.g. 4)')}
                                    placeholderTextColor="#555555"
                                    value={bnplInstallments}
                                    onChangeText={(t) => setBnplInstallments(t.replace(/[^0-9]/g, ''))}
                                    keyboardType="number-pad"
                                    returnKeyType="done"                                    maxLength={3}
                                />
                                {(() => {
                                    const count = parseInt(bnplInstallments, 10);
                                    const per = parseMoneyInput(amount, currencyCode);
                                    const ready = Number.isFinite(count) && count >= 1 && Number.isFinite(per) && per > 0;
                                    const override = parseMoneyInput(bnplTotal, currencyCode);
                                    const hasOverride = Number.isFinite(override) && override > 0;
                                    const total = ready ? resolveBnplTotal(per, count, hasOverride ? override : 0, currencyCode) : 0;
                                    const extra = ready ? bnplExtraOverSimpleSum(per, count, total, currencyCode) : 0;
                                    return (
                                        <>
                                            <TextInput
                                                style={[styles.input, { marginTop: 8 }]}
                                                placeholder={ready
                                                    ? `${translateUiString('Total to repay')} (${currencySymbol}${planTotal(per, count, currencyCode).toFixed(2)})`
                                                    : translateUiString('Total to repay — optional, if it includes interest')}
                                                placeholderTextColor="#555555"
                                                value={bnplTotal}
                                                onChangeText={setBnplTotal}
                                                keyboardType="decimal-pad"
                                                returnKeyType="done"                                            />
                                            {ready ? (
                                                <>
                                                    <Text style={styles.bnplTotalText}>
                                                        {count} × {currencySymbol}{per.toFixed(2)}{hasOverride ? ' → ' : ' = '}{currencySymbol}{total.toFixed(2)} {translateUiString('total')}
                                                    </Text>
                                                    {extra > 0 && (
                                                        <Text style={styles.trialHint}>
                                                            {translateUiString('Includes')} {currencySymbol}{extra.toFixed(2)} {translateUiString('in interest or fees')}
                                                        </Text>
                                                    )}
                                                </>
                                            ) : (
                                                <Text style={styles.trialHint}>
                                                    {translateUiString('We track each installment and remove this once the plan is paid off.')}
                                                </Text>
                                            )}
                                        </>
                                    );
                                })()}
                            </View>
                        )}
                    </View>

                    <Pressable
                        style={[styles.saveBtn, loading && styles.saveBtnDisabled]}
                        onPress={handleSave}
                        disabled={loading}
                    >
                        {loading ? (
                            <ActivityIndicator color="#000000" />
                        ) : (
                            <Text style={styles.saveBtnText}>
                                {isFreeTrial ? 'Track Free Trial' : 'Add Subscription'}
                            </Text>
                        )}
                    </Pressable>
                </ScrollView>
            </OverlayKeyboardAvoidingView>

            <SiriShortcutSetupSheet
                visible={siriSheetOpen}
                onClose={() => setSiriSheetOpen(false)}
                initialShortcut="subscription"
            />
        </ScreenOverlay>
    );
}

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.6)',
    },
    sheet: {
        backgroundColor: '#1F2937',
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        paddingBottom: Platform.OS === 'ios' ? 34 : 20,
        maxHeight: '90%',
    },
    handle: {
        width: 40,
        height: 4,
        borderRadius: 2,
        backgroundColor: '#666666',
        alignSelf: 'center',
        marginTop: 10,
        marginBottom: 4,
    },
    content: {
        padding: 24,
        gap: 20,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    title: {
        fontSize: 20,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    closeBtn: { padding: 4 },
    inputGroup: { gap: 8 },
    label: {
        fontSize: 14,
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
        marginLeft: 4,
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
    amountRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#111827',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#222222',
    },
    currencyPrefix: {
        fontSize: 16,
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
        paddingLeft: 16,
    },
    amountInput: {
        flex: 1,
        borderWidth: 0,
        backgroundColor: 'transparent',
    },
    cycleRow: {
        flexDirection: 'row',
        gap: 8,
    },
    cycleChip: {
        flex: 1,
        paddingVertical: 11,
        borderRadius: 10,
        alignItems: 'center',
        backgroundColor: '#111827',
        borderWidth: 1,
        borderColor: '#222222',
    },
    cycleChipActive: {
        backgroundColor: '#10B981',
        borderColor: '#10B981',
    },
    cycleChipText: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_600SemiBold',
    },
    cycleChipTextActive: {
        color: '#000000',
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    chipsWrap: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    chip: {
        paddingVertical: 7,
        paddingHorizontal: 12,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: '#374151',
        backgroundColor: 'transparent',
    },
    chipActive: {
        backgroundColor: 'rgba(16, 185, 129, 0.14)',
        borderColor: '#10B981',
    },
    chipText: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_500Medium',
        fontWeight: '500',
    },
    chipTextActive: {
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
    },
    trialCard: {
        backgroundColor: '#111827',
        borderRadius: 14,
        padding: 14,
        borderWidth: 1,
        borderColor: '#1F2937',
        gap: 12,
    },
    trialHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    trialHeaderLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        flex: 1,
    },
    trialTitle: {
        fontSize: 15,
        color: '#F3F4F6',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    trialHint: {
        fontSize: 12,
        color: '#6B7280',
        fontFamily: 'Inter_400Regular',
        marginTop: 2,
    },
    bnplTotalText: {
        fontSize: 13,
        color: '#F59E0B',
        fontFamily: 'Inter_600SemiBold',
        marginTop: 8,
    },
    datePickerBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: '#1A2332',
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#2D3748',
        paddingVertical: 12,
        paddingHorizontal: 12,
    },
    datePickerBtnText: {
        fontSize: 14,
        color: '#F9FAFB',
        fontFamily: 'Inter_400Regular',
    },
    datePickerContainer: {
        backgroundColor: '#1A2332',
        borderRadius: 12,
        overflow: 'hidden',
    },
    bnplProviderRow: {
        marginTop: 10,
    },
    saveBtn: {
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 16,
        alignItems: 'center',
        marginTop: 4,
    },
    saveBtnDisabled: { opacity: 0.5 },
    saveBtnText: {
        fontSize: 16,
        fontWeight: '700',
        color: '#000000',
        fontFamily: 'Inter_700Bold',
    },
});
