// Shared helpers for the four solon-bench-* edge functions.
// Bench measures latency + rough USD cost for: OpenAI, Gemini, Groq, ElevenLabs.

import { personaCore, personaIdentity } from './personaCore.ts';
import { SOLON_RESPONSE_STYLE } from './conversationStyle.ts';

// The bench measures latency/cost on the SAME persona the product ships, so it
// imports the shared core rather than carrying a fourth hand-written copy of
// Solon (the old inline prompt had drifted so far it contradicted itself: it
// claimed no access to the user's numbers while also telling the model to be
// specific about them).
export const SOLON_SYSTEM_PROMPT = `${personaIdentity('solon')}

${personaCore({ persona: 'solon', spoken: true })}

BENCH NOTE: this is a latency/cost benchmark run — NO financial context is injected, so you genuinely do not have the user's balance, income, goals or transactions. If a number is needed to answer, say so and ask for it; never invent one.${SOLON_RESPONSE_STYLE}`;

const ALLOWED_ORIGINS = [
    'https://stashai.co.uk',
    'https://www.stashai.co.uk',
    'http://localhost:8081',
    'http://localhost:19006',
];

export function getBenchCorsHeaders(req?: Request): Record<string, string> {
    const origin = req?.headers.get('Origin') ?? '';
    const allowed = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
    return {
        'Access-Control-Allow-Origin': allowed,
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    };
}

export function benchJson(body: unknown, status = 200, req?: Request): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { ...getBenchCorsHeaders(req), 'Content-Type': 'application/json' },
    });
}

export function base64ToBytes(b64: string): Uint8Array {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
}

// Chunked encode — String.fromCharCode(...) blows the call stack on large buffers.
export function bytesToBase64(bytes: Uint8Array): string {
    const CHUNK = 0x8000;
    let bin = '';
    for (let i = 0; i < bytes.length; i += CHUNK) {
        bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
    }
    return btoa(bin);
}

// Wrap raw 16-bit mono PCM in a minimal WAV header so expo-av can play it back.
// Gemini TTS returns raw PCM at 24kHz; this is the cheapest way to make it playable.
export function wrapPcmAsWav(pcm: Uint8Array, sampleRate = 24000): Uint8Array {
    const numChannels = 1;
    const bitsPerSample = 16;
    const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
    const blockAlign = (numChannels * bitsPerSample) / 8;
    const dataSize = pcm.length;
    const buf = new ArrayBuffer(44 + dataSize);
    const v = new DataView(buf);
    // "RIFF"
    v.setUint8(0, 0x52); v.setUint8(1, 0x49); v.setUint8(2, 0x46); v.setUint8(3, 0x46);
    v.setUint32(4, 36 + dataSize, true);
    // "WAVE"
    v.setUint8(8, 0x57); v.setUint8(9, 0x41); v.setUint8(10, 0x56); v.setUint8(11, 0x45);
    // "fmt "
    v.setUint8(12, 0x66); v.setUint8(13, 0x6d); v.setUint8(14, 0x74); v.setUint8(15, 0x20);
    v.setUint32(16, 16, true);
    v.setUint16(20, 1, true);              // PCM
    v.setUint16(22, numChannels, true);
    v.setUint32(24, sampleRate, true);
    v.setUint32(28, byteRate, true);
    v.setUint16(32, blockAlign, true);
    v.setUint16(34, bitsPerSample, true);
    // "data"
    v.setUint8(36, 0x64); v.setUint8(37, 0x61); v.setUint8(38, 0x74); v.setUint8(39, 0x61);
    v.setUint32(40, dataSize, true);
    const out = new Uint8Array(buf);
    out.set(pcm, 44);
    return out;
}

export interface BenchResult {
    audio_base64: string;
    audio_mime: string;
    transcript_in: string;
    transcript_out: string;
    ms_stt: number;
    ms_llm: number;
    ms_tts: number;
    ms_total: number;
    cost_usd: number;
    model_chain: string;
    input_audio_sec?: number;
    input_tokens?: number;
    output_tokens?: number;
}
