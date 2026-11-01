import { captureLanguageRequest, assertLanguageRequestCurrent } from '../languageService';
/**
 * TTS playback for Atlas / Solon messages via the Supabase tts-stream proxy.
 *
 * Two playback modes share one stop/teardown + end-signal model:
 *   • playVoiceTts(text)         — single blob. Synthesize the whole clip, then
 *                                  play. Used by read-aloud (VoicePlaybackButton).
 *                                  Behaviour is intentionally UNCHANGED.
 *   • playVoiceTtsChunked(text)  — sentence-chunked, one-ahead prefetched, gapless
 *                                  playback. Used by the Solon voice call so audio
 *                                  starts after the FIRST sentence (~1s) instead of
 *                                  after the whole reply (the old latency killer).
 *
 * Both register their sounds + temp files so stopVoicePlayback() is a single
 * hard-stop for tap-interrupt / barge-in / teardown, and notifyPlaybackEnd()
 * fires exactly once per utterance (natural end OR stop).
 */

import { cachedGreetingAudio } from './greetingCache';
import { registerExpensePlaybackProbe } from './expenseAudioGuard';
import * as FileSystem from 'expo-file-system/legacy';
import { Audio } from 'expo-av';

import { uint8ArrayToBase64 } from '../base64';

import { checkVoiceTtsBudget, commitVoiceTtsUsage } from './types';
import { splitIntoSpeakableChunks } from './ttsChunker';
import { playbackCaptionProgress, runChunkedPlayback, type ChunkPlayer } from './ttsPipeline';
import { getVoiceIdentity } from './voiceSession';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;

const OPENAI_TTS_MAX_CHARS = 4096;

/**
 * Who is speaking. Solon (the live call) and Atlas (read-aloud) had the SAME
 * voice, so the call sounded like the chat feature reading out loud rather than
 * someone on the phone. Atlas keeps 'alloy', the voice read-aloud shipped with.
 *
 * 'onyx' is now a PERSONA MARKER as much as a voice: every shipped build sends
 * voice 'onyx' for plain Solon, and tts-stream routes exactly that to Solon's
 * ElevenLabs voice (SOLON_DEFAULT_TTS, default 'elevenlabs'; see
 * supabase/functions/tts-stream/route.ts). OpenAI tts-1 'onyx' measured p50
 * 1.8-2.25 s to first byte against 0.2-0.36 s for ElevenLabs turbo, so the
 * switch is server-side and reaches old builds too. With SOLON_DEFAULT_TTS=
 * 'openai' (or no ElevenLabs key) the server speaks OpenAI 'onyx' as before.
 * Keep sending 'onyx' for Solon: changing it would change the routing.
 */
export type VoicePersona = 'atlas' | 'solon';

export const PERSONA_VOICES: Record<VoicePersona, string> = {
  solon: 'onyx',
  atlas: 'alloy',
};

const DEFAULT_PERSONA: VoicePersona = 'atlas';

function resolveVoice(options: { voice?: string; persona?: VoicePersona }): string {
  if (typeof options.voice === 'string' && options.voice.length > 0) return options.voice;
  return PERSONA_VOICES[options.persona ?? DEFAULT_PERSONA];
}

// Chunked-playback tuning. The goal is fast FIRST audio without a bunch of
// audible "breaks" between sentences (each separately-synthesized chunk has a
// little leading/trailing silence + a hand-off, so MORE chunks = MORE pauses,
// and a long pause reads as "Solon is done talking").
//
// Strategy: a small-ish FIRST chunk (just the opening sentence → first word in
// ~1s), then pack ALL the remaining sentences into as few chunks as possible so
// the rest plays as one continuous stream. For Solon's typical 2-3 sentence
// reply this yields exactly TWO chunks (opening sentence + the rest) → a single
// natural seam at the first sentence boundary instead of three.
//
// FIRST_MAX is generous enough that a normal opening sentence is never split
// mid-sentence (which would add a jarring break); MAX is large so the remainder
// is usually one synth. The remainder is prefetched during the first chunk's
// playback, so the single seam is near-gapless. (If the server ever speaks
// OpenAI again, keep 'tts-1': tts-1-hd is SLOWER to synthesize.)
const CHUNK_FIRST_MAX_CHARS = 140;
const CHUNK_MAX_CHARS = 600;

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

