// components/pro/ProWelcomeModal.tsx
//
// Full-screen Stash Pro welcome. Ported 1:1 from the Claude Design export
// ("Stash Pro Welcome.dc.html"), following the house convention set by
// components/animations/GoalReachedCelebration.tsx: ONE clamped linear master
// clock, every element derived from it in a worklet, transform + opacity only.
//
// ~2.9s sequence: ambient glow blooms → three financial bars rise and converge
// into the centre → the coin lands with a squash-and-settle → impact pulse →
// the gold ring traces → the crown draws → a restrained fragment burst → the
// copy and actions cascade in.
//
// Personalisation (differs from the source export): the coin's static "S" glyph
// is replaced by the user's profile picture, so it reads as a medallion struck
// for them — the emerald gradient becomes the bezel. Fallback chain is
// avatar → first initial → "S", so a user with no photo and no name still gets
// the original design rather than a broken image or avatarInitial's "?".
//
// Unlike the other one-shot celebrations this screen is INTERACTIVE (it owns the
// primary CTA into the Pro features sheet), so it does not auto-dismiss.

import React, { useId } from 'react';
import { Image, Modal, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
    Easing,
    runOnJS,
    useAnimatedProps,
    useAnimatedStyle,
    useReducedMotion,
    useSharedValue,
    withTiming,
    type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, Path, RadialGradient, Stop } from 'react-native-svg';
import {
    Activity,
    Landmark,
    Mic,
    PhoneCall,
    Receipt,
    Sparkles,
    TrendingUp,
    type LucideIcon,
} from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { translateUiString } from '../../lib/i18n/translationStore';
import type { ProWelcomePlan } from '../../lib/proWelcome';
import { getProFeatures } from '../../lib/proFeatures';

/* ---------------------------------------------------------------- palette */

const BG = '#111827';
const MINT = '#34D8A4';
const EM = '#10B981';
const EM_D = '#059669';
const GOLD = '#FBBF24';
const GOLD_L = '#FCD34D';
const CREAM = '#F3E4C0';
const BLUE = '#60A5FA';
const BLUE_L = '#93C5FD';
const MUTED = '#9CA3AF';
const SHEET_BG = '#1F2937';
const CTA_LABEL = '#04241A';

/* -------------------------------------------------------------- geometry */

const STAGE_W = 220;
const STAGE_H = 250;
const CLUSTER = 160;      // coin/ring cluster box
const COIN = 116;
const AVATAR = 92;        // leaves a ~12px bezel of coin gradient all round
const RING_R = 66;
const RING_C = 2 * Math.PI * RING_R;

// Analytic length of the crown path below. react-native-svg has no
// getTotalLength(), and the path is static, so it is computed once by hand:
//   (6,40)→(18,15) √769 · →(30,31) 20 · →(36,8) √565 · →(42,31) √565
//   · →(54,15) 20 · →(66,40) √769 · Z 60   =  203.0011…
const CROWN_PATH = 'M6 40 L18 15 L30 31 L36 8 L42 31 L54 15 L66 40 Z';
const CROWN_LEN = 203.002;

const BARS = [
    { left: 52, top: 40, h: 52, from: GOLD_L, to: GOLD, cx: 57.5 },
    { left: 74, top: 28, h: 72, from: GOLD_L, to: GOLD, cx: 79.5 },
    { left: 96, top: 48, h: 44, from: BLUE_L, to: BLUE, cx: 101.5 },
];
// The first bar is emerald in the source export; kept distinct from the gold
// middle bar so the trio reads as three different money streams.
BARS[0].from = MINT;
BARS[0].to = EM;

const FRAGS = [
    { dx: -46, dy: -58, s: 6, c: GOLD },
    { dx: 42, dy: -64, s: 5, c: CREAM },
    { dx: -66, dy: -16, s: 7, c: CREAM },
    { dx: 64, dy: -6, s: 6, c: GOLD },
    { dx: -30, dy: 46, s: 5, c: CREAM },
    { dx: 34, dy: 42, s: 6, c: GOLD },
    { dx: 2, dy: -80, s: 5, c: CREAM },
];

/* ------------------------------------------------- worklet easing helpers */

