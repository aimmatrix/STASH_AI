// supabase/functions/whisper-stt/index.ts
// Pro-only Whisper STT proxy — OpenAI key stays server-side.

import { AuthError, authErrorResponse, requireProUser, requireSolonVoiceAccess } from '../_shared/auth.ts';
import { releaseVoiceUsage, reserveVoiceUsage } from '../_shared/voiceUsage.ts';
import { minimumPlausibleAudioDurationMs, parseJsonBody, whisperSttBody } from '../_shared/validation.ts';

const ALLOWED_ORIGINS = [
  'https://stashai.co.uk',
  'https://www.stashai.co.uk',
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
    const buildForm = (model: string) => {
      const fd = new FormData();
      fd.append('file', new Blob([bytes], { type: mime }), 'clip.m4a');
      fd.append('model', model);
      fd.append('response_format', 'verbose_json');
      fd.append('temperature', '0');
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
      const segments = Array.isArray(parsed.segments) ? parsed.segments : [];
      let weight = 0;
      let nspSum = 0;
      let logprobSum = 0;
      let nspCount = 0;
      let logprobCount = 0;
      for (const seg of segments) {
        const span = typeof seg.start === 'number' && typeof seg.end === 'number'
          ? Math.max(0, seg.end - seg.start)
          : 0;
        // A zero-length (or unreported) span still carries evidence — weight it
        // minimally rather than discarding the segment entirely.
        const w = span > 0 ? span : 0.01;
        if (typeof seg.no_speech_prob === 'number') {
          nspSum += seg.no_speech_prob * w;
          nspCount += 1;
          weight += w;
        }
        if (typeof seg.avg_logprob === 'number') {
          logprobSum += seg.avg_logprob * w;
          logprobCount += 1;
        }
      }
      if (nspCount > 0 && weight > 0) noSpeechProb = nspSum / weight;
      if (logprobCount > 0 && weight > 0) avgLogprob = logprobSum / weight;
    } catch {
      // Not JSON (a provider ignoring response_format returns raw text) — the
      // transcript still works, just without the confidence signals.
      text = trText.trim();
    }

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
