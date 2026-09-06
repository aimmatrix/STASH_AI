/** A text constraint, never a claim that Google verified a venue's certification. */
export function queryRequestsHalal(text: string): boolean {
    const positive = text.replace(/\b(?:non[-\s]?halal|not halal|no halal|dont need halal|don't need halal|do not need halal)\b/gi, '');
    return /\bhal(?:a|aa|ā)l\b/i.test(positive) || /حلال/.test(positive);
}

export function halalSearchQuery(query: string, required: boolean): { query: string; filtered: boolean } {
    const filtered = required || queryRequestsHalal(query);
    if (!filtered) return { query, filtered };
    // A saved preference cannot be undone by contradictory model arguments.
    const constrained = query.replace(/\b(?:non[-\s]?halal|not halal)\b/gi, '').trim();
    return { query: /\bhalal\b/i.test(constrained) ? constrained : `halal ${constrained || 'food'}`, filtered };
}

export interface HalalProfileReader {
    from(table: string): {
        select(columns: string): {
            eq(column: string, value: string): {
                maybeSingle(): PromiseLike<{ data: { dietary_halal?: unknown } | null; error: unknown }>;
            };
        };
    };
}

/** Recheck the asker's saved setting once per turn, independent of client load races.
 * null means unavailable: do not silently run an unrestricted search.
 */
export async function resolveNearbyHalal(
    client: HalalProfileReader,
    userId: string,
    clientEnabled: unknown,
    userMessage: string,
): Promise<boolean | null> {
    // A just-selected opt-in or an explicit request is sufficient to constrain
    // the search, even if the profile write/read is still in flight.
    if (clientEnabled === true || queryRequestsHalal(userMessage)) return true;
    try {
        const { data, error } = await client.from('profiles').select('dietary_halal').eq('id', userId).maybeSingle();
        if (error || typeof data?.dietary_halal !== 'boolean') return null;
        return data.dietary_halal;
    } catch {
        return null;
    }
}
