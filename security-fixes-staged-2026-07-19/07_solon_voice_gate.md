# 07 — Close the free-voice entitlement gap (coordinated client + server)

**Severity:** MEDIUM. Not independently exploit-verified — flagged from the
entitlement map and matches an in-code "stopgap" comment. Confirm the call sites
before shipping.

## Problem

`_shared/auth.ts` `requireProOrActiveSolonCall` is a stopgap gate. Because the
voice clients (`lib/voice/whisper.ts`, `lib/voice/tts.ts`) never send a
`voice_call: true` marker, this gate lets ANY free user in their first-7-day
Solon grant use Pro-only **voice dictation** (Whisper STT) and **Atlas
read-aloud** (TTS) — not just genuine Solon voice calls — until they burn their
one free call.

## Fix (ships as one release)

**Client** — mark only genuine Solon voice *calls*:
- In the Solon call path, include `voice_call: true` in the STT/TTS request body.
- Leave plain dictation and read-aloud WITHOUT the flag, so they are treated as
  Pro features.

**Server** — revert the stopgap:
- In `whisper-stt` / `tts-stream`, gate with `requireSolonVoiceAccess` (Pro, OR
  an active Solon call when `voice_call === true`) instead of
  `requireProOrActiveSolonCall`.
- Net: free users keep their genuine free Solon call; dictation/read-aloud
  require Pro.

## Why coordinated

If the server reverts to `requireSolonVoiceAccess` before the client sends
`voice_call: true`, genuine free Solon calls break (server no longer sees the
call marker). Deploy the client build and the edge functions together.

## Verify before implementing

Read `_shared/auth.ts` (`requireProOrActiveSolonCall`,
`requireSolonVoiceAccess`), `whisper-stt/index.ts`, `tts-stream/index.ts`, and
the Solon call path in `lib/voice/*` to confirm the exact param name and which
call sites are "genuine call" vs "dictation/read-aloud". The names above are from
the audit finding, not re-verified line-by-line.
