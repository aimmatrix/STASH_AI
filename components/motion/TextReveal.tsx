// components/motion/TextReveal.tsx
//
// Text that arrives a word (or letter) at a time instead of all at once. For
// moments where the copy *is* the event — Solon speaking, an onboarding line
// landing, a result being announced. Not for ordinary labels.
//
// Ported from Amicro's character-stagger (MIT, framer-motion). Three things
// had to change on the way to React Native, and they are the whole reason
// this is a rewrite rather than a copy:
//
//   1. Web animates inline <span>s and the browser still shapes the line.
//      RN has no inline animated text, so tokens are laid out as separate
//      <Text> nodes in a wrapping row. That breaks kerning between tokens,
//      which is why the default granularity is 'word' and not 'char' —
//      per-word the seams fall in the spaces where nobody can see them.
//   2. Splitting text into N nodes makes a screen reader announce it as N
//      fragments. The container carries the real label and the pieces are
//      hidden from accessibility entirely.
//   3. The original triggers on scroll-into-view. There is no cheap
//      equivalent here, so it plays on mount; mount it when you want it seen.

import React, { useEffect } from 'react';
import { StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Animated, {
    useAnimatedStyle,
    useReducedMotion,
    useSharedValue,
    withDelay,
    withSpring,
} from 'react-native-reanimated';

import { SPRING, type SpringName, staggerDelays } from '../../lib/motion';

interface TextRevealProps {
    text: string;
    /** 'word' keeps kerning intact; 'char' is showier but costs a view per letter. */
    by?: 'word' | 'char';
    /** Which spring the pieces ride in on. See lib/motion.ts. */
    preset?: SpringName;
    /** Gap between consecutive pieces, in ms. Defaults suit each granularity. */
    stagger?: number;
    /** Delay before the first piece, in ms. */
    delay?: number;
    /** How far each piece travels up into place, in px. */
    offset?: number;
    style?: StyleProp<TextStyle>;
    containerStyle?: StyleProp<ViewStyle>;
}

/**
 * One token. Split out because each needs its own shared value, and hooks
 * cannot run in a loop.
 */
function Piece({
    content,
    delay,
    preset,
    offset,
    style,
}: {
    content: string;
    delay: number;
    preset: SpringName;
    offset: number;
    style?: StyleProp<TextStyle>;
}) {
    const progress = useSharedValue(0);

    useEffect(() => {
        progress.value = withDelay(delay, withSpring(1, SPRING[preset]));
    }, [delay, preset, progress]);

    const animatedStyle = useAnimatedStyle(() => ({
        opacity: progress.value,
        // Springs overshoot past 1, which on translateY would push the token
        // below its resting line before settling. Riding the same value keeps
        // fade and travel in lockstep, and the overshoot reads as a small
        // bounce rather than a wobble.
        transform: [{ translateY: (1 - progress.value) * offset }],
    }));

    return <Animated.Text style={[style, animatedStyle]}>{content}</Animated.Text>;
}

export function TextReveal({
    text,
    by = 'word',
    preset = 'smooth',
    stagger,
    delay = 0,
    offset = 14,
    style,
    containerStyle,
}: TextRevealProps) {
    const reduceMotion = useReducedMotion();

    // Words keep their trailing space so the wrapped row spaces itself the way
    // the font intends; characters are already contiguous.
    const tokens = React.useMemo(
        () =>
            by === 'char'
                ? Array.from(text)
                : text.split(/(\s+)/).filter((t) => t.length > 0),
        [text, by]
    );

    const step = stagger ?? (by === 'char' ? 18 : 55);
    const delays = React.useMemo(
        () => staggerDelays(tokens.length, { baseDelay: delay, step }),
        [tokens.length, delay, step]
    );

    // The animation is decoration; the sentence is the content. When the user
    // has asked for less motion they get the finished sentence, not a faster
    // version of the same effect.
    if (reduceMotion) {
        return <Text style={style}>{text}</Text>;
    }

    return (
        <View
            style={[styles.row, containerStyle]}
            accessible
            accessibilityRole="text"
            accessibilityLabel={text}
        >
            {tokens.map((token, i) => (
                <Piece
                    key={`${i}-${token}`}
                    content={token}
                    delay={delays[i]}
                    preset={preset}
                    offset={offset}
                    style={style}
                />
            ))}
        </View>
    );
}

const styles = StyleSheet.create({
    row: { flexDirection: 'row', flexWrap: 'wrap' },
});
