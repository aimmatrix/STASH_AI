import React, { useEffect, useRef } from 'react';
import { Animated, Dimensions, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { ScreenOverlay } from './ScreenOverlay';
import { Text } from './Text';
import { BilledSubscription } from '../lib/subscriptionBilling';

const { width } = Dimensions.get('window');

interface SubscriptionBilledModalProps {
    visible: boolean;
    billed: BilledSubscription[];
    totalDeducted: number;
    newBalance: number;
    currencySymbol: string;
    onDismiss: () => void;
}

export function SubscriptionBilledModal({
    visible,
    billed,
    totalDeducted,
    newBalance,
    currencySymbol,
    onDismiss,
}: SubscriptionBilledModalProps) {
    const fadeAnim = useRef(new Animated.Value(0)).current;
    const slideAnim = useRef(new Animated.Value(60)).current;

    useEffect(() => {
        if (visible) {
            Animated.parallel([
                Animated.timing(fadeAnim, {
                    toValue: 1,
                    duration: 350,
                    useNativeDriver: true,
                }),
                Animated.spring(slideAnim, {
                    toValue: 0,
                    damping: 16,
                    stiffness: 110,
                    useNativeDriver: true,
                }),
            ]).start();
        } else {
            Animated.timing(fadeAnim, {
                toValue: 0,
                duration: 200,
                useNativeDriver: true,
            }).start(() => {
                slideAnim.setValue(60);
            });
        }
    }, [visible, fadeAnim, slideAnim]);

    if (!visible && billed.length === 0) return null;

    const plural = billed.length > 1;

    return (
        // In-tree overlay, not a native Modal — see components/ScreenOverlay.tsx (dashboard freeze class).
        <ScreenOverlay
            visible={visible}
            animationType="none"
            onRequestClose={onDismiss}
        >
            <Animated.View style={[styles.overlay, { opacity: fadeAnim }]}>
                <Pressable style={() => StyleSheet.absoluteFill} /* no press-dim: this is a modal backdrop/scrim, dimming it on tap looks wrong */ onPress={onDismiss} />

                <Animated.View
                    style={[styles.card, { transform: [{ translateY: slideAnim }] }]}
                >
                    {/* Icon */}
                    <View style={styles.iconWrap}>
                        <Text style={styles.icon}>🔁</Text>
                    </View>

                    {/* Title */}
                    <Text style={styles.title}>
                        {plural ? 'Subscriptions Billed' : 'Subscription Billed'}
                    </Text>
                    <Text style={styles.subtitle}>
                        {plural
                            ? `${billed.length} subscriptions were automatically deducted from your balance today.`
                            : `${billed[0]?.merchant} was automatically deducted from your balance today.`}
                    </Text>

                    {/* Subscription list */}
                    <ScrollView
                        style={styles.listScroll}
                        showsVerticalScrollIndicator={false}
                        scrollEnabled={billed.length > 3}
                    >
                        {billed.map((sub) => (
                            <View key={sub.id} style={styles.row}>
                                <Text style={styles.rowMerchant}>{sub.merchant}</Text>
                                <Text style={styles.rowAmount}>
                                    -{currencySymbol}{sub.amount.toFixed(2)}
                                </Text>
                            </View>
                        ))}
                    </ScrollView>

                    {/* Divider */}
                    <View style={styles.divider} />

                    {/* Summary */}
                    <View style={styles.summaryRow}>
                        <View style={styles.summaryItem}>
                            <Text style={styles.summaryLabel}>Total deducted</Text>
                            <Text style={[styles.summaryValue, styles.deductedValue]}>
                                -{currencySymbol}{totalDeducted.toFixed(2)}
                            </Text>
                        </View>
                        <View style={styles.summaryDivider} />
                        <View style={styles.summaryItem}>
                            <Text style={styles.summaryLabel}>New balance</Text>
                            <Text style={[styles.summaryValue, styles.balanceValue]}>
                                {currencySymbol}{newBalance.toFixed(2)}
                            </Text>
                        </View>
                    </View>

                    {/* Atlas hint */}
                    <View style={styles.hintBox}>
                        <Text style={styles.hintLabel}>Atlas</Text>
                        <Text style={styles.hintText}>
                            Your safe-to-spend has been updated to reflect {plural ? 'these deductions' : 'this deduction'}. Check your budget if you need to adjust spending for the rest of the day.
                        </Text>
                    </View>

                    {/* Dismiss */}
                    <Pressable style={styles.dismissBtn} onPress={onDismiss}>
                        <Text style={styles.dismissText}>Got it</Text>
                    </Pressable>
                </Animated.View>
            </Animated.View>
        </ScreenOverlay>
    );
}

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'rgba(0,0,0,0.85)',
        paddingHorizontal: 24,
    },
    card: {
        width: width - 48,
        backgroundColor: '#0A0A0A',
        borderRadius: 24,
        padding: 28,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#EF444430',
        shadowColor: '#EF4444',
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.12,
        shadowRadius: 30,
        elevation: 10,
    },
    iconWrap: {
        width: 64,
        height: 64,
        borderRadius: 32,
        backgroundColor: '#EF444415',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 16,
        borderWidth: 1,
        borderColor: '#EF444430',
    },
    icon: {
        fontSize: 28,
    },
    title: {
        fontSize: 20,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        textAlign: 'center',
        marginBottom: 8,
    },
    subtitle: {
        fontSize: 14,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
        lineHeight: 20,
        marginBottom: 20,
    },
    listScroll: {
        width: '100%',
        maxHeight: 140,
        marginBottom: 4,
    },
    row: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 10,
        paddingHorizontal: 12,
        backgroundColor: '#111827',
        borderRadius: 10,
        marginBottom: 6,
        borderWidth: 1,
        borderColor: '#1F2937',
    },
    rowMerchant: {
        fontSize: 15,
        fontWeight: '600',
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
    },
    rowAmount: {
        fontSize: 15,
        fontWeight: '700',
        color: '#EF4444',
        fontFamily: 'Inter_700Bold',
    },
    divider: {
        width: '100%',
        height: 1,
        backgroundColor: '#1F2937',
        marginVertical: 16,
    },
    summaryRow: {
        flexDirection: 'row',
        width: '100%',
        justifyContent: 'space-around',
        marginBottom: 16,
    },
    summaryItem: {
        alignItems: 'center',
        flex: 1,
    },
    summaryDivider: {
        width: 1,
        backgroundColor: '#1F2937',
        marginVertical: 4,
    },
    summaryLabel: {
        fontSize: 11,
        color: '#6B7280',
        fontFamily: 'Inter_400Regular',
        textTransform: 'uppercase',
        letterSpacing: 0.8,
        marginBottom: 4,
    },
    summaryValue: {
        fontSize: 20,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    deductedValue: {
        color: '#EF4444',
    },
    balanceValue: {
        color: '#10B981',
    },
    hintBox: {
        backgroundColor: '#0F1F17',
        borderRadius: 14,
        padding: 14,
        width: '100%',
        marginBottom: 20,
        borderWidth: 1,
        borderColor: '#10B98130',
    },
    hintLabel: {
        fontSize: 10,
        color: '#10B981',
        textTransform: 'uppercase',
        letterSpacing: 1.5,
        fontFamily: 'Inter_600SemiBold',
        marginBottom: 5,
    },
    hintText: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        lineHeight: 19,
    },
    dismissBtn: {
        backgroundColor: '#EF4444',
        borderRadius: 14,
        paddingVertical: 14,
        width: '100%',
        alignItems: 'center',
    },
    dismissText: {
        fontSize: 16,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
});
