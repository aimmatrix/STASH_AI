// supabase/functions/tts-stream/index.ts
// Pro-only OpenAI TTS proxy — streams MP3 chunks from OpenAI to the client.

import { AuthError, authErrorResponse, requireProUser, requireSolonVoiceAccess } from '../_shared/auth.ts';
import { releaseVoiceUsage, reserveVoiceUsage } from '../_shared/voiceUsage.ts';
import { parseJsonBody, ttsStreamBody } from '../_shared/validation.ts';

const ALLOWED_ORIGINS = [
  'https://stashai.co.uk',
  'https://www.stashai.co.uk',
  'http://localhost:8081',
  'http://localhost:19006',
];

const ALLOWED_VOICES = new Set(['alloy', 'echo', 'fable', 'onyx', 'nova', 'shimmer']);
const ALLOWED_MODELS = new Set(['tts-1', 'tts-1-hd']);
const MAX_INPUT_CHARS = 4096;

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
    const voice = typeof body.voice === 'string' && ALLOWED_VOICES.has(body.voice)
      ? body.voice
      : 'alloy';
    const model = typeof body.model === 'string' && ALLOWED_MODELS.has(body.model)
      ? body.model
      : 'tts-1';

    const openAi = await fetch('https://api.openai.com/v1/audio/speech', {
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
      }),
    });

    if (!openAi.ok || !openAi.body) {
      const errBody = await openAi.text();
      console.error('[tts-stream] OpenAI error:', openAi.status, errBody);
      return jsonErr(errBody || `OpenAI error ${openAi.status}`, 502, req);
    }

    keepReservation = true;
    return new Response(openAi.body, {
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
