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
// Three surfaces convert, not one: the confirm sheet, the billing-day picker
// and the "Repeats" (cycle) picker. The pickers used to be a second
// transparent presenter nested inside the first. They are now sibling
// overlays, rendered after the sheet so they paint over it (ScreenOverlay
// gives all of them the same zIndex, so source order is what stacks them).
// The sheet itself is anchored to the bottom of the overlay; the scrim above
// it still dismisses.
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
// Each picker's `visible` is now ANDed with the card's: nesting used to
// guarantee it could not outlive the card, and as a sibling it no longer
// would if the card were hidden with the picker still open.
//
// No TextInput here (the only editable fields are a switch and two
// pickers), so nothing needs OverlayKeyboardAvoidingView, and the host wraps
// this in no KeyboardAvoidingView of its own.
import DateTimePicker from '@react-native-community/datetimepicker';
import * as Haptics from 'expo-haptics';
import { Check, ChevronRight } from 'lucide-react-native';
import React, { useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Platform, StyleSheet, Switch, View } from 'react-native';
import { Pressable } from './Pressable';
import { ScreenOverlay, useScreenOverlaySafeInsets } from './ScreenOverlay';
import { Text } from './Text';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import {
    confirmSubscription,
    DetectedSubscription,
} from '../lib/subscriptionDetector';
import { getNextBillingDate } from '../lib/nextBillingDate';
import {
    CYCLE_LABEL_BY_CYCLE,
    CYCLE_PHRASE_BY_CYCLE,
    formatDayMonth,
    SUBSCRIPTION_CYCLES,
    tf,
    TRIAL_PHRASE_BY_CYCLE,
    type SubscriptionCycle,
} from '../lib/subscriptionPopup';

interface SubscriptionConfirmModalProps {
    visible: boolean;
    subscription: DetectedSubscription | null;
    currencySymbol: string;
    currencyCode: string;
    onConfirm: () => void;
    onDismiss: () => void;
}

const CHEVRON = '#6B6B73';

/** Keeps the sheet's last button clear of the home indicator (overlay-space inset). */
function SheetBottomSpacer() {
    const insets = useScreenOverlaySafeInsets();
    return <View style={{ height: Math.max(insets.bottom, 14) }} />;
}

interface RowProps {
    label: string;
    value?: string;
    onPress?: () => void;
    testID?: string;
    first?: boolean;
    right?: React.ReactNode;
}

/** One line of the grouped list. Tappable rows end in a chevron. */
function Row({ label, value, onPress, testID, first, right }: RowProps) {
    const content = (
        <>
            <Text style={styles.rowLabel}>{label}</Text>
            <View style={styles.rowRight}>
                {value !== undefined && <Text style={styles.rowValue} translate={false}>{value}</Text>}
                {right}
                {onPress && <ChevronRight size={16} color={CHEVRON} />}
            </View>
        </>
    );
    const rowStyle = [styles.row, !first && styles.rowSeparator];
    if (!onPress) return <View style={rowStyle}>{content}</View>;
    return (
        <Pressable
            style={({ pressed }) => [rowStyle, pressed && { opacity: 0.7 }]}
            onPress={onPress}
            testID={testID}
            accessibilityRole="button"
        >
            {content}
        </Pressable>
    );
}

