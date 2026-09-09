import { supabase } from './supabase';
import { buildKey, getCache, hydrateCacheEntry, setCache } from './cache/persistentCache';

/**
 * Recent merchants for the Quick Expense sheet's one-tap chips: the user's
 * most recently logged expense names, deduped, each carrying the category it
 * was last logged under so a tap fills both fields.
 */
export type RecentMerchant = { merchant: string; category: string };

export const RECENT_MERCHANTS_LIMIT = 6;
// Re-query after this long; the local list is patched on every save anyway.
const TTL_MS = 10 * 60 * 1000;
// Newest rows to scan before deduping — plenty for 6 unique names.
const SCAN_ROWS = 60;

type Row = { merchant: string | null; category: string | null };

const cacheKey = (userId: string) => buildKey(userId, 'recent_merchants');
const normalise = (s: string) => s.trim().toLowerCase();

/** Newest-first rows → unique merchants (case-insensitive), most recent category wins. */
export function dedupeRecentMerchants(rows: Row[], limit = RECENT_MERCHANTS_LIMIT): RecentMerchant[] {
    const seen = new Set<string>();
    const out: RecentMerchant[] = [];
    for (const row of rows) {
        const merchant = (row.merchant ?? '').trim();
        if (!merchant) continue;
        const key = normalise(merchant);
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ merchant, category: row.category ?? 'Other' });
        if (out.length >= limit) break;
    }
    return out;
}

/**
 * Chips to show for what the user has typed so far: everything when the
 * field is empty, otherwise names containing the text — minus an exact
 * match, which would be a chip for what's already there.
 */
export function filterRecentMerchants(recents: RecentMerchant[], typed: string): RecentMerchant[] {
    const q = normalise(typed);
    if (!q) return recents;
    return recents.filter((r) => {
        const name = normalise(r.merchant);
        return name !== q && name.includes(q);
    });
}

export async function fetchRecentMerchants(userId: string): Promise<RecentMerchant[]> {
    const key = cacheKey(userId);
    const cached = await hydrateCacheEntry<RecentMerchant[]>(key, TTL_MS);
    if (cached && !cached.isStale) return cached.data;

    try {
        const { data, error } = await supabase
            .from('transactions')
            .select('merchant, category')
            .eq('user_id', userId)
            .lt('amount', 0)
            .order('created_at', { ascending: false })
            .limit(SCAN_ROWS);
        if (error || !data) return cached?.data ?? [];
        const recents = dedupeRecentMerchants(data as Row[]);
        setCache(key, recents);
        return recents;
    } catch {
        return cached?.data ?? [];
    }
}

/**
 * Move a just-saved merchant to the front of the cached list so the chips
 * reflect it immediately — including offline, where no refetch will run.
 */
export function rememberRecentMerchant(userId: string, merchant: string, category: string): RecentMerchant[] {
    const key = cacheKey(userId);
    const current = getCache<RecentMerchant[]>(key, Infinity)?.data ?? [];
    const next = dedupeRecentMerchants([{ merchant, category }, ...current]);
    setCache(key, next);
    return next;
}
