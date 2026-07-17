import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useRef, useState } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import Animated, {
    FadeIn,
    FadeOut,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const TUTORIAL_KEY = 'stash_dashboard_tutorial_v2';

/** Storage key marking the basics tutorial as seen for a user — the dashboard reads it to sequence the feature tour after the basics. */
export const dashboardTutorialSeenKey = (userId: string) => `${TUTORIAL_KEY}_${userId}`;
const AUTO_ADVANCE_MS = 5500; // ~5.5s — enough time to read each slide

const STEPS = [
    {
        icon: '💰',
        title: 'Safe to Spend',
        body: "The green number at the top is your daily spending allowance — what's left of your budget divided across the remaining days of the month. Stay under it and you'll hit your savings goal.",
    },
    {
        icon: '➕',
        title: 'The + Button',
        body: 'Tap the + button to log a transaction instantly. Hold it down to open your review queue — where you can swipe right to approve or left to edit imported transactions.',
    },
    {
        icon: '🤖',
        title: 'Chat with Atlas',
        body: "Atlas is your AI finance coach. Ask it anything — 'Can I afford a takeaway?', 'How am I doing this month?' — and get honest, personalised answers.",
    },
    {
        icon: '🔒',
        title: 'Pots',
        body: 'Pots let you lock money away for bills, goals, and savings. Whatever you put in a Pot is automatically deducted from your spendable balance.',
    },
    {
        icon: '🎯',
        title: "You're all set!",
        body: "That's the core of Stash AI. Explore the tabs below to manage goals, run budget simulations, and track your spending. Good luck!",
    },
];

interface DashboardTutorialProps {
    userId: string;
    /** Fires once when the tutorial is dismissed (finished or skipped) — lets the dashboard chain the feature tour after the basics. */
    onDone?: () => void;
}

export function DashboardTutorial({ userId, onDone }: DashboardTutorialProps) {
    const [visible, setVisible] = useState(false);
    const [step, setStep] = useState(0);
    const insets = useSafeAreaInsets();
    const autoTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

    useEffect(() => {
        AsyncStorage.getItem(`${TUTORIAL_KEY}_${userId}`).then((seen) => {
            if (!seen) setVisible(true);
        });
    }, [userId]);

    const resetAutoTimer = () => {
        if (autoTimerRef.current) clearInterval(autoTimerRef.current);
        if (!visible) return;
        autoTimerRef.current = setInterval(() => {
            setStep((s) => {
                if (s < STEPS.length - 1) return s + 1;
                // Last step reached — stop auto-advance
                if (autoTimerRef.current) clearInterval(autoTimerRef.current);
                return s;
            });
        }, AUTO_ADVANCE_MS);
    };

    // Start auto-advance when tutorial becomes visible
    useEffect(() => {
        if (visible) {
            resetAutoTimer();
        }
        return () => {
            if (autoTimerRef.current) clearInterval(autoTimerRef.current);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [visible]);

    // Reset timer whenever the step changes (manual nav resets the clock)
    useEffect(() => {
        if (visible) resetAutoTimer();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [step]);

    const dismiss = async () => {
        if (autoTimerRef.current) clearInterval(autoTimerRef.current);
        await AsyncStorage.setItem(`${TUTORIAL_KEY}_${userId}`, '1');
        setVisible(false);
        onDone?.();
    };

    const goNext = () => {
        if (step < STEPS.length - 1) {
            setStep((s) => s + 1);
        } else {
            dismiss();
        }
    };

    // Swipe gesture — left to advance, right to go back
    const panResponder = useRef(
        PanResponder.create({
            onStartShouldSetPanResponder: () => true,
            onMoveShouldSetPanResponder: (_, gs) => Math.abs(gs.dx) > 10,
            onPanResponderRelease: (_, gs) => {
                if (gs.dx < -40) {
                    // Swipe left → next
                    setStep((s) => {
                        if (s < STEPS.length - 1) return s + 1;
                        dismiss();
                        return s;
                    });
                } else if (gs.dx > 40) {
                    // Swipe right → back
                    setStep((s) => (s > 0 ? s - 1 : s));
                }
            },
        })
    ).current;

    if (!visible) return null;

    const current = STEPS[step];
    const isLast = step === STEPS.length - 1;

    return (
        <Animated.View entering={FadeIn} exiting={FadeOut} style={styles.overlay}>
            {/* Backdrop tap skips */}
            <Pressable style={() => StyleSheet.absoluteFill} /* no press-dim: this is a modal backdrop/scrim, dimming it on tap looks wrong */ onPress={dismiss}  accessibilityElementsHidden importantForAccessibility="no"/>

            <Animated.View
                style={[styles.card, { paddingBottom: insets.bottom + 24 }]}
                {...panResponder.panHandlers}
            >
                {/* Step dots */}
                <View style={styles.dots}>
                    {STEPS.map((_, i) => (
                        <Pressable
                            key={i}
                            onPress={() => setStep(i)}
                            accessibilityRole="button"
                            accessibilityLabel={`Go to step ${i + 1} of ${STEPS.length}`}
                            accessibilityState={{ selected: i === step }}
                        >
                            <View style={[styles.dot, i === step && styles.dotActive]} />
                        </Pressable>
                    ))}
                </View>

                {/* Swipe hint */}
                <Text style={styles.swipeHint}>Swipe to navigate</Text>

                {/* Content */}
                <Text style={styles.icon}>{current.icon}</Text>
                <Text style={styles.title}>{current.title}</Text>
                <Text style={styles.body}>{current.body}</Text>

                {/* Actions */}
                <View style={styles.actions}>
                    <Pressable onPress={dismiss} style={styles.skipBtn}>
                        <Text style={styles.skipText}>Skip</Text>
                    </Pressable>
                    <Pressable onPress={goNext} style={styles.nextBtn}>
                        <Text style={styles.nextText}>
                            {isLast ? 'Get Started' : 'Next'}
                        </Text>
                    </Pressable>
                </View>
            </Animated.View>
        </Animated.View>
    );
}

const styles = StyleSheet.create({
    overlay: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(0,0,0,0.72)',
        justifyContent: 'flex-end',
        zIndex: 999,
    },
    card: {
        backgroundColor: '#1F2937',
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
        paddingTop: 28,
        paddingHorizontal: 28,
        borderTopWidth: 1,
        borderColor: '#374151',
    },
    dots: {
        flexDirection: 'row',
        justifyContent: 'center',
        gap: 6,
        marginBottom: 8,
    },
    dot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: '#374151',
    },
    dotActive: {
        width: 20,
        backgroundColor: '#10B981',
    },
    swipeHint: {
        textAlign: 'center',
        fontSize: 11,
        color: '#4B5563',
        fontFamily: 'Inter_400Regular',
        marginBottom: 20,
    },
    icon: {
        fontSize: 44,
        textAlign: 'center',
        marginBottom: 16,
    },
    title: {
        fontSize: 22,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        textAlign: 'center',
        marginBottom: 12,
    },
    body: {
        fontSize: 15,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
        lineHeight: 23,
        marginBottom: 32,
    },
    actions: {
        flexDirection: 'row',
        gap: 12,
    },
    skipBtn: {
        flex: 1,
        paddingVertical: 16,
        borderRadius: 14,
        backgroundColor: '#111827',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#374151',
    },
    skipText: {
        color: '#6B7280',
        fontSize: 15,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    nextBtn: {
        flex: 2,
        paddingVertical: 16,
        borderRadius: 14,
        backgroundColor: '#10B981',
        alignItems: 'center',
    },
    nextText: {
        color: '#000000',
        fontSize: 15,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
});
