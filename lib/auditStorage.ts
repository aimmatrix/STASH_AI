/**
 * lib/auditStorage.ts
 *
 * Everything the Strategic Audit keeps on the device, in one place so sign-out
 * can wipe it (audit 2026-09-29, C8):
 *
 *   strategic_audit_v5_<user>_<YYYY-MM>_<currency>   a Pro user's words for the month
 *   strategic_audit_refreshed_<user>                 the local day of their last (re)generation
 *   strategic_audit_free_<user>                      a free user's ONE audit, kept for good
 *
 * Only the WORDS (headline + insight cards) are stored. The score is
 * deterministic and recomputed from today's data on every visit, so a cached
 * audit can never pin a stale number, and an error is never stored (a stored
 * value is either a real audit or absent).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AIInsight } from './gemini_v2';

/** Every audit key starts with this; sign-out sweeps the prefix. */
export const STRATEGIC_AUDIT_PREFIX = 'strategic_audit_';

/**
 * Mirror of notificationService.LAST_HEALTH_SCORE_KEY (redeclared so the auth
 * layer does not import the notification stack for one string; a jest assertion
 * keeps the two equal). It is a single device-wide key that the trial push and
 * the widget read, so it is cleared on sign-out rather than scoped per user.
 */
export const LAST_HEALTH_SCORE_STORAGE_KEY = '@stashai:last_health_score';

export const proAuditCacheKey = (userId: string, monthKey: string, currency: string) =>
    `${STRATEGIC_AUDIT_PREFIX}v5_${userId}_${monthKey}_${currency}`;
export const auditRefreshKey = (userId: string) => `${STRATEGIC_AUDIT_PREFIX}refreshed_${userId}`;
export const freeAuditKey = (userId: string) => `${STRATEGIC_AUDIT_PREFIX}free_${userId}`;

/** Local calendar month, YYYY-MM. */
export function monthKeyOf(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export interface StoredAuditWords {
    headline: string | null;
    insights: AIInsight[];
    /** ISO time the words were written. */
    savedAt: string;
}

function parseWords(raw: string | null): StoredAuditWords | null {
    if (!raw) return null;
    try {
        const v = JSON.parse(raw);
        const insights = Array.isArray(v?.insights) ? (v.insights as AIInsight[]) : [];
        // Anything a previous build stored as a card for an error / upsell is not an audit.
        const real = insights.filter((i) => i && typeof i === 'object' && i.id !== 'error' && i.id !== 'upgrade');
        if (real.length === 0 || real.length !== insights.length) return null;
        return {
            headline: typeof v.headline === 'string' && v.headline ? v.headline : null,
            insights: real,
            savedAt: typeof v.savedAt === 'string' ? v.savedAt : '',
        };
    } catch {
        return null;
    }
}

async function readWords(key: string): Promise<StoredAuditWords | null> {
    try {
        return parseWords(await AsyncStorage.getItem(key));
    } catch {
        return null;
    }
}

async function writeWords(key: string, words: { headline: string | null; insights: AIInsight[] }, now: Date): Promise<void> {
    if (words.insights.length === 0) return;
    const payload: StoredAuditWords = { headline: words.headline, insights: words.insights, savedAt: now.toISOString() };
    try {
        await AsyncStorage.setItem(key, JSON.stringify(payload));
    } catch { /* best-effort */ }
}

export const readProAudit = (userId: string, monthKey: string, currency: string) =>
    readWords(proAuditCacheKey(userId, monthKey, currency));

export async function writeProAudit(
    userId: string,
    monthKey: string,
    currency: string,
    words: { headline: string | null; insights: AIInsight[] },
    now: Date = new Date(),
): Promise<void> {
    const key = proAuditCacheKey(userId, monthKey, currency);
    await writeWords(key, words, now);
    await pruneAuditCache(userId, key);
}

export const readFreeAudit = (userId: string) => readWords(freeAuditKey(userId));

export const writeFreeAudit = (
    userId: string,
    words: { headline: string | null; insights: AIInsight[] },
    now: Date = new Date(),
) => writeWords(freeAuditKey(userId), words, now);

/** The local day (YYYY-MM-DD) of the last Pro generation, or null. */
export async function readLastRefreshDay(userId: string): Promise<string | null> {
    try {
        const v = await AsyncStorage.getItem(auditRefreshKey(userId));
        return v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
    } catch {
        return null;
    }
}

export async function writeLastRefreshDay(userId: string, ymd: string): Promise<void> {
    try {
        await AsyncStorage.setItem(auditRefreshKey(userId), ymd);
    } catch { /* best-effort */ }
}

/**
 * Drop this user's other-month / older-version Pro caches, and the retired v4
 * (per-week, per-last-transaction) and Pro-required-marker keys of any user.
 */
export async function pruneAuditCache(userId: string, keepKey: string): Promise<void> {
    try {
        const keys = await AsyncStorage.getAllKeys();
        const stale = keys.filter((k) =>
            k !== keepKey
            && (k.startsWith(`${STRATEGIC_AUDIT_PREFIX}v4_`)
                || k.startsWith(`${STRATEGIC_AUDIT_PREFIX}pro_required_`)
                || k.startsWith(`${STRATEGIC_AUDIT_PREFIX}v5_${userId}_`)),
        );
        if (stale.length > 0) await AsyncStorage.multiRemove(stale);
    } catch { /* best-effort */ }
}

/**
 * Sign-out: forget every audit, the free audit and the last score, so the next
 * account on this device never sees this one's numbers. Best-effort, never throws.
 */
export async function clearStrategicAuditStorage(): Promise<void> {
    try {
        const keys = await AsyncStorage.getAllKeys();
        const mine = keys.filter((k) => k.startsWith(STRATEGIC_AUDIT_PREFIX));
        await AsyncStorage.multiRemove([...mine, LAST_HEALTH_SCORE_STORAGE_KEY]);
    } catch {
        try {
            await AsyncStorage.removeItem(LAST_HEALTH_SCORE_STORAGE_KEY);
        } catch { /* best-effort */ }
    }
}
