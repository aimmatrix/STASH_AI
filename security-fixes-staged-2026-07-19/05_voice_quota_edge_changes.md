# 05 — Voice quota: edge-function changes (deploy with 05_voice_quota_atomic.sql)

Two files change. Both `whisper-stt` and `tts-stream` must move to the atomic,
server-measured meter.

## `_shared/voiceUsage.ts` — replace assert + record with one atomic RPC call

Delete `assertVoiceUsageAllowed` and `recordVoiceUsage` (the racy read-then-write
pair) and replace with a single call that checks-and-increments atomically:

```ts
export const DAILY_STT_BYTES_CAP = 60 * 1024 * 1024; // ~60 MB/day of decoded audio
export const DAILY_TTS_CHARS_CAP = 40_000;

/** Atomically reserve quota BEFORE the paid call. Fail-closed on RPC error. */
export async function consumeVoiceUsage(
  serviceClient: SupabaseClient,
  userId: string,
  delta: { sttBytes?: number; ttsChars?: number },
): Promise<void> {
  const { data, error } = await serviceClient.rpc('consume_voice_usage', {
    p_user_id: userId,
    p_stt_bytes: Math.max(0, Math.floor(delta.sttBytes ?? 0)),
    p_tts_chars: Math.max(0, Math.floor(delta.ttsChars ?? 0)),
    p_stt_bytes_cap: DAILY_STT_BYTES_CAP,
    p_tts_chars_cap: DAILY_TTS_CHARS_CAP,
  });
  if (error) {
    console.warn('[voice-usage] consume RPC failed (fail-closed):', error.message);
    throw new AuthError(503, 'Voice usage check unavailable');
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.allowed) throw new AuthError(429, 'Daily voice limit reached');
}
```

Reserving BEFORE the paid call (rather than metering after) means a burst of
concurrent requests can't all pass a stale read — the FOR UPDATE in the RPC
serializes them. Minor tradeoff: a call that later fails still consumed quota;
acceptable for an abuse guard, and far safer than the current undercount.

## `whisper-stt/index.ts` — meter server-measured bytes, not client `duration_ms`

- Stop passing `duration_ms` into the meter entirely.
- Compute the decoded byte length you already have (`bytes`/`decodeBase64(...)`)
  and pass it as `sttBytes`:

```ts
const audioBytes = decodeBase64(body.audio_base64); // already computed for the size check
await consumeVoiceUsage(serviceClient, ctx.user.id, { sttBytes: audioBytes.length });
// ...then call Whisper...
```

- `duration_ms` can stay in the request schema for analytics, but it must NOT
  feed the quota. This closes the `duration_ms: 0` bypass — the metered magnitude
  is now the actual decoded audio size, which the client cannot understate.

## `tts-stream/index.ts`

TTS already meters `text.length` computed server-side (safe). Just switch it to
the new `consumeVoiceUsage({ ttsChars: text.length })` call for the atomic path.
