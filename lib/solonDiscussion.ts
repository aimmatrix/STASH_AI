/**
 * lib/solonDiscussion.ts
 *
 * Pure Solon "Discuss" contract — no React, no router, no IO.
 *
 * Dashboard reactive flags and pre-spend impulse CTAs deep-link into Solon
 * text chat via `/assistant/solon?ask=<prompt>`. Legacy producers pushed
 * `?solonFlag=` / `?solonImpulse=` JSON at Atlas; those params were never
 * consumed. This module owns:
 *   - safe payload shapes for both discussion kinds
 *   - natural prompt builders that omit missing optional fields
 *   - robust legacy query-param JSON parsing (raw / once-encoded / malformed)
 *   - the canonical ask-route builder (exactly one encodeURIComponent layer)
 */

/** Default currency glyph when callers omit one (matches SolonFlagsCard). */
export const SOLON_DISCUSSION_DEFAULT_CURRENCY = '£';

/** Canonical Solon text chat path (persona id segment). */
export const SOLON_ASSISTANT_PATH = '/assistant/solon';

// ── Payload types ─────────────────────────────────────────────────────────────

/**
 * Reactive dashboard flag discussion (SolonFlagsCard / SolonFlagModal).
 * Optional fields mirror sparse legacy JSON and partial UI rows.
 */
export interface SolonReactiveFlagDiscussion {
    /** Transaction or flag id — carried for UI callers; not used in prompts. */
    id?: string | null;
    merchant?: string | null;
    amount?: number | null;
    category?: string | null;
    /** Preferred reason field for typed callers. */
    reason?: string | null;
    /** Legacy dashboard payload key (`SolonTapPayload.solon_reason`). */
    solon_reason?: string | null;
    solon_flagged_at?: string | null;
}

/**
 * Pre-spend impulse discussion (SolonImpulseModal).
 * `seed` is accepted from legacy JSON as a fallback when structured fields
 * cannot form a useful prompt.
 */
export interface SolonPreSpendDiscussion {
    kind?: 'pre_spend' | string | null;
    item?: string | null;
    amount?: number | null;
    category?: string | null;
    verdict?: string | null;
    reason?: string | null;
    seed?: string | null;
}

export type SolonDiscussionCurrency = string | null | undefined;

// ── Internals ─────────────────────────────────────────────────────────────────

function trimText(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    const t = value.trim();
    return t.length > 0 ? t : null;
}

function formatAmount(amount: unknown, currencySymbol: string): string | null {
    if (typeof amount !== 'number' || !Number.isFinite(amount)) return null;
    const symbol = trimText(currencySymbol) ?? SOLON_DISCUSSION_DEFAULT_CURRENCY;
    return `${symbol}${amount.toFixed(2)}`;
}

function parseFiniteAmount(value: unknown): number | null {
    if (typeof value === 'number') return Number.isFinite(value) ? value : null;
    if (typeof value !== 'string' || !value.trim()) return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
}

