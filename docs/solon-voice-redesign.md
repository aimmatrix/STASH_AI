# Solon Voice Call — Redesign Spec ("100x better")

Branch: `pro-tier` · Owner: voice · Status: ready to execute in one cohesive pass
Synthesized from four expert lenses (latency, robustness, ux, provider).

---

## Goal

Make the Solon full-screen voice call feel like a real, fluid phone call: Solon
speaks first, audio starts within ~1s of "Thinking…", captions reveal in sync,
the orb is alive, turn boundaries are felt (haptics), and the turn loop never
hangs or double-fires. Everything below is **additive and low-risk**, preserves
the **read-aloud contract** (`VoicePlaybackButton` keeps calling the unchanged
`playVoiceTts`), and is **offline-verifiable** (unit test / typecheck) except
where explicitly marked **device-only**.

Hard constraints honoured:
- `lib/gemini_v2.ts` is **DO-NOT-MODIFY**. gemini-proxy has **no SSE**, so
  LLM→TTS token streaming is out of scope. The LLM stage is the irreducible
  floor of a turn; we do not fight it.
- No **new** prod secrets. The one server change we take (Groq STT) reuses
  `GROQ_API_KEY`, which is **already live** (`solon-bench-groq` is deployed and
  ACTIVE) — flagged as the single low-risk server edit, deploy-with-client.
- `expo-av` (~16.0.8) has **no AEC**; voice barge-in stays best-effort; tap-the-orb
  remains the guaranteed interrupt.

---

## Headline win

**Chunked + prefetched + gapless TTS playback (`playVoiceTtsChunked`).**

