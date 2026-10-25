// lib/access/accessPolicy.ts
//
// The free-access pilot (14 days, policy fourteen_day_v1) as the app sees it (docs/implementation/stash-experience/
// ACCESS-MATRIX.md). Pure: no React, no native modules, no network, so every
// rule here is unit-tested against fixed clocks.
//
// The server is the authority (access_state / access_core_enforced in
// supabase/migrations/20261023120000_seven_day_access_pilot.sql). This module
// only turns its answer into what to show and which door to open, and must
// never grant anything the server would refuse. Loading and unknown are
// separate from expired: a slow network must not flash a paywall at a payer.

import { calendarDaysBetween } from '../../utils/calendarDays';

/** The policy's length when the server has not said (access_state.grant_hours wins). */
export const ACCESS_GRANT_HOURS = 336;
export const ACCESS_GRANT_MS = ACCESS_GRANT_HOURS * 3_600_000;
/**
 * The price first appears in the last 3 days (DECISIONS D16): before that the
 * free access says only that it is free and when it ends, so nobody meets a
 * price before Stash has been useful to them.
 */
export const ACCESS_ENDING_SOON_MS = 72 * 3_600_000;
/**
 * The access-period recap opens this long before the end (N01), so the person's
 * own results sit next to the first price they see (DECISIONS D22): the same
 * moment the price appears (ACCESS_ENDING_SOON_MS).
 */
export const ACCESS_RECAP_LEAD_MS = 72 * 3_600_000;
/** The last day: the reminder "Free Stash Pro ends Friday at 12:00", the end time in the banner's title and the filled Keep Pro button. */
export const ACCESS_LAST_DAY_MS = 24 * 3_600_000;
/** The "first week" recap opens this long after the free access started (reminders, P7). */
export const ACCESS_FIRST_WEEK_MS = 7 * 86_400_000;
/**
 * When an access answer that may still turn into "eligible" (the store country
 * not read yet, the profile row not written yet, the email not confirmed yet)
 * is asked again: 3 s, 10 s, 30 s, then it settles. Also on reconnect.
 */
export const ACCESS_RETRY_DELAYS_MS: readonly number[] = [3_000, 10_000, 30_000];
/** A cached server answer may stand in for the network for this long. */
export const ACCESS_CACHE_MAX_AGE_MS = 72 * 3_600_000;

export const ACCESS_ELIGIBILITY = [
    'eligible', 'member', 'unauthenticated', 'anonymous', 'verification_required', 'profile_pending',
    'enrollment_closed', 'not_new', 'internal', 'has_access', 'previous_subscriber', 'already_used',
    'storefront_unknown', 'unsupported_storefront', 'full',
] as const;
export type AccessEligibility = (typeof ACCESS_ELIGIBILITY)[number];

export type AccessArm = 'A' | 'B';

export interface AccessGrant {
    id: string;
    startedAt: number;
    endsAt: number;
}

export interface AccessExperiment {
    key: string;
    arm: AccessArm;
    offerConfigVersion: string;
    products: { ios?: string; android?: string };
}

export interface AccessServerState {
    /** Server clock at the time of the answer (ms). */
    serverNow: number;
    policyVersion: string | null;
    member: boolean;
    eligibility: AccessEligibility;
    startsEnabled: boolean;
    enforcementEnabled: boolean;
    /** The policy's grant length (hours) for a start that has not happened yet. */
    grantHours: number;
    grant: AccessGrant | null;
    experiment: AccessExperiment | null;
    /** Any valid entitlement in the database, the grant included. */
    entitled: boolean;
    /** An entitlement that is not this pilot's grant (paid, lifetime, gift…). */
    independentEntitlement: boolean;
    coreEnforced: boolean;
}

const ms = (v: unknown): number | null => {
    if (typeof v !== 'string' && typeof v !== 'number') return null;
    const t = typeof v === 'number' ? v : Date.parse(v);
    return Number.isFinite(t) ? t : null;
};
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Whole days, 3 to 30, as the config's CHECK allows; anything else is ignored. */
export function validGrantHours(v: unknown): number | null {
    return typeof v === 'number' && Number.isInteger(v) && v >= 72 && v <= 720 && v % 24 === 0 ? v : null;
}

/** Whole days of a grant (or of the policy, before a start), for "{days} days" copy. */
export function grantDays(grant: AccessGrant | null, grantHours: number = ACCESS_GRANT_HOURS): number {
    const hours = grant ? (grant.endsAt - grant.startedAt) / 3_600_000 : grantHours;
    return Math.max(1, Math.round(hours / 24));
}

