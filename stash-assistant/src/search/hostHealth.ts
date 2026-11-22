// Shops that are refusing Parallel's page reads right now (22 Nov 2026: Currys answered 403 or dropped the connection on every live
// read, and its pages filled a whole earbuds search, so the find came back empty).
//
// Two layers:
//  - inside one find (pipeline.ts): a shop whose first READS_TO_GIVE_UP reads all fail is given up for the rest of that find, so its
//    other pages do not take the reading slots;
//  - across finds (this file): a shop with COLD_AFTER_FAILURES failed reads and no read that worked within COLD_FOR_MS is "cold": the
//    next finds leave it out of their searches (Parallel's exclude_domains) and never spend a read on it. It warms up on its own when
//    the window passes, or at once when a read from it works.
//
// What is kept: public shop host names and counts, in memory only (a restart forgets it). Nothing about any person, query or page.

/** Failed reads from one shop, with no read that worked, that make it cold. */
export const COLD_AFTER_FAILURES = 3;
/** How long failed reads count, and how long a cold shop stays cold. */
export const COLD_FOR_MS = 2 * 60 * 60 * 1000;
/** Inside one find: this many failed reads from one shop, and none that worked, and the find stops reading it. */
export const READS_TO_GIVE_UP = 2;
/** Most shops kept, so a flood of odd hosts cannot grow this without end. */
const MAX_HOSTS = 500;

/** Read failures that say the shop will not let the page be read (as pipeline.ts readFailureDetail / UnreadablePage word them). */
const REFUSAL_RE = /\b(?:http_error (?:401|403|406|407|429|451|5\d\d)|network_error|blocked|timeout|fetch_error|robots)\b/i;

/** True when a page read's failure reason means the shop refused or never answered (not "not a product page" or an old copy). */
export function isRefusal(reason: string): boolean {
    return REFUSAL_RE.test(reason);
}

/** The shop's host as kept here: lower-case, no "www.". '' for a URL that does not parse. */
export function shopHost(url: string): string {
    try { return new URL(url).hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; }
}

export interface HostHealth {
    /** Forget everything (tests). */
    clear(): void;
    /** A read from this host failed with a refusal (isRefusal). */
    failed(host: string, now: number): void;
    /** A read from this host worked (any page text came back). */
    worked(host: string, now: number): void;
    /** Cold: leave it out of searches and never read it. */
    isCold(host: string, now: number): boolean;
    /** Every cold host, most failures first. */
    coldHosts(now: number): string[];
}

export function createHostHealth(): HostHealth {
    const fails = new Map<string, number[]>();
    const prune = (host: string, now: number): number[] => {
        const kept = (fails.get(host) ?? []).filter((t) => now - t < COLD_FOR_MS && t <= now);
        if (kept.length) fails.set(host, kept); else fails.delete(host);
        return kept;
    };
    return {
        clear() {
            fails.clear();
        },
        failed(host, now) {
            if (!host) return;
            if (!fails.has(host) && fails.size >= MAX_HOSTS) {
                const oldest = [...fails.entries()].sort((a, b) => Math.max(...a[1]) - Math.max(...b[1]))[0]?.[0];
                if (oldest) fails.delete(oldest);
            }
            fails.set(host, [...prune(host, now), now].slice(-COLD_AFTER_FAILURES * 2));
        },
        worked(host) {
            if (host) fails.delete(host);
        },
        isCold(host, now) {
            return !!host && prune(host, now).length >= COLD_AFTER_FAILURES;
        },
        coldHosts(now) {
            return [...fails.keys()]
                .map((h) => ({ h, n: prune(h, now).length }))
                .filter((x) => x.n >= COLD_AFTER_FAILURES)
                .sort((a, b) => b.n - a.n)
                .map((x) => x.h);
        },
    };
}

/** The one the running service shares across finds (search/service.ts). Tests make their own. */
export const sharedHostHealth: HostHealth = createHostHealth();
