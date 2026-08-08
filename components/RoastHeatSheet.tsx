// components/RoastHeatSheet.tsx
//
// "How hot can you handle it?" — the heat dial the user sets before Atlas
// roasts their spending. Four stops (Mild / Medium / Savage / No Mercy) on a
// custom slider that visibly IGNITES as it travels right: the track fills
// amber → orange → deep red, and the flame cluster riding the thumb goes from
// one steady candle to a dancing fire, with the whole card ember-glowing at
// level 4. The fire progression IS the feature — this is the app's most
// shareable moment, so it's built to feel alive rather than like a setting.
//
// Design idiom is copied from components/RoastMeModal (dark #0a0a0a card,
// #3b1206 gradient header, #F97316 accent, radius 20, X in the header) so the
// invite and the dial read as one flow.
//
// Implementation notes / why it looks like this:
//
//  • Gestures use react-native's PanResponder, NOT react-native-gesture-handler.
//    RNGH inside an RN <Modal> needs its own GestureHandlerRootView, and this
//    repo bans nested roots (see bug-244 in app/(tabs)/index.tsx — a nested root
//    silently swallows scrolls and taps on RN 0.81 + RNGH 2.28 + Reanimated 4).
//    PanResponder rides the RN responder system and works in a modal as-is.
//
//  • The track fill is a LEFT-ANCHORED scaleX on three fixed-colour segments
//    whose boundaries land exactly on the slider stops. No animated width, no
//    reliance on overflow:hidden clipping an absolute child (which does not
//    clip on iOS Fabric) — transform + opacity only, all on the UI thread.
//
//  • Every flame lives inside a fixed-size cluster box that is translated as a
//    single unit with the thumb, so the fire follows the thumb for the cost of
//    one translateX, and no flame is ever positioned outside its parent's
//    bounds (Android would clip it).
//
//  • All repeat loops are cancelled when the sheet is closed, when Reduce
//    Motion is on, and for every flame above the current level.

import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { Flame, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    AccessibilityInfo,
    type AccessibilityActionEvent,
    type LayoutChangeEvent,
    Modal,
    PanResponder,
    StyleSheet,
    View,
} from 'react-native';
import Animated, {
    cancelAnimation,
    Easing,
    Extrapolation,
    interpolate,
    type SharedValue,
    useAnimatedStyle,
    useSharedValue,
    withRepeat,
    withSpring,
    withTiming,
} from 'react-native-reanimated';
import { fillTokens, translateUiString } from '../lib/i18n/translationStore';
import {
    DEFAULT_ROAST_LEVEL,
    ROAST_LEVEL_META,
    type RoastLevel,
} from '../lib/roastMode';
import { Pressable } from './Pressable';
import { Text } from './Text';

export interface RoastHeatSheetProps {
    visible: boolean;
    /** Pre-set slider position (last-used level). */
    initialLevel?: RoastLevel;
    /** User committed — fire the roast at this level. */
    onConfirm: (level: RoastLevel) => void;
    /** Backdrop, X, or hardware back. */
    onDismiss: () => void;
}

// ── Geometry ────────────────────────────────────────────────────────────────
const LEVELS: RoastLevel[] = [1, 2, 3, 4];
const THUMB = 30;
const TRACK_H = 12;
const SEG_GAP = 5;
const PAD = THUMB / 2;          // thumb travel is inset by half a thumb each side
const TRACK_TOP = 62;           // headroom above the track for the flame cluster
const TRACK_BOTTOM = 14;
const CLUSTER_W = 64;           // fire box that rides the thumb (kept in-bounds)
const CLUSTER_H = 82;
const SPRING = { damping: 15, stiffness: 190, mass: 0.6 } as const;

/** Segment i lights as the thumb crosses it — boundaries sit on the stops. */
const SEGMENT_COLORS: [string, string][] = [
    ['#FCD34D', '#F59E0B'], // amber
    ['#F59E0B', '#F97316'], // orange
    ['#EF4444', '#B91C1C'], // deep red
];

