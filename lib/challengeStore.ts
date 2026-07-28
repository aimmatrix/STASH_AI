// lib/challengeStore.ts
//
// The I/O half of group challenges. All maths is pure and lives in
// lib/challenges.ts.
//
// Three things worth knowing before editing:
//
//  1. MISSING-TABLE TOLERANCE. Migration 20260728160000_challenges.sql is
//     applied by the user, not by the client. Until it lands every read here
//     returns empty instead of throwing, so shipping the client first is safe —
//     the feature is simply dormant. `isMissingTableError` is the one place
//     that rule lives (same arrangement as lib/runwayStore.ts).
//
//     Returning empty is not enough on its own: "the migration is missing" and
//     "you are in no challenges" are the same value, and a UI that cannot tell
//     them apart advertises a feature that cannot work. `challengesAvailable()`
//     below is the signal that separates them — surfaces MUST gate on it rather
//     than inferring availability from an empty list.
//
//  2. NEVER SELECT `spent`. Day results are read from the
//     `challenge_day_results` view, which does not expose the column, and
//     `authenticated` has no grant on it anyway — a stray `select('spent')`
//     returns a permission error, not a number. Do not "fix" that by adding a
//     grant; see the migration header for why the column boundary exists.
//
//  3. WRITES ARE RPC-SHAPED. Creating, joining and self-reporting all go
//     through SECURITY DEFINER functions because each one enforces something a
//     client cannot be trusted with (the free-tier cap, the invite code, the
//     member cap, and keeping `spent` NULL on a self-report).

import { supabase } from './supabase';
import { invokeAuthedFunction } from './functionAuth';
import {
    type ChallengeDayResult,
    type ChallengeMemberRecord,
    type ChallengeRecord,
    type ChallengeTemplate,
} from './challenges';

const CHALLENGE_COLS =
    'id, creator_id, template, name, cap_amount, category, currency, start_date, end_date, invite_code, status, created_at';
const MEMBER_COLS = 'challenge_id, user_id, joined_at, status, runway_id, pct_remaining';
const DAY_COLS = 'challenge_id, user_id, day, passed, self_reported';
const MESSAGE_COLS = 'id, challenge_id, sender_id, kind, body, created_at';

/**
 * True for the "table doesn't exist" / "schema cache miss" errors Postgres and
 * PostgREST raise before the migration is applied. Anything else is a real
 * failure and must surface.
 */
function isMissingTableError(
    error: { code?: string | null; message?: string | null } | null,
): boolean {
    if (!error) return false;
    if (error.code === '42P01' || error.code === 'PGRST205') return true;
    const msg = (error.message ?? '').toLowerCase();
    return msg.includes('does not exist') || msg.includes('schema cache');
}

// ─── Availability ────────────────────────────────────────────────────────────
//
// Whether the challenges schema exists at all. Cached for the lifetime of the
// JS context: applying a migration restarts nothing on the client, but it is a
// deliberate act by the user, and a stale `false` costs one app reload rather
// than a wrong number. `resetChallengesAvailability()` exists for tests and for
// the sign-out path, where the next account deserves a clean probe.

let availabilityCache: boolean | null = null;
let availabilityInFlight: Promise<boolean> | null = null;

/** Record what a real query just told us, so the probe is usually free. */
function noteAvailability(available: boolean): void {
    availabilityCache = available;
}

/** Clear the cached probe. Called on sign-out and by tests. */
export function resetChallengesAvailability(): void {
    availabilityCache = null;
    availabilityInFlight = null;
}

/**
 * True when the challenges tables exist. Never throws.
 *
 * Surfaces that offer challenges — the Friends entry row, the hub's create and
 * join affordances — must gate on this. An empty challenge list means nothing
 * on its own: it is equally what a brand-new user sees.
 */
export async function challengesAvailable(): Promise<boolean> {
    if (availabilityCache !== null) return availabilityCache;
    if (availabilityInFlight) return availabilityInFlight;

    availabilityInFlight = (async () => {
        try {
            // head+count touches no rows; RLS returning zero rows is still a
            // successful query, which is exactly the "table exists" signal.
            const { error } = await supabase
                .from('challenges')
                .select('id', { count: 'exact', head: true })
                .limit(1);
            // A non-missing-table error (offline, auth) is not proof of absence:
            // stay unknown so the next call retries rather than hiding the
            // feature for the rest of the session over a dropped connection.
            if (error) {
                if (isMissingTableError(error)) {
                    noteAvailability(false);
                    return false;
                }
                return true;
            }
            noteAvailability(true);
            return true;
        } catch {
            return true;
        } finally {
            availabilityInFlight = null;
        }
    })();

    return availabilityInFlight;
}