function clamp(x: number, a: number, b: number) { 'worklet'; return Math.max(a, Math.min(b, x)); }
function seg(t: number, s: number, d: number) { 'worklet'; return clamp((t - s) / d, 0, 1); }
function lerp(a: number, b: number, p: number) { 'worklet'; return a + (b - a) * p; }
function eOut(p: number) { 'worklet'; return 1 - Math.pow(1 - p, 3); }
function eIn(p: number) { 'worklet'; return p * p * p; }

/* ------------------------------------------------------------ sheet data */

// The source export shipped four invented features; per product direction the
// sheet is populated from the real Pro catalogue instead, which is explicitly
// ordered by perceived value.
const VISIBLE_FEATURES = getProFeatures();
const SHEET_FEATURES = VISIBLE_FEATURES.slice(0, 4);
const MORE_COUNT = VISIBLE_FEATURES.length - SHEET_FEATURES.length;

// Only the icons the top slice can currently use; anything else degrades to
// Sparkles rather than crashing on a missing export.
const ICONS: Record<string, LucideIcon> = {
    Sparkles, Mic, PhoneCall, Landmark, Receipt, TrendingUp, Activity,
};

/* ------------------------------------------------------------ sub-pieces */

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedPath = Animated.createAnimatedComponent(Path);

function Bar({ t, i, reduced }: { t: SharedValue<number>; i: number; reduced: boolean }) {
    const b = BARS[i];
    const delay = 120 + i * 85;
    const style = useAnimatedStyle(() => {
        if (reduced) return { opacity: 0 };
        const p = seg(t.value, delay, 980);
        // rise (0→.24) · hold (→.5) · converge into the coin (→1)
        if (p < 0.24) {
            const e = eOut(p / 0.24);
            return {
                opacity: e,
                transform: [{ translateY: lerp(14, 0, e) }, { scaleY: lerp(0.35, 1, e) }],
            };
        }
        if (p < 0.5) return { opacity: 1, transform: [{ translateY: 0 }, { scaleY: 1 }] };
        const e = eIn((p - 0.5) / 0.5);
        return {
            opacity: 1 - e,
            transform: [
                { translateX: lerp(0, 80 - b.cx, e) },
                { translateY: lerp(0, -4, e) },
                { scaleY: lerp(1, 0.2, e) },
                { scaleX: lerp(1, 0.5, e) },
            ],
        };
    });
    return (
        <Animated.View style={[{ position: 'absolute', left: b.left, top: b.top, width: 11, height: b.h }, style]}>
            <LinearGradient colors={[b.from, b.to]} style={styles.barFill} />
        </Animated.View>
    );
}

function Frag({ t, i, reduced }: { t: SharedValue<number>; i: number; reduced: boolean }) {
    const f = FRAGS[i];
    const delay = 1760 + i * 18;
    const style = useAnimatedStyle(() => {
        if (reduced) return { opacity: 0 };
        const p = seg(t.value, delay, 720);
        if (p <= 0) return { opacity: 0, transform: [{ scale: 0.2 }] };
        if (p < 0.55) {
            const e = eOut(p / 0.55);
            return {
                opacity: clamp(p / 0.04, 0, 1),
                transform: [
                    { translateX: lerp(0, f.dx, e) },
                    { translateY: lerp(0, f.dy, e) },
                    { scale: lerp(0.2, 1, e) },
                ],
            };
        }
        const e = (p - 0.55) / 0.45;
        return {
            opacity: 1 - e,
            transform: [
                { translateX: lerp(f.dx, f.dx * 1.18, e) },
                { translateY: lerp(f.dy, f.dy * 1.18, e) },
                { scale: lerp(1, 0.5, e) },
            ],
        };
    });
    return (
        <Animated.View
            style={[
                {
                    position: 'absolute',
                    left: CLUSTER / 2 - f.s / 2,
                    top: CLUSTER / 2 - f.s / 2,
                    width: f.s,
                    height: f.s,
                    borderRadius: f.s / 2,
                    backgroundColor: f.c,
                },
                style,
            ]}
        />
    );
}

