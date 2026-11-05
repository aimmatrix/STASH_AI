// lib/catchUpDraft.ts
//
// The scanner's unsaved review, kept so "Resume review" can bring it back (catch-up
// brief §3: a returning person with a draft opens at it; changing the way they add
// spending must preserve it or explicitly discard it, never lose it silently).
//
// What is kept: the rows the scan read and the person's edits (name, amount, date,
// currency, account, ticked or not). It is on this phone only, per account, never
// sent anywhere, and cleared by a save that took every ticked row, by an explicit
// discard, and by sign-out (which already clears AsyncStorage). No image is kept:
// editing a row never needs the screenshot again.
//
// Best-effort like every AsyncStorage store here: a failed read is "no draft", a
// failed write never blocks the review. Keyed on the user id, never the auth object.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { DeviceEventEmitter } from 'react-native';

/** Emitted after the draft changes, so Home's row and the sheet re-read it. */
export const CATCHUP_DRAFT_CHANGED_EVENT = 'catchup:draft_changed';

function announce(userId: string): void {
    try {
        DeviceEventEmitter.emit(CATCHUP_DRAFT_CHANGED_EVENT, { userId });
    } catch {
        // a missing listener is not an error
    }
}

/** A review row as the scanner holds it. Only the fields the draft must restore are required here. */
export interface DraftRow {
    id: string;
    merchant: string;
    amount: number;
    dateISO: string;
    included: boolean;
    [field: string]: unknown;
}

export interface CatchUpDraft {
    v: 1;
    savedAt: string;
    rows: DraftRow[];
}

const key = (userId: string) => `@stashai_catchup_draft_v1:${userId}`;

/** Rows the person still has ticked: what "N expenses waiting" counts. */
export function draftUnsavedCount(draft: CatchUpDraft | null | undefined): number {
    if (!draft) return 0;
    return draft.rows.filter((row) => row.included).length;
}

function validRow(value: unknown): value is DraftRow {
    if (!value || typeof value !== 'object') return false;
    const r = value as Record<string, unknown>;
    return typeof r.id === 'string'
        && typeof r.merchant === 'string'
        && typeof r.amount === 'number' && Number.isFinite(r.amount)
        && typeof r.dateISO === 'string'
        && typeof r.included === 'boolean';
}

/** Parse a stored draft. Anything malformed, or with nothing to resume, is null. Pure. */
export function parseCatchUpDraft(raw: string | null | undefined): CatchUpDraft | null {
    if (!raw) return null;
    let value: unknown;
    try {
        value = JSON.parse(raw);
    } catch {
        return null;
    }
    if (!value || typeof value !== 'object') return null;
    const d = value as Partial<CatchUpDraft>;
    if (d.v !== 1 || typeof d.savedAt !== 'string' || !Array.isArray(d.rows)) return null;
    const rows = d.rows.filter(validRow);
    if (rows.length === 0) return null;
    return { v: 1, savedAt: d.savedAt, rows };
}

export async function readCatchUpDraft(userId: string): Promise<CatchUpDraft | null> {
    if (!userId) return null;
    try {
        return parseCatchUpDraft(await AsyncStorage.getItem(key(userId)));
    } catch {
        return null;
    }
}

/** Keep the review as it stands. An empty or fully-unticked review is no draft: it clears instead. */
export async function writeCatchUpDraft(userId: string, rows: readonly DraftRow[], now: Date = new Date()): Promise<void> {
    if (!userId) return;
    try {
        if (!rows.some((row) => row.included)) {
            await AsyncStorage.removeItem(key(userId));
            announce(userId);
            return;
        }
        const draft: CatchUpDraft = { v: 1, savedAt: now.toISOString(), rows: rows.map((row) => ({ ...row })) };
        await AsyncStorage.setItem(key(userId), JSON.stringify(draft));
        announce(userId);
    } catch {
        // best-effort: the review itself is unaffected
    }
}

export async function clearCatchUpDraft(userId: string): Promise<void> {
    if (!userId) return;
    try {
        await AsyncStorage.removeItem(key(userId));
        announce(userId);
    } catch {
        // best-effort
    }
}
