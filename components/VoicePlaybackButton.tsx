import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Volume2, Square } from 'lucide-react-native';

import { isProUser } from '@/lib/subscription';
import { resolveVoiceUiError } from '@/lib/userFacingError';
import { playVoiceTts, stopVoicePlayback, subscribeVoicePlaybackEnd } from '@/lib/voice/tts';

export type VoicePlaybackButtonProps = {
  /** Plain text inside an Atlas bubble to read aloud */
  messageText: string;
  disabled?: boolean;
  onProRequired?: () => void;
  onError?: (message: string) => void;
};

/**
 * Per-message TTS control. Tap once to speak; tap again to interrupt singleton playback.
 */
export function VoicePlaybackButton({
  messageText,
  disabled,
  onProRequired,
  onError,
}: VoicePlaybackButtonProps) {
  const [loading, setLoading] = useState(false);
  const [playingSlice, setPlayingSlice] = useState<string | null>(null);

  const trimmed = messageText.trim();
  const slice = trimmed.slice(0, 4096);

  useEffect(() => {
    const unsub = subscribeVoicePlaybackEnd(() => {
      setPlayingSlice(null);
    });
    return unsub;
  }, []);

  const isPlayingThis = playingSlice != null && playingSlice === slice && slice.length > 0;

  const onPress = useCallback(async () => {
    if (disabled || loading) return;

    if (!trimmed) return;

    if (isPlayingThis) {
      await stopVoicePlayback();
      setPlayingSlice(null);
      return;
    }

    const ok = await isProUser();
    if (!ok) {
      onProRequired?.();
      return;
    }

    setLoading(true);
    setPlayingSlice(null);
    try {
      await playVoiceTts(slice);
      setPlayingSlice(slice);
    } catch (e) {
      const resolved = resolveVoiceUiError(e ?? 'Playback failed');
      if (resolved.action === 'pro_required') {
        onProRequired?.();
      } else {
        onError?.(resolved.message);
      }
    } finally {
      setLoading(false);
    }
  }, [disabled, loading, isPlayingThis, onError, onProRequired, slice, trimmed]);

  return (
    <View style={styles.hitArea}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={isPlayingThis ? 'Stop read-aloud' : 'Play read-aloud'}
        disabled={disabled}
        onPress={onPress}
        style={({ pressed }) => [styles.circle, pressed && styles.pressed, disabled && styles.disabled]}
      >
        {loading ? (
          <ActivityIndicator color="#10B981" size="small" />
        ) : isPlayingThis ? (
          <Square color="#FB7185" size={18} strokeWidth={2} fill="#FB7185" />
        ) : (
          <Volume2 color="#10B981" size={20} strokeWidth={2} />
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  hitArea: {
    marginLeft: 4,
    alignSelf: 'flex-start',
  },
  circle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#1E1E1E',
    borderWidth: 1,
    borderColor: '#374151',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.85,
  },
  disabled: {
    opacity: 0.4,
  },
});
