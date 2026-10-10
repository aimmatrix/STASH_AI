import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import { weeklyAiLine, type WeeklyAiFigures } from './weeklySafeToSpend';

/**
 * Pure helpers for the AI Whisper card (components/AIWhisper.tsx): the prompt
 * it sends and the reply it gets back.
 *
 * The server's `chat` system prompt already establishes Atlas's persona and
 * enforces the response style (1-2 sentences, <=45 words, no greeting, no
 * closing question). These builders must NOT re-declare a role ("Act as...",
 * "Role: ...") — that conflicts with the server persona — and must NOT
 * reference "Time of Day", since the card is cached per calendar day and an
 * evening viewer would otherwise see a stale "morning" whisper.
 *
 * The server recognises a Whisper call by two literals in the standard prompt
 * ("Weekly Total Limit:" in the context, "You have the user's weekly spending
 * and savings goals above." in the message). Keep both word for word.
 */

export interface PromptResult {
    context: string;
    prompt: string;
}

export interface StandardPromptInput {
    weeklyAllowance: number;
    weeklySpending: number;
    weekProgress: number;
    safeToSpend: number;
    /** The week the home hero headlines (null with a runway / no allowance): when set the
     *  context carries it as the safe to spend, and the daily figure as today's slice. */
    weekly?: WeeklyAiFigures | null;
    totalLocked: number;
    dayOfWeek: string;
    categoryBreakdown: string;
    goalsContext: string;
    recentTransactions: { description: string; amount: number }[];
    currencySymbol: string;
    currencyCode: string;
}

/**
 * Standard spending-insight whisper for returning users with real spending
 * data (or Pro users generally).
 */
export function buildStandardPrompt(input: StandardPromptInput): PromptResult {
    const {
        weeklyAllowance, weeklySpending, weekProgress, safeToSpend, weekly, totalLocked,
        dayOfWeek, categoryBreakdown, goalsContext, recentTransactions,
        currencySymbol, currencyCode,
    } = input;

    const lockedLine = totalLocked > 0
        ? `\n                    - Locked away in savings pots: ${formatMoney(totalLocked, currencyCode as CurrencyCode)}`
        : '';

    // The home hero headlines the week. The wording avoids the exact "Safe to spend this week:"
    // label: an older server relabels that one as TODAY's money (it used to carry the daily
    // figure), which would mislabel a real weekly figure.
    const money = (n: number) => formatMoney(n, currencyCode as CurrencyCode);
    const safeLines = weekly
        ? `- Weekly safe to spend (the figure on the home screen): ${weeklyAiLine(weekly, money)}
                    - Left of today's allowance: ${money(safeToSpend)}`
        : `- Safe to spend this week: ${money(safeToSpend)}`;

    let context = `
                    Context:
                    - Weekly Total Limit: ${formatMoney(weeklyAllowance, currencyCode as CurrencyCode)}
                    - Total Spent This Week: ${formatMoney(weeklySpending, currencyCode as CurrencyCode)} (${weekProgress.toFixed(0)}% used)
                    ${safeLines}${lockedLine}
                    - Current Day: ${dayOfWeek}

                    Category Budgets Breakdown:
                    ${categoryBreakdown}

                    ${goalsContext}
                `;

    const recentSpendLines = recentTransactions
        .filter(t => t.description !== 'Starting Balance')
        .slice(0, 5)
        .map(t => `- ${t.description}: ${formatMoney(Math.abs(t.amount), currencyCode as CurrencyCode)}`)
        .join('\n');

    if (recentSpendLines) {
        context += `\n\nRecent transactions:\n${recentSpendLines}`;
    }

    const prompt = `
                    You have the user's weekly spending and savings goals above.

                    Instructions:
                    1. Lead with a concrete insight about THIS user's spending — category pace, recent purchases, or budget headroom. Do not give generic onboarding advice.
                    2. If a specific category is >80% spent and it is mid-week (Wed-Fri), call it out specifically.
                    3. If they are well under budget, suggest moving the surplus to a "Pot" or towards their HIGHEST-PRIORITY unfinished goal (the first one listed). Never suggest putting money towards, or chase them about, a LOW-priority goal.
                    4. If the user has savings goals with deadlines, occasionally give a practical tip on how much to save per week to hit their target on time.
                    5. A little wit is fine only when it comes naturally.
                    6. Use the user's currency symbol (${currencySymbol}).
                `;

    return { context, prompt };
}

/**
 * The model sometimes writes an amount without its currency symbol ("57.27 left
 * for today", "push another 20.00") even though the prompt asks for it. An
 * amount with exactly two decimals is money in this card, so put the symbol
 * back. Left alone: amounts that already carry a symbol or currency code,
 * percentages, rates ("57.27/day" is still money, so it IS fixed), and anything
 * glued to a word or a longer number (versions, dates, "1.234.56").
 */
