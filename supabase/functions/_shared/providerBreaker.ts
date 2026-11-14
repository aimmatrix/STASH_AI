// supabase/functions/_shared/providerBreaker.ts
//
// Skip a Gemini account we already know is dead (2026-11-10).
//
// Why: from 2 Nov 2026 the Gemini account was unpaid. Every AI request first
// made a Gemini call that was certain to fail (402/403), wrote a failed
// ai_calls row, and only then ran on OpenAI (openAiFallback.ts). That wasted a
// round trip on every reply and doubled the error rows. This module remembers
// that Gemini is down and lets geminiCall.ts send the work straight to OpenAI,
// then tries Gemini again with one real request after a cool-down, so recovery
// is automatic once the bill is paid.
//
// Two kinds of "down":
//   account   — 401 / 402 / 403: a dead, unpaid or revoked key. Nothing changes
//               until a person fixes billing, so the cool-down is long
//               (AI_PROVIDER_COOLDOWN_SECS, default 300 s).
//   transient — 429 / 5xx / dropped connection, and only after the whole
//               Gemini path (primary and, where the caller allows it, the
//               fallback model) has failed. Gemini capacity incidents tend to
//               last minutes, and while one lasts every request would pay one
//               or two failed round trips before OpenAI. A short cool-down
//               (AI_PROVIDER_TRANSIENT_COOLDOWN_SECS, default 30 s) removes
//               those while capping the time a one-off blip can route traffic
//               away from Gemini to a single probe interval.
//
// State: edge function instances are short-lived and do not share memory, so
// in-memory state alone would forget an outage at every cold start. The fast
// path is in memory; on its first call an instance reads the newest Gemini
// ai_calls row (one small indexed query, bounded by SEED_TIMEOUT_MS, never
// fatal). A failed row carries meta.provider_failure ('billing' / 'key') since
// this change, so an instance that starts during an outage skips Gemini from
// its first request. Transient failures are not seeded: they are short and an
// instance that starts mid-blip just pays one failed call.
//
// Pure apart from the optional seed query; the clock and env are injectable.

import type { EnvSource } from './openAiFallback.ts';
import { isProviderFailure, providerFailureReason } from './openAiFallback.ts';
import { TimeoutError } from './withTimeout.ts';

export type ProviderDownKind = 'account' | 'transient';

export const DEFAULT_ACCOUNT_COOLDOWN_SECS = 300;
export const DEFAULT_TRANSIENT_COOLDOWN_SECS = 30;
/** The seed query may add at most this much to an instance's first call. */
export const SEED_TIMEOUT_MS = 400;

const ACCOUNT_REASONS = new Set(['billing', 'key']);

/**
 * A 403 also comes back for one model or one feature the account may not use
 * (a Gemini-only tool, a preview model), and that must not move every other
 * user's traffic off Gemini. Only a 403 whose text names the account itself
 * counts: Google's billing message ("issues with your billing account",
 * 2 Nov 2026), depleted prepay credit, or an invalid / revoked / suspended
 * key or project.
 */
const ACCOUNT_WIDE_403 = /billing|prepay|credits? (are )?depleted|outstanding balance|api[ _-]?key|API_KEY_INVALID|key (was )?(revoked|expired|invalid)|suspended|project (has been )?(disabled|deleted)|consumer .*(suspended|disabled)/i;

function httpStatus(err: unknown): number | null {
    const s = (err as { status?: unknown })?.status;
    if (typeof s === 'number') return s;
    const m = String((err as { message?: string })?.message ?? '').match(/\[(\d{3}) [^\]]*\]/);
    return m ? Number(m[1]) : null;
}

/**
 * Account-level vs transient failure, or null when the error says nothing
 * about the whole account (including a 403 for one model or feature).
 */
export function classifyProviderDown(err: unknown): { kind: ProviderDownKind; reason: string } | null {
    if (!isProviderFailure(err)) return null;
    const reason = providerFailureReason(err);
    if (httpStatus(err) === 403 && !ACCOUNT_WIDE_403.test(String((err as { message?: string })?.message ?? err))) return null;
    return { kind: ACCOUNT_REASONS.has(reason) ? 'account' : 'transient', reason };
}

function denoEnv(): EnvSource {
    const d = (globalThis as { Deno?: { env?: { get(n: string): string | undefined } } }).Deno;
    return (name) => {
        try {
            return d?.env?.get(name);
        } catch {
            return undefined;
        }
    };
}

function secsFromEnv(env: EnvSource, name: string, fallback: number): number {
    const raw = env(name)?.trim();
    if (!raw) return fallback;
    const n = Number(raw);
    // 0 is allowed and means "never skip" for that kind.
    return Number.isFinite(n) && n >= 0 ? n : fallback;
}

export function cooldownMs(kind: ProviderDownKind, env: EnvSource = denoEnv()): number {
    return kind === 'account'
        ? secsFromEnv(env, 'AI_PROVIDER_COOLDOWN_SECS', DEFAULT_ACCOUNT_COOLDOWN_SECS) * 1000
        : secsFromEnv(env, 'AI_PROVIDER_TRANSIENT_COOLDOWN_SECS', DEFAULT_TRANSIENT_COOLDOWN_SECS) * 1000;
}

