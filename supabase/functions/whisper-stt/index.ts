// supabase/functions/whisper-stt/index.ts
// Pro-only Whisper STT proxy — OpenAI key stays server-side.

import { AuthError, authErrorResponse, requireProUser, requireSolonVoiceAccess, type AuthContext } from '../_shared/auth.ts';
import { releaseVoiceUsage, reserveVoiceUsage } from '../_shared/voiceUsage.ts';
import {
  minimumPlausibleAudioDurationMs,
  parseJsonBody,
  WHISPER_LANGUAGE_CODES,
  WHISPER_PROMPT_MAX_CHARS,
  whisperSttBody,
} from '../_shared/validation.ts';
import { makeProfileLanguageGetter, normalizeLanguageCode, stripCjk, usesCjkScript } from '../_shared/language.ts';
import { classifyAiError, recordAiCall } from '../_shared/aiTelemetry.ts';
import { fetchWithTimeout, TimeoutError } from '../_shared/withTimeout.ts';

const ALLOWED_ORIGINS = [
  'https://stashai.co.uk',
  'https://www.stashai.co.uk',
  'http://localhost:8081',
  'http://localhost:19006',
];

const MAX_AUDIO_BYTES = 24 * 1024 * 1024; // under OpenAI 25MB cap

// Provider deadlines. Groq's turbo model is the fast path on the call's critical
// path, so it gets the tighter budget and a timeout falls THROUGH to OpenAI
// exactly like an HTTP error does. Before these, a hung provider socket held the
// turn until the platform killed the whole request and the call froze in
// "processing".
const GROQ_TIMEOUT_MS = 20_000;
const OPENAI_TIMEOUT_MS = 25_000;

const GROQ_MODEL = 'whisper-large-v3-turbo';
const OPENAI_MODEL = 'whisper-1';

// Fixed vocabulary prefix. Whisper's `prompt` biases decoding toward the tokens
// it contains, so naming our own proper nouns stops "Solon" → "Solon/Solomon/so
// long" and "safe to spend" → "safe to spend it". The client may append its own
// short list of the user's frequent MERCHANT names (no other PII).
//
// The second sentence is for the Nigerian majority of sign-ups: the currency
// word, the "k" shorthand for thousands (written "5k" so Whisper copies that
// form instead of "five K"/"5 cay"), and the everyday merchants, rides and
// phone-credit words a student says out loud. It is one fixed string for every
// user (the server does not know the region without an extra query on the
// call's critical path); a prompt only nudges decoding, it never inserts words.
const VOCAB_PREFIX = 'Stash, Solon, Atlas, safe to spend, pot, goal. '
  + 'Naira, 5k, 2k, Shoprite, Chicken Republic, Bolt, keke, MTN, Airtel, data, airtime.';

function getCorsHeaders(req?: Request) {
  const origin = req?.headers.get('Origin') ?? '';
  const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  };
}

const json = (body: unknown, status = 200, req?: Request) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
  });