/** Flames on screen per level: one candle → a cluster of five. */
const FLAME_COUNT: Record<RoastLevel, number> = { 1: 1, 2: 2, 3: 3, 4: 5 };

/** Flicker character per level. Level 1–2 breathe; 3–4 genuinely flicker. */
const FLICKER: Record<RoastLevel, { duration: number; scale: number; rise: number; dim: number; tilt: number }> = {
    1: { duration: 1500, scale: 0.06, rise: 3, dim: 0.86, tilt: 0 },
    2: { duration: 1000, scale: 0.11, rise: 5, dim: 0.76, tilt: 3 },
    3: { duration: 520, scale: 0.19, rise: 9, dim: 0.56, tilt: 6 },
    4: { duration: 330, scale: 0.27, rise: 13, dim: 0.44, tilt: 10 },
};

/**
 * Fixed slots so changing level never mounts/unmounts a flame. Every offset is
 * deliberately inside the cluster box (see THUMB_BOTTOM) — a flame positioned
 * outside its parent's bounds gets clipped on Android.
 */
const THUMB_BOTTOM = 5; // puts the thumb centre on the track's centre line
const FLAME_SLOTS = [
    { dx: 0, size: 22, bottom: THUMB_BOTTOM + THUMB - 4, stroke: '#FFEDD5', fill: '#F97316' },
    { dx: -15, size: 16, bottom: THUMB_BOTTOM + THUMB + 1, stroke: '#FED7AA', fill: '#EA580C' },
    { dx: 15, size: 16, bottom: THUMB_BOTTOM + THUMB + 1, stroke: '#FED7AA', fill: '#EA580C' },
    { dx: -24, size: 12, bottom: THUMB_BOTTOM + THUMB + 8, stroke: '#FDBA74', fill: '#DC2626' },
    { dx: 24, size: 12, bottom: THUMB_BOTTOM + THUMB + 8, stroke: '#FDBA74', fill: '#DC2626' },
] as const;

/** Label alignment under the track — outer labels hug the end stops. */
const STOP_ALIGN: ('left' | 'center' | 'right')[] = ['left', 'center', 'center', 'right'];

const CTA_GRADIENT: Record<RoastLevel, [string, string]> = {
    1: ['#FB923C', '#F97316'],
    2: ['#FB923C', '#F97316'],
    3: ['#F97316', '#EA580C'],
    4: ['#F97316', '#DC2626'],
};

const clamp01 = (n: number) => (n < 0 ? 0 : n > 1 ? 1 : n);
const levelToProgress = (level: RoastLevel) => (level - 1) / 3;
function progressToLevel(p: number): RoastLevel {
    const idx = Math.round(clamp01(p) * 3);
    return LEVELS[idx] ?? DEFAULT_ROAST_LEVEL;
}
function stepLevel(level: RoastLevel, delta: 1 | -1): RoastLevel {
    const next = level + delta;
    return (next >= 1 && next <= 4 ? next : level) as RoastLevel;
}

