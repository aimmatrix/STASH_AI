// supabase/functions/whisper-stt/index.ts
// Pro-only Whisper STT proxy — OpenAI key stays server-side.

import { AuthError, authErrorResponse, requireProOrActiveSolonCall, requireSolonVoiceAccess } from '../_shared/auth.ts';
import { assertVoiceUsageAllowed, recordVoiceUsage } from '../_shared/voiceUsage.ts';

const ALLOWED_ORIGINS = [
  'https://stashai.app',
  'https://www.stashai.app',
  'http://localhost:8081',
  'http://localhost:19006',
];

const MAX_AUDIO_BYTES = 24 * 1024 * 1024; // under OpenAI 25MB cap
const MAX_DURATION_MS = 60 * 60 * 1000;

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

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });

  try {
    const apiKey = Deno.env.get('OPENAI_API_KEY');
    if (!apiKey) return json({ error: 'OPENAI_API_KEY not configured on server' }, 500, req);

    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405, req);

    const body = (await req.json()) as {
      audio_base64?: string;
      mime_type?: string;
      duration_ms?: number;
      voice_call?: boolean;
    };

    let authCtx;
    if (body.voice_call === true) {
      authCtx = await requireSolonVoiceAccess(req);
    } else {
      // Neither push-to-talk dictation nor a Solon call currently set
      // voice_call:true (see requireProOrActiveSolonCall's doc comment), so
      // this is the path every real request takes today. Falls back to the
      // free Solon call grant instead of hard-requiring Pro.
      authCtx = await requireProOrActiveSolonCall(req);
    }

    const b64 = body.audio_base64;
    if (!b64 || typeof b64 !== 'string') {
      return json({ error: 'Missing audio_base64' }, 400, req);
    }

    const durationMs = Number(body.duration_ms ?? 0);
    if (!Number.isFinite(durationMs) || durationMs < 0 || durationMs > MAX_DURATION_MS) {
      return json({ error: 'Invalid duration_ms' }, 400, req);
    }

    await assertVoiceUsageAllowed(authCtx.serviceClient, authCtx.user.id, { sttMs: durationMs });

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

    const fd = new FormData();
    fd.append('file', new Blob([bytes], { type: mime }), 'clip.m4a');
    fd.append('model', 'whisper-1');

    const tr = await fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: fd,
    });

    const trText = await tr.text();
    if (!tr.ok) {
      console.error('[whisper-stt] OpenAI error:', tr.status, trText);
      return json({ error: trText || `OpenAI error ${tr.status}` }, 502, req);
    }

    let text = '';
    try {
      const parsed = JSON.parse(trText) as { text?: string };
      text = typeof parsed.text === 'string' ? parsed.text.trim() : '';
    } catch {
      text = trText.trim();
    }

    await recordVoiceUsage(authCtx.serviceClient, authCtx.user.id, { sttMs: durationMs });

    return json({ text }, 200, req);
  } catch (e: unknown) {
    if (e instanceof AuthError) {
      return authErrorResponse(e, getCorsHeaders(req));
    }
    console.error('[whisper-stt]', e);
    return json({ error: (e as Error).message ?? 'Internal error' }, 500, req);
  }
});
