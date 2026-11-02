/**
 * Where an install / account came from: source + method + confidence, with
 * "unknown" kept as an honest answer. Pure (no native imports, no I/O) so every
 * rule is unit tested; lib/installAttributionCapture.ts does the reading,
 * persisting and sending.
 *
 * WHAT THE APP CAN AND CANNOT SEE (read before adding a source)
 *   - Android: the Play Install Referrer carries whatever the link put in
 *     `&referrer=` (utm_source=…&utm_campaign=…). Deterministic, first launch.
 *   - iOS: an App Store campaign link (`?pt=…&ct=…`) is invisible to the app.
 *     Apple reports it per campaign in App Store Connect only, never per
 *     install. The app can learn only (a) a code the person redeemed, (b) a web
 *     money-check handoff, (c) a utm on a link that opens the app. Everything
 *     else stays 'unknown' on purpose. (AppsFlyer was removed in Oct 2026; its
 *     'appsflyer' method stays a reserved value so the TypeScript ranking keeps
 *     matching the database's acquisition_rank().)
 *   - A utm on a link that opens an EXISTING install (lifecycle email, push) is
 *     re-engagement, not acquisition. Those sources never claim acquisition.
 *
 * Privacy: only values from the static lists below, or a campaign id matching
 * CAMPAIGN_ID_RE, ever leave the device. Raw referrer strings, URLs, click ids,
 * web-handoff and referral codes are never stored or sent. No amounts, no email.
 *
 * KEEP IN STEP with supabase/migrations/20261010152745_profiles_acquisition_attribution.sql
 * (the allowed methods / confidences and the rank table);
 * __tests__/installAttributionMigration.test.ts fails when they drift.
 */

import { canonicalTouchKey } from './attributionKeys';
import { CAMPAIGN_ID_MAX, CAMPAIGN_ID_RE, cleanCampaignId } from './campaignIds';
import { UTM_MEDIUM_ALLOWLIST, UTM_SOURCE_ALLOWLIST } from './deepLinkAttribution';

export { CAMPAIGN_ID_MAX, CAMPAIGN_ID_RE, cleanCampaignId };

export const ATTRIBUTION_METHODS = [
    'play_install_referrer',
    'appsflyer',
    'deep_link',
    'web_handoff',
    'creator_code',
    'referral_code',
    // The person's own answer to "How did you hear about Stash?" (lib/plan/firstUseSource.ts). Low
    // confidence: memory is fuzzy, so it only ever beats 'unknown' and a store-organic Play signal.
    // The server accepts it since 20261102160000_acquisition_self_reported (applied 2 Nov 2026).
    'self_reported',
    'unknown',
] as const;
export type AttributionMethod = (typeof ATTRIBUTION_METHODS)[number];

export const ATTRIBUTION_CONFIDENCES = ['high', 'medium', 'low', 'unknown'] as const;
export type AttributionConfidence = (typeof ATTRIBUTION_CONFIDENCES)[number];

/** Sources that name a channel. 'unknown' means nothing was observed; 'other' a value outside this list. */
export const ATTRIBUTION_SOURCES: readonly string[] = [
    ...UTM_SOURCE_ALLOWLIST,
    'referral',
    'web_money_check',
    'google_play',
    'apple_search_ads',
    'meta',
    'google_ads',
    // Self-reported only (no link carries it).
    'ai_assistant',
    'unknown',
    'other',
];

export const ATTRIBUTION_MEDIUMS: readonly string[] = UTM_MEDIUM_ALLOWLIST;

/** Sources that reach an EXISTING install: re-engagement, never acquisition. */
export const ENGAGEMENT_SOURCES: readonly string[] = ['email', 'push', 'lifecycle'];

/** A deep link or conversion callback only claims acquisition this soon after install. */
export const ACQUISITION_WINDOW_DAYS = 7;

export interface AttributionTouch {
    source: string;
    medium: string | null;
    campaign: string | null;
    method: AttributionMethod;
    confidence: AttributionConfidence;
}

export interface StoredAttribution extends AttributionTouch {
    /** ISO time this exact touch was recorded on the device. */
    captured_at: string;
}

export const UNKNOWN_TOUCH: AttributionTouch = {
    source: 'unknown',
    medium: null,
    campaign: null,
    method: 'unknown',
    confidence: 'unknown',
};

// ─── Cleaning ────────────────────────────────────────────────────────────────

function lower(raw: unknown): string {
    return typeof raw === 'string' ? raw.trim().toLowerCase() : '';
}