/**
 * Pull the slug out of a `raise exception 'free_challenge_limit'`. Postgres
 * prefixes the message, and the RPCs use bare slugs (plus `validation_failed:
 * detail`), so the first token is the routable code.
 */
export function challengeErrorCode(error: { message?: string | null } | null): string {
    const msg = (error?.message ?? '').trim();
    if (!msg) return 'unknown_error';
    const match = msg.match(/([a-z_]+)(?::|$)/);
    return match?.[1] ?? 'unknown_error';
}

// ─── Types crossing the wire ─────────────────────────────────────────────────

export interface ChallengeMessage {
    id: string;
    challenge_id: string;
    sender_id: string | null;
    kind: 'user' | 'system';
    body: string;
    created_at: string;
}

export interface ChallengePreview {
    id: string;
    template: ChallengeTemplate;
    name: string;
    cap_amount: number | null;
    category: string | null;
    currency: string;
    start_date: string;
    end_date: string;
    status: string;
    member_count: number;
    creator_name: string | null;
    already_in: boolean;
}

export interface MemberProfile {
    id: string;
    nickname: string | null;
    username: string | null;
    full_name: string | null;
    email_prefix: string | null;
    avatar_url: string | null;
}

export interface CreateChallengeInput {
    template: ChallengeTemplate;
    name: string;
    currency: string;
    startDate: string;
    endDate: string;
    capAmount?: number | null;
    category?: string | null;
    runwayId?: string | null;
}

export type StoreResult<T> = { ok: true; data: T } | { ok: false; code: string };

// ─── Reads ───────────────────────────────────────────────────────────────────

/** Every challenge the user is still in, newest first. Never throws. */
export async function fetchMyChallenges(userId: string): Promise<ChallengeRecord[]> {
    if (!userId) return [];
    try {
        // Two hops rather than an embedded select: `challenge_members` is the
        // table RLS keys off, and an embed would make the failure mode ("you
        // see nothing") indistinguishable from "you are in nothing".
        const { data: memberRows, error: memberErr } = await supabase
            .from('challenge_members')
            .select('challenge_id')
            .eq('user_id', userId)
            .neq('status', 'left');
        if (memberErr) {
            if (isMissingTableError(memberErr)) {
                noteAvailability(false);
                return [];
            }
            console.error('[challengeStore] members fetch failed', memberErr);
            return [];
        }
        // The query succeeded, so the schema is there — record it and save the
        // hub a second round-trip.
        noteAvailability(true);
        const ids = (memberRows ?? []).map(r => (r as { challenge_id: string }).challenge_id);
        if (ids.length === 0) return [];

        const { data, error } = await supabase
            .from('challenges')
            .select(CHALLENGE_COLS)
            .in('id', ids)
            .order('created_at', { ascending: false });
        if (error) {
            if (isMissingTableError(error)) {
                noteAvailability(false);
                return [];
            }
            console.error('[challengeStore] challenges fetch failed', error);
            return [];
        }
        return (data ?? []).map(hydrateChallenge);
    } catch (err) {
        console.error('[challengeStore] fetchMyChallenges threw', err);
        return [];
    }
}

/** How many active challenges this user has CREATED — the free-tier counter. */
export async function countActiveCreated(userId: string): Promise<number> {
    if (!userId) return 0;
    try {
        const { count, error } = await supabase
            .from('challenges')
            .select('id', { count: 'exact', head: true })
            .eq('creator_id', userId)
            .eq('status', 'active');
        if (error) return 0;
        return count ?? 0;
    } catch {
        return 0;
    }
}

export async function fetchChallenge(challengeId: string): Promise<ChallengeRecord | null> {
    if (!challengeId) return null;
    try {
        const { data, error } = await supabase
            .from('challenges')
            .select(CHALLENGE_COLS)
            .eq('id', challengeId)
            .maybeSingle();
        if (error || !data) return null;
        return hydrateChallenge(data);
    } catch {
        return null;
    }
}

