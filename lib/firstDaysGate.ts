/**
 * "First days" and "active days": the two clocks that keep a new user's first
 * sessions quiet (no tours, roasts, review or survey asks).
 *
 *   First days  → now − auth user.created_at < 72h. A missing or unparseable
 *                 created_at is NOT first days (fail open to today's app).
 *   Active day  → a distinct local YYYY-MM-DD on which a signed-in user opened
 *                 the app, stored per user id on this install (newest 30).
 *
 * The 5-active-day gate on review, rating and survey asks is for NEW accounts.
 * The counter only starts when this build lands, so an account that is
 * clearly established (created ESTABLISHED_ACCOUNT_DAYS or more ago and
 * activated on this install) is past the gate without re-counting. The list
 * is keyed per user, so a new account on a device an older account used
 * starts from zero.
 *
 * AsyncStorage only: no posthog or native imports, so it is jest-safe (same
 * reason as lib/activationFlag.ts).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ACTIVATED_FLAG_KEY } from './activationFlag';

export const FIRST_DAYS_MS = 72 * 60 * 60 * 1000;
/** Prefix of the per-user list: `${ACTIVE_DAYS_KEY}:${userId}` (see activeDaysKey). */
export const ACTIVE_DAYS_KEY = '@stashai:active_days_v1';
/** The account the gate answers for when a caller has no user id: the last one recorded. */
export const ACTIVE_DAYS_ACCOUNT_KEY = '@stashai:active_days_account_v1';
export const MIN_ACTIVE_DAYS_FOR_ASKS = 5;
/** An activated account at least this old is past the active-day gate. */
export const ESTABLISHED_ACCOUNT_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_ACTIVE_DAYS_KEPT = 30;
const DAY_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function activeDaysKey(userId: string): string {
    return `${ACTIVE_DAYS_KEY}:${userId}`;
}

interface ActiveAccount {
    userId: string;
    createdAt: string | null;
}

export function isInFirstDays(createdAt: string | null | undefined, now: number = Date.now()): boolean {
    if (typeof createdAt !== 'string' || createdAt.trim() === '') return false;
    const created = Date.parse(createdAt);
    if (!Number.isFinite(created)) return false;
    return now - created < FIRST_DAYS_MS;
}

/** Local calendar day, YYYY-MM-DD. */
export function localDayKey(d: Date = new Date()): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

async function readActiveDays(userId: string): Promise<string[]> {
    const raw = await AsyncStorage.getItem(activeDaysKey(userId));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return [...new Set(parsed.filter((x): x is string => typeof x === 'string' && DAY_KEY_RE.test(x)))];
}

async function readActiveAccount(): Promise<ActiveAccount | null> {
    const raw = await AsyncStorage.getItem(ACTIVE_DAYS_ACCOUNT_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const { userId, createdAt } = parsed as Record<string, unknown>;
    if (typeof userId !== 'string' || userId === '') return null;
    return { userId, createdAt: typeof createdAt === 'string' ? createdAt : null };
}

/**
 * Adds today (local) to this user's distinct-day list, keeping the newest 30,
 * and records the account as the one the gate answers for. Never throws.
 */
export async function recordActiveDay(
    account: { userId: string; createdAt?: string | null },
    now: Date = new Date(),
): Promise<void> {
    try {
        if (!account.userId) return;
        await AsyncStorage.setItem(ACTIVE_DAYS_ACCOUNT_KEY, JSON.stringify({
            userId: account.userId,
            createdAt: typeof account.createdAt === 'string' ? account.createdAt : null,
        }));
        const today = localDayKey(now);
        const days = await readActiveDays(account.userId).catch(() => [] as string[]);
        if (days.includes(today) && days.length <= MAX_ACTIVE_DAYS_KEPT) return;
        const next = [...new Set([...days, today])].sort().reverse().slice(0, MAX_ACTIVE_DAYS_KEPT);
        await AsyncStorage.setItem(activeDaysKey(account.userId), JSON.stringify(next));
    } catch {
        // best-effort
    }
}

/** The account the gate answers for (the last one recorded), or null. Never throws. */
export async function getActiveAccountId(): Promise<string | null> {
    try {
        return (await readActiveAccount())?.userId ?? null;
    } catch {
        return null;
    }
}

/** Distinct active days recorded for this user (default: the last recorded account); 0 on any error. */
export async function getActiveDayCount(userId?: string): Promise<number> {
    try {
        const id = userId ?? (await readActiveAccount())?.userId;
        return id ? (await readActiveDays(id)).length : 0;
    } catch {
        return 0;
    }
}

/**
 * True once the user has opened the app on at least `min` distinct days, or
 * the account is established: created ESTABLISHED_ACCOUNT_DAYS or more ago and
 * activated on this install. `userId` defaults to the last recorded account.
 * False on error or with no account (fail closed).
 */
export async function hasEnoughActiveDays(
    min: number = MIN_ACTIVE_DAYS_FOR_ASKS,
    opts: { userId?: string; now?: number } = {},
): Promise<boolean> {
    try {
        const account = await readActiveAccount();
        const userId = opts.userId ?? account?.userId;
        if (!userId) return false;
        const createdAt = account && account.userId === userId ? account.createdAt : null;
        const created = createdAt ? Date.parse(createdAt) : NaN;
        if (Number.isFinite(created) && (opts.now ?? Date.now()) - created >= ESTABLISHED_ACCOUNT_DAYS * DAY_MS) {
            if (await AsyncStorage.getItem(ACTIVATED_FLAG_KEY)) return true;
        }
        return (await readActiveDays(userId)).length >= min;
    } catch {
        return false;
    }
}