/**
 * A campaign made safe to send: a marketing id, else a known server touch key
 * (lib/attributionKeys.ts), else 'other' for any value that is neither, null
 * when nothing was given.
 */
export function cleanCampaign(raw: unknown): string | null {
    if (typeof raw !== 'string' || raw.trim().length === 0) return null;
    return cleanCampaignId(raw) ?? canonicalTouchKey(raw) ?? 'other';
}

/** Hyphens and spaces fold to '_' so `google-play` and `paid social` match the lists. */
function foldKey(raw: unknown): string {
    return lower(raw).replace(/[\s-]+/g, '_');
}

export function cleanSource(raw: unknown): string | null {
    const value = foldKey(raw);
    if (value.length === 0) return null;
    return ATTRIBUTION_SOURCES.includes(value) ? value : 'other';
}

export function cleanMedium(raw: unknown): string | null {
    const value = foldKey(raw);
    if (value.length === 0) return null;
    return ATTRIBUTION_MEDIUMS.includes(value) ? value : 'other';
}

// ─── Sources of a touch ──────────────────────────────────────────────────────

function parseQuery(raw: string): Record<string, string> {
    const out: Record<string, string> = {};
    for (const pair of raw.split('&')) {
        if (pair.length === 0) continue;
        const eq = pair.indexOf('=');
        const key = (eq === -1 ? pair : pair.slice(0, eq)).trim().toLowerCase();
        let value = eq === -1 ? '' : pair.slice(eq + 1);
        try {
            value = decodeURIComponent(value.replace(/\+/g, ' '));
        } catch {
            value = '';
        }
        if (key.length > 0 && !(key in out)) out[key] = value;
    }
    return out;
}

/**
 * Google Play Install Referrer string → touch. Null when there is nothing to
 * learn (empty, `(not set)`, no utm keys). `utm_source=google-play&
 * utm_medium=organic` is what Play sends for an unlinked install: stored as a
 * low-confidence store-organic touch, so it can never beat a real campaign.
 */
export function touchFromInstallReferrer(raw: unknown): AttributionTouch | null {
    if (typeof raw !== 'string' || raw.trim().length === 0) return null;
    const q = parseQuery(raw.trim());
    const rawSource = lower(q.utm_source);
    if (rawSource.length === 0 || rawSource === '(not set)') return null;

    const source = cleanSource(rawSource) ?? 'other';
    const organicStore = source === 'google_play' && foldKey(q.utm_medium) === 'organic';
    const medium = lower(q.utm_medium) === '(not set)' ? null : cleanMedium(q.utm_medium);
    return {
        source,
        medium,
        campaign: cleanCampaign(q.utm_campaign),
        method: 'play_install_referrer',
        confidence: organicStore ? 'low' : 'high',
    };
}

/**
 * A deep link's utm → touch. Null for links with no utm_source or whose source
 * is a re-engagement channel (email, push, lifecycle).
 */
export function touchFromDeepLink(link: {
    utm_source: string | null;
    utm_medium?: string | null;
    utm_campaign: string | null;
}): AttributionTouch | null {
    const source = cleanSource(link.utm_source);
    if (source === null || ENGAGEMENT_SOURCES.includes(source)) return null;
    return {
        source,
        medium: cleanMedium(link.utm_medium),
        campaign: link.utm_campaign === null ? null : cleanCampaign(link.utm_campaign),
        method: 'deep_link',
        confidence: 'medium',
    };
}

/**
 * A code the person redeemed or a hand-off they opened. Their own action, so
 * the strongest evidence there is. A creator code is a public promo code and
 * rides along as the campaign (letters and digits only); a referral or web
 * hand-off code is never sent.
 */
export function touchFromCode(kind: 'creator' | 'referral' | 'web_handoff', creatorCode?: string | null): AttributionTouch {
    if (kind === 'creator') {
        const code = typeof creatorCode === 'string' ? creatorCode.trim().toUpperCase() : '';
        return {
            source: 'creator',
            medium: 'creator',
            campaign: /^[A-Z0-9]{2,24}$/.test(code) ? code : null,
            method: 'creator_code',
            confidence: 'high',
        };
    }
    if (kind === 'referral') {
        return { source: 'referral', medium: 'referral', campaign: null, method: 'referral_code', confidence: 'high' };
    }
    return { source: 'web_money_check', medium: 'web', campaign: null, method: 'web_handoff', confidence: 'high' };
}