/** What to do with the next call. */
export type BreakerRoute =
    | { skip: true; reason: string }
    | { skip: false; probe: boolean };

type ServiceClient = { from: (table: string) => any };

export class ProviderBreaker {
    private openUntil = 0;
    private reason = '';
    private probeInFlight = false;
    /** True once anything (a seed or a real outcome) has set the state. */
    private touched = false;
    private seedPromise: Promise<void> | null = null;

    constructor(
        private readonly env: () => EnvSource = denoEnv,
        private readonly clock: () => number = Date.now,
    ) {}

    /**
     * Skip while open. Once the cool-down has passed, exactly one call per
     * instance becomes the probe and goes to Gemini; the rest keep skipping
     * until it reports back.
     */
    route(): BreakerRoute {
        if (this.openUntil === 0) return { skip: false, probe: false };
        const now = this.clock();
        if (now < this.openUntil || this.probeInFlight) return { skip: true, reason: this.reason };
        this.probeInFlight = true;
        return { skip: false, probe: true };
    }

    /** Gemini answered: it is up. */
    recordSuccess(): void {
        this.touched = true;
        this.openUntil = 0;
        this.reason = '';
        this.probeInFlight = false;
    }

    /** The whole Gemini path failed with `err`. */
    recordFailure(err: unknown, wasProbe: boolean): void {
        this.touched = true;
        this.probeInFlight = false;
        const down = classifyProviderDown(err);
        if (down) {
            const ms = cooldownMs(down.kind, this.env());
            if (ms <= 0) return;
            this.openUntil = this.clock() + ms;
            this.reason = down.reason;
            return;
        }
        if (err instanceof TimeoutError || (err as { name?: string })?.name === 'TimeoutError') {
            // A slow reply says nothing about the account. A probe that timed
            // out gets another try after the short cool-down; otherwise the
            // state stays as it was.
            if (wasProbe && this.openUntil !== 0) {
                this.openUntil = this.clock() + cooldownMs('transient', this.env());
            }
            return;
        }
        // Gemini answered with a request-level error (400, safety block, retired
        // id): the account itself works.
        this.openUntil = 0;
        this.reason = '';
    }

    /** The probe never reached Gemini (for example the caller gave up first). */
    releaseProbe(): void {
        this.probeInFlight = false;
    }

    /**
     * Once per instance: open the breaker if the newest Gemini row, written
     * within the account cool-down, was an account-level failure. Bounded by
     * SEED_TIMEOUT_MS; any error leaves the breaker closed.
     */
    seed(serviceClient: ServiceClient | null | undefined): Promise<void> {
        if (this.seedPromise) return this.seedPromise;
        if (!serviceClient) return Promise.resolve();
        const windowMs = cooldownMs('account', this.env());
        if (windowMs <= 0) {
            this.seedPromise = Promise.resolve();
            return this.seedPromise;
        }
        const startedAt = this.clock();
        const query = (async () => {
            try {
                const since = new Date(startedAt - windowMs).toISOString();
                const { data, error } = await serviceClient
                    .from('ai_calls')
                    .select('created_at, ok, meta')
                    .eq('provider', 'gemini')
                    .gte('created_at', since)
                    .order('created_at', { ascending: false })
                    .limit(1);
                if (error || !Array.isArray(data) || data.length === 0) return;
                const row = data[0] as { created_at?: string; ok?: boolean; meta?: Record<string, unknown> | null };
                const failure = typeof row.meta?.provider_failure === 'string' ? row.meta.provider_failure : null;
                if (row.ok !== false || !failure || !ACCOUNT_REASONS.has(failure)) return;
                const at = Date.parse(String(row.created_at));
                if (!Number.isFinite(at)) return;
                // A real outcome on this instance beats an older row.
                if (this.touched) return;
                const until = at + windowMs;
                if (until > this.clock()) {
                    this.openUntil = until;
                    this.reason = failure;
                }
            } catch (e) {
                console.warn('[providerBreaker] seed query failed', { e: String(e) });
            }
        })();
        let timer: ReturnType<typeof setTimeout> | undefined;
        const cap = new Promise<void>((resolve) => {
            timer = setTimeout(resolve, SEED_TIMEOUT_MS);
        });
        this.seedPromise = Promise.race([query, cap]).finally(() => {
            if (timer) clearTimeout(timer);
        });
        return this.seedPromise;
    }

    /** Tests and logs only. */
    snapshot(): { openUntil: number; reason: string; probeInFlight: boolean } {
        return { openUntil: this.openUntil, reason: this.reason, probeInFlight: this.probeInFlight };
    }
}

let geminiBreaker = new ProviderBreaker();

/** The instance-wide breaker for the Gemini account. */
export function getGeminiBreaker(): ProviderBreaker {
    return geminiBreaker;
}

/** Tests only: a fresh breaker with an injected env and clock. */
export function __resetGeminiBreakerForTests(env?: EnvSource, clock?: () => number): ProviderBreaker {
    geminiBreaker = new ProviderBreaker(env ? () => env : denoEnv, clock ?? Date.now);
    return geminiBreaker;
}
