// supabase/functions/_shared/withTimeout.ts
//
// No provider call in any edge function had a deadline before 2026-09-02.
// A hung Gemini / OpenAI / Groq socket held the whole request until the
// platform killed it, and the client meanwhile timed out, discarded the
// eventual reply, and (for Atlas) had already burned a free-tier message.

export class TimeoutError extends Error {
    readonly code = 'TIMEOUT';
    constructor(label: string, ms: number) {
        super(`${label} timed out after ${ms}ms`);
        this.name = 'TimeoutError';
    }
}

/**
 * Race a promise against a wall-clock budget. Rejects with TimeoutError.
 * The underlying work is not cancelled (the Gemini SDK exposes no abort
 * signal on generateContent); callers should treat TimeoutError as a
 * retryable, quota-refundable failure.
 */
export function withTimeout<T>(promise: Promise<T>, ms: number, label = 'call'): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new TimeoutError(label, ms)), ms);
    });
    return Promise.race([promise, deadline]).finally(() => {
        if (timer) clearTimeout(timer);
    }) as Promise<T>;
}

/** fetch() with an AbortController deadline, for raw HTTP provider calls. */
export async function fetchWithTimeout(
    input: string | URL,
    init: RequestInit & { timeoutMs?: number; label?: string } = {},
): Promise<Response> {
    const { timeoutMs = 20_000, label = 'fetch', ...rest } = init;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(input, { ...rest, signal: controller.signal });
    } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') throw new TimeoutError(label, timeoutMs);
        throw err;
    } finally {
        clearTimeout(timer);
    }
}
