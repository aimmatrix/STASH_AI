// A single emerald medallion turns in perspective, catches the light, and settles.
// One finite UI-thread clock drives the reveal; reduced motion uses a static face.

import React, { useId } from 'react';
import { Image, Modal, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
    Easing,
    runOnJS,
    cancelAnimation,
    useAnimatedStyle,
    useReducedMotion,
    useSharedValue,
    withTiming,
    type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import {
    Activity,
    Camera,
    ClipboardList,
    Landmark,
    Mic,
    PhoneCall,
    Receipt,
    Sparkles,
    Timer,
    TrendingUp,
    type LucideIcon,
} from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { translateUiString } from '../../lib/i18n/translationStore';
import type { ProWelcomePlan } from '../../lib/proWelcome';
import { accent, surface, text as textTokens } from '../../constants/designTokens';
import { getProFeatures } from '../../lib/proFeatures';

/* ---------------------------------------------------------------- palette */

const BG = surface.screen;
const MINT = accent.light;
const EM = accent.base;
const EM_D = accent.deep;
const INK = textTokens.primary;
const MUTED = textTokens.secondary;
const SHEET_BG = surface.card;
const CTA_LABEL = accent.onAccent;
const RIM = '#065F46';        // the medallion's edge, one step darker than the deep accent

/* -------------------------------------------------------------- geometry */

const STAGE_W = 220;
const STAGE_H = 204;
const CLUSTER = 160;      // medallion stage box
const COIN = 116;
const AVATAR = 92;        // leaves a ~12px bezel of coin gradient all round
const SHADOW_W = 128;
const SHADOW_H = 22;

/* ---------------------------------------------------------- celebration */

// The medallion has landed by ~1050ms; the burst fires then and is gone by the
// time the primary CTA settles, so it never competes with the copy.
const BURST_AT = 1050;
const BURST_DUR = 1500;
const GOLD = '#FCD34D';
const CREAM = '#F3E4C0';
const MINT_L = '#A7F3D0';

type Piece = {
    a: number;     // launch angle, degrees (0 = right, -90 = up)
    d: number;     // launch distance, px
    w: number;     // width
    h: number;     // height
    c: string;     // colour
    spin: number;  // total rotation, degrees
    delay: number; // stagger, ms
    r: number;     // corner radius
};

// Hand-laid rather than random: the same burst every time, weighted to the
// upper half so it reads as "up and out" and doesn't cover the copy below.
const PIECES: Piece[] = [
    { a: -118, d: 118, w: 9, h: 5, c: GOLD, spin: 540, delay: 0, r: 1.5 },
    { a: -96, d: 132, w: 6, h: 6, c: MINT_L, spin: -400, delay: 30, r: 3 },
    { a: -70, d: 122, w: 9, h: 5, c: CREAM, spin: 620, delay: 10, r: 1.5 },
    { a: -142, d: 104, w: 7, h: 7, c: MINT, spin: -360, delay: 45, r: 3.5 },
    { a: -44, d: 110, w: 8, h: 4, c: GOLD, spin: -520, delay: 25, r: 1.5 },
    { a: -160, d: 96, w: 9, h: 5, c: CREAM, spin: 460, delay: 60, r: 1.5 },
    { a: -22, d: 100, w: 6, h: 6, c: EM, spin: 380, delay: 55, r: 3 },
    { a: -84, d: 148, w: 5, h: 5, c: GOLD, spin: -700, delay: 70, r: 2.5 },
    { a: -128, d: 138, w: 8, h: 4, c: MINT_L, spin: 500, delay: 85, r: 1.5 },
    { a: -56, d: 140, w: 6, h: 6, c: CREAM, spin: -440, delay: 80, r: 3 },
    { a: -178, d: 92, w: 8, h: 4, c: MINT, spin: 600, delay: 100, r: 1.5 },
    { a: -4, d: 94, w: 9, h: 5, c: GOLD, spin: -480, delay: 95, r: 1.5 },
    { a: -104, d: 88, w: 5, h: 5, c: MINT_L, spin: 720, delay: 120, r: 2.5 },
    { a: -34, d: 126, w: 7, h: 7, c: CREAM, spin: 340, delay: 130, r: 3.5 },
    { a: -150, d: 120, w: 6, h: 6, c: GOLD, spin: -560, delay: 140, r: 3 },
    { a: 20, d: 84, w: 8, h: 4, c: MINT, spin: 420, delay: 150, r: 1.5 },
    { a: -200, d: 86, w: 8, h: 4, c: CREAM, spin: -380, delay: 160, r: 1.5 },
    { a: -76, d: 106, w: 6, h: 6, c: GOLD, spin: 640, delay: 175, r: 3 },
];
const GRAVITY = 58;   // px of fall over the burst, applied quadratically
/* ------------------------------------------------- worklet easing helpers */

function clamp(x: number, a: number, b: number) { 'worklet'; return Math.max(a, Math.min(b, x)); }
function seg(t: number, s: number, d: number) { 'worklet'; return clamp((t - s) / d, 0, 1); }
function lerp(a: number, b: number, p: number) { 'worklet'; return a + (b - a) * p; }
function eOut(p: number) { 'worklet'; return 1 - Math.pow(1 - p, 3); }
/** Cubic ease-out with a mild overshoot, so the turn settles rather than stops. */
function eBack(p: number) { 'worklet'; const c = 0.9; return 1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2); }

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
    Timer, ClipboardList, Sparkles, Camera, Mic, PhoneCall, Landmark, Receipt, TrendingUp, Activity,
};

