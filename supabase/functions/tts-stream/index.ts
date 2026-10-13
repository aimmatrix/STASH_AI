// supabase/functions/tts-stream/index.ts
// Pro-only TTS proxy — streams MP3 to the client. Who speaks is decided in
// ./route.ts: a Solon CHARACTER and plain Solon speak through ElevenLabs (turbo
// on a call, sub-second to first byte), Atlas read-aloud through OpenAI. If
// ElevenLabs fails before any audio, the same request falls back to OpenAI, so
// a provider hiccup costs the voice, never the reply.

import { AuthError, authErrorResponse, requireProUser, requireSolonVoiceAccess, type AuthContext } from '../_shared/auth.ts';
import { releaseVoiceUsage, reserveVoiceUsage } from '../_shared/voiceUsage.ts';
import { parseJsonBody, ttsStreamBody } from '../_shared/validation.ts';
import { classifyAiError, recordAiCall } from '../_shared/aiTelemetry.ts';
import { TimeoutError } from '../_shared/withTimeout.ts';
import { makeProfileLanguageGetter, normalizeLanguageCode, stripCjk, usesCjkScript } from '../_shared/language.ts';
import {
  type ElevenTtsTarget,
  type OpenAiTtsTarget,
  parseSolonDefaultTts,
  resolveTtsRoute,
} from './route.ts';

const ALLOWED_ORIGINS = [
  'https://stashai.co.uk',
  'https://www.stashai.co.uk',
  'http://localhost:8081',
  'http://localhost:19006',
];

const MAX_INPUT_CHARS = 4096;

// Time allowed for the provider's response HEADERS (what a call turn waits on).
// OpenAI tts-1 is the slow one (prod p50 1.8-2.25 s, p90 ~2.8 s); 20 s is far
// past any healthy synthesis. ElevenLabs gets a tighter budget because a
// timeout there is not the end — the request falls back to OpenAI, and both
// must fit inside the client's 30 s deadline (lib/voice/tts.ts). Turbo (calls)
// measured 0.2-2.6 s; multilingual_v2 (read-aloud) 2.7-5.9 s on 315 chars.
const OPENAI_TTS_TIMEOUT_MS = 20_000;
const ELEVEN_CALL_HEADERS_TIMEOUT_MS = 6_000;
const ELEVEN_READALOUD_HEADERS_TIMEOUT_MS = 12_000;
// Once the headers land the body used to stream with NO deadline at all: a
// half-open upstream socket held the edge invocation (and the caller's voice
// turn) open until the platform killed it, with the reservation already kept.
// 30s is ~5x the longest healthy full synthesis of a 4096-char input.
const TTS_STREAM_DEADLINE_MS = 30_000;

function getCorsHeaders(req?: Request) {
  const origin = req?.headers.get('Origin') ?? '';
  const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  };
}

const jsonErr = (message: string, status: number, req?: Request) =>
  new Response(JSON.stringify({ error: message }), {
    status,
    headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
  });

type Target = ElevenTtsTarget | OpenAiTtsTarget;

type UpstreamOpened = {
  ok: true;
  response: Response & { body: ReadableStream<Uint8Array> };
  /** Clears the header + stream watchdogs; call once the pipe settles. */
  clearWatchdogs: () => void;
};
type UpstreamFailed = {
  ok: false;
  errorClass: string;
  status?: number;
  /** What the client sees if this was the last attempt (unchanged wording). */
  clientMessage: string;
};

function providerLabel(target: Target): string {
  return target.provider === 'elevenlabs' ? 'ElevenLabs' : 'OpenAI';
}

/**
 * Open one provider stream. ONE controller covers headers AND body: it is
 * cleared only when the pipe finishes, so a stalled stream is aborted rather
 * than left hanging (a timer cleared the moment the headers arrived is exactly
 * the window that used to have no watchdog).
 */