function firstReason(
    ...candidates: Array<string | null | undefined>
): string | null {
    for (const c of candidates) {
        const t = trimText(c);
        if (t) return t;
    }
    return null;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
    return !!value && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Parse legacy query-param JSON that may arrive raw or URI-encoded once.
 * Malformed / empty / non-object values return null (never throw).
 */
export function parseLegacyQueryJson(raw: string | null | undefined): Record<string, unknown> | null {
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;

    const tryParse = (s: string): Record<string, unknown> | null => {
        try {
            const parsed: unknown = JSON.parse(s);
            return isPlainObject(parsed) ? parsed : null;
        } catch {
            return null;
        }
    };

    const direct = tryParse(trimmed);
    if (direct) return direct;

    try {
        const decoded = decodeURIComponent(trimmed);
        if (decoded === trimmed) return null;
        return tryParse(decoded.trim());
    } catch {
        // decodeURIComponent throws on lone `%` sequences
        return null;
    }
}

function normalizeParamString(
    value: string | string[] | null | undefined,
): string | null {
    if (typeof value === 'string') return value;
    if (Array.isArray(value)) {
        for (const entry of value) {
            if (typeof entry === 'string' && entry.trim()) return entry;
        }
    }
    return null;
}

function mapReactiveFlag(obj: Record<string, unknown>): SolonReactiveFlagDiscussion {
    return {
        id: trimText(obj.id),
        merchant: trimText(obj.merchant),
        amount: parseFiniteAmount(obj.amount),
        category: trimText(obj.category),
        reason: trimText(obj.reason),
        solon_reason: trimText(obj.solon_reason),
        solon_flagged_at: trimText(obj.solon_flagged_at),
    };
}

function mapPreSpend(obj: Record<string, unknown>): SolonPreSpendDiscussion {
    return {
        kind: trimText(obj.kind) ?? undefined,
        item: trimText(obj.item),
        amount: parseFiniteAmount(obj.amount),
        category: trimText(obj.category),
        verdict: trimText(obj.verdict),
        reason: trimText(obj.reason),
        seed: trimText(obj.seed),
    };
}

// ── Prompt builders ───────────────────────────────────────────────────────────

/**
 * Natural prompt for a reactive Solon flag. Omits merchant / amount / category /
 * reason when unavailable so placeholders never leak as "undefined"/"null".
 */
export function buildReactiveFlagPrompt(
    input: SolonReactiveFlagDiscussion,
    currencySymbol: SolonDiscussionCurrency = SOLON_DISCUSSION_DEFAULT_CURRENCY,
): string {
    const merchant = trimText(input.merchant);
    const category = trimText(input.category);
    const reason = firstReason(input.reason, input.solon_reason);
    const amount = formatAmount(input.amount, currencySymbol ?? SOLON_DISCUSSION_DEFAULT_CURRENCY);

    const parts: string[] = ['You flagged'];
    let detail = false;

    if (amount) {
        parts.push(amount);
        detail = true;
    }
    if (merchant) {
        parts.push(`at ${merchant}`);
        detail = true;
    } else if (category && amount) {
        parts.push(`on ${category}`);
        detail = true;
    }
    if (merchant && category) {
        parts.push(`(${category})`);
        detail = true;
    } else if (!amount && !merchant && category) {
        parts.push(category);
        detail = true;
    }

    let prompt = parts.join(' ');
    if (reason) {
        prompt += ` — ${reason}`;
        detail = true;
    }

    if (!detail) {
        return "Let's talk about this Solon flag.";
    }
    return `${prompt}. Let's talk about it.`;
}

/**
 * Natural prompt for a pre-spend impulse check. Mirrors the historical
 * SolonImpulseModal seed phrasing, and appends verdict/reason when present.
 * Falls back to a legacy `seed` string when structured fields are empty.
 */
export function buildPreSpendPrompt(
    input: SolonPreSpendDiscussion,
    currencySymbol: SolonDiscussionCurrency = SOLON_DISCUSSION_DEFAULT_CURRENCY,
): string {
    const item = trimText(input.item);
    const category = trimText(input.category);
    const verdict = trimText(input.verdict);
    const reason = trimText(input.reason);
    const amount = formatAmount(input.amount, currencySymbol ?? SOLON_DISCUSSION_DEFAULT_CURRENCY);
    const seed = trimText(input.seed);

    const hasStructured = !!(item || amount || category || verdict || reason);
    if (!hasStructured) {
        return seed ?? "I'm thinking of an impulse purchase. What do you reckon?";
    }

    let prompt: string;
    if (item && amount) {
        prompt = category
            ? `I'm thinking of buying ${item} for ${amount} (${category}).`
            : `I'm thinking of buying ${item} for ${amount}.`;
    } else if (item) {
        prompt = category
            ? `I'm thinking of buying ${item} (${category}).`
            : `I'm thinking of buying ${item}.`;
    } else if (amount && category) {
        prompt = `I'm thinking of an impulse purchase: ${amount} on ${category.toLowerCase()}.`;
    } else if (amount) {
        prompt = `I'm thinking of an impulse purchase: ${amount}.`;
    } else if (category) {
        prompt = `I'm thinking of an impulse purchase on ${category.toLowerCase()}.`;
    } else {
        prompt = "I'm thinking of an impulse purchase.";
    }

    if (verdict && reason) {
        prompt += ` You said ${verdict} — ${reason}.`;
    } else if (verdict) {
        prompt += ` You said ${verdict}.`;
    } else if (reason) {
        prompt += ` Solon noted: ${reason}.`;
    }

    return `${prompt} What do you reckon?`;
}

// ── Canonical route ───────────────────────────────────────────────────────────

/**
 * Build the canonical Solon auto-ask route with exactly one URL-encoding layer
 * on the prompt. Callers must pass the plain prompt (not pre-encoded).
 */
export function buildSolonAskRoute(prompt: string): string {
    const text = typeof prompt === 'string' ? prompt : '';
    return `${SOLON_ASSISTANT_PATH}?ask=${encodeURIComponent(text)}`;
}

export function buildReactiveFlagDiscussRoute(
    input: SolonReactiveFlagDiscussion,
    currencySymbol: SolonDiscussionCurrency = SOLON_DISCUSSION_DEFAULT_CURRENCY,
): string {
    return buildSolonAskRoute(buildReactiveFlagPrompt(input, currencySymbol));
}

export function buildPreSpendDiscussRoute(
    input: SolonPreSpendDiscussion,
    currencySymbol: SolonDiscussionCurrency = SOLON_DISCUSSION_DEFAULT_CURRENCY,
): string {
    return buildSolonAskRoute(buildPreSpendPrompt(input, currencySymbol));
}

// ── Legacy param helpers ──────────────────────────────────────────────────────

export function parseLegacySolonFlagParam(
    raw: string | string[] | null | undefined,
): SolonReactiveFlagDiscussion | null {
    const s = normalizeParamString(raw);
    if (s == null) return null;
    const obj = parseLegacyQueryJson(s);
    if (!obj) return null;
    return mapReactiveFlag(obj);
}

export function parseLegacySolonImpulseParam(
    raw: string | string[] | null | undefined,
): SolonPreSpendDiscussion | null {
    const s = normalizeParamString(raw);
    if (s == null) return null;
    const obj = parseLegacyQueryJson(s);
    if (!obj) return null;
    return mapPreSpend(obj);
}

/**
 * Convert a legacy `solonFlag` query value into the canonical Solon ask route.
 * Returns null when the value is missing or malformed.
 */
export function legacyFlagParamToAskRoute(
    raw: string | string[] | null | undefined,
    currencySymbol: SolonDiscussionCurrency = SOLON_DISCUSSION_DEFAULT_CURRENCY,
): string | null {
    const payload = parseLegacySolonFlagParam(raw);
    if (!payload) return null;
    return buildReactiveFlagDiscussRoute(payload, currencySymbol);
}

/**
 * Convert a legacy `solonImpulse` query value into the canonical Solon ask route.
 * Returns null when the value is missing or malformed.
 */
export function legacyImpulseParamToAskRoute(
    raw: string | string[] | null | undefined,
    currencySymbol: SolonDiscussionCurrency = SOLON_DISCUSSION_DEFAULT_CURRENCY,
): string | null {
    const payload = parseLegacySolonImpulseParam(raw);
    if (!payload) return null;
    return buildPreSpendDiscussRoute(payload, currencySymbol);
}

/**
 * Resolve whichever legacy discuss param is present into the canonical route.
 * Prefer `solonFlag` when both are set (dashboard is the primary surface).
 */
export function resolveLegacySolonDiscussRoute(params: {
    solonFlag?: string | string[] | null;
    solonImpulse?: string | string[] | null;
    currencySymbol?: SolonDiscussionCurrency;
}): string | null {
    const currency = params.currencySymbol ?? SOLON_DISCUSSION_DEFAULT_CURRENCY;
    const fromFlag = legacyFlagParamToAskRoute(params.solonFlag, currency);
    if (fromFlag) return fromFlag;
    return legacyImpulseParamToAskRoute(params.solonImpulse, currency);
}
