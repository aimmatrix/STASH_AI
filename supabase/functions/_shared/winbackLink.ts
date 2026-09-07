// HMAC signing for the win-back feedback link. Split from winbackCopy.ts so the
// copy module stays pure data; this one touches WebCrypto (a web standard, so
// it runs unchanged in Deno and Node 18+).
//
// Same scheme as lifecycle-unsubscribe — HMAC-SHA256, hex, timing-safe compare
// — but over a DOMAIN-SEPARATED payload, so an unsubscribe URL can never be
// replayed against the endpoint that grants a month of Pro.

import { winbackSigningPayload } from './winbackCopy.ts';

export async function signWinbackToken(userId: string, secret: string): Promise<string> {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey(
        'raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
    );
    const sig = await crypto.subtle.sign('HMAC', key, enc.encode(winbackSigningPayload(userId)));
    return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Length-independent, content-timing-safe hex comparison. */
export function timingSafeEqualHex(a: string, b: string): boolean {
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
}

export async function verifyWinbackToken(
    userId: string,
    sig: string,
    secret: string,
): Promise<boolean> {
    const expected = await signWinbackToken(userId, secret);
    return timingSafeEqualHex(expected, (sig ?? '').toLowerCase());
}

export function buildWinbackUrl(
    functionsBase: string,
    userId: string,
    sig: string,
    touchKey: string,
): string {
    const params = new URLSearchParams({ u: userId, sig, t: touchKey });
    return `${functionsBase}/winback-feedback?${params.toString()}`;
}
