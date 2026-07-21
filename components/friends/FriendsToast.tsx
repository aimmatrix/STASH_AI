/**
 * components/friends/FriendsToast.tsx
 *
 * The single-slot confirmation toast the Friends redesign uses ("Request sent
 * to Ava", "Removed Jordan"). Screen-local: mounted as a sibling inside the
 * Friends screen root, not in app/_layout.tsx, because nothing outside this
 * surface emits these messages.
 *
 * Modelled on components/SubscriptionToast.tsx (prop-driven, RN Animated) but
 * bottom-anchored per the design. `bottom: 30` clears the tab bar without
 * measuring it — the tab bar is laid out in flow (not absolute), which is why
 * every other floating element in app/(tabs)/ uses the same trick.
 */

import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Check } from 'lucide-react-native';
import { Text } from '../Text';
import { F, MOTION, RADIUS } from './friendsTokens';

export function FriendsToast({
    message,
    onDismiss,
}: {
    /** Null hides the toast. A new message replaces the current one and restarts the timer. */
    message: string | null;
    onDismiss: () => void;
}) {
    const anim = useRef(new Animated.Value(0)).current;
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        if (!message) return;

        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
        // Announce for screen readers — the toast is the only confirmation that
        // an accept/remove actually landed.
        AccessibilityInfo.announceForAccessibility?.(message);

        anim.setValue(0);
        Animated.timing(anim, {
            toValue: 1,
            duration: 260,
            useNativeDriver: true,
        }).start();

        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => {
            Animated.timing(anim, {
                toValue: 0,
                duration: 200,
                useNativeDriver: true,
            }).start(({ finished }) => {
                if (finished) onDismiss();
            });
        }, MOTION.toastDuration);

        return () => {
            if (timer.current) clearTimeout(timer.current);
        };
    }, [message, anim, onDismiss]);

    if (!message) return null;

    return (
        <Animated.View
            pointerEvents="none"
            style={[
                styles.wrap,
                {
                    opacity: anim,
                    transform: [
                        {
                            translateY: anim.interpolate({
                                inputRange: [0, 1],
                                outputRange: [20, 0],
                            }),
                        },
                        {
                            scale: anim.interpolate({
                                inputRange: [0, 1],
                                outputRange: [0.96, 1],
                            }),
                        },
                    ],
                },
            ]}
            accessibilityLiveRegion="polite"
        >
            <View style={styles.icon}>
                <Check size={16} color={F.accent} strokeWidth={2.6} />
            </View>
            {/* The message is assembled from a translated template plus a name,
                so it is already localised by the time it lands here. */}
            <Text style={styles.text} translate={false} numberOfLines={2}>
                {message}
            </Text>
        </Animated.View>
    );
}

const styles = StyleSheet.create({
    wrap: {
        position: 'absolute',
        left: 16,
        right: 16,
        bottom: 30,
        zIndex: 9999,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 11,
        paddingVertical: 14,
        paddingHorizontal: 16,
        borderRadius: RADIUS.card,
        backgroundColor: F.surfaceToast,
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 16 },
        shadowOpacity: 0.5,
        shadowRadius: 24,
        elevation: 12,
    },
    icon: {
        width: 26,
        height: 26,
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(16,185,129,0.16)',
        flexShrink: 0,
    },
    text: {
        flex: 1,
        color: F.textPrimary,
        fontFamily: 'Inter_500Medium',
        fontSize: 14,
    },
});
