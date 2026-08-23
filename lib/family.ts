// lib/family.ts
//
// Client data layer for the Family Chores feature. Thin wrappers over the
// SECURITY DEFINER RPCs + RLS-gated table reads described in the server
// contract — no local caching/pub-sub (unlike lib/goalInviteStore.ts),
// because hooks/useFamily.ts owns the realtime-driven refresh loop.
//
// RPC wrappers normalize `{data, error}` into a plain object: a Supabase
// transport error becomes `{error: 'rpc_failed', message}`; a server-side
// `{error, message}` payload is passed through as-is.

import { roundMoney } from '../constants/Currencies';
import { getExchangeRate } from './exchangeRates';
import { supabase } from './supabase';

export type FamilyRole = 'parent' | 'member';
export type ChoreKind = 'chore' | 'request' | 'gift';
export type ChoreStatus = 'open' | 'submitted' | 'approved' | 'declined' | 'cancelled';
export type ChoreDestination = 'wallet' | 'goal';

export type FamilyCounterpart = {
    id: string;
    name: string | null;
    avatarUrl: string | null;
};

export type FamilyLink = {
    id: string;
    parentId: string;
    memberId: string;
    status: 'active' | 'removed';
    createdAt: string;
    /**
     * When the parent asked to see the member's spending summary. Set with
     * consent still null = a request awaiting the member's answer.
     */
    monitoringRequestedAt: string | null;
    /**
     * When the member agreed. Non-null on an 'active' link = monitoring is
     * live. Cleared (with the request) when either side stops.
     */
    monitoringConsentedAt: string | null;
    myRole: FamilyRole;
    counterpart: FamilyCounterpart;
};

export type FamilyChore = {
    id: string;
    linkId: string;
    createdBy: string;
    assigneeId: string;
    kind: ChoreKind;
    title: string;
    note: string | null;
    rewardAmount: number | null;
    rewardCurrency: string;
    destination: ChoreDestination;
    goalId: string | null;
    status: ChoreStatus;
    proofPath: string | null;
    proofSubmittedAt: string | null;
    declineReason: string | null;
    decidedAt: string | null;
    createdAt: string;
};

export type FamilyRpcResult = {
    success?: true;
    error?: string;
    message?: string;
    [k: string]: unknown;
};

// ── Row shapes as they come off the wire (snake_case) ──────────────────────

interface FamilyLinkRow {
    id: string;
    parent_id: string;
    member_id: string;
    status: 'active' | 'removed';
    created_at: string;
    monitoring_requested_at: string | null;
    monitoring_consented_at: string | null;
}

interface FamilyChoreRow {
    id: string;
    link_id: string;
    created_by: string;
    assignee_id: string;
    kind: ChoreKind;
    title: string;
    note: string | null;
    reward_amount: number | null;
    reward_currency: string;
    destination: ChoreDestination;
    goal_id: string | null;
    status: ChoreStatus;
    proof_path: string | null;
    proof_submitted_at: string | null;
    decline_reason: string | null;
    decided_at: string | null;
    created_at: string;
}

interface ProfileRow {
    id: string;
    nickname?: string | null;
    username?: string | null;
    full_name?: string | null;
    avatar_url?: string | null;
}

function resolveName(p: ProfileRow | undefined): string | null {
    if (!p) return null;
    const candidates = [p.nickname, p.username, p.full_name];
    for (const v of candidates) {
        if (v && String(v).trim()) return String(v).trim();
    }
    return null;
}

function mapChoreRow(row: FamilyChoreRow): FamilyChore {
    return {
        id: row.id,
        linkId: row.link_id,
        createdBy: row.created_by,
        assigneeId: row.assignee_id,
        kind: row.kind,
        title: row.title,
        note: row.note,
        rewardAmount: row.reward_amount,
        rewardCurrency: row.reward_currency,
        destination: row.destination,
        goalId: row.goal_id,
        status: row.status,
        proofPath: row.proof_path,
        proofSubmittedAt: row.proof_submitted_at,
        declineReason: row.decline_reason,
        decidedAt: row.decided_at,
        createdAt: row.created_at,
    };
}