function decodeBase64(b64: string): Uint8Array {
  const binary = atob(b64.replace(/\s/g, ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function hasWaveHeader(bytes: Uint8Array): boolean {
  return bytes.byteLength >= 12
    && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
    && bytes[8] === 0x57 && bytes[9] === 0x41 && bytes[10] === 0x56 && bytes[11] === 0x45;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });

  try {
    const apiKey = Deno.env.get('OPENAI_API_KEY');
    // Groq whisper-large-v3-turbo is substantially faster than OpenAI whisper-1
    // for the same audio (the STT leg sits on the voice call's critical path).
    // Groq is primary when its key is present; OpenAI stays as the fallback, so
    // a Groq outage degrades to today's exact behavior instead of failing.
    const groqKey = Deno.env.get('GROQ_API_KEY');
    if (!apiKey && !groqKey) return json({ error: 'No STT API key configured on server' }, 500, req);

    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405, req);

    const body = await parseJsonBody(req, whisperSttBody);

    let authCtx: AuthContext;
    if (body.voice_call === true) {
      authCtx = await requireSolonVoiceAccess(req);
    } else {
      // Push-to-talk dictation (Atlas) — Pro-only. Client sends voice_call from
      // lib/voice/whisper.ts; Solon call turns set voice_call:true.
      authCtx = await requireProUser(req);
    }

    const b64 = body.audio_base64;
    const durationMs = body.duration_ms;

    let bytes: Uint8Array;
    try {
      bytes = decodeBase64(b64);
    } catch {
      return json({ error: 'Invalid base64 audio' }, 400, req);
    }

    if (bytes.byteLength === 0) return json({ error: 'Empty audio' }, 400, req);
    if (bytes.byteLength > MAX_AUDIO_BYTES) {
      return json({ error: 'Audio too large' }, 413, req);
    }

    const mime = typeof body.mime_type === 'string' && body.mime_type.length > 0
      ? body.mime_type
      : 'audio/mp4';

    // duration_ms is required, but still comes from an untrusted client. Reject
    // values that are impossible for the decoded payload under a deliberately
    // generous maximum bitrate, then reserve before incurring provider cost.
    // Use the decoded file signature, not the caller-controlled MIME type, when
    // granting the larger uncompressed-audio allowance.
    const minimumDurationMs = minimumPlausibleAudioDurationMs(bytes.byteLength, hasWaveHeader(bytes));
    if (durationMs < minimumDurationMs) {
      return json({ error: 'Audio duration does not match payload size' }, 400, req);
    }
    // The quota magnitude is derived exclusively from decoded server-side
    // bytes. duration_ms remains an integrity/analytics hint, never accounting.
    const usageDelta = { sttBytes: bytes.byteLength };
    await reserveVoiceUsage(authCtx.serviceClient, authCtx.user.id, usageDelta);
    let keepReservation = false;

    try {
    // verbose_json gives us Whisper's OWN per-segment silence confidence
    // (no_speech_prob) and mean token log-probability (avg_logprob). The client
    // uses those to reject the stock phrases Whisper invents when handed
    // near-silence ("Thank you.", subtitle credits) instead of sending them to
    // the brain as if the user had spoken — see looksLikeSilenceHallucination in
    // lib/voiceTurnLogic.ts. temperature=0 removes the sampling jitter that
    // makes those hallucinations more likely in the first place.
    // Composed once: fixed vocabulary prefix + the (already sanitised, capped)
    // client hint. Re-capped here so the prefix can never be pushed out of the
    // window and a stale/looser client can't widen the field.
    const sttPrompt = (body.prompt
      ? `${VOCAB_PREFIX} ${body.prompt}`
      : VOCAB_PREFIX
    ).slice(0, VOCAB_PREFIX.length + 1 + WHISPER_PROMPT_MAX_CHARS);

    // Always pin the language when we can. Left to auto-detect, Whisper decodes
    // a short or noisy English clip as Mandarin often enough to notice, and the
    // brain then answers in it. The client's language wins; builds that send none
    // (push-to-talk dictation before first language resolve) get the profile
    // language, and an unset profile means English like every other AI action.
    // A profile language Whisper doesn't know stays undefined → auto-detect.
    let sttLanguage = body.language;
    if (!sttLanguage) {
      const profileLanguage = normalizeLanguageCode(
        await makeProfileLanguageGetter(authCtx.serviceClient, authCtx.user.id)(),
      );
      sttLanguage = !profileLanguage ? 'en' : WHISPER_LANGUAGE_CODES.has(profileLanguage) ? profileLanguage : undefined;
    }

    const buildForm = (model: string) => {
      const fd = new FormData();
      fd.append('file', new Blob([bytes], { type: mime }), 'clip.m4a');
      fd.append('model', model);
      fd.append('response_format', 'verbose_json');
      fd.append('temperature', '0');
      // Skips Whisper's language-ID pass (faster) and stops a short turn in a
      // non-English language being decoded as English-sounding nonsense.
      if (sttLanguage) fd.append('language', sttLanguage);
      fd.append('prompt', sttPrompt);
      return fd;
    };

    // Every attempt is timed and recorded (action 'whisper_stt'), so a slow or
    // failing provider is visible in ai_calls instead of only in raw edge logs.
    const telemetry = (
      provider: 'groq' | 'openai',
      model: string,
      startedAt: number,
      ok: boolean,
      errorClass?: string,
      meta?: Record<string, unknown>,
    ) => {
      recordAiCall(authCtx.serviceClient, {
        userId: authCtx.user.id,
        action: 'whisper_stt',
        model,
        provider,
        latencyMs: Date.now() - startedAt,
        ok,
        errorClass: ok ? null : (errorClass ?? 'other'),
        promptChars: sttPrompt.length,
        meta: {
          bytes: bytes.byteLength,
          duration_ms: durationMs,
          language: sttLanguage ?? null,
          language_from_client: !!body.language,
          voice_call: body.voice_call === true,
          ...(meta ?? {}),
        },
      });
    };

    // FormData bodies are single-use — rebuild per attempt.
    let tr: Response | null = null;
    let provider: 'groq' | 'openai' = 'openai';
    let usedFallback = false;
    if (groqKey) {
      provider = 'groq';
      const startedAt = Date.now();
      try {
        tr = await fetchWithTimeout('https://api.groq.com/openai/v1/audio/transcriptions', {
          method: 'POST',
          headers: { Authorization: `Bearer ${groqKey}` },
          body: buildForm(GROQ_MODEL),
          timeoutMs: GROQ_TIMEOUT_MS,
          label: 'groq whisper',
        });
      } catch (e) {
        // A TimeoutError falls through to OpenAI exactly like a network error —
        // the caller is mid-call and would rather wait for the slower provider
        // than get nothing.
        const isTimeout = e instanceof TimeoutError;
        console.error(
          `[whisper-stt] Groq ${isTimeout ? 'timed out' : 'fetch failed'}, falling back to OpenAI:`,
          e instanceof Error ? e.message : String(e),
        );
        telemetry('groq', GROQ_MODEL, startedAt, false, classifyAiError(e));
        tr = null;
      }
      if (tr && !tr.ok) {
        const status = tr.status;
        console.error('[whisper-stt] Groq error, falling back to OpenAI:', status, (await tr.text()).slice(0, 300));
        telemetry('groq', GROQ_MODEL, startedAt, false, status === 429 ? 'rate_limit' : 'provider', { status });
        tr = null;
      } else if (tr) {
        telemetry('groq', GROQ_MODEL, startedAt, true);
      }
    }
    if (!tr) {
      if (!apiKey) return json({ error: 'STT unavailable (Groq failed, no OpenAI fallback key)' }, 502, req);
      usedFallback = groqKey != null;
      provider = 'openai';
      const startedAt = Date.now();
      try {
        tr = await fetchWithTimeout('https://api.openai.com/v1/audio/transcriptions', {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiKey}` },
          body: buildForm(OPENAI_MODEL),
          timeoutMs: OPENAI_TIMEOUT_MS,
          label: 'openai whisper',
        });
      } catch (e) {
        console.error('[whisper-stt] OpenAI fetch failed:', e instanceof Error ? e.message : String(e));
        telemetry('openai', OPENAI_MODEL, startedAt, false, classifyAiError(e), { fallback: usedFallback });
        return json({ error: 'STT provider unavailable' }, 502, req);
      }
      if (!tr.ok) {
        const status = tr.status;
        const errText = await tr.text();
        console.error('[whisper-stt] openai error:', status, errText);
        telemetry('openai', OPENAI_MODEL, startedAt, false, status === 429 ? 'rate_limit' : 'provider', {
          status,
          fallback: usedFallback,
        });
        return json({ error: `STT provider error (${status})` }, 502, req);
      }
      telemetry('openai', OPENAI_MODEL, startedAt, true, undefined, { fallback: usedFallback });
    }

    const trText = await tr.text();
    if (!tr.ok) {
      console.error(`[whisper-stt] ${provider} error:`, tr.status, trText);
      return json({ error: `STT provider error (${tr.status})` }, 502, req);
    }

    interface WhisperSegment {
      start?: number;
      end?: number;
      avg_logprob?: number;
      no_speech_prob?: number;
    }

    let text = '';
    // null (not 0) whenever the provider didn't report a usable value — the
    // client must be able to tell "confident speech" from "no data", since a
    // missing field falls back to the acoustic/stock-phrase check instead.
    let noSpeechProb: number | null = null;
    let avgLogprob: number | null = null;
    try {
      const parsed = JSON.parse(trText) as { text?: string; segments?: WhisperSegment[] };
      text = typeof parsed.text === 'string' ? parsed.text.trim() : '';

      // Duration-weighted means across segments, so a long confident stretch
      // isn't outvoted by a short trailing one (a short turn is usually a
      // single segment, where this is just that segment's value).
      // Each mean carries its OWN weight total: the two fields are reported
      // per-segment and independently, and dividing the logprob sum by the
      // no_speech weight (as this did) scaled avg_logprob by the ratio of the
      // two segment sets — a transcript where only some segments reported
      // no_speech_prob came back with an avg_logprob several times too
      // confident, and the low-confidence gate never fired.
      const segments = Array.isArray(parsed.segments) ? parsed.segments : [];
      let nspWeight = 0;
      let logprobWeight = 0;
      let nspSum = 0;
      let logprobSum = 0;
      for (const seg of segments) {
        const span = typeof seg.start === 'number' && typeof seg.end === 'number'
          ? Math.max(0, seg.end - seg.start)
          : 0;
        // A zero-length (or unreported) span still carries evidence — weight it
        // minimally rather than discarding the segment entirely.
        const w = span > 0 ? span : 0.01;
        if (typeof seg.no_speech_prob === 'number' && Number.isFinite(seg.no_speech_prob)) {
          nspSum += seg.no_speech_prob * w;
          nspWeight += w;
        }
        if (typeof seg.avg_logprob === 'number' && Number.isFinite(seg.avg_logprob)) {
          logprobSum += seg.avg_logprob * w;
          logprobWeight += w;
        }
      }
      if (nspWeight > 0) noSpeechProb = nspSum / nspWeight;
      if (logprobWeight > 0) avgLogprob = logprobSum / logprobWeight;
    } catch {
      // Not JSON (a provider ignoring response_format returns raw text) — the
      // transcript still works, just without the confidence signals.
      text = trText.trim();
    }

    // A non-CJK user's turn that still came back as Han/kana/hangul is a
    // mis-heard clip, not something they said. Dropping it leaves an empty
    // transcript, which the call treats as "didn't catch that" and re-listens,
    // instead of sending Chinese to the brain.
    if (sttLanguage && !usesCjkScript(sttLanguage) && text) text = stripCjk(text);

    keepReservation = true;
    return json({ text, no_speech_prob: noSpeechProb, avg_logprob: avgLogprob }, 200, req);
    } finally {
      if (!keepReservation) {
        await releaseVoiceUsage(authCtx.serviceClient, authCtx.user.id, usageDelta);
      }
    }
  } catch (e: unknown) {
    if (e instanceof AuthError) {
      return authErrorResponse(e, getCorsHeaders(req));
    }
    console.error('[whisper-stt]', e);
    return json({ error: 'Internal error' }, 500, req);
  }
});