/** Validate the access_state / prepare_access_offer payload. Anything malformed is null (unknown), never "expired". */
export function parseAccessState(raw: unknown): AccessServerState | null {
    if (!isObj(raw)) return null;
    const serverNow = ms(raw.server_now);
    const eligibility = raw.eligibility;
    if (serverNow === null || typeof eligibility !== 'string' || !(ACCESS_ELIGIBILITY as readonly string[]).includes(eligibility)) {
        return null;
    }
    let grant: AccessGrant | null = null;
    if (isObj(raw.grant)) {
        const startedAt = ms(raw.grant.started_at);
        const endsAt = ms(raw.grant.ends_at);
        if (typeof raw.grant.id !== 'string' || startedAt === null || endsAt === null || endsAt <= startedAt) return null;
        grant = { id: raw.grant.id, startedAt, endsAt };
    }
    let experiment: AccessExperiment | null = null;
    if (isObj(raw.experiment)) {
        const arm = raw.experiment.arm;
        if ((arm === 'A' || arm === 'B') && typeof raw.experiment.key === 'string') {
            const products = isObj(raw.experiment.products) ? raw.experiment.products : {};
            experiment = {
                key: raw.experiment.key,
                arm,
                offerConfigVersion: typeof raw.experiment.offer_config_version === 'string' ? raw.experiment.offer_config_version : 'unknown',
                products: {
                    ios: typeof products.ios === 'string' ? products.ios : undefined,
                    android: typeof products.android === 'string' ? products.android : undefined,
                },
            };
        }
    }
    return {
        serverNow,
        policyVersion: typeof raw.policy_version === 'string' ? raw.policy_version : null,
        member: raw.member === true,
        eligibility: eligibility as AccessEligibility,
        startsEnabled: raw.starts_enabled !== false,
        enforcementEnabled: raw.enforcement_enabled === true,
        grantHours: validGrantHours(raw.grant_hours) ?? ACCESS_GRANT_HOURS,
        grant,
        experiment,
        entitled: raw.entitled === true,
        independentEntitlement: raw.independent_entitlement === true,
        coreEnforced: raw.core_enforced === true,
    };
}

/**
 * The server's "now", estimated from the last answer plus a MONOTONIC clock
 * (performance.now / a test clock), so moving the device clock or time zone
 * can neither extend nor end access in the app (A07).
 */
export function estimateServerNow(state: AccessServerState, fetchedAtMono: number, monoNow: number): number {
    return state.serverNow + Math.max(0, monoNow - fetchedAtMono);
}

export type AccessPhase =
    | 'loading'       // nothing known yet
    | 'unknown'       // could not read and nothing cached
    | 'not_in_pilot'  // legacy rules
    | 'eligible'      // may be offered the free week (offer not viewed yet)
    | 'not_started'   // member, free week not started
    | 'active'
    | 'ending_soon'   // last 3 days of the free access: the price is shown
    | 'expired'       // free week over, nothing else valid
    | 'subscribed';   // a member with paid / other valid access

export interface AccessPhaseInput {
    state: AccessServerState | null;
    /** Estimated server time (estimateServerNow), ms. */
    now: number;
    /** RevenueCat says stash_ai_pro is active on this device right now. */
    storePro: boolean;
    loading: boolean;
}

/**
 * Answers that mean "not decided yet", not "no": the store country could not be
 * read, the profile row is not written yet, the email is not confirmed yet. The
 * app asks again (ACCESS_RETRY_DELAYS_MS) and never caches one as the answer,
 * so a slow first connection cannot leave a new person without their free Pro.
 */
const PENDING_ELIGIBILITY: readonly AccessEligibility[] = ['storefront_unknown', 'profile_pending', 'verification_required'];

export function isPendingAccessState(state: AccessServerState | null): boolean {
    return !!state && !state.member && PENDING_ELIGIBILITY.includes(state.eligibility);
}

export function resolveAccessPhase({ state, now, storePro, loading }: AccessPhaseInput): AccessPhase {
    if (!state) return loading ? 'loading' : 'unknown';
    // Starts paused (an operator switch): an eligible account is released to
    // legacy rules too, so nothing is offered that could not be started (A23).
    if (!state.member) return state.eligibility === 'eligible' && state.startsEnabled ? 'eligible' : 'not_in_pilot';
    if (storePro || state.independentEntitlement) return 'subscribed';
    // Starts paused: the server releases members who have not started (they
    // cannot start, so nothing may be asked of them) — legacy rules (A23).
    if (!state.grant) return state.startsEnabled ? 'not_started' : 'not_in_pilot';
    if (now < state.grant.endsAt) {
        return state.grant.endsAt - now <= ACCESS_ENDING_SOON_MS ? 'ending_soon' : 'active';
    }
    return 'expired';
}

