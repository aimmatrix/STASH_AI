/**
 * components/SwipeToReply.tsx
 *
 * WhatsApp / Snap-style swipe-to-reply wrapper.
 *
 * Wraps a chat bubble in a horizontal pan gesture. Once the user drags past
 * `threshold` (defaults to 60px) in the active direction, a haptic fires and
 * `onReply()` is called on release. The bubble then springs back to rest.
 *
 *  - Direction "right": for messages on the left side of the chat (other
 *    members + AI). User swipes right → reply.
 *  - Direction "left":  for the user's own messages (right side). They swipe
 *    left → reply, mirroring the gesture so it always pulls away from the
 *    bubble's anchor edge.
 *
 * Vertical FlatList scrolling is preserved via `failOffsetY` — the pan only
 * activates when the motion is clearly horizontal.
 *
 * A small reply icon fades in behind the bubble as the gesture progresses.
 */
import * as Haptics from 'expo-haptics';
import { CornerUpLeft } from 'lucide-react-native';
import { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
    interpolate,
    runOnJS,
    useAnimatedStyle,
    useSharedValue,
    withSpring,
    Extrapolation,
} from 'react-native-reanimated';

export type SwipeDirection = 'left' | 'right';

interface SwipeToReplyProps {
    children: ReactNode;
    onReply: () => void;
    direction?: SwipeDirection;
    threshold?: number;
    /** Disable the gesture entirely (e.g. while sending). */
    enabled?: boolean;
}

const DEFAULT_THRESHOLD = 60;
const MAX_TRAVEL = 100;

function triggerHaptic() {
    // Light tap when we cross the threshold — same call style used elsewhere
    // in the app. Wrapped so a failure (Haptics unavailable on Android dev)
    // never crashes the gesture worker thread.
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
}

export function SwipeToReply({
    children,
    onReply,
    direction = 'right',
    threshold = DEFAULT_THRESHOLD,
    enabled = true,
}: SwipeToReplyProps) {
    const translateX = useSharedValue(0);
    const past = useSharedValue(false);

    const pan = Gesture.Pan()
        .enabled(enabled)
        // Vertical scroll must win: failOffsetY's 10px threshold is tighter
        // than activeOffsetX's 16px, so a slightly-diagonal vertical swipe
        // fails the pan before it can activate horizontally. Activation is
        // one-directional (only the reply direction), and failOffsetX bails
        // immediately on motion the wrong way so it never fights the
        // FlatList's vertical scroll.
        .activeOffsetX(direction === 'right' ? 16 : -16)
        .failOffsetX(direction === 'right' ? -12 : 12)
        .failOffsetY([-10, 10])
        .onUpdate((e) => {
            const dx = e.translationX;
            const clamped =
                direction === 'right'
                    ? Math.max(0, Math.min(dx, MAX_TRAVEL))
                    : Math.min(0, Math.max(dx, -MAX_TRAVEL));
            translateX.value = clamped;
            const crossed =
                direction === 'right' ? clamped >= threshold : clamped <= -threshold;
            if (crossed && !past.value) {
                past.value = true;
                runOnJS(triggerHaptic)();
            } else if (!crossed && past.value) {
                past.value = false;
            }
        })
        .onEnd(() => {
            const crossed =
                direction === 'right'
                    ? translateX.value >= threshold
                    : translateX.value <= -threshold;
            if (crossed) runOnJS(onReply)();
            translateX.value = withSpring(0, { damping: 18, stiffness: 220 });
            past.value = false;
        });

    const bubbleStyle = useAnimatedStyle(() => ({
        transform: [{ translateX: translateX.value }],
    }));

    const iconStyle = useAnimatedStyle(() => {
        const abs = Math.abs(translateX.value);
        return {
            opacity: interpolate(abs, [0, threshold], [0, 1], Extrapolation.CLAMP),
            transform: [
                {
                    scale: interpolate(abs, [0, threshold], [0.6, 1], Extrapolation.CLAMP),
                },
            ],
        };
    });

    return (
        <View style={styles.container}>
            <Animated.View
                pointerEvents="none"
                style={[
                    styles.icon,
                    direction === 'right' ? styles.iconLeft : styles.iconRight,
                    iconStyle,
                ]}
            >
                <CornerUpLeft size={18} color="#A78BFA" />
            </Animated.View>
            <GestureDetector gesture={pan}>
                <Animated.View style={[styles.row, bubbleStyle]}>{children}</Animated.View>
            </GestureDetector>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { position: 'relative' },
    row: { width: '100%' },
    icon: {
        position: 'absolute',
        top: 0,
        bottom: 0,
        justifyContent: 'center',
        paddingHorizontal: 12,
    },
    iconLeft: { left: 0 },
    iconRight: { right: 0 },
});
