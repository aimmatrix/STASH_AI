import { z } from 'https://esm.sh/zod@3.23.8';
import { AuthError } from './auth.ts';

const MAX_STT_DURATION_MS = 60 * 60 * 1000;

export const whisperSttBody = z.object({
    audio_base64: z.string().min(1),
    mime_type: z.string().optional(),
    duration_ms: z.coerce.number().finite().min(0).max(MAX_STT_DURATION_MS).optional().default(0),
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