/* ------------------------------------------------------------ sub-pieces */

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

/** One confetti piece, radiating from the medallion centre on the master clock. */
function Confetto({ t, i, reduced }: { t: SharedValue<number>; i: number; reduced: boolean }) {
    const p = PIECES[i];
    const rad = (p.a * Math.PI) / 180;
    const dx = Math.cos(rad) * p.d;
    const dy = Math.sin(rad) * p.d;
    const style = useAnimatedStyle(() => {
        if (reduced) return { opacity: 0 };
        const q = seg(t.value, BURST_AT + p.delay, BURST_DUR);
        if (q <= 0) return { opacity: 0 };
        const e = eOut(q);
        // Launch decelerates; gravity keeps pulling so the arc bends down.
        const x = dx * e;
        const y = dy * e + GRAVITY * q * q;
        const fadeIn = clamp(q / 0.06, 0, 1);
        const fadeOut = 1 - clamp((q - 0.55) / 0.45, 0, 1);
        return {
            opacity: fadeIn * fadeOut,
            transform: [
                { translateX: x },
                { translateY: y },
                { rotateZ: `${p.spin * q}deg` },
                { scale: lerp(0.4, 1, clamp(q / 0.2, 0, 1)) },
            ],
        };
    });
    return (
        <Animated.View
            style={[
                styles.confetto,
                { width: p.w, height: p.h, borderRadius: p.r, backgroundColor: p.c, marginLeft: -p.w / 2, marginTop: -p.h / 2 },
                style,
            ]}
        />
    );
}

