import * as Haptics from 'expo-haptics';
import { Calendar, Check, ChevronDown, RefreshCw } from 'lucide-react-native';
import React, { useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    FlatList,
    Modal,
    Pressable,
    StyleSheet,
    Text,
    View,
} from 'react-native';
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

const CYCLE_OPTIONS: { label: string; value: 'weekly' | 'biweekly' | 'monthly' }[] = [
    { label: 'Weekly', value: 'weekly' },
    { label: 'Bi-weekly', value: 'biweekly' },
    { label: 'Monthly', value: 'monthly' },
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
    const [cycle, setCycle] = useState<'weekly' | 'biweekly' | 'monthly'>(
        subscription?.suggestedCycle || 'monthly'
    );
    const [saving, setSaving] = useState(false);
    const [showDayPicker, setShowDayPicker] = useState(false);

    // Sync state when subscription changes
    React.useEffect(() => {
        if (subscription) {
            setBillingDay(subscription.estimatedBillingDay);
            setCycle(subscription.suggestedCycle);
        }
    }, [subscription]);

    const getOrdinal = (n: number) => {
        const s = ['th', 'st', 'nd', 'rd'];
        const v = n % 100;
        return n + (s[(v - 20) % 10] || s[v] || s[0]);
    };

    const handleConfirm = async () => {
        if (!subscription) return;

        setSaving(true);
        const success = await confirmSubscription(
            subscription.merchant,
            subscription.amount,
            subscription.category,
            billingDay,
            cycle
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
        <Modal
            visible={visible}
            transparent
            animationType="fade"
            onRequestClose={onDismiss}
        >
            <Pressable style={styles.overlay} onPress={onDismiss}>
                <View style={styles.card} onStartShouldSetResponder={() => true}>
                    {/* Header */}
                    <View style={styles.header}>
                        <RefreshCw size={20} color="#10B981" />
                        <Text style={styles.headerTitle}>Confirm Subscription</Text>
                    </View>

                    {/* Merchant & Amount */}
                    <View style={styles.summaryRow}>
                        <View>
                            <Text style={styles.merchantName}>{subscription.merchant}</Text>
                            <Text style={styles.merchantCategory}>{subscription.category}</Text>
                        </View>
                        <Text style={styles.amountText}>
                            {formatMoney(subscription.amount, currencyCode as CurrencyCode)}
                        </Text>
                    </View>

                    <View style={styles.detailRow}>
                        <Text style={styles.detailLabel}>
                            Seen {subscription.occurrences} times in 60 days
                        </Text>
                    </View>

                    <View style={styles.divider} />

                    {/* Billing Day */}
                    <View style={styles.field}>
                        <Text style={styles.fieldLabel}>Billing Day</Text>
                        <Pressable
                            style={styles.picker}
                            onPress={() => setShowDayPicker(true)}
                        >
                            <View style={styles.pickerContent}>
                                <Calendar size={16} color="#10B981" />
                                <Text style={styles.pickerText}>
                                    {getOrdinal(billingDay)} of each {cycle === 'monthly' ? 'month' : 'period'}
                                </Text>
                            </View>
                            <ChevronDown size={18} color="#666666" />
                        </Pressable>
                    </View>

                    {/* Cycle */}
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

                    {/* Actions */}
                    <View style={styles.actions}>
                        <Pressable style={styles.cancelButton} onPress={onDismiss}>
                            <Text style={styles.cancelText}>Not Now</Text>
                        </Pressable>
                        <Pressable
                            style={[styles.confirmButton, saving && styles.buttonDisabled]}
                            onPress={handleConfirm}
                            disabled={saving}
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

            {/* Day Picker Modal */}
            <Modal
                visible={showDayPicker}
                transparent
                animationType="fade"
                onRequestClose={() => setShowDayPicker(false)}
            >
                <Pressable
                    style={styles.overlay}
                    onPress={() => setShowDayPicker(false)}
                >
                    <View style={styles.dayPickerCard}>
                        <Text style={styles.dayPickerTitle}>Select Billing Day</Text>
                        <FlatList
                            data={Array.from({ length: 31 }, (_, i) => i + 1)}
                            keyExtractor={(item) => String(item)}
                            renderItem={({ item }) => (
                                <Pressable
                                    style={styles.dayOption}
                                    onPress={() => {
                                        setBillingDay(item);
                                        setShowDayPicker(false);
                                    }}
                                >
                                    <Text style={styles.dayOptionText}>
                                        {getOrdinal(item)}
                                    </Text>
                                    {billingDay === item && (
                                        <Check size={18} color="#10B981" />
                                    )}
                                </Pressable>
                            )}
                        />
                    </View>
                </Pressable>
            </Modal>
        </Modal>
    );
}

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'rgba(0, 0, 0, 0.8)',
    },
    card: {
        width: '88%',
        backgroundColor: '#0A0A0A',
        borderRadius: 20,
        padding: 24,
        borderWidth: 1,
        borderColor: '#1A1A1A',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginBottom: 20,
    },
    headerTitle: {
        fontSize: 18,
        color: '#FFFFFF',
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    summaryRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
    },
    merchantName: {
        fontSize: 16,
        color: '#FFFFFF',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    merchantCategory: {
        fontSize: 12,
        color: '#666666',
        fontFamily: 'Inter_400Regular',
        marginTop: 2,
    },
    amountText: {
        fontSize: 22,
        color: '#10B981',
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    detailRow: {
        marginBottom: 16,
    },
    detailLabel: {
        fontSize: 12,
        color: '#555555',
        fontFamily: 'Inter_400Regular',
    },
    divider: {
        height: 1,
        backgroundColor: '#1A1A1A',
        marginBottom: 20,
    },
    field: {
        marginBottom: 18,
    },
    fieldLabel: {
        fontSize: 13,
        color: '#888888',
        fontFamily: 'Inter_600SemiBold',
        marginBottom: 8,
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    picker: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#111111',
        borderRadius: 12,
        padding: 14,
        borderWidth: 1,
        borderColor: '#222222',
    },
    pickerContent: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    pickerText: {
        fontSize: 14,
        color: '#FFFFFF',
        fontFamily: 'Inter_400Regular',
    },
    cycleRow: {
        flexDirection: 'row',
        gap: 8,
    },
    cycleChip: {
        flex: 1,
        paddingVertical: 10,
        borderRadius: 10,
        alignItems: 'center',
        backgroundColor: '#111111',
        borderWidth: 1,
        borderColor: '#222222',
    },
    cycleChipActive: {
        backgroundColor: '#10B981',
        borderColor: '#10B981',
    },
    cycleChipText: {
        fontSize: 13,
        color: '#888888',
        fontFamily: 'Inter_600SemiBold',
    },
    cycleChipTextActive: {
        color: '#000000',
        fontWeight: '700',
    },
    actions: {
        flexDirection: 'row',
        gap: 12,
        marginTop: 8,
    },
    cancelButton: {
        flex: 1,
        paddingVertical: 14,
        borderRadius: 12,
        alignItems: 'center',
        backgroundColor: '#111111',
        borderWidth: 1,
        borderColor: '#222222',
    },
    cancelText: {
        fontSize: 14,
        color: '#888888',
        fontFamily: 'Inter_600SemiBold',
    },
    confirmButton: {
        flex: 1.5,
        paddingVertical: 14,
        borderRadius: 12,
        alignItems: 'center',
        backgroundColor: '#10B981',
    },
    buttonDisabled: {
        opacity: 0.7,
    },
    confirmText: {
        fontSize: 14,
        color: '#000000',
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    dayPickerCard: {
        width: '75%',
        maxHeight: '60%',
        backgroundColor: '#0A0A0A',
        borderRadius: 16,
        padding: 20,
        borderWidth: 1,
        borderColor: '#1A1A1A',
    },
    dayPickerTitle: {
        fontSize: 16,
        color: '#FFFFFF',
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
        marginBottom: 16,
        textAlign: 'center',
    },
    dayOption: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 12,
        paddingHorizontal: 16,
        borderBottomWidth: 1,
        borderBottomColor: '#111111',
    },
    dayOptionText: {
        fontSize: 15,
        color: '#FFFFFF',
        fontFamily: 'Inter_400Regular',
    },
});
