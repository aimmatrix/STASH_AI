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

export const whisperSttBody = z.object({
    audio_base64: z.string().min(1),
    mime_type: z.string().optional(),
    duration_ms: z.coerce.number().finite().int().min(1).max(MAX_STT_DURATION_MS),
    voice_call: z.boolean().optional(),
});

export const ttsStreamBody = z.object({
    text: z.string().transform((s) => s.trim()).pipe(z.string().min(1)),
    voice: z.string().optional(),
    model: z.string().optional(),
    voice_call: z.boolean().optional(),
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
