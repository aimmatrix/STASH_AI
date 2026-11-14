// components/animations/SimulatorForecast.tsx
//
// B5 — Time-Travel Simulator forecast loader. "Today's money travelling forward
// in time": an emerald coin hops tick→tick along a timeline toward the future,
// a cyan portal breathes open at the last tick and swallows it, then a ghost
// coin echoes back. Ported 1:1 from the Claude Design export
// (all-2/Time Travel Simulator.dc.html). Cyan #22D3EE is the simulator accent.
// Transform + opacity only, one looping clock. LOOP = 3200ms.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
    Easing,
    useAnimatedStyle,
    useReducedMotion,
    useSharedValue,
    withRepeat,
    withTiming,
    type SharedValue,
} from 'react-native-reanimated';
import { Text } from '../Text';
import { useUiLanguage } from '../../lib/i18n/useUiLanguage';
import { translateUiString } from '../../lib/i18n/translationStore';
import { MAX_FONT_SCALE } from '../fontScaleCap';

const LOOP = 3200;
// Static frame for Reduce Motion: past the line/tick fades-in, portal open.
const STATIC_T = 2300;
const TICKS = [40, 116, 192, 268];
const TY = 150;
const EM = '#10B981';
const CYAN = '#22D3EE';


function clamp(x: number, a: number, b: number) { 'worklet'; return Math.max(a, Math.min(b, x)); }
function seg(t: number, s: number, d: number) { 'worklet'; return clamp((t - s) / d, 0, 1); }
function lerp(a: number, b: number, p: number) { 'worklet'; return a + (b - a) * p; }
function eOut(p: number) { 'worklet'; return 1 - Math.pow(1 - p, 3); }
function eInOut(p: number) { 'worklet'; return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; }

const HOPS = [
    { s: 420, d: 480, a: 0, b: 1 },
    { s: 900, d: 480, a: 1, b: 2 },
    { s: 1380, d: 520, a: 2, b: 3 },
];

function Tick({ t, i }: { t: SharedValue<number>; i: number }) {
    const language = useUiLanguage();
    const now = new Date();
    const label = i === 0 ? translateUiString('Now', language) : new Date(now.getFullYear(), now.getMonth() + i, 1).toLocaleDateString(language, { month: 'short' });
    const isNow = i === 0;
    const style = useAnimatedStyle(() => {
        const fade = clamp(seg(t.value, 0, 460), 0, 1) * (1 - clamp(seg(t.value, 3050, 200), 0, 1));
        return { opacity: clamp(seg(t.value, 80 + i * 70, 300), 0, 1) * fade };
    });
    return (
        <>
            <Animated.View style={[{ position: 'absolute', left: TICKS[i] - 1, top: TY - 6, width: 2, height: 12, borderRadius: 1, backgroundColor: isNow ? EM : '#374151' }, style]} />
            {isNow && <Animated.View style={[{ position: 'absolute', left: TICKS[i] - 4.5, top: TY - 4.5, width: 9, height: 9, borderRadius: 4.5, backgroundColor: EM, shadowColor: EM, shadowOpacity: 0.6, shadowRadius: 4, shadowOffset: { width: 0, height: 0 } }, style]} />}
            <Animated.Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[{ position: 'absolute', left: TICKS[i] - 20, top: TY + 16, width: 40, textAlign: 'center', color: isNow ? '#9CA3AF' : '#666666', fontFamily: isNow ? 'Inter_600SemiBold' : 'Inter_400Regular', fontWeight: isNow ? '600' : '400', fontSize: 11 }, style]}>{label}</Animated.Text>
        </>
    );
}

