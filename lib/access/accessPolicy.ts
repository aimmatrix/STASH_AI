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

/**
 * The free weekly allowance of manual expenses after the free Pro ends (DECISIONS D26,
 * ALLOWANCE-SPEC-2026-10-25.md), as access_state's `expired_allowance` says it. `enabled` is the operator's
 * switch; `applies` is true only for a member whose grant has ended and who is enforced, so for anyone else
 * `remaining` is 0 and means nothing. `resetsAt` is the next Monday 00:00 Europe/London, in ms.
 */
export interface ExpiredAllowance {
    enabled: boolean;
    perWeek: number;
    applies: boolean;
    usedThisWeek: number;
    remaining: number;
    resetsAt: number;
}

export interface AccessServerState {
    /** Server clock at the time of the answer (ms). */
    serverNow: number;
    policyVersion: string | null;
    member: boolean;
    /**
     * The account is older than the pilot's cutoff (access_pilot_config.eligible_after): someone who has been using Stash
     * free, not a new sign-up. The start notice words itself for them ("You've been using Stash free"), and the
     * rest of the pilot treats them exactly like a new account. false when the server does not say (an older server).
     */
    existingAccount: boolean;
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
    /** The free weekly allowance for an expired member; null when the server does not say (an older server: today's strict rules). */
    expiredAllowance: ExpiredAllowance | null;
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
        existingAccount: raw.existing_account === true,
        eligibility: eligibility as AccessEligibility,
        startsEnabled: raw.starts_enabled !== false,
        enforcementEnabled: raw.enforcement_enabled === true,
        grantHours: validGrantHours(raw.grant_hours) ?? ACCESS_GRANT_HOURS,
        grant,
        experiment,
        entitled: raw.entitled === true,
        independentEntitlement: raw.independent_entitlement === true,
        coreEnforced: raw.core_enforced === true,
        expiredAllowance: parseExpiredAllowance(raw.expired_allowance),
    };
}

/** The most manual expenses a week the operator can set (access_pilot_config CHECK 1 to 20). */
export const ALLOWANCE_MAX_PER_WEEK = 20;
const WEEK_MS = 7 * 86_400_000;

const wholeCount = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null);

/**
 * Validate access_state's `expired_allowance`. Anything the app cannot rely on (no weekly number, a number outside the
 * config's range, no reset time) is null: the app then keeps today's strict rules and promises nothing, which is never
 * more than the server allows.
 */
export function parseExpiredAllowance(raw: unknown): ExpiredAllowance | null {
    if (!isObj(raw)) return null;
    const perWeek = wholeCount(raw.per_week);
    const resetsAt = ms(raw.resets_at);
    if (perWeek === null || perWeek < 1 || perWeek > ALLOWANCE_MAX_PER_WEEK || resetsAt === null) return null;
    const applies = raw.applies === true;
    const used = wholeCount(raw.used_this_week) ?? 0;
    const remaining = wholeCount(raw.remaining) ?? Math.max(0, perWeek - used);
    return {
        enabled: raw.enabled === true,
        perWeek,
        applies,
        usedThisWeek: used,
        // The server says 0 unless the allowance applies; the app never trusts more than that, or more than the week holds.
        remaining: applies ? Math.min(remaining, perWeek) : 0,
        resetsAt,
    };
}

/** London wall-clock parts of an instant (weekday 0 = Sunday), or null when this runtime has no time-zone data. */
function londonParts(at: number): { weekday: number; hour: number; minute: number } | null {
    try {
        const parts = new Intl.DateTimeFormat('en-GB', {
            timeZone: 'Europe/London', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
        }).formatToParts(new Date(at));
        const get = (type: string) => parts.find(p => p.type === type)?.value ?? '';
        const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'));
        const hour = Number(get('hour')) % 24; // some engines write midnight as 24
        const minute = Number(get('minute'));
        return weekday < 0 || !Number.isFinite(hour) || !Number.isFinite(minute) ? null : { weekday, hour, minute };
    } catch {
        return null;
    }
}

/**
 * The first Monday 00:00 Europe/London strictly after `after`: the moment a new allowance week begins. Walks back to
 * London midnight and forward to the Monday, then moves by the hour a clock change adds or takes away. Falls back to
 * exactly seven days on where the runtime has no time-zone data.
 */
