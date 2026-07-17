import * as Haptics from 'expo-haptics';
import { Bell, X } from 'lucide-react-native';
import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';

interface SubscriptionToastProps {
    visible: boolean;
    merchantName: string;
    onTap: () => void;
    onDismiss: () => void;
}

export function SubscriptionToast({
    visible,
    merchantName,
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

    if (!visible) return null;

    return (
        <Animated.View
            style={[
                styles.container,
                {
                    transform: [{ translateY: slideAnim }],
                    opacity: opacityAnim,
                },
            ]}
        >
            <Pressable style={styles.content} onPress={onTap}>
                <View style={styles.iconContainer}>
                    <Bell size={18} color="#10B981" />
                </View>
                <View style={styles.textContainer}>
                    <Text style={styles.title}>New Subscription Detected?</Text>
                    <Text style={styles.message} numberOfLines={2}>
                        We noticed a recurring payment for{' '}
                        <Text style={styles.merchant}>{merchantName}</Text>.
                        {'\n'}Add to your Subscriptions tab?
                    </Text>
                </View>
                <Pressable style={styles.closeButton} onPress={handleDismiss} hitSlop={12}>
                    <X size={16} color="#666666" />
                </Pressable>
            </Pressable>
        </Animated.View>
    );
}

const styles = StyleSheet.create({
    container: {
        position: 'absolute',
        top: 60,
        left: 16,
        right: 16,
        zIndex: 9999,
    },
    content: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#0A0A0A',
        borderRadius: 16,
        padding: 14,
        gap: 12,
        borderWidth: 1,
        borderColor: '#10B98130',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 12,
        elevation: 8,
    },
    iconContainer: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: '#10B98115',
        alignItems: 'center',
        justifyContent: 'center',
    },
    textContainer: {
        flex: 1,
    },
    title: {
        fontSize: 13,
        color: '#FFFFFF',
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
        marginBottom: 2,
    },
    message: {
        fontSize: 12,
        color: '#888888',
        fontFamily: 'Inter_400Regular',
        lineHeight: 16,
    },
    merchant: {
        color: '#10B981',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    closeButton: {
        padding: 4,
    },
});
