// A reply bubble that opens rather than appearing.
//
// The waiting state is the same bubble at its smallest — same surface, same
// hairline, same bottom-left tail. When the answer lands, the old build swapped
// one view for another on a single frame, which is the jolt. Growing into place
// from roughly where the dots were reads as one object continuing, even though
// (see below) it is not literally the same view.
//
// Honest about what this is NOT: React Native has no transform-origin, so the
// scale is from the centre rather than from the tail corner. At bubble sizes
// over ~180ms the difference is not perceptible; a true shared-element morph
// across the FlatList header boundary would be, and is not worth the fragility.
import { StyleProp, View, ViewStyle } from 'react-native';
import Animated, {
    Easing,
    useReducedMotion,
    withSpring,
    withTiming,
    type EntryExitAnimationFunction,
} from 'react-native-reanimated';
import { SPRING } from '../../lib/motion';

/** Matches the curve the design was drawn against. */
const CURVE = Easing.bezier(0.22, 1, 0.36, 1);

const enter: EntryExitAnimationFunction = () => {
    'worklet';
    return {
        initialValues: { opacity: 0, transform: [{ scale: 0.96 }, { translateY: 8 }] },
        animations: {
            opacity: withTiming(1, { duration: 180, easing: CURVE }),
            // SPRING.smooth, not a new number — see lib/motion.ts.
            transform: [
                { scale: withSpring(1, SPRING.smooth) },
                { translateY: withSpring(0, SPRING.smooth) },
            ],
        },
    };
};

export function BubbleEnter({
    animate = false,
    style,
    children,
}: {
    /** True only for a reply that just arrived — history must not re-animate. */
    animate?: boolean;
    style?: StyleProp<ViewStyle>;
    children: React.ReactNode;
}) {
    const reduceMotion = useReducedMotion();

    // Same node either way, so nothing reflows when a bubble stops being new.
    if (!animate || reduceMotion) {
        return <View style={style}>{children}</View>;
    }
    return (
        <Animated.View entering={enter} style={style}>
            {children}
        </Animated.View>
    );
}
