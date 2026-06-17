import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect } from 'react';
import { Dimensions, StyleSheet, View } from 'react-native';
import { Text } from './Text';
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  runOnJS,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';

/**
 * "Stash" cold-start splash — the brand story in motion.
 *
 *   a beat of navy → a cream bill floats in and lingers → it folds into an
 *   emerald coin → the coin arcs and drops into the cream "stash" cup → the cup
 *   pops (emerald burst + particles) → the REAL Stash AI logo (icon.png) rises
 *   out of the cup and expands → one calm emerald pulse → wordmark + tagline →
 *   the whole plate cross-dissolves to reveal the app already mounted behind it.
 *
 * The build (bill / coin / cup) is drawn with SVG + Views; the resolved mark is
 * the actual app icon so the end state is pixel-exact to the brand. Everything
 * is opacity + transform only, so the whole sequence runs on the UI thread at
 * 60fps.
 *
 * Smoothness: the splash composites on the main thread at the exact moment the
 * app is mounting its tree behind it, so every static-content layer (bill, cup,
 * glow, coin face) is flattened to a cached GPU texture via shouldRasterizeIOS /
 * renderToHardwareTextureAndroid — rasterized once, then only its transform +
 * opacity animate, so cold-start main-thread work can't jank it. The hero logo
 * and the expanding burst ring are left un-rasterized so they stay crisp (the
 * logo is the pixel-exact end state; the ring scales 2.6× and would blur).
 *
 * Total ≈ 4020ms (SPLASH_TOTAL_MS). The SPLASH_FALLBACK_MS budget in
 * app/_layout.tsx is derived from it and backstops a dropped onFinish callback.
 *
 * Tuning: nudge SPEED (lower = snappier) for a faster splash without retiming
 * every phase by hand; INTRO_MS is the opening beat of navy; ANCHOR_Y slides
 * the whole lockup up/down.
 */

// ── Brand palette (matches constants/Colors usage + app icon) ────────────────
const NAVY = '#111827'; // plate / app background — seam-free cross-dissolve
const EMERALD = '#10B981';
const CREAM = '#F5F0E6';
const WHITE = '#FFFFFF';
const MUTED = '#666666';

// ── Layout: map the mockup's 390×844 design space → this device ───────────────
// x-offsets stay 1:1 (the composition is narrow, ±70px of centre); the whole
// lockup is anchored vertically a touch above the middle.
const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');
const ANCHOR_X = SCREEN_W / 2; // design x = 195
const ANCHOR_Y = SCREEN_H / 2 - 60; // design y = 360 (logo centre)
const mapX = (dx: number) => ANCHOR_X + (dx - 195);
const mapY = (dy: number) => ANCHOR_Y + (dy - 360);

// Shrink the chevron "cup" so it reads as a basket catching the coin (the raw
// mockup chevrons run edge-to-edge).
const CUP_SCALE = 0.78;

// Resolved logo (the actual app icon) size + corner rounding.
const LOGO_SIZE = 200;
const LOGO_RADIUS = 46;

/** Absolute box whose CENTRE sits at design coords (cx, cy). */
function box(cx: number, cy: number, w: number, h: number) {
  return {
    position: 'absolute' as const,
    left: mapX(cx) - w / 2,
    top: mapY(cy) - h / 2,
    width: w,
    height: h,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  };
}

const SPEED = 0.8; // global timing multiplier (0.8 = ~20% snappier). Trimmed
// from 1 → 0.8 so the brand beat lands in ~3.2s instead of ~4s on every cold
// start — the choreography scales in sync since every timing flows through ms().
const ms = (t: number) => t * SPEED;
const INTRO_MS = 350; // opening beat of navy before the bill floats in
/** Total splash runtime — exported so app/_layout.tsx can size its fallback. */
export const SPLASH_TOTAL_MS = ms(4020);

// Easings
const EOUT = Easing.out(Easing.cubic); // calm decelerate
const EIN = Easing.in(Easing.cubic); // gravity / accelerate
const EIO = Easing.inOut(Easing.cubic);
const EBACK = Easing.out(Easing.back(1.4)); // low-bounce settle
const LIN = Easing.linear;

