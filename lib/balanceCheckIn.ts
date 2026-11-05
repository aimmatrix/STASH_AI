// lib/balanceCheckIn.ts
//
// The daily balance check-in (docs/audits/logging-deep-dive-2026-09-27, option
// A): instead of itemising every purchase, the user types the balance their
// bank app shows. The gap between that and what we tracked is the spending we
// didn't know about, and "£X a day until your loan" is right again at once.
//
// Saving goes through the same atomic RPC as the old "Update balance" pop-up
// (set_manual_wallet_balance_with_adjustment): it sets profiles.manual_wallet_
// balance and writes ONE audit row (category 'Adjustment', type 'transfer'),
// which spending totals ignore. The row's merchant is CHECK_IN_MERCHANT, which
// is how the plan card and the metrics tell a check-in from a hand-typed fix.
//
// If the balance went down and the user says what it was on, labelCheckInSpend
// turns that one row into real spending (type 'expense' + the category). No
// trigger fires on UPDATE of transactions and none moves a balance, so this
// never takes the money off twice.

// This module stays light (constants, pure helpers, one read) because
// hooks/usePlanWeek imports it; the writes and their side effects live in
// lib/balanceCheckInSave.ts.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';
import { parseMoneyInput } from './parseMoneyInput';
import { getWeekWindow } from './budgetPeriod';

/** Written as the audit row's merchant. Never translated: it is a marker. */
export const CHECK_IN_MERCHANT = 'Balance check-in';

/** The "What was it on?" chips, in order. All are CATEGORIES names. */
export const CHECK_IN_CATEGORIES = ['Food', 'Transport', 'Shopping', 'Entertainment', 'Other'] as const;
export type CheckInCategory = (typeof CHECK_IN_CATEGORIES)[number];

/**
 * Where the sheet was opened from. 'home_balance' = the balance row on Home's
 * hero; 'accounts' = the main account card's "Update balance" on Accounts;
 * 'scan' = the scanner's "Match my bank" card (no sheet: the bank balance read
 * off the screenshot is saved directly).
 */
export type CheckInSource = 'plan_card' | 'reminder' | 'link' | 'home_balance' | 'accounts' | 'scan';

export type CheckInDirection = 'down' | 'up' | 'same';

export interface CheckInResult {
    direction: CheckInDirection;
    /** Size of the change, always >= 0. */
    amount: number;
    /** The audit row, when one was written (not on 'same'). */
    transactionId: string | null;
}

/** Pure: which way the balance moved, from the RPC's signed difference. */
export function checkInDirection(difference: number): CheckInDirection {
    if (!Number.isFinite(difference) || Math.abs(difference) < 0.005) return 'same';
    return difference < 0 ? 'down' : 'up';
}

/** Pure: the typed balance is one the RPC will accept (a number, 0 or more). */
export function isValidCheckInBalance(value: number): boolean {
    return Number.isFinite(value) && value >= 0;
}

/**
 * Pure: the typed balance as a number the RPC should get, or NaN. Stricter
 * than parseMoneyInput on its own, which reads "2424.382424.38" (a paste, or
 * keystrokes landing twice) as 2424.382424 and would write a meaningless
 * sub-penny adjustment: a balance has at most two decimal places, and 0 or
 * more (the RPC refuses a negative one). Rounded to the penny.
 */
export function parseCheckInBalance(raw: string, currency?: string): number {
    const n = parseMoneyInput(raw, currency);
    if (!isValidCheckInBalance(n)) return Number.NaN;
    const pennies = n * 100;
    if (Math.abs(pennies - Math.round(pennies)) > 1e-6) return Number.NaN;
    return Math.round(pennies) / 100;
}

/**
 * Pure: whether the check-in's target, the main account (profiles'
 * manual wallet), is the account this user actually keeps money in. Mirrors
 * lib/accountPagerPages withMainAccountPage: with bank accounts and a zero
 * wallet, Home hides the main account, so typing "your balance" there would
 * add a phantom copy of a bank balance to Total. Those users log one spend
 * instead.
 */
export function checkInFitsMainAccount(walletBalance: number | null, otherAccounts: number): boolean {
    return !(otherAccounts > 0 && (walletBalance ?? 0) === 0);
}

/** True when an ISO timestamp falls on the device's current calendar day. */
export function isToday(iso: string | null | undefined, now: Date = new Date()): boolean {
    if (!iso) return false;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return false;
    return d.getFullYear() === now.getFullYear()
        && d.getMonth() === now.getMonth()
        && d.getDate() === now.getDate();
}

const localKey = (userId: string) => `@stashai:balance_checkin_last:${userId}`;
/** This device's recent check-ins, newest first: the week count's source for no-change check-ins. */
const recentKey = (userId: string) => `@stashai:balance_checkin_recent:${userId}`;
/** Two weeks is plenty for a this-week count. */
const RECENT_CHECKINS_KEPT = 14;

async function readRecentCheckIns(userId: string): Promise<string[]> {
    try {
        const raw = await AsyncStorage.getItem(recentKey(userId));
        const list: unknown = raw ? JSON.parse(raw) : [];
        return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : [];
    } catch {
        return [];
    }
}

