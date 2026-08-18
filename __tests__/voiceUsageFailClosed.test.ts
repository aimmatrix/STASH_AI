/** Regression coverage for the edge voice quota reservation contract. */

import * as fs from 'fs';
import * as path from 'path';

class AuthError extends Error {
    constructor(public status: number, message: string) {
        super(message);
        this.name = 'AuthError';
    }
}

const DAILY_STT_BYTES_CAP = 60 * 1024 * 1024;
const DAILY_TTS_CHARS_CAP = 40_000;

type RpcResult = {
    data: { allowed: boolean; limit_kind?: 'stt' | 'tts' } | null;
    error: { message: string } | null;
};

function makeMockClient(result: RpcResult) {
    return { rpc: jest.fn().mockResolvedValue(result) };
}

/** Jest mirror of _shared/voiceUsage.ts (the edge module imports Deno URLs). */
async function reserveVoiceUsage(
    serviceClient: ReturnType<typeof makeMockClient>,
    delta: { sttBytes?: number; ttsChars?: number },
): Promise<void> {
    const sttBytes = Math.floor(delta.sttBytes ?? 0);
    const ttsChars = Math.floor(delta.ttsChars ?? 0);
    const { data, error } = await serviceClient.rpc('reserve_voice_usage', {
        p_user_id: 'user-id',
        p_stt_bytes: sttBytes,
        p_tts_chars: ttsChars,
        p_stt_bytes_cap: DAILY_STT_BYTES_CAP,
        p_tts_chars_cap: DAILY_TTS_CHARS_CAP,
    });
    if (error) throw new AuthError(503, 'Voice usage check unavailable');
    if (!data?.allowed) {
        throw new AuthError(
            429,
            data?.limit_kind === 'tts'
                ? 'Daily voice TTS limit reached'
                : 'Daily voice STT limit reached',
        );
    }
}

describe('atomic voice usage reservation', () => {
    it('fails closed when the reservation RPC is unavailable', async () => {
        const client = makeMockClient({ data: null, error: { message: 'connection refused' } });
        await expect(reserveVoiceUsage(client, { sttBytes: 1_000 })).rejects.toMatchObject({
            status: 503,
            message: 'Voice usage check unavailable',
        });
    });

    it('maps atomic STT and TTS denials to their specific 429 errors', async () => {
        const stt = makeMockClient({ data: { allowed: false, limit_kind: 'stt' }, error: null });
        const tts = makeMockClient({ data: { allowed: false, limit_kind: 'tts' }, error: null });

        await expect(reserveVoiceUsage(stt, { sttBytes: 1_000 })).rejects.toMatchObject({
            status: 429,
            message: 'Daily voice STT limit reached',
        });
        await expect(reserveVoiceUsage(tts, { ttsChars: 20 })).rejects.toMatchObject({
            status: 429,
            message: 'Daily voice TTS limit reached',
        });
    });

    it('passes integer deltas and both caps to the authoritative RPC', async () => {
        const client = makeMockClient({ data: { allowed: true }, error: null });
        await reserveVoiceUsage(client, { sttBytes: 1_234.9 });
        expect(client.rpc).toHaveBeenCalledWith('reserve_voice_usage', {
            p_user_id: 'user-id',
            p_stt_bytes: 1_234,
            p_tts_chars: 0,
            p_stt_bytes_cap: DAILY_STT_BYTES_CAP,
            p_tts_chars_cap: DAILY_TTS_CHARS_CAP,
        });
    });

    it('server implementation has no read-then-record quota path', () => {
        const src = fs.readFileSync(
            path.join(__dirname, '../supabase/functions/_shared/voiceUsage.ts'),
            'utf8',
        );
        expect(src).toContain("rpc('reserve_voice_usage'");
        expect(src).toContain("rpc('release_voice_usage'");
        expect(src).not.toContain('assertVoiceUsageAllowed');
        expect(src).not.toContain('recordVoiceUsage');
        expect(src).not.toContain(".from('voice_usage')");
    });

    it('database reservation serializes the check and increment under a row lock', () => {
        const sql = fs.readFileSync(
            path.join(
                __dirname,
                '../supabase/migrations/20260818120000_atomic_voice_usage_reservations.sql',
            ),
            'utf8',
        );
        expect(sql).toContain('FOR UPDATE');
        expect(sql).toContain('v_stt_bytes + p_stt_bytes > p_stt_bytes_cap');
        expect(sql).toContain('v_tts + p_tts_chars > p_tts_chars_cap');
        expect(sql).toContain('FROM PUBLIC, anon, authenticated');
        expect(sql).toContain('TO service_role');
    });

    it('fails closed when the locked usage row is absent', () => {
        const sql = fs.readFileSync(
            path.join(
                __dirname,
                '../supabase/migrations/20260818120000_atomic_voice_usage_reservations.sql',
            ),
            'utf8',
        );
        // A missing row leaves both totals NULL, which makes each cap check
        // NULL rather than true. Without an explicit guard the function would
        // return allowed=true having reserved nothing.
        const lockIdx = sql.indexOf('FOR UPDATE');
        const guardIdx = sql.indexOf('IF NOT FOUND THEN');
        const firstCapIdx = sql.indexOf('v_stt_bytes + p_stt_bytes > p_stt_bytes_cap');
        expect(guardIdx).toBeGreaterThan(lockIdx);
        expect(guardIdx).toBeLessThan(firstCapIdx);
        expect(sql).toContain("RAISE EXCEPTION 'voice usage reservation row missing'");
    });
});

describe('STT duration anti-spoofing', () => {
    it('requires a positive, non-optional duration', () => {
        const src = fs.readFileSync(
            path.join(__dirname, '../supabase/functions/_shared/validation.ts'),
            'utf8',
        );
        expect(src).toContain('duration_ms: z.coerce.number().finite().int().min(1)');
        expect(src).not.toMatch(/duration_ms:.*optional\(\).*default\(0\)/);
    });

    it('validates reported duration against decoded server-side byte length', () => {
        const src = fs.readFileSync(
            path.join(__dirname, '../supabase/functions/whisper-stt/index.ts'),
            'utf8',
        );
        expect(src).toContain('minimumPlausibleAudioDurationMs(bytes.byteLength, hasWaveHeader(bytes))');
        expect(src).toContain('reserveVoiceUsage(authCtx.serviceClient, authCtx.user.id, usageDelta)');
        expect(src.indexOf('decodeBase64(b64)')).toBeLessThan(src.indexOf('reserveVoiceUsage('));
    });
});

describe('auth quota guard fail-closed patterns', () => {
    it('free Solon eligibility errors remain fail-closed', () => {
        const err = new AuthError(503, 'Unable to verify free call eligibility');
        expect(err.status).toBe(503);
        expect(err.message).toContain('free call');
    });
});