/** The coin face: avatar → initial → "S". */
function CoinFace({ avatarUrl, initial }: { avatarUrl: string | null; initial: string | null }) {
    const [failed, setFailed] = React.useState(false);
    const showAvatar = !!avatarUrl && !failed;

    if (showAvatar) {
        return (
            <Image
                source={{ uri: avatarUrl as string }}
                style={styles.avatar}
                onError={() => setFailed(true)}
                accessibilityIgnoresInvertColors
            />
        );
    }
    return (
        <Text style={styles.coinGlyph} translate={false}>
            {initial ?? 'S'}
        </Text>
    );
}

/* ------------------------------------------------------------------ main */

export function ProWelcomeModal({
    visible,
    firstName,
    avatarUrl,
    initial,
    plan,
    onExplore,
    onDismiss,
}: {
    visible: boolean;
    /** Real first name, already trimmed/validated. Null → un-personalised copy. */
    firstName: string | null;
    avatarUrl: string | null;
    /** Uppercased first letter for the coin fallback. Null → the "S" brand mark. */
    initial: string | null;
    /**
     * Which Pro product was bought, when it is known. Only the sub-line reads
     * it: the one-time Lifetime plan gets "yours for good" instead of copy that
     * implies something to renew. Undefined → the standard celebration.
     */
    plan?: ProWelcomePlan;
    /** Fired when the user opens the features sheet (counts as "acted"). */
    onExplore?: () => void;
    /** Fired once the dismiss animation has finished. */
    onDismiss: (action: 'explored' | 'continued') => void;
}) {
    const reducedPref = useReducedMotion();
    const reduced = !!reducedPref;
    const insets = useSafeAreaInsets();
    const { width: W, height: H } = useWindowDimensions();

    // Gradient ids must be unique per mount — react-native-svg resolves url(#id)
    // against a shared registry, so a static id can be captured by another
    // component's def. Same guard as components/ScoreRing.tsx:48.
    const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
    const G1 = `pw1${uid}`, G2 = `pw2${uid}`, G3 = `pw3${uid}`, GCOIN = `pwc${uid}`;

    const END = reduced ? 1100 : 2900;
    const t = useSharedValue(0);
    const sheet = useSharedValue(0);   // 0 closed → 1 open
    const exit = useSharedValue(0);    // 0 present → 1 dismissed

    const [sheetOpen, setSheetOpen] = React.useState(false);
    // Latches the action so the dismiss callback reports what the user actually
    // did, even though both routes end in the same exit animation.
    const actionRef = React.useRef<'explored' | 'continued'>('continued');

    React.useEffect(() => {
        if (!visible) return;
        t.value = 0;
        exit.value = 0;
        sheet.value = 0;
        setSheetOpen(false);
        actionRef.current = 'continued';
        t.value = withTiming(END, { duration: END, easing: Easing.linear });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [visible]);

    /* --- timings (two variants; plain numbers so the worklets stay simple) */
    const D_GLOW = 0,              U_GLOW = reduced ? 420 : 640;
    const D_COIN = reduced ? 80 : 760,    U_COIN = reduced ? 360 : 660;
    const D_IMPACT = 1220,         U_IMPACT = 560;
    const D_RING = reduced ? 220 : 1260,  U_RING = reduced ? 300 : 640;
    const D_CROWN = reduced ? 300 : 1560, U_CROWN = reduced ? 320 : 580;
    const D_HEAD = reduced ? 500 : 1840;
    const D_SUB = reduced ? 580 : 2000;
    const D_BADGE = reduced ? 420 : 2140;
    const D_CTA = reduced ? 660 : 2300;
    const D_SEC = reduced ? 740 : 2460;
    const U_SEC = reduced ? 340 : 420;

    /* --------------------------------------------------------- animations */

    const glowStyle = useAnimatedStyle(() => {
        const e = eOut(seg(t.value, D_GLOW, U_GLOW));
        return { opacity: e * 0.92, transform: [{ scale: lerp(0.9, 1, e) }] };
    });

    const coinStyle = useAnimatedStyle(() => {
        const p = seg(t.value, D_COIN, U_COIN);
        if (reduced) {
            return { opacity: p, transform: [{ scale: lerp(0.9, 1, eOut(p)) }] };
        }
        // land → squash → rebound → settle
        let sx: number, sy: number;
        if (p < 0.55) { const e = eOut(p / 0.55); sx = sy = lerp(0.2, 1.12, e); }
        else if (p < 0.7) { const e = (p - 0.55) / 0.15; sx = lerp(1.12, 1.14, e); sy = lerp(1.12, 0.9, e); }
        else if (p < 0.85) { const e = (p - 0.7) / 0.15; sx = lerp(1.14, 0.97, e); sy = lerp(0.9, 1.05, e); }
        else { const e = (p - 0.85) / 0.15; sx = lerp(0.97, 1, e); sy = lerp(1.05, 1, e); }
        return { opacity: clamp(p * 12, 0, 1), transform: [{ scaleX: sx }, { scaleY: sy }] };
    });

    const impactStyle = useAnimatedStyle(() => {
        if (reduced) return { opacity: 0 };
        const p = seg(t.value, D_IMPACT, U_IMPACT);
        if (p <= 0) return { opacity: 0, transform: [{ scale: 0.55 }] };
        const e = eOut(p);
        return { opacity: 0.55 * (1 - p), transform: [{ scale: lerp(0.55, 1.75, e) }] };
    });

    const ringProps = useAnimatedProps(() => {
        const p = seg(t.value, D_RING, U_RING);
        if (reduced) return { strokeDashoffset: 0, strokeOpacity: p };
        return {
            strokeDashoffset: RING_C * (1 - eOut(clamp((p - 0.08) / 0.92, 0, 1))),
            strokeOpacity: clamp(p / 0.08, 0, 1),
        };
    });

    const crownProps = useAnimatedProps(() => {
        const p = seg(t.value, D_CROWN, U_CROWN);
        if (reduced) return { strokeDashoffset: 0, strokeOpacity: p };
        return {
            strokeDashoffset: CROWN_LEN * (1 - eOut(clamp((p - 0.12) / 0.88, 0, 1))),
            strokeOpacity: clamp(p / 0.12, 0, 1),
        };
    });

    const crownStyle = useAnimatedStyle(() => {
        if (!reduced) return { opacity: 1, transform: [{ translateY: 0 }] };
        const e = eOut(seg(t.value, D_CROWN, U_CROWN));
        return { opacity: e, transform: [{ translateY: lerp(6, 0, e) }] };
    });

    // Written out rather than generated by a helper: useAnimatedStyle is a hook,
    // so calling it from a plain factory trips react-hooks/rules-of-hooks.
    const headStyle = useAnimatedStyle(() => {
        const e = eOut(seg(t.value, D_HEAD, 520));
        return { opacity: e, transform: [{ translateY: lerp(18, 0, e) }] };
    });
    const subStyle = useAnimatedStyle(() => {
        const e = eOut(seg(t.value, D_SUB, 520));
        return { opacity: e, transform: [{ translateY: lerp(18, 0, e) }] };
    });
    const ctaStyle = useAnimatedStyle(() => {
        const e = eOut(seg(t.value, D_CTA, 520));
        return { opacity: e, transform: [{ translateY: lerp(18, 0, e) }] };
    });
    const badgeStyle = useAnimatedStyle(() => {
        const e = eOut(seg(t.value, D_BADGE, 520));
        return { opacity: e, transform: [{ scale: lerp(0.86, 1, e) }, { translateY: lerp(8, 0, e) }] };
    });
    const secStyle = useAnimatedStyle(() => ({ opacity: seg(t.value, D_SEC, U_SEC) }));

    // Exit: the whole welcome layer lifts and fades.
    const welcomeStyle = useAnimatedStyle(() => ({
        opacity: 1 - exit.value,
        transform: [{ translateY: -10 * exit.value }],
    }));

    const backdropStyle = useAnimatedStyle(() => ({ opacity: sheet.value }));
    const sheetStyle = useAnimatedStyle(() => ({
        transform: [{ translateY: (1 - sheet.value) * 520 }],
    }));

    /* ------------------------------------------------------------ actions */

    const finish = React.useCallback(() => {
        onDismiss(actionRef.current);
    }, [onDismiss]);

    const runExit = React.useCallback(() => {
        exit.value = withTiming(1, { duration: 380, easing: Easing.in(Easing.quad) }, (done) => {
            if (done) runOnJS(finish)();
        });
    }, [exit, finish]);

    const openSheet = React.useCallback(() => {
        actionRef.current = 'explored';
        onExplore?.();
        setSheetOpen(true);
        sheet.value = withTiming(1, { duration: 380, easing: Easing.out(Easing.back(1.2)) });
    }, [onExplore, sheet]);

    const closeSheet = React.useCallback((then?: () => void) => {
        sheet.value = withTiming(0, { duration: 280, easing: Easing.in(Easing.quad) }, (done) => {
            if (done) {
                runOnJS(setSheetOpen)(false);
                if (then) runOnJS(then)();
            }
        });
    }, [sheet]);

    const onContinue = React.useCallback(() => {
        if (sheetOpen) closeSheet(runExit);
        else runExit();
    }, [sheetOpen, closeSheet, runExit]);

    if (!visible) return null;

    /* ------------------------------------------------------------- render */

    const headline = firstName ? (
        <>
            <Text translate={false} style={styles.h1}>{firstName}, </Text>
            <Text style={styles.h1}>you&rsquo;re now a Stash </Text>
            <Text style={[styles.h1, styles.h1Gold]}>Pro</Text>
            <Text style={styles.h1}> member</Text>
        </>
    ) : (
        <>
            <Text style={styles.h1}>You&rsquo;re now a Stash </Text>
            <Text style={[styles.h1, styles.h1Gold]}>Pro</Text>
            <Text style={styles.h1}> member</Text>
        </>
    );

    return (
        <Modal visible transparent={false} statusBarTranslucent animationType="fade" onRequestClose={onContinue}>
            <View style={styles.root}>
                {/* ambient glows */}
                <Animated.View style={[StyleSheet.absoluteFill, glowStyle]} pointerEvents="none">
                    <Svg width={W} height={H}>
                        <Defs>
                            <RadialGradient id={G1} cx="50%" cy="50%" r="50%">
                                <Stop offset="0%" stopColor={EM} stopOpacity={0.22} />
                                <Stop offset="42%" stopColor={EM} stopOpacity={0.05} />
                                <Stop offset="66%" stopColor={EM} stopOpacity={0} />
                            </RadialGradient>
                            <RadialGradient id={G2} cx="50%" cy="50%" r="50%">
                                <Stop offset="0%" stopColor={MINT} stopOpacity={0.14} />
                                <Stop offset="62%" stopColor={MINT} stopOpacity={0} />
                            </RadialGradient>
                            <RadialGradient id={G3} cx="50%" cy="50%" r="50%">
                                <Stop offset="0%" stopColor={EM_D} stopOpacity={0.16} />
                                <Stop offset="64%" stopColor={EM_D} stopOpacity={0} />
                            </RadialGradient>
                        </Defs>
                        <Circle cx={W / 2} cy={H * 0.34} r={260} fill={`url(#${G1})`} />
                        <Circle cx={W / 2} cy={H * -0.08} r={170} fill={`url(#${G2})`} />
                        <Ellipse cx={W / 2} cy={H * 1.14} rx={230} ry={150} fill={`url(#${G3})`} />
                    </Svg>
                </Animated.View>

                {/* welcome layer */}
                <Animated.View
                    style={[
                        styles.welcome,
                        { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 24 },
                        welcomeStyle,
                    ]}
                >
                    <View style={styles.stageWrap}>
                        <View style={styles.stage}>
                            {/* crown */}
                            <Animated.View style={[styles.crownWrap, crownStyle]}>
                                <Svg width={82} height={52} viewBox="0 0 72 46">
                                    <AnimatedPath
                                        d={CROWN_PATH}
                                        fill="rgba(251,191,36,0.06)"
                                        stroke={GOLD}
                                        strokeWidth={2.4}
                                        strokeLinejoin="round"
                                        strokeLinecap="round"
                                        strokeDasharray={CROWN_LEN}
                                        animatedProps={crownProps}
                                    />
                                    <Circle cx={36} cy={6} r={2.4} fill={GOLD} />
                                </Svg>
                            </Animated.View>

                            {/* coin + ring cluster */}
                            <View style={styles.cluster}>
                                <Svg width={CLUSTER} height={CLUSTER} style={StyleSheet.absoluteFill}>
                                    <AnimatedCircle
                                        cx={80}
                                        cy={80}
                                        r={RING_R}
                                        fill="none"
                                        stroke={GOLD}
                                        strokeWidth={2.2}
                                        strokeLinecap="round"
                                        strokeDasharray={RING_C}
                                        animatedProps={ringProps}
                                        transform="rotate(-90 80 80)"
                                    />
                                </Svg>

                                <Animated.View style={[styles.impact, impactStyle]} pointerEvents="none" />

                                {BARS.map((_, i) => <Bar key={`bar${i}`} t={t} i={i} reduced={reduced} />)}

                                <Animated.View style={[styles.coin, coinStyle]}>
                                    <Svg width={COIN} height={COIN} style={StyleSheet.absoluteFill}>
                                        <Defs>
                                            <RadialGradient id={GCOIN} cx="38%" cy="30%" r="72%">
                                                <Stop offset="0%" stopColor={MINT} />
                                                <Stop offset="46%" stopColor={EM} />
                                                <Stop offset="100%" stopColor={EM_D} />
                                            </RadialGradient>
                                        </Defs>
                                        <Circle cx={COIN / 2} cy={COIN / 2} r={COIN / 2} fill={`url(#${GCOIN})`} />
                                    </Svg>
                                    <CoinFace avatarUrl={avatarUrl} initial={initial} />
                                    <View style={styles.coinHairline} pointerEvents="none" />
                                </Animated.View>

                                {FRAGS.map((_, i) => <Frag key={`frag${i}`} t={t} i={i} reduced={reduced} />)}
                            </View>
                        </View>
                    </View>

                    {/* copy */}
                    <View style={styles.copy}>
                        <Animated.View style={[styles.badge, badgeStyle]}>
                            <View style={styles.badgeDot} />
                            <Text style={styles.badgeText}>PRO ACTIVE</Text>
                        </Animated.View>
                        <Animated.Text style={[styles.h1, headStyle]} accessibilityRole="header">
                            {headline}
                        </Animated.Text>
                        <Animated.View style={subStyle}>
                            <Text style={styles.sub}>
                                {plan === 'lifetime'
                                    ? translateUiString('Stash Pro is yours for good. Nothing renews.')
                                    : 'Your personal AI financial team is ready.'}
                            </Text>
                        </Animated.View>
                    </View>

                    {/* actions */}
                    <View style={styles.actions}>
                        <Animated.View style={ctaStyle}>
                            <Pressable
                                onPress={openSheet}
                                accessibilityRole="button"
                                accessibilityLabel={translateUiString('Explore Stash Pro')}
                                style={({ pressed }) => [styles.cta, pressed && styles.ctaPressed]}
                            >
                                <LinearGradient
                                    colors={[MINT, EM, EM_D]}
                                    locations={[0, 0.48, 1]}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 1 }}
                                    style={StyleSheet.absoluteFill}
                                />
                                <Text style={styles.ctaText}>Explore Stash Pro</Text>
                            </Pressable>
                        </Animated.View>
                        <Animated.View style={secStyle}>
                            <Pressable
                                onPress={onContinue}
                                accessibilityRole="button"
                                accessibilityLabel={translateUiString('Continue to dashboard')}
                                style={styles.secondary}
                            >
                                <Text style={styles.secondaryText}>Continue to dashboard</Text>
                            </Pressable>
                        </Animated.View>
                    </View>
                </Animated.View>

                {/* pro features sheet */}
                {sheetOpen && (
                    <View style={StyleSheet.absoluteFill}>
                        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]}>
                            <Pressable
                                style={StyleSheet.absoluteFill}
                                onPress={() => closeSheet()}
                                accessibilityRole="button"
                                accessibilityLabel={translateUiString('Close')}
                            />
                        </Animated.View>
                        <Animated.View
                            style={[styles.sheet, { paddingBottom: insets.bottom + 22 }, sheetStyle]}
                        >
                            <View style={styles.grabber} />
                            <View style={styles.sheetTitleRow}>
                                <Text style={styles.sheetTitle}>Stash Pro</Text>
                                <View style={styles.proPill}>
                                    <Text style={styles.proPillText}>PRO</Text>
                                </View>
                            </View>
                            <Text style={styles.sheetSub}>
                                Everything your AI financial team can now do for you.
                            </Text>

                            <View style={styles.featureList}>
                                {SHEET_FEATURES.map((f) => {
                                    const Icon = ICONS[f.icon] ?? Sparkles;
                                    return (
                                        <View key={f.key} style={styles.featureRow}>
                                            <View style={styles.featureIcon}>
                                                <Icon size={17} color={MINT} strokeWidth={2} />
                                            </View>
                                            <View style={styles.featureBody}>
                                                <Text style={styles.featureTitle}>{f.title}</Text>
                                                <Text style={styles.featureDesc}>{f.blurb}</Text>
                                            </View>
                                        </View>
                                    );
                                })}
                                {MORE_COUNT > 0 && (
                                    <Text style={styles.moreLine} translate={false}>
                                        {`+${MORE_COUNT} more included`}
                                    </Text>
                                )}
                            </View>

                            <Pressable
                                onPress={onContinue}
                                accessibilityRole="button"
                                accessibilityLabel={translateUiString('Continue to dashboard')}
                                style={({ pressed }) => [styles.sheetCta, pressed && styles.ctaPressed]}
                            >
                                <LinearGradient
                                    colors={[MINT, EM, EM_D]}
                                    locations={[0, 0.48, 1]}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 1 }}
                                    style={StyleSheet.absoluteFill}
                                />
                                <Text style={styles.ctaText}>Continue to dashboard</Text>
                            </Pressable>
                        </Animated.View>
                    </View>
                )}
            </View>
        </Modal>
    );
}