/**
 * "How did you hear about Stash?" answered with one of the closed chips (lib/plan/firstUseSource.ts,
 * asked at the account step and, as a fallback, on the first-use card). The answer becomes the
 * source: a "Creator code" answer is the `creator` channel (no code rides along: the person did not
 * type one here), "App Store search" is `app_store`. Null for "Prefer not to say" or anything that
 * is not a chip, so a non-answer never touches the record ('other' still counts: it is an answer).
 */
export function touchFromSelfReport(answer: unknown): AttributionTouch | null {
    const key = foldKey(answer);
    if (key.length === 0 || key === 'prefer_not_to_say' || key === 'unknown') return null;
    const source = key === 'creator_code' ? 'creator' : cleanSource(key);
    if (source === null) return null;
    return { source, medium: null, campaign: null, method: 'self_reported', confidence: 'low' };
}

// ─── Merging ─────────────────────────────────────────────────────────────────

const CONFIDENCE_WEIGHT: Record<AttributionConfidence, number> = { high: 3, medium: 2, low: 1, unknown: 0 };
const METHOD_WEIGHT: Record<AttributionMethod, number> = {
    creator_code: 4,
    referral_code: 4,
    web_handoff: 4,
    play_install_referrer: 3,
    appsflyer: 2,
    deep_link: 1,
    // Low confidence + 4 = 14: above a store-organic Play referrer (low + 3 = 13), below any tagged link
    // (deep link 21, Play campaign 33) or code (34). Someone who saw a TikTok then searched Play is still a
    // TikTok install; a link or code they actually used always wins.
    self_reported: 4,
    unknown: 0,
};

/**
 * Evidence strength: confidence first, then how direct the method is. A touch
 * replaces the stored one only when its rank is strictly higher, so the first
 * touch of equal strength is kept. supabase record_acquisition() uses the same
 * table (migration 20261010152745).
 */
export function touchRank(touch: Pick<AttributionTouch, 'method' | 'confidence'>): number {
    if (touch.method === 'unknown' || touch.confidence === 'unknown') return 0;
    return CONFIDENCE_WEIGHT[touch.confidence] * 10 + METHOD_WEIGHT[touch.method];
}

export function mergeTouch(
    current: StoredAttribution | null,
    incoming: AttributionTouch,
    now: Date,
): { next: StoredAttribution; changed: boolean } {
    if (current !== null && touchRank(incoming) <= touchRank(current)) {
        return { next: current, changed: false };
    }
    return { next: { ...incoming, captured_at: now.toISOString() }, changed: true };
}

/** A deep link or conversion callback may claim acquisition only this soon after install. */
export function withinAcquisitionWindow(installedAt: Date | null, now: Date): boolean {
    if (installedAt === null) return true;
    const ageMs = now.getTime() - installedAt.getTime();
    return ageMs <= ACQUISITION_WINDOW_DAYS * 24 * 60 * 60 * 1000;
}

/** Whole days between install and capture; null when the install time is unknown or in the future. */
export function captureLagDays(installedAt: Date | null, now: Date): number | null {
    if (installedAt === null) return null;
    const ms = now.getTime() - installedAt.getTime();
    return ms < 0 ? null : Math.floor(ms / (24 * 60 * 60 * 1000));
}

/** Parse a stored record defensively; anything off-list reads as no record. */
export function parseStoredAttribution(raw: unknown): StoredAttribution | null {
    if (typeof raw !== 'string') return null;
    try {
        const value = JSON.parse(raw) as Partial<StoredAttribution> | null;
        if (!value || typeof value !== 'object') return null;
        if (!ATTRIBUTION_METHODS.includes(value.method as AttributionMethod)) return null;
        if (!ATTRIBUTION_CONFIDENCES.includes(value.confidence as AttributionConfidence)) return null;
        if (typeof value.source !== 'string' || typeof value.captured_at !== 'string') return null;
        return {
            source: cleanSource(value.source) ?? 'unknown',
            medium: value.medium ? cleanMedium(value.medium) : null,
            // Already cleaned when stored (a public creator code is not a campaign id), so only its shape is re-checked.
            campaign: typeof value.campaign === 'string' && /^[A-Za-z0-9_:]{1,40}$/.test(value.campaign) ? value.campaign : null,
            method: value.method as AttributionMethod,
            confidence: value.confidence as AttributionConfidence,
            captured_at: value.captured_at,
        };
    } catch {
        return null;
    }
}
