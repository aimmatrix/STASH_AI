/**
 * Check-in facts: durable, user-owned records of deliberate logging activity
 * (docs/strategy/logging-habit-plan-2026-11-03.md sections 2, 4, 12C).
 *
 * A check-in is NEVER a transaction and never moves money. It is stored locally
 * first (per user, so a queue is never replayed under another login), then
 * mirrored to `public.logging_checkins` (supabase/migrations/20261104120000_*)
 * keyed by (user_id, op_id) so every replay is idempotent. Nothing here throws
 * on a network failure; the fact simply stays `syncState: 'local'` until a
 * later flush lands it. Invalid input (a no_spend with a missing or future
 * date) is a programming error and does throw.
 *
 * Days are LOCAL calendar days built from Date's local parts (never
 * toISOString, which is UTC and wrong around midnight and the clock change).
 * `creditDay` is the day the action was performed; `targetDay` is only the
 * exact declared date of a no_spend.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DeviceEventEmitter } from 'react-native';
import { v4 as uuidv4 } from 'uuid';
import { dayKeyFromNumber, dayNumberFromKey } from '../utils/calendarDays';
import { localDayKey } from './firstDaysGate';
import { supabase } from './supabase';
import { withDeadline } from './withDeadline';

export type CheckInKind =
    | 'no_spend'
    | 'expense_saved'
    | 'scan_reviewed'
    | 'import_reviewed'
    | 'up_to_date'
    | 'balance_checked';

export const CHECKIN_KINDS: readonly CheckInKind[] = [
    'no_spend',
    'expense_saved',
    'scan_reviewed',
    'import_reviewed',
    'up_to_date',
    'balance_checked',
];

export interface CheckInFact {
    opId: string;
    userId: string;
    kind: CheckInKind;
    /** Local YYYY-MM-DD the action was performed (activity credit). */
    creditDay: string;
    /** no_spend only: the exact declared YYYY-MM-DD. null for every other kind. */
    targetDay: string | null;
    /** IANA zone the action was captured in. */
    timeZone: string;
    /** ISO instant the action was captured. */
    capturedAt: string;
    /** ISO instant the action was undone, or null. */
    undoneAt: string | null;
    /** 'synced' once the server insert has landed. */
    syncState: 'local' | 'synced';
}

/** DeviceEventEmitter event emitted after a record, undo or flush changed the facts. */
export const CHECKIN_CHANGED_EVENT = 'checkin:changed';

export interface CheckInChangedEvent {
    userId: string;
}

export function emitCheckInChanged(userId: string): void {
    const event: CheckInChangedEvent = { userId };
    DeviceEventEmitter.emit(CHECKIN_CHANGED_EVENT, event);
}

/** Subscribe to changes; returns the unsubscribe function. */
export function onCheckInChanged(listener: (event: CheckInChangedEvent) => void): () => void {
    const sub = DeviceEventEmitter.addListener(CHECKIN_CHANGED_EVENT, listener);
    return () => sub.remove();
}

export const checkInsStorageKey = (userId: string): string => `@stashai:checkins:v1:${userId}`;

/** What is persisted: the public fact plus an unsynced-undo marker. */
interface StoredFact extends CheckInFact {
    undoPending?: boolean;
}

const TABLE = 'logging_checkins';

function isDayKey(value: unknown): value is string {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const n = dayNumberFromKey(value);
    return n !== null && dayKeyFromNumber(n) === value;
}

function deviceTimeZone(): string {
    try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    } catch {
        return 'UTC';
    }
}

// ---------------------------------------------------------------------------
// Local store. Every read-modify-write for a user runs through one chain so
// two quick check-ins (or a flush racing a record) cannot overwrite each other.
// ---------------------------------------------------------------------------

const chains = new Map<string, Promise<unknown>>();

function withUserLock<T>(userId: string, task: () => Promise<T>): Promise<T> {
    const prev = chains.get(userId) ?? Promise.resolve();
    const next = prev.then(task, task);
    chains.set(userId, next.catch(() => undefined));
    return next;
}

