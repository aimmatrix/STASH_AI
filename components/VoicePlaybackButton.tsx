import React, { useCallback, useEffect, useState } from 'react';
import { text } from '../constants/designTokens';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Volume2, Square } from 'lucide-react-native';

import { captureLanguageRequest, assertLanguageRequestCurrent } from '../lib/languageService';
import { Analytics } from '@/lib/analytics';
import { isProUser } from '@/lib/subscription';
import { resolveVoiceUiError } from '@/lib/userFacingError';
import { playVoiceTts, stopVoicePlayback, subscribeVoicePlaybackEnd } from '@/lib/voice/tts';

export type VoicePlaybackButtonProps = {
  /** Plain text inside an Atlas bubble to read aloud */
  messageText: string;
  language?: string;
  /**
   * Solon character id (lib/solonCharacter). Set ONLY for Solon replies and
   * roast replies — tts-stream picks the matching voice off it. Atlas's own
   * replies pass nothing and keep the default voice.
   */
  character?: string;
  disabled?: boolean;
  onProRequired?: () => void;
  onError?: (message: string) => void;
};

/**
 * Per-message TTS control. Tap once to speak; tap again to interrupt singleton playback.
 */
export function VoicePlaybackButton({
  messageText,
  language,
  character,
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

    const request = await captureLanguageRequest();
    let ok: boolean;
    try {
      ok = await isProUser();
      assertLanguageRequestCurrent(request);
    } catch (error) {
      if ((error as Error)?.name !== 'AbortError') onError?.(resolveVoiceUiError(error).message);
      return;
    }
    if (!ok) {
      onProRequired?.();
      return;
    }

    setLoading(true);
    setPlayingSlice(null);
    try {
      await playVoiceTts(slice, { character, ...(language ? { language } : {}) });
      assertLanguageRequestCurrent(request);
      setPlayingSlice(slice);
      if (character) {
        try { Analytics.characterVoicePlayed({ character, surface: 'chat' }); } catch { /* best-effort */ }
      }
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return;
      const resolved = resolveVoiceUiError(e ?? 'Playback failed');
      if (resolved.action === 'pro_required') {
        onProRequired?.();
      } else {
        onError?.(resolved.message);
      }
    } finally {
      setLoading(false);
    }
  }, [disabled, loading, isPlayingThis, onError, onProRequired, slice, trimmed, character, language]);

  return (
    <View style={styles.hitArea}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={isPlayingThis ? 'Stop read-aloud' : 'Play read-aloud'}
        disabled={disabled}
        onPress={onPress}
        hitSlop={12}
        style={({ pressed }) => [styles.circle, pressed && styles.pressed, disabled && styles.disabled]}
      >
        {loading ? (
          <ActivityIndicator color="#10B981" size="small" />
        ) : isPlayingThis ? (
          <Square color="#FB7185" size={14} strokeWidth={2} fill="#FB7185" />
        ) : (
          <Volume2 color={text.weekday} size={16} strokeWidth={2} />
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  hitArea: {
    alignSelf: 'flex-start',
  },
  // A bare glyph, not a ringed control: the reply is plain text on the
  // surface and read-aloud should weigh less than the words it reads.
  circle: {
    width: 32,
    height: 28,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.85,
  },
  disabled: {
    opacity: 0.4,
  },
});
