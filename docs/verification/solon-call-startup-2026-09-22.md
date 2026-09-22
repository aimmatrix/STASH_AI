# Solon call startup and listening

Calls resolve the authenticated user's stored character before choosing the opening line. Finance context still loads concurrently. All fixed greeting audio uses a persistent, disposable-device cache keyed by greeting text (including language), character, model, voice, and cache version. Normal financial replies are never cached. Playback uses a temporary copy so interrupt and teardown preserve the cached original. Existing authentication and quota checks remain in place.

First use of a greeting still requires synthesis. Subsequent calls avoid the synthesis request, unless the OS evicts the cache. Bump the cache version when server voice mappings change. This change does not pre-generate every voice or guarantee zero network latency.

Short answers allow 2.2 seconds of silence; longer explanations allow 3 seconds. Loud syllables do not shorten the pause. The recording safety cap is three minutes, with a separate 11-second no-speech watchdog. Once speech begins, softer syllables use a smaller ambient-floor margin, while isolated knocks cannot refresh the speech clock. This is improved speech detection, not waveform noise cancellation; steady loud background audio remains a limitation of the expo-av metering pipeline.

Validation: targeted greeting-cache, character-store, voice-string, speech-gate, recorder, and playback tests; TypeScript no-emit check. No production deployment or physical-device audio validation performed.

Device follow-up: cold launch from Chat with each saved character; repeat each greeting and confirm no tts-stream request; switch language/character; interrupt greeting; speak continuously for over 45 seconds; pause for two seconds mid-explanation; test fan, traffic, TV, quiet speech, and Bluetooth. Check that captions begin with audible playback and mute, send, and hang-up still work. No new screens or competing primary actions were introduced.

## Stress test and fixes (2026-09-22, later)

A synthetic-trace harness (2000 fuzzed metering traces plus targeted cases) and a startup/cache/guard harness found five defects. All fixed, each with a regression test.

1. **Offline hang-up at call start.** `supabase.auth.getUser()` is a network round-trip that resolves `{ user: null }` on any fetch failure; the greeting awaited it and read null as signed-out, so a flaky connection hung the call up with "Session expired — sign out and back in." Fixed: `lib/solonCallIdentity.ts` reads the local session, never rejects, and waits for the saved character with a 2.5 s deadline. A non-fatal identity error no longer parks the screen on a no-op retry.
2. **Non-finite metering held the mic to the 3-minute cap.** The speech gate returned the lifetime `latched` flag as `isSpeech` for `-Infinity`/`NaN`, refreshing the silence clock forever. Fixed: such ticks are skipped (no run/floor change). The orb never receives a non-finite level.
3. **Dictation guard was not reference-counted.** A double-tapped call button mounted two call screens; the first unmount unlocked dictation while the second still owned the mic. Fixed: `acquireExpenseAudio` refcounts holds, and `lib/solonCallRoute.ts` refuses to push a second call screen while one is mounted (chat, dashboard, assistant, lifecycle push, Siri).
4. **Transcription deadline was sized for the old 45 s cap.** A 3-minute clip (~4 MB base64) plus the server's Groq→OpenAI fallback did not fit 30 s. Fixed: `sttTimeoutMs` scales with the clip (30 s + ½ s per recorded second, capped at 120 s).
5. **A truncated greeting entry was served forever.** Fixed: the cache promotes atomically (staging file + move), replaces an entry that fails to copy out, and prunes abandoned staging files.

Verified: `tsc` clean, full jest green (448 suites), stress harness 23/23. Still owed: physical-device audio validation per the device follow-up list above.
