// ============================================================================
// Client IP for rate limiting, and a salted hash of it for storage.
// ============================================================================
// No Deno globals and no remote imports, so jest can import it too.
//
// Supabase Edge Functions sit behind Cloudflare, which overwrites
// cf-connecting-ip with the real peer address (and rejects a client-supplied
// one). On any path that skips Cloudflare, x-forwarded-for's FIRST hop is
// whatever the caller sent, so the fallbacks are x-real-ip, then the LAST
// x-forwarded-for hop (appended by the proxy that saw the connection). Same
// order as invite-preview's clientIp.
//
// Rate-limit rows (public.edge_rate_limits, kept up to 31 days) and the
// limiter's log line hold the key as given, so callers key on
// hashIpForRateLimit(ip, salt), never the raw address (the giveaway function
// set this precedent).
// ============================================================================

/** The caller's IP, or null when no header carries one. */
export function clientIpFrom(headers: Headers): string | null {
    const cf = headers.get('cf-connecting-ip')?.trim();
    if (cf) return cf;
    const real = headers.get('x-real-ip')?.trim();
    if (real && !real.includes(',')) return real;
    const xff = headers.get('x-forwarded-for');
    if (xff) {
        const hops = xff.split(',').map((h) => h.trim()).filter(Boolean);
        if (hops.length) return hops[hops.length - 1];
    }
    return null;
}

async function sha256Hex(input: string): Promise<string> {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
    return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * A salted SHA-256 of the IP (32 hex chars). The salt must be secret: the
 * IPv4 space is small enough to enumerate against an unsalted hash.
 */
export async function hashIpForRateLimit(ip: string, salt: string): Promise<string> {
    return (await sha256Hex(`${salt}:${ip}`)).slice(0, 32);
}

/**
 * The salt: an explicit secret when set, else one derived from the service
 * role key (never a constant). Callers memoise it.
 */
export async function deriveIpSalt(explicit: string | undefined, serviceRoleKey: string | undefined): Promise<string> {
    if (explicit && explicit.length > 0) return explicit;
    return await sha256Hex(`rate-limit-ip:${serviceRoleKey ?? ''}`);
}
