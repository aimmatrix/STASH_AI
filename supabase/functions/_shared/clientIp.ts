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
// hashIpForRateLimit(rateLimitKeyForIp(ip), salt), never the raw address (the
// giveaway function set this precedent). rateLimitKeyForIp folds an IPv6
// address to its /64, which is what one subscriber gets.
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

/**
 * The rate-limit identity of an address. IPv4 is the address itself. IPv6 is
 * its /64: one subscriber (a home line, a phone, a cloud VM) is handed a whole
 * /64, so keying on the full address would give one caller 2^64 fresh
 * buckets. An IPv4-mapped IPv6 address (::ffff:a.b.c.d) is the IPv4 address.
 * Anything that does not parse is returned as given (lower-cased), which
 * still limits it, just per exact string.
 */
export function rateLimitKeyForIp(ip: string): string {
    const raw = ip.trim().toLowerCase().replace(/^\[|\]$/g, '').split('%')[0];
    if (!raw.includes(':')) return raw;
    const mapped = raw.match(/^(.*):ffff:(\d{1,3}(?:\.\d{1,3}){3})$/);
    if (mapped && /^[0:]*$/.test(mapped[1])) return mapped[2];
    if (raw.includes('.')) return raw;
    const halves = raw.split('::');
    if (halves.length > 2) return raw;
    const head = halves[0] ? halves[0].split(':') : [];
    const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
    const fill = halves.length === 2 ? 8 - head.length - tail.length : 0;
    if (fill < 0 || (halves.length === 2 && fill === 0)) return raw;
    const groups = [...head, ...Array<string>(fill).fill('0'), ...tail];
    if (groups.length !== 8 || !groups.every((g) => /^[0-9a-f]{1,4}$/.test(g))) return raw;
    return `${groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(':')}::/64`;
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