/* ---------------------------------------------------------------- styles */

const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: BG, overflow: 'hidden' },
    welcome: { flex: 1, paddingHorizontal: 28 },

    stageWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    stage: { width: STAGE_W, height: STAGE_H },

    crownWrap: { position: 'absolute', top: 2, left: (STAGE_W - 82) / 2, width: 82, height: 52 },
    cluster: { position: 'absolute', top: 74, left: (STAGE_W - CLUSTER) / 2, width: CLUSTER, height: CLUSTER },

    barFill: { flex: 1, borderRadius: 6 },

    impact: {
        position: 'absolute',
        left: (CLUSTER - COIN) / 2,
        top: (CLUSTER - COIN) / 2,
        width: COIN,
        height: COIN,
        borderRadius: COIN / 2,
        borderWidth: 2,
        borderColor: 'rgba(52,216,164,0.6)',
    },
    coin: {
        position: 'absolute',
        left: (CLUSTER - COIN) / 2,
        top: (CLUSTER - COIN) / 2,
        width: COIN,
        height: COIN,
        borderRadius: COIN / 2,
        backgroundColor: EM,
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: EM_D,
        shadowOpacity: 0.45,
        shadowRadius: 22,
        shadowOffset: { width: 0, height: 18 },
        elevation: 12,
    },
    coinHairline: {
        position: 'absolute',
        left: 11,
        top: 11,
        right: 11,
        bottom: 11,
        borderRadius: (COIN - 22) / 2,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.16)',
    },
    avatar: {
        width: AVATAR,
        height: AVATAR,
        borderRadius: AVATAR / 2,
        backgroundColor: '#1F2937',
        borderWidth: 1,
        borderColor: 'rgba(4,120,87,0.35)',
    },
    coinGlyph: {
        fontFamily: 'Inter_700Bold',
        fontWeight: '700',
        fontSize: 50,
        letterSpacing: -1,
        color: 'rgba(255,255,255,0.94)',
        textShadowColor: 'rgba(4,120,87,0.5)',
        textShadowOffset: { width: 0, height: 2 },
        textShadowRadius: 5,
    },

    copy: { alignItems: 'center', paddingHorizontal: 6 },
    badge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
        height: 28,
        paddingHorizontal: 13,
        marginBottom: 20,
        borderRadius: 999,
        backgroundColor: 'rgba(16,185,129,0.13)',
        borderWidth: 1,
        borderColor: 'rgba(16,185,129,0.42)',
    },
    badgeDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: MINT },
    badgeText: { fontFamily: 'Inter_700Bold', fontWeight: '700', fontSize: 11.5, letterSpacing: 1.6, color: MINT },

    h1: {
        fontFamily: 'Inter_700Bold',
        fontWeight: '700',
        fontSize: 27,
        lineHeight: 33,
        letterSpacing: -0.5,
        color: '#FFFFFF',
        textAlign: 'center',
    },
    h1Gold: { color: GOLD },
    sub: {
        fontFamily: 'Inter_400Regular',
        fontSize: 15,
        lineHeight: 23,
        color: MUTED,
        textAlign: 'center',
        marginTop: 14,
        maxWidth: 290,
    },

    actions: { marginTop: 36, gap: 6 },
    cta: {
        height: 56,
        borderRadius: 16,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: EM,
        shadowOpacity: 0.36,
        shadowRadius: 15,
        shadowOffset: { width: 0, height: 12 },
        elevation: 8,
    },
    ctaPressed: { transform: [{ scale: 0.975 }] },
    ctaText: { fontFamily: 'Inter_700Bold', fontWeight: '700', fontSize: 17, letterSpacing: -0.2, color: CTA_LABEL },
    secondary: { height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
    secondaryText: { fontFamily: 'Inter_400Regular', fontSize: 15, color: MUTED },

    backdrop: { backgroundColor: 'rgba(5,7,12,0.62)' },
    sheet: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: SHEET_BG,
        borderTopLeftRadius: 26,
        borderTopRightRadius: 26,
        paddingHorizontal: 26,
        paddingTop: 14,
    },
    grabber: { width: 38, height: 4, borderRadius: 999, backgroundColor: 'rgba(156,163,175,0.4)', alignSelf: 'center', marginBottom: 20 },
    sheetTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 },
    sheetTitle: { fontFamily: 'Inter_700Bold', fontWeight: '700', fontSize: 21, letterSpacing: -0.4, color: '#FFFFFF' },
    proPill: {
        height: 22,
        paddingHorizontal: 9,
        borderRadius: 999,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(251,191,36,0.14)',
        borderWidth: 1,
        borderColor: 'rgba(251,191,36,0.4)',
    },
    proPillText: { fontFamily: 'Inter_700Bold', fontWeight: '700', fontSize: 10.5, letterSpacing: 1, color: GOLD },
    sheetSub: { fontFamily: 'Inter_400Regular', fontSize: 13.5, lineHeight: 20, color: MUTED, marginBottom: 18 },

    featureList: { marginBottom: 22 },
    featureRow: {
        flexDirection: 'row',
        gap: 14,
        alignItems: 'flex-start',
        paddingVertical: 13,
        borderTopWidth: 1,
        borderTopColor: 'rgba(255,255,255,0.06)',
    },
    featureIcon: {
        width: 38,
        height: 38,
        borderRadius: 11,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(16,185,129,0.12)',
        borderWidth: 1,
        borderColor: 'rgba(16,185,129,0.3)',
    },
    featureBody: { flex: 1, minWidth: 0 },
    featureTitle: { fontFamily: 'Inter_600SemiBold', fontWeight: '600', fontSize: 14.5, color: '#FFFFFF' },
    featureDesc: { fontFamily: 'Inter_400Regular', fontSize: 12.5, lineHeight: 18, color: MUTED, marginTop: 2 },
    moreLine: {
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
        fontSize: 12.5,
        color: MINT,
        paddingTop: 13,
        borderTopWidth: 1,
        borderTopColor: 'rgba(255,255,255,0.06)',
    },

    sheetCta: {
        height: 54,
        borderRadius: 15,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: EM,
        shadowOpacity: 0.32,
        shadowRadius: 13,
        shadowOffset: { width: 0, height: 10 },
        elevation: 8,
    },
});
