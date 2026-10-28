// A short, stable fingerprint of the inputs a calculation used. A saved
// decision stores it; when the current inputs give a different fingerprint,
// the decision is marked outdated (plan §8).
//
// Pure — no React, no supabase, no react-native.

import type { BusinessInputs } from './types';

/** JSON with object keys sorted, so key order never changes the fingerprint. */
function stableStringify(value: unknown): string {
    if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
    if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
    const entries = Object.entries(value as Record<string, unknown>)
        .filter(([, v]) => v !== undefined)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(',')}}`;
}

/** FNV-1a, 32-bit, as 8 hex characters. Not a security hash: it only detects change. */
function fnv1a(text: string): string {
    let hash = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193);
    }
    return (hash >>> 0).toString(16).padStart(8, '0');
}

export function inputsFingerprint(inputs: BusinessInputs): string {
    // Row order is presentation, not input: sort by id so reordering is not a change.
    const byId = <T extends { id: string }>(rows: T[]) => [...rows].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    return fnv1a(
        stableStringify({
            currency: inputs.currency,
            balance: inputs.balance,
            billsState: inputs.billsState,
            obligations: byId(inputs.obligations),
            reservesState: inputs.reservesState,
            reserves: byId(inputs.reserves),
            bufferPence: inputs.bufferPence,
        }),
    );
}