async function readStored(userId: string): Promise<StoredFact[]> {
    try {
        const raw = await AsyncStorage.getItem(checkInsStorageKey(userId));
        if (!raw) return [];
        const parsed: unknown = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        return parsed.filter(
            (f): f is StoredFact =>
                !!f &&
                typeof f === 'object' &&
                (f as StoredFact).userId === userId &&
                typeof (f as StoredFact).opId === 'string' &&
                CHECKIN_KINDS.includes((f as StoredFact).kind) &&
                isDayKey((f as StoredFact).creditDay),
        );
    } catch {
        return [];
    }
}

async function writeStored(userId: string, facts: StoredFact[]): Promise<void> {
    try {
        await AsyncStorage.setItem(checkInsStorageKey(userId), JSON.stringify(facts));
    } catch {
        // Storage full or unavailable: the in-flight fact is still returned to the caller.
    }
}

function publicFact(f: StoredFact): CheckInFact {
    const { undoPending: _undoPending, ...rest } = f;
    return rest;
}

// ---------------------------------------------------------------------------
// Server mirror (best effort; every function resolves true/false, never throws).
// ---------------------------------------------------------------------------

async function pushInsert(f: StoredFact): Promise<boolean> {
    try {
        const { error } = await withDeadline(
            supabase.from(TABLE).upsert(
                {
                    user_id: f.userId,
                    op_id: f.opId,
                    kind: f.kind,
                    credit_day: f.creditDay,
                    target_day: f.targetDay,
                    time_zone: f.timeZone,
                    captured_at: f.capturedAt,
                },
                { onConflict: 'user_id,op_id', ignoreDuplicates: true },
            ),
        );
        return !error;
    } catch {
        return false;
    }
}

async function pushUndo(f: StoredFact): Promise<boolean> {
    try {
        const { error } = await withDeadline(
            supabase
                .from(TABLE)
                .update({ undone_at: f.undoneAt })
                .eq('user_id', f.userId)
                .eq('op_id', f.opId),
        );
        return !error;
    } catch {
        return false;
    }
}

/** Insert (if needed), then undo (if needed). Returns the fact with its new sync flags. */
async function syncOne(f: StoredFact): Promise<StoredFact> {
    let next = f;
    if (next.syncState !== 'synced') {
        if (!(await pushInsert(next))) return next;
        next = { ...next, syncState: 'synced' };
    }
    if (next.undoPending && next.undoneAt) {
        if (!(await pushUndo(next))) return next;
        next = { ...next, undoPending: false };
    }
    return next;
}


