import * as Haptics from 'expo-haptics';
import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, PanResponder, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import { tf, TOAST_TITLE_BY_CYCLE } from '../lib/subscriptionPopup';
import type { DetectedSubscription } from '../lib/subscriptionDetector';

interface SubscriptionToastProps {
    visible: boolean;
    merchantName: string;
    amount: number;
    cycle: DetectedSubscription['suggestedCycle'];
    currencyCode: string;
    onTap: () => void;
    onDismiss: () => void;
}

export function SubscriptionToast({
    visible,
    merchantName,
    amount,
    cycle,
    currencyCode,
    onTap,
    onDismiss,
}: SubscriptionToastProps) {
    const slideAnim = useRef(new Animated.Value(-120)).current;
    const opacityAnim = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        if (visible) {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

            Animated.parallel([
                Animated.spring(slideAnim, {
                    toValue: 0,
                    damping: 15,
                    stiffness: 120,
                    useNativeDriver: true,
                }),
                Animated.timing(opacityAnim, {
                    toValue: 1,
                    duration: 300,
                    useNativeDriver: true,
                }),
            ]).start();

            // Auto-dismiss after 8 seconds
            const timer = setTimeout(() => {
                handleDismiss();
            }, 8000);

            return () => clearTimeout(timer);
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [visible]);

    const handleDismiss = () => {
        Animated.parallel([
            Animated.timing(slideAnim, {
                toValue: -120,
                duration: 250,
                useNativeDriver: true,
            }),
            Animated.timing(opacityAnim, {
                toValue: 0,
                duration: 200,
                useNativeDriver: true,
            }),
        ]).start(() => {
            onDismiss();
        });
    };

    // Swipe up to dismiss. Only claims the gesture once the finger has clearly
    // moved up, so a plain tap still reaches the card's Pressable.
    const dismissRef = useRef(handleDismiss);
    dismissRef.current = handleDismiss;
    const panResponder = useMemo(
        () =>
            PanResponder.create({
                onMoveShouldSetPanResponder: (_e, g) => g.dy < -8 && Math.abs(g.dy) > Math.abs(g.dx),
                onPanResponderRelease: (_e, g) => {
                    if (g.dy < -20 || g.vy < -0.5) dismissRef.current();
                },
            }),
        [],
    );

    if (!visible) return null;

    const title = tf(TOAST_TITLE_BY_CYCLE[cycle] ?? TOAST_TITLE_BY_CYCLE.monthly, {
        '{merchant}': merchantName,
        '{amount}': formatMoney(amount, currencyCode as CurrencyCode),
    });
    const initial = merchantName.trim().charAt(0).toUpperCase() || '?';

    return (
        <Animated.View
            style={[
                styles.container,
                {
                    transform: [{ translateY: slideAnim }],
                    opacity: opacityAnim,
                },
            ]}
            {...panResponder.panHandlers}
        >
            <Pressable
                style={styles.card}
                onPress={onTap}
                accessibilityRole="button"
                accessibilityLabel={tf('Review {merchant} subscription', { '{merchant}': merchantName })}
            >
                <View style={styles.tile}>
                    <Text style={styles.tileLetter} translate={false}>{initial}</Text>
                </View>
                <View style={styles.textContainer}>
                    <Text style={styles.title} numberOfLines={1} translate={false}>{title}</Text>
                    <Text style={styles.subtitle}>Looks like a subscription</Text>
                </View>
                <View style={styles.pill}>
                    <Text style={styles.pillText}>Review</Text>
                </View>
            </Pressable>
        </Animated.View>
    );
}

const styles = StyleSheet.create({
    container: {
        position: 'absolute',
        top: 56,
        left: 12,
        right: 12,
        zIndex: 9999,
    },
    card: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#1C1D21',
        borderWidth: 1,
        borderColor: '#2A2C31',
        borderRadius: 18,
        padding: 12,
        paddingRight: 14,
        gap: 12,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.35,
        shadowRadius: 16,
        elevation: 8,
    },
    tile: {
        width: 40,
        height: 40,
        borderRadius: 12,
        backgroundColor: '#26282D',
        alignItems: 'center',
        justifyContent: 'center',
    },
    tileLetter: {
        fontSize: 18,
        color: '#FFFFFF',
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    textContainer: {
        flex: 1,
        gap: 2,
    },
    title: {
        fontSize: 15,
        color: '#F5F5F4',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    subtitle: {
        fontSize: 13,
        color: '#A1A1AA',
        fontFamily: 'Inter_400Regular',
    },
    pill: {
        backgroundColor: '#10B981',
        paddingVertical: 8,
        paddingHorizontal: 14,
        borderRadius: 999,
    },
    pillText: {
        fontSize: 14,
        color: '#0A0A0A',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
});
