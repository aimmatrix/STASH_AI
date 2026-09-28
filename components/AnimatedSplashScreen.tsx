import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation, Easing, Extrapolation, interpolate, ReduceMotion, runOnJS,
  type SharedValue, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming,
} from 'react-native-reanimated';
import { Text } from './Text';

/**
 * A floating Stash tile turns, catches the light, and settles into the wordmark.
 *
 * The plate gradient is the PARENT of the lockup, not a sibling: a full-screen
 * LinearGradient sibling makes CoreAnimation depth-intersect the perspective
 * tile and slice it along a diagonal (verified on iOS 26 sim).
 */
export const SPLASH_TOTAL_MS = 3800;
/** Duration of the short static presentation: OS reduced-motion, and every
 * cold start after the first (mode 'quick'). */
export const SPLASH_QUICK_MS = 450;
const TILE_SIZE = 156;
const TILE_TOP = 22;
const DEPTH_LAYERS = [7, 5, 3, 1];
const NAVY = '#111827';
const EMERALD = '#10B981';
const CREAM = '#F5F0E6';
/** Slow-drifting motes around the tile; positions are relative to the stage box. */
const PARTICLES = [
  { x: 18, y: 40, size: 4, color: EMERALD, delay: 0.1 },
  { x: 236, y: 24, size: 3, color: CREAM, delay: 0.18 },
  { x: 250, y: 130, size: 5, color: EMERALD, delay: 0.26 },
  { x: 6, y: 150, size: 3, color: CREAM, delay: 0.32 },
  { x: 40, y: 206, size: 3, color: EMERALD, delay: 0.4 },
  { x: 224, y: 204, size: 4, color: CREAM, delay: 0.46 },
  { x: 128, y: -18, size: 3, color: EMERALD, delay: 0.52 },
];

/** Ambient light: six faint concentric discs read as one soft radial glow (no offscreen blur pass). */
const GLOW_RINGS = [330, 290, 250, 215, 185, 160];

function Particle({ progress, staticMode, x, y, size, color, delay }: {
  progress: SharedValue<number>; staticMode: boolean;
  x: number; y: number; size: number; color: string; delay: number;
}) {
  const style = useAnimatedStyle(() => {
    const p = progress.value;
    return {
      opacity: staticMode ? 0 : interpolate(p, [delay, delay + 0.14, 0.82, 0.95], [0, 0.9, 0.9, 0], Extrapolation.CLAMP),
      transform: [
        { translateY: interpolate(p, [delay, 1], [10, -22], Extrapolation.CLAMP) },
        { scale: interpolate(p, [delay, delay + 0.14], [0.4, 1], Extrapolation.CLAMP) },
      ],
    };
  });
  return <Animated.View style={[styles.particle, { left: x, top: y, width: size, height: size, borderRadius: size / 2, backgroundColor: color }, style]} />;
}

