import React, { useEffect } from 'react';
import { Dimensions, Image, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

const { width } = Dimensions.get('window');

const LOGO_SIZE = width * 0.3;
const LINE_WIDTH = width * 0.42;

interface AnimatedSplashScreenProps {
  onFinish: () => void;
}

/**
 * "The Throughline" cold-start splash.
 *
 * The brand mark SETTLES into focus (1.06 → 1.0, never a pop — so it reads as a
 * continuation of the native splash, not a new element), an emerald cash-flow
 * line sweeps left→right and becomes the wordmark's baseline (a balance ticking
 * up — "Your money, smarter"), the lockup resolves on top, a single capped glow
 * confirms, one calm beat holds, then the whole plate cross-dissolves to reveal
 * the app already mounted behind it.
 *
 * Motion is opacity/transform only (UI-thread, 60fps). Total ≈ 1340ms — inside
 * the SPLASH_FALLBACK_MS budget in app/_layout.tsx, which still backstops a
 * dropped onFinish callback.
 */
export function AnimatedSplashScreen({ onFinish }: AnimatedSplashScreenProps) {
  const settle = useSharedValue(0); // logo seats into focus
  const sweep = useSharedValue(0); // cash-flow line draws + value head rides the edge
  const text = useSharedValue(0); // wordmark + tagline resolve (one SV, staggered)
  const pulse = useSharedValue(0); // single emerald "confirm" glow
  const exit = useSharedValue(0); // plate dissolves → reveals the app

  useEffect(() => {
    // All committed in one synchronous block so every withDelay is anchored to
    // the same t0 (no JS-scheduling drift between phases).
    settle.value = withTiming(1, { duration: 300, easing: Easing.bezier(0.22, 1, 0.36, 1) });

    sweep.value = withDelay(200, withTiming(1, { duration: 440, easing: Easing.out(Easing.cubic) }));

    text.value = withDelay(430, withTiming(1, { duration: 320, easing: Easing.out(Easing.cubic) }));

    pulse.value = withDelay(
      660,
      withSequence(
        withTiming(1, { duration: 140, easing: Easing.out(Easing.quad) }),
        withTiming(0.4, { duration: 120, easing: Easing.inOut(Easing.quad) }),
      ),
    );

    exit.value = withDelay(
      1060,
      withTiming(1, { duration: 280, easing: Easing.inOut(Easing.cubic) }, (finished) => {
        if (finished) {
          runOnJS(onFinish)();
        }
      }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Logo seats from slightly-large to crisp; opacity pinned at 1 (it was never
  // absent — the native splash just handed it over).
  const logoStyle = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(settle.value, [0, 1], [1.06, 1.0]) }],
  }));

  // Single capped glow — a "confirm", not a beacon.
  const glowStyle = useAnimatedStyle(() => ({
    opacity: interpolate(pulse.value, [0, 0.4, 1], [0, 0.12, 0.22], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(pulse.value, [0, 1], [0.9, 1.18]) }],
  }));

  // Left-anchored scaleX growth. RN has no per-View transformOrigin, so we pair
  // translateX with scaleX to cancel the center-origin drift and pin the left edge.
  const lineStyle = useAnimatedStyle(() => ({
    opacity: interpolate(sweep.value, [0, 0.28, 1], [0, 1, 1], Extrapolation.CLAMP),
    transform: [
      { translateX: interpolate(sweep.value, [0, 1], [-LINE_WIDTH / 2, 0]) },
      { scaleX: interpolate(sweep.value, [0, 1], [0.0001, 1]) },
    ],
  }));

  // The bright "value head" rides the leading edge, then dissolves as the line completes.
  const headStyle = useAnimatedStyle(() => ({
    opacity: interpolate(sweep.value, [0, 0.85, 1], [1, 1, 0], Extrapolation.CLAMP),
    transform: [{ translateX: interpolate(sweep.value, [0, 1], [0, LINE_WIDTH]) }],
  }));

  const wordmarkStyle = useAnimatedStyle(() => ({
    opacity: interpolate(text.value, [0, 1], [0, 1]),
    transform: [{ translateY: interpolate(text.value, [0, 1], [10, 0]) }],
  }));

  // Tagline reuses the same SV remapped to [0.3, 1] → a free ~90ms stagger, plus
  // a "letters tighten into place" detail.
  const taglineStyle = useAnimatedStyle(() => ({
    opacity: interpolate(text.value, [0.3, 1], [0, 1], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(text.value, [0.3, 1], [8, 0], Extrapolation.CLAMP) }],
    letterSpacing: interpolate(text.value, [0.3, 1], [2.0, 1.0], Extrapolation.CLAMP),
  }));

  // Plate stays opaque #111827 the entire time; only this final fade reveals the
  // app underneath — seam-free cross-dissolve into the app's own #111827.
  const containerStyle = useAnimatedStyle(() => ({
    opacity: interpolate(exit.value, [0, 1], [1, 0]),
    transform: [{ scale: interpolate(exit.value, [0, 1], [1, 1.02]) }],
  }));

  return (
    <Animated.View style={[styles.container, containerStyle]}>
      {/* Logo + glow grouped so the glow always sits behind the mark */}
      <View style={styles.logoArea}>
        <Animated.View style={[styles.glow, glowStyle]} pointerEvents="none" />
        <Animated.View style={[styles.logoContainer, logoStyle]}>
          <Image
            source={require('../assets/images/logo-mark.png')}
            style={styles.logo}
            resizeMode="contain"
          />
        </Animated.View>
      </View>

      {/* Cash-flow line — the hero gesture; becomes the wordmark's baseline */}
      <View style={styles.lineWrapper}>
        <Animated.View style={[styles.line, lineStyle]} />
        <Animated.View style={[styles.head, headStyle]}>
          <View style={styles.headCore} />
        </Animated.View>
      </View>

      {/* Wordmark */}
      <Animated.View style={[styles.wordmark, wordmarkStyle]}>
        <Animated.Text style={styles.nameStash}>Stash</Animated.Text>
        <Animated.Text style={styles.nameAI}> AI</Animated.Text>
      </Animated.View>

      {/* Tagline */}
      <Animated.Text style={[styles.tagline, taglineStyle]}>Your money, smarter</Animated.Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#111827',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 999,
  },
  logoArea: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  glow: {
    position: 'absolute',
    width: LOGO_SIZE * 2.5,
    height: LOGO_SIZE * 2.5,
    borderRadius: LOGO_SIZE * 1.25,
    backgroundColor: '#10B981',
  },
  logoContainer: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
    borderRadius: 28,
    overflow: 'hidden',
  },
  logo: {
    width: '100%',
    height: '100%',
  },
  lineWrapper: {
    width: LINE_WIDTH,
    height: 6,
    marginTop: 14,
    justifyContent: 'center',
  },
  line: {
    width: LINE_WIDTH,
    height: 1.5,
    borderRadius: 1,
    backgroundColor: '#10B981',
    alignSelf: 'flex-start',
  },
  head: {
    position: 'absolute',
    left: 0,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10B981',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headCore: {
    width: 2.5,
    height: 2.5,
    borderRadius: 1.25,
    backgroundColor: 'rgba(255,255,255,0.92)',
  },
  wordmark: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginTop: 24,
  },
  nameStash: {
    fontSize: 34,
    fontFamily: 'Inter_700Bold',
    color: '#FFFFFF',
    letterSpacing: -0.5,
  },
  nameAI: {
    fontSize: 34,
    fontFamily: 'Inter_700Bold',
    color: '#10B981',
    letterSpacing: -0.5,
  },
  tagline: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: '#666666',
    marginTop: 8,
  },
});
