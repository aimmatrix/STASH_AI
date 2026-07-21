import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { Mic } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';

import { VoiceWaveform } from '@/components/VoiceWaveform';
import { isProUser } from '@/lib/subscription';
import { supabase } from '@/lib/supabase';
import {
  cancelVoiceRecording,
  startVoiceRecording,
  stopVoiceRecording,
  transcribeAudioWithWhisper,
} from '@/lib/voice/whisper';
import { checkVoiceSttBudget } from '@/lib/voice/types';
import { normalizeUserFacingError, resolveVoiceUiError } from '@/lib/userFacingError';

export type VoiceInputButtonProps = {
  onTranscriptReady: (text: string) => void;
  /** Hard cap while finger is held (default 60s). Recording auto-stops at this boundary. */
  maxDurationSec?: number;
  onProRequired?: () => void;
  onError?: (message: string) => void;
  disabled?: boolean;
};

/**
 * Push-to-talk — hold to record with expo-av, release to transcribe via whisper-stt.
 * Pro-only: calls `onProRequired` when a free user attempts to record.
 */
export function VoiceInputButton({
  onTranscriptReady,
  maxDurationSec = 60,
  onProRequired,
  onError,
  disabled,
}: VoiceInputButtonProps) {
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const cappedRef = useRef(false);
  const maxMs = Math.max(1, maxDurationSec) * 1000;

  const handleMaxDuration = useCallback(async () => {
    if (cappedRef.current) return;
    cappedRef.current = true;
    setRecording(false);
    try {
      await cancelVoiceRecording();
    } catch {
      /* ignore */
    }
    onError?.('Maximum recording length reached.');
  }, [onError]);

  const guardProAndBudget = useCallback(async (): Promise<boolean> => {
    const okPro = await isProUser();
    if (!okPro) {
      onProRequired?.();
      return false;
    }
    const { data: { user } } = await supabase.auth.getUser();
    if (!user?.id) {
      onError?.(normalizeUserFacingError('AUTH_ERROR', 'voice').message);
      return false;
    }
    const budget = await checkVoiceSttBudget(user.id, maxMs);
    if (!budget.allowed) {
      onError?.(normalizeUserFacingError(budget.reason, 'voice').message);
      return false;
    }
    return true;
  }, [maxMs, onError, onProRequired]);

  const emitVoiceError = useCallback(
    (err: unknown) => {
      const resolved = resolveVoiceUiError(err);
      if (resolved.action === 'pro_required') {
        onProRequired?.();
        return;
      }
      onError?.(resolved.message);
    },
    [onError, onProRequired],
  );

  const onPressIn = async (_e: GestureResponderEvent) => {
    if (disabled || busy) return;
    cappedRef.current = false;
    const gate = await guardProAndBudget();
    if (!gate) return;

    try {
      setBusy(true);
      await startVoiceRecording(maxMs, handleMaxDuration);
      setRecording(true);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    } catch (err) {
      emitVoiceError(err ?? 'Could not start recording');
    } finally {
      setBusy(false);
    }
  };

  const onPressOut = async (_e: GestureResponderEvent) => {
    if (!recording) return;
    setRecording(false);
    setBusy(true);
    try {
      const { uri, durationMs } = await stopVoiceRecording();
      if (!uri) {
        onError?.('No audio captured. Try again.');
        return;
      }
      // expo-av's HIGH_QUALITY preset sometimes reports durationMs=0 even when
      // the file has real audio. Always send to Whisper if we have a URI;
      // assume at least 600ms when the reported duration is missing so the
      // server-side budget gate doesn't reject a real clip.
      const effectiveDuration = durationMs > 0 ? durationMs : 600;
      const text = await transcribeAudioWithWhisper(uri, effectiveDuration);
      if (text.length > 0) {
        onTranscriptReady(text);
      } else {
        onError?.("Didn't catch that. Try speaking a bit louder.");
      }
    } catch (err) {
      emitVoiceError(err ?? 'Transcription failed');
    } finally {
      setBusy(false);
    }
  };

  const showBusy = busy && !recording;

  return (
    <View style={styles.wrap}>
      {recording ? (
        <View style={styles.waveOverlay} pointerEvents="none">
          <VoiceWaveform active />
        </View>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Hold to speak to Atlas"
        disabled={disabled}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        style={({ pressed }) => [
          styles.button,
          pressed && styles.pressed,
          (disabled || showBusy) && styles.disabled,
          recording && styles.recordingGlow,
        ]}
      >
        {showBusy ? (
          <ActivityIndicator color="#10B981" />
        ) : (
          <Mic color={recording ? '#020617' : '#10B981'} size={22} strokeWidth={2} />
        )}
      </Pressable>
      <Text style={styles.hint} numberOfLines={1}>
        {recording ? 'Release to send' : 'Hold to talk'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  waveOverlay: {
    position: 'absolute',
    bottom: '100%',
    marginBottom: 6,
    alignItems: 'center',
  },
  button: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#111827',
    borderWidth: 1,
    borderColor: '#374151',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.9,
    transform: [{ scale: 0.96 }],
  },
  disabled: {
    opacity: 0.45,
  },
  recordingGlow: {
    backgroundColor: '#10B981',
    borderColor: '#059669',
  },
  hint: {
    position: 'absolute',
    top: '100%',
    marginTop: 4,
    color: '#9CA3AF',
    fontSize: 10,
    lineHeight: 12,
    fontFamily: 'Inter_400Regular',
    textAlign: 'center',
    width: 72,
  },
});
