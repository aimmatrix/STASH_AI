import LottieView from 'lottie-react-native';
import React, { useEffect, useRef, useState } from 'react';
import {
    Animated,
    Dimensions,
    Modal,
    Pressable,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { maybeRequestReview } from '../lib/reviewPrompt';

const { width } = Dimensions.get('window');

interface PaydaySuccessModalProps {
    visible: boolean;
    amount: number;
    currencySymbol: string;
    aiMessage?: string;
    onDismiss: () => void;
}

export function PaydaySuccessModal({
    visible,
    amount,
    currencySymbol,
    aiMessage,
    onDismiss,
}: PaydaySuccessModalProps) {
    const fadeAnim = useRef(new Animated.Value(0)).current;
    const slideAnim = useRef(new Animated.Value(50)).current;
    const lottieRef = useRef<LottieView>(null);
    const [, setShowContent] = useState(false);

    // Wrap onDismiss so we can ask for an App Store review on the way out.
    // maybeRequestReview gates internally (first_payday only fires once,
    // 90-day cooldown, no recent error, etc.) — safe to call every time.
    const handleDismiss = () => {
        onDismiss();
        setTimeout(() => {
            maybeRequestReview('first_payday').catch(() => {});
        }, 600);
    };

    useEffect(() => {
        if (visible) {
            setShowContent(true);
            // Stagger the entrance
            Animated.parallel([
                Animated.timing(fadeAnim, {
                    toValue: 1,
                    duration: 400,
                    useNativeDriver: true,
                }),
                Animated.spring(slideAnim, {
                    toValue: 0,
                    damping: 15,
                    stiffness: 100,
                    useNativeDriver: true,
                }),
            ]).start(() => {
                lottieRef.current?.play();
            });
        } else {
            Animated.timing(fadeAnim, {
                toValue: 0,
                duration: 200,
                useNativeDriver: true,
            }).start(() => {
                setShowContent(false);
                slideAnim.setValue(50);
            });
        }
    }, [visible, fadeAnim, slideAnim]);

    const formattedAmount = amount.toLocaleString('en-US', {
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
    });

    return (
        <Modal
            visible={visible}
            transparent
            animationType="none"
            onRequestClose={handleDismiss}
        >
            <Animated.View style={[styles.overlay, { opacity: fadeAnim }]}>
                <Pressable style={styles.backdrop} onPress={handleDismiss} />
                <Animated.View
                    style={[
                        styles.card,
                        {
                            opacity: fadeAnim,
                            transform: [{ translateY: slideAnim }],
                        },
                    ]}
                >
                    {/* Lottie Animation */}
                    <View style={styles.animationContainer}>
                        <LottieView
                            ref={lottieRef}
                            source={require('../assets/animations/payday-success.json')}
                            style={styles.lottie}
                            loop={false}
                            autoPlay={false}
                        />
                    </View>

                    {/* Header */}
                    <Text style={styles.title}>Income Detected! 🎉</Text>

                    {/* Amount */}
                    <View style={styles.amountContainer}>
                        <Text style={styles.amountText}>
                            {currencySymbol}{formattedAmount}
                        </Text>
                        <Text style={styles.amountSubtext}>
                            has been added to your Safe-to-Spend
                        </Text>
                    </View>

                    {/* Divider */}
                    <View style={styles.divider} />

                    {/* AI Message */}
                    {aiMessage && (
                        <View style={styles.aiContainer}>
                            <Text style={styles.aiLabel}>AI Whisper</Text>
                            <Text style={styles.aiMessage}>{aiMessage}</Text>
                        </View>
                    )}

                    {/* Dismiss Button */}
                    <Pressable style={styles.dismissButton} onPress={handleDismiss}>
                        <Text style={styles.dismissText}>Let&apos;s Go</Text>
                    </Pressable>
                </Animated.View>
            </Animated.View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'rgba(0, 0, 0, 0.85)',
    },
    backdrop: {
        ...StyleSheet.absoluteFillObject,
    },
    card: {
        width: width - 48,
        backgroundColor: '#0A0A0A',
        borderRadius: 24,
        padding: 32,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#10B98130',
        shadowColor: '#10B981',
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.15,
        shadowRadius: 30,
        elevation: 10,
    },
    animationContainer: {
        width: 140,
        height: 140,
        marginBottom: 16,
    },
    lottie: {
        width: '100%',
        height: '100%',
    },
    title: {
        fontSize: 22,
        color: '#FFFFFF',
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
        marginBottom: 12,
        textAlign: 'center',
    },
    amountContainer: {
        alignItems: 'center',
        marginBottom: 20,
    },
    amountText: {
        fontSize: 36,
        color: '#10B981',
        fontWeight: '800',
        fontFamily: 'Inter_700Bold',
        letterSpacing: -1,
    },
    amountSubtext: {
        fontSize: 14,
        color: '#888888',
        fontFamily: 'Inter_400Regular',
        marginTop: 4,
        textAlign: 'center',
    },
    divider: {
        width: '80%',
        height: 1,
        backgroundColor: '#1A1A1A',
        marginBottom: 20,
    },
    aiContainer: {
        backgroundColor: '#111111',
        borderRadius: 16,
        padding: 16,
        width: '100%',
        marginBottom: 24,
        borderWidth: 1,
        borderColor: '#1A1A1A',
    },
    aiLabel: {
        fontSize: 10,
        color: '#10B981',
        textTransform: 'uppercase',
        letterSpacing: 1.5,
        fontFamily: 'Inter_600SemiBold',
        marginBottom: 6,
    },
    aiMessage: {
        fontSize: 14,
        color: '#CCCCCC',
        fontFamily: 'Inter_400Regular',
        lineHeight: 20,
    },
    dismissButton: {
        backgroundColor: '#10B981',
        borderRadius: 16,
        paddingVertical: 14,
        paddingHorizontal: 48,
        width: '100%',
        alignItems: 'center',
    },
    dismissText: {
        fontSize: 16,
        color: '#000000',
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
});
