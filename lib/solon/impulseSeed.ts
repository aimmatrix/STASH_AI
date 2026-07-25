/**
 * Impulse → Solon-text handoff.
 *
 * When the rule engine has already produced a verdict (SolonImpulseModal, or a
 * dashboard flag), tapping through to the text chat must carry that verdict with
 * it. Otherwise the card says "don't — that's 62% of your safe-to-spend" and the
 * chat, re-reasoning from scratch, can cheerfully say "sounds fine" — worse than
 * having no text door at all.
 *
 * The verdict is baked into the *seeded user message* rather than smuggled into
 * the model context. Two reasons:
 *   1. No change to getAtlasResponse / the gemini-proxy contract, so this ships
 *      client-only with no edge-function redeploy.
 *   2. The grounding is visible in the thread. The user can see exactly what was
 *      sent on their behalf instead of an invisible prompt shaping the reply.
 *
 * Pure module — no I/O, no React. Unit-tested in __tests__/solonImpulseSeed.test.ts.
 */

import type { SolonVerdict } from './verdictTypes';

export interface SolonImpulseHandoff {
    kind: 'pre_spend';
    /** What they're buying. May be empty — the user can skip the field. */
    item: string;
    /** Absolute amount, major units. */
    amount: number;
    category: string;
    verdict: SolonVerdict;
    /** Rule-engine explanation. Empty when nothing tripped. */
    reason: string;
    currencySymbol: string;
}

/** Cap on a pasted/deep-linked field before it reaches the composer. */
const MAX_ITEM_LEN = 80;
const MAX_REASON_LEN = 400;

function clean(v: unknown, max: number): string {
    if (typeof v !== 'string') return '';
    // Collapse newlines — this lands in a single chat message, and a multi-line
    // deep-link value would otherwise let a crafted URL fake extra turns.
    return v.replace(/\s+/g, ' ').trim().slice(0, max);
}

function isVerdict(v: unknown): v is SolonVerdict {
    return v === 'allow' || v === 'reconsider' || v === 'reject';
}

export function encodeImpulseHandoff(payload: SolonImpulseHandoff): string {
    return encodeURIComponent(JSON.stringify(payload));
}

/**
 * Parse a `solonImpulse` route param. Returns null for anything malformed — a
 * bad deep-link should open a normal empty Solon chat, never crash the screen.
 */
export function decodeImpulseHandoff(raw: string | string[] | undefined): SolonImpulseHandoff | null {
    const value = Array.isArray(raw) ? raw[0] : raw;
    if (typeof value !== 'string' || value.trim() === '') return null;

    let parsed: unknown;
    try {
        parsed = JSON.parse(decodeURIComponent(value));
    } catch {
        // expo-router may hand back an already-decoded value; retry raw before
        // giving up, so a single-decoded link still works.
        try {
            parsed = JSON.parse(value);
        } catch {
            return null;
        }
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const p = parsed as Record<string, unknown>;
    if (p.kind !== 'pre_spend') return null;

    const amount = typeof p.amount === 'number' ? p.amount : Number(p.amount);
    if (!Number.isFinite(amount) || amount <= 0) return null;

    const symbol = clean(p.currencySymbol, 4);

    return {
        kind: 'pre_spend',
        item: clean(p.item, MAX_ITEM_LEN),
        amount,
        category: clean(p.category, 40) || 'Other',
        verdict: isVerdict(p.verdict) ? p.verdict : 'reconsider',
        reason: clean(p.reason, MAX_REASON_LEN),
        currencySymbol: symbol || '$',
    };
}

function endWithStop(s: string): string {
    if (!s) return '';
    return /[.!?]$/.test(s) ? s : `${s}.`;
}

/**
 * Build the message that gets auto-sent into the Solon thread. Reads like
 * something a person would actually type, while carrying the numbers the
 * verdict card already showed the user.
 */
export function buildImpulseSeedMessage(p: SolonImpulseHandoff): string {
    const money = `${p.currencySymbol}${p.amount.toFixed(2)}`;
    const cat = p.category.toLowerCase();
    const subject = p.item ? `${p.item} — ${money} (${cat})` : `${money} on ${cat}`;

    const lead = `I'm about to buy ${subject}.`;
    const reason = endWithStop(p.reason);

    if (p.verdict === 'reject') {
        return reason
            ? `${lead} Your pre-check said don't: ${reason} Talk me out of it.`
            : `${lead} Your pre-check flagged it. Talk me out of it.`;
    }
    if (p.verdict === 'reconsider') {
        return reason
            ? `${lead} Your pre-check said think twice: ${reason} Talk me through it.`
            : `${lead} Your pre-check said think twice. Talk me through it.`;
    }
    // allow — nothing tripped, but they came here anyway, which is itself a signal.
    return `${lead} Your pre-check didn't flag it, but I want a second opinion before I tap.`;
}
