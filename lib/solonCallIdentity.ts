/**
 * Who is on this call, and which character greets them.
 *
 * `supabase.auth.getUser()` fetches /auth/v1/user and, on any fetch failure,
 * resolves to { user: null } rather than throwing. Reading that as "signed
 * out" hung up every call started on a flaky connection with "Session expired
 * — sign out and back in." The local session is enough to know who this is;
 * the first real turn (whisper / tts) still enforces auth server-side.
 *
 * `getSession()` is local for a fresh token but refreshes a near-expiry one,
 * and that refresh retries for up to ~30s offline — so the GREETING must only
 * ever wait on identity behind a deadline (`awaitWithDeadline`), while the
 * first turn's context can wait for the real answer.
 *
 * This never rejects: an unknown identity means a default-character greeting
 * and a minimal finance context, never a dead call screen.
 */

export type CallIdentity = { userId: string | null };

export type ResolveCallIdentityDeps = {
    /** Local session read (no network unless the token is already expired). */
    getSessionUserId: () => Promise<string | null | undefined>;
    /** Loads the saved character into the shared store; may be slow offline. */
    loadCharacter: (userId: string) => Promise<void>;
    /** Upper bound on how long the greeting waits for the saved character. */
    characterDeadlineMs: number;
    /** Runs as soon as the user id is known, before the character wait. */
    onUserId?: (userId: string) => void;
};

/** Default wait for the saved character before greeting with whatever is loaded. */
export const CALL_CHARACTER_DEADLINE_MS = 2_500;
/** Longest the greeting waits for identity (session read + character) in total. */
export const CALL_GREETING_IDENTITY_DEADLINE_MS = 3_000;

/**
 * Resolve to `fallback` if `promise` has not settled within `ms`. The original
 * promise keeps running; callers that need the real answer await it directly.
 */
export function awaitWithDeadline<T, F>(promise: Promise<T>, ms: number, fallback: F): Promise<T | F> {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const deadline = new Promise<F>((resolve) => {
        timer = setTimeout(() => resolve(fallback), Math.max(0, ms));
    });
    return Promise.race([promise, deadline]).finally(() => { if (timer) clearTimeout(timer); });
}

export async function resolveCallIdentity(deps: ResolveCallIdentityDeps): Promise<CallIdentity> {
    let userId: string | null = null;
    try {
        userId = (await deps.getSessionUserId()) ?? null;
    } catch {
        userId = null;
    }
    if (!userId) return { userId: null };
    try { deps.onUserId?.(userId); } catch { /* caller's problem, never ours */ }

    // The character store is in-memory and usually already loaded when the call
    // is opened from chat. Cold starts (Siri) need the read, but a hung network
    // must not hold the greeting hostage — greet with what we have.
    await awaitWithDeadline(deps.loadCharacter(userId).catch(() => {}), deps.characterDeadlineMs, undefined);
    return { userId };
}
