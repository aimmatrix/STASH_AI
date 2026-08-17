// lib/summerChallenge.ts
//
// Summer Challenge data layer — the ONLY place the client talks to the
// summer-* backend. Reads come from the summer-day / summer-submit edge
// functions; the single direct table write in the whole feature is the solo
// season join (summer_participants has a client INSERT policy for exactly
// that row shape — everything score-shaped is written server-side).
//
// Proof photos upload to the private `summer-proofs` bucket at
// `<userId>/<taskId>/<key>.jpg` — the first path segment is what storage RLS
// checks, and summer-submit re-checks the prefix server-side. Upload idiom
// (base64 → Uint8Array, best-effort delete on downstream failure) follows
// lib/choreProofs.ts.

import * as FileSystem from 'expo-file-system/legacy';
import { base64ToUint8Array } from './base64';
import { supabase } from './supabase';

const BUCKET = 'summer-proofs';
export const MAX_PROOF_BYTES = 8 * 1024 * 1024; // summer-submit rejects over 8MB

// ── Types (mirror summer-day / summer-submit responses) ─────────────────────

export type SummerTaskKind = 'photo' | 'selfie' | 'action' | 'squad_special';

export interface SummerTaskProgress {
    attempts: number;
    best_points: number;
    last_status: 'none' | 'approved' | 'rejected' | 'flagged';
}

export interface SummerTask {
    id: string;
    title: string;
    emoji: string;
    kind: SummerTaskKind;
    difficulty: 1 | 2 | 3;
    max_points: number;
    area_hint: string | null;
    budget_band_minor: string | null; // int4range literal, e.g. "[100,750)"
    meta: { rule?: { type: 'txn_count'; min: number } } | null;
    progress: SummerTaskProgress;
}

export interface SummerDayState {
    day_key: string;
    week_key: string;
    budget_minor: number;
    free_day: boolean;
    redos_used: number;
    redos_left: number;
    daily_max: number;
}

export interface SummerReferralState {
    code: string | null;
    points_each: number;
    week_cap: number;
    week_earned: number;
}

/**
 * Union of the shapes summer-day returns as the participant walks the funnel.
 *
 * `week_no` / `weeks_total` / `points_season` arrived with the hero points card
 * and are optional on purpose: a client running against a summer-day that has
 * not been redeployed yet must degrade to the pre-hero layout, not crash or
 * render zeros as if they were real totals.
 */
export interface SummerDayResponse {
    active: boolean;
    in_season?: boolean;
    joined?: boolean;
    banned_until?: string;
    season_start?: string;
    season_end?: string;
    week_no?: number;
    weeks_total?: number;
    mode?: 'solo' | 'squad';
    day?: SummerDayState;
    tasks?: SummerTask[];
    points_today?: number;
    points_week?: number;
    points_season?: number;
    referral?: SummerReferralState;
}

export interface SummerClaimResponse {
    claimed: boolean;
    progress?: { logged: number; needed: number };
    points_awarded?: number;
    points_today?: number | null;
    error?: string;
}

export interface SummerSubmitChecks {
    scene_match: number;
    selfie_present: boolean;
    people_count: number;
    screen_recapture: boolean;
    ai_generated_suspicion: number;
    gps: 'ok' | 'no_target' | 'missing' | 'outside';
    notes?: string;
}

export interface SummerSubmitResponse {
    status: 'approved' | 'rejected' | 'flagged';
    confidence: number;
    checks: SummerSubmitChecks;
    forced_redo: boolean;
    points: number;
    points_awarded: number;
    points_today: number | null;
    redos_left: number | null;
    error?: string;
}

// ── API ─────────────────────────────────────────────────────────────────────

function messageOf(err: unknown): string {
    return err instanceof Error ? err.message : String(err);
}

export async function fetchSummerDay(): Promise<SummerDayResponse> {
    const { data, error } = await supabase.functions.invoke<SummerDayResponse>('summer-day', {
        body: {},
    });
    if (error) throw new Error(messageOf(error));
    if (!data) throw new Error('Empty response from summer-day');
    return data;
}

/**
 * Enter the season solo. The INSERT policy requires exactly this shape
 * (own row, solo, T&Cs stamped); a duplicate join surfaces as a 23505 which
 * callers treat as already-joined.
 */
export async function joinSummerSolo(): Promise<void> {
    const { data: auth } = await supabase.auth.getUser();
    const userId = auth?.user?.id;
    if (!userId) throw new Error('Not signed in');
    const { error } = await supabase.from('summer_participants').insert({
        user_id: userId,
        mode: 'solo',
        tos_accepted_at: new Date().toISOString(),
    });
    if (error && error.code !== '23505') throw new Error(error.message);
}

export async function claimSummerTask(taskId: string): Promise<SummerClaimResponse> {
    const { data, error } = await supabase.functions.invoke<SummerClaimResponse>('summer-day', {
        body: { action: 'claim', task_id: taskId },
    });
    if (error) throw new Error(messageOf(error));
    if (!data) throw new Error('Empty response from summer-day');
    return data;
}