// ── Single-blob playback state (playVoiceTts) ───────────────────────────────
let activeSound: Audio.Sound | null = null;
/**
 * Overall deadline for one voice HTTP round trip, body read included. React
 * Native's fetch has no timeout of its own, so without this a stalled socket
 * strands the call indefinitely.
 */
const VOICE_HTTP_TIMEOUT_MS = 30_000;

let activeLocalUri: string | null = null;

/**
 * The message a chunked synth rejects with when stopVoicePlayback cancelled it.
 * Never shown: a cancelled utterance resolves quietly (see playVoiceTtsChunked).
 */
const VOICE_SYNTH_CANCELLED = 'Voice synthesis cancelled.';

// In-flight CHUNKED synth requests. stopVoicePlayback aborts them, so a
// cancelled utterance (the user tapped the orb, or the thinking filler the
// moment the real reply is ready) settles at once instead of finishing a
// download nobody will hear — and can never land a temp file in pendingPaths
// after the stop that was meant to clear it. Read-aloud's single-blob path is
// deliberately not registered (its behaviour is unchanged).
// Each entry carries the chunked session that started it, so one utterance can
// abandon its own requests (after a fatal chunk-0 failure) without touching
// anything else.
const inflightChunkSynths = new Set<{ controller: AbortController; cancelled: boolean; session: number }>();

/** Abort the chunked synth requests one session still has in flight. */
function abortChunkSynthsFor(session: number): void {
  for (const inflight of inflightChunkSynths) {
    if (inflight.session !== session) continue;
    inflight.cancelled = true;
    inflight.controller.abort();
    inflightChunkSynths.delete(inflight);
  }
}

// ── Chunked playback state (playVoiceTtsChunked) ────────────────────────────
// A monotonic session token; bumping it aborts any in-flight chunked pipeline.
let chunkSession = 0;
// The session id that still OWES a terminal notifyPlaybackEnd (0 = none). This is
// what guarantees EXACTLY ONE end-signal per chunked utterance even in the narrow
// window where an interrupt lands between chunks while the next is still being
// fetched (registry + pendingPaths both momentarily empty, so the hadAny check
// alone would notify zero times and strand the call in "speaking").
let chunkEndSession = 0;
// Every live chunk Audio.Sound → its temp uri + a `settle` that resolves the
// orchestrator's waitForEnd (so a hard-stop unblocks a chunk that is mid-play).
const chunkRegistry = new Map<Audio.Sound, { uri: string | null; settle: () => void }>();
// Temp files written but not yet owned by a Sound — tracked so an interrupt
// BETWEEN write and createAsync still deletes the file (no orphaned .mp3).
const pendingPaths = new Set<string>();
let tempCounter = 0;

/** Fire the single terminal end-signal a chunked utterance owes, at most once. */
function fireChunkEnd(): void {
  if (chunkEndSession !== 0) {
    chunkEndSession = 0;
    notifyPlaybackEnd();
  }
}

/**
 * Fetch one mp3 from the edge proxy and write it to a temp file. Shared by both
 * playback paths so their synthesis is byte-identical. The path is tracked in
 * `pendingPaths` BEFORE the network/createAsync work so an interrupt in that
 * window still cleans it up.
 */