// ── One flame sprite ────────────────────────────────────────────────────────
// Owns a single 0→1 shared value looping on reverse; scale / rise / opacity /
// tilt are all derived from it, so a flame costs one animation, not four.
function FlameSprite({
    slot,
    index,
    level,
    active,
    animate,
}: {
    slot: (typeof FLAME_SLOTS)[number];
    index: number;
    level: RoastLevel;
    active: boolean;
    animate: boolean;
}) {
    const t = useSharedValue(0.5);
    const show = useSharedValue(0);
    const shown = index < FLAME_COUNT[level];
    const cfg = FLICKER[level];

    useEffect(() => {
        show.value = withSpring(active && shown ? 1 : 0, SPRING);
    }, [active, shown, show]);

    useEffect(() => {
        cancelAnimation(t);
        if (!active || !shown || !animate) {
            // Static mid-pose: reads as a lit flame with zero per-frame work.
            t.value = withTiming(0.5, { duration: 160 });
            return;
        }
        t.value = 0;
        t.value = withRepeat(
            // Per-slot duration skew desynchronises the cluster without a
            // withDelay chain (which would restart out of phase on every snap).
            withTiming(1, { duration: cfg.duration + index * 41, easing: Easing.inOut(Easing.quad) }),
            -1,
            true,
        );
        return () => cancelAnimation(t);
    }, [active, shown, animate, cfg.duration, index, t]);

    const style = useAnimatedStyle(() => {
        const f = t.value;
        return {
            opacity: show.value * (cfg.dim + f * (1 - cfg.dim)),
            transform: [
                { translateY: -f * cfg.rise },
                { scale: (0.55 + 0.45 * show.value) * (1 + f * cfg.scale) },
                { rotate: `${(f - 0.5) * 2 * cfg.tilt * (slot.dx < 0 ? -1 : 1)}deg` },
            ],
        };
    });

    return (
        <Animated.View
            pointerEvents="none"
            style={[
                styles.flame,
                { bottom: slot.bottom, left: CLUSTER_W / 2 + slot.dx - slot.size / 2 },
                style,
            ]}
        >
            <Flame size={slot.size} color={slot.stroke} fill={slot.fill} strokeWidth={1.5} />
        </Animated.View>
    );
}

// ── One track segment ───────────────────────────────────────────────────────
// Left-anchored reveal: scaleX plus a compensating translateX of half the
// hidden width. Needs the measured segment width, hence `segW` as a shared
// value rather than a style prop.
function HeatSegment({
    index,
    progress,
    segW,
    colors,
}: {
    index: number;
    progress: SharedValue<number>;
    segW: SharedValue<number>;
    colors: [string, string];
}) {
    const style = useAnimatedStyle(() => {
        const s = interpolate(
            progress.value,
            [index / 3, (index + 1) / 3],
            [0, 1],
            Extrapolation.CLAMP,
        );
        return {
            opacity: interpolate(s, [0, 0.03], [0, 1], Extrapolation.CLAMP),
            transform: [{ translateX: -(segW.value * (1 - s)) / 2 }, { scaleX: s }],
        };
    });

    return (
        <View style={styles.segmentSlot}>
            <Animated.View style={[styles.segmentFill, style]}>
                <LinearGradient
                    colors={colors}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.segmentGradient}
                />
            </Animated.View>
        </View>
    );
}

