// Records the business cash engine reads. Deliberately separate from the
// personal app's types: a business workspace is not a personal wallet, and
// lib/safeToSpend.ts is not relabelled for it (plan §5).
//
// Pure types — no React, no supabase, no react-native.

import type { Pence } from './money';

/** A calendar day as 'YYYY-MM-DD'. Compared via utils/calendarDays, never ms maths. */
export type DayKey = string;

/**
 * Unknown, confirmed none and entered are three different states. An empty
 * list is never read as "nothing due" unless the owner said so.
 */
export type KnownState = 'unknown' | 'confirmed_none' | 'entered';

export interface BalanceSnapshot {
    id: string;
    /** Combined cash across the business accounts the owner listed. May be negative. */
    amountPence: Pence;
    currency: string;
    /** The day the owner read this balance. Older than 7 days = stale. */
    asOf: DayKey;
}

export type ObligationDirection = 'payment' | 'receipt';

/**
 * Cash is not profit (plan §7). Internal transfers move money between the
 * business's own accounts, so they never change combined cash; owner money and
 * loans are real cash in but not sales.
 */
export type ObligationNature = 'trading' | 'internal_transfer' | 'owner_money' | 'loan';

/** expected = still to happen; paid = already in the balance; duplicate = owner said it repeats another row. */
export type ObligationStatus = 'expected' | 'paid' | 'cancelled' | 'duplicate';

export type Repeat = 'none' | 'monthly';

export interface Obligation {
    id: string;
    direction: ObligationDirection;
    label: string;
    amountPence: Pence;
    currency: string;
    /** Payments: the due date. Receipts: the date the owner expects the money. */
    dueDate: DayKey;
    repeat: Repeat;
    nature: ObligationNature;
    /** Receipts only: confirmed money counts in the verdict, unconfirmed is shown apart. */
    confirmed: boolean;
    status: ObligationStatus;
    /** Set with status 'duplicate': the row this one repeats. */
    duplicateOf?: string | null;
    /** Rows the owner confirmed are separate real items, not duplicates of this one. */
    distinctFrom?: string[];
    /** Payments only: the reserve this bill is paid from (e.g. the tax bill from the tax reserve). */
    reserveId?: string | null;
}

export interface Reserve {
    id: string;
    label: string;
    amountPence: Pence;
    currency: string;
}

export interface BusinessInputs {
    currency: string;
    balance: BalanceSnapshot | null;
    /** Whether the owner has told us the bills due in the next 30 days. */
    billsState: KnownState;
    obligations: Obligation[];
    reservesState: KnownState;
    reserves: Reserve[];
    /** The cushion the owner wants to keep. null = not chosen yet. */
    bufferPence: Pence | null;
}

export interface Proposal {
    label: string;
    amountPence: Pence;
    date: DayKey;
    repeat: Repeat;
}
