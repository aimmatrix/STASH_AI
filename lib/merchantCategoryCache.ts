// Caches AI-derived merchant → category mappings in AsyncStorage so we don't
// re-ask Gemini for the same merchant string twice. Keyed by a normalized form
// of the merchant (lowercased, trimmed, repeated whitespace collapsed) so
// "Starbucks  London" and "starbucks london" share a cache entry.

import AsyncStorage from '@react-native-async-storage/async-storage';

const CACHE_KEY = 'merchant_category_cache_v1';
const CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days

type Entry = { category: string; at: number };

function normalize(merchant: string): string {
    return merchant.trim().toLowerCase().replace(/\s+/g, ' ');
}

let mem: Record<string, Entry> | null = null;

async function readAll(): Promise<Record<string, Entry>> {
    if (mem) return mem;
    try {
        const raw = await AsyncStorage.getItem(CACHE_KEY);
        mem = raw ? (JSON.parse(raw) as Record<string, Entry>) : {};
    } catch {
        mem = {};
    }
    return mem!;
}

async function writeAll(map: Record<string, Entry>): Promise<void> {
    mem = map;
    try {
        await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(map));
    } catch {
        // Storage failures here are non-fatal — next launch will reload from disk
        // (or re-query Gemini), which is the right behavior.
    }
}

export async function getCachedCategory(merchant: string): Promise<string | null> {
    if (!merchant) return null;
    const map = await readAll();
    const key = normalize(merchant);
    const hit = map[key];
    if (!hit) return null;
    if (Date.now() - hit.at > CACHE_TTL_MS) return null;
    return hit.category;
}

export async function cacheCategory(merchant: string, category: string): Promise<void> {
    if (!merchant || !category) return;
    const map = await readAll();
    map[normalize(merchant)] = { category, at: Date.now() };
    await writeAll(map);
}

export async function cacheCategoryBatch(entries: Record<string, string>): Promise<void> {
    const map = await readAll();
    const now = Date.now();
    for (const [merchant, category] of Object.entries(entries)) {
        if (!merchant || !category) continue;
        map[normalize(merchant)] = { category, at: now };
    }
    await writeAll(map);
}