/** Fold a sync result back into the store without clobbering changes made while it was in flight. */
function applySyncResult(current: StoredFact, result: StoredFact): StoredFact {
    // An undo made while we were syncing has not reached the server: it stays pending.
    const undoPending = current.undoneAt !== result.undoneAt ? !!current.undoPending : !!result.undoPending;
    return { ...current, syncState: result.syncState === 'synced' ? 'synced' : current.syncState, undoPending };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export interface RecordCheckInInput {
    userId: string;
    kind: CheckInKind;
    /** Required for 'no_spend' (a local YYYY-MM-DD, not in the future); ignored otherwise. */
    targetDay?: string | null;
    /** Reuse to reconcile the same logical action; minted when omitted. */
    opId?: string;
    now?: Date;
}

/**
 * Persist a check-in locally FIRST, then try the server. Resolves with the fact
 * whether or not the server was reachable. Throws only for invalid input.
 */
export async function recordCheckIn(input: RecordCheckInInput): Promise<CheckInFact> {
    const { userId, kind } = input;
    if (!userId) throw new Error('recordCheckIn: userId is required');
    if (!CHECKIN_KINDS.includes(kind)) throw new Error(`recordCheckIn: unknown kind ${String(kind)}`);
    const now = input.now ?? new Date();
    const creditDay = localDayKey(now);

    let targetDay: string | null = null;
    if (kind === 'no_spend') {
        if (!isDayKey(input.targetDay)) throw new Error('recordCheckIn: no_spend needs a valid targetDay (YYYY-MM-DD)');
        if (input.targetDay > creditDay) throw new Error('recordCheckIn: no_spend targetDay cannot be in the future');
        targetDay = input.targetDay;
    }

    const opId = input.opId ?? uuidv4();
    const fresh: StoredFact = {
        opId,
        userId,
        kind,
        creditDay,
        targetDay,
        timeZone: deviceTimeZone(),
        capturedAt: now.toISOString(),
        undoneAt: null,
        syncState: 'local',
    };

    const { stored, created } = await withUserLock(userId, async () => {
        const facts = await readStored(userId);
        const existing = facts.find((f) => f.opId === opId);
        if (existing) return { stored: existing, created: false };
        await writeStored(userId, [...facts, fresh]);
        return { stored: fresh, created: true };
    });
    if (created) emitCheckInChanged(userId);

    const synced = await syncOne(stored);
    if (synced === stored) return publicFact(stored);

    const final = await withUserLock(userId, async () => {
        const facts = await readStored(userId);
        const idx = facts.findIndex((f) => f.opId === opId);
        if (idx < 0) return synced;
        facts[idx] = applySyncResult(facts[idx], synced);
        await writeStored(userId, facts);
        return facts[idx];
    });
    emitCheckInChanged(userId);
    return publicFact(final);
}

/**
 * Undo a check-in. The local undo is immediate; the server update is queued
 * (replayed by flushPendingCheckIns) when offline or when the insert has not
 * landed yet. Resolves with the updated fact, or null if the opId is unknown.
 */
export async function undoCheckIn(userId: string, opId: string, now: Date = new Date()): Promise<CheckInFact | null> {
    const marked = await withUserLock(userId, async () => {
        const facts = await readStored(userId);
        const idx = facts.findIndex((f) => f.opId === opId);
        if (idx < 0) return null;
        const current = facts[idx];
        if (current.undoneAt) return current;
        const next: StoredFact = { ...current, undoneAt: now.toISOString(), undoPending: true };
        facts[idx] = next;
        await writeStored(userId, facts);
        return next;
    });
    if (!marked) return null;
    emitCheckInChanged(userId);

    const synced = await syncOne(marked);
    if (synced === marked) return publicFact(marked);
    const final = await withUserLock(userId, async () => {
        const facts = await readStored(userId);
        const idx = facts.findIndex((f) => f.opId === opId);
        if (idx < 0) return synced;
        facts[idx] = applySyncResult(facts[idx], synced);
        await writeStored(userId, facts);
        return facts[idx];
    });
    emitCheckInChanged(userId);
    return publicFact(final);
}

/**
 * Replay this user's pending inserts and undos (and no one else's). Idempotent:
 * inserts conflict-ignore on (user_id, op_id) and an undo just re-sets undone_at.
 * Resolves with how many facts finished syncing.
 */
export async function flushPendingCheckIns(userId: string): Promise<number> {
    const pending = (await withUserLock(userId, () => readStored(userId))).filter(
        (f) => f.syncState !== 'synced' || f.undoPending,
    );
    if (pending.length === 0) return 0;

    const results: StoredFact[] = [];
    for (const f of pending) results.push(await syncOne(f));
    const changed = results.filter((r, i) => r !== pending[i]);
    if (changed.length === 0) return 0;

    await withUserLock(userId, async () => {
        const facts = await readStored(userId);
        for (const r of changed) {
            const idx = facts.findIndex((f) => f.opId === r.opId);
            if (idx < 0) continue;
            facts[idx] = applySyncResult(facts[idx], r);
        }
        await writeStored(userId, facts);
    });
    emitCheckInChanged(userId);
    return changed.length;
}

function inRange(f: CheckInFact, fromDay: string, toDay: string): boolean {
    const credit = f.creditDay >= fromDay && f.creditDay <= toDay;
    const target = f.targetDay !== null && f.targetDay >= fromDay && f.targetDay <= toDay;
    return credit || target;
}

interface ServerRow {
    op_id: string;
    kind: CheckInKind;
    credit_day: string;
    target_day: string | null;
    time_zone: string;
    captured_at: string;
    undone_at: string | null;
}

/**
 * Facts whose creditDay or targetDay falls in [fromDay, toDay], local and server
 * merged. Server wins on synced rows; local pending work (unsynced facts, queued
 * undos) is kept. Nothing is excluded: undone facts come back with undoneAt set.
 * A failed server read returns the local view.
 */
export async function loadCheckInFacts(
    userId: string,
    range: { fromDay: string; toDay: string },
): Promise<CheckInFact[]> {
    const { fromDay, toDay } = range;
    const local = await withUserLock(userId, () => readStored(userId));

    let serverRows: ServerRow[] | null = null;
    try {
        const { data, error } = await withDeadline(
            supabase
                .from(TABLE)
                .select('op_id, kind, credit_day, target_day, time_zone, captured_at, undone_at')
                .eq('user_id', userId)
                .or(
                    `and(credit_day.gte.${fromDay},credit_day.lte.${toDay}),and(target_day.gte.${fromDay},target_day.lte.${toDay})`,
                ),
        );
        if (!error && Array.isArray(data)) serverRows = data as ServerRow[];
    } catch {
        serverRows = null;
    }

    if (!serverRows) return local.map(publicFact).filter((f) => inRange(f, fromDay, toDay));

    const byOp = new Map<string, StoredFact>(local.map((f) => [f.opId, f]));
    for (const row of serverRows) {
        if (!CHECKIN_KINDS.includes(row.kind) || !isDayKey(row.credit_day)) continue;
        const mine = byOp.get(row.op_id);
        const fromServer: StoredFact = {
            opId: row.op_id,
            userId,
            kind: row.kind,
            creditDay: row.credit_day,
            targetDay: row.target_day && isDayKey(row.target_day) ? row.target_day : null,
            timeZone: row.time_zone,
            capturedAt: row.captured_at,
            undoneAt: row.undone_at,
            syncState: 'synced',
        };
        if (mine?.undoPending && mine.undoneAt) {
            // A queued local undo has not reached the server yet; it still stands.
            fromServer.undoneAt = mine.undoneAt;
            fromServer.undoPending = true;
        }
        byOp.set(row.op_id, fromServer);
    }

    if (serverRows.length > 0) {
        // Cache server rows so a reinstall's history survives going offline; never drop local pending work.
        await withUserLock(userId, async () => {
            const current = await readStored(userId);
            const merged = new Map<string, StoredFact>(current.map((f) => [f.opId, f]));
            for (const row of serverRows!) {
                const incoming = byOp.get(row.op_id);
                if (!incoming) continue;
                const existing = merged.get(row.op_id);
                // Local state changed since our read (a new undo, an unsynced fact): leave it for flush.
                if (existing && (existing.syncState !== 'synced' || existing.undoPending)) continue;
                merged.set(row.op_id, incoming);
            }
            await writeStored(userId, [...merged.values()]);
        });
    }

    return [...byOp.values()].map(publicFact).filter((f) => inRange(f, fromDay, toDay));
}

/** target_days of non-undone no_spend facts. */
export function declaredNoSpendDays(facts: readonly CheckInFact[]): Set<string> {
    const days = new Set<string>();
    for (const f of facts) {
        if (f.kind === 'no_spend' && !f.undoneAt && f.targetDay) days.add(f.targetDay);
    }
    return days;
}

/** True when any non-undone fact (no_spend included) was performed on local `day`. Duplicates count once. */
export function hasCheckedInOn(facts: readonly CheckInFact[], day: string): boolean {
    return facts.some((f) => !f.undoneAt && f.creditDay === day);
}

/** Sign-out: forget one account's synced local check-ins; unsynced ones stay for that account's next flush. Server rows are untouched. */
export async function clearCheckInsForUser(userId: string): Promise<void> {
    // Sign-out: drop this account's synced copies, but KEEP work that has not reached the
    // server yet (an unsynced declaration or a queued undo). The store is keyed by user id
    // and only that user's flush replays it, so keeping it can't leak to another account;
    // dropping it would revive an undone "Nothing today" from the server on next sign-in.
    await withUserLock(userId, async () => {
        try {
            const pending = (await readStored(userId)).filter((f) => f.syncState !== 'synced' || f.undoPending);
            if (pending.length > 0) await writeStored(userId, pending);
            else await AsyncStorage.removeItem(checkInsStorageKey(userId));
        } catch {
            // Nothing useful to do if storage is unavailable.
        }
    });
    emitCheckInChanged(userId);
}
