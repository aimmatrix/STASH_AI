// components/summer/BudgetRoll.tsx
//
// Slot-machine reveal for the day's randomly generated budget: each digit
// column spins through two full loops and lands on its value, stopping left to
// right like reels. The budget is decided server-side at day generation — this
// only dramatises the number the server already picked.
//
// Plays once per revealKey (day_key) per app session, so pull-to-refresh and
// re-focus don't re-spin an amount the user has already watched land. Callers
// should `key` the component by revealKey so a midnight rollover remounts it.

import * as Haptics from 'expo-haptics';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
    Animated,
    Easing,
    StyleSheet,
    Text as RNText,
    View,
    type StyleProp,
    type TextStyle,
} from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

const SPIN_MS = 1000;
const REEL_STAGGER_MS = 130;
const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;
// Two full loops before the landing digit — index in the strip is 20.
const LAND_INDEX = DIGITS.length * 2;

/** revealKeys already rolled this app session. */
const revealed = new Set<string>();

interface Props {
    /** Display string, e.g. "£12" or "£7.50" — non-digits render static. */
    formatted: string;
    /** Identity of this generated budget (day_key). One roll per key. */
    revealKey: string;
    style?: StyleProp<TextStyle>;
}

export function BudgetRoll({ formatted, revealKey, style }: Props) {
    const reduceMotion = useReducedMotion();
    // Latched at first render: re-renders mid-spin must not flip to static.
    const [animate] = useState(() => {
        const fresh = !reduceMotion && !revealed.has(revealKey);
        if (fresh) revealed.add(revealKey);
        return fresh;
    });

    const flat = StyleSheet.flatten(style);
    const fontSize = flat?.fontSize ?? 11;
    const rowHeight = Math.round(fontSize * 1.3);

    const chars = useMemo(() => formatted.split(''), [formatted]);
    const digitCount = useMemo(() => chars.filter((ch) => /\d/.test(ch)).length, [chars]);
    const reels = useRef<Animated.Value[]>([]);
    if (reels.current.length !== digitCount) {
        reels.current = Array.from({ length: digitCount }, () => new Animated.Value(0));
    }

    useEffect(() => {
        if (!animate) return;
        const spins = reels.current.map((v, i) =>
            Animated.timing(v, {
                toValue: 1,
                // All reels start together; later ones spin longer, so they
                // stop left to right.
                duration: SPIN_MS + i * REEL_STAGGER_MS,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: true,
            }),
        );
        const group = Animated.parallel(spins);
        group.start(({ finished }) => {
            if (finished) void Haptics.selectionAsync();
        });
        return () => group.stop();
    }, [animate]);

    const glyphStyle = [style, { height: rowHeight, lineHeight: rowHeight }];

    if (!animate) {
        return <RNText style={glyphStyle}>{formatted}</RNText>;
    }

    let reelIndex = -1;
    return (
        <View style={styles.row} accessible accessibilityLabel={formatted}>
            {chars.map((ch, i) => {
                if (!/\d/.test(ch)) {
                    return <RNText key={i} style={glyphStyle}>{ch}</RNText>;
                }
                reelIndex += 1;
                const translateY = reels.current[reelIndex].interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, -LAND_INDEX * rowHeight],
                });
                return (
                    <View key={i} style={{ height: rowHeight, overflow: 'hidden' }}>
                        <Animated.View style={{ transform: [{ translateY }] }}>
                            {[...DIGITS, ...DIGITS, ch].map((d, j) => (
                                <RNText key={j} style={[glyphStyle, styles.reelGlyph]}>{d}</RNText>
                            ))}
                        </Animated.View>
                    </View>
                );
            })}
        </View>
    );
}

const styles = StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center' },
    reelGlyph: { textAlign: 'center' },
});
