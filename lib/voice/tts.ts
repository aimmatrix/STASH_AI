/**
 * TTS playback for Atlas messages via Supabase streaming proxy (tts-stream).
 * Playback is singleton and interruptible: call stopVoicePlayback() or start a new clip.
 */

import * as FileSystem from 'expo-file-system/legacy';
import { Audio } from 'expo-av';

import { supabase } from '../supabase';
import { getFunctionAuthHeaders } from '../functionAuth';

import { checkVoiceTtsBudget, commitVoiceTtsUsage } from './types';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;

const OPENAI_TTS_MAX_CHARS = 4096;

const playbackEndListeners = new Set<() => void>();

/** Subscribe to playback end / interrupt (singleton player). */
export function subscribeVoicePlaybackEnd(listener: () => void): () => void {
  playbackEndListeners.add(listener);
  return () => playbackEndListeners.delete(listener);
}

function notifyPlaybackEnd(): void {
  playbackEndListeners.forEach((fn) => {
    try {
      fn();
    } catch {
      /* ignore */
    }
  });
}

let activeSound: Audio.Sound | null = null;
let activeLocalUri: string | null = null;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  // eslint-disable-next-line no-undef
  return btoa(binary);
}

/** Hard-stop any in-flight TTS (unload + delete temp file). */
export async function stopVoicePlayback(): Promise<void> {
  const sound = activeSound;
  activeSound = null;
  const uri = activeLocalUri;
  activeLocalUri = null;

  if (sound) {
    try {
      await sound.stopAsync();
    } catch {
      /* ignore */
    }
    try {
      await sound.unloadAsync();
    } catch {
      /* ignore */
    }
    notifyPlaybackEnd();
  }

  if (uri) {
    try {
      await FileSystem.deleteAsync(uri, { idempotent: true });
    } catch {
      /* ignore */
    }
  }
}

export type PlayVoiceTtsOptions = {
  voice?: string;
  model?: string;
  /**
   * When true, do NOT switch the iOS audio session to playback-only
   * (allowsRecordingIOS:false). The caller has set a record-capable
   * (PlayAndRecord) session it needs to keep — e.g. the Solon voice call, which
   * runs a barge-in mic detector WHILE Solon speaks. Leaving the session alone
   * lets playback + recording coexist AND avoids a mid-stream category switch
   * that would interrupt playback (so it never "finishes" and never re-listens).
   * Default false: read-aloud flips to loud playback-only as before.
   */
  keepRecordingMode?: boolean;
};

/**
 * Fetches MP3 from edge (OpenAI TTS-1, streamed through the function) and plays locally.
 * Long audio is interruptible via stopVoicePlayback().
 */
export async function playVoiceTts(text: string, options: PlayVoiceTtsOptions = {}): Promise<void> {
  const trimmed = text.trim();
  if (!trimmed) return;

  const input = trimmed.slice(0, OPENAI_TTS_MAX_CHARS);
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Sign in required for read-aloud.');

  const budget = await checkVoiceTtsBudget(user.id, input.length);
  if (!budget.allowed) {
    throw new Error(budget.reason);
  }

  await stopVoicePlayback();

  // The Solon voice call passes keepRecordingMode so we DON'T flip to
  // playback-only: it has set a PlayAndRecord session for its barge-in mic, and a
  // mid-stream category switch here would kill that recorder AND interrupt
  // playback (so the clip never "finishes" → the call never re-listens).
  if (!options.keepRecordingMode) {
    await Audio.setAudioModeAsync({
      allowsRecordingIOS: false,
      playsInSilentModeIOS: true,
      playThroughEarpieceAndroid: false,
      shouldDuckAndroid: true,
    });
  }

  const auth = await getFunctionAuthHeaders();

  const res = await fetch(`${supabaseUrl}/functions/v1/tts-stream`, {
    method: 'POST',
    headers: {
      ...auth,
      apikey: supabaseAnonKey,
      'Content-Type': 'application/json',
      'x-client-info': 'stash-ai-voice',
    },
    body: JSON.stringify({
      text: input,
      voice: options.voice ?? 'alloy',
      model: options.model ?? 'tts-1',
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    let msg = errText;
    try {
      const j = JSON.parse(errText) as { error?: string };
      if (j.error) msg = j.error;
    } catch {
      /* keep raw */
    }
    throw new Error(msg || `TTS failed (${res.status})`);
  }

  const buf = await res.arrayBuffer();
  if (buf.byteLength === 0) {
    throw new Error('Empty audio response');
  }

  const base64 = arrayBufferToBase64(buf);
  const dir = FileSystem.cacheDirectory;
  if (!dir) {
    throw new Error('Cache directory unavailable');
  }
  const path = `${dir}stash-tts-${Date.now()}.mp3`;
  await FileSystem.writeAsStringAsync(path, base64, {
    encoding: FileSystem.EncodingType.Base64,
  });

  try {
    const { sound } = await Audio.Sound.createAsync(
      { uri: path },
      { shouldPlay: true, isLooping: false },
      (status) => {
        if (!status.isLoaded) return;
        if (status.didJustFinish) {
          stopVoicePlayback().catch(() => {});
        }
      },
    );

    activeSound = sound;
    activeLocalUri = path;
    await commitVoiceTtsUsage(user.id, input.length);
  } catch (e) {
    await FileSystem.deleteAsync(path, { idempotent: true }).catch(() => {});
    throw e;
  }
}

export function isVoicePlaybackActive(): boolean {
  return activeSound != null;
}
