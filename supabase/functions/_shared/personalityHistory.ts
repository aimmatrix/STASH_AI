// Read the complete learning window with stable keyset pagination. A partial
// first page must never masquerade as a complete month of spending history.
import type { RawTxn } from './personality.ts';

export interface LearningHistoryRow extends RawTxn { id: string }
export interface LearningHistoryPage {
    since: string;
    until: string;
    limit: number;
    cursor: { created_at: string; id: string } | null;
}

export async function readLearningHistory(
    fetchPage: (page: LearningHistoryPage) => Promise<LearningHistoryRow[]>,
    nowIso: string,
): Promise<LearningHistoryRow[]> {
    const now = new Date(nowIso);
    if (!Number.isFinite(now.getTime())) throw new Error('Invalid learning history date');
    const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 36, 1)).toISOString();
    const until = now.toISOString();
    const rows: LearningHistoryRow[] = [];
    let cursor: LearningHistoryPage['cursor'] = null;
    while (true) {
        const page: LearningHistoryRow[] = await fetchPage({ since, until, limit: 1000, cursor });
        if (page.length === 0) return rows;
        const last: LearningHistoryRow = page[page.length - 1];
        if (!last.id || !Number.isFinite(new Date(last.created_at).getTime())) {
            throw new Error('Invalid learning history cursor');
        }
        if (cursor && (new Date(last.created_at).getTime() < new Date(cursor.created_at).getTime()
            || (new Date(last.created_at).getTime() === new Date(cursor.created_at).getTime() && last.id <= cursor.id))) {
            throw new Error('Learning history pagination did not advance');
        }
        rows.push(...page);
        cursor = { created_at: last.created_at, id: last.id };
    }
}
