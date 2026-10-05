// lib/statementScanStore.ts
//
// The last finished Money Scan, kept on the device so leaving the screen (or the
// app) does not lose it. A statement scan costs a minute and one of the account's
// free scans; getting it back must not cost another, and a second run of the same
// statement must never be what the user compares the first one against.
//
// What is stored is the raw server response plus the profile snapshot the budget
// and score were computed against. On restore it goes back through the SAME pure
// function a fresh result goes through (lib/statementResponse.processStatementResponse),
// so the restored budget and score are the ones that were shown.
//
// Every storage call is best-effort: a failure never blocks a scan and a corrupt
// or stale entry is deleted and ignored.

import AsyncStorage from '@react-native-async-storage/async-storage';
import type { StatementProfile } from './statementResponse';

/** Bump when the stored shape or what it is processed into changes. Older entries are dropped. */
export const LAST_SCAN_SCHEMA_VERSION = 1;
/** A scan older than this is not offered back. */
export const LAST_SCAN_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
/**
 * Android reads an AsyncStorage item through a ~2 MB cursor window, so a huge
 * entry is not just wasteful, it can fail to read back. Past this size the
 * itemised lines (the bulk) are left out; the budget, score and bills survive.
 */
const MAX_STORED_CHARS = 1_500_000;

export interface SavedStatementScan {
    v: number;
    /**
     * Stable id minted once when the result arrived. First-sight bookkeeping is
     * keyed on it, so the same scan can never be counted twice.
     */
    scanId: string;
    /** ISO time the analysis finished. */
    savedAt: string;
    /** The user has seen this result on screen (and the baseline bookkeeping ran). */
    seen: boolean;
    /** Currency the figures were computed in; a restore under another currency is refused. */
    currencyCode: string;
    /** Profile the score/budget were computed against, or null to read it fresh on restore. */
    profile: StatementProfile | null;
    /** The raw analyze-bank-statement response (`{ analysis, reconciliation?, ... }`). */
    data: { analysis: Record<string, unknown>; [key: string]: unknown };
}

export function lastScanKey(userId: string): string {
    return `@stashai:last_statement_scan:${userId}`;
}

/** Ids of the scans already counted (capped list, newest last). */
export function countedScansKey(userId: string): string {
    return `@stashai:statement_scans_counted:${userId}`;
}

const MAX_COUNTED_IDS = 20;

