/**
 * Voice Atlas — shared types and per-day usage guardrails (Pro feature).
 * Mirrors the Atlas quota pattern: optimistic client-side ledger in AsyncStorage,
 * keyed per user and local calendar day (separate keys so eviction of other
 * caches does not reset caps — see cerebrum note on AI Whisper marker).
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

/** Pro default: 45 minutes STT per local day (sum of successful transcriptions). */
export const VOICE_PRO_STT_MS_PER_DAY = 45 * 60 * 1000;

/** Pro default: 25k TTS characters per local day (sum of successful syntheses). */
export const VOICE_PRO_TTS_CHARS_PER_DAY = 25_000;

/** OpenAI speech input hard cap we forward from the client hint (edge also clamps). */
export const VOICE_MAX_CLIP_MS = 60 * 60 * 1000;

/** Base deadline for one transcription round-trip (request + body read). */
export const VOICE_STT_TIMEOUT_BASE_MS = 30_000;
/** Never wait longer than this on a single transcription, whatever the clip length. */
export const VOICE_STT_TIMEOUT_MAX_MS = 120_000;

/**
 * Transcription deadline scaled to the clip. A fixed 30s was sized for the old
 * 45s recording cap; a 3-minute clip is ~4MB of base64 on the wire plus the
 * server's own Groq→OpenAI fallback (up to 45s), so it needs headroom that
 * grows with what was recorded. Half a second per recorded second, capped.
 */
export function sttTimeoutMs(durationMs: number): number {
  const ms = Number.isFinite(durationMs) ? Math.max(0, durationMs) : 0;
  return Math.min(VOICE_STT_TIMEOUT_MAX_MS, VOICE_STT_TIMEOUT_BASE_MS + Math.ceil(ms / 2));
}

export type VoiceBudgetCheck =
  | {
      allowed: true;
      usedSttMs: number;
      limitSttMs: number;
      usedTtsChars: number;
      limitTtsChars: number;
    }
  | {
      allowed: false;
      reason: string;
      usedSttMs: number;
      limitSttMs: number;
      usedTtsChars: number;
      limitTtsChars: number;
      kind: 'stt' | 'tts' | 'pro';
    };

export function localCalendarDateKey(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function sttKey(userId: string, dateKey: string): string {
  return `@stashai:voice_stt_ms:${userId}:${dateKey}`;
}

function ttsKey(userId: string, dateKey: string): string {
  return `@stashai:voice_tts_chars:${userId}:${dateKey}`;
}

async function readNumber(key: string): Promise<number> {
  const raw = await AsyncStorage.getItem(key);
  const n = raw == null ? 0 : Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

async function writeNumber(key: string, value: number): Promise<void> {
  await AsyncStorage.setItem(key, String(Math.max(0, Math.floor(value))));
}

/** @internal — exported for tests */
export function parseStoredInt(raw: string | null): number {
  if (raw == null) return 0;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

/**
 * Returns current ledger for the user's local day. Pro-only callers should
 * invoke after `isProUser()`; free users get allowed: false from higher-level UI.
 */
export async function getVoiceBudgetSnapshot(userId: string): Promise<{
  usedSttMs: number;
  usedTtsChars: number;
  limitSttMs: number;
  limitTtsChars: number;
}> {
  const dk = localCalendarDateKey();
  const [usedSttMs, usedTtsChars] = await Promise.all([
    readNumber(sttKey(userId, dk)),
    readNumber(ttsKey(userId, dk)),
  ]);
  return {
    usedSttMs,
    usedTtsChars,
    limitSttMs: VOICE_PRO_STT_MS_PER_DAY,
    limitTtsChars: VOICE_PRO_TTS_CHARS_PER_DAY,
  };
}

/** Before starting a clip up to `plannedDurationMs`, ensure the day has headroom. */
export async function checkVoiceSttBudget(
  userId: string,
  plannedDurationMs: number,
): Promise<VoiceBudgetCheck> {
  const snap = await getVoiceBudgetSnapshot(userId);
  const next = snap.usedSttMs + Math.max(0, plannedDurationMs);
  if (next > snap.limitSttMs) {
    const remainMin = Math.max(0, snap.limitSttMs - snap.usedSttMs) / 60_000;
    return {
      allowed: false,
      kind: 'stt',
      reason: `Daily voice transcription limit reached (${(snap.limitSttMs / 60_000).toFixed(0)} min). About ${remainMin.toFixed(1)} min left today — try again tomorrow or keep messages shorter.`,
      ...snap,
    };
  }
  return { allowed: true, ...snap };
}

/** After a successful Whisper round-trip, book actual audio length. */
export async function commitVoiceSttUsage(userId: string, actualDurationMs: number): Promise<void> {
  const dk = localCalendarDateKey();
  const key = sttKey(userId, dk);
  const cur = await readNumber(key);
  await writeNumber(key, cur + Math.max(0, Math.floor(actualDurationMs)));
}

/** Before TTS network call. */
export async function checkVoiceTtsBudget(userId: string, charCount: number): Promise<VoiceBudgetCheck> {
  const snap = await getVoiceBudgetSnapshot(userId);
  const n = Math.max(0, Math.floor(charCount));
  if (snap.usedTtsChars + n > snap.limitTtsChars) {
    const left = Math.max(0, snap.limitTtsChars - snap.usedTtsChars);
    return {
      allowed: false,
      kind: 'tts',
      reason: `Daily read-aloud limit reached (${snap.limitTtsChars.toLocaleString()} chars). About ${left.toLocaleString()} chars left today.`,
      ...snap,
    };
  }
  return { allowed: true, ...snap };
}

export async function commitVoiceTtsUsage(userId: string, charCount: number): Promise<void> {
  const dk = localCalendarDateKey();
  const key = ttsKey(userId, dk);
  const cur = await readNumber(key);
  await writeNumber(key, cur + Math.max(0, Math.floor(charCount)));
}