/**
 * Fetch the signed-in user's active family links, joined with the
 * counterpart's profile (the parent, if the viewer is the member; the
 * member, if the viewer is the parent).
 *
 * THROWS on a query error. `[]` means "genuinely no links" and nothing else —
 * a fetcher that swallowed errors into `[]` made a flaky refresh on a real
 * family indistinguishable from an empty one, flipping the hub to the invite
 * empty state. hooks/useFamily.ts catches and keeps the previous state.
 */
export async function fetchFamilyLinks(): Promise<FamilyLink[]> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return [];

    // '*' (not explicit columns) so this fetch keeps working while the
    // family-monitoring migration hasn't been applied yet — naming the
    // monitoring_* columns would 400 and take the whole Family hub down
    // with it. The mapper null-coalesces the columns either way.
    const { data, error } = await supabase
        .from('family_links')
        .select('*')
        .eq('status', 'active')
        .order('created_at', { ascending: false });

    if (error) throw error;
    if (!data || data.length === 0) return [];

    const rows = data as FamilyLinkRow[];
    const counterpartIds = Array.from(
        new Set(
            rows.map((row) => (row.parent_id === user.id ? row.member_id : row.parent_id)),
        ),
    );

    let profilesById = new Map<string, ProfileRow>();
    if (counterpartIds.length > 0) {
        const { data: profiles } = await supabase
            .from('profiles')
            .select('id, nickname, username, full_name, avatar_url')
            .in('id', counterpartIds);
        profilesById = new Map((profiles ?? []).map((p: ProfileRow) => [p.id, p]));
    }

    return rows.map((row) => {
        const myRole: FamilyRole = row.parent_id === user.id ? 'parent' : 'member';
        const counterpartId = myRole === 'parent' ? row.member_id : row.parent_id;
        const profile = profilesById.get(counterpartId);
        return {
            id: row.id,
            parentId: row.parent_id,
            memberId: row.member_id,
            status: row.status,
            createdAt: row.created_at,
            monitoringRequestedAt: row.monitoring_requested_at ?? null,
            monitoringConsentedAt: row.monitoring_consented_at ?? null,
            myRole,
            counterpart: {
                id: counterpartId,
                name: resolveName(profile),
                avatarUrl: profile?.avatar_url ?? null,
            },
        };
    });
}

/**
 * Fetch chores across the given link ids, newest first.
 *
 * THROWS on a query error, for the same reason as fetchFamilyLinks: `[]` must
 * mean "no chores", never "the fetch failed".
 */
export async function fetchFamilyChores(linkIds: string[]): Promise<FamilyChore[]> {
    if (linkIds.length === 0) return [];
    const { data, error } = await supabase
        .from('family_chores')
        .select('*')
        .in('link_id', linkIds)
        .order('created_at', { ascending: false });
    if (error) throw error;
    if (!data) return [];
    return (data as FamilyChoreRow[]).map(mapChoreRow);
}

// ── FX ───────────────────────────────────────────────────────────────────

export interface FamilyFx {
    /** Debited from the parent, in `sourceCurrency`. */
    sourceAmount: number;
    /** The parent's own profile currency. */
    sourceCurrency: string;
    /** source → destination, i.e. `sourceAmount * exchangeRate = the credited amount`. */
    exchangeRate: number;
}

/**
 * Resolve the parent-side FX provenance for a family money move.
 *
 * The server credits the member `amount` in `destinationCurrency` and debits
 * the parent `source_amount` in `source_currency` — so a cross-currency move
 * with no rate would debit the raw destination number at 1:1. It therefore
 * REJECTS that case with `{error:'fx_required'}` rather than moving money.
 *
 * Returns `{fx: null}` for a same-currency move (pass no fx), or `null` when
 * the rate could not be fetched — callers MUST abort on `null` and say so,
 * because the server would reject the call anyway.
 */