export function SimulatorForecast() {
    const reduceMotion = useReducedMotion();
    // Reduce Motion: no loop. A fixed mid-state frame (line drawn, ticks in,
    // portal open) so the stage still reads as a timeline.
    const t = useSharedValue(reduceMotion ? STATIC_T : 0);
    React.useEffect(() => {
        if (reduceMotion) {
            t.value = STATIC_T;
            return;
        }
        t.value = withRepeat(withTiming(LOOP, { duration: LOOP, easing: Easing.linear }), -1, false);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [reduceMotion]);

    const lineStyle = useAnimatedStyle(() => {
        const fade = clamp(seg(t.value, 0, 460), 0, 1) * (1 - clamp(seg(t.value, 3050, 200), 0, 1));
        return { opacity: fade, transform: [{ scaleX: eOut(seg(t.value, 0, 460)) }] };
    });
    const portalGlow = useAnimatedStyle(() => {
        const live = t.value >= 1950 && t.value < 3000;
        const pop = live ? clamp(seg(t.value, 1950, 200), 0, 1) * (1 - clamp(seg(t.value, 2820, 180), 0, 1)) : 0;
        const ps = lerp(0.2, 1, eOut(seg(t.value, 1950, 460)));
        const breathe = 1 + 0.08 * Math.sin((t.value - 1950) / 150);
        return { opacity: pop * 0.9, transform: [{ scale: ps * breathe }] };
    });
    const portalRing = useAnimatedStyle(() => {
        const live = t.value >= 1950 && t.value < 3000;
        const pop = live ? clamp(seg(t.value, 1950, 200), 0, 1) * (1 - clamp(seg(t.value, 2820, 180), 0, 1)) : 0;
        const ps = lerp(0.2, 1, eOut(seg(t.value, 1950, 460)));
        const breathe = 1 + 0.08 * Math.sin((t.value - 1950) / 150);
        return { opacity: pop, transform: [{ scale: ps * breathe }] };
    });
    const swallow = useAnimatedStyle(() => {
        const g = seg(t.value, 2000, 380);
        return { opacity: Math.max(0, Math.sin(Math.PI * g) * 0.8), transform: [{ scale: lerp(0.4, 1.3, eOut(g)) }] };
    });
    const coinStyle = useAnimatedStyle(() => {
        let cx = TICKS[0], cy = TY, sx = 1, sy = 1, op = clamp(seg(t.value, 360, 160), 0, 1);
        let landed = 0;
        for (const hp of HOPS) if (t.value >= hp.s + hp.d) landed = hp.b;
        let active = null as null | typeof HOPS[number];
        for (const hp of HOPS) if (t.value >= hp.s && t.value < hp.s + hp.d) { active = hp; break; }
        if (active) {
            const p = seg(t.value, active.s, active.d);
            cx = lerp(TICKS[active.a], TICKS[active.b], eInOut(p));
            cy = TY - 40 * Math.sin(Math.PI * p);
            if (p > 0.82) { const q = Math.sin(Math.PI * ((p - 0.82) / 0.18)); sy = 1 - 0.3 * q; sx = 1 + 0.26 * q; }
        } else { cx = TICKS[landed]; cy = TY; }
        if (t.value >= 1900 && t.value < 2080) {
            const dp = seg(t.value, 1950, 130);
            cx = TICKS[3]; cy = TY + 6 * dp;
            const shrink = seg(t.value, 1980, 100);
            sx = lerp(1, 0.2, shrink); sy = sx; op = 1 - shrink;
        }
        const visible = t.value >= 360 && t.value < 2080;
        return { opacity: visible ? Math.max(0, op) : 0, transform: [{ translateX: cx - 12 }, { translateY: cy - 12 }, { scaleX: sx }, { scaleY: sy }] };
    });
    const echoStyle = useAnimatedStyle(() => {
        const ep = seg(t.value, 2480, 520);
        if (ep <= 0 || ep >= 1) return { opacity: 0, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 1 }] };
        const x = lerp(TICKS[3], TICKS[0], eInOut(ep));
        const y = TY - 26 * Math.sin(Math.PI * ep);
        const op = clamp(ep * 5, 0, 1) * (1 - ep) * 0.85;
        const sc = lerp(1.1, 0.8, ep);
        return { opacity: op, transform: [{ translateX: x - 12 }, { translateY: y - 12 }, { scale: sc }] };
    });

    return (
        <View style={styles.stage} pointerEvents="none">
            <Animated.View style={[styles.line, lineStyle]} />
            {[0, 1, 2, 3].map((i) => <Tick key={`tick${i}`} t={t} i={i} />)}
            <Animated.View style={[styles.portalGlow, portalGlow]} />
            <Animated.View style={[styles.portalRing, portalRing]} />
            <Animated.View style={[styles.swallow, swallow]} />
            <Animated.View style={[styles.coin, coinStyle]}>
                <Text style={styles.coinDollar} translate={false}>$</Text>
            </Animated.View>
            <Animated.View style={[styles.echo, echoStyle]} />
        </View>
    );
}

const styles = StyleSheet.create({
    stage: { width: 300, height: 220, alignSelf: 'center' },
    line: { position: 'absolute', left: TICKS[0] - 6, top: TY, width: TICKS[3] - TICKS[0] + 12, height: 1, backgroundColor: '#374151', transformOrigin: '0% 50%' },
    portalGlow: { position: 'absolute', left: TICKS[3] - 45, top: TY - 45, width: 90, height: 90, borderRadius: 45, backgroundColor: 'rgba(34,211,238,0.14)' },
    portalRing: { position: 'absolute', left: TICKS[3] - 23, top: TY - 23, width: 46, height: 46, borderRadius: 23, borderWidth: 2, borderColor: CYAN, shadowColor: CYAN, shadowOpacity: 0.5, shadowRadius: 7, shadowOffset: { width: 0, height: 0 } },
    swallow: { position: 'absolute', left: TICKS[3] - 35, top: TY - 35, width: 70, height: 70, borderRadius: 35, backgroundColor: 'rgba(34,211,238,0.22)' },
    coin: { position: 'absolute', left: 0, top: 0, width: 24, height: 24, borderRadius: 12, backgroundColor: EM, alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 2, shadowOffset: { width: 0, height: -2 } },
    coinDollar: { fontFamily: 'Inter_700Bold', fontWeight: '700', fontSize: 13, color: 'rgba(6,40,28,0.6)' },
    echo: { position: 'absolute', left: 0, top: 0, width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: 'rgba(34,211,238,0.8)' },
});
