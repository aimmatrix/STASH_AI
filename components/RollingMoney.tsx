// components/RollingMoney.tsx
//
// A money figure that rolls when its value changes: the old text slides up
// and out while the new one slides in from below (380 ms, ease-out). Used for
// the dashboard's "Left today" so a logged expense is *seen* to move the
// number. Reduced motion, or the first render, just shows the text.
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type StyleProp, type TextStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { Text } from './Text';

const ROLL_MS = 380;
const EASE = Easing.bezier(0.2, 0.8, 0.2, 1);

export function RollingMoney({ text, style, lineHeight, accessibilityLabel, testID }: {
    text: string;
    style?: StyleProp<TextStyle>;
    /** The row height; the outgoing figure travels exactly this far. */
    lineHeight: number;
    accessibilityLabel?: string;
    testID?: string;
}) {
    const reduceMotion = useReducedMotion();
    const [outgoing, setOutgoing] = useState<string | null>(null);
    const shown = useRef(text);
    const progress = useSharedValue(1);

    useEffect(() => {
        if (shown.current === text) return;
        const previous = shown.current;
        shown.current = text;
        if (reduceMotion) return;
        setOutgoing(previous);
        progress.value = 0;
        progress.value = withTiming(1, { duration: ROLL_MS, easing: EASE });
        const timer = setTimeout(() => setOutgoing(null), ROLL_MS + 40);
        return () => clearTimeout(timer);
    }, [text, reduceMotion, progress]);

    const incoming = useAnimatedStyle(() => ({
        opacity: progress.value,
        transform: [{ translateY: (1 - progress.value) * lineHeight }],
    }));
    const leaving = useAnimatedStyle(() => ({
        opacity: 1 - progress.value,
        transform: [{ translateY: -progress.value * lineHeight }],
    }));

    return (
        <View style={[styles.clip, { height: lineHeight }]} accessibilityLabel={accessibilityLabel} accessible testID={testID}>
            <Animated.View style={[styles.layer, incoming]}>
                <Text style={style} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.4} translate={false}>{text}</Text>
            </Animated.View>
            {outgoing !== null && (
                <Animated.View style={[styles.layer, leaving]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                    <Text style={style} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.4} translate={false}>{outgoing}</Text>
                </Animated.View>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    clip: { overflow: 'hidden', alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
    layer: { position: 'absolute', left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
});
