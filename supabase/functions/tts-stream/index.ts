// supabase/functions/tts-stream/index.ts
// Pro-only OpenAI TTS proxy — streams MP3 chunks from OpenAI to the client.

import { AuthError, authErrorResponse, requireProOrActiveSolonCall, requireSolonVoiceAccess } from '../_shared/auth.ts';
import { assertVoiceUsageAllowed, recordVoiceUsage } from '../_shared/voiceUsage.ts';

const ALLOWED_ORIGINS = [
  'https://stashai.app',
  'https://www.stashai.app',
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

    const body = (await req.json()) as {
      text?: string;
      voice?: string;
      model?: string;
      voice_call?: boolean;
    };

    let authCtx;
    if (body.voice_call === true) {
      authCtx = await requireSolonVoiceAccess(req);
    } else {
      // Neither read-aloud nor the Solon call currently set voice_call:true
      // (see requireProOrActiveSolonCall's doc comment), so this is the path
      // every real request takes today. Falls back to the free Solon call
      // grant instead of hard-requiring Pro.
      authCtx = await requireProOrActiveSolonCall(req);
    }

    const rawText = typeof body.text === 'string' ? body.text.trim() : '';
    if (!rawText) return jsonErr('Missing text', 400, req);

    const text = rawText.slice(0, MAX_INPUT_CHARS);
    await assertVoiceUsageAllowed(authCtx.serviceClient, authCtx.user.id, { ttsChars: text.length });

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

    await recordVoiceUsage(authCtx.serviceClient, authCtx.user.id, { ttsChars: text.length });

    return new Response(openAi.body, {
      status: 200,
      headers: {
        ...getCorsHeaders(req),
        'Content-Type': 'audio/mpeg',
        'Cache-Control': 'no-store',
      },
    });
  } catch (e: unknown) {
    if (e instanceof AuthError) {
      return authErrorResponse(e, getCorsHeaders(req));
    }
    console.error('[tts-stream]', e);
    return jsonErr((e as Error).message ?? 'Internal error', 500, req);
  }
});