// Pre-compute the emerald burst particle fan (deterministic — fixed per render).
const PARTS = 9;
const PARTICLES = Array.from({ length: PARTS }, (_, i) => {
  const ang = ((-90 + (i - (PARTS - 1) / 2) * 26) * Math.PI) / 180;
  const dist = 46 + (i % 3) * 14;
  return {
    dx: Math.cos(ang) * dist,
    dy: Math.sin(ang) * dist - 6,
    r: i % 2 ? 3.2 : 4.6,
  };
});

interface AnimatedSplashScreenProps {
  onFinish: () => void;
}

export function AnimatedSplashScreen({ onFinish }: AnimatedSplashScreenProps) {
  // One shared value per logical element. Coin/cup/logo carry a multi-segment
  // normalized timeline (driven by withSequence so each beat keeps its own
  // easing); the rest are simple 0→1 phases.
  const bill = useSharedValue(0);
  const coin = useSharedValue(0);
  const cup = useSharedValue(0);
  const burst = useSharedValue(0);
  const flash = useSharedValue(0); // emerald bloom that masks the coin→logo swap
  const glow = useSharedValue(0);
  const logo = useSharedValue(0); // the real app icon rising out of the cup
  const pulse = useSharedValue(0); // single "confirm" pulse on the resolved logo
  const text = useSharedValue(0);
  const exit = useSharedValue(0);

  useEffect(() => {
    // Everything is committed synchronously so every withDelay is anchored to
    // the same t0 (no JS-scheduling drift between phases). INTRO_MS holds navy
    // before anything moves.

    // BILL — floats in, LINGERS (the "cash" beat), then folds away as the coin
    // takes over.
    bill.value = withDelay(
      ms(INTRO_MS),
      withSequence(
        withTiming(0.3, { duration: ms(380), easing: EOUT }), // float in
        withTiming(0.72, { duration: ms(360), easing: LIN }), // hold (lingers)
        withTiming(1, { duration: ms(260), easing: EIN }), // fold into coin
      ),
    );

    // COIN — emerge from the bill → arc apex → drop into cup → squash → sink →
    // vanish into the stash.
    coin.value = withDelay(
      ms(1140),
      withSequence(
        withTiming(0.12, { duration: ms(156), easing: EOUT }), // emerge from bill
        withTiming(0.26, { duration: ms(182), easing: EOUT }), // rise to apex
        withTiming(0.45, { duration: ms(247), easing: EIN }), // gravity into cup
        withTiming(0.5, { duration: ms(65), easing: EOUT }), // squash on impact
        withTiming(0.6, { duration: ms(130), easing: EIN }), // sink in
        withTiming(0.66, { duration: ms(78), easing: EOUT }), // dip at the bottom
        withTiming(0.74, { duration: ms(104), easing: EOUT }), // pop back out
        withTiming(1, { duration: ms(438), easing: EOUT }), // fly up → becomes the dot
      ),
    );

    // CUP — rises from below with a low bounce, catches the coin, holds.
    cup.value = withDelay(
      ms(1320),
      withSequence(
        withTiming(0.16, { duration: ms(160), easing: EBACK }), // rise + bounce
        withTiming(0.3, { duration: ms(200), easing: EOUT }), // settle
        withTiming(0.4, { duration: ms(90), easing: EOUT }), // recoil on catch
        withTiming(0.52, { duration: ms(110), easing: EOUT }),
        withTiming(1, { duration: ms(440), easing: LIN }), // hold
      ),
    );

    // BURST — ring + particles fire as the coin sinks into the cup.
    burst.value = withDelay(ms(1960), withTiming(1, { duration: ms(340), easing: EOUT }));

    // FLASH — an emerald bloom that erupts right as the coin sinks, so the logo
    // is "born" out of the light instead of hard-cutting in over the coin.
    flash.value = withDelay(
      ms(1960),
      withSequence(
        withTiming(1, { duration: ms(180), easing: EOUT }), // bloom
        withTiming(0, { duration: ms(520), easing: EIO }), // dissolve
      ),
    );

    // LOGO — the real app icon forms out of the flash, rises, expands, settles.
    // It overlaps the coin's fade (starts before the coin is fully gone) so
    // there's no visible swap. Covers the drawn build → held state is pixel-exact.
    logo.value = withDelay(
      ms(2000),
      withSequence(
        withTiming(0.22, { duration: ms(220), easing: EOUT }), // form out of the flash
        withTiming(0.6, { duration: ms(360), easing: EOUT }), // rise + expand
        withTiming(1, { duration: ms(320), easing: EOUT }), // settle
      ),
    );

    // GLOW — ambient halo builds during the flash and sustains, then pulses.
    glow.value = withDelay(ms(1980), withTiming(1, { duration: ms(700), easing: EOUT }));

    // Single "confirm" pulse on the resolved logo.
    pulse.value = withDelay(
      ms(2960),
      withSequence(
        withTiming(1, { duration: ms(150), easing: EIO }),
        withTiming(0, { duration: ms(180), easing: EIO }),
      ),
    );

    // WORDMARK + TAGLINE — one SV, remapped for a free stagger.
    text.value = withDelay(ms(3120), withTiming(1, { duration: ms(420), easing: EOUT }));

    // EXIT — cross-dissolve the whole plate to reveal the app behind it.
    exit.value = withDelay(
      ms(3720),
      withTiming(1, { duration: ms(300), easing: EIO }, (finished) => {
        if (finished) {
          runOnJS(onFinish)();
        }
      }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Animated styles ────────────────────────────────────────────────────────
  const billStyle = useAnimatedStyle(() => {
    const p = bill.value;
    return {
      opacity: interpolate(p, [0, 0.15, 0.85, 1], [0, 1, 1, 0], Extrapolation.CLAMP),
      transform: [
        { translateY: interpolate(p, [0, 0.3], [120, 0], Extrapolation.CLAMP) },
        { rotate: `${interpolate(p, [0, 0.3, 1], [-6, 2, 0], Extrapolation.CLAMP)}deg` },
        { scale: interpolate(p, [0.72, 1], [1, 0.85], Extrapolation.CLAMP) },
      ],
    };
  });

  const COIN_I = [0, 0.12, 0.26, 0.45, 0.5, 0.6, 0.66, 0.74, 1];
  const coinStyle = useAnimatedStyle(() => {
    const p = coin.value;
    const s = interpolate(p, COIN_I, [0.2, 1, 1, 1, 1, 0.62, 0.5, 0.5, 0.47]);
    const sx = interpolate(p, COIN_I, [1, 1, 1, 1, 1.16, 1, 1, 1, 1]); // squash
    return {
      opacity: interpolate(p, COIN_I, [0, 1, 1, 1, 1, 1, 1, 1, 1]), // stays — becomes the dot
      transform: [
        { translateX: interpolate(p, COIN_I, [0, 0, 0, 0, 0, 0, 0, 0, 59]) }, // fly to top-right
        { translateY: interpolate(p, COIN_I, [0, 0, -70, 110, 110, 108, 100, 40, -61]) },
        { scaleX: s * sx },
        { scaleY: s },
      ],
    };
  });
  // The coin's embossed $ fades as it pops out and settles into the plain dot.
  const coinEmbossStyle = useAnimatedStyle(() => ({
    opacity: interpolate(coin.value, [0.6, 0.74], [1, 0], Extrapolation.CLAMP),
  }));

  const cupStyle = useAnimatedStyle(() => {
    const p = cup.value;
    // Fade the drawn cup out as the real logo rises and takes over (the icon has
    // its own chevrons) — otherwise it pokes out below the logo card.
    const handoff = interpolate(logo.value, [0.12, 0.5], [1, 0], Extrapolation.CLAMP);
    return {
      opacity: interpolate(p, [0, 0.05, 0.16, 1], [0, 0, 1, 1], Extrapolation.CLAMP) * handoff,
      transform: [
        {
          translateY: interpolate(p, [0, 0.16, 0.3, 0.4, 0.52, 1], [210, 58, 52, 57, 52, 52]),
        },
        { scale: CUP_SCALE },
      ],
    };
  });

  const burstRingStyle = useAnimatedStyle(() => ({
    opacity: interpolate(burst.value, [0, 0.15, 1], [0, 0.9, 0], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(burst.value, [0, 1], [0.6, 2.6]) }],
  }));

  const LOGO_I = [0, 0.22, 0.6, 1];
  const logoStyle = useAnimatedStyle(() => {
    const base = interpolate(logo.value, LOGO_I, [0.42, 0.66, 1.07, 1]);
    return {
      // Materialises gradually out of the emerald flash (no tiny-scale pop), then
      // rises, expands, and settles.
      opacity: interpolate(logo.value, [0, 0.35], [0, 1], Extrapolation.CLAMP),
      // Pulse lives on the glow (below), not the logo — so the separately-drawn
      // dot (the coin) stays locked to the logo body during the confirm beat.
      transform: [
        { translateY: interpolate(logo.value, LOGO_I, [90, 50, 0, 0]) },
        { scale: base },
      ],
    };
  });

  const glowStyle = useAnimatedStyle(() => ({
    // ambient halo + the handoff flash bloom + the confirm pulse
    opacity:
      interpolate(glow.value, [0, 1], [0, 0.16], Extrapolation.CLAMP) +
      0.5 * flash.value +
      0.1 * pulse.value,
    transform: [
      { scale: interpolate(glow.value, [0, 1], [0.7, 1]) + 0.4 * flash.value + 0.18 * pulse.value },
    ],
  }));

  const wordmarkStyle = useAnimatedStyle(() => ({
    opacity: interpolate(text.value, [0, 0.6], [0, 1], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(text.value, [0, 0.6], [14, 0], Extrapolation.CLAMP) }],
  }));
  const taglineStyle = useAnimatedStyle(() => ({
    opacity: interpolate(text.value, [0.4, 1], [0, 1], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(text.value, [0.4, 1], [12, 0], Extrapolation.CLAMP) }],
  }));

  const containerStyle = useAnimatedStyle(() => ({
    opacity: interpolate(exit.value, [0, 1], [1, 0]),
    transform: [{ scale: interpolate(exit.value, [0, 1], [1, 1.02]) }],
  }));

  return (
    <Animated.View style={[styles.container, containerStyle]} pointerEvents="none">
      {/* GLOW — emerald reward, behind everything */}
      <Animated.View
        style={[box(195, 360, 300, 300), glowStyle]}
        shouldRasterizeIOS
        renderToHardwareTextureAndroid
      >
        <Svg width={300} height={300}>
          <Defs>
            <RadialGradient id="g" cx="50%" cy="50%" r="50%">
              <Stop offset="0%" stopColor={EMERALD} stopOpacity={0.95} />
              <Stop offset="38%" stopColor={EMERALD} stopOpacity={0.45} />
              <Stop offset="100%" stopColor={EMERALD} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={150} cy={150} r={150} fill="url(#g)" />
        </Svg>
      </Animated.View>

      {/* CUP — the cream "stash" double chevron that catches the coin */}
      <Animated.View
        style={[box(190, 424, 140, 96), cupStyle]}
        shouldRasterizeIOS
        renderToHardwareTextureAndroid
      >
        <Svg width={140} height={96}>
          <Path
            d="M18 20 L70 46 L122 20"
            stroke={CREAM}
            strokeWidth={19}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <Path
            d="M18 50 L70 76 L122 50"
            stroke={CREAM}
            strokeWidth={19}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </Svg>
      </Animated.View>

      {/* BILL — the cream banknote */}
      <Animated.View
        style={[box(195, 366, 118, 64), billStyle]}
        shouldRasterizeIOS
        renderToHardwareTextureAndroid
      >
        <LinearGradient
          colors={['#FBF7EE', '#ECE4D2']}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={styles.bill}
        >
          <Animated.View style={styles.billInner}>
            <Text style={styles.billDollar}>$</Text>
          </Animated.View>
        </LinearGradient>
      </Animated.View>

      {/* BURST RING — single emerald shockwave on the pop */}
      <Animated.View style={[box(190, 470, 40, 40), styles.burstRing, burstRingStyle]} />

      {/* PARTICLES */}
      {PARTICLES.map((pt, i) => (
        <Particle key={i} burst={burst} {...pt} />
      ))}

      {/* LOGO BODY — the real app icon with the dot removed (icon-nodot.png),
          rising out of the cup and expanding. The green dot is the coin below. */}
      <Animated.Image
        source={require('../assets/images/icon-nodot.png')}
        style={[box(195, 360, LOGO_SIZE, LOGO_SIZE), styles.logo, logoStyle]}
        resizeMode="contain"
      />

      {/* COIN — drops into the cup, then flies up to BECOME the logo's green dot.
          Rendered after the logo body so it sits on top as the dot. */}
      <Animated.View style={[box(195, 360, 80, 80), coinStyle]}>
        {/* Gradient face flattened to a cached texture (the $ stays a live sibling
            so it can still fade independently as the coin becomes the dot). */}
        <View
          style={StyleSheet.absoluteFill}
          shouldRasterizeIOS
          renderToHardwareTextureAndroid
        >
          <Svg width={80} height={80} style={StyleSheet.absoluteFill}>
            <Defs>
              <RadialGradient id="c" cx="38%" cy="32%" r="80%">
                <Stop offset="0%" stopColor="#34D8A4" />
                <Stop offset="60%" stopColor={EMERALD} />
                <Stop offset="100%" stopColor="#0B8C63" />
              </RadialGradient>
            </Defs>
            <Circle cx={40} cy={40} r={34} fill="url(#c)" />
            <Circle cx={40} cy={40} r={34} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth={2} />
          </Svg>
        </View>
        <Animated.Text style={[styles.coinEmboss, coinEmbossStyle]}>$</Animated.Text>
      </Animated.View>

      {/* WORDMARK */}
      <Animated.View style={[box(195, 540, 240, 48), styles.wordmarkRow, wordmarkStyle]}>
        <Text style={styles.nameStash}>Stash</Text>
        <Text style={styles.nameAI}> AI</Text>
      </Animated.View>

      {/* TAGLINE */}
      <Animated.Text style={[box(195, 574, 280, 24), styles.tagline, taglineStyle]}>
        Your money, smarter
      </Animated.Text>
    </Animated.View>
  );
}

/** One emerald particle in the burst fan. */
function Particle({
  burst,
  dx,
  dy,
  r,
}: {
  burst: SharedValue<number>;
  dx: number;
  dy: number;
  r: number;
}) {
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(burst.value, [0, 0.13, 1], [0, 1, 0], Extrapolation.CLAMP),
    transform: [
      { translateX: interpolate(burst.value, [0, 1], [0, dx]) },
      { translateY: interpolate(burst.value, [0, 1], [0, dy]) },
      { scale: interpolate(burst.value, [0, 1], [1, 0.4]) },
    ],
  }));
  return (
    <Animated.View
      style={[box(190, 470, r * 2, r * 2), { borderRadius: r, backgroundColor: EMERALD }, style]}
    />
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: NAVY,
    zIndex: 999,
  },
  bill: {
    width: 110,
    height: 56,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  billInner: {
    width: 98,
    height: 44,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: 'rgba(17,24,39,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  billDollar: {
    fontFamily: 'Inter_700Bold',
    fontSize: 26,
    color: 'rgba(17,24,39,0.55)',
  },
  coinEmboss: {
    // Flex-centred in the coin box (the gradient SVG is the absoluteFill layer
    // behind it); fades out with the coin's own opacity as it sinks in.
    fontFamily: 'Inter_700Bold',
    fontSize: 34,
    color: '#0B5B43',
    includeFontPadding: false,
  },
  logo: {
    borderRadius: LOGO_RADIUS,
  },
  burstRing: {
    borderRadius: 20,
    borderWidth: 3,
    borderColor: EMERALD,
    backgroundColor: 'transparent',
  },
  wordmarkRow: {
    flexDirection: 'row',
  },
  nameStash: {
    fontSize: 34,
    fontFamily: 'Inter_700Bold',
    color: WHITE,
    letterSpacing: -0.5,
  },
  nameAI: {
    fontSize: 34,
    fontFamily: 'Inter_700Bold',
    color: EMERALD,
    letterSpacing: -0.5,
  },
  tagline: {
    fontSize: 15,
    fontFamily: 'Inter_400Regular',
    color: MUTED,
    textAlign: 'center',
    letterSpacing: 0.3,
  },
});