/**
 * Upload a just-captured proof photo. `attempt` keeps paths unique per redo
 * without leaning on timestamps the server would have to trust.
 */
export async function uploadSummerProof(
    taskId: string,
    localUri: string,
    attempt: number,
): Promise<{ path: string }> {
    const { data: auth } = await supabase.auth.getUser();
    const userId = auth?.user?.id;
    if (!userId) throw new Error('Not signed in');

    const b64 = await FileSystem.readAsStringAsync(localUri, {
        encoding: FileSystem.EncodingType.Base64,
    });
    if (!b64) throw new Error('Could not read the captured photo.');
    const bytes = base64ToUint8Array(b64);
    if (bytes.length > MAX_PROOF_BYTES) throw new Error('Photo is too large (max 8MB).');

    const key = `${attempt}-${Math.random().toString(36).slice(2, 8)}`;
    const path = `${userId}/${taskId}/${key}.jpg`;
    const { error } = await supabase.storage.from(BUCKET).upload(path, bytes, {
        contentType: 'image/jpeg',
        upsert: false,
    });
    if (error) throw new Error(error.message);
    return { path };
}

/** Best-effort cleanup when the upload landed but verification never did. */
export async function deleteSummerProof(path: string): Promise<void> {
    if (!path) return;
    try {
        await supabase.storage.from(BUCKET).remove([path]);
    } catch {
        // Never mask the error the caller is about to surface.
    }
}

export interface SubmitProofInput {
    taskId: string;
    photoPath: string;
    lat: number;
    lng: number;
    capturedAt: string; // ISO — stamped at shutter
}

export async function submitSummerProof(input: SubmitProofInput): Promise<SummerSubmitResponse> {
    const { data, error } = await supabase.functions.invoke<SummerSubmitResponse>('summer-submit', {
        body: {
            task_id: input.taskId,
            photo_path: input.photoPath,
            lat: input.lat,
            lng: input.lng,
            captured_at: input.capturedAt,
        },
    });
    if (error) {
        // Non-2xx: supabase-js wraps the response — pull the server's message
        // out so "redo pool used up" isn't presented as a mystery failure.
        const ctx = (error as { context?: Response }).context;
        if (ctx && typeof ctx.json === 'function') {
            try {
                const body = (await ctx.json()) as { error?: string };
                if (body?.error) throw new Error(body.error);
            } catch (e) {
                if (e instanceof Error && e.message) throw e;
            }
        }
        throw new Error(messageOf(error));
    }
    if (!data) throw new Error('Empty response from summer-submit');
    return data;
}

// ── Squads ──────────────────────────────────────────────────────────────────

export interface SquadMember {
    user_id: string;
    status: 'invited' | 'accepted';
    profile: { id: string; username: string | null; full_name: string | null } | null;
    week_points: number;
    is_you: boolean;
}

export interface SquadState {
    squad: {
        id: string;
        name: string;
        // Null once the creator deletes their account — the squad outlives them.
        created_by: string | null;
        week_key: string;
        week_points: number;
        members: SquadMember[];
    } | null;
    invites: {
        squad_id: string;
        squad_name: string;
        invited_by: { id: string; username: string | null; full_name: string | null } | null;
    }[];
}

async function fnAction<T>(fn: string, body: Record<string, unknown>): Promise<T> {
    const { data, error } = await supabase.functions.invoke<T & { error?: string }>(fn, { body });
    if (error) {
        const ctx = (error as { context?: Response }).context;
        if (ctx && typeof ctx.json === 'function') {
            try {
                const parsed = (await ctx.json()) as { error?: string };
                if (parsed?.error) throw new Error(parsed.error);
            } catch (e) {
                if (e instanceof Error && e.message) throw e;
            }
        }
        throw new Error(messageOf(error));
    }
    if (!data) throw new Error(`Empty response from ${fn}`);
    if ((data as { error?: string }).error) throw new Error((data as { error?: string }).error);
    return data;
}

const squadAction = <T,>(body: Record<string, unknown>) => fnAction<T>('summer-squad', body);

export const fetchSquadState = () => squadAction<SquadState>({ action: 'state' });
export const createSquad = (name: string) => squadAction<{ ok: true; squad_id: string }>({ action: 'create', name });
export const inviteToSquad = (squadId: string, inviteeId: string) =>
    squadAction<{ ok: true }>({ action: 'invite', squad_id: squadId, invitee_id: inviteeId });
export const acceptSquadInvite = (squadId: string) =>
    squadAction<{ ok: true; squad_id: string }>({ action: 'accept', squad_id: squadId });
export const declineSquadInvite = (squadId: string) =>
    squadAction<{ ok: true }>({ action: 'decline', squad_id: squadId });
export const leaveSquad = (squadId: string) => squadAction<{ ok: true }>({ action: 'leave', squad_id: squadId });

// ── Leaderboard ─────────────────────────────────────────────────────────────

export interface BoardRow {
    rank: number;
    name: string;
    points: number;
    is_you: boolean;
}

export interface BoardSlice {
    top: BoardRow[];
    /** Size of the whole field, so a rank can be shown "37 of 1,204". */
    total?: number;
    you: { rank: number; name: string; points: number } | null;
}

