/**
 * lib/groupChatMentions.ts
 *
 * Pure helpers for the @atlas / @solon mention autocomplete in the group chat
 * composer. Kept side-effect-free so they can be unit-tested without RN.
 */

export type MentionPersona = 'atlas' | 'solon' | 'simulator';

export const MENTION_OPTIONS: ReadonlyArray<{
    persona: MentionPersona;
    label: string;
    avatar: string;
    hint: string;
}> = [
    { persona: 'atlas', label: 'Atlas', avatar: '🤖', hint: 'Encouraging financial copilot' },
    { persona: 'solon', label: 'Solon', avatar: '🦉', hint: 'No-nonsense anti-regret coach' },
    { persona: 'simulator', label: 'Simulator', avatar: '🔮', hint: 'Time-travel a purchase before you commit' },
];

export interface MentionQuery {
    /** Index of the '@' in the source text. */
    at: number;
    /** Cursor / end-of-token index (exclusive). */
    end: number;
    /** Lower-cased text typed after the '@'. Empty means just '@' was typed. */
    query: string;
}

/**
 * Inspect the composer text around the caret to see if the user is currently
 * typing a `@mention`. Returns the active query (or null if the caret is not
 * in a mention token). Caret defaults to the end of the text when omitted.
 *
 * A mention token is the `@` plus the run of word-characters immediately after
 * it. The `@` must be at the start of the input OR preceded by whitespace, so
 * normal "email@example.com" patterns don't trigger the picker.
 */
export function detectMentionQuery(text: string, caret?: number): MentionQuery | null {
    if (!text) return null;
    const cursor = typeof caret === 'number' ? Math.max(0, Math.min(caret, text.length)) : text.length;

    // Walk backwards from cursor to find an '@' that starts a mention token.
    let at = -1;
    for (let i = cursor - 1; i >= 0; i--) {
        const ch = text[i];
        if (ch === '@') {
            at = i;
            break;
        }
        // Token must be contiguous word-chars after '@'. Whitespace / punctuation
        // breaks the token so we stop looking.
        if (!/[A-Za-z0-9_]/.test(ch)) return null;
    }
    if (at === -1) return null;

    // The '@' must be at line start or follow whitespace.
    const prev = at > 0 ? text[at - 1] : '';
    if (prev && !/\s/.test(prev)) return null;

    const query = text.slice(at + 1, cursor).toLowerCase();
    // Bail if the query has non-word chars (defensive — the walk above guards this).
    if (query && !/^[A-Za-z0-9_]*$/.test(query)) return null;
    return { at, end: cursor, query };
}

/** Filter the persona options against the typed query. */
export function filterMentionOptions(query: string): typeof MENTION_OPTIONS {
    const q = query.trim().toLowerCase();
    if (!q) return MENTION_OPTIONS;
    return MENTION_OPTIONS.filter((opt) => opt.persona.startsWith(q));
}

/**
 * Replace the active mention token with `@<persona> ` (trailing space) and
 * return both the next text and the caret position the composer should set.
 */
export function applyMention(
    text: string,
    match: MentionQuery,
    persona: MentionPersona,
): { text: string; caret: number } {
    const insert = `@${persona} `;
    const next = text.slice(0, match.at) + insert + text.slice(match.end);
    return { text: next, caret: match.at + insert.length };
}
