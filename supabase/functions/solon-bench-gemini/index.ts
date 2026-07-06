// supabase/functions/solon-bench-gemini/index.ts
// Bench pipeline: gemini-2.5-flash (audio in → JSON transcript+reply)
//                 → gemini-2.5-flash-preview-tts (text → PCM audio, wrapped in WAV)
// Returns audio + transcripts + per-stage latency + rough USD cost.
//
// Required env: GEMINI_API_KEY (already configured for gemini-proxy)

import { AuthError, authErrorResponse, requireBenchAdmin } from '../_shared/auth.ts';
import {
    SOLON_SYSTEM_PROMPT,
    benchJson,
    bytesToBase64,
    getBenchCorsHeaders,
    wrapPcmAsWav,
    type BenchResult,
} from '../_shared/benchHelpers.ts';

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

// Public prices (2026-05). Treat as ballpark — TTS is preview-tier.
// Gemini 2.5 Flash bills audio input at ~32 tokens per second of audio.
const PRICE_FLASH_AUDIO_IN_PER_TOKEN = 1.00 / 1_000_000;     // $1.00/M audio tokens
const PRICE_FLASH_TEXT_IN_PER_TOKEN = 0.30 / 1_000_000;      // $0.30/M text tokens
const PRICE_FLASH_TEXT_OUT_PER_TOKEN = 2.50 / 1_000_000;     // $2.50/M text tokens
const PRICE_FLASH_TTS_IN_PER_TOKEN = 0.50 / 1_000_000;       // $0.50/M (rough)
const PRICE_FLASH_TTS_OUT_PER_TOKEN = 10.00 / 1_000_000;     // $10/M audio tokens

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: getBenchCorsHeaders(req) });

    try {
        await requireBenchAdmin(req); // dev bench: admin allowlist only (denial-of-wallet guard)

        const apiKey = Deno.env.get('GEMINI_API_KEY');
        if (!apiKey) return benchJson({ error: 'GEMINI_API_KEY not configured' }, 500, req);

        const { audio_base64, mime_type = 'audio/mp4' } = await req.json();
        if (!audio_base64) return benchJson({ error: 'Missing audio_base64' }, 400, req);

        const t0 = performance.now();

        // 1) Gemini 2.5 Flash — audio in, JSON {transcript, reply} out
        const llmRes = await fetch(
            `${GEMINI_API_BASE}/gemini-2.5-flash:generateContent?key=${apiKey}`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    systemInstruction: {
                        parts: [{
                            text: `${SOLON_SYSTEM_PROMPT}\n\nFirst transcribe what the user just said, then respond. Return ONLY valid JSON: {"transcript": "<their words>", "reply": "<your response>"}. No markdown, no code fences.`,
                        }],
                    },
                    contents: [{
                        role: 'user',
                        parts: [{ inlineData: { mimeType: mime_type, data: audio_base64 } }],
                    }],
                    generationConfig: {
                        temperature: 0.5,
                        maxOutputTokens: 400,
                        responseMimeType: 'application/json',
                    },
                }),
            },
        );
        if (!llmRes.ok) {
            const body = await llmRes.text();
            return benchJson({ error: `gemini-flash: ${llmRes.status} ${body}` }, 502, req);
        }
        const llmData = await llmRes.json() as {
            candidates?: { content: { parts: { text?: string }[] } }[];
            usageMetadata?: {
                promptTokenCount?: number;
                candidatesTokenCount?: number;
                promptTokensDetails?: { modality: string; tokenCount: number }[];
            };
        };

        const rawText = llmData.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
        let transcript_in = '';
        let transcript_out = '';
        try {
            const cleaned = rawText.replace(/```json?\s*/g, '').replace(/```/g, '').trim();
            const parsed = JSON.parse(cleaned) as { transcript?: string; reply?: string };
            transcript_in = String(parsed.transcript ?? '').trim();
            transcript_out = String(parsed.reply ?? '').trim();
        } catch {
            transcript_out = rawText.trim();
        }
        const t1 = performance.now();

        // Audio-vs-text input tokens — useful for honest pricing.
        const promptDetails = llmData.usageMetadata?.promptTokensDetails ?? [];
        const audioInTokens = promptDetails.find(d => d.modality === 'AUDIO')?.tokenCount ?? 0;
        const textInTokens = (llmData.usageMetadata?.promptTokenCount ?? 0) - audioInTokens;
        const outTokens = llmData.usageMetadata?.candidatesTokenCount ?? 0;

        // 2) Gemini 2.5 Flash TTS — text in, PCM-24kHz out, wrap as WAV.
        const ttsRes = await fetch(
            `${GEMINI_API_BASE}/gemini-2.5-flash-preview-tts:generateContent?key=${apiKey}`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contents: [{
                        role: 'user',
                        parts: [{ text: transcript_out || '...' }],
                    }],
                    generationConfig: {
                        responseModalities: ['AUDIO'],
                        speechConfig: {
                            voiceConfig: {
                                prebuiltVoiceConfig: { voiceName: 'Kore' },
                            },
                        },
                    },
                }),
            },
        );
        if (!ttsRes.ok) {
            const body = await ttsRes.text();
            return benchJson({ error: `gemini-tts: ${ttsRes.status} ${body}` }, 502, req);
        }
        const ttsData = await ttsRes.json() as {
            candidates?: {
                content: { parts: { inlineData?: { mimeType: string; data: string } }[] };
            }[];
            usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
        };

        const inlinePcm = ttsData.candidates?.[0]?.content?.parts?.find(p => p.inlineData)?.inlineData;
        if (!inlinePcm?.data) {
            return benchJson({ error: 'gemini-tts: no audio in response' }, 502, req);
        }

        // PCM_S16LE_24000Hz by default. Mime is like "audio/L16;codec=pcm;rate=24000".
        const sampleRateMatch = inlinePcm.mimeType.match(/rate=(\d+)/);
        const sampleRate = sampleRateMatch ? parseInt(sampleRateMatch[1], 10) : 24000;
        const pcm = Uint8Array.from(atob(inlinePcm.data), c => c.charCodeAt(0));
        const wav = wrapPcmAsWav(pcm, sampleRate);
        const t2 = performance.now();

        const costLLM =
            audioInTokens * PRICE_FLASH_AUDIO_IN_PER_TOKEN +
            textInTokens * PRICE_FLASH_TEXT_IN_PER_TOKEN +
            outTokens * PRICE_FLASH_TEXT_OUT_PER_TOKEN;
        const ttsInTokens = ttsData.usageMetadata?.promptTokenCount ?? 0;
        const ttsOutTokens = ttsData.usageMetadata?.candidatesTokenCount ?? 0;
        const costTTS =
            ttsInTokens * PRICE_FLASH_TTS_IN_PER_TOKEN +
            ttsOutTokens * PRICE_FLASH_TTS_OUT_PER_TOKEN;

        const result: BenchResult = {
            audio_base64: bytesToBase64(wav),
            audio_mime: 'audio/wav',
            transcript_in,
            transcript_out,
            // Gemini fuses STT into the LLM call — bench reports the combined latency under ms_llm,
            // and ms_stt = 0 so the UI can stack the bars meaningfully.
            ms_stt: 0,
            ms_llm: Math.round(t1 - t0),
            ms_tts: Math.round(t2 - t1),
            ms_total: Math.round(t2 - t0),
            cost_usd: Number((costLLM + costTTS).toFixed(6)),
            model_chain: 'gemini-2.5-flash (audio→json) → gemini-2.5-flash-preview-tts',
            input_audio_sec: audioInTokens > 0 ? Number((audioInTokens / 32).toFixed(2)) : undefined,
            input_tokens: llmData.usageMetadata?.promptTokenCount ?? 0,
            output_tokens: outTokens,
        };
        return benchJson(result, 200, req);
    } catch (e: any) {
        if (e instanceof AuthError) return authErrorResponse(e, getBenchCorsHeaders(req));
        console.error('solon-bench-gemini error:', e?.message ?? e);
        return benchJson({ error: e?.message ?? 'Internal server error' }, 500, req);
    }
});
