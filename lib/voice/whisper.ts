/**
 * Client-side OpenAI Whisper via Supabase edge proxy (whisper-stt).
 * API keys stay on the server only.
 */

import * as FileSystem from 'expo-file-system/legacy';
import { Audio } from 'expo-av';

import { supabase } from '../supabase';
import { getFunctionAuthHeaders } from '../functionAuth';

import {
  checkVoiceSttBudget,
  commitVoiceSttUsage,
  VOICE_MAX_CLIP_MS,
} from './types';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;

let activeRecording: Audio.Recording | null = null;
let maxDurationTimer: ReturnType<typeof setTimeout> | null = null;

export async function ensureMicrophonePermission(): Promise<boolean> {
  const { status } = await Audio.requestPermissionsAsync();
  return status === 'granted';
}

export async function prepareVoiceAudioSession(): Promise<void> {
  await Audio.setAudioModeAsync({
    allowsRecordingIOS: true,
    playsInSilentModeIOS: true,
    shouldDuckAndroid: true,
    playThroughEarpieceAndroid: false,
    staysActiveInBackground: false,
  });
}

/**
 * Start recording; throws if permission denied or busy.
 * `onMaxDuration` fires when `maxDurationMs` elapses (recording still running — caller should stop).
 */
export async function startVoiceRecording(maxDurationMs: number, onMaxDuration?: () => void): Promise<void> {
  if (activeRecording) {
    throw new Error('Recording already in progress');
  }
  const ok = await ensureMicrophonePermission();
  if (!ok) throw new Error('Microphone permission is required to record voice.');

  await prepareVoiceAudioSession();

  const { recording } = await Audio.Recording.createAsync(
    Audio.RecordingOptionsPresets.HIGH_QUALITY,
    (status) => {
      if (!status.isRecording) return;
      if (status.durationMillis >= maxDurationMs) {
        onMaxDuration?.();
      }
    },
    250,
  );
  activeRecording = recording;

  if (maxDurationTimer) clearTimeout(maxDurationTimer);
  maxDurationTimer = setTimeout(() => {
    onMaxDuration?.();
  }, maxDurationMs);
}

/** Stop and return URI + duration; resets internal ref. Empty clip if duration < 300ms yields no transcript upstream. */
export async function stopVoiceRecording(): Promise<{ uri: string; durationMs: number }> {
  if (maxDurationTimer) {
    clearTimeout(maxDurationTimer);
    maxDurationTimer = null;
  }

  const rec = activeRecording;
  activeRecording = null;
  if (!rec) {
    return { uri: '', durationMs: 0 };
  }

  const uri = rec.getURI() ?? '';
  const status = await rec.stopAndUnloadAsync();
  const durationMs = status.durationMillis ?? 0;
  await Audio.setAudioModeAsync({
    allowsRecordingIOS: false,
    playsInSilentModeIOS: true,
  });
  return { uri, durationMs };
}

export async function cancelVoiceRecording(): Promise<void> {
  try {
    await stopVoiceRecording();
  } catch {
    activeRecording = null;
    if (maxDurationTimer) {
      clearTimeout(maxDurationTimer);
      maxDurationTimer = null;
    }
  }
}

/**
 * A transcript plus Whisper's own confidence signals, when the provider
 * reported them (verbose_json). Both are null when unavailable — callers must
 * treat null as "no data", never as a confident zero.
 */
export interface WhisperTranscription {
  text: string;
  /** Probability the clip contained no speech at all (0..1), or null. */
  noSpeechProb: number | null;
  /** Mean token log-probability (more negative = less confident), or null. */
  avgLogprob: number | null;
}

/**
 * Sends audio to whisper-stt. Enforces daily STT ms budget for the signed-in user.
 *
 * Text-only convenience wrapper over transcribeAudioWithWhisperDetailed, kept
 * for callers (Atlas push-to-talk) that don't need the confidence signals.
 */
export async function transcribeAudioWithWhisper(
  uri: string,
  durationMs: number,
  voiceCall = false,
): Promise<string> {
  const { text } = await transcribeAudioWithWhisperDetailed(uri, durationMs, voiceCall);
  return text;
}

/**
 * As transcribeAudioWithWhisper, but also returns Whisper's no_speech_prob /
 * avg_logprob so the Solon call can reject hallucinated speech over silence
 * (see looksLikeSilenceHallucination in lib/voiceTurnLogic.ts).
 */
export async function transcribeAudioWithWhisperDetailed(
  uri: string,
  durationMs: number,
  voiceCall = false,
): Promise<WhisperTranscription> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Sign in required for voice transcription.');

  const ms = Math.min(Math.max(0, durationMs), VOICE_MAX_CLIP_MS);
  const budget = await checkVoiceSttBudget(user.id, ms);
  if (!budget.allowed) {
    throw new Error(budget.reason);
  }

  if (!uri) throw new Error('No audio captured.');

  const base64 = await FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.Base64,
  });

  const auth = await getFunctionAuthHeaders();

  const res = await fetch(`${supabaseUrl}/functions/v1/whisper-stt`, {
    method: 'POST',
    headers: {
      ...auth,
      apikey: supabaseAnonKey,
      'Content-Type': 'application/json',
      'x-client-info': 'stash-ai-voice',
    },
    body: JSON.stringify({
      audio_base64: base64,
      mime_type: 'audio/mp4',
      duration_ms: ms,
      // Marks this as a Solon voice-call turn so the server allows a free user's
      // one-free-call window (Atlas push-to-talk omits it and stays Pro-only).
      voice_call: voiceCall,
    }),
  });

  const raw = await res.text();
  type SttPayload = {
    text?: string;
    error?: string;
    no_speech_prob?: number | null;
    avg_logprob?: number | null;
  };
  let payload: SttPayload = {};
  try {
    payload = JSON.parse(raw) as SttPayload;
  } catch {
    /* fall through */
  }

  if (!res.ok || payload.error) {
    throw new Error((payload.error ?? raw) || `Transcription failed (${res.status})`);
  }

  const text = typeof payload.text === 'string' ? payload.text.trim() : '';
  await commitVoiceSttUsage(user.id, ms);

  return {
    text,
    noSpeechProb: typeof payload.no_speech_prob === 'number' ? payload.no_speech_prob : null,
    avgLogprob: typeof payload.avg_logprob === 'number' ? payload.avg_logprob : null,
  };
}
