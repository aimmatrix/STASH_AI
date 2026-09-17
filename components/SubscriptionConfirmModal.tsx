// components/SubscriptionConfirmModal.tsx
//
// "We spotted a recurring charge — is this a subscription?" Auto-presented on
// the dashboard off the detector, either straight away or via the toast the
// user taps; the user never asked for it, so it can land on a screen that is
// still settling or on one coming back from the background.
//
// That is why it presents through components/ScreenOverlay and never a
// transparent native RN modal. A transparent modal put up in that window, or
// torn down across a backgrounding, can be orphaned as an invisible native
// window: its children stop painting but the window keeps swallowing every
// tap, so the dashboard underneath looks normal and is dead. In-tree there is
// no native window to orphan, and the overlay unmounts with the screen.
//
// Two surfaces convert, not one: the confirm card and the billing-day picker
// that used to be a second transparent presenter nested inside the first.
// They are now sibling overlays, the picker rendered last so it paints over
// the card (ScreenOverlay gives both the same zIndex, so source order is what
// stacks them).
//
// Deltas from the native modals they replaced:
//
//  • Coverage. ScreenOverlay fills the screen's CONTENT BOX, not the window,
//    and here the box is NOT the window: this is mounted at
//    app/(tabs)/index.tsx:3737, a direct child of the dashboard root
//    <View style={styles.container}> (index.tsx:2902) under the tab
//    navigator, which shows a custom header and the tab bar
//    (app/(tabs)/_layout.tsx:29-34). So the 75%-black scrim now stops at the
//    header's bottom edge and the tab bar's top edge instead of covering the
//    whole window, and neither is tap-blocked while the card is up — a user
//    can switch tabs out from under it. Accepted: the card's own dismiss and
//    Back still work, the dashboard's other auto-presented prompts (the
//    shake nudge a few lines below this mount) already live with the same
//    box, and a scrim that dims the chrome is not worth an invisible window
//    that eats every tap.
//
//  • No exit animation. Both surfaces faded out natively; ScreenOverlay has
//    none by design — an overlay lingering while it animates out IS the
//    tap-eating window. They now disappear in one frame. The fade IN is kept
//    (animationType="fade" on both).
//
//  • Hardware Back is unchanged in effect: ScreenOverlay owns and consumes it
//    while visible, as onRequestClose did. With the picker open, its listener
//    is the more recent one and runs first, so Back closes the picker and
//    leaves the card — the same one-layer-at-a-time unwind the nesting gave.
//
// The picker's `visible` is now ANDed with the card's: nesting used to
// guarantee it could not outlive the card, and as a sibling it no longer
// would if the card were hidden with the picker still open.
//
// No TextInput here (the only editable fields are a switch, chips and two
// pickers), so nothing needs OverlayKeyboardAvoidingView, and the host wraps
// this in no KeyboardAvoidingView of its own.
import DateTimePicker from '@react-native-community/datetimepicker';
import * as Haptics from 'expo-haptics';
import { Calendar, Check, ChevronDown, CreditCard, Gift } from 'lucide-react-native';
import React, { useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Platform, StyleSheet, Switch, View } from 'react-native';
import { Pressable } from './Pressable';
import { ScreenOverlay } from './ScreenOverlay';
import { Text } from './Text';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import {
    confirmSubscription,
    DetectedSubscription,
} from '../lib/subscriptionDetector';

interface SubscriptionConfirmModalProps {
    visible: boolean;
    subscription: DetectedSubscription | null;
    currencySymbol: string;
    currencyCode: string;
    onConfirm: () => void;
    onDismiss: () => void;
}

const CYCLE_OPTIONS: { label: string; value: 'weekly' | 'biweekly' | 'monthly' | 'yearly' }[] = [
    { label: 'Weekly', value: 'weekly' },
    { label: 'Bi-weekly', value: 'biweekly' },
    { label: 'Monthly', value: 'monthly' },
    { label: 'Yearly', value: 'yearly' },
];

