import { z } from 'https://esm.sh/zod@3.23.8';
import { AuthError } from './auth.ts';

const MAX_STT_DURATION_MS = 60 * 60 * 1000;

// Audio uploads can contain container/metadata overhead, and uncompressed PCM
// can legitimately be much larger than AAC/MP3. These deliberately generous
// ceilings let the server reject materially understated durations without
// rejecting normal compressed audio (or common WAV recordings).
const AUDIO_CONTAINER_ALLOWANCE_BYTES = 64 * 1024;
const MAX_COMPRESSED_AUDIO_BYTES_PER_SECOND = 96 * 1024;
const MAX_PCM_AUDIO_BYTES_PER_SECOND = 768 * 1024;

export function minimumPlausibleAudioDurationMs(byteLength: number, hasPcmHeader = false): number {
    const maxBytesPerSecond = hasPcmHeader
        ? MAX_PCM_AUDIO_BYTES_PER_SECOND
        : MAX_COMPRESSED_AUDIO_BYTES_PER_SECOND;
    const payloadBytes = Math.max(0, Math.floor(byteLength) - AUDIO_CONTAINER_ALLOWANCE_BYTES);
    return Math.max(1, Math.ceil((payloadBytes * 1000) / maxBytesPerSecond));
}

/**
 * ISO-639-1 codes Whisper accepts for the `language` form field. Passing the
 * language removes Whisper's own language-ID step, which is BOTH a latency win
 * and the main cause of "my Turkish turn came back as English words". Anything
 * outside this list is rejected rather than forwarded — an unknown code makes
 * OpenAI/Groq 400 the whole transcription.
 *
 * Source: OpenAI's published Whisper language list, normalised to the 2-letter
 * form the API expects (it also tolerates 3-letter codes for a few languages,
 * hence the 2-3 length allowance in the schema).
 */
export const WHISPER_LANGUAGE_CODES: ReadonlySet<string> = new Set([
    'af', 'ar', 'hy', 'az', 'be', 'bn', 'bs', 'bg', 'ca', 'zh', 'hr', 'cs', 'da', 'nl',
    'en', 'et', 'fi', 'fr', 'gl', 'de', 'el', 'he', 'hi', 'hu', 'is', 'id', 'it',
    'ja', 'kn', 'kk', 'ko', 'lv', 'lt', 'mk', 'ms', 'mr', 'mi', 'ne', 'no', 'fa',
    'pl', 'pt', 'ro', 'ru', 'sr', 'sk', 'sl', 'es', 'sw', 'sv', 'tl', 'ta', 'th',
    'tr', 'uk', 'ur', 'vi', 'cy',
]);

/** Hard cap on the caller-supplied vocabulary hint (the fixed prefix is added server-side). */
export const WHISPER_PROMPT_MAX_CHARS = 400;

export const whisperSttBody = z.object({
    audio_base64: z.string().min(1),
    mime_type: z.string().optional(),
    duration_ms: z.coerce.number().finite().int().min(1).max(MAX_STT_DURATION_MS),
    voice_call: z.boolean().optional(),
    /**
     * Optional BCP-47-ish language tag ("en", "en-GB", "tr_TR"). Normalised to
     * its primary subtag and validated against WHISPER_LANGUAGE_CODES; an
     * unsupported/garbage value is dropped (undefined) rather than 400-ing the
     * turn, so a client on a newer locale still gets a transcript via
     * auto-detection instead of a hard failure mid-call.
     */
    language: z
        .string()
        .max(35)
        .optional()
        .transform((raw) => {
            if (typeof raw !== 'string') return undefined;
            const primary = raw.trim().toLowerCase().split(/[-_]/)[0] ?? '';
            if (primary.length < 2 || primary.length > 3) return undefined;
            return WHISPER_LANGUAGE_CODES.has(primary) ? primary : undefined;
        }),
    /**
     * Optional vocabulary hint — proper nouns Whisper would otherwise mangle
     * (the user's frequent merchant names). Control characters are stripped and
     * the result is capped; NEVER put anything but merchant/brand names here.
     */
    prompt: z
        .string()
        .max(4000)
        .optional()
        .transform((raw) => {
            if (typeof raw !== 'string') return undefined;
            const cleaned = raw
                .replace(/[\u0000-\u001F\u007F-\u009F]+/g, ' ')
                .replace(/\s+/g, ' ')
                .trim()
                .slice(0, WHISPER_PROMPT_MAX_CHARS);
            return cleaned.length > 0 ? cleaned : undefined;
        }),
});

export const ttsStreamBody = z.object({
    text: z.string().transform((s) => s.trim()).pipe(z.string().min(1)),
    voice: z.string().optional(),
    model: z.string().optional(),
    voice_call: z.boolean().optional(),
    // Solon character id (lib/solonCharacter.ts). Validated against the
    // server-side allow-list in tts-stream; unknown values fall back to the
    // plain voice rather than failing a turn mid-call.
    character: z.string().max(32).optional(),
    // Optional reply language ("en", "fr-FR"), reduced to its primary subtag. The
    // route pins ElevenLabs Turbo to it so a short chunk ("Ha!") can't be guessed
    // as another language. Garbage is dropped, never a 400 mid-call; when absent
    // the function falls back to the user's profile language.
    language: z
        .string()
        .max(35)
        .optional()
        .transform((raw) => {
            if (typeof raw !== 'string') return undefined;
            const primary = raw.trim().toLowerCase().split(/[-_]/)[0] ?? '';
            return /^[a-z]{2,3}$/.test(primary) ? primary : undefined;
        }),
});

export const invitePreviewQuery = z.object({
    code: z.string().regex(/^[A-Z0-9]{4,12}$/),
    kind: z.enum(['goal', 'split', 'friend']),
});

export async function parseJsonBody<T>(req: Request, schema: z.ZodType<T>): Promise<T> {
    let raw: unknown;
    try {
        raw = await req.json();
    } catch {
        throw new AuthError(400, 'Invalid JSON body');
    }
    const result = schema.safeParse(raw);
    if (!result.success) {
        const message = result.error.errors[0]?.message ?? 'Invalid request body';
        throw new AuthError(400, message);
    }
    return result.data;
}

export function parseInvitePreviewQuery(url: URL): z.infer<typeof invitePreviewQuery> {
    const raw = {
        code: (url.searchParams.get('code') ?? '').trim().toUpperCase(),
        kind: (url.searchParams.get('kind') ?? '').trim().toLowerCase(),
    };
    const result = invitePreviewQuery.safeParse(raw);
    if (!result.success) {
        throw new AuthError(400, 'bad_request');
    }
    return result.data;
}
