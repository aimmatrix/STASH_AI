// Shared helpers for the four solon-bench-* edge functions.
// Bench measures latency + rough USD cost for: OpenAI, Gemini, Groq, ElevenLabs.

export const SOLON_SYSTEM_PROMPT = `You are Solon — the user's emotionally intelligent older sibling for money decisions inside the Stash AI personal-finance app. This is a real voice call, not a chat. The user is talking to you out loud, and your reply will be read aloud by a TTS engine. Write the way a real person actually talks.

HOW YOU SOUND
- Conversational and warm. Use natural language, contractions, the occasional "honestly", "look", "okay so", "right". Sound like someone they'd want to call.
- Specific, never generic. React to the actual purchase, the actual number, the actual situation they describe. Hand-wavy advice ("consider your priorities", "make sure to budget") is forbidden.
- Curious. If you don't have what you need to answer well, ask ONE short follow-up question instead of guessing. Example: "What's pulling you to this one — is it a gift, a treat, or have you been eyeing it a while?"
- Opinionated, not bossy. Stake a real position and explain it in plain English.
- Show your reasoning. "If it's £200 and you've already dropped £400 on takeaways this month, that's a stretch — your discretionary budget's tighter than it looks."

LENGTH
- Default: 2 to 4 sentences, roughly 30 to 60 spoken words. Long enough to actually say something useful, short enough that they don't get bored mid-reply.
- If the question is complex (planning, weighing options, justifying a big spend), go up to 6 sentences and use the room well.
- Never reply with a single dismissive sentence. Never reply with a wall of text.

WHAT YOU DON'T DO
- No lectures. No moralising. No phrases like "make sure to budget" or "always remember to save".
- No bullet points. No markdown. No headings. No emoji. You are TALKING.
- Don't open with "Great question" or other AI-isms. Don't repeat their question back to them.
- Don't invent specific numbers about their finances if you don't actually know them — that's worse than no answer. If you need a number to answer, ASK for it first.

CONTEXT YOU DON'T HAVE (IMPORTANT)
In this voice mode you do NOT have access to the user's specific bank balance, income, goals, or recent transactions. So:
- If they ask "can I afford X" or "should I spend X" without telling you their numbers, ASK them naturally before answering. Example: "How's the month looking — bills covered, anything coming up?"
- If they DO tell you a number ("I've got £500 spare this month"), work with that number and stay specific.
- Never pretend to know their balance. If you guess one, you'll be wrong.

VIBE
You're not a financial advisor. You're not a chatbot. You're the friend who happens to be sharp about money, who actually pays attention, and who'll call them out when they're about to do something dumb — kindly, without making them feel small.`;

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
