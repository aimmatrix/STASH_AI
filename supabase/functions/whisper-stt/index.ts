// supabase/functions/whisper-stt/index.ts
// Pro-only Whisper STT proxy — OpenAI key stays server-side.

import { AuthError, authErrorResponse, requireProUser, requireSolonVoiceAccess } from '../_shared/auth.ts';
import { assertVoiceUsageAllowed, recordVoiceUsage } from '../_shared/voiceUsage.ts';
import { parseJsonBody, whisperSttBody } from '../_shared/validation.ts';

const ALLOWED_ORIGINS = [
  'https://stashai.app',
  'https://www.stashai.app',
  'http://localhost:8081',
  'http://localhost:19006',
];

const MAX_AUDIO_BYTES = 24 * 1024 * 1024; // under OpenAI 25MB cap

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
    // Groq whisper-large-v3-turbo is substantially faster than OpenAI whisper-1
    // for the same audio (the STT leg sits on the voice call's critical path).
    // Groq is primary when its key is present; OpenAI stays as the fallback, so
    // a Groq outage degrades to today's exact behavior instead of failing.
    const groqKey = Deno.env.get('GROQ_API_KEY');
    if (!apiKey && !groqKey) return json({ error: 'No STT API key configured on server' }, 500, req);

    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405, req);

    const body = await parseJsonBody(req, whisperSttBody);

    let authCtx;
    if (body.voice_call === true) {
      authCtx = await requireSolonVoiceAccess(req);
    } else {
      // Push-to-talk dictation (Atlas) — Pro-only. Client sends voice_call from
      // lib/voice/whisper.ts; Solon call turns set voice_call:true.
      authCtx = await requireProUser(req);
    }

    const b64 = body.audio_base64;
    const durationMs = body.duration_ms;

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

    const buildForm = (model: string) => {
      const fd = new FormData();
      fd.append('file', new Blob([bytes], { type: mime }), 'clip.m4a');
      fd.append('model', model);
      return fd;
    };

    // FormData bodies are single-use — rebuild per attempt.
    let tr: Response | null = null;
    let provider = '';
    if (groqKey) {
      provider = 'groq';
      try {
        tr = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
          method: 'POST',
          headers: { Authorization: `Bearer ${groqKey}` },
          body: buildForm('whisper-large-v3-turbo'),
        });
      } catch (e) {
        console.error('[whisper-stt] Groq fetch failed, falling back to OpenAI:', e instanceof Error ? e.message : String(e));
        tr = null;
      }
      if (tr && !tr.ok) {
        console.error('[whisper-stt] Groq error, falling back to OpenAI:', tr.status, (await tr.text()).slice(0, 300));
        tr = null;
      }
    }
    if (!tr) {
      if (!apiKey) return json({ error: 'STT unavailable (Groq failed, no OpenAI fallback key)' }, 502, req);
      provider = 'openai';
      tr = await fetch('https://api.openai.com/v1/audio/transcriptions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}` },
        body: buildForm('whisper-1'),
      });
    }

    const trText = await tr.text();
    if (!tr.ok) {
      console.error(`[whisper-stt] ${provider} error:`, tr.status, trText);
      return json({ error: trText || `STT error ${tr.status}` }, 502, req);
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