Today `lib/voice/tts.ts:156` does `await res.arrayBuffer()` — it buffers the
**entire** mp3 before writing a temp file and playing. So **time-to-first-word ==
synthesis time of the WHOLE reply** (the dominant latency killer, fact #2). The
server already streams (`tts-stream/index.ts:81` returns `openAi.body`); the
client collapses it.

The fix synthesizes only **sentence 1**, starts playing it immediately, and
synthesizes sentence N+1 while sentence N plays. For a typical 3-sentence reply,
time-to-first-word drops from "synthesize ~350 chars" to "synthesize ~one
sentence" — a **~60-70% cut on the dominant TTS stage**, and the call *feels*
conversational because audio starts ~1s in instead of ~2.5s in.

This is powered by a **pure** sentence chunker (`lib/voice/sentenceChunker.ts`)
that is 100% offline-unit-testable, and it unlocks the rest of the UX (live
captions, orb chunk-pulse) for free via per-chunk callbacks.

---

## Architecture — before / after

### BEFORE (one blob, dead air, static UI)

```
 user speaks                                   Solon
 ┌───────────┐  900ms   ┌────────────┐  ┌────────────┐  ┌──────────────────────────┐  ┌────────┐
 │  record   │─ silence ─│ whisper-stt│─→│ gemini     │─→│ tts-stream (WHOLE reply) │─→│  play  │
 │ (HIGH_Q)  │  (fixed)  │ base64+JSON│  │ (≤20s)     │  │ await arrayBuffer (ALL)  │  │ 1 blob │
 └───────────┘           └────────────┘  └────────────┘  └──────────────────────────┘  └────────┘
                                                          ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
                          time-to-first-word == synthesize the ENTIRE reply  ← KILLER
 caption: pops in all at once, static, numberOfLines={4}
 orb during speaking: hardcoded energy 0.55 (looks dead)
 first contact: silent — Solon never greets
```

### AFTER (sentence pipeline, captions, alive orb)

```
 user speaks                              Solon (sentence pipeline)
 ┌──────────┐ adaptive ┌──────────┐  ┌─────────┐   chunkForTts() → ["S1.","S2.","S3."]
 │ record   │ endpoint │whisper / │─→│ gemini  │─→        │
 │ SPEECH   │ ~500ms   │ Groq STT │  │ (≤20s)  │          ▼
 │ preset   │          └──────────┘  └─────────┘   ┌─────────────────────────────────────┐
 └──────────┘                                       │ synth S1 ──▶ PLAY S1                 │  ← first word ~1 sentence
                                                    │            ╲ (prefetch synth S2)     │
                                                    │ S1 ends ───▶ PLAY S2 (preloaded)     │  ← gapless
                                                    │            ╲ (prefetch synth S3)     │
                                                    │ S2 ends ───▶ PLAY S3 ──▶ notifyEnd×1 │
                                                    └─────────────────────────────────────┘
   onChunkStart(i, sentence) ──▶ captions reveal sentence-by-sentence ("karaoke")
                              └─▶ orb energy "kick" per chunk (alive)
   budget: commitVoiceTtsUsage PER chunk · notifyPlaybackEnd EXACTLY once (last chunk / interrupt)
   first contact: buildGreeting(ctx) spoken before first listen (kills dead air)
```

---

## Ranked changes

> Ordering principle: the headline TTS win depends on the pure chunker, so the
> chunker (P1) lands first as the testable seam, then the chunked player (P2),
> then the robustness fixes that protect the new pipeline's invariants, then UX
> polish, then VAD tuning, then the optional Groq server win.

---

### P1 — Pure sentence chunker `chunkForTts` (centerpiece seam) — **offline-verifiable**

**Files:** new `lib/voice/sentenceChunker.ts`; new test `__tests__/sentenceChunker.test.ts`

The single testable seam the whole pipeline + captions hook into. Pure, no
expo/react-native imports (same discipline as `lib/voiceTurnLogic.ts:1`).

**Exact signature:**
```ts
// lib/voice/sentenceChunker.ts
export interface ChunkOpts {
  minChars?: number;   // default 18 — merge a too-short leading fragment forward
  maxChars?: number;   // default 220 — hard-split any run-on longer than this
}
/** Split reply text into sentence-sized TTS units. Pure & deterministic. */
export function chunkForTts(text: string, opts?: ChunkOpts): string[];
```

**Rules (each is a test case):**
1. Split on sentence terminators `[.?!…]` followed by whitespace + capital/EOL.
2. Do **not** split when the `.` is part of a number: regex guard `\d[.,]\d`
   (e.g. `1,234.56`) and trailing-currency like `£50.00` / `$1,234.56`.
3. Do **not** split inside a known abbreviation:
   `{e.g., i.e., etc., vs., Mr., Mrs., Ms., Dr., No., approx., Inc., Ltd., a.m., p.m.}`.
4. Treat `...` / `…` as **one** boundary, never three.
5. Merge a leading fragment shorter than `minChars` into the **next** chunk so
   chunk[0] is never a 2-word stub that defeats prefetch.
6. Hard-split any single unit longer than `maxChars` on the last clause/comma
   boundary (last resort: last space) so no chunk exceeds the 4096 server cap or
   blocks first audio.
7. `chunkForTts('')` / whitespace-only → `[]`. Collapse internal whitespace.
8. Concatenation invariant: `chunkForTts(t).join(' ')` equals `t` normalized
   (collapsed whitespace) — i.e. no characters dropped (fixes the silent 4096
   truncation cliff at `tts.ts:103`).

This also fixes the **OPENAI_TTS_MAX_CHARS silent truncation** (`tts.ts:17/103`):
long replies are emitted as all units (subject to budget) instead of a single
4096 slice.

---

### P2 — Chunked, prefetched, gapless player `playVoiceTtsChunked` (THE headline win) — **partly offline / device-only seams flagged**

**Files:** `lib/voice/tts.ts` (add new export; **leave `playVoiceTts` untouched**);
`app/solon-call.tsx` (route the call to the new fn); new test
`__tests__/playVoiceTtsChunked.test.ts`

Keep the single-blob `playVoiceTts` exactly as-is so `VoicePlaybackButton.tsx:60`
is untouched (read-aloud contract). Add a parallel chunked path used **only** by
the call.

**Exact signature:**
```ts
export type PlayVoiceTtsChunkedOptions = PlayVoiceTtsOptions & {
  /** Fires when chunk i BEGINS audible playback (drives captions + orb pulse). */
  onChunkStart?: (index: number, sentence: string) => void;
  /** Fires when chunk i finishes playing. */
  onChunkEnd?: (index: number) => void;
};
/**
 * Synthesize + play `text` sentence-by-sentence with prefetch + gapless seams.
 * Resolves once chunk[0] STARTS playing (preserves the "resolves on start"
 * contract solon-call relies on at :229). notifyPlaybackEnd fires EXACTLY ONCE
 * (after the final chunk's didJustFinish OR on stop/interrupt).
 */
export async function playVoiceTtsChunked(
  text: string,
  options?: PlayVoiceTtsChunkedOptions,
): Promise<void>;
```

**Internal design (file-by-file in `tts.ts`):**

1. **Refactor shared synth into a private helper** so both functions share one
   code path and `playVoiceTts` behaviour is byte-identical:
   ```ts
   async function synthesizeChunkToFile(
     input: string, userId: string, auth: Record<string,string>,
     options: PlayVoiceTtsOptions,
   ): Promise<string /* file uri */>;   // fetch → arrayBuffer → writeFile, NO play
   ```
   `playVoiceTts` becomes: check budget → synthesizeChunkToFile → createAsync(play)
   → commit → activeSound/activeLocalUri assign (unchanged semantics).

2. **Two sound slots** instead of the single `activeSound` (`tts.ts:37`):
   `currentSound` / `nextSound` (+ their uris). At a chunk's `didJustFinish`, the
   **next** chunk's `Audio.Sound` is already created (with `shouldPlay:false`)
   during the current chunk's playback, so the boundary only calls `playAsync()`
   on an already-loaded sound — **no decode gap** (fixes the audible seam).

3. **Budget per chunk (fact #8):** fetch `user` + `auth` **once** up front (avoid
   N `getUser` round-trips). Before chunk[i] synth: `checkVoiceTtsBudget(user.id,
   chunk[i].length)`. After chunk[i]'s sound is created: `commitVoiceTtsUsage(
   user.id, chunk[i].length)` — exactly once per successful chunk, mirroring the
   single-blob ordering at `tts.ts:185`. On a failed mid-reply budget check: stop
   cleanly after the last played chunk (do **not** throw mid-sentence); only
   surface the budget error if chunk[0] itself is blocked (matches
   `classifyVoiceError` fatal-budget handling).

4. **Single end-of-reply signal:** suppress per-chunk `notifyPlaybackEnd`; call it
   **exactly once** after the final chunk finishes OR on `stopVoicePlayback`/
   interrupt. This is the invariant `solon-call.tsx:197` depends on (its
   `reListen` must not fire mid-reply). Resolve the returned promise after
   chunk[0] STARTS (so `solon-call.tsx:229` still arms barge-in correctly while
   later chunks stream).

5. **`stopVoicePlayback` unloads BOTH slots** and deletes BOTH temp files, so
   tap-interrupt / barge-in / teardown (`solon-call.tsx:240/384`,
   `solonCall.ts:402`) still hard-stop cleanly. Track the temp path **before**
   `createAsync` (assign `activeLocalUri = path` right after `writeAsStringAsync`)
   so an interrupt between write and createAsync still deletes the file (fixes the
   orphan-`.mp3` leak). Best-effort prune of `stash-tts-*.mp3` older than a few
   minutes at start.

6. **`app/solon-call.tsx`:** replace the single `await playVoiceTts(turn.transcript_out,
   { keepRecordingMode: true })` at `:203` with `playVoiceTtsChunked(...)`, passing
   `onChunkStart` to drive captions (P6) and orb pulse (P7). Pass empty-text guard.

**Offline-verifiable** (unit tests with mocked synth + mocked `Audio.Sound`):
chunk ordering; prefetch sequencing (synth N+1 requested during N playback);
per-chunk budget accounting `sum(committed) == sum(played chunk lengths)`; exactly
**1** `notifyPlaybackEnd` on natural completion and exactly **1** on mid-reply
`stopVoicePlayback`; deleteAsync called for written path on interrupted-before-
createAsync. **Device-only:** true gapless seam audibility and real latency.

---

### P3 — Isolate each listen to its own recorder (kills the dominant race class) — **offline-verifiable**

**Files:** `lib/solonCall.ts`; new test `__tests__/solonListenRaces.test.ts` (fake expo-av)

Today `finalize`/the status callback read the **module-global** `recording`
(`solonCall.ts:115/186-187`) at fire-time — not the recorder they created. During a
barge-in → re-listen handoff, a stale barge-in tick's `finalize('silence')` can
`stopAndUnload` the **fresh foreground** recorder (symptom: mic silently dies, call
frozen in "listening"/"no audio").

**Edits:**
1. In `startListening`, capture the created recorder in a local `const myRec = rec`.
   `finalize` and the status callback operate on `myRec`; only clear the module slot
   `if (recording === myRec)`. Status callback early-returns when `recording !== myRec`.
2. Add a module-level monotonic `let listenGeneration = 0`. `startListening` does
   `const gen = ++listenGeneration` **before** `createAsync`; after the await, if
   `gen !== listenGeneration` (a newer listen started during the await),
   immediately `stopAndUnload` the just-created recorder and return without
   assigning it. `cancelListening` / `stopBargeInListen` bump the generation so any
   in-flight `createAsync` self-disposes.

This is the canonical "async create into a shared slot" fix and eliminates
double-finalize, orphaned hot mic + `.caf` leak, and the barge-in/re-listen
cross-talk in one additive change.

**Offline-verifiable:** fake expo-av whose `createAsync` resolves on a controllable
tick; assert that (a) a generation bump during the await disposes the loser, and
(b) a stale tick on `myRec` does not touch a newer recorder.

---

### P4 — Wall-clock finalize backstop (no more permanent hang) — **offline-verifiable**

**Files:** `lib/solonCall.ts`; extend `__tests__/solonListenRaces.test.ts`

Every auto-stop (silence-hold, 12s cap, 10s no-speech) lives **inside** the
metering callback (`solonCall.ts:210-256`), guarded by `if (!status.isRecording …)`.
If expo-av stops delivering ticks mid-recording (interruption, route change, OS
pause — common on real devices when a call/notification interrupts), `finalize`
never runs: hot mic, stuck `listenGuardRef`, UI frozen in "listening" forever.
`stopHandle` is declared (`:116`) and cleared (`:185/:268`) but **never set**.

**Edit:** right after a successful `createAsync`, set
```ts
stopHandle = setTimeout(
  () => void finalize(hasSpoken ? 'silence' : 'noSpeech'),
  MAX_RECORDING_MS + 1000,
);
```
Keep the in-callback fast paths. Guarantees a finalize even if metering stalls.

**Offline-verifiable:** fake timers + a fake recorder that never emits a silence
tick → assert `onSilence`/`onNoSpeech` fires by the backstop deadline.

---

### P5 — Exact-match swallowed-brain-error sentinel (stop hanging up on normal replies) — **offline-verifiable**

**Files:** `lib/solonCall.ts` (`detectSwallowedBrainError`); extend `__tests__/solonVoiceTurn.test.ts`

`detectSwallowedBrainError` (`solonCall.ts:94-102`) matches **lowercased substrings**
of Solon's reply. A legit finance answer ("you should **upgrade to Pro** to unlock
pots", "**something went wrong** with that transfer", "your **session has expired**,
log into your bank again") is mis-classified as fatal `PRO_REQUIRED`/`AUTH_ERROR`/
`SERVER_CONFIG` and hangs up mid-conversation.

**Edit:** copy the **exact** fallback sentences gemini_v2 emits into a frozen
`const BRAIN_FALLBACKS: readonly string[]` and match with whole-string equality
(`reply.trim() === fallback`) instead of `includes`. Keep the sentinel→kind mapping.
(gemini_v2 stays unmodified; we only mirror its known constant strings.)

**Offline-verifiable:** assert normal finance sentences containing those phrases are
**not** classified as errors, and the exact fallback sentences **are**. Re-export is
already wired so the test imports from one place.

---

### P6 — Live progressive captions ("karaoke" reveal) — **offline-verifiable (reducer) / device-only (sync)**

**Files:** `app/solon-call.tsx`; new pure helper in `lib/voiceTurnLogic.ts`
(`appendRevealedChunk`); extend `__tests__/solonVoiceTurn.test.ts`

Today `setLastTurn(turn)` fires before playback (`solon-call.tsx:169`) so the whole
"SOLON SAID" text pops in static, truncated to `numberOfLines={4}` (`:464`). It reads
like a receipt.

**Edits:**
1. Add `revealedText` state. On each `onChunkStart(i, sentence)` from
   `playVoiceTtsChunked`, append via a pure reducer:
   ```ts
   // lib/voiceTurnLogic.ts
   export function appendRevealedChunk(prev: string, sentence: string): string;
   ```
   (joins with a single space, trims, idempotent on duplicate index handled by caller).
2. Render `revealedText` progressively (drop `numberOfLines` on the speaking
   transcript so it grows). Keep `transcript_in` ("YOU SAID") as-is.
3. Before first turn, render a subtle scaffold card ("Say hello to start") so the
   layout isn't empty (`lastTurn` is null on turn 0).

**Offline-verifiable:** `appendRevealedChunk` unit tests (empty start, sequential
appends, whitespace). **Device-only:** actual audio↔caption timing.

---

### P7 — Real-amplitude-feel orb (chunk-pulse envelope) + spoken greeting — **offline-verifiable (pure fns) / device-only (feel)**

**Files:** `app/solon-call.tsx`; `components/ParticleOrb.tsx`; new pure fns in
`lib/voiceTurnLogic.ts` (`speakingEnvelope`, `buildGreeting`); extend tests

`expo-av` exposes position/duration but **not** playback amplitude, so true metering
during speaking is unavailable. Orb is a hardcoded `0.55` while Solon talks
(`solon-call.tsx:407`) — dead exactly when the user is watching.

**Edits:**
1. **Synthesized speech envelope:** a reanimated shared value oscillating ~0.4↔0.75
   at speech cadence **only** while speaking, with a visible "kick" (~0.85 then
   settle) on each `onChunkStart`. Drive the mapping through a pure
   `speakingEnvelope(t: number, chunkPulse: number): number` for unit-testability.
2. **Spoken greeting (kills first-contact dead air):** after context is built and
   before the first listen (`solon-call.tsx:307-325`), speak a short
   `buildGreeting(ctx): string` one-liner via the existing playback path
   (`keepRecordingMode`), so the existing playback-end → re-listen hands control to
   the user. Gate behind the same Pro/budget checks (it consumes TTS budget — count
   it). If greeting TTS fails, fall back silently to straight-to-listening
   (non-fatal).

**Offline-verifiable:** `speakingEnvelope` mapping + chunk-pulse raises target;
`buildGreeting` copy/branching; greeting is enqueued before first listen (logic).
**Device-only:** that it looks/sounds alive.

---

### P8 — Per-state haptics + accessibility (announcements, reduce-motion) — **offline-verifiable (mapping) / device-only (buzz/VoiceOver)**

**Files:** `app/solon-call.tsx`; `components/ParticleOrb.tsx`; new pure
`mapStateToHaptic` in `lib/voiceTurnLogic.ts`; new test `__tests__/solonCallA11y.test.tsx`

**Edits:**
1. **Haptics at the turn boundaries that matter:** light cue entering `listening`
   ("your turn") and entering `speaking` ("Solon replying") — but **only on genuine
   transitions**, not silent re-listen retries, and never into `error`/`connecting`.
   Implement via `useEffect` keyed on `state` using a pure
   `mapStateToHaptic(prev, next): 'turn' | 'reply' | null`.
2. **Screen-reader:** `accessibilityLiveRegion='polite'` on the state block +
   `AccessibilityInfo.announceForAccessibility(stateInfo.label)` in a `useEffect`
   keyed on `state`/`muted` ("Listening, go ahead" / "Thinking" / "Solon is
   speaking").
3. **Reduce-motion:** read `AccessibilityInfo.isReduceMotionEnabled()` on mount +
   subscribe to changes; pass `reduceMotion` to `ParticleOrb` to skip `withRepeat`
   spin/shimmer (static glow + opacity-only pulse).

**Offline-verifiable:** `mapStateToHaptic` table; jest-expo component test mocking
`AccessibilityInfo` asserts `announceForAccessibility` called per state and
`ParticleOrb` skips `withRepeat` when `reduceMotion=true`. **Device-only:** the felt
buzz / VoiceOver phrasing.

---

### P9 — Adaptive endpointing (shave ~350-450ms off most turns) — **offline-verifiable (decision logic) / device-only (mic)**

**Files:** `lib/solonCall.ts`; new pure `shouldEndpoint` in `lib/voiceTurnLogic.ts`;
new test `__tests__/voiceEndpoint.test.ts`

`SILENCE_HOLD_MS=900` (`solonCall.ts:33`) is paid as dead air on **every** turn before
STT starts; for short confirmations ("yes"/"no") it dominates.

**Edit:** extract the inline endpoint decision (`solonCall.ts:236-244`) into a pure:
```ts
export function shouldEndpoint(args: {
  elapsedMs: number;
  msSinceLastSpeech: number;
  hadSpeech: boolean;
  utteranceLenMs: number;     // elapsed while speaking
  recentPeakDb: number;       // for falling-edge detection
}): boolean;
```
Use a shorter hold (~450-550ms) once the utterance is already >1.5s or ended on a
clear falling edge; keep the full 900ms only for very short utterances (Whisper
benefits from trailing context). Floor at `MIN_RECORDING_MS=800`. The metering
callback calls `shouldEndpoint(...)` instead of the inline comparison.

**Offline-verifiable:** drive `shouldEndpoint` with synthetic tick sequences
(long-utterance → short hold; short-utterance → full hold; floor respected).
**Device-only:** real mic confirmation.

---

### P10 — STT brain-retry without re-recording (no double STT commit) — **offline-verifiable**

**Files:** `lib/solonCall.ts` (split `runVoiceTurn`), `app/solon-call.tsx` (retry path);
new test `__tests__/voiceTurnRetry.test.ts`

On a transient `getAtlasResponse` failure that happens **after** whisper succeeded,
`processTurn`'s retry (`solon-call.tsx:289-298`) re-enters `beginListening` → re-records
→ re-transcribes → **commits STT twice** for one utterance, and re-runs brain cost.

**Edit:** split `runVoiceTurn` into:
```ts
export async function transcribeTurn(audioUri: string, durationMs: number): Promise<string>;
export async function brainTurn(
  transcript_in: string, history: ChatTurn[], context: AtlasFinancialContext,
): Promise<VoiceTurnResult>;
```
Keep `runVoiceTurn` as a thin compose of the two (back-compat). The screen caches a
successful `transcript_in` in a ref; a transient brain failure retries **only**
`brainTurn` with the cached transcript — no second STT record/commit.

**Offline-verifiable:** assert `commitVoiceSttUsage` called **once** across a
brain-retry; `transcribeTurn`/`brainTurn` compose to the same result as `runVoiceTurn`.

---

### P11 — Speech-grade recording preset + cancel pending retry timers — **mixed**

**Files:** `lib/solonCall.ts` (preset); `lib/voice/whisper.ts` (reuse preset);
`app/solon-call.tsx` (retry timer ref)

1. **SPEECH preset (device-only parity, typecheck-verifiable object):** define a
   mono ~16kHz ~32-48kbps AAC `Audio.RecordingOptions` (keep
   `isMeteringEnabled:true` for VAD) and use it for `METERED_PRESET` (`solonCall.ts:67`)
   and `whisper.ts:53`. Whisper internally downsamples to 16kHz, so smaller clips =
   faster upload at no quality cost. Smaller base64 too (stacks with the wire).
2. **Cancel pending retry timers (offline-verifiable):** store the two
   `setTimeout` retries (`solon-call.tsx:220,296`) in a `retryTimerRef` and clear it in
   `handleToggleMute` (both branches), `handleEndCall`, and unmount cleanup — so
   mute/unmute/teardown deterministically cancels pending retries instead of relying
   on `activeRef`/`listenGuardRef` to absorb a stray `beginListening`.

**Offline-verifiable:** fake timers — muted-then-unmuted yields exactly one
`beginListening`. **Device-only:** transcription-quality parity of the new preset.

---

### P12 — Groq STT swap (server, env-gated fallback) — **device-only (the single flagged low-risk server edit)**

**Files:** `supabase/functions/whisper-stt/index.ts` only (no client change)

**Flagged:** this is the one server edit. It uses **no new secret** — `GROQ_API_KEY`
is already live (`solon-bench-groq` ACTIVE v3, would 500 without it). Groq's
`whisper-large-v3-turbo` is the same Whisper architecture on an OpenAI-compatible
multipart endpoint (`solon-bench-groq/index.ts:44-52` already transcribes the exact
expo-av m4a/mp4 clip), typically much faster and ~9x cheaper.

**Edit:** read `const groqKey = Deno.env.get('GROQ_API_KEY')`. If present, POST the
**same** FormData (set `model='whisper-large-v3-turbo'`) to
`https://api.groq.com/openai/v1/audio/transcriptions` with
`Authorization: Bearer ${groqKey}`; on **any non-2xx Groq response, fall back** to the
existing whisper-1 OpenAI path. Response parsing stays `{ text }`. The client
(`lib/voice/whisper.ts`), `runVoiceTurn`, and read-aloud are all untouched.