export async function fetchMembers(challengeId: string): Promise<ChallengeMemberRecord[]> {
    if (!challengeId) return [];
    try {
        const { data, error } = await supabase
            .from('challenge_members')
            .select(MEMBER_COLS)
            .eq('challenge_id', challengeId)
            .order('joined_at', { ascending: true });
        if (error || !data) return [];
        return data.map(row => ({
            ...(row as unknown as ChallengeMemberRecord),
            pct_remaining:
                (row as { pct_remaining: unknown }).pct_remaining == null
                    ? null
                    : Number((row as { pct_remaining: unknown }).pct_remaining),
        }));
    } catch {
        return [];
    }
}

/**
 * Pass/fail strips for the whole roster, read from the amount-free view. The
 * one query in this file that every member runs against everyone else's data —
 * and the reason that view exists.
 */
export async function fetchDayResults(challengeId: string): Promise<ChallengeDayResult[]> {
    if (!challengeId) return [];
    try {
        const { data, error } = await supabase
            .from('challenge_day_results')
            .select(DAY_COLS)
            .eq('challenge_id', challengeId);
        if (error || !data) return [];
        return data as unknown as ChallengeDayResult[];
    } catch {
        return [];
    }
}

/** Display names/avatars for a roster. Reuses the existing shared-surface RPC. */
export async function fetchMemberProfiles(userIds: string[]): Promise<Map<string, MemberProfile>> {
    const out = new Map<string, MemberProfile>();
    const ids = [...new Set(userIds.filter(Boolean))];
    if (ids.length === 0) return out;
    try {
        const { data, error } = await supabase.rpc('get_member_profiles', { p_user_ids: ids });
        if (error || !data) return out;
        for (const row of data as MemberProfile[]) out.set(row.id, row);
        return out;
    } catch {
        return out;
    }
}

// ─── Writes ──────────────────────────────────────────────────────────────────

/**
 * Create a challenge. The RPC mints the invite code, enforces the free-tier
 * cap and adds the creator to the roster, so a failure here is always a real
 * decision the server made — surface its code rather than retrying.
 */
export async function createChallenge(
    input: CreateChallengeInput,
): Promise<StoreResult<ChallengeRecord>> {
    try {
        const { data, error } = await supabase.rpc('create_challenge', {
            p_template: input.template,
            p_name: input.name.trim(),
            p_currency: input.currency,
            p_start_date: input.startDate,
            p_end_date: input.endDate,
            p_cap_amount: input.capAmount ?? null,
            p_category: input.category ?? null,
            p_runway_id: input.runwayId ?? null,
        });
        if (error) return { ok: false, code: challengeErrorCode(error) };
        const row = Array.isArray(data) ? data[0] : data;
        if (!row) return { ok: false, code: 'unknown_error' };
        return { ok: true, data: hydrateChallenge(row as Record<string, unknown>) };
    } catch {
        return { ok: false, code: 'network_error' };
    }
}

/** What an invitee sees before joining. RLS cannot show them the row yet. */
export async function previewChallenge(code: string): Promise<StoreResult<ChallengePreview>> {
    const clean = (code ?? '').trim().toUpperCase();
    if (!clean) return { ok: false, code: 'challenge_not_found' };
    try {
        const { data, error } = await supabase.rpc('get_challenge_preview', { p_code: clean });
        if (error) return { ok: false, code: challengeErrorCode(error) };
        const row = Array.isArray(data) ? data[0] : data;
        if (!row) return { ok: false, code: 'challenge_not_found' };
        const preview = row as ChallengePreview;
        return {
            ok: true,
            data: {
                ...preview,
                cap_amount: preview.cap_amount == null ? null : Number(preview.cap_amount),
            },
        };
    } catch {
        return { ok: false, code: 'network_error' };
    }
}

export async function joinChallenge(
    code: string,
    runwayId?: string | null,
): Promise<StoreResult<string>> {
    try {
        const { data, error } = await supabase.rpc('join_challenge_by_code', {
            p_code: (code ?? '').trim().toUpperCase(),
            p_runway_id: runwayId ?? null,
        });
        if (error) return { ok: false, code: challengeErrorCode(error) };
        if (typeof data !== 'string') return { ok: false, code: 'unknown_error' };
        return { ok: true, data };
    } catch {
        return { ok: false, code: 'network_error' };
    }
}