export function SubscriptionConfirmModal({
    visible,
    subscription,
    currencySymbol,
    currencyCode,
    onConfirm,
    onDismiss,
}: SubscriptionConfirmModalProps) {
    const [billingDay, setBillingDay] = useState(subscription?.estimatedBillingDay || 1);
    const [cycle, setCycle] = useState<'weekly' | 'biweekly' | 'monthly' | 'yearly'>(
        subscription?.suggestedCycle || 'monthly'
    );
    const [saving, setSaving] = useState(false);
    const [showDayPicker, setShowDayPicker] = useState(false);
    const [isFreeTrial, setIsFreeTrial] = useState(false);
    const [trialEndDate, setTrialEndDate] = useState<Date>(() => {
        const d = new Date();
        d.setDate(d.getDate() + 7);
        return d;
    });
    const [showTrialDatePicker, setShowTrialDatePicker] = useState(false);

    React.useEffect(() => {
        if (subscription) {
            setBillingDay(subscription.estimatedBillingDay);
            setCycle(subscription.suggestedCycle);
            setIsFreeTrial(false);
            const fresh = new Date();
            fresh.setDate(fresh.getDate() + 7);
            setTrialEndDate(fresh);
            setShowTrialDatePicker(false);
        }
    }, [subscription]);

    const getOrdinal = (n: number) => {
        const s = ['th', 'st', 'nd', 'rd'];
        const v = n % 100;
        return n + (s[(v - 20) % 10] || s[v] || s[0]);
    };

    const handleConfirm = async () => {
        if (!subscription) return;

        if (isFreeTrial && trialEndDate.getTime() <= Date.now()) {
            Alert.alert('Invalid Trial Date', 'The free-trial end date must be in the future.');
            return;
        }

        setSaving(true);
        const success = await confirmSubscription(
            subscription.merchant,
            subscription.amount,
            subscription.category,
            billingDay,
            cycle,
            isFreeTrial ? trialEndDate : undefined,
            isFreeTrial
                ? { isFreeTrial: true, trialEndDate }
                : { isFreeTrial: false, trialEndDate: null }
        );

        if (success) {
            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            onConfirm();
        } else {
            Alert.alert('Error', 'Failed to save subscription. Please try again.');
        }
        setSaving(false);
    };

    if (!subscription) return null;

    return (
        <>
        <ScreenOverlay
            visible={visible}
            animationType="fade"
            onRequestClose={onDismiss}
            testID="subscription-confirm-overlay"
        >
            <Pressable
                style={() => styles.overlay}
                /* no press-dim: this is a backdrop/scrim, dimming it on tap looks wrong */
                onPress={onDismiss}
                testID="subscription-confirm-backdrop"
            >
                <View style={styles.card} onStartShouldSetResponder={() => true}>

                    {/* ── Header ── */}
                    <View style={styles.header}>
                        <View style={styles.headerIconWrap}>
                            <CreditCard size={16} color="#10B981" strokeWidth={2} />
                        </View>
                        <View style={styles.headerText}>
                            <Text style={styles.headerEyebrow}>Recurring charge detected</Text>
                            <Text style={styles.headerTitle}>Confirm Subscription</Text>
                        </View>
                    </View>

                    {/* ── Merchant Hero Block ── */}
                    <View style={styles.merchantBlock}>
                        <View style={styles.merchantLeft}>
                            <Text style={styles.merchantName}>{subscription.merchant}</Text>
                            <View style={styles.categoryPill}>
                                <Text style={styles.categoryPillText}>{subscription.category}</Text>
                            </View>
                        </View>
                        <View style={styles.amountBlock}>
                            <Text style={styles.amountText}>
                                {formatMoney(subscription.amount, currencyCode as CurrencyCode)}
                            </Text>
                            <Text style={styles.amountSub}>per cycle</Text>
                        </View>
                    </View>

                    {/* Occurrences note */}
                    <View style={styles.occurrenceRow}>
                        <View style={styles.occurrenceDot} />
                        <Text style={styles.occurrenceText}>
                            Seen {subscription.occurrences}× in the last 60 days
                        </Text>
                    </View>

                    <View style={styles.divider} />

                    {/* ── Billing Day ── */}
                    <View style={styles.field}>
                        <Text style={styles.fieldLabel}>Billing Day</Text>
                        <Pressable
                            style={({ pressed }) => [styles.picker, pressed && { opacity: 0.8 }]}
                            onPress={() => setShowDayPicker(true)}
                            testID="subscription-confirm-day-trigger"
                        >
                            <View style={styles.pickerContent}>
                                <Calendar size={15} color="#10B981" />
                                <Text style={styles.pickerText}>
                                    {getOrdinal(billingDay)} of each {cycle === 'monthly' ? 'month' : cycle === 'yearly' ? 'year' : 'period'}
                                </Text>
                            </View>
                            <ChevronDown size={16} color="#6B7280" />
                        </Pressable>
                    </View>

                    {/* ── Billing Cycle ── */}
                    <View style={styles.field}>
                        <Text style={styles.fieldLabel}>Billing Cycle</Text>
                        <View style={styles.cycleRow}>
                            {CYCLE_OPTIONS.map(opt => (
                                <Pressable
                                    key={opt.value}
                                    style={[
                                        styles.cycleChip,
                                        cycle === opt.value && styles.cycleChipActive,
                                    ]}
                                    onPress={() => setCycle(opt.value)}
                                    testID={`subscription-confirm-cycle-${opt.value}`}
                                >
                                    <Text
                                        style={[
                                            styles.cycleChipText,
                                            cycle === opt.value && styles.cycleChipTextActive,
                                        ]}
                                    >
                                        {opt.label}
                                    </Text>
                                </Pressable>
                            ))}
                        </View>
                    </View>

                    {/* ── Free Trial ── */}
                    <View style={styles.trialCard}>
                        <View style={styles.trialHeaderRow}>
                            <View style={styles.trialHeaderLeft}>
                                <Gift size={15} color="#10B981" />
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.trialTitle}>Currently a free trial</Text>
                                    <Text style={styles.trialHint}>
                                        We'll remind you 3 days and 1 day before it ends.
                                    </Text>
                                </View>
                            </View>
                            <Switch
                                testID="subscription-confirm-trial-switch"
                                value={isFreeTrial}
                                onValueChange={setIsFreeTrial}
                                trackColor={{ false: '#1E2D42', true: '#10B981' }}
                                thumbColor={Platform.OS === 'android' ? (isFreeTrial ? '#FFFFFF' : '#9CA3AF') : undefined}
                            />
                        </View>

                        {isFreeTrial && (
                            <>
                                <Pressable
                                    style={styles.trialDateBtn}
                                    onPress={() => setShowTrialDatePicker(v => !v)}
                                >
                                    <Calendar size={14} color="#10B981" />
                                    <Text style={styles.trialDateText}>
                                        Ends {trialEndDate.toLocaleDateString('en-GB', {
                                            day: 'numeric',
                                            month: 'short',
                                            year: 'numeric',
                                        })}
                                    </Text>
                                </Pressable>
                                {showTrialDatePicker && (
                                    <View style={styles.trialDatePickerContainer}>
                                        <DateTimePicker
                                            value={trialEndDate}
                                            mode="date"
                                            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                                            onChange={(_event, date) => {
                                                if (Platform.OS === 'android') setShowTrialDatePicker(false);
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

                    {/* ── Actions ── */}
                    <View style={styles.actions}>
                        <Pressable
                            style={({ pressed }) => [styles.cancelButton, pressed && { opacity: 0.75 }]}
                            onPress={onDismiss}
                            testID="subscription-confirm-dismiss"
                        >
                            <Text style={styles.cancelText}>Not Now</Text>
                        </Pressable>
                        <Pressable
                            style={[styles.confirmButton, saving && styles.buttonDisabled]}
                            onPress={handleConfirm}
                            disabled={saving}
                            testID="subscription-confirm-submit"
                        >
                            {saving ? (
                                <ActivityIndicator color="#000000" size="small" />
                            ) : (
                                <Text style={styles.confirmText}>Add Subscription</Text>
                            )}
                        </Pressable>
                    </View>
                </View>
            </Pressable>
        </ScreenOverlay>

        {/* ── Billing-day picker ── rendered after the card so it paints over it. */}
        <ScreenOverlay
            visible={visible && showDayPicker}
            animationType="fade"
            onRequestClose={() => setShowDayPicker(false)}
            testID="subscription-day-picker-overlay"
        >
                <Pressable
                    style={styles.overlay}
                    onPress={() => setShowDayPicker(false)}
                    testID="subscription-day-picker-backdrop"
                >
                    <View style={styles.dayPickerCard}>
                        <Text style={styles.dayPickerTitle}>Select Billing Day</Text>
                        <FlatList
                            data={Array.from({ length: 31 }, (_, i) => i + 1)}
                            keyExtractor={(item) => String(item)}
                            renderItem={({ item }) => (
                                <Pressable
                                    style={({ pressed }) => [
                                        styles.dayOption,
                                        billingDay === item && styles.dayOptionActive,
                                        pressed && { opacity: 0.7 },
                                    ]}
                                    onPress={() => {
                                        setBillingDay(item);
                                        setShowDayPicker(false);
                                    }}
                                    testID={`subscription-day-option-${item}`}
                                >
                                    <Text style={[
                                        styles.dayOptionText,
                                        billingDay === item && styles.dayOptionTextActive,
                                    ]}>
                                        {getOrdinal(item)}
                                    </Text>
                                    {billingDay === item && (
                                        <Check size={16} color="#10B981" />
                                    )}
                                </Pressable>
                            )}
                        />
                    </View>
                </Pressable>
        </ScreenOverlay>
        </>
    );
}

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'rgba(0, 0, 0, 0.75)',
    },

    // ── Main Card ──
    card: {
        width: '88%',
        backgroundColor: '#0E1520',
        borderRadius: 22,
        padding: 22,
        borderWidth: 1,
        borderColor: '#1E2D42',
    },

    // ── Header ──
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        marginBottom: 20,
    },
    headerIconWrap: {
        width: 38,
        height: 38,
        borderRadius: 11,
        backgroundColor: 'rgba(16, 185, 129, 0.1)',
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.2)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerText: {
        gap: 2,
    },
    headerEyebrow: {
        fontSize: 11,
        color: '#6B7280',
        fontFamily: 'Inter_500Medium',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    headerTitle: {
        fontSize: 16,
        color: '#F9FAFB',
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },

    // ── Merchant Block ──
    merchantBlock: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        backgroundColor: '#131E2E',
        borderRadius: 14,
        padding: 16,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: '#1E2D42',
    },
    merchantLeft: {
        flex: 1,
        gap: 8,
    },
    merchantName: {
        fontSize: 18,
        color: '#F9FAFB',
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    categoryPill: {
        alignSelf: 'flex-start',
        backgroundColor: 'rgba(16, 185, 129, 0.1)',
        borderRadius: 6,
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.18)',
    },
    categoryPillText: {
        fontSize: 11,
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
    amountBlock: {
        alignItems: 'flex-end',
    },
    amountText: {
        fontSize: 22,
        color: '#10B981',
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
        letterSpacing: -0.5,
    },
    amountSub: {
        fontSize: 11,
        color: '#6B7280',
        fontFamily: 'Inter_400Regular',
        marginTop: 2,
    },

    // ── Occurrences ──
    occurrenceRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
        marginBottom: 18,
        paddingHorizontal: 2,
    },
    occurrenceDot: {
        width: 5,
        height: 5,
        borderRadius: 2.5,
        backgroundColor: '#374151',
    },
    occurrenceText: {
        fontSize: 12,
        color: '#6B7280',
        fontFamily: 'Inter_400Regular',
    },

    divider: {
        height: 1,
        backgroundColor: '#1E2D42',
        marginBottom: 18,
    },

    // ── Fields ──
    field: {
        marginBottom: 16,
    },
    fieldLabel: {
        fontSize: 11,
        color: '#6B7280',
        fontFamily: 'Inter_600SemiBold',
        marginBottom: 8,
        textTransform: 'uppercase',
        letterSpacing: 0.6,
    },
    picker: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#131E2E',
        borderRadius: 12,
        padding: 13,
        borderWidth: 1,
        borderColor: '#1E2D42',
    },
    pickerContent: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    pickerText: {
        fontSize: 14,
        color: '#E5E7EB',
        fontFamily: 'Inter_400Regular',
    },

    // ── Cycle Chips ──
    cycleRow: {
        flexDirection: 'row',
        gap: 8,
    },
    cycleChip: {
        flex: 1,
        paddingVertical: 11,
        borderRadius: 10,
        alignItems: 'center',
        backgroundColor: '#131E2E',
        borderWidth: 1,
        borderColor: '#1E2D42',
    },
    cycleChipActive: {
        backgroundColor: '#10B981',
        borderColor: '#10B981',
    },
    cycleChipText: {
        fontSize: 13,
        color: '#6B7280',
        fontFamily: 'Inter_600SemiBold',
    },
    cycleChipTextActive: {
        color: '#000000',
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },

    // ── Free Trial ──
    trialCard: {
        backgroundColor: '#131E2E',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#1E2D42',
        padding: 12,
        gap: 10,
        marginBottom: 14,
    },
    trialHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    trialHeaderLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        flex: 1,
    },
    trialTitle: {
        fontSize: 13,
        color: '#F3F4F6',
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
    },
    trialHint: {
        fontSize: 11,
        color: '#6B7280',
        fontFamily: 'Inter_400Regular',
        marginTop: 2,
    },
    trialDateBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#0E1520',
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#1E2D42',
        paddingVertical: 10,
        paddingHorizontal: 12,
    },
    trialDateText: {
        fontSize: 13,
        color: '#E5E7EB',
        fontFamily: 'Inter_400Regular',
    },
    trialDatePickerContainer: {
        backgroundColor: '#0E1520',
        borderRadius: 10,
        overflow: 'hidden',
    },

    // ── Actions ──
    actions: {
        flexDirection: 'row',
        gap: 10,
        marginTop: 6,
    },
    cancelButton: {
        flex: 1,
        paddingVertical: 14,
        borderRadius: 12,
        alignItems: 'center',
        backgroundColor: '#131E2E',
        borderWidth: 1,
        borderColor: '#1E2D42',
    },
    cancelText: {
        fontSize: 14,
        color: '#9CA3AF',
        fontFamily: 'Inter_600SemiBold',
    },
    confirmButton: {
        flex: 1.6,
        paddingVertical: 14,
        borderRadius: 12,
        alignItems: 'center',
        backgroundColor: '#10B981',
    },
    buttonDisabled: {
        opacity: 0.6,
    },
    confirmText: {
        fontSize: 14,
        color: '#000000',
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },

    // ── Day Picker ──
    dayPickerCard: {
        width: '75%',
        maxHeight: '60%',
        backgroundColor: '#0E1520',
        borderRadius: 18,
        padding: 20,
        borderWidth: 1,
        borderColor: '#1E2D42',
    },
    dayPickerTitle: {
        fontSize: 15,
        color: '#F9FAFB',
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
        marginBottom: 14,
        textAlign: 'center',
    },
    dayOption: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 12,
        paddingHorizontal: 12,
        borderRadius: 8,
    },
    dayOptionActive: {
        backgroundColor: 'rgba(16, 185, 129, 0.08)',
    },
    dayOptionText: {
        fontSize: 15,
        color: '#D1D5DB',
        fontFamily: 'Inter_400Regular',
    },
    dayOptionTextActive: {
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
});
