// supabase/functions/tts-stream/index.ts
// Pro-only OpenAI TTS proxy — streams MP3 chunks from OpenAI to the client.

import { AuthError, authErrorResponse, requireProUser, requireSolonVoiceAccess } from '../_shared/auth.ts';
import { releaseVoiceUsage, reserveVoiceUsage } from '../_shared/voiceUsage.ts';
import { parseJsonBody, ttsStreamBody } from '../_shared/validation.ts';
import { classifyAiError, recordAiCall } from '../_shared/aiTelemetry.ts';
import { TimeoutError } from '../_shared/withTimeout.ts';

const ALLOWED_ORIGINS = [
  'https://stashai.co.uk',
  'https://www.stashai.co.uk',
  'http://localhost:8081',
  'http://localhost:19006',
];

// The OpenAI TTS voice list. An unrecognised voice is NOT an error — it falls
// back to DEFAULT_VOICE, so a client shipping a new persona ahead of a redeploy
// still speaks (in the old voice) instead of failing the turn.
const ALLOWED_VOICES = new Set(['alloy', 'echo', 'fable', 'onyx', 'nova', 'shimmer']);
// gpt-4o-mini-tts is reachable ONLY through a character (CHARACTER_TTS below):
// the spend reservation is per-char, so the pricier model must not be a free
// client choice.
const ALLOWED_MODELS = new Set(['tts-1', 'tts-1-hd']);
const MAX_INPUT_CHARS = 4096;

// Solon characters (profiles.solon_character; lib/solonCharacter.ts). The
// client sends only the id; the voice, model and steering text live HERE so a
// client can never inject arbitrary instructions into the speech model.
// gpt-4o-mini-tts is the only OpenAI model that honours `instructions`
// (tts-1 silently ignores them) — it costs ~1s more time-to-first-byte, which
// the character voice is worth and the plain Solon call is not, so 'solon'
// (and any unknown id) stays on the caller's tts-1 path untouched.
type CharacterTts = { model: 'gpt-4o-mini-tts'; voice: string; instructions: string };
const CHARACTER_TTS: Record<string, CharacterTts> = {
  african_mum: {
    model: 'gpt-4o-mini-tts',
    voice: 'shimmer',
    instructions:
      'Voice: a warm, commanding West African mother in her fifties — Nigerian or Ghanaian English, clear and deliberate, never a caricature. Tone: exasperated but deeply loving; she is telling her child off because she wants them to prosper. Delivery: rhetorical questions rise sharply, numbers are stated slowly and heavily, the lesson at the end softens. Pace: measured, with short dramatic pauses before the key figure. No shouting.',
  },
  desi_aunty: {
    model: 'gpt-4o-mini-tts',
    voice: 'coral',
    instructions:
      'Voice: a South Asian aunty in her fifties speaking Indian English — sweet, sing-song and slightly gossipy, never a caricature. Tone: affectionate on the surface, sharp underneath; every criticism sounds like concern. Delivery: numbers delivered like juicy gossip, comparisons with a knowing lilt, the reassurance at the end genuinely warm. Pace: brisk, with a little tut before the verdict.',
  },
  posh_banker: {
    model: 'gpt-4o-mini-tts',
    voice: 'fable',
    instructions:
      'Voice: an old-school City of London banker — crisp Received Pronunciation, dry, clipped, impeccably polite. Tone: faintly appalled understatement; disdain delivered as courtesy. Delivery: the verdict said flatly as if reading from a ledger, figures enunciated precisely, one withering observation with a hint of amusement. Pace: unhurried, every consonant landed. Never raises the voice.',
  },
  gen_z_bestie: {
    model: 'gpt-4o-mini-tts',
    voice: 'sage',
    instructions:
      'Voice: a young British twenty-something best friend, chaotic and fiercely loyal. Tone: dramatic gasps at the spending, genuine warmth underneath; roasting because they care. Delivery: the verdict as a mock-horrified gasp, the numbers read out like receipts being slapped on a table, then the actual plan said straight and supportive. Pace: fast and animated with quick breaths, slowing down for the sincere part at the end.',
  },
};

// Persona → voice resolution lives CLIENT-side (PERSONA_VOICES in
// lib/voice/tts.ts: solon → 'onyx', atlas → 'alloy'); the client sends the
// resolved `voice` and this function is the validating gate. Anything not on
// OpenAI's list falls back to the shipped default rather than 400-ing a turn
// mid-call.
const DEFAULT_VOICE = 'alloy';

