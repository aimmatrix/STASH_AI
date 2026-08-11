interface AtlasResponse {
    type: 'chat' | 'simulation';
    text_reply: string;
    simulation_data?: {
        is_affordable: boolean;
        impact_summary: string;
        impact_amount: number;
        monthly_requirement: number;
        fund_name: string;
        suggested_action: string;
    } | null;
}

/**
 * Scrub any JSON envelope from a reply so the UI never shows raw structure.
 *
 * Handles three envelope shapes the model produces:
 *   1. Proper JSON:        `{"type":"chat","text_reply":"..."}`
 *   2. Quoted-keys, no braces: `"type":"chat","text_reply":"..."`
 *   3. Unquoted (YAML-ish):    `type: chat, text_reply: ...`           ← prod leak (bug-191)
 *
 * Plus nested JSON (model put another envelope inside text_reply, up to 2 levels)
 * and code fences.
 */
const stripJsonEnvelope = (raw: string): string => {
    let s = raw.replace(/```json?\s*/gi, '').replace(/```/g, '').trim();

    // ── Path 1: proper JSON envelope (existing behaviour) ─────────────
    if (s.includes('"text_reply"') || (s.startsWith('{') && s.endsWith('}'))) {
        for (let i = 0; i < 2; i++) {
            try {
                const firstBrace = s.indexOf('{');
                const lastBrace = s.lastIndexOf('}');
                if (firstBrace === -1 || lastBrace <= firstBrace) break;
                const parsed = JSON.parse(s.slice(firstBrace, lastBrace + 1));
                if (typeof parsed?.text_reply === 'string') {
                    s = parsed.text_reply.trim();
                    if (!s.includes('"text_reply"')) break;
                } else {
                    break;
                }
            } catch {
                const match = s.match(/"text_reply"\s*:\s*"((?:[^"\\]|\\.)*)"/);
                if (match) {
                    s = match[1].replace(/\\"/g, '"').replace(/\\n/g, '\n').trim();
                }
                break;
            }
        }
    }

    // ── Path 2/3: malformed envelopes the JSON parser missed ──────────
    // Greedy-match to end-of-string so commas inside the reply don't truncate it,
    // then strip a trailing simulation_data block if present.
    const fullEnvelope = s.match(
        /^\s*['"]?type['"]?\s*:\s*['"]?(?:chat|simulation)['"]?\s*[,;]\s*['"]?text_reply['"]?\s*:\s*(.*)$/is,
    );
    if (fullEnvelope) {
        s = fullEnvelope[1].trim().replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\t/g, '\t');
    } else {
        const bareReply = s.match(/^\s*['"]?text_reply['"]?\s*:\s*(.*)$/is);
        if (bareReply) s = bareReply[1].trim().replace(/\\n/g, '\n').replace(/\\"/g, '"');
    }

    // Strip trailing `, simulation_data: ...` block if it leaked in.
    s = s.replace(/[,;]\s*['"]?simulation_data['"]?\s*:.*$/is, '').trim();

    // Strip surrounding quotes/braces left behind by the unwrap.
    s = s.replace(/^['"\{]+|['"\}]+$/g, '').trim();

    // ── Final scrub: residual structural keys still visible ──────────
    if (/[{}\[\]]/.test(s) && /"(type|text_reply|simulation_data)"/.test(s)) {
        s = s.replace(/[{}\[\]"]/g, '').replace(/\s+/g, ' ').trim();
    }
    return stripMarkdownSyntax(s);
};

// Markdown never renders in the chat bubbles (bare <Text>), so leaked syntax
// shows as literal punctuation. The prompt forbids markdown; this is the
// belt-and-braces strip for when the model ignores it. Kept in sync with the
// markdown step in lib/gemini_v2.ts::sanitizeReplyText.
const stripMarkdownSyntax = (s: string): string =>
    s
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/__([^_]+)__/g, '$1')
        .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s.,!?;:)]|$)/g, '$1$2')
        .replace(/`([^`\n]*)`/g, '$1')
        .replace(/^#{1,6}\s+/gm, '')
        .replace(/^[ \t]*[-*]\s+/gm, '• ');

/**
 * Defence-in-depth wrapper used at the chat-render site. If anything
 * still looks like an envelope after upstream sanitisation, strip it
 * one more time. Exported so the chat UI can hard-clamp every bubble.
 */
// Bounded memo caches: both exports are pure functions of their string input,
// and the chat re-runs them for every visible bubble on every render (each
// keystroke, each streaming tick). Caching keeps the JSON.parse + multi-regex
// scrub to once per unique content string. Capped so a long session can't grow
// memory unbounded (clears wholesale at the cap — cheap and rare).
const MEMO_CACHE_MAX = 500;
function memoByString<T>(cache: Map<string, T>, key: string, compute: () => T): T {
    const hit = cache.get(key);
    if (hit !== undefined) return hit;
    const value = compute();
    if (cache.size >= MEMO_CACHE_MAX) cache.clear();
    cache.set(key, value);
    return value;
}

const _scrubCache = new Map<string, string>();
export const scrubAtlasReply = (text: string): string =>
    memoByString(_scrubCache, text, () => stripJsonEnvelope(text));

const _parseCache = new Map<string, AtlasResponse>();
export const safeParseGeminiResponse = (rawResponse: string): AtlasResponse =>
    memoByString(_parseCache, rawResponse, () => computeSafeParse(rawResponse));

const computeSafeParse = (rawResponse: string): AtlasResponse => {
    // If it's not JSON-shaped at all, still scrub it — the model sometimes
    // emits an unquoted/YAML-like envelope (`type: chat, text_reply: ...`)
    // which is NOT valid JSON but still leaks the envelope keys to the UI.
    // bug-191: Atlas returned "type: chat, text_reply: Honestly, buying a £12,500 Rolex by"
    // straight to the chat bubble because this branch returned rawResponse unmodified.
    const trimmed = rawResponse.trim();
    if (!trimmed.startsWith('{')) {
        return {
            type: 'chat',
            text_reply: stripJsonEnvelope(rawResponse),
            simulation_data: null,
        };
    }

    try {
        // 1. Strip out markdown code blocks if Gemini includes them
        let cleanString = rawResponse.replace(/```json/g, '').replace(/```/g, '').trim();

        // 2. Attempt to parse the clean string
        const parsed = JSON.parse(cleanString);

        // 3. Validate the minimum required fields
        if (!parsed.type || !parsed.text_reply) {
            // Has some JSON shape but missing required fields — return raw content
            return {
                type: 'chat',
                text_reply: stripJsonEnvelope(String(parsed.text_reply || parsed.text || rawResponse)),
                simulation_data: null,
            };
        }

        // Belt-and-suspenders: even if the envelope parsed, scrub the inner text
        // in case the model nested another JSON inside text_reply.
        return {
            ...(parsed as AtlasResponse),
            text_reply: stripJsonEnvelope(String(parsed.text_reply)),
        };
    } catch (error) {
        if (__DEV__) console.warn("Atlas failed to parse JSON, falling back to plain text:", error);

        const cleaned = stripJsonEnvelope(rawResponse);
        return {
            type: 'chat',
            // 4000 not 800/2000: tighter caps cut long legitimate replies
            // (level-4 roasts) mid-word. Kept in sync with
            // lib/gemini_v2.ts::sanitizeReplyText.
            text_reply: cleaned.length > 0 ? cleaned.slice(0, 4000) : rawResponse,
            simulation_data: null,
        };
    }
};
