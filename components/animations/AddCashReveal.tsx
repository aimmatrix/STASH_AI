// components/animations/AddCashReveal.tsx
//
// B10 — "I just got paid" / add-cash success. Calm one-shot (~1.25s), one
// event = one motion:
//   1. a small "+amount" chip rises ~18px and fades (in fast, out gentle),
//   2. the balance odometer-rolls from old to new (one masked vertical
//      translate, SPRING.stiff — the money-figures spring),
//   3. exactly one soft green glow pulse around the balance.
// No coins, no wallet tile, no arcs, no confetti. When the caller can't
// supply before/after balance labels it falls back to the chip + pulse only.

import React from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Animated, {
    Easing,
    runOnJS,
    useAnimatedStyle,
    useSharedValue,
    withDelay,
    withSequence,
    withSpring,
    withTiming,
} from 'react-native-reanimated';
import { SPRING } from '../../lib/motion';
import { Text } from '../Text';

// Timeline (ms). Chip rise settles ~500ms, fade-out ends 760ms, roll settles
// ~650ms, pulse ends 900ms, onDone fires at 1250ms.
const TOTAL = 1250;
const CHIP_IN = 120;
const CHIP_HOLD = 200;
const CHIP_OUT = 440;
const ROLL_DELAY = 150;
const PULSE_DELAY = 200;
const PULSE_MS = 700;
const CHIP_RISE = 18;
const ROW_H = 44;

const NUMBER = '#f5f3ee';
const CHIP = '#34d399';
const MUTED = '#9CA3AF';

export function AddCashReveal({
    amountLabel,
    destinationLabel = 'Wallet',
    balanceBefore,
    balanceAfter,
    onDone,
}: {
    amountLabel: string;
    destinationLabel?: string;
    /** Formatted balance before the add (e.g. "£120.50"). Optional — when both
        before AND after are provided the balance odometer-rolls between them;
        otherwise the reveal falls back to the chip + glow pulse only. */
    balanceBefore?: string;
    balanceAfter?: string;
    onDone?: () => void;
}) {
    const hasRoll = balanceBefore != null && balanceAfter != null;

    // Respect the OS reduce-motion setting: skip the motion entirely and just
    // show the settled state briefly. The query is async, so animations wait
    // for it (resolves in ~1 frame) rather than racing it.
    const [reduceMotion, setReduceMotion] = React.useState<boolean | null>(null);
    React.useEffect(() => {
        let mounted = true;
        AccessibilityInfo.isReduceMotionEnabled()
            .then((v) => { if (mounted) setReduceMotion(v); })
            .catch(() => { if (mounted) setReduceMotion(false); });
        return () => { mounted = false; };
    }, []);

    const rise = useSharedValue(0);        // 0→1, chip translateY 0→-18
    const chipOpacity = useSharedValue(0); // in fast, out gentle
    const roll = useSharedValue(0);        // 0→1, odometer old→new
    const pulse = useSharedValue(0);       // 0→1, single glow pulse
    const done = useSharedValue(0);        // linear clock for onDone only

    const started = React.useRef(false);
    React.useEffect(() => {
        if (reduceMotion === null || started.current) return;
        started.current = true;

        if (reduceMotion) {
            chipOpacity.value = 1;
            roll.value = 1;
            pulse.value = 1; // pulse finished = glow invisible
            const id = setTimeout(() => onDone?.(), 600);
            return () => clearTimeout(id);
        }

        chipOpacity.value = withSequence(
            withTiming(1, { duration: CHIP_IN, easing: Easing.out(Easing.quad) }),
            withDelay(CHIP_HOLD, withTiming(0, { duration: CHIP_OUT, easing: Easing.inOut(Easing.sin) })),
        );
        rise.value = withSpring(1, SPRING.smooth);
        roll.value = withDelay(ROLL_DELAY, withSpring(1, SPRING.stiff));
        pulse.value = withDelay(
            PULSE_DELAY,
            withTiming(1, { duration: PULSE_MS, easing: Easing.out(Easing.cubic) }),
        );
        done.value = withTiming(TOTAL, { duration: TOTAL, easing: Easing.linear }, (finished) => {
            if (finished && onDone) runOnJS(onDone)();
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [reduceMotion]);

    const chipStyle = useAnimatedStyle(() => ({
        opacity: chipOpacity.value,
        transform: [{ translateY: -CHIP_RISE * rise.value }],
    }));
    const rollStyle = useAnimatedStyle(() => ({
        transform: [{ translateY: -ROW_H * roll.value }],
    }));
    const glowStyle = useAnimatedStyle(() => {
        // Quick fade-in, long fade-out, one pulse: peak opacity ~0.55 early on.
        const p = pulse.value;
        return {
            opacity: Math.min(p * 4, 1) * (1 - p) * 0.55,
            transform: [{ scale: 1 + 0.3 * p }],
        };
    });

    return (
        <View style={styles.stage} pointerEvents="none">
            {/* 1 — the "+amount" chip, rising and fading */}
            <Animated.View style={chipStyle}>
                <Text style={styles.chip} translate={false}>+{amountLabel}</Text>
            </Animated.View>

            {/* 2 + 3 — the balance (odometer roll) with one glow pulse around it */}
            <View style={styles.balanceBlock}>
                <Animated.View style={[styles.glow, glowStyle]} />
                {hasRoll ? (
                    <View style={styles.odometerMask}>
                        <Animated.View style={rollStyle}>
                            <Text style={styles.balance} translate={false}>{balanceBefore}</Text>
                            <Text style={styles.balance} translate={false}>{balanceAfter}</Text>
                        </Animated.View>
                    </View>
                ) : (
                    // Label-only fallback: the amount itself is the figure.
                    <Text style={styles.balance} translate={false}>{amountLabel}</Text>
                )}
            </View>

            <Text style={styles.destination}>{destinationLabel}</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    stage: { alignItems: 'center', justifyContent: 'center' },
    chip: {
        fontFamily: 'JetBrainsMono_700Bold',
        fontSize: 18,
        lineHeight: 24,
        color: CHIP,
        textAlign: 'center',
        marginBottom: 10,
    },
    balanceBlock: { alignItems: 'center', justifyContent: 'center' },
    glow: {
        position: 'absolute',
        left: -24,
        right: -24,
        top: -12,
        bottom: -12,
        borderRadius: 28,
        backgroundColor: 'rgba(16,185,129,0.16)',
        shadowColor: 'rgba(16,185,129,1)',
        shadowOpacity: 1,
        shadowRadius: 22,
        shadowOffset: { width: 0, height: 0 },
    },
    odometerMask: { height: ROW_H, overflow: 'hidden' },
    balance: {
        fontFamily: 'JetBrainsMono_700Bold',
        fontSize: 32,
        lineHeight: ROW_H,
        height: ROW_H,
        color: NUMBER,
        textAlign: 'center',
        letterSpacing: -0.5,
    },
    destination: {
        marginTop: 14,
        color: MUTED,
        fontFamily: 'Inter_500Medium',
        fontWeight: '500',
        fontSize: 12,
        textAlign: 'center',
    },
});