/** What a door should do for a kind of work, given the phase. */
export type AccessDoor = 'allow' | 'start' | 'subscribe' | 'wait';

export interface AccessCapabilities {
    /** New ledger/plan/goal/bill records. Drafts are always kept. */
    coreWrite: AccessDoor;
    /** Scans, AI, voice, statement analysis: costly calls with no draft to keep. */
    premium: AccessDoor;
    /** Viewing, editing existing rows, CSV export, billing, account controls. */
    preserved: 'allow';
}

/**
 * `serverEnforces` mirrors access_pilot_config.enforcement_enabled. With it off
 * (soft pilot, or the operator's pause/rollback) the server refuses nothing, so
 * the app must not either: a member who has not started or whose week ended
 * keeps today's rules (A23, E12).
 */
export function capabilitiesFor(phase: AccessPhase, serverEnforces = true): AccessCapabilities {
    if (!serverEnforces && (phase === 'not_started' || phase === 'expired')) {
        return { coreWrite: 'allow', premium: 'allow', preserved: 'allow' };
    }
    switch (phase) {
        case 'not_in_pilot':
        case 'eligible':
        case 'active':
        case 'ending_soon':
        case 'subscribed':
            return { coreWrite: 'allow', premium: 'allow', preserved: 'allow' };
        case 'not_started':
            return { coreWrite: 'start', premium: 'start', preserved: 'allow' };
        case 'expired':
            return { coreWrite: 'subscribe', premium: 'subscribe', preserved: 'allow' };
        case 'loading':
        case 'unknown':
        default:
            // A manual entry is kept as a draft and the server decides on sync;
            // a scan or AI call would spend money on a promise we cannot check.
            return { coreWrite: 'allow', premium: 'wait', preserved: 'allow' };
    }
}

/**
 * What to do when the server refuses new work with 402 although this device let
 * it through (its state was behind). A member the store already calls Pro has a
 * purchase that has not reached the database yet: re-verify it on the server and
 * retry, never ask them to pay again (B08). Otherwise show the one way forward.
 */
export function refusalAction(phase: AccessPhase): 'reconcile' | 'start' | 'subscribe' {
    if (phase === 'subscribed') return 'reconcile';
    if (phase === 'not_started' || phase === 'eligible') return 'start';
    return 'subscribe';
}

/** Phases in which the pilot surfaces (banner, offer, recap, expiry) render. */
export function isPilotPhase(phase: AccessPhase): boolean {
    return phase === 'eligible' || phase === 'not_started' || phase === 'active' || phase === 'ending_soon' || phase === 'expired';
}

/** The access-period recap is open from 72 h before the end until 7 days after it (N01, D22). */
export function isAccessRecapOpen(grant: AccessGrant | null, now: number): boolean {
    if (!grant) return false;
    return now >= grant.endsAt - ACCESS_RECAP_LEAD_MS && now < grant.endsAt + 7 * 86_400_000;
}

/**
 * The "first week" recap: open from day 7 until the final recap takes over
 * (ACCESS_RECAP_LEAD_MS before the end). It shows what the person has set up so
 * far and never a price (the price first appears in the last 3 days, D16). A
 * grant too short to hold both has no first-week recap.
 */
export function isFirstWeekRecapOpen(grant: AccessGrant | null, now: number): boolean {
    if (!grant) return false;
    const opens = grant.startedAt + ACCESS_FIRST_WEEK_MS;
    const closes = grant.endsAt - ACCESS_RECAP_LEAD_MS;
    return opens < closes && now >= opens && now < closes;
}

/** Whole calendar days from now to the end date (local days, DST-safe); 0 on the last day, never negative. */
export function accessDaysLeft(grant: AccessGrant | null, now: number): number {
    if (!grant) return 0;
    return Math.max(0, calendarDaysBetween(new Date(now), new Date(grant.endsAt)));
}

/** True when 24 h or less remain (and the end has not passed). */
export function isLastDay(grant: AccessGrant | null, now: number): boolean {
    return !!grant && now < grant.endsAt && grant.endsAt - now <= ACCESS_LAST_DAY_MS;
}

