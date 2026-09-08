/**
 * persistentCache — two-layer cache (in-memory Map + AsyncStorage).
 *
 * Used by `useSWRQuery` and `optimisticMutate` to share state across hooks/screens
 * and survive app restarts.
 *
 * Key shape: `swr:v1:<userId>:<feature>:<params>`
 *
 * Reads from memory are synchronous; reads from disk are async. The intended
 * pattern is:
 *   const hit = getCache<T>(key, ttlMs);  // sync; null if no memory hit or stale
 *   if (!hit) void hydrateCache<T>(key);  // optional async warm from disk
 *
 * Writes are write-through: memory updates sync, AsyncStorage write is
 * fire-and-forget (no await blocking the UI thread).
 *
 * Bump `SCHEMA_VERSION` to invalidate all persisted caches after a breaking
 * change to any cached payload shape.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

const SCHEMA_VERSION = 'v1';
const NAMESPACE = `swr:${SCHEMA_VERSION}:`;

interface CacheEntry<T> {
    data: T;
    timestamp: number;
}

interface StoredEntry<T> {
    v: typeof SCHEMA_VERSION;
    data: T;
    timestamp: number;
}

const memory = new Map<string, CacheEntry<unknown>>();
let invalidationVersion = 0;

/**
 * Build a namespaced cache key. Callers pass the feature-specific suffix.
 *
 *   buildKey('user-123', 'cashflow', 'current') → 'swr:v1:user-123:cashflow:current'
 */
export function buildKey(userId: string, feature: string, ...params: (string | number | null | undefined)[]): string {
    const tail = params
        .filter((p) => p !== null && p !== undefined)
        .map(String)
        .join(':');
    return tail ? `${NAMESPACE}${userId}:${feature}:${tail}` : `${NAMESPACE}${userId}:${feature}`;
}

/**
 * Sync read from in-memory cache.
 * Returns `{ data, isStale }` or `null` if no memory hit.
 * `isStale` is true when the entry exists but exceeds `ttlMs`.
 */
export function getCache<T>(key: string, ttlMs: number): { data: T; isStale: boolean } | null {
    const entry = memory.get(key) as CacheEntry<T> | undefined;
    if (!entry) return null;
    const age = Date.now() - entry.timestamp;
    return { data: entry.data, isStale: age >= ttlMs };
}

/**
 * Write-through: memory sync, AsyncStorage fire-and-forget.
 */
export function setCache<T>(key: string, data: T): void {
    const entry: CacheEntry<T> = { data, timestamp: Date.now() };
    memory.set(key, entry);
    const stored: StoredEntry<T> = { v: SCHEMA_VERSION, data, timestamp: entry.timestamp };
    // Fire-and-forget; failure to persist is non-fatal (memory layer still works).
    AsyncStorage.setItem(key, JSON.stringify(stored)).catch(() => {});
}

/**
 * Async read from AsyncStorage. On hit, also populates memory so subsequent
 * sync reads succeed. Returns `null` if no disk entry or schema mismatch.
 */
export async function hydrateCache<T>(key: string): Promise<T | null> {
    const version = invalidationVersion;
    try {
        const raw = await AsyncStorage.getItem(key);
        // Network/optimistic writes are authoritative over a pending disk read.
        const current = memory.get(key) as CacheEntry<T> | undefined;
        if (current) return current.data;
        // A logout or rollback while reading must not resurrect removed data.
        if (version !== invalidationVersion || !raw) return null;
        const parsed = JSON.parse(raw) as StoredEntry<T>;
        if (parsed.v !== SCHEMA_VERSION) {
            await AsyncStorage.removeItem(key).catch(() => {});
            return null;
        }
        memory.set(key, { data: parsed.data, timestamp: parsed.timestamp });
        return parsed.data;
    } catch {
        return null;
    }
}

/**
 * Hydrate hit including timestamp so the SWR hook can decide stale vs fresh.
 */
export async function hydrateCacheEntry<T>(key: string, ttlMs: number): Promise<{ data: T; isStale: boolean } | null> {
    const data = await hydrateCache<T>(key);
    if (data === null) return null;
    // After hydrateCache, memory has the entry — re-read for the timestamp.
    return getCache<T>(key, ttlMs);
}

/**
 * Invalidate every cache entry whose key starts with `keyPrefix`.
 *
 * Memory invalidation is synchronous; AsyncStorage cleanup runs in the
 * background. Pass e.g. `swr:v1:<userId>:` to wipe a user on logout.
 */
export async function invalidate(keyPrefix: string): Promise<void> {
    invalidationVersion += 1;
    for (const k of Array.from(memory.keys())) {
        if (k.startsWith(keyPrefix)) memory.delete(k);
    }
    try {
        const keys = await AsyncStorage.getAllKeys();
        const matching = keys.filter((k) => k.startsWith(keyPrefix));
        if (matching.length > 0) {
            await AsyncStorage.multiRemove(matching);
        }
    } catch {
        // Best-effort cleanup; memory layer is the source of truth at runtime.
    }
}

/**
 * Snapshot the current value for optimistic rollback. Returns the entry or null.
 */
export function snapshot<T>(key: string): CacheEntry<T> | null {
    const e = memory.get(key) as CacheEntry<T> | undefined;
    return e ? { ...e } : null;
}

/**
 * Restore a snapshot. Used by optimisticMutate on failure.
 */
export function restore<T>(key: string, entry: CacheEntry<T> | null): void {
    if (entry === null) {
        invalidationVersion += 1;
        memory.delete(key);
        AsyncStorage.removeItem(key).catch(() => {});
        return;
    }
    memory.set(key, entry);
    const stored: StoredEntry<T> = { v: SCHEMA_VERSION, data: entry.data, timestamp: entry.timestamp };
    AsyncStorage.setItem(key, JSON.stringify(stored)).catch(() => {});
}

/**
 * Test-only: wipe both in-memory cache AND the AsyncStorage mock so individual
 * tests don't leak SWR state to each other. Not for app code.
 *
 * AsyncStorage.clear is async but we fire-and-forget — the mock used in jest
 * resolves synchronously enough that the next test's first read sees an empty
 * disk. In production, callers use `invalidate(prefix)` which returns a Promise.
 */
export function __resetMemoryCacheForTests(): void {
    invalidationVersion += 1;
    memory.clear();
    AsyncStorage.clear().catch(() => {});
}

export const __NAMESPACE_FOR_TESTS = NAMESPACE;