/** One closed week of the season — the "past winners" strip. */
export interface WeekWinner {
    week_key: string;
    week_no: number;
    solo: { name: string; points: number } | null;
    squad: { name: string; points: number } | null;
    paid_at: string | null;
}

export interface LeaderboardResponse {
    active: boolean;
    scope: 'week' | 'season';
    week_key: string;
    season_start?: string;
    season_end?: string;
    week_no?: number;
    weeks_total?: number;
    solo: BoardSlice;
    squads: BoardSlice;
    /** Absent on a leaderboard fn that predates the winners strip. */
    winners?: WeekWinner[];
    mode: 'solo' | 'squad' | null;
}

export async function fetchLeaderboard(scope: 'week' | 'season'): Promise<LeaderboardResponse> {
    const { data, error } = await supabase.functions.invoke<LeaderboardResponse>('summer-leaderboard', {
        body: { scope },
    });
    if (error) throw new Error(messageOf(error));
    if (!data) throw new Error('Empty response from summer-leaderboard');
    return data;
}

// ── Founder review (server-gated: ADMIN_USER_IDS allowlist, fail-closed) ────
//
// Reached only via the hidden stashai://summer/review deep link. Non-admins
// get a 403 from the fn — the screen shows a shell, never data.

export interface ReviewItem {
    id: string;
    task_id: string;
    user_id: string;
    attempt_no: number;
    photo_url: string | null;
    confidence: number;
    checks: SummerSubmitChecks | null;
    points: number;
    status: string;
    created_at: string;
    task: { id: string; title: string; emoji: string; kind: string; max_points: number; day_key: string } | null;
    profile: { id: string; username: string | null; full_name: string | null } | null;
}

export interface ReviewQueue {
    items: ReviewItem[];
    flagged_total: number;
}

export const fetchReviewQueue = (opts?: { status?: string; user_id?: string }) =>
    fnAction<ReviewQueue>('summer-review', { action: 'queue', ...opts });

export const resolveReview = (submissionId: string, verdict: 'clear' | 'guilty') =>
    fnAction<{ ok: true; verdict: string; awarded?: number; revoked?: number }>('summer-review', {
        action: 'resolve',
        submission_id: submissionId,
        verdict,
    });

// ── Small display helpers ───────────────────────────────────────────────────

/** "£7.50" — challenge budgets are minor-unit ints; GBP-first competition. */
export function formatBudgetMinor(minor: number, currencyCode = 'GBP'): string {
    try {
        return new Intl.NumberFormat('en-GB', {
            style: 'currency',
            currency: currencyCode,
            minimumFractionDigits: minor % 100 === 0 ? 0 : 2,
        }).format(minor / 100);
    } catch {
        return `£${(minor / 100).toFixed(2)}`;
    }
}

/**
 * Day keys are bare 'YYYY-MM-DD' calendar dates, not instants. Parsing them at
 * midnight UTC and formatting in a westward zone lands on the previous day, so
 * every key is anchored at noon before it is ever handed to a formatter.
 */
function parseDayKey(dayKey: string): Date {
    return new Date(`${dayKey}T12:00:00Z`);
}

/** "Mon 10 – Sun 16 Aug" — the week a Monday `weekKey` opens. */
export function formatWeekRange(weekKey: string, locale = 'en-GB'): string {
    try {
        const start = parseDayKey(weekKey);
        const end = new Date(start.getTime() + 6 * 86_400_000);
        const dow = (d: Date) => new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(d);
        const day = (d: Date) => new Intl.DateTimeFormat(locale, { day: 'numeric', timeZone: 'UTC' }).format(d);
        const month = (d: Date) => new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' }).format(d);
        // The month is stated once when the week doesn't straddle two.
        const head = month(start) === month(end)
            ? `${dow(start)} ${day(start)}`
            : `${dow(start)} ${day(start)} ${month(start)}`;
        return `${head} – ${dow(end)} ${day(end)} ${month(end)}`;
    } catch {
        return weekKey;
    }
}

/** "4 Aug" — the short date under a past winner. */
export function formatShortDate(iso: string, locale = 'en-GB'): string {
    try {
        return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(new Date(iso));
    } catch {
        return '';
    }
}

/**
 * Whole days from today (London) to the season's last day, inclusive of today.
 * Returns null when the season bounds are absent — the header drops the
 * countdown rather than guessing at one.
 */
export function seasonDaysLeft(seasonEnd: string | undefined, now = new Date()): number | null {
    if (!seasonEnd) return null;
    try {
        const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(now);
        const days = Math.round((parseDayKey(seasonEnd).getTime() - parseDayKey(today).getTime()) / 86_400_000);
        return Math.max(0, days);
    } catch {
        return null;
    }
}

/** Milliseconds until the next London midnight — the daily reset countdown. */
export function msUntilLondonMidnight(now = new Date()): number {
    const fmt = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/London',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
    });
    const parts = fmt.formatToParts(now);
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
    const elapsed = ((get('hour') * 60 + get('minute')) * 60 + get('second')) * 1000;
    return 24 * 3600 * 1000 - elapsed;
}
