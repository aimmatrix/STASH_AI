/**
 * Which campaign opened the app, read from a deep link. Pure (no native
 * imports) so it can be unit tested; `app/_layout.tsx` fires the event.
 *
 * Only `utm_source`, `utm_medium` and `utm_campaign` / `touch_key` are ever read; each is mapped onto a
 * static allowlist (lib/attributionKeys.ts, lib/campaignIds.ts) and only those values leave the device.
 * The raw URL, the host and every
 * other query param (reset tokens, invite codes, emails) are dropped, and the
 * path has its ids and codes replaced (normalizeScreenPath).
 */

import { canonicalTouchKey } from './attributionKeys';
import { cleanCampaignId } from './campaignIds';
import { normalizeScreenPath } from './screenTimer';

/** utm_source values that may leave the device; anything else is 'other'. */
export const UTM_SOURCE_ALLOWLIST: readonly string[] = [
    'email',
    'push',
    'instagram',
    'tiktok',
    'snapchat',
    'whatsapp',
    'youtube',
    'creator',
    'lifecycle', // lifecycle-push email CTAs (utm_source=lifecycle)
    'share',
    'qr',
    'web',
    'app_store',
    // Organic-growth links (Nov 2026, docs/growth/attribution-links-2026-11.md): Reddit, X and a friend's post.
    'reddit',
    'x',
    'friend',
];

/** utm_medium values that may leave the device; anything else is 'other'. */
export const UTM_MEDIUM_ALLOWLIST: readonly string[] = [
    'organic',
    'creator',
    'community',
    'social',
    'paid_social',
    'cpc',
    'email',
    'push',
    'qr',
    'referral',
    'store',
    'web',
    'other',
];

/**
 * A campaign or touch key made safe to send: `<family>` or
 * `<family>:<known campaign>` from the static lists in lib/attributionKeys.ts,
 * 'other' for any value that is not a known touch (a typed handle, a new
 * campaign nobody registered), null when nothing was given. Recipient-specific
 * parts (`friend_request:<id>:reminder`, `adhoc:pro_ending:2026-09`) are always
 * dropped, so a person can never reach analytics through this value.
 */
export function cleanAttributionKey(raw: unknown): string | null {
    if (typeof raw !== 'string') return null;
    if (raw.trim().length === 0) return null;
    return canonicalTouchKey(raw) ?? 'other';
}

/**
 * utm_campaign made safe to send: an owner-made marketing campaign id
 * (`uk_student_oct26`, lib/campaignIds.ts), else the touch-key rule above.
 */
export function cleanUtmCampaign(raw: unknown): string | null {
    return cleanCampaignId(raw) ?? cleanAttributionKey(raw);
}

/** utm_medium mapped onto the static allowlist ('other' for anything else), or null when absent. */
export function cleanUtmMedium(raw: unknown): string | null {
    if (typeof raw !== 'string') return null;
    const value = raw.trim().toLowerCase().replace(/[\s-]+/g, '_');
    if (value.length === 0) return null;
    return UTM_MEDIUM_ALLOWLIST.includes(value) ? value : 'other';
}

/** utm_source mapped onto the static allowlist ('other' for anything else), or null when absent. */
export function cleanUtmSource(raw: unknown): string | null {
    if (typeof raw !== 'string') return null;
    const value = raw.trim().toLowerCase();
    if (value.length === 0) return null;
    return UTM_SOURCE_ALLOWLIST.includes(value) ? value : 'other';
}

/**
 * Cold start hands the same URL to getInitialURL and the Linking listener.
 * `shouldEmit(url)` is true for the first sighting and for the same URL again
 * only once `windowMs` has passed, so reopening a campaign link later counts.
 */
export const DEEP_LINK_DEDUPE_MS = 5000;

export function createDeepLinkDeduper(
    now: () => number,
    windowMs: number = DEEP_LINK_DEDUPE_MS,
): (url: string) => boolean {
    let last: { url: string; at: number } | null = null;
    return (url) => {
        const at = now();
        if (last !== null && last.url === url && at - last.at < windowMs) return false;
        last = { url, at };
        return true;
    };
}

export interface DeepLinkAttribution {
    path: string;
    utm_source: string | null;
    utm_medium: string | null;
    utm_campaign: string | null;
    touch_key: string | null;
}

function queryValue(query: string, name: string): string | null {
    for (const pair of query.split('&')) {
        const eq = pair.indexOf('=');
        const key = eq === -1 ? pair : pair.slice(0, eq);
        if (key !== name) continue;
        const value = eq === -1 ? '' : pair.slice(eq + 1);
        try {
            return decodeURIComponent(value.replace(/\+/g, ' '));
        } catch {
            // Never fall back to the raw value: it could still hold a handle.
            return null;
        }
    }
    return null;
}

/** The attribution a link carries, or null when it has none of the three params. */
export function parseDeepLinkAttribution(url: unknown): DeepLinkAttribution | null {
    if (typeof url !== 'string') return null;
    const hashAt = url.indexOf('#');
    const noHash = hashAt === -1 ? url : url.slice(0, hashAt);
    const qAt = noHash.indexOf('?');
    const base = qAt === -1 ? noHash : noHash.slice(0, qAt);
    const query = qAt === -1 ? '' : noHash.slice(qAt + 1);

    const utm_source = cleanUtmSource(queryValue(query, 'utm_source'));
    const utm_medium = cleanUtmMedium(queryValue(query, 'utm_medium'));
    const utm_campaign = cleanUtmCampaign(queryValue(query, 'utm_campaign'));
    const touch_key = cleanAttributionKey(queryValue(query, 'touch_key'));
    if (!utm_source && !utm_campaign && !touch_key) return null;

    // https://host/path drops the host; stashai://path keeps it (it IS the route).
    const scheme = /^([a-z][a-z0-9+.-]*):\/\/(.*)$/i.exec(base);
    let rest = scheme ? scheme[2] : base;
    if (scheme && /^https?$/i.test(scheme[1])) {
        const slash = rest.indexOf('/');
        rest = slash === -1 ? '' : rest.slice(slash);
    }
    return { path: normalizeScreenPath(`/${rest}`), utm_source, utm_medium, utm_campaign, touch_key };
}
