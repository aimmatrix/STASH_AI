// supabase/functions/_shared/affordabilityProse.ts
//
// Atlas's affordability card (affordability_result, rendered by the client's
// lib/affordabilityResult.ts) and the prose above it must say the same thing.
// The card's headline is fixed by its fields:
//   yes                    → "Yes, you can afford it."
//   yes_if + wait_until    → "Yes, if you wait until {date}."
//   yes_if, no date        → "Yes, if you spend less until then."
//   not_yet                → "Not yet."
// This is a LEXICAL, English-only backstop, like openerConflict: it reports a
// conflict only when the prose plainly says something else (another condition,
// another weekday, or the opposite verdict) and lets everything it is unsure
// about through. The caller replaces a conflicting reply with the verdict
// sentence, which is built from the same check as the card.

import { ENGLISH_ONLY_DIRECTIVE } from './language.ts';
import type { AffordabilityResult } from './purchaseCheck.ts';

/** The reply is English: no directive (legacy) or the English lock. */
export function isEnglishReplyDirective(directive: string | null | undefined): boolean {
    return !directive || directive === ENGLISH_ONLY_DIRECTIVE;
}

export type CardProseConflict = 'other_condition' | 'other_date' | 'missing_condition' | 'approves_not_yet' | 'refuses_yes' | null;

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const WEEKDAY_RE = /\b(sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)(?:day|nesday|sday|urday|rsday)?\b/gi;
/** "Buy now and spend less later": the condition the card does not show. */
const OTHER_CONDITION_RE = /\bgo(?:ing)?\s+easy\b|\b(?:buy|get|grab)\s+it\s+(?:now|today)\b|\bspend\s+less\s+(?:after(?:wards)?|later|for\s+the\s+rest)\b/i;
const APPROVAL_START_RE = /^\W*(?:yes|yeah|yep|yup|sure|go ahead|go for it|buy it|get it|treat yourself|absolutely|definitely|of course|you can afford it)\b/i;
const REFUSAL_START_RE = /^\W*(?:no(?!(?:\s*,)?\s+(?:problem|worries|worry|stress|bother|doubt|issue)\b)\b|nope\b|nah\b|not (?:yet|now|today)\b|skip it\b|hold off\b|leave it\b|i (?:wouldn['’]?t|would not|would hold off|would skip)\b|(?:don['’]?t|do not) (?:buy|get)\b)/i;
const HEDGE_RE = /\b(?:if|unless|only|but|though|until|till|once|provided|as long as|up to|under|below|before|after|cheaper)\b/i;
const NEGATION_RE = /\b(?:not|never|no|hold off|wait|skip|can['’]?t|cannot|won['’]?t|wouldn['’]?t|shouldn['’]?t|don['’]?t)\b|n['’]t\b/i;

function firstSentence(text: string): string {
    return text.trim().split(/(?<=[.!?])\s+/)[0] ?? '';
}

function weekdaysIn(text: string): Set<string> {
    const out = new Set<string>();
    for (const m of text.matchAll(WEEKDAY_RE)) {
        const prefix = m[1].toLowerCase().slice(0, 3);
        const day = WEEKDAYS.find((d) => d.startsWith(prefix));
        if (day) out.add(day);
    }
    return out;
}

export function cardProseConflict(text: string, card: AffordabilityResult): CardProseConflict {
    const first = firstSentence(text);
    if (card.verdict === 'yes_if' && card.wait_until) {
        if (OTHER_CONDITION_RE.test(text)) return 'other_condition';
        const named = weekdaysIn(text);
        const cardDay = WEEKDAYS[new Date(`${card.wait_until}T12:00:00Z`).getUTCDay()];
        if (named.size > 0 && !named.has(cardDay)) return 'other_date';
        if (APPROVAL_START_RE.test(first) && !HEDGE_RE.test(first) && !NEGATION_RE.test(first)) return 'missing_condition';
        return null;
    }
    if (card.verdict === 'not_yet') {
        return APPROVAL_START_RE.test(first) && !HEDGE_RE.test(first) && !NEGATION_RE.test(first.replace(APPROVAL_START_RE, ''))
            ? 'approves_not_yet' : null;
    }
    if (card.verdict === 'yes') {
        return REFUSAL_START_RE.test(first) && !HEDGE_RE.test(first) ? 'refuses_yes' : null;
    }
    return null;
}