export function nextLondonWeekStart(after: number): number {
    const p = londonParts(after);
    if (!p) return after + WEEK_MS;
    const daysToMonday = ((8 - p.weekday) % 7) || 7;
    const minuteStart = after - (after % 60_000);
    const guess = minuteStart - (p.hour * 60 + p.minute) * 60_000 + daysToMonday * 86_400_000;
    for (const candidate of [guess, guess + 3_600_000, guess - 3_600_000]) {
        const c = londonParts(candidate);
        if (c && c.weekday === 1 && c.hour === 0 && c.minute === 0 && candidate > after) return candidate;
    }
    return after + WEEK_MS;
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

/** What the allowance means for one expired member right now (see expiredAllowanceView). */
export interface AllowanceView {
    perWeek: number;
    /** Free expenses left this week; 0 once they are used up. */
    remaining: number;
    /** When the count comes back (ms). */
    resetsAt: number;
}

/**
 * The allowance as it stands at `now`. When the week the answer counted has ended (the app stayed open over the
 * Sunday midnight, or the answer is a cached one read offline) the new week has begun and none of it is used; the
 * server still counts, and a refusal ("allowance_used") settles any difference. Only for an allowance that applies.
 */
export function allowanceAt(allowance: ExpiredAllowance, now: number): ExpiredAllowance {
    if (now < allowance.resetsAt) return allowance;
    let resetsAt = allowance.resetsAt;
    for (let i = 0; i < 60 && resetsAt <= now; i += 1) resetsAt = nextLondonWeekStart(resetsAt);
    return { ...allowance, usedThisWeek: 0, remaining: allowance.applies ? allowance.perWeek : 0, resetsAt };
}

/**
 * THE derived view of the free weekly allowance (D26). The gate (requireAccess), the quiet line / banner / membership
 * screen (access.expiredAllowance) and the toast's count (noteAllowanceUsed) all read this one function, so they can
 * never disagree about how many are left. From the server's last answer (live or cached):
 *   1. the week it counted is rolled over when it has ended (allowanceAt);
 *   2. an answer read BEFORE the grant ended (the app stayed open through the end, or it is a cached one) says the
 *      allowance does not apply yet. The member is expired now, and from the first expense the server counts the week,
 *      so it applies with the week's count. If the server disagrees, its refusal settles it;
 *   3. `queued`: free expenses already spoken for on this phone, waiting in the offline queue (countQueuedAllowanceUses).
 *      The server has not counted them, but takes a slot for each when it receives them, so they come off the remaining.
 * `queued: 0` (the default) is the SERVER'S room: what a flush of kept rows may rely on, and the base a save counts down.
 */
export function derivedAllowance(input: {
    state: AccessServerState | null;
    phase: AccessPhase;
    now: number;
    queued?: number;
}): ExpiredAllowance | null {
    const { state, phase, now } = input;
    const answered = state?.expiredAllowance;
    if (!state || !answered) return null;
    let current = allowanceAt(answered, now);
    if (!current.applies && phase === 'expired' && state.entitled && !state.independentEntitlement) {
        current = { ...current, applies: true, remaining: Math.max(0, current.perWeek - current.usedThisWeek) };
    }
    const waiting = Math.max(0, Math.floor(input.queued ?? 0));
    if (waiting > 0 && current.applies) {
        current = {
            ...current,
            usedThisWeek: Math.min(current.perWeek, current.usedThisWeek + waiting),
            remaining: Math.max(0, current.remaining - waiting),
        };
    }
    return current;
}

/** One more free expense taken (a save went through): the count the app shows before the server is asked again. */
export function consumeAllowance(allowance: ExpiredAllowance, now: number): ExpiredAllowance {
    const current = allowanceAt(allowance, now);
    return { ...current, usedThisWeek: current.usedThisWeek + 1, remaining: Math.max(0, current.remaining - 1) };
}

/**
 * The number the copy may promise ("add {count} expenses a week"): the operator's switch is on AND the server is
 * enforcing (with enforcement off nothing is restricted, so there is nothing to promise). null = promise nothing.
 */
export function allowancePromise(allowance: ExpiredAllowance | null | undefined, enforcementEnabled: boolean | undefined): number | null {
    return allowance && allowance.enabled && enforcementEnabled === true ? allowance.perWeek : null;
}

/**
 * The allowance for a member who is expired NOW and whom it applies to, or null (switch off, an older server,
 * enforcement off, not expired, a stale answer from before the grant ended). null means today's strict behaviour,
 * byte for byte.
 */
export function expiredAllowanceView(
    phase: AccessPhase,
    enforcementEnabled: boolean | undefined,
    allowance: ExpiredAllowance | null | undefined,
): AllowanceView | null {
    if (phase !== 'expired' || enforcementEnabled !== true || !allowance || !allowance.enabled || !allowance.applies) return null;
    return { perWeek: allowance.perWeek, remaining: allowance.remaining, resetsAt: allowance.resetsAt };
}

/**
 * The door for the Quick Expense "Expense" save (and nothing else): the core-write door, except that an expired member
 * with free expenses left this week may add one. The server counts and decides; this only avoids a refusal it would give.
 */
export function manualExpenseDoor(phase: AccessPhase, serverEnforces: boolean, allowance: ExpiredAllowance | null | undefined): AccessDoor {
    const door = capabilitiesFor(phase, serverEnforces).coreWrite;
    if (door !== 'subscribe') return door;
    const view = expiredAllowanceView(phase, serverEnforces, allowance);
    return view && view.remaining > 0 ? 'allow' : door;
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