export async function resolveFamilyFx(
    amount: number,
    destinationCurrency: string,
    parentCurrency: string,
): Promise<{ fx: FamilyFx | null } | null> {
    const dest = (destinationCurrency || '').trim().toUpperCase();
    const src = (parentCurrency || '').trim().toUpperCase();
    if (!dest || !src || dest === src) return { fx: null };

    // ONE lookup, in the server's direction, and sourceAmount derived from that
    // same rate: two independent conversions (src→dest and dest→src) can
    // disagree, which would store provenance that doesn't reconstruct the
    // credited amount.
    const rate = await getExchangeRate(src, dest);
    if (rate === null || !Number.isFinite(rate) || rate <= 0) return null;

    return {
        fx: {
            sourceAmount: roundMoney(amount / rate, src),
            sourceCurrency: src,
            exchangeRate: rate,
        },
    };
}

// ── RPC wrappers ─────────────────────────────────────────────────────────

async function callRpc(name: string, args?: Record<string, unknown>): Promise<FamilyRpcResult> {
    const { data, error } = await supabase.rpc(name, args);
    if (error) {
        return { error: 'rpc_failed', message: error.message };
    }
    return (data ?? {}) as FamilyRpcResult;
}

export async function createFamilyInvite(role: FamilyRole): Promise<FamilyRpcResult & { code?: string }> {
    return callRpc('create_family_invite', { p_role: role });
}

export async function getFamilyInvitePreview(
    code: string,
): Promise<{ inviterName: string; inviterRole: FamilyRole; avatarUrl: string | null } | { error: string }> {
    const { data, error } = await supabase.rpc('get_family_invite_preview', { p_code: code });
    if (error || !data) {
        return { error: 'rpc_failed' };
    }
    const payload = data as {
        error?: string;
        inviter_name?: string | null;
        inviter_role?: FamilyRole;
        avatar_url?: string | null;
    };
    if (payload.error) {
        return { error: payload.error };
    }
    return {
        inviterName: payload.inviter_name ?? '',
        inviterRole: payload.inviter_role ?? 'member',
        avatarUrl: payload.avatar_url ?? null,
    };
}

export async function joinFamily(code: string): Promise<FamilyRpcResult & { link_id?: string }> {
    return callRpc('join_family', { p_code: code });
}

// ── Friend → family requests ─────────────────────────────────────────────
// Direct request/accept between two users who are already friends — no invite
// code. Server contract: request_family_link / respond_family_link in
// supabase/migrations/20260817120000_family_friend_requests.sql.

/** Relationship labels the server accepts (family_links.relationship CHECK). */
export const FAMILY_RELATIONSHIPS = [
    'parent',
    'guardian',
    'grandparent',
    'child',
    'sibling',
    'partner',
    'other',
] as const;
export type FamilyRelationship = (typeof FAMILY_RELATIONSHIPS)[number];

/** Relationships where the label alone can't place the parent side. */
export const SYMMETRIC_RELATIONSHIPS: ReadonlySet<FamilyRelationship> =
    new Set(['sibling', 'partner', 'other']);

/**
 * Derive who stands on the PARENT side of the link from the relationship
 * label. Parent/guardian/grandparent put the counterpart there; child puts
 * the viewer there; symmetric labels defer to `theyManage` (the explicit
 * "who looks after the money?" answer).
 *
 * Returns true when the COUNTERPART is the parent side (viewer = member).
 */
export function counterpartIsParent(
    relationship: FamilyRelationship,
    theyManage: boolean,
): boolean {
    if (relationship === 'parent' || relationship === 'guardian' || relationship === 'grandparent') {
        return true;
    }
    if (relationship === 'child') return false;
    return theyManage;
}

export type PendingFamilyLink = {
    id: string;
    /** 'incoming' → someone asked me; 'outgoing' → I asked them. */
    direction: 'incoming' | 'outgoing';
    /** My role IF the link activates. */
    myRole: FamilyRole;
    relationship: FamilyRelationship | null;
    /** The requester pre-offered/asked for monitoring on this link. */
    monitoringRequested: boolean;
    /** Member-side consent already given (member-initiated offers only). */
    monitoringConsented: boolean;
    createdAt: string;
    counterpart: FamilyCounterpart;
};

