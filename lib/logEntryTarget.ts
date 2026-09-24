/**
 * Where a "log today" tap lands (reminder push, /log-today link, lifecycle
 * target 'log'): the scanner when the user is Pro (live or cached) or has a
 * free scan left, otherwise quick add. Unknown or error means quick add. It
 * never lands on a paywall; the scanner re-checks access when opened with
 * `?from=log` and falls back to quick add itself.
 */
import { readCachedScanAllowance } from './scanAllowance';
import { isProUser, readLastKnownPro } from './subscription';

export type LogEntryTarget = 'scanner' | 'quick_add';

export const LOG_TARGET_PRO_TIMEOUT_MS = 2500;

/** Pure. */
export function decideLogTarget(i: { isPro: boolean; freeLeft: number | null }): LogEntryTarget {
    return i.isPro || (i.freeLeft ?? 0) > 0 ? 'scanner' : 'quick_add';
}

function raceTimeout<T>(p: Promise<T>, ms: number): Promise<T | 'timeout'> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<'timeout'>((resolve) => {
        timer = setTimeout(() => resolve('timeout'), ms);
    });
    return Promise.race([p, timeout]).finally(() => {
        if (timer) clearTimeout(timer);
    });
}

/**
 * Cheapest signal first: cached Pro, then the cached free-scan allowance,
 * then a live Pro read raced against `proTimeoutMs`. Never throws.
 */
export async function resolveLogTarget(
    userId: string | null | undefined,
    opts?: { proTimeoutMs?: number },
): Promise<LogEntryTarget> {
    try {
        if (!userId) return 'quick_add';
        if (await readLastKnownPro(userId)) return 'scanner';
        const cached = await readCachedScanAllowance(userId);
        if (cached && cached.remaining > 0) return 'scanner';
        const live = await raceTimeout(isProUser(), opts?.proTimeoutMs ?? LOG_TARGET_PRO_TIMEOUT_MS);
        return live === true ? 'scanner' : 'quick_add';
    } catch {
        return 'quick_add';
    }
}