/** A fresh scan id: timestamp + random. No dependency, unique enough per device. */
export function newScanId(now: Date = new Date()): string {
    return `${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return !!value && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Parse a stored entry. Null for anything that should not be restored: not JSON,
 * the wrong shape or version, no analysis, an unreadable or future date, or older
 * than 30 days.
 */
export function parseSavedScan(raw: string | null | undefined, now: Date = new Date()): SavedStatementScan | null {
    if (typeof raw !== 'string' || raw.length === 0) return null;
    let parsed: unknown;
    try {
        parsed = JSON.parse(raw);
    } catch {
        return null;
    }
    if (!isRecord(parsed)) return null;
    if (parsed.v !== LAST_SCAN_SCHEMA_VERSION) return null;
    if (typeof parsed.savedAt !== 'string') return null;
    const savedMs = new Date(parsed.savedAt).getTime();
    if (!Number.isFinite(savedMs)) return null;
    const age = now.getTime() - savedMs;
    // A date from the future means a wrong clock when it was written: not to be trusted.
    if (age < -24 * 60 * 60 * 1000 || age > LAST_SCAN_MAX_AGE_MS) return null;
    if (typeof parsed.currencyCode !== 'string' || parsed.currencyCode.length === 0) return null;
    if (!isRecord(parsed.data) || !isRecord(parsed.data.analysis)) return null;
    const profile = isRecord(parsed.profile) ? (parsed.profile as StatementProfile) : null;
    // An entry saved before ids existed gets a deterministic one (from when it ran),
    // so two loads of the same old entry agree on it. A seen one never counts again.
    const scanId = typeof parsed.scanId === 'string' && parsed.scanId.length > 0
        ? parsed.scanId
        : `legacy-${parsed.savedAt}`;
    return {
        v: LAST_SCAN_SCHEMA_VERSION,
        scanId,
        savedAt: parsed.savedAt,
        seen: parsed.seen === true,
        currencyCode: parsed.currencyCode,
        profile,
        data: parsed.data as SavedStatementScan['data'],
    };
}

export async function clearLastScan(userId: string): Promise<void> {
    try {
        await AsyncStorage.removeItem(lastScanKey(userId));
    } catch { /* best-effort */ }
}

const SCAN_KEY_PREFIXES = ['@stashai:last_statement_scan:', '@stashai:statement_scans_counted:'];

/**
 * Sign-out cleanup: remove EVERY account's saved scan and counted-scan ids from
 * this device (prefix sweep, so it needs no user id and also catches a previous
 * account's leftovers). A saved scan holds the account's itemised transactions
 * and must not outlive the session on a shared device. Best-effort, never throws.
 */
export async function clearAllStatementScanData(): Promise<void> {
    try {
        const keys = await AsyncStorage.getAllKeys();
        const doomed = keys.filter((key) => SCAN_KEY_PREFIXES.some((prefix) => key.startsWith(prefix)));
        if (doomed.length > 0) await AsyncStorage.multiRemove(doomed);
    } catch { /* best-effort */ }
}

/** The saved scan, or null. An entry that cannot be used is deleted on the way out. */
export async function loadLastScan(userId: string, now: Date = new Date()): Promise<SavedStatementScan | null> {
    let raw: string | null = null;
    try {
        raw = await AsyncStorage.getItem(lastScanKey(userId));
    } catch {
        return null;
    }
    if (raw == null) return null;
    const saved = parseSavedScan(raw, now);
    if (!saved) await clearLastScan(userId);
    return saved;
}

export interface SaveLastScanInput {
    data: { analysis: Record<string, unknown>; [key: string]: unknown };
    profile: StatementProfile | null;
    currencyCode: string;
    seen: boolean;
    /** Minted by the caller so the same id reaches both the saved scan and the counter. */
    scanId?: string;
}

/** Save a finished result. Never throws; returns whether it was stored. */
export async function saveLastScan(
    userId: string,
    input: SaveLastScanInput,
    now: Date = new Date(),
): Promise<boolean> {
    const scanId = input.scanId || newScanId(now);
    const build = (data: SaveLastScanInput['data']): string => JSON.stringify({
        v: LAST_SCAN_SCHEMA_VERSION,
        scanId,
        savedAt: now.toISOString(),
        seen: input.seen,
        currencyCode: input.currencyCode,
        profile: input.profile,
        data,
    } satisfies SavedStatementScan);
    try {
        let serialised = build(input.data);
        if (serialised.length > MAX_STORED_CHARS) {
            const { itemized_transactions: _dropped, ...analysis } = input.data.analysis;
            serialised = build({ ...input.data, analysis });
        }
        if (serialised.length > MAX_STORED_CHARS) return false;
        await AsyncStorage.setItem(lastScanKey(userId), serialised);
        return true;
    } catch {
        return false;
    }
}

/** The user has now seen the saved result: keep it, but stop treating it as unseen. */
export async function markLastScanSeen(userId: string, now: Date = new Date()): Promise<void> {
    try {
        const raw = await AsyncStorage.getItem(lastScanKey(userId));
        const saved = parseSavedScan(raw, now);
        if (!saved || saved.seen) return;
        // savedAt is left as it was: it is when the scan ran, which the screen names.
        await AsyncStorage.setItem(lastScanKey(userId), JSON.stringify({ ...saved, seen: true }));
    } catch { /* best-effort */ }
}

/**
 * The bookkeeping that belongs to a result the user has actually SEEN: bump the
 * local scan counter (it gates the "first scans are free" line) and seed the
 * first-score baseline the delta chip compares against, once. Best-effort.
 *
 * Idempotent per scan: the scan's id is written to a capped "already counted"
 * list FIRST (awaited), and only then does the counter move. If that marker
 * cannot be written the bump is skipped, so a failed write undercounts by one
 * rather than counting the same scan again on the next restore. Returns whether
 * this call counted the scan.
 *
 * Not called for a run that finished after the user left: its result was never
 * seen, so it must not become the baseline or count as a scan the user looked at.
 * It runs when they first see it, fresh or restored.
 */
export async function recordSeenScan(input: {
    scanId: string;
    countedKey: string | null;
    scanCountKey: string | null;
    firstScoreKey: string | null;
    score: number | null;
}): Promise<boolean> {
    const { scanId, countedKey, scanCountKey, firstScoreKey, score } = input;
    if (!scanId || !countedKey) return false;
    try {
        const raw = await AsyncStorage.getItem(countedKey);
        let ids: string[] = [];
        if (raw) {
            try {
                const parsed: unknown = JSON.parse(raw);
                if (Array.isArray(parsed)) ids = parsed.filter((x): x is string => typeof x === 'string');
            } catch { /* a corrupt list is treated as empty */ }
        }
        if (ids.includes(scanId)) return false;
        const next = [...ids, scanId].slice(-MAX_COUNTED_IDS);
        await AsyncStorage.setItem(countedKey, JSON.stringify(next));
    } catch {
        // No durable marker, no bump: undercounting beats double counting.
        return false;
    }
    if (scanCountKey) {
        try {
            const raw = await AsyncStorage.getItem(scanCountKey);
            await AsyncStorage.setItem(scanCountKey, String((Number(raw) || 0) + 1));
        } catch {
            // Non-critical — worst case the baseline seeds a scan late.
        }
    }
    if (firstScoreKey && score != null) {
        try {
            const existing = await AsyncStorage.getItem(firstScoreKey);
            if (existing == null) await AsyncStorage.setItem(firstScoreKey, String(score));
        } catch {
            // Non-critical — no baseline just means no delta chip.
        }
    }
    return true;
}