/**
 * Ask a friend to become family. `myRole` is the CALLER's role if accepted
 * (matches create_family_invite's p_role). Only ONE of the monitoring flags
 * can be meaningful per role — consent comes from the member, a request from
 * the parent — and the server enforces that; passing both is harmless.
 */
export async function requestFamilyLink(args: {
    counterpartId: string;
    myRole: FamilyRole;
    relationship: FamilyRelationship | null;
    requestMonitoring?: boolean;
    consentMonitoring?: boolean;
}): Promise<FamilyRpcResult & { link_id?: string }> {
    return callRpc('request_family_link', {
        p_counterpart: args.counterpartId,
        p_role: args.myRole,
        p_relationship: args.relationship,
        p_request_monitoring: args.requestMonitoring ?? false,
        p_consent_monitoring: args.consentMonitoring ?? false,
    });
}

/** Accept/decline an incoming request — or cancel your own with accept=false. */
export async function respondFamilyLink(
    linkId: string,
    accept: boolean,
): Promise<FamilyRpcResult & { link_id?: string; monitoring_active?: boolean }> {
    return callRpc('respond_family_link', { p_link_id: linkId, p_accept: accept });
}

/**
 * Pending friend→family requests involving the signed-in user, both
 * directions, joined with the counterpart's profile.
 *
 * THROWS on a query error, same contract as fetchFamilyLinks: `[]` must mean
 * "no pending requests", never "the fetch failed". select('*') — NOT explicit
 * columns — so a pre-migration backend (no relationship/requested_by columns)
 * 400s into the caller's catch instead of silently narrowing the row.
 */
export async function fetchPendingFamilyLinks(): Promise<PendingFamilyLink[]> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return [];

    const { data, error } = await supabase
        .from('family_links')
        .select('*')
        .eq('status', 'pending')
        .order('created_at', { ascending: false });
    if (error) throw error;
    if (!data || data.length === 0) return [];

    const rows = data as (FamilyLinkRow & {
        relationship?: FamilyRelationship | null;
        requested_by?: string | null;
    })[];

    const counterpartIds = Array.from(new Set(
        rows.map((row) => (row.parent_id === user.id ? row.member_id : row.parent_id)),
    ));
    let profilesById = new Map<string, ProfileRow>();
    if (counterpartIds.length > 0) {
        const { data: profiles } = await supabase
            .from('profiles')
            .select('id, nickname, username, full_name, avatar_url')
            .in('id', counterpartIds);
        profilesById = new Map((profiles ?? []).map((p: ProfileRow) => [p.id, p]));
    }

    return rows.map((row) => {
        const myRole: FamilyRole = row.parent_id === user.id ? 'parent' : 'member';
        const counterpartId = myRole === 'parent' ? row.member_id : row.parent_id;
        const profile = profilesById.get(counterpartId);
        return {
            id: row.id,
            direction: row.requested_by === user.id ? 'outgoing' as const : 'incoming' as const,
            myRole,
            relationship: row.relationship ?? null,
            monitoringRequested: row.monitoring_requested_at !== null,
            monitoringConsented: row.monitoring_consented_at !== null,
            createdAt: row.created_at,
            counterpart: {
                id: counterpartId,
                name: resolveName(profile),
                avatarUrl: profile?.avatar_url ?? null,
            },
        };
    });
}

export async function createChore(args: {
    linkId: string;
    title: string;
    note?: string;
    rewardAmount: number;
    rewardCurrency: string;
    destination: ChoreDestination;
    goalId?: string;
}): Promise<FamilyRpcResult & { chore_id?: string }> {
    return callRpc('create_family_chore', {
        p_link_id: args.linkId,
        p_title: args.title,
        p_note: args.note ?? null,
        p_reward_amount: args.rewardAmount,
        p_reward_currency: args.rewardCurrency,
        p_destination: args.destination,
        p_goal_id: args.goalId ?? null,
    });
}