/**
 * Remember this device's latest check-in. A check-in that finds the balance
 * unchanged writes no row (the RPC returns early), but the user still checked
 * in, so the plan card must still say "Balance updated today". Never throws.
 */
export async function rememberCheckIn(userId: string, at: Date = new Date()): Promise<void> {
    try {
        await AsyncStorage.setItem(localKey(userId), at.toISOString());
    } catch {
        /* the server row still covers every check-in that moved money */
    }
    // And the recent list, so a week of "same as last time" check-ins (no
    // rows) still counts on the plan card's "N days this week".
    try {
        const next = [at.toISOString(), ...(await readRecentCheckIns(userId))].slice(0, RECENT_CHECKINS_KEPT);
        await AsyncStorage.setItem(recentKey(userId), JSON.stringify(next));
    } catch {
        /* the count falls back to rows + the latest marker */
    }
}

/**
 * This phone's own record of the last check-in (rememberCheckIn), with no network
 * read: for the offline queue, which decides at enqueue time. Null when none or the
 * read fails. A check-in made on another device is not seen here (fetchLastCheckInAt
 * reads the server row as well, and is what the online paths use). Never throws.
 */
export async function readLocalCheckInAt(userId: string): Promise<string | null> {
    try {
        return await AsyncStorage.getItem(localKey(userId));
    } catch {
        return null;
    }
}

/** Where an entry sits against the last balance check-in, by LOCAL calendar day. */
export type CheckInPlacement = 'before' | 'same_day' | 'after' | 'unknown';

/**
 * Pure: an entry dated on a local day BEFORE the last check-in's day is already in
 * the balance that check-in set ('before'); on the same day it cannot be told from
 * the date alone ('same_day': ask, never guess); later is new spending ('after').
 * 'unknown' when there is no check-in or either time is unreadable: treat as 'after'
 * (the wallet moves, exactly as it always did).
 */
export function placeAgainstCheckIn(entryAt: string | Date, checkInAt: string | null | undefined): CheckInPlacement {
    if (!checkInAt) return 'unknown';
    const entry = entryAt instanceof Date ? entryAt : new Date(entryAt);
    const check = new Date(checkInAt);
    if (Number.isNaN(entry.getTime()) || Number.isNaN(check.getTime())) return 'unknown';
    const a = localDay(entry);
    const b = localDay(check);
    return a < b ? 'before' : a === b ? 'same_day' : 'after';
}

/** Later of two ISO timestamps; either may be missing. */
function latest(a: string | null, b: string | null): string | null {
    if (!a) return b;
    if (!b) return a;
    return new Date(a).getTime() >= new Date(b).getTime() ? a : b;
}

/**
 * The newest check-in's timestamp: the newest check-in row, or this device's
 * own record of one (see rememberCheckIn), whichever is later. Null when there
 * is none or both reads fail. Never throws.
 */
export async function fetchLastCheckInAt(userId: string): Promise<string | null> {
    let local: string | null = null;
    try {
        local = await AsyncStorage.getItem(localKey(userId));
    } catch {
        local = null;
    }
    try {
        const { data, error } = await supabase
            .from('transactions')
            .select('created_at')
            .eq('user_id', userId)
            .eq('merchant', CHECK_IN_MERCHANT)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();
        if (error) return local;
        return latest((data as { created_at?: string } | null)?.created_at ?? null, local);
    } catch {
        return local;
    }
}

/** Local calendar day key (device time), e.g. "2026-09-28". */
function localDay(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Pure: how many distinct local days in [start, end) have a check-in, from
 * row timestamps plus this device's own marker (a no-change check-in writes no
 * row). Unparseable values are ignored.
 */
export function countCheckInDays(
    timestamps: readonly (string | null | undefined)[],
    window: { start: Date; end: Date },
): number {
    const days = new Set<string>();
    for (const iso of timestamps) {
        if (!iso) continue;
        const at = new Date(iso);
        const time = at.getTime();
        if (!Number.isFinite(time) || time < window.start.getTime() || time >= window.end.getTime()) continue;
        days.add(localDay(at));
    }
    return days.size;
}

/**
 * Days this calendar week (Mon–Sun, device time) with a balance check-in: the
 * reward line on the plan card ("Balance updated today · 3 days this week",
 * launch review 2026-09-27, 5.3). Never throws; a failed read counts only what
 * this device remembers.
 */
export async function fetchCheckInDaysThisWeek(userId: string, now: Date = new Date()): Promise<number> {
    const window = getWeekWindow(now);
    let local: string | null = null;
    try {
        local = await AsyncStorage.getItem(localKey(userId));
    } catch {
        local = null;
    }
    const recent = await readRecentCheckIns(userId);
    try {
        const { data, error } = await supabase
            .from('transactions')
            .select('created_at')
            .eq('user_id', userId)
            .eq('merchant', CHECK_IN_MERCHANT)
            .gte('created_at', window.start.toISOString())
            .limit(50);
        const rows = error ? [] : ((data ?? []) as { created_at?: string | null }[]);
        return countCheckInDays([...rows.map((row) => row.created_at), local, ...recent], window);
    } catch {
        return countCheckInDays([local, ...recent], window);
    }
}
