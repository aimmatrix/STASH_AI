/**
 * lib/plan/firstUseSource.ts
 *
 * "How did you hear about Stash?": the one skippable row on the first-use card's
 * done state (after the first saved expense or scan, under the before/after line).
 * It exists because nobody knows where installs come from: the install attribution
 * (lib/installAttributionCapture.ts) only sees a link or a code, never "a friend" or
 * "TikTok" said out loud.
 *
 * Asked ONCE per account on this device: an answer and a Skip both write
 * `acquisition_source_v1:<userId>` to AsyncStorage, and the row never shows again.
 * An answer sends `acquisition_source_answered { source }` (a closed word, never
 * free text) and one person property, `self_reported_source`. It is deliberately
 * NOT `acquisition_source`: that property is the measured install attribution, and a
 * spoken answer must never overwrite it. No profile column, no migration. A Skip is
 * remembered but not sent.
 *
 * Best-effort like every AsyncStorage store here: an unreadable record reads as
 * "not asked" and a failed write sends nothing (the row is asked again next time, so
 * one answer is never counted twice).
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { setPersonProps, track } from '../analytics';
import { ACQUISITION_SOURCES, type AcquisitionSource } from '../analyticsCatalogue';

export type { AcquisitionSource };

const key = (userId: string) => `acquisition_source_v1:${userId}`;

/**
 * The chips, in display order. English labels (translated where they are drawn, by
 * translateUiString): "A friend" and "Other" are generic sources; TikTok and Instagram are
 * brand names and render as they are in every language.
 */
export const ACQUISITION_OPTIONS: readonly { source: AcquisitionSource; label: string }[] = [
    { source: 'tiktok', label: 'TikTok' },
    { source: 'instagram', label: 'Instagram' },
    { source: 'friend', label: 'A friend' },
    { source: 'app_store', label: 'App Store search' },
    { source: 'ai_assistant', label: 'AI assistant' },
    { source: 'other', label: 'Other' },
];

export type AcquisitionAsked = 'answered' | 'skipped';

/** The stored outcome, or null when the question has not been asked (or the record is unreadable). */
export async function readAcquisitionAsked(userId: string): Promise<AcquisitionAsked | null> {
    if (!userId) return null;
    try {
        const raw = await AsyncStorage.getItem(key(userId));
        if (!raw) return null;
        const parsed = JSON.parse(raw) as { outcome?: unknown } | null;
        return parsed?.outcome === 'answered' || parsed?.outcome === 'skipped' ? parsed.outcome : null;
    } catch {
        return null;
    }
}

/** Two taps in the same tick must not both record: the first one claims the account synchronously. */
const inFlight = new Set<string>();

async function store(userId: string, outcome: AcquisitionAsked, source: AcquisitionSource | null): Promise<boolean> {
    if (!userId || inFlight.has(userId)) return false;
    inFlight.add(userId);
    try {
        if (await readAcquisitionAsked(userId)) return false;
        try {
            await AsyncStorage.setItem(key(userId), JSON.stringify({ outcome, ...(source ? { source } : {}), at: new Date().toISOString() }));
        } catch {
            return false;
        }
        return true;
    } finally {
        inFlight.delete(userId);
    }
}

/**
 * Record the answer, once. Resolves true when THIS call recorded it (stored, then sent);
 * false when the account already answered or skipped, the value is not one of the chips,
 * or the store failed (nothing is sent then).
 */
export async function recordAcquisitionSource(userId: string, source: AcquisitionSource): Promise<boolean> {
    if (!(ACQUISITION_SOURCES as readonly string[]).includes(source)) return false;
    if (!(await store(userId, 'answered', source))) return false;
    try { track('acquisition_source_answered', { source }); } catch { /* best-effort */ }
    try { setPersonProps({ self_reported_source: source }); } catch { /* best-effort */ }
    return true;
}

/** "Skip": remembered so the row never comes back, and not sent anywhere. */
export async function skipAcquisitionSource(userId: string): Promise<boolean> {
    return store(userId, 'skipped', null);
}
