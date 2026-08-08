// lib/solon/shopLinks.ts
// Opening a shop-check suggestion link saved on a Solon call transcript.
//
// Two things went wrong when this logic first lived inline in a screen:
//
//  1. The URL came straight from a Google-Search-grounded MODEL response, i.e.
//     untrusted data, and was handed to Linking after nothing but canOpenURL.
//     canOpenURL happily green-lights `tel:`, `mailto:` and custom app schemes,
//     so a malformed or injected suggestion could fire an arbitrary scheme.
//  2. Every failure path was a silent no-op. A blocked or dead link made the
//     row look inert — the user taps the product Solon just described and the
//     app does nothing at all.
//
// So: http(s) only, and a tap ALWAYS goes somewhere. If the suggestion's own
// link can't be opened, we fall back to a shopping search for that exact
// product, which is still what the user was reaching for.

import { Linking } from 'react-native';

/**
 * A product suggestion attached to a Solon call turn. Mirrors the shop-check
 * server payload; lives here (not lib/gemini_v2.ts) until the live shop-check
 * action lands on main.
 */
export interface ShopSuggestion {
    title: string;
    price_label: string;
    url: string;
    source: string;
    /**
     * True when the server couldn't verify a real product page for this row and
     * fell back to a shopping search for it. The UI says so rather than letting
     * the tap look like a broken product link.
     */
    is_search?: boolean;
}

export type ShopLinkOutcome = 'opened' | 'fallback' | 'failed';

/** Only http(s) ever reaches Linking — see the scheme note above. */
export function isOpenableShopUrl(url: unknown): url is string {
    return typeof url === 'string' && /^https?:\/\//i.test(url.trim());
}

/** Shopping search for a product, used when its own link won't open. */
export function shopSearchUrl(query: string, region?: string | null): string {
    const gl = typeof region === 'string' && /^[A-Za-z]{2}$/.test(region)
        ? `&gl=${region.toLowerCase()}`
        : '';
    return `https://www.google.com/search?tbm=shop&q=${encodeURIComponent(query.trim().slice(0, 120))}${gl}`;
}

async function tryOpen(url: string): Promise<boolean> {
    try {
        // No canOpenURL gate: the scheme is already allow-listed, and for
        // http(s) canOpenURL adds nothing but a way to fail closed on a device
        // that under-reports its handlers. openURL's own rejection is the real
        // signal, and it's the one we act on.
        await Linking.openURL(url);
        return true;
    } catch {
        return false;
    }
}

/**
 * Open a shop-check suggestion. Never throws — a dead link must not crash the
 * screen it's tapped on. Returns which path was taken so the caller can log it.
 */
export async function openShopSuggestion(
    suggestion: Pick<ShopSuggestion, 'title' | 'url' | 'source'>,
    region?: string | null,
): Promise<ShopLinkOutcome> {
    const url = typeof suggestion?.url === 'string' ? suggestion.url.trim() : '';
    if (isOpenableShopUrl(url) && await tryOpen(url)) return 'opened';

    const title = typeof suggestion?.title === 'string' ? suggestion.title.trim() : '';
    if (!title) return 'failed';
    const source = typeof suggestion?.source === 'string' ? suggestion.source.trim() : '';
    const opened = await tryOpen(shopSearchUrl(source ? `${title} ${source}` : title, region));
    return opened ? 'fallback' : 'failed';
}
