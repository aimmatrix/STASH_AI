/**
 * Client-side OpenAI Whisper via Supabase edge proxy (whisper-stt).
 * API keys stay on the server only.
 */

import * as FileSystem from 'expo-file-system/legacy';
import { Audio } from 'expo-av';

import { getCachedLanguage, captureLanguageRequest, assertLanguageRequestCurrent } from '../languageService';
import type { WhisperConfidenceMeta } from '../voiceTurnLogic';
import { setExpenseAudioActivity } from './expenseAudioGuard';
import { createSpeechRecording } from './recordingOptions';
import { getVoiceIdentity } from './voiceSession';

import {
  checkVoiceSttBudget,
  commitVoiceSttUsage,
  VOICE_MAX_CLIP_MS,
  sttTimeoutMs,
} from './types';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;

/**
 * Overall deadline for one voice HTTP round trip, body read included. React
 * Native's fetch has no timeout of its own.
 */

let activeRecording: Audio.Recording | null = null;
let maxDurationTimer: ReturnType<typeof setTimeout> | null = null;
// Permission, audio-session setup, and createAsync can all outlive a cancel.
// Count attempts rather than clearing a boolean on cancel, so an old attempt
// holds the expense-dictation guard until it has disposed any late recorder.
let pendingRecordingStarts = 0;
let recordingStopInFlight = false;
let recordingGeneration = 0;

function syncExpenseAudioActivity(): void {
  setExpenseAudioActivity('whisper-recording', !!activeRecording || pendingRecordingStarts > 0 || recordingStopInFlight);
}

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
  if (activeRecording || pendingRecordingStarts > 0 || recordingStopInFlight) {
    throw new Error('Recording already in progress');
  }
  const generation = ++recordingGeneration;
  pendingRecordingStarts += 1;
  syncExpenseAudioActivity();
  try {
    const ok = await ensureMicrophonePermission();
    if (!ok) throw new Error('Microphone permission is required to record voice.');
    if (generation !== recordingGeneration) throw new Error('Recording cancelled');

    await prepareVoiceAudioSession();
    if (generation !== recordingGeneration) throw new Error('Recording cancelled');

    // 16 kHz mono speech preset: Whisper resamples to that anyway, so the
    // upload is a quarter of the old 44.1 kHz stereo clip.
    const { recording } = await createSpeechRecording(
      (status) => {
        if (!status.isRecording) return;
        if (status.durationMillis >= maxDurationMs) {
          onMaxDuration?.();
        }
      },
      250,
    );
    if (generation !== recordingGeneration) {
      try { await recording.stopAndUnloadAsync(); } catch { /* cancelled while starting */ }
      throw new Error('Recording cancelled');
    }
    activeRecording = recording;

    if (maxDurationTimer) clearTimeout(maxDurationTimer);
    maxDurationTimer = setTimeout(() => {
      onMaxDuration?.();
    }, maxDurationMs);
  } finally {
    pendingRecordingStarts -= 1;
    syncExpenseAudioActivity();
  }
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
    syncExpenseAudioActivity();
    return { uri: '', durationMs: 0 };
  }
  recordingStopInFlight = true;
  syncExpenseAudioActivity();
  try {
    const uri = rec.getURI() ?? '';
    const status = await rec.stopAndUnloadAsync();
    const durationMs = status.durationMillis ?? 0;
    await Audio.setAudioModeAsync({
      allowsRecordingIOS: false,
      playsInSilentModeIOS: true,
    });
    return { uri, durationMs };
  } finally {
    recordingStopInFlight = false;
    syncExpenseAudioActivity();
  }
}

export async function cancelVoiceRecording(): Promise<void> {
  recordingGeneration += 1;
  syncExpenseAudioActivity();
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

/** Server cap on the vocabulary hint — mirrors WHISPER_PROMPT_MAX_CHARS. */
const VOCABULARY_HINT_MAX_CHARS = 400;
/** Hard ceiling on how many merchant names we are willing to send. */
export const VOCABULARY_HINT_MAX_TERMS = 8;

export interface TranscribeOptions {
  /**
   * The reply/UI language for this user. Passing it lets Whisper skip its own
   * language-ID pass (faster) and stops a short non-English turn coming back as
   * English-sounding nonsense. Defaults to the app's cached resolved language;
   * pass `null` to force auto-detection.
   */
  language?: string | null;
  /**
   * Proper nouns to bias decoding toward — the user's frequent MERCHANT names
   * ("Pret", "Ocado", "Tesco"), which Whisper otherwise mangles. NEVER put
   * anything else here: this string leaves the device and is sent to the STT
   * provider, so no names, addresses, amounts, account numbers or free text.
   */
  vocabularyHints?: readonly string[] | null;
}

/** The whisper-stt payload — text plus Whisper's own confidence signals. */
export interface WhisperTranscription extends WhisperConfidenceMeta {
  text: string;
}

/**
 * Build the `prompt` field from merchant names: de-duplicated (case-insensitive),
 * control characters and separators stripped, at most 8 terms, capped at the
 * server's 400-char limit so nothing is silently truncated mid-word.
 */
export function buildVocabularyHint(terms: readonly string[] | null | undefined): string | undefined {
  if (!terms || terms.length === 0) return undefined;
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const raw of terms) {
    if (typeof raw !== 'string') continue;
    const term = raw
      .replace(/[\u0000-\u001F\u007F-\u009F]+/g, ' ')
      // Commas are the separator; a stray one would split a merchant name.
      .replace(/[,;]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 40);
    if (term.length === 0) continue;
    const key = term.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push(term);
    if (cleaned.length >= VOCABULARY_HINT_MAX_TERMS) break;
  }
  if (cleaned.length === 0) return undefined;

  // Drop whole terms (never a partial word) until the joined string fits.
  while (cleaned.length > 0 && cleaned.join(', ').length + 1 > VOCABULARY_HINT_MAX_CHARS) {
    cleaned.pop();
  }
  return cleaned.length > 0 ? `${cleaned.join(', ')}.` : undefined;
}

