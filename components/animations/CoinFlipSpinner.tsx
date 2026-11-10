// components/animations/CoinFlipSpinner.tsx
//
// B12 — coin-flip loading spinner (tiny, ≤24px tall). An emerald coin flips on
// its Y axis (scaleX 1 → ~0.08 → 1) with the $ emboss swapping side each
// half-flip, and a faint cream tick pops under it each completed flip. Ported
// 1:1 from the Claude Design export (all-2/Pull To Refresh.dc.html). Transform +
// opacity only, one looping clock. LOOP = 850ms per flip. Drop-in replacement
// for a small ActivityIndicator.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
    Easing,
    useAnimatedStyle,
    useSharedValue,
    withRepeat,
    withTiming,
    type SharedValue,
} from 'react-native-reanimated';
import { MAX_FONT_SCALE } from '../fontScaleCap';

const LOOP = 850;

function eInOut(p: number) { 'worklet'; return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; }

function Coin({ t }: { t: SharedValue<number> }) {
    const coinStyle = useAnimatedStyle(() => {
        const p = (t.value % LOOP) / LOOP;
        const half = p < 0.5 ? eInOut(p / 0.5) : eInOut((1 - p) / 0.5);
        return { transform: [{ scaleX: Math.max(0.08, 1 - half) }] };
    });
    const embossStyle = useAnimatedStyle(() => {
        const p = (t.value % LOOP) / LOOP;
        return { transform: [{ scaleX: p < 0.5 ? 1 : -1 }] };
    });
    const tickStyle = useAnimatedStyle(() => {
        const p = (t.value % LOOP) / LOOP;
        const tickPop = Math.max(0, 1 - Math.abs(p < 0.5 ? p : p - 1) / 0.12);
        return { opacity: 0.25 + 0.45 * tickPop, transform: [{ scaleX: 0.5 + 0.5 * tickPop }] };
    });
    return (
        <View style={styles.wrap}>
            <Animated.View style={[styles.coin, coinStyle]}>
                <Animated.Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.emboss, embossStyle]}>$</Animated.Text>
            </Animated.View>
            <Animated.View style={[styles.tick, tickStyle]} />
        </View>
    );
}

export function CoinFlipSpinner() {
    const t = useSharedValue(0);
    React.useEffect(() => {
        t.value = withRepeat(withTiming(LOOP, { duration: LOOP, easing: Easing.linear }), -1, false);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return <Coin t={t} />;
}

const styles = StyleSheet.create({
    wrap: { width: 40, height: 24, alignItems: 'center' },
    coin: {
        width: 22, height: 22, borderRadius: 11, backgroundColor: '#10B981',
        alignItems: 'center', justifyContent: 'center',
        shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 2, shadowOffset: { width: 0, height: -2 },
    },
    emboss: { fontFamily: 'Inter_700Bold', fontWeight: '700', fontSize: 12, color: 'rgba(6,40,28,0.65)' },
    tick: { position: 'absolute', top: 26, width: 14, height: 2, borderRadius: 1, backgroundColor: '#F5F0E6' },
});
