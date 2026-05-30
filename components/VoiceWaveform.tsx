import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

type VoiceWaveformProps = {
  active: boolean;
  barCount?: number;
};

// Bars are a fixed BAR_HEIGHT and animate scaleY (bottom-anchored) instead of
// `height`, so each frame is a pure GPU composite with zero layout pass — the
// `h` shared value carries the *target pixel height* and we map it to a scale.
const BAR_HEIGHT = 22;

function WaveBar({ index, active }: { index: number; active: boolean }) {
  const h = useSharedValue(4);

  useEffect(() => {
    if (!active) {
      h.value = withTiming(4, { duration: 180 });
      return;
    }
    const jitter = index * 80;
    h.value = withRepeat(
      withSequence(
        withDelay(jitter, withTiming(14 + index * 2, { duration: 220 })),
        withTiming(6, { duration: 220 }),
      ),
      -1,
      false,
    );
    // `h` is a stable SharedValue for this mount instance.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, index]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scaleY: h.value / BAR_HEIGHT }],
  }));

  return <Animated.View style={[styles.bar, animatedStyle]} />;
}

/** Compact recording visualization for push-to-talk. */
export function VoiceWaveform({ active, barCount = 5 }: VoiceWaveformProps) {
  return (
    <View style={styles.row} accessibilityLabel={active ? 'Recording' : 'Idle'}>
      {Array.from({ length: barCount }, (_, idx) => (
        <WaveBar key={idx} index={idx} active={active} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 4,
    height: 22,
    minWidth: 48,
  },
  bar: {
    width: 4,
    height: BAR_HEIGHT,
    borderRadius: 2,
    backgroundColor: '#10B981',
    opacity: 0.95,
    // Grow from the baseline (bottom) so the scaleY animation reads like a
    // rising bar rather than expanding from the centre.
    transformOrigin: 'bottom',
  },
});