export function SubscriptionConfirmModal({
    visible,
    subscription,
    currencyCode,
    onConfirm,
    onDismiss,
}: SubscriptionConfirmModalProps) {
    const [billingDay, setBillingDay] = useState(subscription?.estimatedBillingDay || 1);
    const [cycle, setCycle] = useState<SubscriptionCycle>(
        subscription?.suggestedCycle || 'monthly'
    );
    const [saving, setSaving] = useState(false);
    const [showDayPicker, setShowDayPicker] = useState(false);
    const [showCyclePicker, setShowCyclePicker] = useState(false);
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
            setShowDayPicker(false);
            setShowCyclePicker(false);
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

        // The payment-day row is hidden during a trial: the first paid charge is
        // the trial end, so later payments follow ITS day, not the detected one.
        const effectiveBillingDay = isFreeTrial ? trialEndDate.getDate() : billingDay;

        setSaving(true);
        const success = await confirmSubscription(
            subscription.merchant,
            subscription.amount,
            subscription.category,
            effectiveBillingDay,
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

    const amountText = formatMoney(subscription.amount, currencyCode as CurrencyCode);
    const initial = subscription.merchant.trim().charAt(0).toUpperCase() || '?';
    const cycleText = tf(CYCLE_PHRASE_BY_CYCLE[cycle]);
    const trialEndText = formatDayMonth(trialEndDate);
    const subline = isFreeTrial
        ? tf(TRIAL_PHRASE_BY_CYCLE[cycle], { '{date}': trialEndText, '{amount}': amountText })
        : cycleText;
    const isMonthly = cycle === 'monthly';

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
                <View style={styles.sheet} onStartShouldSetResponder={() => true}>
                    <View style={styles.grabber} />

                    {/* ── Header ── */}
                    <View style={styles.header}>
                        <View style={styles.bigTile}>
                            <Text style={styles.bigTileLetter} translate={false}>{initial}</Text>
                        </View>
                        <Text style={styles.merchantName} numberOfLines={1} translate={false}>
                            {subscription.merchant}
                        </Text>
                        <Text style={styles.price} translate={isFreeTrial}>
                            {isFreeTrial ? 'Free' : amountText}
                        </Text>
                        <Text style={styles.cycleText} translate={false}>{subline}</Text>
                        <Text style={styles.paidLine} translate={false}>
                            {tf('Paid {n} times in the last 2 months', { '{n}': String(subscription.occurrences) })}
                        </Text>
                    </View>

                    {/* ── Settings ── */}
                    <View>
                        <View style={styles.listCard}>
                            <Row
                                first
                                label="Repeats"
                                value={tf(CYCLE_LABEL_BY_CYCLE[cycle])}
                                onPress={() => setShowCyclePicker(true)}
                                testID="subscription-confirm-cycle-trigger"
                            />
                            {/* Hidden while a trial is on: the save anchors on the trial end. */}
                            {!isFreeTrial && (
                                <Row
                                    label={isMonthly ? 'Next payment' : 'Payment day'}
                                    value={
                                        isMonthly
                                            ? formatDayMonth(getNextBillingDate(billingDay, 'monthly'))
                                            : getOrdinal(billingDay)
                                    }
                                    onPress={() => setShowDayPicker(true)}
                                    testID="subscription-confirm-day-trigger"
                                />
                            )}
                            <Row
                                label="It's a free trial"
                                right={
                                    <Switch
                                        testID="subscription-confirm-trial-switch"
                                        value={isFreeTrial}
                                        onValueChange={(on) => {
                                            setIsFreeTrial(on);
                                            if (!on) setShowTrialDatePicker(false);
                                        }}
                                        trackColor={{ false: '#3A3C42', true: '#10B981' }}
                                        thumbColor={Platform.OS === 'android' ? '#FFFFFF' : undefined}
                                    />
                                }
                            />
                            {isFreeTrial && (
                                <Row
                                    label="Trial ends"
                                    value={trialEndText}
                                    onPress={() => setShowTrialDatePicker(v => !v)}
                                    testID="subscription-confirm-trial-end-trigger"
                                />
                            )}
                        </View>
                        {isFreeTrial && showTrialDatePicker && (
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
                    </View>

                    {/* ── Actions ── */}
                    <View style={styles.actions}>
                        <Pressable
                            style={[styles.confirmButton, saving && styles.buttonDisabled]}
                            onPress={handleConfirm}
                            disabled={saving}
                            testID="subscription-confirm-submit"
                        >
                            {saving ? (
                                <ActivityIndicator color="#0A0A0A" size="small" />
                            ) : (
                                <Text style={styles.confirmText}>Add to subscriptions</Text>
                            )}
                        </Pressable>
                        <Pressable
                            style={({ pressed }) => [styles.cancelButton, pressed && { opacity: 0.6 }]}
                            onPress={onDismiss}
                            testID="subscription-confirm-dismiss"
                        >
                            <Text style={styles.cancelText}>Not now</Text>
                        </Pressable>
                    </View>
                    <SheetBottomSpacer />
                </View>
            </Pressable>
        </ScreenOverlay>

        {/* ── Repeats (cycle) picker ── rendered after the sheet so it paints over it. */}
        <ScreenOverlay
            visible={visible && showCyclePicker}
            animationType="fade"
            onRequestClose={() => setShowCyclePicker(false)}
            testID="subscription-cycle-picker-overlay"
        >
                <Pressable
                    style={styles.pickerOverlay}
                    onPress={() => setShowCyclePicker(false)}
                    testID="subscription-cycle-picker-backdrop"
                >
                    <View style={styles.dayPickerCard}>
                        <Text style={styles.dayPickerTitle}>Repeats</Text>
                        {SUBSCRIPTION_CYCLES.map((value) => (
                            <Pressable
                                key={value}
                                style={({ pressed }) => [
                                    styles.dayOption,
                                    cycle === value && styles.dayOptionActive,
                                    pressed && { opacity: 0.7 },
                                ]}
                                onPress={() => {
                                    setCycle(value);
                                    setShowCyclePicker(false);
                                }}
                                testID={`subscription-cycle-option-${value}`}
                            >
                                <Text style={[
                                    styles.dayOptionText,
                                    cycle === value && styles.dayOptionTextActive,
                                ]}>
                                    {CYCLE_LABEL_BY_CYCLE[value]}
                                </Text>
                                {cycle === value && (
                                    <Check size={16} color="#10B981" />
                                )}
                            </Pressable>
                        ))}
                    </View>
                </Pressable>
        </ScreenOverlay>

        {/* ── Billing-day picker ── rendered after the sheet so it paints over it. */}
        <ScreenOverlay
            visible={visible && showDayPicker}
            animationType="fade"
            onRequestClose={() => setShowDayPicker(false)}
            testID="subscription-day-picker-overlay"
        >
                <Pressable
                    style={styles.pickerOverlay}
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
    // Scrim for the sheet: the sheet hugs the bottom.
    overlay: {
        flex: 1,
        justifyContent: 'flex-end',
        backgroundColor: 'rgba(0, 0, 0, 0.75)',
    },
    // Scrim for the small centred pickers.
    pickerOverlay: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'rgba(0, 0, 0, 0.75)',
    },

    // ── Sheet ──
    sheet: {
        backgroundColor: '#141518',
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
        borderTopWidth: 1,
        borderTopColor: '#24262B',
        paddingTop: 10,
        paddingHorizontal: 20,
        paddingBottom: 20,
        gap: 24,
    },
    grabber: {
        alignSelf: 'center',
        width: 36,
        height: 5,
        borderRadius: 3,
        backgroundColor: '#3A3C42',
    },

    // ── Header ──
    header: {
        alignItems: 'center',
    },
    bigTile: {
        width: 56,
        height: 56,
        borderRadius: 16,
        backgroundColor: '#26282D',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 12,
    },
    bigTileLetter: {
        fontSize: 24,
        color: '#FFFFFF',
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    merchantName: {
        fontSize: 17,
        color: '#F5F5F4',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    price: {
        fontSize: 40,
        color: '#F5F5F4',
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
        letterSpacing: -1,
        marginTop: 4,
    },
    cycleText: {
        fontSize: 15,
        color: '#A1A1AA',
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
    },
    paidLine: {
        fontSize: 13,
        color: '#8B8B93',
        fontFamily: 'Inter_400Regular',
        marginTop: 10,
    },

    // ── Grouped list ──
    listCard: {
        backgroundColor: '#1C1D21',
        borderRadius: 16,
        overflow: 'hidden',
    },
    row: {
        minHeight: 52,
        paddingHorizontal: 16,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    rowSeparator: {
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: '#26282D',
    },
    rowLabel: {
        fontSize: 15,
        color: '#F5F5F4',
        fontFamily: 'Inter_400Regular',
    },
    rowRight: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    rowValue: {
        fontSize: 15,
        color: '#A1A1AA',
        fontFamily: 'Inter_400Regular',
    },
    trialDatePickerContainer: {
        marginTop: 8,
        backgroundColor: '#1C1D21',
        borderRadius: 16,
        overflow: 'hidden',
    },

    // ── Actions ──
    actions: {
        gap: 4,
    },
    confirmButton: {
        height: 54,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#10B981',
    },
    buttonDisabled: {
        opacity: 0.6,
    },
    confirmText: {
        fontSize: 17,
        color: '#0A0A0A',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    cancelButton: {
        height: 44,
        alignItems: 'center',
        justifyContent: 'center',
    },
    cancelText: {
        fontSize: 15,
        color: '#A1A1AA',
        fontWeight: '500',
        fontFamily: 'Inter_500Medium',
    },

    // ── Pickers ──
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