async function synthesizeToFile(
  input: string,
  auth: Record<string, string>,
  voice: string,
  model: string,
  voiceCall: boolean,
  character?: string,
  opts: { abortOnStop?: boolean; session?: number; language?: string } = {},
): Promise<string> {
  const requestLanguage = await captureLanguageRequest();
  // One deadline covering the request AND the body read. Without it a socket
  // that connects and then stalls mid-body hangs forever: fetch's promise has
  // already resolved, so nothing downstream ever fires, and a Solon call sits in
  // 'speaking' with no audio and no error. 'timed out' in the message is what
  // classifyVoiceError reads to make this a RETRY rather than a hang-up.
  const controller = new AbortController();
  const inflight = { controller, cancelled: false, session: opts.session ?? 0 };
  if (opts.abortOnStop) inflightChunkSynths.add(inflight);
  const timer = setTimeout(() => controller.abort(), VOICE_HTTP_TIMEOUT_MS);
  let buf: ArrayBuffer;
  try {
    const res = await fetch(`${supabaseUrl}/functions/v1/tts-stream`, {
      method: 'POST',
      headers: {
        ...auth,
        apikey: supabaseAnonKey,
        'Content-Type': 'application/json',
        'x-client-info': 'stash-ai-voice',
      },
      // voice_call marks a Solon call turn so the proxy allows a free user's
      // one-free-call window; Atlas read-aloud omits it and stays Pro-only.
      body: JSON.stringify({
        text: input,
        voice,
        model,
        voice_call: voiceCall,
        ...(character && character !== 'solon' ? { character } : {}),
        // Pins the voice to the reply language; the server falls back to the
        // profile when this is absent (older builds), so it only sharpens things.
        language: opts.language ?? requestLanguage.code,
      }),
      signal: controller.signal,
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

    buf = await res.arrayBuffer();
  } catch (err) {
    if (inflight.cancelled) throw new Error(VOICE_SYNTH_CANCELLED);
    if (controller.signal.aborted) {
      throw new Error('Voice synthesis timed out. Trying again.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
    inflightChunkSynths.delete(inflight);
  }
  assertLanguageRequestCurrent(requestLanguage);
  // Stopped after the body landed: write nothing, register nothing.
  if (inflight.cancelled) throw new Error(VOICE_SYNTH_CANCELLED);

  if (buf.byteLength === 0) {
    throw new Error('Empty audio response');
  }

  const dir = FileSystem.cacheDirectory;
  if (!dir) {
    throw new Error('Cache directory unavailable');
  }
  const path = `${dir}stash-tts-${Date.now()}-${tempCounter++}.mp3`;
  pendingPaths.add(path); // track before the write so an interrupt can clean it
  const base64 = uint8ArrayToBase64(new Uint8Array(buf));
  await FileSystem.writeAsStringAsync(path, base64, {
    encoding: FileSystem.EncodingType.Base64,
  });
  return path;
}

/** Best-effort: delete leftover tts temp files from a previous crashed session. */
let prunedOnce = false;
async function pruneOldTtsTempFiles(): Promise<void> {
  if (prunedOnce) return;
  prunedOnce = true;
  try {
    const dir = FileSystem.cacheDirectory;
    if (!dir) return;
    const entries = await FileSystem.readDirectoryAsync(dir);
    await Promise.all(
      entries
        .filter((n) => (n.startsWith('stash-tts-') && n.endsWith('.mp3'))
          || (n.startsWith('solon-greeting-') && n.endsWith('.tmp')))
        .map((n) => FileSystem.deleteAsync(`${dir}${n}`, { idempotent: true }).catch(() => {})),
    );
  } catch {
    /* best-effort only */
  }
}

/**
 * Hard-stop ALL in-flight TTS — single-blob AND chunked — and fire the
 * end-signal exactly once if anything was actually playing/pending. Bumping the
 * chunk session makes any running chunked pipeline abort at its next checkpoint.
 */
let pendingPlaybackStarts = 0;
let pendingPlaybackStops = 0;
registerExpensePlaybackProbe(() => pendingPlaybackStarts > 0 || pendingPlaybackStops > 0 || isVoicePlaybackActive());

export async function stopVoicePlayback(): Promise<void> {
  pendingPlaybackStops++;
  try { await stopVoicePlaybackInternal(); }
  finally { pendingPlaybackStops--; }
}

async function stopVoicePlaybackInternal(): Promise<void> {
  // Abort any chunked pipeline first so it stops scheduling more chunks, and
  // cut its in-flight synth requests so it settles now rather than later.
  chunkSession += 1;
  for (const inflight of inflightChunkSynths) {
    inflight.cancelled = true;
    inflight.controller.abort();
  }
  inflightChunkSynths.clear();
  let hadAny = false;

  // Single-blob slot.
  const sound = activeSound;
  activeSound = null;
  const uri = activeLocalUri;
  activeLocalUri = null;
  if (sound) {
    hadAny = true;
    try { await sound.stopAsync(); } catch { /* ignore */ }
    try { await sound.unloadAsync(); } catch { /* ignore */ }
  }
  if (uri) {
    try { await FileSystem.deleteAsync(uri, { idempotent: true }); } catch { /* ignore */ }
  }

  // Chunked sounds.
  if (chunkRegistry.size > 0) hadAny = true;
  const entries = [...chunkRegistry.entries()];
  chunkRegistry.clear();
  for (const [s, meta] of entries) {
    meta.settle(); // unblock any waitForEnd awaiting this sound
    try { await s.stopAsync(); } catch { /* ignore */ }
    try { await s.unloadAsync(); } catch { /* ignore */ }
    if (meta.uri) {
      try { await FileSystem.deleteAsync(meta.uri, { idempotent: true }); } catch { /* ignore */ }
    }
  }

  // Temp files written but not yet owned by a Sound.
  const paths = [...pendingPaths];
  pendingPaths.clear();
  for (const p of paths) {
    hadAny = true;
    try { await FileSystem.deleteAsync(p, { idempotent: true }); } catch { /* ignore */ }
  }

  // End-signal: if a chunked utterance was live, fire its single owed end even if
  // nothing was mid-flight at this instant (the inter-chunk fetch gap) — that is
  // what keeps the call from sticking in "speaking" on a badly-timed interrupt.
  // Otherwise the single-blob path notifies iff it actually stopped something.
  if (chunkEndSession !== 0) {
    fireChunkEnd();
  } else if (hadAny) {
    notifyPlaybackEnd();
  }
}

export type PlayVoiceTtsOptions = {
  /** Explicit OpenAI voice id. Overrides `persona` when set (escape hatch). */
  voice?: string;
  /**
   * Solon character id (lib/solonCharacter.ts). tts-stream resolves the
   * character's model, voice and steering text SERVER-side; anything it does
   * not know falls back to `voice`/`model` below. Omit (or 'solon') for the
   * plain voice. Only Solon turns and Roast Me replies pass it.
   */
  character?: string;
  /**
   * The reply language (a UI language code). Sent with every chunk so the voice
   * is pinned to it instead of guessing from a short chunk like "Ha!". Optional:
   * without it the server uses the profile language.
   */
  language?: string;
  /** Who is speaking — resolves to a voice via PERSONA_VOICES. Default 'atlas'. */
  persona?: VoicePersona;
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

async function setPlaybackOnlyMode(): Promise<void> {
  await Audio.setAudioModeAsync({
    allowsRecordingIOS: false,
    playsInSilentModeIOS: true,
    playThroughEarpieceAndroid: false,
    shouldDuckAndroid: true,
  });
}

/**
 * Single-blob TTS: synthesize the WHOLE clip, then play it. Interruptible via
 * stopVoicePlayback(). Behaviour is intentionally unchanged — read-aloud
 * (VoicePlaybackButton) depends on it.
 */
export async function playVoiceTts(text: string, options: PlayVoiceTtsOptions = {}): Promise<void> {
  pendingPlaybackStarts++;
  try { await playVoiceTtsInternal(text, options); }
  finally { pendingPlaybackStarts--; }
}

async function playVoiceTtsInternal(text: string, options: PlayVoiceTtsOptions): Promise<void> {
  const trimmed = text.trim();
  if (!trimmed) return;

  const input = trimmed.slice(0, OPENAI_TTS_MAX_CHARS);
  // Local session, not a getUser() network call: a blip must not read as
  // "signed out" (see lib/voice/voiceSession.ts).
  const identity = await getVoiceIdentity('Sign in required for read-aloud.');

  const budget = await checkVoiceTtsBudget(identity.userId, input.length);
  if (!budget.allowed) {
    throw new Error(budget.reason);
  }

  await stopVoicePlayback();

  // The Solon voice call passes keepRecordingMode so we DON'T flip to
  // playback-only: it has set a PlayAndRecord session for its barge-in mic, and a
  // mid-stream category switch here would kill that recorder AND interrupt
  // playback (so the clip never "finishes" → the call never re-listens).
  if (!options.keepRecordingMode) {
    await setPlaybackOnlyMode();
  }

  // keepRecordingMode is set only by the Solon voice call → use it as the
  // voice_call signal so the free-call window applies there but not read-aloud.
  const path = await synthesizeToFile(
    input,
    identity.headers,
    resolveVoice(options),
    options.model ?? 'tts-1',
    options.keepRecordingMode === true,
    options.character,
    { language: options.language },
  );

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
    pendingPaths.delete(path);
    await commitVoiceTtsUsage(identity.userId, input.length);
  } catch (e) {
    pendingPaths.delete(path);
    await FileSystem.deleteAsync(path, { idempotent: true }).catch(() => {});
    throw e;
  }
}

export type PlayVoiceTtsChunkedOptions = PlayVoiceTtsOptions & {
  /** Fires when chunk `index` BEGINS audible playback (drives captions + orb). */
  cacheGreeting?: boolean;
  onChunkStart?: (index: number, sentence: string) => void;
  /** Fires when chunk `index` finishes playing. */
  onChunkEnd?: (index: number) => void;
  /**
   * Fires from the native audio clock while a chunk is audible. `progress` is
   * clamped to 0..1 and lets captions follow speech instead of revealing the
   * whole synthesized sentence before it has been heard.
   */
  onChunkProgress?: (index: number, sentence: string, progress: number) => void;
  /**
   * The reply was CUT SHORT: chunk 0 played but a later chunk failed to
   * synthesize, so Solon stopped mid-thought. Fires at most once, before the
   * playback-end signal. The returned promise still RESOLVES (it resolved at
   * chunk 0 anyway), so this callback is the only way the caller can tell a
   * truncated reply from a complete one — and app/solon-call.tsx uses it to show
   * the "Lost the connection mid-sentence" line instead of going silently quiet.
   */
  onTruncated?: (info: { truncated: true; spokenChunks: number; totalChunks: number }) => void;
  /**
   * Checked once, synchronously, right before this utterance takes the player.
   * True → return WITHOUT speaking, stopping anything, or owing an end-signal.
   * The call's thinking filler uses it: if the real reply is ready while the
   * filler is still setting up, the filler must not start (or stop the reply).
   */
  skipIf?: () => boolean;
};

interface ChunkHandle {
  sound: Audio.Sound;
  uri: string;
  finished: Promise<void>;
  /** Char count of this chunk's text — used to derive the waitForEnd backstop. */
  chars: number;
}

// Wall-clock backstop for a single chunk's playback. waitForEnd resolves only via
// expo-av's didJustFinish (or stop/dispose); an iOS interruption / route-change
// can drop didJustFinish, parking the loop forever and sticking the call in
// 'speaking' (the recording side has its own backstop in solonCall.ts; the
// speaking side had none). Estimate clip length from text (~14 chars/sec) and add
// a generous pad so this fires only well past any legitimate clip — never
// truncating real playback.
const TTS_CHARS_PER_SEC = 14;
const TTS_BACKSTOP_PAD_MS = 3000;
function chunkBackstopMs(chars: number): number {
  return Math.ceil((Math.max(0, chars) / TTS_CHARS_PER_SEC) * 1000) + TTS_BACKSTOP_PAD_MS;
}

/**
 * Sentence-chunked, one-ahead-prefetched, gapless TTS. Resolves the instant
 * chunk 0 STARTS playing (so the caller can arm barge-in while the rest
 * streams). notifyPlaybackEnd fires exactly once — after the final chunk OR on
 * stopVoicePlayback. A chunk-0 failure rejects (fatal); a later-chunk failure
 * stops cleanly after the last good chunk.
 */
export async function playVoiceTtsChunked(
  text: string,
  options: PlayVoiceTtsChunkedOptions = {},
): Promise<void> {
  pendingPlaybackStarts++;
  try { await playVoiceTtsChunkedInternal(text, options); }
  finally { pendingPlaybackStarts--; }
}

async function playVoiceTtsChunkedInternal(text: string, options: PlayVoiceTtsChunkedOptions): Promise<void> {
  const trimmed = text.trim();
  const chunks = splitIntoSpeakableChunks(trimmed, {
    maxChars: CHUNK_MAX_CHARS,
    firstChunkMaxChars: CHUNK_FIRST_MAX_CHARS,
  });
  if (chunks.length === 0) {
    notifyPlaybackEnd();
    return;
  }

  const identity = await getVoiceIdentity('Sign in required for read-aloud.');
  const userId = identity.userId;

  // Whole-reply budget gate. The pipeline prefetches ALL chunks concurrently, so
  // each per-chunk checkVoiceTtsBudget races the same pre-commit snapshot and the
  // daily cap could be over-run by the non-first chunks. Check the FULL char total
  // (sum of the same chunk.length used for synthesis) once up front and reject the
  // whole utterance if it would exceed the cap — mirroring the single-blob
  // playVoiceTts path. The per-chunk commit stays as the real ledger write.
  const totalChars = chunks.reduce((sum, sentence) => sum + sentence.length, 0);
  const budget = await checkVoiceTtsBudget(userId, totalChars);
  if (!budget.allowed) {
    throw new Error(budget.reason);
  }

  if (options.skipIf?.()) return;
  await stopVoicePlayback();
  await pruneOldTtsTempFiles();

  if (!options.keepRecordingMode) {
    await setPlaybackOnlyMode();
  }

  const auth = identity.headers;
  const voice = resolveVoice(options);
  const model = options.model ?? 'tts-1';

  // Chunked playback is the Solon call path (keepRecordingMode); pass voice_call
  // so the free-call window applies. A non-Solon caller (no keepRecordingMode)
  // would stay Pro-only.
  const voiceCall = options.keepRecordingMode === true;

  // No await between this check and claiming the session: a caller that set
  // its skip flag and then called stopVoicePlayback() is guaranteed that this
  // utterance either never starts or is cancelled by that stop.
  if (options.skipIf?.()) return;
  const session = ++chunkSession;
  // This utterance now owes exactly one terminal end-signal (fired by natural
  // completion OR by stopVoicePlayback on interrupt, whichever comes first).
  chunkEndSession = session;
  const isCancelled = () => session !== chunkSession;
  // Set when the pipeline gives up on a failure (player.abandon). From then on no
  // preload of this utterance may register a sound or keep a temp file, even if
  // its request had already returned — it must never be heard or counted as
  // live audio. Kept apart from isCancelled so the failure itself still rejects.
  let abandoned = false;
  const isDead = () => abandoned || isCancelled();

  const player: ChunkPlayer<ChunkHandle> = {
    preload: async (_index, sentence) => {
      const budget = await checkVoiceTtsBudget(userId, sentence.length);
      if (!budget.allowed) throw new Error(budget.reason);
      if (isDead()) throw new Error(VOICE_SYNTH_CANCELLED);
      const synthesize = () => synthesizeToFile(sentence, auth, voice, model, voiceCall, options.character, {
        abortOnStop: true,
        session,
        language: options.language,
      });
      const path = options.cacheGreeting
        ? await cachedGreetingAudio({ text: sentence, voice, model, character: options.character ?? 'solon' }, synthesize)
        : await synthesize();
      if (isDead()) {
        // Stopped (or abandoned after a failure) while this chunk was synthesizing (e.g. a cached greeting
        // copy): never register it, so a later stop can't mistake it for live
        // audio and fire a stray end-signal.
        pendingPaths.delete(path);
        await FileSystem.deleteAsync(path, { idempotent: true }).catch(() => {});
        throw new Error(VOICE_SYNTH_CANCELLED);
      }
      pendingPaths.add(path);

      try {
        let settle: () => void = () => {};
        const finished = new Promise<void>((resolve) => { settle = resolve; });
        const { sound } = await Audio.Sound.createAsync(
          { uri: path },
          { shouldPlay: false, progressUpdateIntervalMillis: 80 },
          (status) => {
            if (!status.isLoaded) return;
            const progress = playbackCaptionProgress({
              sessionActive: !isCancelled(),
              durationMillis: status.durationMillis,
              positionMillis: status.positionMillis,
              isPlaying: status.isPlaying,
              didJustFinish: status.didJustFinish,
            });
            if (progress != null) {
              try { options.onChunkProgress?.(_index, sentence, progress); } catch { /* UI callback */ }
            }
            if (status.didJustFinish) settle();
          },
        );
        pendingPaths.delete(path); // the sound now owns the file
        if (isDead()) {
          try { await sound.unloadAsync(); } catch { /* ignore */ }
          await FileSystem.deleteAsync(path, { idempotent: true }).catch(() => {});
          throw new Error(VOICE_SYNTH_CANCELLED);
        }
        chunkRegistry.set(sound, { uri: path, settle });
        return { sound, uri: path, finished, chars: sentence.length };
      } catch (e) {
        // createAsync failed (corrupt/short mp3, decoder/OOM, or the file was
        // concurrently deleted by a stop). The prefetch wrapper swallows this
        // rejection to null, so the orchestrator won't dispose() this chunk —
        // clean up the written temp file here so it can't orphan. Mirrors the
        // single-blob playVoiceTts catch.
        pendingPaths.delete(path);
        await FileSystem.deleteAsync(path, { idempotent: true }).catch(() => {});
        throw e;
      }
    },
    play: async (h) => { await h.sound.playAsync(); },
    // Race the real end-signal (settle via didJustFinish, stop, or dispose)
    // against a wall-clock backstop derived from the chunk length. If iOS drops
    // didJustFinish the timeout resolves so the loop advances / fires onAllEnd
    // instead of parking forever. The timer is cleared when `finished` wins, so
    // a spurious late wakeup can't fire after the chunk has already settled.
    waitForEnd: (h) =>
      new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, chunkBackstopMs(h.chars));
        void h.finished.then(() => { clearTimeout(timer); resolve(); });
      }),
    commit: async (_index, sentence) => { await commitVoiceTtsUsage(userId, sentence.length); },
    dispose: async (h) => {
      const meta = chunkRegistry.get(h.sound);
      chunkRegistry.delete(h.sound);
      meta?.settle();
      try { await h.sound.stopAsync(); } catch { /* ignore */ }
      try { await h.sound.unloadAsync(); } catch { /* ignore */ }
      pendingPaths.delete(h.uri);
      try { await FileSystem.deleteAsync(h.uri, { idempotent: true }); } catch { /* ignore */ }
    },
    // A failure ended this utterance early: cut its remaining requests now so
    // they settle at once and can never start audio after the error.
    abandon: () => {
      abandoned = true;
      abortChunkSynthsFor(session);
    },
  };

  let firstSettled = false;
  // Chunks that played to their end, and whether a truncation was already reported.
  let heardChunks = 0;
  let truncationReported = false;
  const reportTruncated = (spokenChunks: number, totalChunks: number) => {
    if (truncationReported) return;
    truncationReported = true;
    try {
      options.onTruncated?.({ truncated: true, spokenChunks, totalChunks });
    } catch {
      /* a listener must never abort the utterance's end-signal */
    }
  };
  return new Promise<void>((resolve, reject) => {
    const settleResolve = () => { if (!firstSettled) { firstSettled = true; resolve(); } };
    const settleReject = (e: unknown) => {
      if (firstSettled) {
        // Audio already played and the caller's promise already resolved, so a
        // rejection would reach no one. Tell the caller the reply was cut short,
        // then stop the utterance through the normal stop path: it releases any
        // sound still loaded, its temp files and requests, and gives the one
        // owed end-signal so the call can listen again. Only reached while this
        // utterance still owns the player (a cancelled one resolves instead).
        abandoned = true;
        reportTruncated(heardChunks, chunks.length);
        void stopVoicePlayback().catch(() => {});
        return;
      }
      // Chunk 0 failed fatally — nothing was spoken, so this utterance owes no
      // end-signal (the screen surfaces the rejection instead).
      if (chunkEndSession === session) chunkEndSession = 0;
      firstSettled = true;
      reject(e);
    };

    runChunkedPlayback(chunks, player, {
      isCancelled,
      onFirstPlaying: settleResolve,
      // UI callbacks: a throwing listener must never abort playback, which
      // would skip the cleanup and the end-signal.
      onChunkStart: (index, sentence) => {
        try { options.onChunkStart?.(index, sentence); } catch { /* UI callback */ }
      },
      onChunkEnd: (index) => {
        heardChunks = Math.max(heardChunks, index + 1);
        try { options.onChunkEnd?.(index); } catch { /* UI callback */ }
      },
      // A later chunk failed to synthesize or to start: the user heard a reply
      // that stops mid-thought. Surface it rather than reporting a clean success.
      onTruncated: reportTruncated,
      // Natural end → fire the single owed end-signal (idempotent: a prior
      // interrupt would already have fired + cleared it).
      onAllEnd: fireChunkEnd,
    }).then(settleResolve, (e) => {
      // A chunk-0 failure AFTER this utterance was stopped is the stop itself
      // (its synth was aborted), not a fault: resolve quietly, exactly like a
      // cancel that lands after chunk 0 has started.
      if (isCancelled()) settleResolve();
      else settleReject(e);
    });
  });
}

export function isVoicePlaybackActive(): boolean {
  // chunkEndSession is non-zero for the WHOLE chunked utterance (until natural
  // end / stop / chunk-0 failure), so this stays true across the brief inter-
  // chunk fetch gap where the registry is momentarily empty — otherwise an
  // unmute in that gap would grab the mic while Solon is still mid-reply.
  return activeSound != null || chunkRegistry.size > 0 || chunkEndSession !== 0;
}
