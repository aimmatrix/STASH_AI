import * as Haptics from 'expo-haptics';
import LottieView from 'lottie-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { Dimensions, Modal, StyleSheet, View } from 'react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withSequence,
    withSpring,
    withTiming
} from 'react-native-reanimated';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';

const { width, height } = Dimensions.get('window');

interface BadgePayload {
    name: string;
    description: string;
    icon?: string;
}

export const NewBadgeModal = () => {
    const { user } = useAuth();
    const userId = user?.id;
    const [visible, setVisible] = useState(false);
    const [newBadge, setNewBadge] = useState<BadgePayload | null>(null);
    const animationRef = useRef<LottieView>(null);

    // Animation values
    const translateY = useSharedValue(height);
    const scale = useSharedValue(0.5);
    const opacity = useSharedValue(0);

    useEffect(() => {
        if (!userId) return;

        const channel = supabase
            .channel(`user_badges:${userId}`)
            .on(
                'postgres_changes',
                {
                    event: 'INSERT',
                    schema: 'public',
                    table: 'user_badges',
                    filter: `user_id=eq.${userId}`,
                },
                async (payload) => {
                    if (__DEV__) console.log('New badge earned!', payload);

                    // Fetch badge details
                    const { data: badgeData, error } = await supabase
                        .from('badges')
                        .select('*')
                        .eq('id', payload.new.badge_id)
                        .single();

                    if (badgeData && !error) {
                        setNewBadge({
                            name: badgeData.name,
                            description: badgeData.description,
                            icon: badgeData.icon_url || '🏆',
                        });
                        setVisible(true);
                        playSuccessSequence();
                    }
                }
            )
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
        // playSuccessSequence is stable (defined below, no external deps);
        // keying on the primitive userId avoids resubscribing on every `user`
        // object identity change.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [userId]);

    const playSuccessSequence = async () => {
        // 1. Haptic Feedback
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

        // 2. Play Lottie
        if (animationRef.current) {
            animationRef.current.play();
        }

        // 3. Slide Up Animation
        opacity.value = withTiming(1, { duration: 300 });
        translateY.value = withSpring(0, { damping: 12, stiffness: 90 });
        scale.value = withSequence(
            withTiming(1.2, { duration: 200 }),
            withSpring(1, { damping: 10 })
        );

        // 4. Additional Haptic
        setTimeout(() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
        }, 400);
    };

    const handleClose = () => {
        translateY.value = withTiming(height, { duration: 300 });
        opacity.value = withTiming(0, { duration: 200 }, () => {
            // Reset state after animation completes
            // However, since state update is async, we might need runOnJS
            // But simply closing modal via state is fine after delay
        });

        setTimeout(() => {
            setVisible(false);
            setNewBadge(null);
        }, 300);
    };

    const animatedStyle = useAnimatedStyle(() => {
        return {
            opacity: opacity.value,
            transform: [
                { translateY: translateY.value },
                { scale: scale.value }
            ],
        };
    });

    if (!visible || !newBadge) return null;

    return (
        <Modal
            transparent
            visible={visible}
            animationType="none"
            onRequestClose={handleClose}
        >
            <View style={styles.overlay}>

                {/* Confetti Background */}
                <LottieView
                    ref={animationRef}
                    source={require('../../assets/animations/confetti.json')}
                    style={styles.lottie}
                    loop={false}
                    resizeMode="cover"
                />

                <Animated.View style={[styles.card, animatedStyle]}>
                    <View style={styles.glowContainer}>
                        <View style={styles.iconCircle}>
                            <Text style={styles.iconEmoji}>{newBadge.icon || '🏆'}</Text>
                        </View>
                    </View>

                    <Text style={styles.title}>New Badge Unlocked!</Text>
                    <Text style={styles.badgeName}>{newBadge.name}</Text>
                    <Text style={styles.description}>{newBadge.description}</Text>

                    <Pressable style={styles.button} onPress={handleClose}>
                        <Text style={styles.buttonText}>Awesome!</Text>
                    </Pressable>
                </Animated.View>

            </View>
        </Modal>
    );
};

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.8)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    lottie: {
        position: 'absolute',
        width: width,
        height: height,
        zIndex: 1,
        pointerEvents: 'none',
    },
    card: {
        width: width * 0.85,
        backgroundColor: '#1F2937',
        borderRadius: 32,
        padding: 32,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#333333',
        zIndex: 2,
        shadowColor: '#10B981',
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.5,
        shadowRadius: 20,
        elevation: 10,
    },
    glowContainer: {
        marginBottom: 24,
        shadowColor: '#10B981',
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.8,
        shadowRadius: 30,
        elevation: 20,
    },
    iconCircle: {
        width: 120,
        height: 120,
        borderRadius: 60,
        backgroundColor: '#10B981',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 4,
        borderColor: '#059669',
    },
    iconEmoji: {
        fontSize: 52,
    },
    title: {
        fontSize: 24,
        fontWeight: '800', // Heavy bold
        color: '#10B981',
        marginBottom: 8,
        fontFamily: 'Inter_800ExtraBold',
        textTransform: 'uppercase',
        letterSpacing: 1,
    },
    badgeName: {
        fontSize: 28,
        fontWeight: 'bold',
        color: '#FFFFFF',
        marginBottom: 12,
        textAlign: 'center',
        fontFamily: 'Inter_700Bold',
    },
    description: {
        fontSize: 16,
        color: '#A3A3A3',
        textAlign: 'center',
        marginBottom: 32,
        fontFamily: 'Inter_400Regular',
        lineHeight: 24,
    },
    button: {
        backgroundColor: '#10B981',
        paddingVertical: 16,
        paddingHorizontal: 48,
        borderRadius: 16,
        width: '100%',
        alignItems: 'center',
    },
    buttonText: {
        color: '#000000',
        fontSize: 18,
        fontWeight: 'bold',
        fontFamily: 'Inter_700Bold',
    },
});
