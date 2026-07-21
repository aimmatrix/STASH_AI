// lib/goalInviteStore.ts
//
// Shared, dependency-free (no React) store for pending goal invites
// (`list_goal_invites` RPC). Exists to kill duplicate RPC calls when
// InvitesBanner (root-mounted, checks on every foreground) and
// components/JoinGoalSheet.tsx (mounts on demand) both want the same data
// within a short window, and to give the notification-tap → in-app-card flow
// (see components/GoalInviteCard.tsx) a single place to ask "please show
// yourself" without either side importing the other.
//
// Three independent concerns live here:
//   1. A 30s TTL cache over `list_goal_invites`, with in-flight de-dupe so N
//      concurrent callers within the same tick share one network call.
//   2. A tiny pub/sub event channel (mirrors lib/goals.ts's emitGoalsChanged
//      idiom) letting anything ask the root-mounted GoalInviteCard to present.
//   3. The AsyncStorage "seen" set for goal invites, relocated here from
//      InvitesBanner.tsx so the banner and the card agree on one
//      implementation/key instead of duplicating it.
//
// Ownership of "seen": ONLY GoalInviteCard marks invites seen (on actual
// accept/decline/maybe-later). InvitesBanner merely asks the card to check —
// it must not mark-seen itself, or it would race the card and filter out
// invites before they're ever shown.

import { DeviceEventEmitter } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';
import type { GoalInvitesOverview } from '../hooks/useGoalInvites';

const CACHE_TTL_MS = 30_000;
const FOREGROUND_THROTTLE_MS = 60_000;
const GOAL_INVITE_PRESENT_EVENT = 'goalInviteCard:present';

const EMPTY: GoalInvitesOverview = { incoming: [], outgoing: [] };

// ── Cache + in-flight de-dupe ──────────────────────────────────────────────

let cache: GoalInvitesOverview = EMPTY;
let cachedAt = 0;
let inflight: Promise<GoalInvitesOverview> | null = null;
const listeners = new Set<(data: GoalInvitesOverview) => void>();

function notify(): void {
    listeners.forEach((cb) => {
        try {
            cb(cache);
        } catch {
            // one bad subscriber shouldn't block the rest
        }
    });
}

/** Subscribe to cache updates. Returns an unsubscribe function. */
export function subscribe(listener: (data: GoalInvitesOverview) => void): () => void {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

/**
 * Returns the cached `list_goal_invites` result if it's younger than 30s,
 * otherwise calls the RPC once (concurrent callers share the same in-flight
 * promise). Pass `{ force: true }` to bypass the cache entirely (e.g. after
 * accepting/declining an invite, where the caller needs the server's latest
 * state right now).
 */
export function fetchGoalInvites(opts?: { force?: boolean }): Promise<GoalInvitesOverview> {
    const force = opts?.force ?? false;

    if (!force && Date.now() - cachedAt < CACHE_TTL_MS) {
        return Promise.resolve(cache);
    }
    if (inflight) return inflight;

    inflight = (async () => {
        try {
            const { data, error } = await supabase.rpc('list_goal_invites');
            if (error || !data || (data as { error?: string }).error) {
                // Keep serving the stale cache on failure — a network error
                // shouldn't clear out data a consumer was already showing.
                return cache;
            }
            const result: GoalInvitesOverview = {
                incoming: (data as { incoming?: GoalInvitesOverview['incoming'] }).incoming ?? [],
                outgoing: (data as { outgoing?: GoalInvitesOverview['outgoing'] }).outgoing ?? [],
            };
            cache = result;
            cachedAt = Date.now();
            notify();
            return cache;
        } catch {
            return cache;
        } finally {
            inflight = null;
        }
    })();

    return inflight;
}

/**
 * Drops the cached snapshot. Call this on sign-out / account switch so a
 * different user on the same device never sees a stale previous user's
 * invites for up to 30s. (InvitesBanner, which is root-mounted for the
 * lifetime of the authenticated app, calls this whenever `user?.id` changes.)
 */
export function clearGoalInvitesCache(): void {
    cache = EMPTY;
    cachedAt = 0;
    inflight = null;
    notify();
}

// ── Present-card event channel ─────────────────────────────────────────────
//
// Mirrors lib/goals.ts's emitGoalsChanged/GOALS_CHANGED_EVENT idiom: a plain
// DeviceEventEmitter channel so callers (notification tap handler, banner)
// don't need a ref to the root-mounted <GoalInviteCard />.

/**
 * Ask the root-mounted GoalInviteCard to present. `inviteId`, when given
 * (e.g. from a notification tap), asks the card to prioritise that specific
 * invite in its queue if it's still pending; if it's no longer pending the
 * card silently shows nothing (or the remaining queue) rather than routing
 * to a broken state.
 */
export function presentGoalInviteCard(inviteId?: string): void {
    DeviceEventEmitter.emit(GOAL_INVITE_PRESENT_EVENT, { inviteId });
}

/** Subscribe to present requests. Returns an unsubscribe function. */
export function onPresentGoalInviteCard(listener: (payload: { inviteId?: string }) => void): () => void {
    const sub = DeviceEventEmitter.addListener(GOAL_INVITE_PRESENT_EVENT, listener);
    return () => sub.remove();
}

// ── Foreground-check throttle ──────────────────────────────────────────────

let lastForegroundCheck = 0;

/**
 * Pure 60s throttle for "should this AppState→active transition trigger an
 * invite check?". Accepts an injectable `now` for tests. Side-effecting: a
 * `true` result updates the internal clock, so callers should only invoke
 * this once per transition they actually intend to act on.
 */
export function shouldCheckOnForeground(now: number = Date.now()): boolean {
    if (now - lastForegroundCheck < FOREGROUND_THROTTLE_MS) return false;
    lastForegroundCheck = now;
    return true;
}

// ── Seen-set (relocated from components/InvitesBanner.tsx) ────────────────
//
// Keyed per-user so accounts don't share seen-state on a shared device.
// A goal invite is marked seen once GoalInviteCard has actually shown it to
// the user (accept, decline, or "maybe later") — not merely detected.

const SEEN_GOAL_INVITES_KEY = (userId: string) => `@stashai:seen_goal_invites:${userId}`;

export async function readSeenGoalInvites(userId: string): Promise<Set<string>> {
    try {
        const raw = await AsyncStorage.getItem(SEEN_GOAL_INVITES_KEY(userId));
        return new Set(raw ? (JSON.parse(raw) as string[]) : []);
    } catch {
        return new Set();
    }
}

export async function markGoalInvitesSeen(userId: string, inviteIds: string[]): Promise<void> {
    if (inviteIds.length === 0) return;
    try {
        const seen = await readSeenGoalInvites(userId);
        inviteIds.forEach((id) => seen.add(id));
        // Cap growth — keep the most-recent 100 ids.
        const arr = Array.from(seen).slice(-100);
        await AsyncStorage.setItem(SEEN_GOAL_INVITES_KEY(userId), JSON.stringify(arr));
    } catch {
        // best-effort; a failed write just means the card may show it again.
    }
}
