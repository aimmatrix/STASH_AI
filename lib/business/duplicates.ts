// Possible duplicate bills and receipts, and the owner's two ways to resolve
// them. The same bill entered twice (once by hand, once from a later import)
// would otherwise be paid twice in the forecast.
//
// Pure — no React, no supabase, no react-native.

import { dayNumberFromKey } from '../../utils/calendarDays';
import type { Obligation } from './types';

/** Entries this many days apart can still be the same bill typed with a slightly different date. */
const DUPLICATE_DATE_WINDOW_DAYS = 3;

export interface DuplicatePair {
    aId: string;
    bId: string;
}

function normaliseLabel(label: string): string {
    return label.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function labelsMatch(a: string, b: string): boolean {
    const x = normaliseLabel(a);
    const y = normaliseLabel(b);
    if (!x || !y) return false;
    return x === y || x.includes(y) || y.includes(x);
}

/**
 * Pairs of live rows with the same direction and amount, matching labels and
 * dates within a few days, that the owner has not already marked as separate.
 * Rows already resolved (duplicate, paid, cancelled) are ignored.
 */
export function findPossibleDuplicates(obligations: Obligation[]): DuplicatePair[] {
    const live = obligations.filter((o) => o.status === 'expected');
    const pairs: DuplicatePair[] = [];
    for (let i = 0; i < live.length; i++) {
        for (let j = i + 1; j < live.length; j++) {
            const a = live[i];
            const b = live[j];
            if (a.direction !== b.direction || a.amountPence !== b.amountPence) continue;
            if (a.distinctFrom?.includes(b.id) || b.distinctFrom?.includes(a.id)) continue;
            const da = dayNumberFromKey(a.dueDate);
            const db = dayNumberFromKey(b.dueDate);
            if (da === null || db === null) continue;
            if (Math.abs(da - db) > DUPLICATE_DATE_WINDOW_DAYS) continue;
            if (!labelsMatch(a.label, b.label)) continue;
            pairs.push({ aId: a.id, bId: b.id });
        }
    }
    return pairs;
}

/** "It's the same bill": keep one row, mark the other as its duplicate so it is never counted. */
export function resolveAsDuplicate(obligations: Obligation[], keepId: string, dropId: string): Obligation[] {
    return obligations.map((o) => (o.id === dropId ? { ...o, status: 'duplicate', duplicateOf: keepId } : o));
}

/** "They're both real": remember it so the pair is not raised again. */
export function resolveAsDistinct(obligations: Obligation[], aId: string, bId: string): Obligation[] {
    return obligations.map((o) => {
        if (o.id === aId) return { ...o, distinctFrom: [...(o.distinctFrom ?? []), bId] };
        if (o.id === bId) return { ...o, distinctFrom: [...(o.distinctFrom ?? []), aId] };
        return o;
    });
}