const BARE_AMOUNT = /\d{1,3}(?:,\d{3})*\.\d{2}(?![\d%])|\d+\.\d{2}(?![\d%])/g;
const SYMBOL_BEFORE = /[\p{Sc}\d.,\p{L}-]$/u;
const CODE_BEFORE = /\b[A-Z]{3}\s$/;

export function restoreCurrencySymbol(text: string, currencySymbol: string): string {
    if (!text || !currencySymbol) return text;
    return text.replace(BARE_AMOUNT, (amount, offset: number) => {
        const before = text.slice(0, offset);
        if (SYMBOL_BEFORE.test(before) || CODE_BEFORE.test(before)) return amount;
        return `${currencySymbol}${amount}`;
    });
}

// ── Whisper v2 reply ─────────────────────────────────────────────────────────
//
// A client that sends client_caps ["whisper.v2"] may get back a JSON string
// {"text": "...", "action": {...} | null} instead of plain text. Old servers,
// and a model that ignores the format, still send plain text, so everything
// that is not a valid v2 object is read as plain text.

export type WhisperActionKind = 'log_expense' | 'open_atlas' | 'open_budgets';

export interface WhisperPrefill {
    amount?: number;
    description?: string;
    category?: string;
}

export interface WhisperAction {
    kind: WhisperActionKind;
    /** Server label (≤24 chars), or null so the card uses its own default. */
    label: string | null;
    /** Only ever set on log_expense. */
    prefill: WhisperPrefill | null;
}

export interface WhisperReply {
    text: string;
    action: WhisperAction | null;
}

const WHISPER_ACTION_KINDS: ReadonlySet<string> = new Set<WhisperActionKind>([
    'log_expense', 'open_atlas', 'open_budgets',
]);
const MAX_LABEL_CHARS = 24;
const MAX_PREFILL_DESCRIPTION_CHARS = 80;
const MAX_PREFILL_CATEGORY_CHARS = 40;
// The NGN proposal cap (PLAN: proposals v2). Anything bigger is a bad read.
const MAX_PREFILL_AMOUNT = 100_000_000;

function boundedString(value: unknown, max: number): string | null {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    return trimmed.length > 0 && trimmed.length <= max ? trimmed : null;
}

function parseWhisperPrefill(raw: unknown): WhisperPrefill | null {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const r = raw as Record<string, unknown>;
    const prefill: WhisperPrefill = {};
    if (typeof r.amount === 'number' && Number.isFinite(r.amount) && r.amount > 0 && r.amount <= MAX_PREFILL_AMOUNT) {
        prefill.amount = r.amount;
    }
    const description = boundedString(r.description, MAX_PREFILL_DESCRIPTION_CHARS);
    if (description) prefill.description = description;
    const category = boundedString(r.category, MAX_PREFILL_CATEGORY_CHARS);
    if (category) prefill.category = category;
    return Object.keys(prefill).length > 0 ? prefill : null;
}

/** A malformed action is dropped (no button), never half-rendered. */
export function parseWhisperAction(raw: unknown): WhisperAction | null {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const r = raw as Record<string, unknown>;
    if (typeof r.kind !== 'string' || !WHISPER_ACTION_KINDS.has(r.kind)) return null;
    const kind = r.kind as WhisperActionKind;
    return {
        kind,
        label: boundedString(r.label, MAX_LABEL_CHARS),
        prefill: kind === 'log_expense' ? parseWhisperPrefill(r.prefill) : null,
    };
}

/**
 * Read a `chat` reply. A v2 JSON object with a non-empty `text` gives text +
 * action; anything else (plain text, a legacy {"text_reply"} envelope, broken
 * JSON) comes back unchanged as text with no action, for the caller's usual
 * scrub. Also reads what serializeWhisperReply cached.
 */
export function parseWhisperReply(raw: string): WhisperReply {
    const trimmed = (raw ?? '').trim();
    const body = trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
    if (body.startsWith('{') && body.endsWith('}')) {
        try {
            const parsed: unknown = JSON.parse(body);
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                const p = parsed as Record<string, unknown>;
                if (typeof p.text === 'string' && p.text.trim().length > 0) {
                    return { text: p.text.trim(), action: parseWhisperAction(p.action) };
                }
            }
        } catch {
            /* not v2 — fall through to plain text */
        }
    }
    return { text: trimmed, action: null };
}

/**
 * What the card caches for the day. A reply without an action is stored as
 * plain text, which is also what every older cache entry holds, so
 * parseWhisperReply reads both.
 */
export function serializeWhisperReply(reply: WhisperReply): string {
    return reply.action ? JSON.stringify({ text: reply.text, action: reply.action }) : reply.text;
}