/**
 * "Did you make it today?" for members with no linked bank. Writes `passed`
 * and flags the day self-reported; `spent` stays NULL server-side.
 */
export async function selfReportDay(
    challengeId: string,
    day: string,
    passed: boolean,
): Promise<StoreResult<true>> {
    try {
        const { error } = await supabase.rpc('challenge_self_report', {
            p_challenge_id: challengeId,
            p_day: day,
            p_passed: passed,
        });
        if (error) return { ok: false, code: challengeErrorCode(error) };
        return { ok: true, data: true };
    } catch {
        return { ok: false, code: 'network_error' };
    }
}

/**
 * Leaving is one tap and unceremonious: flip your own row to 'left'. No
 * confirmation ritual, no message to the group, nothing to explain.
 */
export async function leaveChallenge(
    challengeId: string,
    userId: string,
): Promise<StoreResult<true>> {
    try {
        const { error } = await supabase
            .from('challenge_members')
            .update({ status: 'left' })
            .eq('challenge_id', challengeId)
            .eq('user_id', userId);
        if (error) return { ok: false, code: challengeErrorCode(error) };
        return { ok: true, data: true };
    } catch {
        return { ok: false, code: 'network_error' };
    }
}

/** Creator closes a finished challenge, which frees their free-tier slot. */
export async function closeChallenge(
    challengeId: string,
    status: 'completed' | 'cancelled' = 'completed',
): Promise<StoreResult<true>> {
    try {
        const { error } = await supabase
            .from('challenges')
            .update({ status })
            .eq('id', challengeId);
        if (error) return { ok: false, code: challengeErrorCode(error) };
        return { ok: true, data: true };
    } catch {
        return { ok: false, code: 'network_error' };
    }
}

// ─── Invites ─────────────────────────────────────────────────────────────────

/**
 * Fire-and-forget push to friends the creator picked. Best-effort by design:
 * the challenge and its code already exist, so a failed push costs the group
 * nothing but a shared link.
 */
export async function notifyChallengeInvite(
    challengeId: string,
    recipientIds: string[],
): Promise<void> {
    const ids = [...new Set(recipientIds.filter(Boolean))];
    if (ids.length === 0) return;
    try {
        await invokeAuthedFunction('notify-challenge-invite', {
            body: { challenge_id: challengeId, recipient_ids: ids },
        });
    } catch {
        // Best-effort: the invite code is still shareable.
    }
}

// ─── Chat ────────────────────────────────────────────────────────────────────

export async function fetchChallengeMessages(
    challengeId: string,
    limit = 100,
): Promise<ChallengeMessage[]> {
    if (!challengeId) return [];
    try {
        const { data, error } = await supabase
            .from('challenge_messages')
            .select(MESSAGE_COLS)
            .eq('challenge_id', challengeId)
            .order('created_at', { ascending: false })
            .limit(limit);
        if (error || !data) return [];
        // Query newest-first for the LIMIT, render oldest-first.
        return (data as unknown as ChallengeMessage[]).slice().reverse();
    } catch {
        return [];
    }
}

export async function sendChallengeMessage(
    challengeId: string,
    senderId: string,
    body: string,
): Promise<StoreResult<ChallengeMessage>> {
    const text = body.trim();
    if (!text) return { ok: false, code: 'validation_failed' };
    try {
        const { data, error } = await supabase
            .from('challenge_messages')
            .insert({ challenge_id: challengeId, sender_id: senderId, kind: 'user', body: text })
            .select(MESSAGE_COLS)
            .single();
        if (error || !data) return { ok: false, code: challengeErrorCode(error) };
        return { ok: true, data: data as unknown as ChallengeMessage };
    } catch {
        return { ok: false, code: 'network_error' };
    }
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function hydrateChallenge(row: Record<string, unknown>): ChallengeRecord {
    return {
        ...(row as unknown as ChallengeRecord),
        cap_amount: row.cap_amount == null ? null : Number(row.cap_amount),
    };
}