// ── The sheet ───────────────────────────────────────────────────────────────
export function RoastHeatSheet({
    visible,
    initialLevel = DEFAULT_ROAST_LEVEL,
    onConfirm,
    onDismiss,
}: RoastHeatSheetProps): React.JSX.Element {
    const [level, setLevel] = useState<RoastLevel>(initialLevel);
    const [reduceMotion, setReduceMotion] = useState(false);

    const progress = useSharedValue(levelToProgress(initialLevel));
    const segW = useSharedValue(0);
    const dragging = useSharedValue(0);
    const ember = useSharedValue(0);   // card border + header ember pulse
    const shimmer = useSharedValue(0); // level-4 heat wobble on the title
    const labelIn = useSharedValue(1); // label/tagline swap

    // Mirrors so the PanResponder (created once) never goes stale.
    const innerW = useRef(0);
    const grantProgress = useRef(0);
    const levelRef = useRef<RoastLevel>(initialLevel);
    levelRef.current = level;

    const animate = !reduceMotion;
    const meta = ROAST_LEVEL_META[level];
    const isMaxHeat = level === 4;

    // Reduce Motion — same idiom as app/(tabs)/index.tsx.
    useEffect(() => {
        let cancelled = false;
        AccessibilityInfo.isReduceMotionEnabled()
            .then((v) => { if (!cancelled) setReduceMotion(v); })
            .catch(() => undefined);
        const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (v: boolean) =>
            setReduceMotion(v),
        );
        return () => { cancelled = true; sub.remove(); };
    }, []);

    // No reopen-reset effect: callers mount this sheet conditionally, so every
    // open gets a fresh instance seeded from initialLevel (useState above).
    // An always-mounted copy would leak level/dragging state across opens.

    // Ember glow (level 3 hint, level 4 full) + title heat shimmer. Both are
    // cancelled outright when closed, under Reduce Motion, or below level 3 —
    // nothing loops that the current level doesn't actually use.
    useEffect(() => {
        cancelAnimation(ember);
        cancelAnimation(shimmer);
        if (!visible || !animate || level < 3) {
            ember.value = withTiming(level >= 3 ? 0.45 : 0, { duration: 200 });
            shimmer.value = withTiming(0, { duration: 160 });
            return;
        }
        ember.value = withRepeat(
            withTiming(1, { duration: isMaxHeat ? 780 : 1400, easing: Easing.inOut(Easing.quad) }),
            -1,
            true,
        );
        if (isMaxHeat) {
            shimmer.value = withRepeat(
                withTiming(1, { duration: 150, easing: Easing.inOut(Easing.quad) }),
                -1,
                true,
            );
        }
        return () => {
            cancelAnimation(ember);
            cancelAnimation(shimmer);
        };
    }, [visible, animate, level, isMaxHeat, ember, shimmer]);

    // Quick fade/scale as the label swaps under the snapping thumb.
    useEffect(() => {
        labelIn.value = 0;
        labelIn.value = withTiming(1, { duration: 190, easing: Easing.out(Easing.quad) });
    }, [level, labelIn]);

    /**
     * Adopt a level. `snap: true` springs the thumb to the stop (release, stop
     * tap, a11y step); `snap: false` is the live mid-drag adoption — the finger
     * still owns the thumb, but the fire, label and haptic escalate the moment
     * the thumb crosses a stop, which is the whole point of the control.
     */
    const commitLevel = useCallback(
        (next: RoastLevel, snap: boolean) => {
            const changed = next !== levelRef.current;
            levelRef.current = next;
            if (snap) progress.value = withSpring(levelToProgress(next), SPRING);
            if (changed) {
                setLevel(next);
                Haptics.impactAsync(
                    next === 4 ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light,
                ).catch(() => undefined);
            }
        },
        [progress],
    );

    // PanResponder is created once, so its callbacks reach the latest commit
    // closure through a ref rather than capturing the first render's copy.
    const commitLevelRef = useRef(commitLevel);
    commitLevelRef.current = commitLevel;

    const pan = useRef(
        PanResponder.create({
            onStartShouldSetPanResponder: () => true,
            onMoveShouldSetPanResponder: () => true,
            // Don't hand the drag back to an ancestor mid-slide.
            onPanResponderTerminationRequest: () => false,
            onPanResponderGrant: (evt) => {
                const w = innerW.current;
                if (w <= 0) return;
                const p = clamp01((evt.nativeEvent.locationX - PAD) / w);
                grantProgress.current = p;
                dragging.value = withSpring(1, SPRING);
                cancelAnimation(progress);
                progress.value = p;
                commitLevelRef.current(progressToLevel(p), false);
            },
            onPanResponderMove: (_evt, gesture) => {
                const w = innerW.current;
                if (w <= 0) return;
                const p = clamp01(grantProgress.current + gesture.dx / w);
                progress.value = p;
                // Live escalation: crossing a stop lights the next flames now,
                // not on release. At most three re-renders per drag.
                const nearest = progressToLevel(p);
                if (nearest !== levelRef.current) commitLevelRef.current(nearest, false);
            },
            onPanResponderRelease: () => {
                dragging.value = withSpring(0, SPRING);
                commitLevelRef.current(progressToLevel(progress.value), true);
            },
            onPanResponderTerminate: () => {
                dragging.value = withSpring(0, SPRING);
                commitLevelRef.current(progressToLevel(progress.value), true);
            },
        }),
    ).current;

    const handleTrackLayout = useCallback(
        (e: LayoutChangeEvent) => {
            const w = Math.max(0, e.nativeEvent.layout.width - PAD * 2);
            innerW.current = w;
            segW.value = Math.max(0, (w - SEG_GAP * 2) / 3);
        },
        [segW],
    );

    const handleA11yAction = useCallback(
        (e: AccessibilityActionEvent) => {
            const name = e.nativeEvent.actionName;
            if (name === 'increment') commitLevel(stepLevel(levelRef.current, 1), true);
            else if (name === 'decrement') commitLevel(stepLevel(levelRef.current, -1), true);
        },
        [commitLevel],
    );

    // ── Animated styles ──
    const clusterStyle = useAnimatedStyle(() => ({
        transform: [{ translateX: progress.value * segW.value * 3 + SEG_GAP * 2 * progress.value }],
    }));

    const thumbStyle = useAnimatedStyle(() => ({
        transform: [{ scale: 1 + dragging.value * 0.14 }],
    }));

    const haloStyle = useAnimatedStyle(() => ({
        opacity: interpolate(progress.value, [0, 1], [0.18, 0.55], Extrapolation.CLAMP)
            + dragging.value * 0.18,
        transform: [{ scale: interpolate(progress.value, [0, 1], [0.85, 1.25], Extrapolation.CLAMP) }],
    }));

    const ringStyle = useAnimatedStyle(() => ({ opacity: ember.value * 0.6 }));
    const headerGlowStyle = useAnimatedStyle(() => ({ opacity: ember.value * 0.85 }));
    const titleStyle = useAnimatedStyle(() => ({
        transform: [
            { translateY: (shimmer.value - 0.5) * 1.4 },
            { scaleY: 1 + shimmer.value * 0.012 },
        ],
    }));
    const labelStyle = useAnimatedStyle(() => ({
        opacity: labelIn.value,
        transform: [
            { translateY: (1 - labelIn.value) * 7 },
            { scale: 0.94 + labelIn.value * 0.06 },
        ],
    }));

    const a11yValueText = useMemo(
        () => `${translateUiString(meta.label)} — ${translateUiString(meta.tagline)}`,
        [meta.label, meta.tagline],
    );

    return (
        <Modal visible={visible} transparent statusBarTranslucent animationType="fade" onRequestClose={onDismiss}>
            <Pressable
                style={styles.backdrop}
                onPress={onDismiss}
                accessibilityRole="button"
                accessibilityLabel="Close"
            />
            <View style={styles.wrap} pointerEvents="box-none">
                <View style={styles.card}>
                    <LinearGradient
                        colors={['#3b1206', '#0a0a0a']}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.header}
                    >
                        <Animated.View pointerEvents="none" style={[styles.headerGlow, headerGlowStyle]}>
                            <LinearGradient
                                colors={['rgba(220,38,38,0)', 'rgba(220,38,38,0.42)']}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 0, y: 1 }}
                                style={styles.headerGlowFill}
                            />
                        </Animated.View>
                        <View style={styles.headerRow}>
                            <View style={styles.badge}>
                                <Flame size={18} color="#F97316" />
                            </View>
                            <Pressable
                                onPress={onDismiss}
                                hitSlop={12}
                                accessibilityRole="button"
                                accessibilityLabel="Close"
                            >
                                <X size={20} color="#9CA3AF" />
                            </Pressable>
                        </View>
                        <Animated.View style={titleStyle}>
                            <Text style={styles.title}>How hot can you handle it?</Text>
                        </Animated.View>
                        <Text style={styles.body}>
                            Slide it up. Atlas uses your real numbers either way.
                        </Text>
                    </LinearGradient>

                    <View style={styles.sliderSection}>
                        <View
                            style={styles.trackWrap}
                            onLayout={handleTrackLayout}
                            accessible
                            accessibilityRole="adjustable"
                            accessibilityLabel={translateUiString('Roast intensity')}
                            accessibilityHint={translateUiString('Swipe up or down to change how hard Atlas roasts you')}
                            accessibilityValue={{ min: 1, max: 4, now: level, text: a11yValueText }}
                            accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
                            onAccessibilityAction={handleA11yAction}
                            {...pan.panHandlers}
                        >
                            <View style={styles.segmentRow} pointerEvents="none">
                                {SEGMENT_COLORS.map((colors, i) => (
                                    <HeatSegment
                                        key={i}
                                        index={i}
                                        progress={progress}
                                        segW={segW}
                                        colors={colors}
                                    />
                                ))}
                            </View>

                            {/* Fire box: one translateX carries the halo, the thumb and every flame. */}
                            <Animated.View
                                pointerEvents="none"
                                style={[styles.cluster, clusterStyle]}
                            >
                                <Animated.View style={[styles.halo, haloStyle]} />
                                <Animated.View style={[styles.thumb, thumbStyle]}>
                                    <LinearGradient
                                        colors={['#FDBA74', '#F97316']}
                                        start={{ x: 0, y: 0 }}
                                        end={{ x: 1, y: 1 }}
                                        style={styles.thumbFill}
                                    >
                                        <Flame size={15} color="#0B1220" fill="#0B1220" strokeWidth={1.5} />
                                    </LinearGradient>
                                </Animated.View>
                                {FLAME_SLOTS.map((slot, i) => (
                                    <FlameSprite
                                        key={i}
                                        slot={slot}
                                        index={i}
                                        level={level}
                                        active={visible}
                                        animate={animate}
                                    />
                                ))}
                            </Animated.View>
                        </View>

                        <View style={styles.stopsRow}>
                            {LEVELS.map((lvl, i) => (
                                <Pressable
                                    key={lvl}
                                    style={styles.stop}
                                    onPress={() => commitLevel(lvl, true)}
                                    accessibilityRole="button"
                                    accessibilityLabel={fillTokens(
                                        translateUiString('Set roast level to {level}'),
                                        { '{level}': translateUiString(ROAST_LEVEL_META[lvl].label) },
                                    )}
                                >
                                    <Text
                                        style={[
                                            styles.stopText,
                                            { textAlign: STOP_ALIGN[i] },
                                            lvl === level && styles.stopTextOn,
                                        ]}
                                        numberOfLines={1}
                                    >
                                        {ROAST_LEVEL_META[lvl].label}
                                    </Text>
                                </Pressable>
                            ))}
                        </View>

                        <Animated.View style={[styles.labelBlock, labelStyle]}>
                            <Animated.Text style={styles.levelLabel}>
                                {translateUiString(meta.label)}
                            </Animated.Text>
                            <Animated.Text style={styles.levelTagline}>
                                {translateUiString(meta.tagline)}
                            </Animated.Text>
                        </Animated.View>
                    </View>

                    <View style={styles.actions}>
                        <Pressable
                            onPress={() => onConfirm(level)}
                            accessibilityRole="button"
                            accessibilityLabel={isMaxHeat ? 'Do your worst' : 'Roast me'}
                        >
                            <LinearGradient
                                colors={CTA_GRADIENT[level]}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                style={styles.primaryBtn}
                            >
                                <Flame size={16} color="#0B1220" fill="#0B1220" strokeWidth={1.5} />
                                <Text style={styles.primaryText}>
                                    {isMaxHeat ? 'Do your worst' : 'Roast me'}
                                </Text>
                            </LinearGradient>
                        </Pressable>
                        <Pressable
                            style={styles.secondaryBtn}
                            onPress={onDismiss}
                            accessibilityRole="button"
                            accessibilityLabel="Not today"
                        >
                            <Text style={styles.secondaryText}>Not today</Text>
                        </Pressable>
                    </View>

                    {/* Ember ring — absolute, but its bounds match the card and it
                        carries its own radius, so it needs no clipping. */}
                    <Animated.View pointerEvents="none" style={[styles.emberRing, ringStyle]} />
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    backdrop: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(0,0,0,0.7)',
    },
    wrap: {
        flex: 1,
        justifyContent: 'center',
        paddingHorizontal: 24,
    },
    card: {
        backgroundColor: '#0a0a0a',
        borderRadius: 20,
        borderWidth: 1,
        borderColor: 'rgba(249,115,22,0.28)',
        overflow: 'hidden',
    },
    header: {
        padding: 20,
        paddingBottom: 18,
    },
    headerGlow: {
        position: 'absolute',
        left: 0,
        right: 0,
        top: 0,
        bottom: 0,
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        overflow: 'hidden',
    },
    headerGlowFill: {
        flex: 1,
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 12,
    },
    badge: {
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(249,115,22,0.14)',
    },
    title: {
        fontSize: 20,
        color: '#F9FAFB',
        fontFamily: 'Inter_700Bold',
        marginBottom: 6,
    },
    body: {
        fontSize: 14,
        lineHeight: 20,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
    },
    sliderSection: {
        paddingHorizontal: 16,
        paddingTop: 4,
    },
    trackWrap: {
        paddingHorizontal: PAD,
        paddingTop: TRACK_TOP,
        paddingBottom: TRACK_BOTTOM,
    },
    segmentRow: {
        flexDirection: 'row',
        gap: SEG_GAP,
        height: TRACK_H,
    },
    segmentSlot: {
        flex: 1,
        height: TRACK_H,
        borderRadius: TRACK_H / 2,
        backgroundColor: '#1F2937',
        overflow: 'hidden',
    },
    segmentFill: {
        flex: 1,
        borderRadius: TRACK_H / 2,
        overflow: 'hidden',
    },
    segmentGradient: {
        flex: 1,
    },
    cluster: {
        // bottom 0 + THUMB_BOTTOM lands the thumb centre on the track centre
        // (TRACK_BOTTOM + TRACK_H / 2), while keeping the halo inside the box.
        position: 'absolute',
        left: PAD - CLUSTER_W / 2,
        bottom: TRACK_BOTTOM + TRACK_H / 2 - THUMB / 2 - THUMB_BOTTOM,
        width: CLUSTER_W,
        height: CLUSTER_H,
    },
    halo: {
        position: 'absolute',
        bottom: 0,
        left: CLUSTER_W / 2 - 20,
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: '#F97316',
    },
    thumb: {
        position: 'absolute',
        bottom: THUMB_BOTTOM,
        left: CLUSTER_W / 2 - THUMB / 2,
        width: THUMB,
        height: THUMB,
        borderRadius: THUMB / 2,
        overflow: 'hidden',
    },
    thumbFill: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    flame: {
        position: 'absolute',
    },
    stopsRow: {
        flexDirection: 'row',
        paddingHorizontal: PAD,
        marginTop: -6,
    },
    stop: {
        flex: 1,
        paddingVertical: 6,
    },
    stopText: {
        fontSize: 11,
        color: '#6B7280',
        fontFamily: 'Inter_600SemiBold',
        textAlign: 'center',
    },
    stopTextOn: {
        color: '#F97316',
    },
    labelBlock: {
        alignItems: 'center',
        paddingTop: 10,
        paddingBottom: 4,
    },
    levelLabel: {
        fontSize: 22,
        color: '#F9FAFB',
        fontFamily: 'Inter_700Bold',
    },
    levelTagline: {
        marginTop: 2,
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
    },
    actions: {
        padding: 16,
        gap: 8,
    },
    primaryBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        borderRadius: 14,
        paddingVertical: 14,
    },
    primaryText: {
        color: '#0B1220',
        fontSize: 15,
        fontFamily: 'Inter_700Bold',
    },
    secondaryBtn: {
        alignItems: 'center',
        paddingVertical: 12,
    },
    secondaryText: {
        color: '#6B7280',
        fontSize: 14,
        fontFamily: 'Inter_600SemiBold',
    },
    emberRing: {
        position: 'absolute',
        left: 0,
        right: 0,
        top: 0,
        bottom: 0,
        borderRadius: 20,
        borderWidth: 1.5,
        borderColor: '#F97316',
    },
});
