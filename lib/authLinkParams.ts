// lib/authLinkParams.ts
//
// Shared parser for Supabase auth deep links. The token rides in the URL hash
// (implicit flow: `#access_token=…&refresh_token=…&type=recovery|signup`) or
// the query (PKCE: `?code=…`); both shapes must be readable. Used by
// (auth)/reset-password (recovery links) and (auth)/confirm-email (signup
// confirmation links).

/** Pull auth params from either the URL hash (implicit flow) or query (PKCE). */
export function extractAuthParams(url: string): Record<string, string> {
    const out: Record<string, string> = {};
    const hashIndex = url.indexOf('#');
    const queryIndex = url.indexOf('?');
    const segments: string[] = [];
    if (queryIndex >= 0) {
        segments.push(url.slice(queryIndex + 1, hashIndex >= 0 ? hashIndex : undefined));
    }
    if (hashIndex >= 0) {
        segments.push(url.slice(hashIndex + 1));
    }
    for (const segment of segments) {
        for (const pair of segment.split('&')) {
            if (!pair) continue;
            const eq = pair.indexOf('=');
            const key = eq >= 0 ? pair.slice(0, eq) : pair;
            const value = eq >= 0 ? pair.slice(eq + 1) : '';
            try {
                out[decodeURIComponent(key)] = decodeURIComponent(value);
            } catch {
                out[key] = value;
            }
        }
    }
    return out;
}