export function AnimatedSplashScreen({ onFinish, mode = 'full' }: {
  onFinish: () => void;
  /** 'full' = the whole brand animation (first launch on this device).
   * 'quick' = the short static presentation, same as OS reduced motion.
   * 'pending' = the decision isn't in yet: hold on the progress=0 frame of
   * the full animation (so a later switch to 'full' starts seamlessly) and
   * don't start any timer until the caller picks 'full' or 'quick'. */
  mode?: 'full' | 'quick' | 'pending';
}) {
  const progress = useSharedValue(0);
  const reducedMotion = useReducedMotion();
  const staticMode = reducedMotion || mode === 'quick';
  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;

  useEffect(() => {
    if (mode === 'pending') return undefined;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      finishRef.current();
    };
    const duration = staticMode ? SPLASH_QUICK_MS : SPLASH_TOTAL_MS;
    progress.value = 0;
    progress.value = withTiming(1, { duration, easing: Easing.linear, reduceMotion: ReduceMotion.Never }, (done) => {
      if (done) runOnJS(finish)();
    });
    // Independent of the animation completion callback; root also has a backstop.
    const fallback = setTimeout(finish, duration + 250);
    return () => {
      finished = true;
      clearTimeout(fallback);
      cancelAnimation(progress);
    };
  }, [progress, staticMode, mode]);

  const plateStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.9, 1], [1, 1, 0], Extrapolation.CLAMP),
  }));
  const tileStyle = useAnimatedStyle(() => {
    const p = progress.value;
    return {
      opacity: staticMode ? 1 : interpolate(p, [0, 0.12], [0, 1], Extrapolation.CLAMP),
      transform: [
        { perspective: 800 },
        { translateY: staticMode ? 0 : interpolate(p, [0, 0.25, 0.45, 0.62, 0.78, 1], [32, -10, -3, -12, 0, 0], Extrapolation.CLAMP) },
        { rotateX: `${staticMode ? 0 : interpolate(p, [0, 0.28, 0.5, 0.75, 1], [24, -6, 8, 0, 0], Extrapolation.CLAMP)}deg` },
        { rotateY: `${staticMode ? 0 : interpolate(p, [0, 0.28, 0.5, 0.75, 1], [-38, 12, -10, 0, 0], Extrapolation.CLAMP)}deg` },
        { rotateZ: `${staticMode ? 0 : interpolate(p, [0, 0.28, 0.5, 0.75, 1], [-8, 3, -2, 0, 0], Extrapolation.CLAMP)}deg` },
        { scale: staticMode ? 1 : interpolate(p, [0, 0.28, 0.62, 0.78, 1], [0.84, 1.035, 1.015, 1, 1], Extrapolation.CLAMP) },
      ],
    };
  });
  const shadowStyle = useAnimatedStyle(() => ({
    opacity: staticMode ? 0.8 : interpolate(progress.value, [0, 0.25, 0.45, 0.62, 0.78, 1], [0, 0.48, 0.8, 0.48, 1, 1]),
    transform: [{ scaleX: staticMode ? 1 : interpolate(progress.value, [0, 0.25, 0.45, 0.62, 0.78, 1], [0.65, 0.8, 0.95, 0.8, 1, 1]) }],
  }));
  const textStyle = useAnimatedStyle(() => ({
    opacity: staticMode ? 1 : interpolate(progress.value, [0.5, 0.68], [0, 1], Extrapolation.CLAMP),
    transform: [{ translateY: staticMode ? 0 : interpolate(progress.value, [0.5, 0.68], [8, 0], Extrapolation.CLAMP) }],
  }));

  const sweepStyle = useAnimatedStyle(() => ({
    opacity: staticMode ? 0 : interpolate(progress.value, [0.3, 0.36, 0.54, 0.6], [0, 0.7, 0.7, 0], Extrapolation.CLAMP),
    transform: [
      { translateX: interpolate(progress.value, [0.3, 0.6], [-110, 210], Extrapolation.CLAMP) },
      { rotateZ: '-20deg' },
    ],
  }));
  const haloStyle = useAnimatedStyle(() => ({
    opacity: staticMode ? 0 : interpolate(progress.value, [0.56, 0.64, 0.83], [0, 0.3, 0], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(progress.value, [0.56, 0.83], [0.7, 1.28], Extrapolation.CLAMP) }],
  }));
  const glowStyle = useAnimatedStyle(() => ({
    opacity: staticMode ? 1 : interpolate(progress.value, [0.05, 0.4, 0.62, 0.78, 1], [0, 0.7, 0.55, 1, 1], Extrapolation.CLAMP),
    transform: [{ scale: staticMode ? 1 : interpolate(progress.value, [0.05, 0.4, 0.78, 1], [0.8, 1, 1.06, 1.06], Extrapolation.CLAMP) }],
  }));
  // 2D only: a second perspective sibling makes CoreAnimation depth-intersect
  // the tile and slice it along a diagonal.
  const reflectionStyle = useAnimatedStyle(() => {
    const p = progress.value;
    return {
      opacity: staticMode ? 0.14 : interpolate(p, [0.08, 0.3, 0.78, 1], [0, 0.1, 0.16, 0.16], Extrapolation.CLAMP),
      transform: [
        // Mirror of the tile's lift: it rises as the tile drops toward the floor.
        { translateY: staticMode ? 0 : interpolate(p, [0, 0.25, 0.45, 0.62, 0.78, 1], [-32, 10, 3, 12, 0, 0], Extrapolation.CLAMP) },
        { scaleY: -1 },
        { scale: staticMode ? 1 : interpolate(p, [0, 0.28, 0.62, 0.78, 1], [0.84, 1.035, 1.015, 1, 1], Extrapolation.CLAMP) },
      ],
    };
  });
  const ruleStyle = useAnimatedStyle(() => ({
    opacity: staticMode ? 1 : interpolate(progress.value, [0.62, 0.7], [0, 1], Extrapolation.CLAMP),
    transform: [{ scaleX: staticMode ? 1 : interpolate(progress.value, [0.62, 0.8], [0, 1], Extrapolation.CLAMP) }],
  }));
  const taglineStyle = useAnimatedStyle(() => ({
    opacity: staticMode ? 1 : interpolate(progress.value, [0.64, 0.78], [0, 1], Extrapolation.CLAMP),
    transform: [{ translateY: staticMode ? 0 : interpolate(progress.value, [0.64, 0.78], [6, 0], Extrapolation.CLAMP) }],
  }));

  return (
    <Animated.View style={[styles.container, plateStyle]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <LinearGradient colors={['#182240', NAVY, '#0B101D']} locations={[0, 0.48, 1]} style={styles.plate}>
      <View style={styles.lockup}>
        <View style={styles.stage}>
          <Animated.View style={[styles.glow, glowStyle]}>
            {GLOW_RINGS.map(size => <View key={size} style={[styles.glowRing, { width: size, height: size, borderRadius: size / 2 }]} />)}
          </Animated.View>
          {PARTICLES.map(particle => <Particle key={`${particle.x}-${particle.y}`} progress={progress} staticMode={staticMode} {...particle} />)}
          <Animated.View style={[styles.halo, haloStyle]} />
          <View style={styles.reflectionClip}>
            <Animated.View style={[styles.reflection, reflectionStyle]}>
              <Animated.Image source={require('../assets/images/icon.png')} style={styles.face} resizeMode="contain" />
            </Animated.View>
            <LinearGradient colors={['rgba(17,24,39,0.3)', 'rgba(17,24,39,1)']} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} />
          </View>
          <Animated.View style={[styles.shadow, shadowStyle]}>
            <View style={styles.shadowSoft} />
            <View style={styles.shadowCore} />
            <View style={styles.shadowGlow} />
          </Animated.View>
          <Animated.View style={[styles.tile, tileStyle]}>
            {DEPTH_LAYERS.map(depth => (
              <View key={depth} style={[styles.edge, { transform: [{ translateX: depth }, { translateY: depth }] }]} />
            ))}
            <Animated.Image source={require('../assets/images/icon.png')} style={styles.face} resizeMode="contain" />
            <LinearGradient colors={['rgba(255,255,255,0.16)', 'rgba(255,255,255,0)', 'rgba(16,185,129,0.06)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.sheen} />
            <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.22)']} locations={[0.55, 1]} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={styles.shade} />
            <View style={styles.rim} />
            <View style={styles.sweepClip}>
              <Animated.View style={[styles.sweep, sweepStyle]}>
                <LinearGradient colors={['rgba(255,255,255,0)', 'rgba(245,240,230,0.4)', 'rgba(255,255,255,0)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
              </Animated.View>
            </View>
          </Animated.View>
        </View>
        <Animated.View style={[styles.type, textStyle]}>
          <View style={styles.wordmark}><Text style={styles.name}>Stash</Text><Text style={[styles.name, styles.ai]}> AI</Text></View>
        </Animated.View>
        <Animated.View style={[styles.rule, ruleStyle]} />
        <Animated.View style={taglineStyle}><Text style={styles.tagline}>Your money, smarter</Text></Animated.View>
      </View>
      </LinearGradient>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: { ...StyleSheet.absoluteFillObject, backgroundColor: NAVY, zIndex: 999, alignItems: 'center', justifyContent: 'center' },
  plate: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  lockup: { alignItems: 'center', marginTop: -48 },
  stage: { width: 260, height: 252, alignItems: 'center' },
  glow: { position: 'absolute', left: 130, top: TILE_TOP + TILE_SIZE / 2, width: 0, height: 0, alignItems: 'center', justifyContent: 'center' },
  glowRing: { position: 'absolute', backgroundColor: 'rgba(16,185,129,0.02)' },
  particle: { position: 'absolute' },
  tile: { position: 'absolute', top: TILE_TOP, width: TILE_SIZE, height: TILE_SIZE },
  edge: { ...StyleSheet.absoluteFillObject, borderRadius: 36, backgroundColor: '#253C3C', borderWidth: 1, borderColor: '#38524C' },
  face: { width: TILE_SIZE, height: TILE_SIZE, borderRadius: 36 },
  sheen: { ...StyleSheet.absoluteFillObject, borderRadius: 36, borderWidth: 1, borderColor: 'rgba(245,240,230,0.16)' },
  shade: { ...StyleSheet.absoluteFillObject, borderRadius: 36 },
  rim: { position: 'absolute', top: 1, left: 30, right: 30, height: 1, borderRadius: 1, backgroundColor: 'rgba(245,240,230,0.35)' },
  sweepClip: { ...StyleSheet.absoluteFillObject, borderRadius: 36, overflow: 'hidden' },
  sweep: { position: 'absolute', top: -40, width: 65, height: 236 },
  halo: { position: 'absolute', top: TILE_TOP + TILE_SIZE / 2 - 102, width: 204, height: 204, borderRadius: 102, borderWidth: 1.5, borderColor: EMERALD },
  reflectionClip: { position: 'absolute', top: TILE_TOP + TILE_SIZE + 24, width: TILE_SIZE, height: 50, overflow: 'hidden' },
  // scaleY(-1) about the view centre puts the icon's bottom edge at the clip's top, nearest the tile.
  reflection: { width: TILE_SIZE, height: TILE_SIZE },
  shadow: { position: 'absolute', top: TILE_TOP + TILE_SIZE + 4, width: 170, height: 26, alignItems: 'center', justifyContent: 'center' },
  shadowSoft: { position: 'absolute', width: 124, height: 10, borderRadius: 62, backgroundColor: 'rgba(0,0,0,0.35)', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowRadius: 18, shadowOpacity: 0.9 },
  shadowCore: { position: 'absolute', width: 96, height: 6, borderRadius: 48, backgroundColor: 'rgba(0,0,0,0.5)', shadowColor: '#000', shadowOffset: { width: 0, height: 0 }, shadowRadius: 8, shadowOpacity: 0.8 },
  shadowGlow: { position: 'absolute', width: 92, height: 3, borderRadius: 46, backgroundColor: EMERALD, opacity: 0.7, shadowColor: EMERALD, shadowOffset: { width: 0, height: 0 }, shadowRadius: 10, shadowOpacity: 0.9 },
  type: { alignItems: 'center', marginTop: 0 },
  wordmark: { flexDirection: 'row' },
  name: { fontSize: 32, fontFamily: 'Inter_700Bold', color: CREAM, letterSpacing: -0.8 },
  ai: { color: EMERALD, textShadowColor: 'rgba(16,185,129,0.45)', textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 14 },
  rule: { marginTop: 10, width: 28, height: 2, borderRadius: 1, backgroundColor: EMERALD, opacity: 0.9 },
  tagline: { marginTop: 9, fontSize: 14, fontFamily: 'Inter_400Regular', color: '#9CA3AF', letterSpacing: 0.4 },
});
