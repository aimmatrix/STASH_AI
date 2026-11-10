// components/shopping/SearchScan.tsx
//
// The motion of an Atlas shop search (design: "Atlas Search Redesign", Option A).
// One thin line passes down placeholder rows while the search runs; a last, faster
// pass reveals the results. Transform and opacity only, on the UI thread. The line
// runs top to bottom, so it needs no mirroring in Arabic. With Reduce Motion on
// there is no line: the words still change and rows simply fade in.

import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
    cancelAnimation,
    Easing,
    interpolate,
    useAnimatedStyle,
    useReducedMotion,
    useSharedValue,
    withDelay,
    withRepeat,
    withTiming,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { Text } from '../Text';
import { translateUiString } from '../../lib/i18n/translationStore';
import { radius, scan, surface, text as textTok } from '../../constants/designTokens';

const TRAIL = 72;
const LEAD_ROW = 148;
const ROW = 72;
const ROW_GAP = 8;
const ROWS_HEIGHT = LEAD_ROW + ROW * 2 + ROW_GAP * 2;

const EASE_OUT = Easing.bezier(0.2, 0.8, 0.2, 1);
const PASS_MS = 2000;
const LAST_PASS_MS = 580;
const RESIZE_MS = 420;

/**
 * What the search is doing, on a clock. The search is one server call that reports nothing
 * until it ends, so these name its stages rather than measure them: they only move forward,
 * and the last holds until the answer lands. "Finding" and "reading", never "checked".
 */
const STATUS_LINES: readonly { atMs: number; text: string }[] = [
    { atMs: 0, text: 'Searching shops' },
    { atMs: 2000, text: 'Reading prices and delivery' },
    { atMs: 4200, text: 'Working out what each one leaves you' },
    { atMs: 12000, text: 'Still looking. Some shops are slow.' },
];

/** The line and its soft trail. `height` is how far it travels; `once` is the final, faster pass. */
export function ScanLine({ height, once = false }: { height: number; once?: boolean }) {
    const reduceMotion = useReducedMotion();
    const t = useSharedValue(0);

    useEffect(() => {
        if (reduceMotion || height <= 0) return undefined;
        t.value = once
            ? withTiming(1, { duration: LAST_PASS_MS, easing: Easing.bezier(0.3, 0, 0.3, 1) })
            : withRepeat(withTiming(1, { duration: PASS_MS, easing: Easing.bezier(0.45, 0.05, 0.55, 0.95) }), -1, false);
        return () => cancelAnimation(t);
    }, [height, once, reduceMotion, t]);

    const style = useAnimatedStyle(() => ({
        opacity: interpolate(t.value, [0, 0.12, 0.88, 1], [once ? 1 : 0, 1, 1, 0]),
        transform: [{ translateY: interpolate(t.value, [0, 1], [-TRAIL, height - TRAIL]) }],
    }));

    if (reduceMotion || height <= 0) return null;
    return (
        <Animated.View pointerEvents="none" style={[styles.scan, style]}>
            <LinearGradient colors={[scan.trailClear, scan.trail]} style={StyleSheet.absoluteFill} />
            <View style={styles.scanEdge} />
        </Animated.View>
    );
}

/** Rises into place after `delay`. `active` is read once: a card reopened later just sits there. */
export function Reveal({ active = true, delay = 0, rise = 7, duration = 360, style, children }: {
    active?: boolean;
    delay?: number;
    rise?: number;
    duration?: number;
    style?: StyleProp<ViewStyle>;
    children: React.ReactNode;
}) {
    const reduceMotion = useReducedMotion();
    const p = useSharedValue(active ? 0 : 1);

    useEffect(() => {
        if (!active) return;
        p.value = reduceMotion
            ? withTiming(1, { duration: 200 })
            : withDelay(delay, withTiming(1, { duration, easing: EASE_OUT }));
        // Runs once, on mount.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const animated = useAnimatedStyle(() => ({
        opacity: p.value,
        transform: [{ translateY: reduceMotion ? 0 : (1 - p.value) * rise }],
    }));
    return <Animated.View style={[animated, style]}>{children}</Animated.View>;
}

/**
 * Opens and settles the card instead of letting it jump. The height is only held while the
 * card moves: an animated height never reaches the layout of the views above it, so anything
 * left below the height they last saw is drawn but cannot be tapped. Once `busy` ends and the
 * card has settled, normal layout takes over again.
 *
 * `growFrom` starts it from the height of the button it replaces. A card that mounts settled
 * holds nothing, so a reopened chat stays still.
 */