export async function requestMoney(args: {
    linkId: string;
    amount: number;
    currency: string;
    destination: ChoreDestination;
    goalId?: string;
    note?: string;
}): Promise<FamilyRpcResult & { chore_id?: string }> {
    return callRpc('request_family_money', {
        p_link_id: args.linkId,
        p_amount: args.amount,
        p_currency: args.currency,
        p_destination: args.destination,
        p_goal_id: args.goalId ?? null,
        p_note: args.note ?? null,
    });
}

export async function setChoreTask(args: {
    choreId: string;
    title: string;
    note?: string;
    rewardAmount: number;
}): Promise<FamilyRpcResult> {
    return callRpc('set_family_chore_task', {
        p_chore_id: args.choreId,
        p_title: args.title,
        p_note: args.note ?? null,
        p_reward_amount: args.rewardAmount,
    });
}

export async function submitProof(choreId: string, proofPath: string): Promise<FamilyRpcResult> {
    return callRpc('submit_family_chore_proof', { p_chore_id: choreId, p_proof_path: proofPath });
}

export async function approveChore(
    choreId: string,
    fx?: { sourceAmount?: number; sourceCurrency?: string; exchangeRate?: number },
): Promise<FamilyRpcResult> {
    return callRpc('approve_family_chore', {
        p_chore_id: choreId,
        p_source_amount: fx?.sourceAmount ?? null,
        p_source_currency: fx?.sourceCurrency ?? null,
        p_exchange_rate: fx?.exchangeRate ?? null,
    });
}

export async function declineChore(choreId: string, reason: string): Promise<FamilyRpcResult> {
    return callRpc('decline_family_chore', { p_chore_id: choreId, p_reason: reason });
}

export async function cancelChore(choreId: string): Promise<FamilyRpcResult> {
    return callRpc('cancel_family_chore', { p_chore_id: choreId });
}

export async function sendMoney(args: {
    linkId: string;
    amount: number;
    currency: string;
    destination: ChoreDestination;
    goalId?: string;
    note?: string;
    fx?: { sourceAmount?: number; sourceCurrency?: string; exchangeRate?: number };
}): Promise<FamilyRpcResult & { chore_id?: string }> {
    return callRpc('send_family_money', {
        p_link_id: args.linkId,
        p_amount: args.amount,
        p_currency: args.currency,
        p_destination: args.destination,
        p_goal_id: args.goalId ?? null,
        p_note: args.note ?? null,
        p_source_amount: args.fx?.sourceAmount ?? null,
        p_source_currency: args.fx?.sourceCurrency ?? null,
        p_exchange_rate: args.fx?.exchangeRate ?? null,
    });
}

export async function removeFamilyLink(linkId: string): Promise<FamilyRpcResult> {
    return callRpc('remove_family_link', { p_link_id: linkId });
}

// ── Monitoring (spending summary + limits) ───────────────────────────────
//
// Consent is a two-step handshake on purpose: the parent asks, the member
// agrees, and only then does the summary RPC return anything. Nothing here
// ever exposes individual transactions — the server returns period TOTALS and
// a category→sum map, and that is the whole surface.

/** Parent asks the member to share their spending summary. Pro-gated server-side. */
export async function requestFamilyMonitoring(linkId: string): Promise<FamilyRpcResult> {
    return callRpc('request_family_monitoring', { p_link_id: linkId });
}

/** Member accepts (or declines) a pending monitoring request. Never gated. */
export async function respondFamilyMonitoring(linkId: string, accept: boolean): Promise<FamilyRpcResult> {
    return callRpc('respond_family_monitoring', { p_link_id: linkId, p_accept: accept });
}

/**
 * Either side ends monitoring. Also used by the parent to cancel a request
 * that has not been answered yet. The server deletes that link's limits too,
 * so a later re-consent never resurrects stale ceilings.
 */
export async function stopFamilyMonitoring(linkId: string): Promise<FamilyRpcResult> {
    return callRpc('stop_family_monitoring', { p_link_id: linkId });
}

/**
 * Upsert a spending limit — one per (link, category), with `category: null`
 * meaning an overall ceiling. Pro-gated server-side.
 */
