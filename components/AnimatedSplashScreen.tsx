import React, { useEffect } from 'react';
import { Dimensions, Image, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

const { width } = Dimensions.get('window');

interface AnimatedSplashScreenProps {
  onFinish: () => void;
}

export function AnimatedSplashScreen({ onFinish }: AnimatedSplashScreenProps) {
  const logoProgress = useSharedValue(0);
  const textProgress = useSharedValue(0);
  const glowProgress = useSharedValue(0);
  const exitProgress = useSharedValue(0);

  useEffect(() => {
    // Phase 1: Logo scales up and fades in (0 -> 1)
    logoProgress.value = withTiming(1, { duration: 450, easing: Easing.out(Easing.back(1.2)) });

    // Phase 2: Text fades in after logo
    textProgress.value = withDelay(
      280,
      withTiming(1, { duration: 320, easing: Easing.out(Easing.quad) })
    );

    // Phase 3: Emerald glow pulses (snappier)
    glowProgress.value = withDelay(
      320,
      withSequence(
        withTiming(1, { duration: 350, easing: Easing.inOut(Easing.quad) }),
        withTiming(0.4, { duration: 300, easing: Easing.inOut(Easing.quad) })
      )
    );

    // Phase 4: Exit — fade out everything. Total splash budget ≈ 1100ms
    // (down from ~2400ms) to cut perceived cold-start time roughly in half.
    exitProgress.value = withDelay(
      850,
      withTiming(1, { duration: 250, easing: Easing.in(Easing.quad) }, (finished) => {
        if (finished) {
          runOnJS(onFinish)();
        }
      })
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const logoStyle = useAnimatedStyle(() => ({
    opacity: interpolate(logoProgress.value, [0, 1], [0, 1]),
    transform: [
      { scale: interpolate(logoProgress.value, [0, 1], [0.6, 1]) },
    ],
  }));

  const textStyle = useAnimatedStyle(() => ({
    opacity: interpolate(textProgress.value, [0, 1], [0, 1]),
    transform: [
      { translateY: interpolate(textProgress.value, [0, 1], [12, 0]) },
    ],
  }));

  const glowStyle = useAnimatedStyle(() => ({
    opacity: interpolate(glowProgress.value, [0, 1], [0, 0.35]),
    transform: [
      { scale: interpolate(glowProgress.value, [0, 1], [0.8, 1.3]) },
    ],
  }));

  const containerStyle = useAnimatedStyle(() => ({
    opacity: interpolate(exitProgress.value, [0, 1], [1, 0]),
    transform: [
      { scale: interpolate(exitProgress.value, [0, 1], [1, 1.05]) },
    ],
  }));

  return (
    <Animated.View style={[styles.container, containerStyle]}>
      {/* Subtle emerald glow behind the logo */}
      <Animated.View style={[styles.glow, glowStyle]} />

      {/* App icon */}
      <Animated.View style={[styles.logoContainer, logoStyle]}>
        <Image
          source={require('../assets/images/logo-mark.png')}
          style={styles.logo}
          resizeMode="contain"
        />
      </Animated.View>

      {/* App name */}
      <Animated.View style={[styles.textContainer, textStyle]}>
        <View style={styles.nameRow}>
          <Animated.Text style={styles.nameStash}>Stash</Animated.Text>
          <Animated.Text style={styles.nameAI}> AI</Animated.Text>
        </View>
        <Animated.Text style={styles.tagline}>
          Your money, smarter
        </Animated.Text>
      </Animated.View>
    </Animated.View>
  );
}

const LOGO_SIZE = width * 0.3;

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#111827',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 999,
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
  textContainer: {
    alignItems: 'center',
    marginTop: 28,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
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
    letterSpacing: 1,
  },
});
