// AsyncStorage-backed cache for dashboard tiles (cashflow-summary, net-worth)
// so a cold app start can render the last-known values instantly instead of
// waiting on the edge function round-trip.
//
// Stale-while-revalidate: the caller reads the cached entry, renders it
// immediately if within TTL, and still kicks off the normal network fetch in
// the background — this module only persists/reads, it does not schedule
// fetches or decide staleness policy beyond exposing ageMs.
//
// Built on top of lib/cache/persistentCache.ts (the existing SWR cache used by
// useSWRQuery) rather than a separate AsyncStorage namespace, for two reasons:
//   1. Keys land in the same `swr:v1:<userId>:<feature>` shape and share its
//      SCHEMA_VERSION, so a payload-shape change there invalidates ours too.
//   2. AuthContext's signOut() already sweeps the whole `swr:v1:` prefix via
//      invalidateSWRCache() (context/AuthContext.tsx), so these tile entries
//      are wiped on logout for free — no separate cleanup path needed, and no
//      risk of one account's numbers leaking into the next signed-in user on
//      the same device.
//
// persistentCache's own `timestamp` isn't exposed to callers (only a
// ttlMs-derived `isStale` boolean), so we wrap the tile payload in a small
// envelope carrying our own `storedAt` to compute an exact ageMs here.

import { buildKey, getCache, hydrateCacheEntry, setCache } from './cache/persistentCache';

const TILE_SCHEMA_VERSION = 'v1';

interface TileEnvelope<T> {
  schema: typeof TILE_SCHEMA_VERSION;
  storedAt: number;
  data: T;
}

// Never treated as stale by persistentCache itself — this module applies its
// own TTL/age gate on top via the envelope's storedAt, so persistentCache's
// isStale flag is irrelevant here (a huge ttlMs keeps it always false).
const UNBOUNDED_TTL_MS = Number.MAX_SAFE_INTEGER;

function tileKeyFor(tileKey: string, userId: string): string {
  return buildKey(userId, `tile:${tileKey}`);
}

function unwrap<T>(raw: unknown): { data: T; ageMs: number } | null {
  const envelope = raw as TileEnvelope<T> | null | undefined;
  if (!envelope || envelope.schema !== TILE_SCHEMA_VERSION || envelope.data === undefined) return null;
  return { data: envelope.data, ageMs: Date.now() - envelope.storedAt };
}

/**
 * Reads a cached tile for the given (tileKey, userId). Returns null if there
 * is no entry (memory or disk), it failed to parse, or it belongs to a
 * different tile schema version.
 */
export async function getCachedTile<T>(
  tileKey: string,
  userId: string,
): Promise<{ data: T; ageMs: number } | null> {
  if (!userId) return null;
  const key = tileKeyFor(tileKey, userId);

  const memHit = getCache<TileEnvelope<T>>(key, UNBOUNDED_TTL_MS);
  if (memHit) return unwrap<T>(memHit.data);

  const disk = await hydrateCacheEntry<TileEnvelope<T>>(key, UNBOUNDED_TTL_MS);
  if (!disk) return null;
  return unwrap<T>(disk.data);
}

/**
 * The same read, but synchronous and memory-only: what a screen can use for its
 * very first paint. Anything that wants it must have been primed first.
 */
export function peekCachedTile<T>(tileKey: string, userId: string | null | undefined): { data: T; ageMs: number } | null {
  if (!userId) return null;
  const memHit = getCache<TileEnvelope<T>>(tileKeyFor(tileKey, userId), UNBOUNDED_TTL_MS);
  return memHit ? unwrap<T>(memHit.data) : null;
}

/** Loads tiles from disk into memory, so peekCachedTile finds them. Never rejects. */
export async function primeCachedTiles(tileKeys: string[], userId: string): Promise<void> {
  await Promise.all(tileKeys.map((key) => getCachedTile(key, userId).catch(() => null)));
}

/** Persists the last-successful response for a tile, overwriting any prior entry. */
export function setCachedTile<T>(tileKey: string, userId: string, data: T): void {
  if (!userId) return;
  const envelope: TileEnvelope<T> = { schema: TILE_SCHEMA_VERSION, storedAt: Date.now(), data };
  setCache<TileEnvelope<T>>(tileKeyFor(tileKey, userId), envelope);
}
