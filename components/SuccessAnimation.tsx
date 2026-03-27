import * as Haptics from 'expo-haptics';
import { Shield } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

interface SuccessAnimationProps {
    onFinish: () => void;
}

const MESSAGES = [
    'Securing your Vault... 🔒',
    'Calculating your Weekly Allowance... 📊',
    'Stash AI is ready. ✨',
];

const MESSAGE_DURATION = 1500; // Time per message
const FADE_DURATION = 800; // Slower fade out for premium feel

export function SuccessAnimation({ onFinish }: SuccessAnimationProps) {
    const [messageIndex, setMessageIndex] = useState(0);

    // Animations
    const mainOpacity = useRef(new Animated.Value(1)).current; // For global fade out
    const shieldScale = useRef(new Animated.Value(0.8)).current;
    const shieldOpacity = useRef(new Animated.Value(0)).current;

    // Text opacity needs to be separate to fade in/out independent of main container
    const textOpacity = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        // Start Sequence
        startAnimation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const startAnimation = () => {
        // Phase 1: Fade in Shield and Pulse
        Animated.parallel([
            Animated.timing(shieldOpacity, {
                toValue: 1,
                duration: 600,
                useNativeDriver: true,
            }),
            Animated.spring(shieldScale, {
                toValue: 1,
                friction: 6,
                useNativeDriver: true,
            }),
        ]).start();

        // Start Pulsing (Infinite loop)
        Animated.loop(
            Animated.sequence([
                Animated.timing(shieldScale, { toValue: 1.1, duration: 1000, useNativeDriver: true }),
                Animated.timing(shieldScale, { toValue: 1, duration: 1000, useNativeDriver: true }),
            ])
        ).start();

        // Phase 2: Cycle Messages
        cycleMessages(0);
    };

    const cycleMessages = (index: number) => {
        if (index >= MESSAGES.length) {
            // Phase 3: Finish (Fade Out)
            setTimeout(() => {
                Animated.timing(mainOpacity, {
                    toValue: 0,
                    duration: FADE_DURATION,
                    useNativeDriver: true,
                }).start(() => {
                    onFinish();
                });
            }, 500); // Small pause after last message before fading
            return;
        }

        setMessageIndex(index);

        // Haptic for each step
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

        // Fade Text In -> Wait -> Fade Out
        Animated.sequence([
            Animated.timing(textOpacity, {
                toValue: 1,
                duration: 400,
                useNativeDriver: true,
            }),
            Animated.delay(MESSAGE_DURATION),
            Animated.timing(textOpacity, {
                toValue: 0,
                duration: 400,
                useNativeDriver: true,
            }),
        ]).start(() => {
            cycleMessages(index + 1);
        });
    };

    return (
        <Animated.View style={[styles.container, { opacity: mainOpacity }]}>
            <Animated.View style={[styles.content, { opacity: shieldOpacity }]}>
                {/* Visual Anchor: Pulsing Shield */}
                <Animated.View style={{ transform: [{ scale: shieldScale }] }}>
                    <Shield size={64} color="#10B981" fill="#10B98120" strokeWidth={1.5} />
                </Animated.View>

                {/* Status Text */}
                <View style={styles.textContainer}>
                    <Animated.Text style={[styles.text, { opacity: textOpacity }]}>
                        {MESSAGES[messageIndex]}
                    </Animated.Text>
                </View>
            </Animated.View>
        </Animated.View>
    );
}

const styles = StyleSheet.create({
    container: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: '#111827',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 999,
    },
    content: {
        alignItems: 'center',
        justifyContent: 'center',
        gap: 32,
    },
    textContainer: {
        height: 60, // Fixed height to prevent layout jump
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 20,
    },
    text: {
        fontSize: 18,
        color: '#FFFFFF',
        fontWeight: '500',
        textAlign: 'center',
        fontFamily: 'Inter_500Medium',
        letterSpacing: 0.5,
    },
});