export function AutoHeight({ busy, growFrom, children }: { busy: boolean; growFrom?: number; children: React.ReactNode }) {
    const reduceMotion = useReducedMotion();
    const [held, setHeld] = useState(busy && !reduceMotion);
    const height = useSharedValue(growFrom ?? 0);

    // Set during render, so a search that starts never paints one frame at its full height.
    if (busy && !held && !reduceMotion) setHeld(true);

    useEffect(() => {
        if (busy || !held) return undefined;
        const timer = setTimeout(() => setHeld(false), RESIZE_MS + 60);
        return () => clearTimeout(timer);
    }, [busy, held]);

    const onLayout = (e: LayoutChangeEvent) => {
        const next = e.nativeEvent.layout.height;
        height.value = held ? withTiming(next, { duration: RESIZE_MS, easing: EASE_OUT }) : next;
    };
    const style = useAnimatedStyle(() => ({ height: height.value, overflow: 'hidden' }));
    return (
        <Animated.View style={held ? style : undefined}>
            <View onLayout={onLayout}>{children}</View>
        </Animated.View>
    );
}

function Bar({ width, height = 11 }: { width: number | `${number}%`; height?: number }) {
    return <View style={[styles.bar, { width, height }]} />;
}

function PlaceholderRow({ titleWidth, lineWidth }: { titleWidth: `${number}%`; lineWidth: `${number}%` }) {
    return (
        <View style={styles.row}>
            <View style={styles.between}><Bar width={titleWidth} height={13} /><Bar width={48} height={13} /></View>
            <Bar width={lineWidth} />
        </View>
    );
}

/** Placeholder rows the size of the results they stand in for, with the line passing over them. */
export function SearchScan() {
    return (
        <View style={styles.rows} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <View style={styles.leadRow}>
                <View style={styles.between}><Bar width="58%" height={13} /><Bar width={48} height={13} /></View>
                <Bar width="42%" />
                <Bar width="72%" />
                <View style={styles.leadButton} />
            </View>
            <PlaceholderRow titleWidth="50%" lineWidth="66%" />
            <PlaceholderRow titleWidth="60%" lineWidth="48%" />
            <ScanLine height={ROWS_HEIGHT} />
        </View>
    );
}

/** The whole searching state: what it is doing, what it is looking for, and the rows filling in. */
export function ShoppingSearching({ constraints }: { constraints?: string }) {
    const [step, setStep] = useState(0);

    useEffect(() => {
        const timers = STATUS_LINES.slice(1).map((line, i) => setTimeout(() => setStep(i + 1), line.atMs));
        return () => timers.forEach(clearTimeout);
    }, []);

    // accessibilityLiveRegion does nothing on iOS, so VoiceOver is told once, when the search starts.
    // The later stage lines are not re-announced: they would talk over the user's own reading.
    useEffect(() => {
        AccessibilityInfo.announceForAccessibility(translateUiString(STATUS_LINES[0].text));
    }, []);

    return (
        <View testID="shopping-searching">
            <Reveal key={step} active={step > 0} rise={5} duration={300}>
                <Text style={styles.status} accessibilityLiveRegion="polite">
                    {translateUiString(STATUS_LINES[step].text)}
                </Text>
            </Reveal>
            {constraints ? <Text style={styles.constraints} translate={false}>{constraints}</Text> : <View style={styles.noConstraints} />}
            <SearchScan />
        </View>
    );
}

const styles = StyleSheet.create({
    status: { color: textTok.primary, fontSize: 14, lineHeight: 22, fontWeight: '600' },
    constraints: { color: textTok.secondary, fontSize: 12, lineHeight: 18, marginBottom: 10 },
    noConstraints: { height: 10 },
    rows: { height: ROWS_HEIGHT, gap: ROW_GAP, overflow: 'hidden' },
    leadRow: { height: LEAD_ROW, backgroundColor: surface.subtle, borderRadius: radius.control, paddingHorizontal: 12, paddingVertical: 14, gap: 9 },
    leadButton: { height: 44, marginTop: 'auto', borderRadius: radius.control, backgroundColor: surface.track },
    row: { height: ROW, backgroundColor: surface.subtle, borderRadius: radius.control, paddingHorizontal: 12, justifyContent: 'center', gap: 9 },
    between: { flexDirection: 'row', justifyContent: 'space-between' },
    bar: { borderRadius: 6, backgroundColor: surface.track },
    scan: { position: 'absolute', left: 0, right: 0, top: 0, height: TRAIL },
    scanEdge: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 1, backgroundColor: scan.line },
});
