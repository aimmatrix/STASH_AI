// lib/catchUp/types.ts
//
// Shared types for the catch-up check-in foundation (slice F). Pure: no React,
// no supabase, no AsyncStorage. Contract: docs/implementation/catch-up/CONTRACT.md.
//
// A "fact" is one deliberate catch-up the person did. It is NOT a transaction:
// a no-spend fact never becomes an expense and never moves a balance.

/**
 * What counts as a deliberate catch-up (logging-habit plan §2). Deliberately a
 * closed list: a balance check and an automatic/background import are NOT here,
 * so nothing can record them as a check-in by accident.
 */
export const CATCHUP_KINDS = ['expense_save', 'reviewed_import', 'up_to_date', 'no_spend'] as const;
export type CatchUpKind = (typeof CATCHUP_KINDS)[number];

/** Kinds that are a real record of spending (anything but a zero-spend claim). */
export type SpendingCatchUpKind = Exclude<CatchUpKind, 'no_spend'>;

/**
 * Readable scope of a no-spend claim: "nothing spent across the accounts/cash
 * you track in Stash" (`all_tracked`) or a named subset. Never amounts or
 * merchants. Stored as jsonb in `catchup_checkins.scope`.
 */
export interface NoSpendScope {
    v: 1;
    all_tracked: boolean;
    account_ids?: string[];
    includes_cash?: boolean;
}

/** One check-in fact, shaped exactly like a `catchup_checkins` row (minus id/created_at). */
export interface CatchUpFact {
    /** Client-minted idempotency key, unique per owner. */
    operation_id: string;
    /** The account that created it. Queued work never replays under another login. */
    user_id: string;
    kind: CatchUpKind;
    /** Captured local calendar day, 'YYYY-MM-DD', in `time_zone`. The day that earns credit. */
    local_day: string;
    /** IANA zone the day was computed in (informational; local_day is authoritative). */
    time_zone: string;
    /** no_spend only: the single date declared as no spending. null for every other kind. */
    no_spend_date: string | null;
    /** no_spend only. null for every other kind. */
    scope: NoSpendScope | null;
    /** transactions.external_id of the linked expense, when there is one. */
    linked_operation_id: string | null;
    /** ISO instant the person did it (device clock). */
    captured_at: string;
    /** ISO instant the person undid it. Monotone: once set it stays. */
    undone_at: string | null;
    /** ISO instant later spending ended the zero-spend claim. The day keeps its credit. */
    superseded_at: string | null;
}

/**
 * Where a fact is on its way to the server.
 *  synced   — the server has it.
 *  pending  — durable on this phone only ("Saved on this phone — will sync").
 *  rejected — the server permanently refused it; it earns nothing.
 */
export type SyncState = 'synced' | 'pending' | 'rejected';

export interface LocalFact extends CatchUpFact {
    sync: SyncState;
}

interface OpBase {
    /** Unique per logical operation, so a double tap queues it once. */
    id: string;
    /** Owner. Replayed only while this account is the signed-in one. */
    user_id: string;
    queued_at: string;
    attempts?: number;
    lastAttemptAt?: string;
    lastError?: string;
}

/** A typed, durable check-in operation. Deliberately NOT an OfflineTransaction. */
export type PendingOp =
    | (OpBase & { type: 'record'; fact: CatchUpFact })
    | (OpBase & { type: 'undo'; operation_id: string; at: string })
    | (OpBase & { type: 'supersede'; no_spend_date: string; at: string });

/** Everything this phone remembers about one account's check-ins. */
export interface LocalState {
    v: 1;
    user_id: string;
    facts: LocalFact[];
    /** Work still to send, in order. */
    ops: PendingOp[];
    /** Work the server permanently refused (kept for diagnosis, never replayed). */
    rejected: PendingOp[];
    /** ISO time of the last successful server read, or null. */
    fetched_at: string | null;
}

/** Today, as the Home journey should show it. */
export interface CatchUpTodayState {
    /**
     * none        — nothing counted today.
     * checked_in  — a synced check-in (any kind; `noSpendSuperseded` if a no-spend that later spending ended).
     * no_spend    — a synced, still-valid zero-spend claim for today.
     * queued      — counted on this phone, not on the server yet.
     */
    status: 'none' | 'checked_in' | 'no_spend' | 'queued';
    kind: CatchUpKind | null;
    /** The fact to pass to undoCatchUp for today's primary check-in. */
    operationId: string | null;
    /** true when the primary fact is a no-spend that later spending superseded (credit kept, claim gone). */
    noSpendSuperseded: boolean;
}

export interface WeekDay {
    /** 'YYYY-MM-DD' */
    day: string;
    completed: boolean;
    isToday: boolean;
    isFuture: boolean;
}

export interface WeekProgress {
    /** Monday 'YYYY-MM-DD' */
    weekStart: string;
    /** Sunday 'YYYY-MM-DD' */
    weekEnd: string;
    /** Always seven, Monday to Sunday. */
    days: WeekDay[];
    completedDays: string[];
    completedCount: number;
    /** Weekly habit: at least one completed catch-up in the week. Separate from the daily count. */
    habitMet: boolean;
}
