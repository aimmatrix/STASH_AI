// lib/billSettlements.ts
//
// "One charge settles at most one occurrence" needs a memory. A late payment (rent due the 3rd, paid the 7th) moves the
// bill's date to the 10th, and the 7th then looks like an early payment of the 10th: nothing in the data tells the two
// apart. So when a posted charge is used to settle an occurrence (advanceSubscriptionIfMatch, the auto-biller's
// earlier-day path), the charge is written down here, and every later reader (the reserve in lib/safeToSpend.ts and
// lib/billReserves.ts, the date mover, the biller) skips it.
//
// Device-local by design: no migration and no new column. The list is small (pruned after RETAIN_DAYS), held in memory
// for the synchronous readers and persisted to AsyncStorage for the next launch. A charge is identified by what a row
// already carries: normalised merchant + amount + local day. Another device that never saw the settlement falls back to
// the stateless window rule (lib/subscriptionReconcile.ts), which is the documented limit of this fix.
//
// Stays light: no Supabase, no React Native at import (AsyncStorage is required lazily), so the pure reserve code can use it.

import { normalizeMerchant } from './scanParsing';

const KEY = (userId: string) => `@stashai:bill_settled_charges:v1:${userId}`;
const RETAIN_DAYS = 120;
const MAX_ENTRIES = 300;

interface Entry { k: string; day: string }

let loadedFor: string | null = null;
let entries: Entry[] = [];

export function localDayKey(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** What identifies a posted charge for this purpose. `amount` is a positive magnitude, `day` a local YYYY-MM-DD. */
export function settlementKey(merchant: string, amount: number, day: string): string {
    return `${normalizeMerchant(merchant)}|${Math.abs(amount).toFixed(3)}|${day}`;
}

/** Sync read of the in-memory list (hydrate first where the answer must be complete). */
export function isChargeSettled(merchant: string, amount: number, day: string): boolean {
    const k = settlementKey(merchant, amount, day);
    return entries.some((e) => e.k === k);
}

/**
 * The charges (by identity, in array order) that were already used to settle an occurrence: one list entry spends one
 * charge, so two identical same-day charges and one settlement leaves one of them free.
 */
export function seedSpentCharges<T>(
    charges: readonly T[],
    view: (charge: T) => { merchant: string; amount: number; at: Date } | null,
): Set<T> {
    const spent = new Set<T>();
    if (entries.length === 0) return spent;
    const left = new Map<string, number>();
    for (const e of entries) left.set(e.k, (left.get(e.k) ?? 0) + 1);
    for (const c of charges) {
        const v = view(c);
        if (!v) continue;
        const k = settlementKey(v.merchant, v.amount, localDayKey(v.at));
        const n = left.get(k) ?? 0;
        if (n > 0) { left.set(k, n - 1); spent.add(c); }
    }
    return spent;
}

function prune(list: Entry[]): Entry[] {
    const cutoff = localDayKey(new Date(Date.now() - RETAIN_DAYS * 86_400_000));
    return list.filter((e) => e.day >= cutoff).slice(-MAX_ENTRIES);
}

/** Load this account's list into memory (once per account per launch). Never throws. */
export async function hydrateBillSettlements(userId: string): Promise<void> {
    if (!userId || loadedFor === userId) return;
    const pending = loadedFor === null ? entries : [];
    entries = [];
    loadedFor = userId;
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const AsyncStorage = (require('@react-native-async-storage/async-storage') as { default: { getItem(k: string): Promise<string | null> } }).default;
        const raw = await AsyncStorage.getItem(KEY(userId));
        const parsed: unknown = raw ? JSON.parse(raw) : [];
        const stored = Array.isArray(parsed)
            ? parsed.filter((e): e is Entry => !!e && typeof (e as Entry).k === 'string' && typeof (e as Entry).day === 'string')
            : [];
        entries = prune([...stored, ...pending, ...entries]);
    } catch {
        entries = prune([...pending, ...entries]);
    }
}

/** Write down that this charge settled an occurrence. Never throws; the in-memory list is updated first. */
export async function recordBillSettlement(userId: string, merchant: string, amount: number, day: string): Promise<void> {
    await hydrateBillSettlements(userId);
    entries = prune([...entries, { k: settlementKey(merchant, amount, day), day }]);
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const AsyncStorage = (require('@react-native-async-storage/async-storage') as { default: { setItem(k: string, v: string): Promise<void> } }).default;
        await AsyncStorage.setItem(KEY(userId), JSON.stringify(entries));
    } catch {
        /* memory still holds it for this launch */
    }
}

/** Tests only. */
export function __resetBillSettlementsForTests(): void {
    loadedFor = null;
    entries = [];
}