function resolveSttLanguage(options?: TranscribeOptions): string | undefined {
  if (options && 'language' in options) {
    // Explicit null = "let Whisper auto-detect".
    return typeof options.language === 'string' && options.language.trim().length > 0
      ? options.language
      : undefined;
  }
  return getCachedLanguage()?.code;
}

/**
 * Sends audio to whisper-stt and returns the transcript PLUS Whisper's own
 * confidence signals (no_speech_prob / avg_logprob), which the caller feeds to
 * looksLikeSilenceHallucination so a clip of silence doesn't become a turn.
 * Enforces the daily STT ms budget for the signed-in user.
 */
export async function transcribeAudioDetailed(
  uri: string,
  durationMs: number,
  voiceCall = false,
  options?: TranscribeOptions,
): Promise<WhisperTranscription> {
  // Identity AND bearer from the local session (no per-turn getUser() network
  // call). Only a device with no usable session gets the fatal "Sign in
  // required"; a network blip here is a transient retry.
  const requestLanguage = await captureLanguageRequest();
  const identity = await getVoiceIdentity('Sign in required for voice transcription.');
  assertLanguageRequestCurrent(requestLanguage);

  // The edge contract requires a positive duration. Quota accounting itself is
  // server-authoritative and uses decoded bytes; this remains a UX budget hint.
  const ms = Math.min(Math.max(1, durationMs), VOICE_MAX_CLIP_MS);
  const budget = await checkVoiceSttBudget(identity.userId, ms);
  if (!budget.allowed) {
    throw new Error(budget.reason);
  }

  if (!uri) throw new Error('No audio captured.');

  const base64 = await FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.Base64,
  });

  const language = resolveSttLanguage(options);
  assertLanguageRequestCurrent(requestLanguage);
  const prompt = buildVocabularyHint(options?.vocabularyHints);

  // One deadline covering the request AND the body read — RN's fetch has no
  // timeout, so a socket that connects then stalls mid-body would leave the
  // call waiting on a transcription that never arrives. 'timed out' in the
  // message is what classifyVoiceError reads to retry instead of hanging up.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), sttTimeoutMs(ms));
  let res: Response;
  let raw: string;
  try {
    res = await fetch(`${supabaseUrl}/functions/v1/whisper-stt`, {
      method: 'POST',
      headers: {
        ...identity.headers,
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
        // Both are optional and validated server-side; omitted entirely when
        // unknown so the request is byte-identical to the old one.
        ...(language ? { language } : {}),
        ...(prompt ? { prompt } : {}),
      }),
      signal: controller.signal,
    });

    raw = await res.text();
  } catch (err) {
    if (controller.signal.aborted) {
      throw new Error('Transcription timed out. Trying again.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }

  assertLanguageRequestCurrent(requestLanguage);
  type WhisperPayload = {
    text?: string;
    error?: string;
    no_speech_prob?: number | null;
    avg_logprob?: number | null;
  };
  let payload: WhisperPayload = {};
  try {
    payload = JSON.parse(raw) as WhisperPayload;
  } catch {
    /* fall through */
  }

  if (!res.ok || payload.error) {
    throw new Error((payload.error ?? raw) || `Transcription failed (${res.status})`);
  }

  const text = typeof payload.text === 'string' ? payload.text.trim() : '';
  await commitVoiceSttUsage(identity.userId, ms);

  assertLanguageRequestCurrent(requestLanguage);
  return {
    text,
    // null (not 0) when the provider reported nothing — "no data" must stay
    // distinguishable from "confident speech" for the hallucination filter.
    no_speech_prob: typeof payload.no_speech_prob === 'number' ? payload.no_speech_prob : null,
    avg_logprob: typeof payload.avg_logprob === 'number' ? payload.avg_logprob : null,
  };
}

/**
 * Text-only wrapper. Kept for the push-to-talk dictation call sites
 * (components/VoiceInputButton.tsx), which have no use for the confidence
 * signals.
 */
export async function transcribeAudioWithWhisper(
  uri: string,
  durationMs: number,
  voiceCall = false,
  options?: TranscribeOptions,
): Promise<string> {
  const { text } = await transcribeAudioDetailed(uri, durationMs, voiceCall, options);
  return text;
}