/** The share of the grant still ahead, 0 to 1 (the Home ring). */
export function accessRemainingShare(grant: AccessGrant | null, now: number): number {
    if (!grant) return 0;
    const total = grant.endsAt - grant.startedAt;
    if (!(total > 0)) return 0;
    return Math.min(1, Math.max(0, (grant.endsAt - now) / total));
}

/** Whole hours left, floored, for screen-reader text; never negative. */
export function hoursLeft(grant: AccessGrant | null, now: number): number {
    if (!grant) return 0;
    return Math.max(0, Math.floor((grant.endsAt - now) / 3_600_000));
}

/**
 * The exact end, in the viewer's own time zone and language: "Friday 30 October, 12:00".
 * The instant is the server's; only the rendering is local. Across a DST change
 * the local clock time differs from the start time by an hour, which is the
 * truthful answer for N×24 elapsed hours (never "N midnights").
 */
export function formatAccessEnd(endsAt: number, locale: string, timeZone?: string): string {
    const d = new Date(endsAt);
    try {
        return new Intl.DateTimeFormat(locale, {
            weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hour12: false,
            ...(timeZone ? { timeZone } : {}),
        }).format(d);
    } catch {
        return d.toISOString().slice(0, 16).replace('T', ' ');
    }
}

/** "Fri 30 Oct" — the compact banner form. */
export function formatAccessEndShort(endsAt: number, locale: string, timeZone?: string): string {
    try {
        return new Intl.DateTimeFormat(locale, {
            weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false,
            ...(timeZone ? { timeZone } : {}),
        }).format(new Date(endsAt));
    } catch {
        return new Date(endsAt).toISOString().slice(0, 10);
    }
}

function fmt(endsAt: number, locale: string, options: Intl.DateTimeFormatOptions, timeZone: string | undefined, fallback: (d: Date) => string): string {
    const d = new Date(endsAt);
    try {
        return new Intl.DateTimeFormat(locale, { ...options, ...(timeZone ? { timeZone } : {}) }).format(d);
    } catch {
        return fallback(d);
    }
}

/** "Fri 6 Nov" — a date with no time (the Home line, the banner title, the timeline rows). */
export function formatAccessDay(ms: number, locale: string, timeZone?: string): string {
    return fmt(ms, locale, { weekday: 'short', day: 'numeric', month: 'short' }, timeZone, d => d.toISOString().slice(0, 10));
}

/** "Friday 6 November" — the notice's date card. */
export function formatAccessDateLong(ms: number, locale: string, timeZone?: string): string {
    return fmt(ms, locale, { weekday: 'long', day: 'numeric', month: 'long' }, timeZone, d => d.toISOString().slice(0, 10));
}

/** "Friday" — the reminder title ("Your free Stash Pro ends Friday"). */
export function formatAccessWeekday(ms: number, locale: string, timeZone?: string): string {
    return fmt(ms, locale, { weekday: 'long' }, timeZone, d => d.toISOString().slice(0, 10));
}

/** "12:00" — the local clock time of the end (24-hour, like formatAccessEnd). */
export function formatAccessTime(ms: number, locale: string, timeZone?: string): string {
    return fmt(ms, locale, { hour: '2-digit', minute: '2-digit', hour12: false }, timeZone, d => d.toISOString().slice(11, 16));
}

/** Where a start would land: now (server time) + the policy's hours. The server's answer replaces it. */
export function previewEnd(serverNow: number, grantHours: number = ACCESS_GRANT_HOURS): number {
    return serverNow + grantHours * 3_600_000;
}

/** Eligibility answers that deserve an explanation instead of silence on the offer screen. */
export function eligibilityMessage(e: AccessEligibility): string | null {
    switch (e) {
        case 'anonymous':
        case 'unauthenticated':
            return 'Create your account first so your free Pro and your records are kept safe.';
        case 'verification_required':
            return 'Confirm your email address and your free Pro starts.';
        case 'already_used':
            return 'This account has already had its free Pro.';
        case 'has_access':
            return 'You already have Stash Pro, so there is nothing to start.';
        case 'previous_subscriber':
            return 'Free Pro is for new members. Your subscription options are below.';
        case 'storefront_unknown':
            return "We couldn't check the prices for your App Store or Play Store country. Check your connection and try again.";
        case 'unsupported_storefront':
            return "Free Pro isn't available in your store country yet.";
        case 'enrollment_closed':
        case 'full':
            return 'Free Pro is paused right now. Nothing has changed on your account.';
        default:
            return null;
    }
}
