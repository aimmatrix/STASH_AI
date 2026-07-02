# Agent 4 — Solon voice UX (client)

**Product (one line):** STASH AI — a React Native (Expo) money-coach app. "Solon" is an AI voice call (STT → Gemini → chunked streaming TTS with an animated Skia particle orb). The AI prompt lives server-side (NOT yours); you own the client voice pipeline.
**Your mission:** fix the four client-side call-experience defects: non-English users hear money amounts spoken in English, calls open with a cold silent orb, slow turns are dead air, and Solon forgets context after 6 exchanges.

## Files you OWN (create/edit only these)
- `lib/voice/**` — `speakableText.ts`, `voiceTurnLogic.ts`, `ttsChunker.ts` if needed, plus NEW files (e.g. `lib/voice/voiceStrings.ts`)
- `app/solon-call.tsx`
- `lib/solonCall.ts`

## NEVER touch
- `supabase/functions/**` (gemini-proxy + tts-stream are another stream's)
- `constants/i18n/**` (another agent owns it — your spoken strings live in a NEW local table, see Task 2)
- `package.json`, lockfiles, `app/_layout.tsx`, `babel.config.js`
- `app/(tabs)/index.tsx`, `hooks/useDashboardData.ts`, `lib/gemini_v2.ts`, `app/assistant/[id].tsx`, `components/**`, `lib/subscription.ts`, `lib/referral.ts`, `lib/analytics.ts`

## Architecture you're working in (read these first)
- Call flow: `app/solon-call.tsx` orchestrates; `lib/solonCall.ts` has tuning constants (speech gate, 12s utterance cap, `ATLAS_TIMEOUT_MS = 20s` brain timeout at :62); `lib/voice/voiceTurnLogic.ts` runs the turn loop (history `appendTurn maxTurns=12` at :44; no-speech ladder "Still there?" at 3, hang up at 4, :152-153); reply → `makeSpeakable()` (`lib/voice/speakableText.ts` — currency → English words) → `splitIntoSpeakableChunks` (`lib/voice/ttsChunker.ts`, first chunk ≤90 chars) → OpenAI tts-1 via the `tts-stream` edge function.
- The reply LANGUAGE is set server-side from `profiles.language` (8 languages: en, de, fr, es, it, nl, tr, ar — verify the exact set in `constants/i18n/`). The user's language is available client-side wherever the profile is loaded — find how `solon-call.tsx`/context accesses it.
- The call deliberately has NO greeting today ("The USER talks first", solon-call.tsx:531) and no latency masking (orb state only).

## Tasks

### 1. Per-language currency speech — HIGHEST impact
`lib/voice/speakableText.ts:33-43,75`: `makeSpeakable` expands `£12.50` → "12 pounds 50 pence" in ENGLISH ONLY, and `fixMinorUnitWords` swaps minor-unit words regardless of reply language. Since Solon must cite ≥2 numbers per reply, nearly every non-English voice turn mixes English money words into a German/Spanish/etc. sentence.
Fix: make `makeSpeakable(text, opts)` language-aware (pass `language` from the call screen; default 'en' keeps existing behavior/tests). For each supported language provide major/minor unit words for the 8 currency symbols already covered (e.g. de: "Pfund"/"Pence", "Euro"/"Cent", "Dollar"/"Cent"; es: "libras", "euros", "céntimos"; fr: "livres", "euros", "centimes"; etc.) and localized "minus". Number-to-digit rendering can stay numeric (TTS reads digits in the utterance language) — ONLY the unit words and connectors need translating. If a language/currency pair is missing a table entry, SKIP expansion entirely for that string (let TTS read "€12,50" natively — modern TTS handles symbols in-language better than English words). Update/extend the existing voice tests (there are ~68) for at least en + de + es paths.

### 2. Canned greeting + latency filler (local audio strings)
Create `lib/voice/voiceStrings.ts`: an 8-language table of short spoken strings — `greeting` ("Solon here. What are you thinking of buying?"), `thinkingFiller` ("Give me a second — I'm looking at your numbers."), `stillThere` (migrate the existing "Still there?" string so it's spoken in-language too if it isn't already). Natural, colloquial translations — Solon is a dry older sibling, not a bank IVR.
- On call connect (`app/solon-call.tsx` — after the session is ready, before the first listen), synthesize + play the greeting via the SAME tts pipeline the replies use, then start listening. Do not block context building (it already runs concurrently, solon-call.tsx:518-533).
- During 'processing', if the brain hasn't replied within 2.5s, speak `thinkingFiller` ONCE per turn (never overlap with the real reply: if the reply arrives while the filler plays, queue it behind the filler chunk — reuse the existing chunk-queue mechanics).
- Both must respect the existing interrupt (tap orb) handling.

### 3. Widen the memory window
`lib/voice/voiceTurnLogic.ts:44`: `maxTurns=12` (6 exchanges) — Solon forgets the item/price from earlier in exactly the clarify-then-verdict flows the prompt encourages. Raise to 24. Check nothing else assumes 12 (grep usages).

### 4. Polish (only if time permits, same files)
- `lib/voice/speakableText.ts`: currency symbols beyond the covered 8 currently read raw — extend coverage using the app's currency list if one is importable without new deps; otherwise skip.
- Verify the no-speech "Still there?" prompt goes through your new language-aware path.

## Gotchas (project law)
- ParticleOrb edits need a cold app relaunch to test (RNSkia) — you're not editing it, but call-screen changes are best verified with a fresh launch.
- The speech gate (`createSpeechGate`, ambient floor + 2-tick latch) fixed false pickups — do not alter its thresholds.
- The orb IS the status indicator — do not add spinners.
- Jest: mock nearest context/lib for expo native imports; Proxy-mock lucide. The 68 voice tests must stay green.

## Definition of Done
- Sim (or device): starting a Solon call plays the greeting, then listens; a slow turn plays the filler once; with profile language = de, a reply citing "£20" is spoken with German money words (or native symbol reading) — no English mid-sentence.
- `maxTurns` is 24 and a 10-exchange conversation retains the item discussed in exchange 2 (manual check).
- All voice tests green + new tests for the language-aware speakable path; `npx tsc --noEmit` clean.
- Commits prefixed `feat(solon-voice):`.

## If you need a change to a locked/shared file
STOP and ask the human — especially `constants/i18n/**` (owned by the referral agent) and `supabase/functions/**` (server stream).