export async function setFamilySpendingLimit(
    linkId: string,
    category: string | null,
    period: 'weekly' | 'monthly',
    amount: number,
): Promise<FamilyRpcResult> {
    return callRpc('set_family_spending_limit', {
        p_link_id: linkId,
        p_category: category,
        p_period: period,
        p_amount: amount,
    });
}

export async function removeFamilySpendingLimit(limitId: string): Promise<FamilyRpcResult> {
    return callRpc('remove_family_spending_limit', { p_limit_id: limitId });
}

export interface FamilySpendingSummaryWindow {
    /** Local 'YYYY-MM-DD' the window opened on. */
    start: string;
    /** Positive total spend in the window. */
    total: number;
    /** RAW (uncanonicalized) category → positive sum. Fold before display. */
    categories: Record<string, number>;
    /**
     * Linked-account spend in OTHER currencies, per currency code — excluded
     * from `total` (a €50 charge is not £50) but reported so it never
     * silently vanishes: {"EUR": 45.20}. Absent on pre-2026-08-23 backends.
     */
    foreign?: Record<string, number>;
}

export interface FamilySpendingSummary {
    /** The MEMBER's currency — the summary is quoted in their money, not the parent's. */
    currency_code: string;
    week: FamilySpendingSummaryWindow;
    month: FamilySpendingSummaryWindow;
}

/**
 * Parent-side spending summary for an actively monitored link. Totals and
 * category sums only — the server never returns transaction rows.
 */
export async function getFamilySpendingSummary(
    linkId: string,
): Promise<FamilyRpcResult & Partial<FamilySpendingSummary>> {
    return callRpc('get_family_spending_summary', { p_link_id: linkId });
}

/**
 * How many family items are waiting on THIS viewer — the number behind
 * FamilyCard's "N waiting" badge and the app-icon badge. assignee_id is
 * always the member seat, so:
 *   assignee = me → I'm the member: chores I still have to do (chore/open).
 *   assignee ≠ me → I'm the parent: proof to review (chore/submitted) or a
 *                   money request to decide (request/open).
 * The server computes the same number for the push `badge` field — keep the
 * two in lockstep.
 */
export function countActionable(
    chores: readonly Pick<FamilyChore, 'assigneeId' | 'kind' | 'status'>[],
    userId: string,
): number {
    let count = 0;
    for (const c of chores) {
        if (c.assigneeId === userId) {
            if (c.kind === 'chore' && c.status === 'open') count += 1;
        } else if (c.assigneeId) {
            if (c.kind === 'chore' && c.status === 'submitted') count += 1;
            else if (c.kind === 'request' && c.status === 'open') count += 1;
        }
    }
    return count;
}

/**
 * Fire-and-forget push notification for a chore lifecycle event. Never
 * throws — a failed notify must not block the caller's own success path.
 */
export function notifyChore(
    choreId: string,
    event: 'created' | 'submitted' | 'approved' | 'declined' | 'requested' | 'gift' | 'cancelled',
): void {
    void supabase.functions
        .invoke('notify-chore', { body: { chore_id: choreId, event } })
        .catch((err) => {
            console.warn('notifyChore failed', err);
        });
}

export type FamilyLinkEvent =
    | 'joined'
    | 'link_requested'
    | 'monitor_requested'
    | 'monitor_accepted'
    | 'monitor_declined'
    | 'monitor_stopped';

/**
 * Fire-and-forget push to the other side of a LINK (as opposed to a chore) —
 * invite accepted, monitoring asked for / answered / stopped. Same
 * never-throws contract as notifyChore: a failed notify must not block the
 * caller's own success path.
 */
export function notifyFamilyLinkEvent(linkId: string, event: FamilyLinkEvent): void {
    void supabase.functions
        .invoke('notify-chore', { body: { link_id: linkId, event } })
        .catch((err) => {
            console.warn('notifyFamilyLinkEvent failed', err);
        });
}

/** Back-compat alias for the original invite-accepted notify. */
export function notifyFamilyJoined(linkId: string): void {
    notifyFamilyLinkEvent(linkId, 'joined');
}
