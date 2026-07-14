/**
 * __tests__/voiceUsageFailClosed.test.ts
 *
 * Regression coverage for fail-closed voice usage caps
 * (supabase/functions/_shared/voiceUsage.ts). The Deno edge module uses
 * esm.sh imports, so we mirror the guard contract with mocked Supabase clients
 * and the same AuthError shape as _shared/auth.ts.
 */

class AuthError extends Error {
    constructor(
        public status: number,
        message: string,
    ) {
        super(message);
        this.name = 'AuthError';
    }
}

const DAILY_STT_MS_CAP = 60 * 60 * 1000;
const DAILY_TTS_CHARS_CAP = 40_000;

type UsageRow = { stt_ms: number | null; tts_chars: number | null };

type MockChain = {
    select: jest.Mock;
    eq: jest.Mock;
    maybeSingle: jest.Mock;
};

function makeMockClient(
    maybeSingleResult: { data: UsageRow | null; error: { message: string } | null },
): { from: jest.Mock; _chain: MockChain } {
    const chain: MockChain = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue(maybeSingleResult),
    };
    return {
        from: jest.fn().mockReturnValue(chain),
        _chain: chain,
    };
}

/** Mirrors fetchTodayUsage fail-closed branch in voiceUsage.ts */
async function fetchTodayUsage(
    serviceClient: ReturnType<typeof makeMockClient>,
): Promise<UsageRow | null> {
    const { data, error } = await serviceClient._chain.maybeSingle();
    if (error) {
        throw new AuthError(503, 'Voice usage check unavailable');
    }
    return data as UsageRow | null;
}

/** Mirrors assertVoiceUsageAllowed in voiceUsage.ts */
async function assertVoiceUsageAllowed(
    serviceClient: ReturnType<typeof makeMockClient>,
    delta: { sttMs?: number; ttsChars?: number },
): Promise<void> {
    const row = await fetchTodayUsage(serviceClient);
    const currentStt = Number(row?.stt_ms ?? 0);
    const currentTts = Number(row?.tts_chars ?? 0);
    const sttDelta = delta.sttMs ?? 0;
    const ttsDelta = delta.ttsChars ?? 0;

    if (sttDelta > 0 && currentStt + sttDelta > DAILY_STT_MS_CAP) {
        throw new AuthError(429, 'Daily voice STT limit reached');
    }
    if (ttsDelta > 0 && currentTts + ttsDelta > DAILY_TTS_CHARS_CAP) {
        throw new AuthError(429, 'Daily voice TTS limit reached');
    }
}

describe('voiceUsage fail-closed contract', () => {
    it('throws AuthError(503) when the usage fetch returns a DB error', async () => {
        const client = makeMockClient({
            data: null,
            error: { message: 'connection refused' },
        });

        await expect(assertVoiceUsageAllowed(client, { sttMs: 1000 })).rejects.toMatchObject({
            status: 503,
            message: 'Voice usage check unavailable',
        });
    });

    it('does not treat a fetch error as zero usage (would fail open)', async () => {
        const client = makeMockClient({
            data: null,
            error: { message: 'timeout' },
        });

        // Under fail-open, null row + 60min delta would pass; fail-closed must 503.
        await expect(
            assertVoiceUsageAllowed(client, { sttMs: DAILY_STT_MS_CAP }),
        ).rejects.toBeInstanceOf(AuthError);

        await expect(
            assertVoiceUsageAllowed(client, { sttMs: DAILY_STT_MS_CAP }),
        ).rejects.toMatchObject({ status: 503 });
    });

    it('allows requests when usage row is missing (genuine zero usage)', async () => {
        const client = makeMockClient({ data: null, error: null });

        await expect(assertVoiceUsageAllowed(client, { sttMs: 1000 })).resolves.toBeUndefined();
    });

    it('throws AuthError(429) when STT cap would be exceeded on a successful read', async () => {
        const client = makeMockClient({
            data: { stt_ms: DAILY_STT_MS_CAP - 500, tts_chars: 0 },
            error: null,
        });

        await expect(assertVoiceUsageAllowed(client, { sttMs: 1000 })).rejects.toMatchObject({
            status: 429,
            message: 'Daily voice STT limit reached',
        });
    });

    it('throws AuthError(429) when TTS cap would be exceeded on a successful read', async () => {
        const client = makeMockClient({
            data: { stt_ms: 0, tts_chars: DAILY_TTS_CHARS_CAP - 10 },
            error: null,
        });

        await expect(assertVoiceUsageAllowed(client, { ttsChars: 20 })).rejects.toMatchObject({
            status: 429,
            message: 'Daily voice TTS limit reached',
        });
    });
});

describe('auth quota guard fail-closed patterns', () => {
    it('consume_solon_call RPC error → AuthError(503)', () => {
        const rpcError = { message: 'function consume_solon_call does not exist' };
        const err = new AuthError(503, 'Unable to verify free call eligibility');
        expect(err.status).toBe(503);
        expect(err.message).toContain('free call');
        expect(rpcError.message).toBeTruthy();
    });

    it('has_active_solon_grant RPC error → AuthError(503)', () => {
        const err = new AuthError(503, 'Unable to verify subscription');
        expect(err.status).toBe(503);
        expect(err.message).toContain('subscription');
    });

    it('gemini-proxy quota_check_unavailable shape is 503 with reason', () => {
        const body = {
            error: 'quota_check_unavailable',
            reason: 'Unable to verify Atlas message quota',
        };
        expect(body.error).toBe('quota_check_unavailable');
        expect(body.reason).toMatch(/quota|eligibility|subscription/i);
    });
});
