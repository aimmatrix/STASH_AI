// The rules that keep Stash Bot kind, quiet and honest.
//
//  - Speech is seasoning: one unsolicited line a visit, replies spaced out, and with
//    "less chat" only what the user needs (offline, a finished goal).
//  - Tone: no guilt for being away, no shame about spending, food, debt or body, and
//    nothing that tells the user he is lonely or dying because of them.
//  - Facts: any number he says must be one the app gave him (points, a day count).
//  - Freshness: a line the AI wrote for an older moment (the user has tapped, changed
//    screen or account since) is not acted out.
// Pure and testable; the app and the playground use the same functions.

import type { BotMove } from '../../../supabase/functions/_shared/stashBotMind';

// ── speech budget ────────────────────────────────────────────────────────────

/**
 * unsolicited: he chose to speak. reply: answering something the user did. event: a confirmed
 * outcome the user caused (a goal milestone): it may follow another line closely. essential: the
 * user needs it (offline, a finished goal), even with less chat.
 */
export type SpeechKind = 'unsolicited' | 'reply' | 'event' | 'essential';
const EVENT_GAP_MS = 3_000;

export class SpeechBudget {
    private unsolicitedLeft = 1;
    private lastAt = -Infinity;
    constructor(public lessChat = false, private gapMs = 15_000) {}

    newVisit(): void { this.unsolicitedLeft = 1; }

    canSay(kind: SpeechKind, now: number): boolean {
        if (kind === 'essential') return true;
        if (this.lessChat) return false;
        if (now - this.lastAt < (kind === 'event' ? EVENT_GAP_MS : this.gapMs)) return false;
        return kind !== 'unsolicited' || this.unsolicitedLeft > 0;
    }

    /** Spend it (call only after canSay). */
    spend(kind: SpeechKind, now: number): void {
        this.lastAt = now;
        if (kind === 'unsolicited') this.unsolicitedLeft = Math.max(0, this.unsolicitedLeft - 1);
    }
}

// ── tone ─────────────────────────────────────────────────────────────────────

/**
 * The mind's own fallback lines that guilt the user for being away or sulk at them
 * (stashBotMind.ts FALLBACK_LINES keys). With the calm policy the phone says a warm
 * hello instead. The server's moods and prompt are unchanged (see the design doc).
 */
export const GUILT_FALLBACK_KEYS: ReadonlySet<string> = new Set(['away', 'open_sulk']);

/** Words that turn an AI line into guilt, loneliness, death or shame. English only; other languages rely on the server prompt. */
const UNKIND = /\b(forg[eo]t(ten)? (about )?me|abandon\w*|ignor\w* me|left me|lonely|counted every|die\b|dying|dead\b|gone for good|guilt\w*|shame\w*|fat\b|greedy|wasteful|irresponsible|broke\b)/i;

export function isKind(text: string): boolean {
    return !UNKIND.test(text);
}

// ── facts and freshness (the AI's reply as a decision) ────────────────────────

export const ALLOWED_EXPRESSIONS = ['happy', 'worried', 'angry'] as const;
export type AllowedExpression = (typeof ALLOWED_EXPRESSIONS)[number];
/** Things he may offer to open. Always a screen the user confirms on; never an action on their money. */
export const ALLOWED_SUGGESTIONS = ['open_quick_expense', 'open_goals', 'open_dress_up'] as const;
export type AllowedSuggestion = (typeof ALLOWED_SUGGESTIONS)[number];

export interface CompanionDecision {
    /** The director's context version when the question was asked. */
    contextVersion: number;
    eventId?: string;
    expressionId: AllowedExpression;
    animationId?: BotMove;
    utterance?: string;
    /** Ids of the facts the utterance relies on. */
    factRefs: string[];
    suggestedAction?: AllowedSuggestion;
    expiresAt: number;
}

/** A fact the app gave him, by id: a number from the server or the app's own maths. */
export interface Fact { id: string; value: number }

export type Verdict =
    | { ok: true; decision: CompanionDecision }
    | { ok: false; reason: 'stale' | 'expired' | 'unknown_expression' | 'unknown_suggestion' | 'unsupported_number' | 'unkind' | 'empty' };

const NUMBER = /\d+(?:[.,]\d+)?/g;

/**
 * May this decision be acted out now? Rejects a reply to an older moment, an expired one,
 * anything outside the allowed lists, a number no fact supports, and unkind words (calm policy).
 */
export function checkDecision(d: CompanionDecision, now: { version: number; at: number }, facts: readonly Fact[], o: { calm: boolean }): Verdict {
    if (d.contextVersion !== now.version) return { ok: false, reason: 'stale' };
    if (d.expiresAt <= now.at) return { ok: false, reason: 'expired' };
    if (!ALLOWED_EXPRESSIONS.includes(d.expressionId)) return { ok: false, reason: 'unknown_expression' };
    if (d.suggestedAction && !ALLOWED_SUGGESTIONS.includes(d.suggestedAction)) return { ok: false, reason: 'unknown_suggestion' };
    const text = (d.utterance ?? '').trim();
    if (d.utterance !== undefined && !text) return { ok: false, reason: 'empty' };
    if (text) {
        const refs = facts.filter((f) => d.factRefs.includes(f.id));
        const supported = new Set(refs.map((f) => String(f.value)));
        const numbers = text.match(NUMBER) ?? [];
        if (numbers.some((n) => !supported.has(n.replace(',', '.')))) return { ok: false, reason: 'unsupported_number' };
        if (o.calm && !isKind(text)) return { ok: false, reason: 'unkind' };
    }
    return { ok: true, decision: d };
}

/** Every fact id whose value appears in the text (the mind's replies do not cite facts, so the phone does). */
export function citeFacts(text: string, facts: readonly Fact[]): string[] {
    const numbers = new Set((text.match(NUMBER) ?? []).map((n) => n.replace(',', '.')));
    return facts.filter((f) => numbers.has(String(f.value))).map((f) => f.id);
}
