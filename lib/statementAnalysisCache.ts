// lib/statementAnalysisCache.ts
//
// Content-addressed cache of statement analyses, so re-scanning a file the user
// has already scanned returns the SAME analysis — and therefore the same
// Spending Score — instead of a fresh reading of the same PDF.
//
// Extraction is now greedy-decoded and schema-constrained server-side, which
// removes the sampling wobble, but a model is still a model: a re-run can differ
// at the margins, and "I uploaded the same statement and got a different score"
// has to be impossible, not unlikely. Keyed on file CONTENT, so the same
// statement re-picked from a different folder or under a different name hits the
// cache, and an edited statement never does.
//
// Also means an honest retry doesn't spend a second Gemini call or a second
// onboarding free-scan allowance.

import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY_PREFIX = '@stashai:statement_analysis:v1:';
/** Entries per user. Small — this exists to make repeats stable, not to archive. */
const MAX_ENTRIES = 6;
const TTL_MS = 30 * 24 * 60 * 60 * 1000;

interface CacheEntry {
    key: string;
    at: number;
    analysis: unknown;
}

/**
 * Two independent 32-bit accumulators plus the length. Not cryptographic — it
 * only has to distinguish a handful of statements from each other, and a
 * mismatch costs one extra AI call, which is the pre-cache behaviour anyway.
 *
 * Deliberately walks the whole string rather than sampling: sampling a PDF's
 * head and tail would treat two statements that differ only in the middle as the
 * same file, and serving a cached score for the wrong statement is the one
 * failure mode worse than an unstable score.
 */
function hashContent(input: string): string {
    let fnv = 0x811c9dc5;
    let sum = 0;
    for (let i = 0; i < input.length; i++) {
        const code = input.charCodeAt(i);
        fnv = ((fnv ^ code) * 0x01000193) >>> 0;
        sum = (sum + code * 31 + i) >>> 0;
    }
    return `${fnv.toString(36)}.${sum.toString(36)}.${input.length.toString(36)}`;
}

/**
 * Fingerprint of an upload. Per-file hashes are sorted, so the same statements
 * picked in a different order are one cache entry, not two.
 */
export function statementFingerprint(files: { texts?: string[]; pdfs?: string[] }): string {
    const parts = [
        ...(files.texts ?? []).map((text) => `t${hashContent(text)}`),
        ...(files.pdfs ?? []).map((pdf) => `p${hashContent(pdf)}`),
    ].sort();
    return parts.join('_');
}

const storageKey = (userId: string) => `${KEY_PREFIX}${userId}`;

async function readEntries(userId: string): Promise<CacheEntry[]> {
    try {
        const raw = await AsyncStorage.getItem(storageKey(userId));
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        const cutoff = Date.now() - TTL_MS;
        return parsed.filter(
            (entry): entry is CacheEntry =>
                !!entry && typeof entry.key === 'string' && typeof entry.at === 'number' && entry.at > cutoff,
        );
    } catch {
        return [];
    }
}

/** The cached analysis for this upload, or null. Never throws. */
export async function readCachedAnalysis<T = unknown>(
    userId: string | null | undefined,
    fingerprint: string,
): Promise<T | null> {
    if (!userId || !fingerprint) return null;
    const entries = await readEntries(userId);
    const hit = entries.find((entry) => entry.key === fingerprint);
    return hit ? (hit.analysis as T) : null;
}

/** Cache a SUCCESSFUL analysis. Best-effort: storage failures are swallowed. */
export async function writeCachedAnalysis(
    userId: string | null | undefined,
    fingerprint: string,
    analysis: unknown,
): Promise<void> {
    if (!userId || !fingerprint || !analysis) return;
    try {
        // Serialised before the first await: callers treat the analysis as theirs
        // to adapt (scaling a budget to income, for one), and a cache that stored
        // a live reference would persist whatever they did to it after the call.
        const snapshot = JSON.stringify(analysis);
        const entries = await readEntries(userId);
        const next = [
            { key: fingerprint, at: Date.now(), analysis: JSON.parse(snapshot) },
            ...entries.filter((entry) => entry.key !== fingerprint),
        ].slice(0, MAX_ENTRIES);
        await AsyncStorage.setItem(storageKey(userId), JSON.stringify(next));
    } catch {
        // Non-critical — worst case the next identical scan re-runs extraction.
    }
}

/** Forget a user's cached analyses (sign-out / account reset paths). */
export async function clearCachedAnalyses(userId: string | null | undefined): Promise<void> {
    if (!userId) return;
    try {
        await AsyncStorage.removeItem(storageKey(userId));
    } catch {
        // ignore
    }
}
