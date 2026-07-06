// supabase/functions/solon-bench-elevenlabs/index.ts
// Bench pipeline: Scribe v1 (ElevenLabs) → gemini-2.5-flash (brain) → Eleven Turbo v2.5 TTS
// ElevenLabs has no LLM of its own — we pair their best STT + TTS with Gemini Flash so the
// "voice stack" is end-to-end ElevenLabs while the brain stays identical to the Gemini bench.
//
// Required env: ELEVENLABS_API_KEY, GEMINI_API_KEY

import { AuthError, authErrorResponse, requireBenchAdmin } from '../_shared/auth.ts';
import {
    SOLON_SYSTEM_PROMPT,
    base64ToBytes,
    benchJson,
    bytesToBase64,
    getBenchCorsHeaders,
    type BenchResult,
} from '../_shared/benchHelpers.ts';

const ELEVEN_API_BASE = 'https://api.elevenlabs.io/v1';
const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

// Public prices (2026-05).
const PRICE_SCRIBE_PER_HOUR = 0.40;                                   // $0.40/hr
const PRICE_FLASH_TEXT_IN_PER_TOKEN = 0.30 / 1_000_000;               // $0.30/M
const PRICE_FLASH_TEXT_OUT_PER_TOKEN = 2.50 / 1_000_000;              // $2.50/M
const PRICE_ELEVEN_TURBO_PER_CHAR = 0.50 / 1_000;                     // $0.50/1k chars (Turbo v2.5)

// Default voice — "Brian", a calm UK male. Override with ELEVENLABS_VOICE_ID env var.
const DEFAULT_VOICE_ID = 'nPczCjzI2devNBz1zQrb';

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: getBenchCorsHeaders(req) });

    try {
        await requireBenchAdmin(req); // dev bench: admin allowlist only (denial-of-wallet guard)

        const elevenKey = Deno.env.get('ELEVENLABS_API_KEY');
        const geminiKey = Deno.env.get('GEMINI_API_KEY');
        if (!elevenKey) return benchJson({ error: 'ELEVENLABS_API_KEY not configured' }, 500, req);
        if (!geminiKey) return benchJson({ error: 'GEMINI_API_KEY not configured' }, 500, req);

        const voiceId = Deno.env.get('ELEVENLABS_VOICE_ID') || DEFAULT_VOICE_ID;

        const { audio_base64, mime_type = 'audio/m4a' } = await req.json();
        if (!audio_base64) return benchJson({ error: 'Missing audio_base64' }, 400, req);

        const audioBytes = base64ToBytes(audio_base64);
        const t0 = performance.now();

        // 1) Scribe v1 STT.
        const sttForm = new FormData();
        sttForm.append('file', new Blob([audioBytes], { type: mime_type }), 'input.m4a');
        sttForm.append('model_id', 'scribe_v1');
        const sttRes = await fetch(`${ELEVEN_API_BASE}/speech-to-text`, {
            method: 'POST',
            headers: { 'xi-api-key': elevenKey },
            body: sttForm,
        });
        if (!sttRes.ok) {
            const body = await sttRes.text();
            return benchJson({ error: `scribe: ${sttRes.status} ${body}` }, 502, req);
        }
        const sttData = await sttRes.json() as {
            text?: string;
            words?: { start?: number; end?: number }[];
        };
        const transcript_in = (sttData.text ?? '').trim();
        const lastWordEnd = sttData.words?.length
            ? Number(sttData.words[sttData.words.length - 1].end ?? 0)
            : 0;
        const audioDurationSec = lastWordEnd > 0 ? lastWordEnd : 0;
        const t1 = performance.now();

        // 2) Gemini 2.5 Flash (text in → text out). Same model the Gemini bench uses for the brain
        //    so latency/cost differences here come from the audio pipeline, not the LLM.
        const llmRes = await fetch(
            `${GEMINI_API_BASE}/gemini-2.5-flash:generateContent?key=${geminiKey}`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    systemInstruction: { parts: [{ text: SOLON_SYSTEM_PROMPT }] },
                    contents: [{ role: 'user', parts: [{ text: transcript_in || '(empty audio)' }] }],
                    generationConfig: { temperature: 0.5, maxOutputTokens: 200 },
                }),
            },
        );
        if (!llmRes.ok) {
            const body = await llmRes.text();
            return benchJson({ error: `gemini-flash: ${llmRes.status} ${body}` }, 502, req);
        }
        const llmData = await llmRes.json() as {
            candidates?: { content: { parts: { text?: string }[] } }[];
            usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
        };
        const transcript_out = (llmData.candidates?.[0]?.content?.parts?.[0]?.text ?? '').trim();
        const llmInTokens = llmData.usageMetadata?.promptTokenCount ?? 0;
        const llmOutTokens = llmData.usageMetadata?.candidatesTokenCount ?? 0;
        const t2 = performance.now();

        // 3) Eleven Turbo v2.5 TTS — mp3_44100_128.
        const ttsRes = await fetch(
            `${ELEVEN_API_BASE}/text-to-speech/${voiceId}?output_format=mp3_44100_128`,
            {
                method: 'POST',
                headers: {
                    'xi-api-key': elevenKey,
                    'Content-Type': 'application/json',
                    Accept: 'audio/mpeg',
                },
                body: JSON.stringify({
                    text: transcript_out || '...',
                    model_id: 'eleven_turbo_v2_5',
                }),
            },
        );
        if (!ttsRes.ok) {
            const body = await ttsRes.text();
            return benchJson({ error: `eleven-tts: ${ttsRes.status} ${body}` }, 502, req);
        }
        const audioOut = new Uint8Array(await ttsRes.arrayBuffer());
        const t3 = performance.now();

        const costSTT = (audioDurationSec / 3600) * PRICE_SCRIBE_PER_HOUR;
        const costLLM =
            llmInTokens * PRICE_FLASH_TEXT_IN_PER_TOKEN +
            llmOutTokens * PRICE_FLASH_TEXT_OUT_PER_TOKEN;
        const costTTS = transcript_out.length * PRICE_ELEVEN_TURBO_PER_CHAR;

        const result: BenchResult = {
            audio_base64: bytesToBase64(audioOut),
            audio_mime: 'audio/mpeg',
            transcript_in,
            transcript_out,
            ms_stt: Math.round(t1 - t0),
            ms_llm: Math.round(t2 - t1),
            ms_tts: Math.round(t3 - t2),
            ms_total: Math.round(t3 - t0),
            cost_usd: Number((costSTT + costLLM + costTTS).toFixed(6)),
            model_chain: 'scribe_v1 → gemini-2.5-flash → eleven_turbo_v2_5',
            input_audio_sec: Number(audioDurationSec.toFixed(2)),
            input_tokens: llmInTokens,
            output_tokens: llmOutTokens,
        };
        return benchJson(result, 200, req);
    } catch (e: any) {
        if (e instanceof AuthError) return authErrorResponse(e, getBenchCorsHeaders(req));
        console.error('solon-bench-elevenlabs error:', e?.message ?? e);
        return benchJson({ error: e?.message ?? 'Internal server error' }, 500, req);
    }
});