/** Filled emerald button shared by the welcome layer and the sheet. */
function GradientCta({ label, onPress, style }: { label: string; onPress: () => void; style: object }) {
    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={translateUiString(label)}
            style={({ pressed }) => [style, pressed && styles.ctaPressed]}
        >
            <LinearGradient
                colors={[MINT, EM, EM_D]}
                locations={[0, 0.48, 1]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
            />
            <Text style={styles.ctaText}>{label}</Text>
        </Pressable>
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
    const G1 = `pw1${uid}`, G2 = `pw2${uid}`, G3 = `pw3${uid}`, GCOIN = `pwc${uid}`, GSHADOW = `pws${uid}`;

    const END = reduced ? 0 : 2625;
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
        return () => { cancelAnimation(t); cancelAnimation(exit); cancelAnimation(sheet); };
    }, [visible, END, t, exit, sheet]);

    /* --- timings (two variants; plain numbers so the worklets stay simple) */
    const D_HEAD = 1025, D_SUB = 1175, D_BADGE = 875;
    const D_CTA = 1350, D_SEC = 1500, U_SEC = 525;

    const glowStyle = useAnimatedStyle(() => ({
        opacity: reduced ? 0.55 : eOut(seg(t.value, 0, 1125)) * 0.55,
    }));
    const coinStyle = useAnimatedStyle(() => {
        const raw = reduced ? 1 : seg(t.value, 100, 1810);
        const p = eOut(raw);
        return {
            opacity: reduced ? 1 : seg(t.value, 100, 300),
            transform: [
                { perspective: 700 },
                { translateY: lerp(-24, 0, p) },
                { rotateY: `${lerp(-64, -8, eBack(raw))}deg` },
                { rotateX: `${lerp(18, 5, p)}deg` },
                { scale: lerp(0.88, 1, p) },
            ],
        };
    });
    // The edge sits behind the face on the receding (left) side and thins out
    // as the medallion turns to face the viewer.
    const rimStyle = useAnimatedStyle(() => {
        const p = reduced ? 1 : eOut(seg(t.value, 100, 1810));
        return { transform: [{ translateX: lerp(-9, -3, p) }, { translateY: lerp(1, 3, p) }] };
    });
    const shadowStyle = useAnimatedStyle(() => {
        const p = reduced ? 1 : eOut(seg(t.value, 100, 1810));
        return { opacity: p, transform: [{ scaleX: lerp(0.55, 1, p) }] };
    });
    // A single ring expands from the medallion as it lands, right before the
    // confetti leaves it: the "impact" the burst is a consequence of.
    const pulseStyle = useAnimatedStyle(() => {
        if (reduced) return { opacity: 0 };
        const q = seg(t.value, BURST_AT - 80, 720);
        const e = eOut(q);
        return {
            opacity: q <= 0 ? 0 : 0.55 * (1 - e),
            transform: [{ scale: lerp(0.9, 2.3, e) }],
        };
    });
    const sheenStyle = useAnimatedStyle(() => {
        const p = seg(t.value, 600, 1438);
        return {
            opacity: reduced ? 0 : Math.sin(p * Math.PI) * 0.42,
            transform: [{ translateX: lerp(-120, 140, p) }, { rotateZ: '-22deg' }],
        };
    });

    // Written out rather than generated by a helper: useAnimatedStyle is a hook,
    // so calling it from a plain factory trips react-hooks/rules-of-hooks.
    const headStyle = useAnimatedStyle(() => {
        const e = reduced ? 1 : eOut(seg(t.value, D_HEAD, 520));
        return { opacity: e, transform: [{ translateY: lerp(18, 0, e) }] };
    });
    const subStyle = useAnimatedStyle(() => {
        const e = reduced ? 1 : eOut(seg(t.value, D_SUB, 520));
        return { opacity: e, transform: [{ translateY: lerp(18, 0, e) }] };
    });
    const ctaStyle = useAnimatedStyle(() => {
        const e = reduced ? 1 : eOut(seg(t.value, D_CTA, 520));
        return { opacity: e, transform: [{ translateY: lerp(18, 0, e) }] };
    });
    const badgeStyle = useAnimatedStyle(() => {
        const e = reduced ? 1 : eOut(seg(t.value, D_BADGE, 520));
        return { opacity: e, transform: [{ scale: lerp(0.86, 1, e) }, { translateY: lerp(8, 0, e) }] };
    });
    const secStyle = useAnimatedStyle(() => ({ opacity: reduced ? 1 : seg(t.value, D_SEC, U_SEC) }));

    // Exit: the whole welcome layer lifts and fades.
    const welcomeStyle = useAnimatedStyle(() => ({
        opacity: 1 - exit.value,
        transform: [{ translateY: reduced ? 0 : -10 * exit.value }],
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
        sheet.value = withTiming(1, { duration: 380, easing: Easing.out(Easing.cubic) });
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
            <Text style={[styles.h1, styles.h1Accent]}>Pro</Text>
            <Text style={styles.h1}> member</Text>
        </>
    ) : (
        <>
            <Text style={styles.h1}>You&rsquo;re now a Stash </Text>
            <Text style={[styles.h1, styles.h1Accent]}>Pro</Text>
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
                            <Animated.View style={[styles.groundShadow, shadowStyle]} pointerEvents="none">
                                <Svg width={SHADOW_W} height={SHADOW_H}>
                                    <Defs>
                                        <RadialGradient id={GSHADOW} cx="50%" cy="50%" rx="50%" ry="50%">
                                            <Stop offset="0%" stopColor="#000000" stopOpacity={0.62} />
                                            <Stop offset="55%" stopColor="#000000" stopOpacity={0.24} />
                                            <Stop offset="100%" stopColor="#000000" stopOpacity={0} />
                                        </RadialGradient>
                                    </Defs>
                                    <Ellipse cx={SHADOW_W / 2} cy={SHADOW_H / 2} rx={SHADOW_W / 2} ry={SHADOW_H / 2} fill={`url(#${GSHADOW})`} />
                                </Svg>
                            </Animated.View>
                            <View style={styles.cluster} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                                <Animated.View style={[styles.pulse, pulseStyle]} />
                                {/* Behind the medallion, so the burst leaves from it rather than covering the face. */}
                                <View style={styles.burst}>
                                    {PIECES.map((_, i) => <Confetto key={i} t={t} i={i} reduced={reduced} />)}
                                </View>
                                <Animated.View style={[styles.coin, coinStyle]}>
                                    {/* A single offset rim reads as the medallion's edge. */}
                                    <Animated.View style={[styles.coinRim, rimStyle]} />
                                    <View style={styles.coinSurface}>
                                        <Svg width={COIN} height={COIN} style={StyleSheet.absoluteFill}>
                                            <Defs>
                                                <RadialGradient id={GCOIN} cx="28%" cy="20%" r="85%">
                                                    <Stop offset="0%" stopColor="#A7F3D0" />
                                                    <Stop offset="38%" stopColor={MINT} />
                                                    <Stop offset="75%" stopColor={EM} />
                                                    <Stop offset="100%" stopColor="#047857" />
                                                </RadialGradient>
                                            </Defs>
                                            <Circle cx={COIN / 2} cy={COIN / 2} r={COIN / 2} fill={`url(#${GCOIN})`} />
                                        </Svg>
                                        <CoinFace avatarUrl={avatarUrl} initial={initial} />
                                        <View style={styles.coinHairline} />
                                        <Animated.View style={[styles.sheen, sheenStyle]}>
                                            <LinearGradient colors={['transparent', '#FFFFFF', 'transparent']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
                                        </Animated.View>
                                    </View>
                                </Animated.View>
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
                            <GradientCta label="Explore Stash Pro" onPress={openSheet} style={styles.cta} />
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
                                {SHEET_FEATURES.map((f, i) => {
                                    const Icon = ICONS[f.icon] ?? Sparkles;
                                    return (
                                        <View key={f.key} style={[styles.featureRow, i > 0 && styles.featureRowDivided]}>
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

                            <GradientCta label="Continue to dashboard" onPress={onContinue} style={styles.sheetCta} />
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

    cluster: { position: 'absolute', top: 18, left: (STAGE_W - CLUSTER) / 2, width: CLUSTER, height: CLUSTER },
    groundShadow: { position: 'absolute', bottom: 6, left: (STAGE_W - SHADOW_W) / 2, width: SHADOW_W, height: SHADOW_H },
    coinRim: { ...StyleSheet.absoluteFillObject, borderRadius: COIN / 2, backgroundColor: RIM },
    pulse: {
        position: 'absolute',
        left: (CLUSTER - COIN) / 2,
        top: (CLUSTER - COIN) / 2,
        width: COIN,
        height: COIN,
        borderRadius: COIN / 2,
        borderWidth: 1.5,
        borderColor: MINT,
    },
    burst: { position: 'absolute', left: CLUSTER / 2, top: CLUSTER / 2, width: 0, height: 0 },
    confetto: { position: 'absolute', left: 0, top: 0 },
    coinSurface: { width: COIN, height: COIN, borderRadius: COIN / 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(167,243,208,0.55)' },
    sheen: { position: 'absolute', top: -20, bottom: -20, width: 52 },
    coin: {
        position: 'absolute',
        left: (CLUSTER - COIN) / 2,
        top: (CLUSTER - COIN) / 2,
        width: COIN,
        height: COIN,
        borderRadius: COIN / 2,
        // Opaque so iOS derives the shadow from the bounds, not the rasterised
        // contents (which draws a large flat disc while the coin fades in).
        backgroundColor: RIM,
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: EM_D,
        shadowOpacity: 0.4,
        shadowRadius: 24,
        shadowOffset: { width: 0, height: 16 },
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
        borderColor: 'rgba(255,255,255,0.14)',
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
        color: INK,
        textAlign: 'center',
    },
    h1Accent: { color: MINT },
    sub: {
        fontFamily: 'Inter_400Regular',
        fontSize: 15,
        lineHeight: 23,
        color: MUTED,
        textAlign: 'center',
        marginTop: 12,
        maxWidth: 290,
    },

    actions: { marginTop: 32, gap: 6 },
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
    sheetTitle: { fontFamily: 'Inter_700Bold', fontWeight: '700', fontSize: 21, letterSpacing: -0.4, color: INK },
    proPill: {
        height: 22,
        paddingHorizontal: 9,
        borderRadius: 999,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(16,185,129,0.13)',
        borderWidth: 1,
        borderColor: 'rgba(16,185,129,0.42)',
    },
    proPillText: { fontFamily: 'Inter_700Bold', fontWeight: '700', fontSize: 10.5, letterSpacing: 1, color: MINT },
    sheetSub: { fontFamily: 'Inter_400Regular', fontSize: 13.5, lineHeight: 20, color: MUTED, marginBottom: 18 },

    featureList: { marginBottom: 22 },
    featureRow: {
        flexDirection: 'row',
        gap: 14,
        alignItems: 'flex-start',
        paddingVertical: 13,
    },
    featureRowDivided: { borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.06)' },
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
    featureTitle: { fontFamily: 'Inter_600SemiBold', fontWeight: '600', fontSize: 14.5, color: INK },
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