async function openUpstream(
  target: Target,
  text: string,
  keys: { openai: string; eleven: string | undefined },
  headersTimeoutMs: number,
): Promise<UpstreamOpened | UpstreamFailed> {
  const controller = new AbortController();
  let streamSettled = false;
  const headersTimer = setTimeout(() => controller.abort(), headersTimeoutMs);
  const streamTimer = setTimeout(() => {
    if (!streamSettled) {
      console.error('[tts-stream] upstream body exceeded the stream deadline — aborting');
      controller.abort();
    }
  }, TTS_STREAM_DEADLINE_MS);
  const clearWatchdogs = () => {
    streamSettled = true;
    clearTimeout(headersTimer);
    clearTimeout(streamTimer);
  };

  let res: Response;
  try {
    res = target.provider === 'elevenlabs'
      ? await fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${target.voiceId}/stream?output_format=${target.outputFormat}`,
        {
          method: 'POST',
          headers: { 'xi-api-key': keys.eleven ?? '', 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text,
            model_id: target.model,
            voice_settings: target.settings,
            ...(target.languageCode ? { language_code: target.languageCode } : {}),
          }),
          signal: controller.signal,
        },
      )
      : await fetch('https://api.openai.com/v1/audio/speech', {
        method: 'POST',
        headers: { Authorization: `Bearer ${keys.openai}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: target.model,
          voice: target.voice,
          input: text,
          response_format: 'mp3',
          stream: true,
        }),
        signal: controller.signal,
      });
    clearTimeout(headersTimer);
  } catch (e) {
    clearWatchdogs();
    const err = (e as { name?: string })?.name === 'AbortError'
      ? new TimeoutError(`${providerLabel(target).toLowerCase()} tts`, headersTimeoutMs)
      : e;
    console.error(`[tts-stream] ${providerLabel(target)} fetch failed:`, err instanceof Error ? err.message : String(err));
    return { ok: false, errorClass: classifyAiError(err), clientMessage: 'TTS provider unavailable' };
  }

  if (!res.ok || !res.body) {
    clearWatchdogs();
    const errBody = await res.text().catch(() => '');
    console.error(`[tts-stream] ${providerLabel(target)} error:`, res.status, errBody.slice(0, 500));
    return {
      ok: false,
      errorClass: res.status === 429 ? 'rate_limit' : 'provider',
      status: res.status,
      clientMessage: errBody || `${providerLabel(target)} error ${res.status}`,
    };
  }
  return { ok: true, response: res as UpstreamOpened['response'], clearWatchdogs };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });

  try {
    const apiKey = Deno.env.get('OPENAI_API_KEY');
    if (!apiKey) return jsonErr('OPENAI_API_KEY not configured on server', 500, req);

    if (req.method !== 'POST') return jsonErr('Method not allowed', 405, req);

    const body = await parseJsonBody(req, ttsStreamBody);

    let authCtx: AuthContext;
    if (body.voice_call === true) {
      authCtx = await requireSolonVoiceAccess(req);
    } else {
      // Read-aloud (Atlas) — Pro-only. Client sends voice_call from
      // lib/voice/tts.ts; Solon call turns set voice_call:true.
      authCtx = await requireProUser(req);
    }

    // The reply language: what the client says, else the profile (builds before
    // this change send none), else English. It pins ElevenLabs Turbo's language
    // and decides whether CJK text is speakable at all.
    const language = body.language
      ?? (normalizeLanguageCode(await makeProfileLanguageGetter(authCtx.serviceClient, authCtx.user.id)()) || 'en');

    // None of the app's languages is CJK, so Han/kana/hangul reaching the speech
    // engine is a stray reply (or a mis-heard turn) and would be read as Mandarin.
    // Drop it; a chunk that was only that has nothing to say.
    const text = (usesCjkScript(language) ? body.text : stripCjk(body.text)).slice(0, MAX_INPUT_CHARS);
    if (text.length === 0) return jsonErr('Nothing speakable in text', 422, req);
    const usageDelta = { ttsChars: text.length };
    await reserveVoiceUsage(authCtx.serviceClient, authCtx.user.id, usageDelta);
    let keepReservation = false;

    try {
    const elevenKey = Deno.env.get('ELEVENLABS_API_KEY') || undefined;
    const route = resolveTtsRoute({ ...body, language }, {
      solonDefaultTts: parseSolonDefaultTts(Deno.env.get('SOLON_DEFAULT_TTS')),
      hasElevenKey: !!elevenKey,
    });
    if (route.characterWithoutKey) {
      // Without the key (secret unset, or a rotation to an account that lacks
      // these voices) the plain OpenAI voice still speaks the words.
      console.error('[tts-stream] character requested but ELEVENLABS_API_KEY is unset — falling back to OpenAI');
    }
    const isCall = body.voice_call === true;

    let opened: UpstreamOpened | null = null;
    let lastFailure: UpstreamFailed | null = null;
    for (let i = 0; i < route.attempts.length; i += 1) {
      const target = route.attempts[i] as Target;
      const startedAt = Date.now();
      const result = await openUpstream(
        target,
        text,
        { openai: apiKey, eleven: elevenKey },
        target.provider === 'elevenlabs'
          ? (isCall ? ELEVEN_CALL_HEADERS_TIMEOUT_MS : ELEVEN_READALOUD_HEADERS_TIMEOUT_MS)
          : OPENAI_TTS_TIMEOUT_MS,
      );
      // Time-to-first-byte per attempt, which is what the call actually waits on.
      recordAiCall(authCtx.serviceClient, {
        userId: authCtx.user.id,
        action: 'tts',
        model: target.model,
        provider: target.provider,
        latencyMs: Date.now() - startedAt,
        ok: result.ok,
        errorClass: result.ok ? null : result.errorClass,
        promptChars: text.length,
        meta: {
          voice: target.provider === 'elevenlabs' ? target.voiceId : target.voice,
          voice_call: isCall,
          character: route.character,
          route: route.kind,
          ...(target.provider === 'elevenlabs' ? { output_format: target.outputFormat } : {}),
          ...(target.provider === 'elevenlabs' && target.languageCode ? { language_code: target.languageCode } : {}),
          ...(i > 0 ? { fallback: true } : {}),
          ...(!result.ok && result.status ? { status: result.status } : {}),
        },
      });
      if (result.ok) {
        opened = result;
        break;
      }
      lastFailure = result;
      if (i < route.attempts.length - 1) {
        console.warn(`[tts-stream] ${providerLabel(target)} failed (${result.errorClass}) — falling back to OpenAI`);
      }
    }

    if (!opened) {
      // The reservation is released by the finally block below (keepReservation
      // is still false), so a failed or hung provider never bills.
      return jsonErr(lastFailure?.clientMessage ?? 'TTS provider unavailable', 502, req);
    }

    keepReservation = true;
    const { clearWatchdogs } = opened;

    // The reservation is kept on the optimistic assumption that audio follows.
    // If the upstream dies before a SINGLE byte reaches the client, the user
    // heard nothing and must not be billed for it — the outer finally has
    // already run by then, so the refund happens here.
    const reader = opened.response.body.getReader();
    let bytesStreamed = 0;
    let released = false;
    const releaseIfSilent = async () => {
      if (released || bytesStreamed > 0) return;
      released = true;
      await releaseVoiceUsage(authCtx.serviceClient, authCtx.user.id, usageDelta);
    };

    // NB: not named `body` — that is the parsed request body in this scope.
    const audioStream = new ReadableStream<Uint8Array>({
      async pull(ctrl) {
        try {
          const { done, value } = await reader.read();
          if (done) {
            clearWatchdogs();
            await releaseIfSilent(); // upstream closed having sent nothing
            ctrl.close();
            return;
          }
          if (value) {
            bytesStreamed += value.byteLength;
            ctrl.enqueue(value);
          }
        } catch (e) {
          clearWatchdogs();
          const aborted = (e as { name?: string })?.name === 'AbortError';
          console.error('[tts-stream] upstream body failed mid-pipe', {
            bytesStreamed,
            aborted,
            message: e instanceof Error ? e.message : String(e),
          });
          await releaseIfSilent();
          ctrl.error(e);
        }
      },
      async cancel(reason) {
        // Client hung up (user cancelled the turn, app backgrounded).
        clearWatchdogs();
        await releaseIfSilent();
        try {
          await reader.cancel(reason);
        } catch { /* already gone */ }
      },
    });

    return new Response(audioStream, {
      status: 200,
      headers: {
        ...getCorsHeaders(req),
        'Content-Type': 'audio/mpeg',
        'Cache-Control': 'no-store',
      },
    });
    } finally {
      if (!keepReservation) {
        await releaseVoiceUsage(authCtx.serviceClient, authCtx.user.id, usageDelta);
      }
    }
  } catch (e: unknown) {
    if (e instanceof AuthError) {
      return authErrorResponse(e, getCorsHeaders(req));
    }
    console.error('[tts-stream]', e);
    return jsonErr((e as Error).message ?? 'Internal error', 500, req);
  }
});
