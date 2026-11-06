// lib/moneyStretch/offerStore.ts
//
// The Money Stretch offer history: what was shown, dismissed ("Not now") and
// accepted, per user, so lib/moneyStretch/offerPolicy.decideOffer can keep its
// one-sheet-per-period and rolling 7-day caps.
//
// DEVICE-LOCAL IN v1. The history lives in AsyncStorage on this install only: it
// does not follow the user to another device and a reinstall clears it, so the
// caps can be bypassed that way. The plan calls for a shared (server-side) record;
// until then this is the best available guard, and decideOffer's own rules
// (no sheet while a stretch is active, one period key per money date) bound the
// damage. Keyed per user id so two accounts on one device never share a cap.
//
// Never throws. A failed READ returns null (the policy then stays quiet:
// 'history_unavailable') rather than [] (which would let an extra sheet through).

import AsyncStorage from '@react-native-async-storage/async-storage';
import type { OfferEventType, OfferHistoryRecord, OfferSurface } from './offerPolicy';

/** The newest entries kept; the 7-day cap needs far fewer, this bounds storage. */
export const MAX_OFFER_HISTORY = 20;
export const OFFER_HISTORY_KEY = '@stashai:money_stretch_offers_v1';

export function offerHistoryKey(userId: string): string {
    return `${OFFER_HISTORY_KEY}:${userId}`;
}

const TYPES: ReadonlySet<string> = new Set<OfferEventType>(['shown', 'dismissed', 'accepted']);

/** Pure: keep only well-formed records, newest first, at most `max`. */
export function normalizeOfferHistory(raw: unknown, max: number = MAX_OFFER_HISTORY): OfferHistoryRecord[] {
    if (!Array.isArray(raw)) return [];
    const out: OfferHistoryRecord[] = [];
    for (const item of raw) {
        if (!item || typeof item !== 'object') continue;
        const { type, at, periodKey, surface } = item as Record<string, unknown>;
        if (typeof type !== 'string' || !TYPES.has(type)) continue;
        if (typeof at !== 'number' || !Number.isFinite(at)) continue;
        if (typeof periodKey !== 'string' || periodKey === '') continue;
        out.push({
            type: type as OfferEventType,
            at,
            periodKey,
            ...(surface === 'sheet' || surface === 'row' ? { surface: surface as OfferSurface } : {}),
        });
    }
    return out.sort((a, b) => b.at - a.at).slice(0, max);
}

/** Pure: the history with `record` added (newest first, capped). */
export function appendOfferRecord(
    history: readonly OfferHistoryRecord[],
    record: OfferHistoryRecord,
    max: number = MAX_OFFER_HISTORY,
): OfferHistoryRecord[] {
    return normalizeOfferHistory([record, ...history], max);
}

/** The stored history, newest first, or null when it could not be read. */
export async function loadOfferHistory(userId: string): Promise<OfferHistoryRecord[] | null> {
    if (!userId) return null;
    try {
        const raw = await AsyncStorage.getItem(offerHistoryKey(userId));
        return raw ? normalizeOfferHistory(JSON.parse(raw)) : [];
    } catch {
        return null;
    }
}

// Writes for one key are chained so two quick events cannot read the same snapshot and drop one.
const writeChains = new Map<string, Promise<unknown>>();

/**
 * Record that an offer was shown / dismissed / accepted. Resolves to the updated
 * history, or null when storage failed (nothing was recorded).
 */
export function recordOfferEvent(
    userId: string,
    event: { type: OfferEventType; periodKey: string; surface?: OfferSurface; at?: number },
): Promise<OfferHistoryRecord[] | null> {
    if (!userId || !event.periodKey) return Promise.resolve(null);
    const key = offerHistoryKey(userId);
    const run = async (): Promise<OfferHistoryRecord[] | null> => {
        try {
            const raw = await AsyncStorage.getItem(key);
            const current = raw ? normalizeOfferHistory(JSON.parse(raw)) : [];
            const next = appendOfferRecord(current, {
                type: event.type,
                at: event.at ?? Date.now(),
                periodKey: event.periodKey,
                ...(event.surface ? { surface: event.surface } : {}),
            });
            await AsyncStorage.setItem(key, JSON.stringify(next));
            return next;
        } catch {
            return null;
        }
    };
    const chained = (writeChains.get(key) ?? Promise.resolve()).then(run, run);
    writeChains.set(key, chained);
    return chained;
}

/** Forget the history (sign-out / test helper). Never throws. */
export async function clearOfferHistory(userId: string): Promise<void> {
    try {
        await AsyncStorage.removeItem(offerHistoryKey(userId));
    } catch {
        /* best-effort */
    }
}
