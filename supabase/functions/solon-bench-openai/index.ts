// supabase/functions/solon-bench-openai/index.ts
// Bench pipeline: Whisper-1 STT → GPT-4o-mini → TTS-1 (alloy)
// Returns audio + transcripts + per-stage latency + rough USD cost.
//
// Required env: OPENAI_API_KEY

import { AuthError, authErrorResponse, requireBenchAdmin } from '../_shared/auth.ts';
import {
    SOLON_SYSTEM_PROMPT,
    base64ToBytes,
    benchJson,
    bytesToBase64,
    getBenchCorsHeaders,
    type BenchResult,
} from '../_shared/benchHelpers.ts';

// Public prices (2026-05). Keep in sync; bench reports rough USD only.
const PRICE_WHISPER_PER_SEC = 0.006 / 60;                  // $0.006/min
const PRICE_GPT4O_MINI_IN_PER_TOKEN = 0.15 / 1_000_000;    // $0.15/M
const PRICE_GPT4O_MINI_OUT_PER_TOKEN = 0.60 / 1_000_000;   // $0.60/M
const PRICE_TTS1_PER_CHAR = 15 / 1_000_000;                // $15/M chars

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: getBenchCorsHeaders(req) });

    try {
        await requireBenchAdmin(req); // dev bench: admin allowlist only (denial-of-wallet guard)

        const apiKey = Deno.env.get('OPENAI_API_KEY');
        if (!apiKey) return benchJson({ error: 'OPENAI_API_KEY not configured' }, 500, req);

        const { audio_base64, mime_type = 'audio/m4a' } = await req.json();
        if (!audio_base64) return benchJson({ error: 'Missing audio_base64' }, 400, req);

        const audioBytes = base64ToBytes(audio_base64);
        const t0 = performance.now();

        // 1) Whisper-1 STT
        const sttForm = new FormData();
        sttForm.append('file', new Blob([audioBytes], { type: mime_type }), 'input.m4a');
        sttForm.append('model', 'whisper-1');
        sttForm.append('response_format', 'verbose_json');
        const sttRes = await fetch('https://api.openai.com/v1/audio/transcriptions', {
            method: 'POST',
            headers: { Authorization: `Bearer ${apiKey}` },
            body: sttForm,
        });
        if (!sttRes.ok) {
            const body = await sttRes.text();
            return benchJson({ error: `whisper: ${sttRes.status} ${body}` }, 502, req);
        }
        const sttData = await sttRes.json() as { text: string; duration?: number };
        const transcript_in = (sttData.text ?? '').trim();
        const audioDurationSec = Number(sttData.duration ?? 0);
        const t1 = performance.now();

        // 2) GPT-4o-mini
        const llmRes = await fetch('https://api.openai.com/v1/chat/completions', {
            method: 'POST',
            headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
                model: 'gpt-4o-mini',
                messages: [
                    { role: 'system', content: SOLON_SYSTEM_PROMPT },
                    { role: 'user', content: transcript_in || '(empty audio)' },
                ],
                temperature: 0.5,
                max_tokens: 200,
            }),
        });
        if (!llmRes.ok) {
            const body = await llmRes.text();
            return benchJson({ error: `gpt-4o-mini: ${llmRes.status} ${body}` }, 502, req);
        }
        const llmData = await llmRes.json() as {
            choices: { message: { content: string } }[];
            usage: { prompt_tokens: number; completion_tokens: number };
        };
        const transcript_out = (llmData.choices[0]?.message?.content ?? '').trim();
        const t2 = performance.now();

        // 3) TTS-1
        const ttsRes = await fetch('https://api.openai.com/v1/audio/speech', {
            method: 'POST',
            headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
                model: 'tts-1',
                voice: 'alloy',
                input: transcript_out || '...',
                response_format: 'mp3',
            }),
        });
        if (!ttsRes.ok) {
            const body = await ttsRes.text();
            return benchJson({ error: `tts-1: ${ttsRes.status} ${body}` }, 502, req);
        }
        const audioOut = new Uint8Array(await ttsRes.arrayBuffer());
        const t3 = performance.now();

        const costSTT = audioDurationSec * PRICE_WHISPER_PER_SEC;
        const costLLM =
            llmData.usage.prompt_tokens * PRICE_GPT4O_MINI_IN_PER_TOKEN +
            llmData.usage.completion_tokens * PRICE_GPT4O_MINI_OUT_PER_TOKEN;
        const costTTS = transcript_out.length * PRICE_TTS1_PER_CHAR;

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
            model_chain: 'whisper-1 → gpt-4o-mini → tts-1',
            input_audio_sec: Number(audioDurationSec.toFixed(2)),
            input_tokens: llmData.usage.prompt_tokens,
            output_tokens: llmData.usage.completion_tokens,
        };
        return benchJson(result, 200, req);
    } catch (e: any) {
        if (e instanceof AuthError) return authErrorResponse(e, getBenchCorsHeaders(req));
        console.error('solon-bench-openai error:', e?.message ?? e);
        return benchJson({ error: e?.message ?? 'Internal server error' }, 500, req);
    }
});
