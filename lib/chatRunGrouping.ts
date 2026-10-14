/**
 * lib/chatRunGrouping.ts
 *
 * Pure run-grouping for the assistant thread. The list is inverted (newest
 * first): the OLDER neighbour is index + 1 and the NEWER one is index - 1. It
 * must be given the list that is actually rendered (including the queued-ask
 * row that is prepended while a question waits), never a different array with
 * the same FlatList index: that is off by one and pairs bubbles with the wrong
 * neighbours.
 */

export interface RunMessage {
    role: string;
    created_at: string;
}

/** Same side and close in time. Unparseable timestamps never group. */
function near(a: RunMessage, b: RunMessage | undefined, windowMs: number): boolean {
    if (!b || b.role !== a.role) return false;
    const gap = Math.abs(new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
    return Number.isFinite(gap) && gap <= windowMs;
}

/** Whether the bubble at `index` of the rendered `list` starts and/or ends a run. */
export function runBoundariesAt(
    list: readonly RunMessage[],
    index: number,
    windowMs: number,
): { startsRun: boolean; endsRun: boolean } {
    const item = list[index];
    if (!item) return { startsRun: true, endsRun: true };
    return {
        startsRun: !near(item, list[index + 1], windowMs),
        endsRun: !near(item, index > 0 ? list[index - 1] : undefined, windowMs),
    };
}