**Deploy-with-client** discipline applies, but because it's a pure additive
fallback it is independently safe. **Not offline-verifiable** (network/provider).

> **Explicitly OUT (do not do now):** TTS model swap (tts-1 is already the lowest
> TTFB OpenAI model; tts-1-hd is *slower*). ElevenLabs flash needs a new tts-stream
> branch + per-provider budget accounting — separate higher-risk milestone. Add a
> one-line note in `tts.ts` that the model must not be "upgraded" to tts-1-hd
> expecting a latency win (it's the wrong direction).

---

## Test plan

All new tests are Jest (`jest.config.js`, `testEnvironment: 'node'`, `testMatch`
`__tests__/**/*.test.ts(x)`). Run `npm test`.

| Test file | Covers | Offline |
|---|---|---|
| `__tests__/sentenceChunker.test.ts` | P1 — all 8 rules: terminator split, decimal/currency guard (`£50.00`,`$1,234.56`), abbreviations, ellipsis-as-one, short-fragment merge, max-chars hard split, empty→[], concat==normalized | ✅ |
| `__tests__/playVoiceTtsChunked.test.ts` | P2 — chunk order, prefetch sequencing, `sum(committed)==sum(played)`, exactly-1 `notifyPlaybackEnd` (natural + mid-stop), delete-on-interrupt-before-createAsync (mocked synth + `Audio.Sound` + `FileSystem`) | ✅ |
| `__tests__/solonListenRaces.test.ts` | P3+P4 — generation disposes loser; stale tick can't unload newer recorder; wall-clock backstop fires when ticks stall (fake timers + fake expo-av) | ✅ |
| `__tests__/solonVoiceTurn.test.ts` (extend) | P5 exact-match sentinel; P6 `appendRevealedChunk`; P7 `speakingEnvelope`/`buildGreeting`; P8 `mapStateToHaptic` | ✅ |
| `__tests__/voiceEndpoint.test.ts` | P9 `shouldEndpoint` synthetic tick sequences | ✅ |
| `__tests__/voiceTurnRetry.test.ts` | P10 single STT commit across brain-retry; compose parity | ✅ |
| `__tests__/solonCallA11y.test.tsx` | P8 announce-per-state; ParticleOrb skips `withRepeat` when reduceMotion | ✅ |
| `__tests__/voiceRetryTimers` (in A11y or own) | P11 mute→unmute → exactly one `beginListening` (fake timers) | ✅ |

Typecheck gate: `npx tsc --noEmit` (no `typecheck` npm script exists — invoke tsc
directly). All new signatures and the two-slot player must compile clean.

Device-only validation checklist (post-merge, on a real iPhone): gapless seam
audibility; real time-to-first-word; greeting naturalness; orb "alive" feel;
adaptive-endpoint mic behaviour; SPEECH-preset transcription parity; Groq STT
latency/quality; barge-in self-trigger via earpiece (no AEC).

---

## Risks & rollback

- **P2 two-slot lifecycle (highest risk).** A bug here could strand the call in
  "speaking" (never `notifyPlaybackEnd`) or re-listen mid-reply. Mitigation: the
  exactly-1-notify and resolve-on-chunk[0]-start invariants are unit-tested with
  mocks; `playVoiceTts` is untouched so read-aloud is a safe baseline. **Rollback:**
  one-line revert at `solon-call.tsx:203` back to `playVoiceTts` — the chunker and
  new exports are inert without that call site.
- **P3/P4 recorder isolation.** Generation logic must not over-dispose a valid
  recorder. Mitigation: tests assert both dispose-loser and don't-touch-newer.
  **Rollback:** revert `solonCall.ts`; pure helpers stay.
- **P5 exact-match.** If gemini_v2's fallback strings drift, sentinels stop firing
  (call would speak the error instead of failing fast) — strictly *safer* than
  today's false-positive hang-ups. Mitigation: mirror the exact constants and add a
  code comment pinning them to `gemini_v2.ts:928-944`.
- **P7 greeting** consumes TTS budget and could annoy on every open. Mitigation:
  short copy, budget-counted, silent fallback; easy to feature-flag off.
- **P9 adaptive endpoint** could clip a slow talker. Mitigation: conservative
  thresholds, `MIN_RECORDING_MS` floor, tunable constants; device-validate before
  shipping aggressive values.
- **P12 Groq** could change transcript quality. Mitigation: automatic fallback to
  whisper-1 on any non-2xx; deploy with client; revert is a single edge redeploy.
- **Budget ledger correctness (P2).** Per-chunk commit must sum to full-reply
  length — covered by a dedicated unit test; under/over-commit would drift the daily
  cap.

## Out of scope

- `lib/gemini_v2.ts` changes / LLM token streaming (no SSE; DO-NOT-MODIFY).
- TTS model change (tts-1 already lowest-TTFB; tts-1-hd slower).
- ElevenLabs flash / new tts-stream provider branch (separate higher-risk milestone).
- Real acoustic echo cancellation (not available in expo-av).
- New prod secrets.
- whisper-stt multipart/`uploadAsync` migration (option A in latency lens) — kept
  as a follow-up; P11's SPEECH preset is the lower-risk first step toward the same
  upload-size win.

---

## IMPLEMENTATION LOG — 2026-06-03 (what actually landed)

Built autonomously on `pro-tier` (uncommitted working tree). Verified: `npx tsc --noEmit` clean, `npx eslint` clean on all changed files, **68 new/extended voice unit tests pass**, full suite 509 pass / 0 test failures (2 pre-existing suite *load* failures — `goalChatScreen`, `subscriptionDetector` — are unrelated `expo-constants`/posthog mock issues).

### Shipped (offline-verified)
- **P1 — pure sentence chunker** `lib/voice/ttsChunker.ts` (`splitIntoSpeakableChunks`) + 15 tests. Guards currency/decimals/abbreviations/initialisms/numbered-lists, short-first-chunk, run-on hard-split, concat==normalized invariant.
- **P2 — chunked + prefetched + gapless TTS** — pure orchestrator `lib/voice/ttsPipeline.ts` (`runChunkedPlayback`, 7 tests) + real expo-av player `playVoiceTtsChunked` in `lib/voice/tts.ts`. Routed into `app/solon-call.tsx` `speakTurn`. `playVoiceTts` (read-aloud) left behaviourally unchanged. **Time-to-first-word now ≈ first sentence (~1s) instead of the whole reply.**
- **P3 — recorder generation isolation** + **P4 — wall-clock finalize backstop** (`lib/solonCall.ts`) + 2 tests. (P4 fixes the real never-set-`stopHandle` hang.)
- **P5 — exact-match swallowed-brain-error sentinel** (moved to `lib/voiceTurnLogic.ts`, re-exported) + tests. Stops false hang-ups on legit replies like "upgrade to Pro" / "something went wrong".
- **P6 — live sentence-by-sentence captions** (`appendRevealedChunk` + `revealedText`).
- **P7 — alive orb** (synthesized `speakingEnvelope` + per-chunk pulse) + **Solon speaks first** (`buildGreeting`, non-fatal).
- **P8 — turn-boundary haptics** (`mapStateToHaptic`), screen-reader announcements + live region, **Reduce-Motion** support (`ParticleOrb` `reduceMotion` prop).
- **P9 — adaptive endpointing** (`shouldEndpoint`) — shaves ~350-450ms of trailing-silence dead air off longer turns.
- **P10 — `runVoiceTurn` split** into `transcribeTurn` + `brainTurn`; screen retries the brain on the cached transcript (no double STT commit) + tests.
- **P11.2 — cancellable retry timers** (mute/end/unmount clear pending re-listen).

### Bug fixes found during review / self-audit (all fixed)
1. **notify-exactly-once (self-found, concurrency):** an interrupt in the inter-chunk prefetch gap fired *zero* `notifyPlaybackEnd` → call could stick in "speaking". Fixed with a session-owed end-signal (`chunkEndSession` + `fireChunkEnd`) in `tts.ts`.
2. **orphaned .mp3 (review, medium):** a failed `Audio.Sound.createAsync` in `preload` leaked its temp file. Fixed with a cleanup catch mirroring `playVoiceTts`.
3. **uncounted chunk (review, low):** budget commit was skipped if cancel landed between `play()` and `commit()`. Fixed by committing right after `play()` resolves (+ regression test).

### Deferred (need on-device validation — NOT shipped)
- **P11.1 — custom 16kHz mono recording preset.** Hand-authoring an expo-av `RecordingOptions` that can't be device-validated risks breaking capture entirely; the P2 latency win dominates. Kept `HIGH_QUALITY`.
- **P12 — Groq `whisper-large-v3-turbo` STT swap** in `whisper-stt` (server, deploy-with-client, provider-quality validation). Additive fallback; left for a device-validated deploy.

### On-device validation checklist (for next session on a real iPhone)
gapless seam audibility · real time-to-first-word · greeting naturalness · orb "alive" feel + no jank from the 90ms envelope tick · adaptive-endpoint mic behaviour · barge-in self-trigger via earpiece (no AEC) · captions↔audio sync.

---

## FOLLOW-UP — 2026-06-03: Mute is now mic-only

User report: "when I press mute it should mute my microphone, not Solon." Mute was calling `stopVoicePlayback()`, cutting Solon off.

**Fix:** mute is MIC-ONLY (like a phone call). It stops the foreground listen + barge-in mic detector + cancels pending retry, but does NOT stop Solon — he keeps talking and you keep hearing him. Unmute takes the mic back via the pure `shouldResumeListeningOnUnmute(state, playbackActive)` (only if Solon isn't currently speaking; otherwise the kept-armed playback-end re-listen resumes when he finishes). While muted-and-speaking the orb stays alive with a "Mic muted" hint; when Solon finishes muted the call drops to muted-idle. Tap-orb / speak-to-interrupt still cut Solon off (deliberate, not mute).

Ran an adversarial state-machine review (mute/unmute × listening/speaking/processing/error, barge-in, teardown). 6/10 confirmed findings were positive confirmations (model holds); **4 actionable fixes applied:**
1. **HIGH** — `isVoicePlaybackActive()` was blind to the inter-chunk fetch gap (registry momentarily empty), so unmuting mid-reply grabbed the mic over Solon (echo). Now also checks `chunkEndSession !== 0` (true for the whole utterance).
2. **MEDIUM** — a TTS failure *while muted* left a stale "Speaking…" + live orb until unmute. `speakTurn`'s catch now drops to muted-idle.
3. **LOW** — mute during an error backoff orphaned the cached transcript. Mute now clears `pendingTranscriptRef` (clean fresh start).
4. **NIT** — `handleSendNow` now also guards on `mutedRef` (muted-idle uses `state='listening'` as a sentinel).

Verified: tsc clean, eslint clean, **72 voice tests** (4 new for the unmute decision), full suite 513 pass / 0 test failures.

---

## FOLLOW-UP — 2026-06-03: Remove VAD barge-in (mic picked up Solon) + user talks first

Two user reports:
- "the mic is very sensitive — even picks up Solon when he speaks." Root cause: the speak-to-interrupt (VAD barge-in) detector ran the mic DURING Solon's playback; with no AEC on expo-av, it heard Solon's own TTS through the earpiece and self-triggered.
- "have the user talk first."

**Fix:** Removed the VAD barge-in detector entirely (`startBargeInListen` no longer armed in `speakTurn`). The mic now runs ONLY during the foreground listen, which starts after Solon is silent — so it can't pick him up. **Tap-the-orb stays the interrupt** (`handleTapInterrupt` → stopVoicePlayback → playback-end → reListen). Also removed the Solon-speaks-first greeting: mount now goes straight to `beginListening` so the user starts the conversation. Net flow is clean turn-based: listen → process → speak (tap orb to cut in) → listen. The `bargeInArmedRef`/`disarmBargeIn`/`stopBargeInListen` plumbing is left as inert no-ops (harmless; `startBargeInListen`/`buildGreeting` still exported from lib for possible future AEC/greeting toggle).

Adversarial state-machine review (loop closure, mount race, mic-off-during-speech, tap-interrupt, mute consistency, dead-code): **13 findings, 0 real bugs.** tsc clean, eslint clean, 72 voice tests, full suite 513 pass / 0 failures.

---

## FOLLOW-UP — 2026-06-03: Reduce the between-sentence gap ("sounds like he's done")

User report: while Solon talks there's a pause between sentences long enough that users think he's finished and leave.

Two causes + fixes:
1. **Teardown latency in the seam.** The orchestrator `await`ed `dispose(currentChunk)` (native `stopAsync`+`unloadAsync`+`deleteAsync`) BEFORE playing the next chunk, so that latency landed in every gap. Fixed in `ttsPipeline.ts`: start the next chunk's `play()` FIRST, then dispose the finished chunk in the background (`void dispose(finished)`). New regression test asserts `play(next)` precedes `dispose(prev)`. All cancel/leak/commit paths re-verified (the finished chunk's bg dispose still runs; cancel paths still dispose it).
2. **Too many seams.** Splitting into many small sentence-chunks meant many boundaries (each separately-synthesized chunk carries a little silence + a hand-off). Re-tuned `tts.ts`: `CHUNK_FIRST_MAX_CHARS 90→140` (opening sentence stays whole → no mid-first-sentence break, first word still ~1s) and `CHUNK_MAX_CHARS 240→600` so the remainder packs into one continuous chunk. A typical 2-3 sentence reply is now **first-sentence + one continuous remainder = a single seam** (at a natural sentence boundary), prefetched during the first chunk's playback so it's near-gapless.

Verified: tsc clean, eslint clean, 73 voice tests (new gapless-ordering test), full suite 514 pass / 0 failures. Device-only to confirm: the actual perceived seam length on a real phone/network.

---

## FOLLOW-UP — 2026-06-03: Kill the first-seam pause ("one sentence, pause, then carries on")

User clarified the gap: Solon plays the opening sentence, pauses <2s, then continues — misleading (sounds done). Root cause: the remainder chunk only STARTED synthesizing once sentence 1 began playing, and (now larger) sometimes wasn't ready when sentence 1 ended → the pause.

**Fix (`ttsPipeline.ts`):** `runChunkedPlayback` now PREFETCHES ALL CHUNKS CONCURRENTLY from t=0 (`loads = chunks.map(preload…)`) instead of one-ahead. The remainder synthesizes during chunk 0's synth+playback and is ready when sentence 1 ends → near-gapless seam. loads[0] stays fatal-on-failure; loads[i>0] resolve to null on failure (clean stop); `drainFrom(n)` disposes any remaining in-flight preloads on cancel/failure/interrupt (no leak when you tap-interrupt while chunks are still synthesizing). New tests: "prefetches ALL chunks up front" + the existing cancel/leak/commit guards (10 pipeline tests).

**Adversarial review of the concurrency** (leaks, exactly-once end, budget, interrupt-during-preload): 2 real findings —
1. **MEDIUM** — the two `player.commit()` awaits were unguarded; an AsyncStorage ledger-write rejection would leak all N prefetched sounds + skip the end-signal (stuck "speaking"). Fixed: billing is best-effort (`commitSafe` try/catch — never aborts the utterance). New regression test.
2. **LOW (accepted)** — concurrent budget checks read one pre-commit snapshot, so the daily TTS ledger can over-count by ≤ ~1 reply (~740 chars) vs the 25,000/day cap; self-corrects next reply, can't wrongly block. Serializing would reintroduce the seam, so left as-is.

Verified: tsc clean, eslint clean, 76 voice tests, full suite 516 pass / 0 failures. Device-only: actual perceived seam length on a real phone/network.
