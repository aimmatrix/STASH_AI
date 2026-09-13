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
        if (!/[A-Za-z0-9._]/.test(ch)) return null;
    }
    if (at === -1) return null;

    // The '@' must be at line start or follow whitespace.
    const prev = at > 0 ? text[at - 1] : '';
    if (prev && !/\s/.test(prev)) return null;

    const query = text.slice(at + 1, cursor).toLowerCase();
    // Bail if the query has non-word chars (defensive — the walk above guards this).
    if (query && !/^[A-Za-z0-9._]*$/.test(query)) return null;
    return { at, end: cursor, query };
}

// Matches a `@persona` token anywhere in a message body: the `@` must be at
// the very start of the string or preceded by whitespace, and the persona
// name must be followed by end-of-string or a non-word character. This is
// the same boundary rule as detectMentionQuery above, just applied to a full
// sent message instead of the live caret position — it keeps "@atlassian" and
// "bob@atlas.io" from being misread as a mention of Atlas.
const MENTION_IN_TEXT_RE = /(?<=^|\s)@(atlas|solon|simulator)(?=$|[^A-Za-z0-9_])/gi;

/**
 * Detect @atlas / @solon / @simulator mentions anywhere in a freshly-sent
 * message body. Returns the LAST persona mentioned (if multiple), matching
 * user intent being the most recent one. Case-insensitive.
 */
export function detectMentionInText(body: string): MentionPersona | null {
    if (!body) return null;
    const matches = [...body.matchAll(MENTION_IN_TEXT_RE)];
    if (matches.length === 0) return null;
    const last = matches[matches.length - 1][1].toLowerCase();
    return last === 'atlas' || last === 'solon' || last === 'simulator' ? (last as MentionPersona) : null;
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
    persona: string,
): { text: string; caret: number } {
    const insert = `@${persona} `;
    const next = text.slice(0, match.at) + insert + text.slice(match.end);
    return { text: next, caret: match.at + insert.length };
}

/** Only suggest people in this chat, including members who have not posted yet. */
export function filterMemberMentions(
    query: string,
    members: ReadonlyArray<{ id: string; username?: string | null; label: string }>,
    viewerId?: string,
) {
    const q = query.trim().toLowerCase();
    return members.filter(member => member.id !== viewerId && member.username
        && (member.username.toLowerCase().startsWith(q) || member.label.toLowerCase().includes(q)))
        .map(member => ({ id: member.id, persona: member.username!, label: member.label, avatar: '👤' }));
}
