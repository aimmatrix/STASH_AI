// supabase/functions/solon-bench-groq/index.ts
// Bench pipeline: whisper-large-v3-turbo → llama-3.3-70b-versatile → OpenAI tts-1
// Groq decommissioned playai-tts and has no TTS replacement — we pair their fast STT+LLM
// with the cheapest cross-provider TTS so the pipeline still produces audio for fair compare.
//
// Required env: GROQ_API_KEY, OPENAI_API_KEY (for TTS only)

import { AuthError, authErrorResponse, requireBenchAdmin } from '../_shared/auth.ts';
import {
    SOLON_SYSTEM_PROMPT,
    base64ToBytes,
    benchJson,
    bytesToBase64,
    getBenchCorsHeaders,
    type BenchResult,
} from '../_shared/benchHelpers.ts';

const GROQ_API_BASE = 'https://api.groq.com/openai/v1';

// Public prices (2026-05).
const PRICE_WHISPER_TURBO_PER_HOUR = 0.04;                            // $0.04/hr
const PRICE_LLAMA_33_70B_IN_PER_TOKEN = 0.59 / 1_000_000;             // $0.59/M
const PRICE_LLAMA_33_70B_OUT_PER_TOKEN = 0.79 / 1_000_000;            // $0.79/M
const PRICE_OPENAI_TTS1_PER_CHAR = 15 / 1_000_000;                    // $15/M chars (cross-provider speaker)

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: getBenchCorsHeaders(req) });

    try {
        await requireBenchAdmin(req); // dev bench: admin allowlist only (denial-of-wallet guard)

        const apiKey = Deno.env.get('GROQ_API_KEY');
        const openaiKey = Deno.env.get('OPENAI_API_KEY');
        if (!apiKey) return benchJson({ error: 'GROQ_API_KEY not configured' }, 500, req);
        if (!openaiKey) return benchJson({ error: 'OPENAI_API_KEY not configured (used for TTS)' }, 500, req);

        const { audio_base64, mime_type = 'audio/m4a' } = await req.json();
        if (!audio_base64) return benchJson({ error: 'Missing audio_base64' }, 400, req);

        const audioBytes = base64ToBytes(audio_base64);
        const t0 = performance.now();

        // 1) Whisper-large-v3-turbo STT (Groq's OpenAI-compatible endpoint).
        const sttForm = new FormData();
        sttForm.append('file', new Blob([audioBytes], { type: mime_type }), 'input.m4a');
        sttForm.append('model', 'whisper-large-v3-turbo');
        sttForm.append('response_format', 'verbose_json');
        const sttRes = await fetch(`${GROQ_API_BASE}/audio/transcriptions`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${apiKey}` },
            body: sttForm,
        });
        if (!sttRes.ok) {
            const body = await sttRes.text();
            return benchJson({ error: `groq-whisper: ${sttRes.status} ${body}` }, 502, req);
        }
        const sttData = await sttRes.json() as { text: string; duration?: number };
        const transcript_in = (sttData.text ?? '').trim();
        const audioDurationSec = Number(sttData.duration ?? 0);
        const t1 = performance.now();

        // 2) Llama 3.3 70B Versatile.
        const llmRes = await fetch(`${GROQ_API_BASE}/chat/completions`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
                model: 'llama-3.3-70b-versatile',
                messages: [
                    { role: 'system', content: SOLON_SYSTEM_PROMPT },
                    { role: 'user', content: transcript_in || '(empty audio)' },
                ],
                temperature: 0.75,
                max_tokens: 500,
            }),
        });
        if (!llmRes.ok) {
            const body = await llmRes.text();
            return benchJson({ error: `groq-llama: ${llmRes.status} ${body}` }, 502, req);
        }
        const llmData = await llmRes.json() as {
            choices: { message: { content: string } }[];
            usage: { prompt_tokens: number; completion_tokens: number };
        };
        const transcript_out = (llmData.choices[0]?.message?.content ?? '').trim();
        const t2 = performance.now();

        // 3) OpenAI TTS-1 (Groq decommissioned PlayAI; cheapest cross-provider speaker).
        const ttsRes = await fetch('https://api.openai.com/v1/audio/speech', {
            method: 'POST',
            headers: { Authorization: `Bearer ${openaiKey}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
                model: 'tts-1',
                voice: 'alloy',
                input: transcript_out || '...',
                response_format: 'mp3',
            }),
        });
        if (!ttsRes.ok) {
            const body = await ttsRes.text();
            return benchJson({ error: `groq-tts (openai tts-1 fallback): ${ttsRes.status} ${body}` }, 502, req);
        }
        const audioOut = new Uint8Array(await ttsRes.arrayBuffer());
        const t3 = performance.now();

        const costSTT = (audioDurationSec / 3600) * PRICE_WHISPER_TURBO_PER_HOUR;
        const costLLM =
            llmData.usage.prompt_tokens * PRICE_LLAMA_33_70B_IN_PER_TOKEN +
            llmData.usage.completion_tokens * PRICE_LLAMA_33_70B_OUT_PER_TOKEN;
        const costTTS = transcript_out.length * PRICE_OPENAI_TTS1_PER_CHAR;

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
            model_chain: 'whisper-large-v3-turbo → llama-3.3-70b → tts-1 (openai)',
            input_audio_sec: Number(audioDurationSec.toFixed(2)),
            input_tokens: llmData.usage.prompt_tokens,
            output_tokens: llmData.usage.completion_tokens,
        };
        return benchJson(result, 200, req);
    } catch (e: any) {
        if (e instanceof AuthError) return authErrorResponse(e, getBenchCorsHeaders(req));
        console.error('solon-bench-groq error:', e?.message ?? e);
        return benchJson({ error: e?.message ?? 'Internal server error' }, 500, req);
    }
});