// tts-1 has the lowest time-to-first-byte of the OpenAI voices and the call's
// first chunk is on the critical path, so 20s is far past any healthy synthesis.
const OPENAI_TTS_TIMEOUT_MS = 20_000;
// Once the headers land the body used to stream with NO deadline at all: a
// half-open upstream socket held the edge invocation (and the caller's voice
// turn) open until the platform killed it, with the reservation already kept.
// 30s is ~5x the longest healthy full synthesis of a 4096-char input.
const OPENAI_TTS_STREAM_DEADLINE_MS = 30_000;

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

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });

  try {
    const apiKey = Deno.env.get('OPENAI_API_KEY');
    if (!apiKey) return jsonErr('OPENAI_API_KEY not configured on server', 500, req);

    if (req.method !== 'POST') return jsonErr('Method not allowed', 405, req);

    const body = await parseJsonBody(req, ttsStreamBody);

    let authCtx;
    if (body.voice_call === true) {
      authCtx = await requireSolonVoiceAccess(req);
    } else {
      // Read-aloud (Atlas) — Pro-only. Client sends voice_call from
      // lib/voice/tts.ts; Solon call turns set voice_call:true.
      authCtx = await requireProUser(req);
    }

    const text = body.text.slice(0, MAX_INPUT_CHARS);
    const usageDelta = { ttsChars: text.length };
    await reserveVoiceUsage(authCtx.serviceClient, authCtx.user.id, usageDelta);
    let keepReservation = false;

    try {
    const clientVoice = typeof body.voice === 'string' && ALLOWED_VOICES.has(body.voice)
      ? body.voice
      : DEFAULT_VOICE;
    const clientModel = typeof body.model === 'string' && ALLOWED_MODELS.has(body.model)
      ? body.model
      : 'tts-1';
    // Object.hasOwn: a client sending 'constructor' must not walk the prototype.
    const characterTts = typeof body.character === 'string' && Object.hasOwn(CHARACTER_TTS, body.character)
      ? CHARACTER_TTS[body.character]
      : undefined;
    const character = characterTts ? body.character : 'solon';
    const model = characterTts?.model ?? clientModel;
    const voice = characterTts?.voice ?? clientVoice;

    const startedAt = Date.now();
    const telemetry = (ok: boolean, errorClass?: string, meta?: Record<string, unknown>) => {
      recordAiCall(authCtx.serviceClient, {
        userId: authCtx.user.id,
        action: 'tts',
        model,
        provider: 'openai',
        latencyMs: Date.now() - startedAt,
        ok,
        errorClass: ok ? null : (errorClass ?? 'other'),
        promptChars: text.length,
        meta: { voice, voice_call: body.voice_call === true, character, ...(meta ?? {}) },
      });
    };

    // ONE controller for the whole exchange — headers AND body. It is cleared
    // only when the pipe finishes, so a stalled stream is aborted rather than
    // left hanging (fetchWithTimeout cleared its timer the moment the headers
    // arrived, which is exactly the window that had no watchdog).
    const controller = new AbortController();
    let streamSettled = false;
    const headersTimer = setTimeout(() => controller.abort(), OPENAI_TTS_TIMEOUT_MS);
    const streamTimer = setTimeout(() => {
      if (!streamSettled) {
        console.error('[tts-stream] upstream body exceeded the stream deadline — aborting');
        controller.abort();
      }
    }, OPENAI_TTS_STREAM_DEADLINE_MS);
    const clearWatchdogs = () => {
      streamSettled = true;
      clearTimeout(headersTimer);
      clearTimeout(streamTimer);
    };

    let openAi: Response;
    try {
      openAi = await fetch('https://api.openai.com/v1/audio/speech', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          voice,
          input: text,
          response_format: 'mp3',
          stream: true,
          ...(characterTts ? { instructions: characterTts.instructions } : {}),
        }),
        signal: controller.signal,
      });
      clearTimeout(headersTimer);
    } catch (e) {
      clearWatchdogs();
      const err = (e as { name?: string })?.name === 'AbortError'
        ? new TimeoutError('openai tts', OPENAI_TTS_TIMEOUT_MS)
        : e;
      // Includes TimeoutError. The reservation is released by the finally block
      // below (keepReservation is still false), so a hung provider never bills.
      console.error('[tts-stream] OpenAI fetch failed:', err instanceof Error ? err.message : String(err));
      telemetry(false, classifyAiError(err));
      return jsonErr('TTS provider unavailable', 502, req);
    }

    if (!openAi.ok || !openAi.body) {
      clearWatchdogs();
      const errBody = await openAi.text();
      console.error('[tts-stream] OpenAI error:', openAi.status, errBody);
      telemetry(false, openAi.status === 429 ? 'rate_limit' : 'provider', { status: openAi.status });
      return jsonErr(errBody || `OpenAI error ${openAi.status}`, 502, req);
    }

    // Headers are in; the body streams to the client from here. Record the
    // time-to-first-byte, which is what the call actually waits on.
    telemetry(true);
    keepReservation = true;

    // The reservation is kept on the optimistic assumption that audio follows.
    // If the upstream dies before a SINGLE byte reaches the client, the user
    // heard nothing and must not be billed for it — the outer finally has
    // already run by then, so the refund happens here.
    const reader = openAi.body.getReader();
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
