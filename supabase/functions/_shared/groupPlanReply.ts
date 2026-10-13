// supabase/functions/_shared/groupPlanReply.ts
//
// The shared-goal planning contract for Atlas / Solon replies in a goal's
// group chat. Pure (no Deno or RN imports) so the SAME code runs in
// gemini-proxy and on the device (lib/sharedGoalPlan/aiFacts.ts); the device
// check is the one that matters, because the device is what posts the reply.
//
// The app computes the plan (lib/sharedGoalPlan/planning.ts). The model may
// only EXPLAIN it. So a reply is rejected when it states:
//   • a money amount that is not in the validated facts or the member's own
//     message (a derived "£15 × 3 = £45" is rejected: the app does the maths);
//   • an English calendar date that is not one of the plan's dates;
//   • an action the app does not support (moving money, contacting someone,
//     changing another member's commitment, scheduling reminders).
// A rejected reply is replaced by the app's own deterministic summary.
//
// Non-English month names are not parsed (the guard then checks amounts and
// actions only). Bare numbers without a currency sign or code are not
// treated as money.

export const GROUP_PLAN_FACTS_VERSION = 1;

export interface GroupPlanFacts {
    version: number;
    /** Every money figure the reply may use, in major units, any currency. */
    allowedAmounts: number[];
    /** 'YYYY-MM-DD' keys the reply may mention. */
    allowedDates: string[];
}

/** Rules appended to the group-chat system instruction when plan facts ride along. */
export const SHARED_PLAN_RULES = `SHARED PLAN RULES (the app computed every figure; you only explain them):
• The SHARED PLAN lines in the goal context are saved in the app and are authoritative, even when the chat never discussed them. Summarise them when asked.
• Use only money amounts and dates that appear in the goal context or in the member's own message. Never calculate a new amount, split, total, rate or date yourself.
• Agreed amounts are what members chose; an equal split is an EXAMPLE only. Never say or imply anyone can afford an amount, owes money, or has agreed to something they have not.
• Never rank members, compare what people put in, name anyone as the reason for a gap, or criticise a withdrawal. Never say you are disappointed.
• Offer at most ONE next step, e.g. reviewing a later date or a smaller optional sub-goal. Keep alternatives hypothetical: only the person concerned can change their own contribution, and only the owner can change the target or date.
• Only call a sub-goal funded when the context marks it (funded).
• If a contribution was just recorded, acknowledge the progress and do not ask for another contribution in this reply.
• You cannot move money, send reminders, contact members or change plans. Do not offer to.
• Projections only hold if each planned contribution is recorded; say so when you give one.`;

const CURRENCY_SIGNS = '£$€₦₺﷼';
const CODES = 'GBP|USD|EUR|NGN|TRY|AED|OMR|CAD|AUD|EGP';
// Digits with "," / "." / space separators, either convention ("1,180.50" or "1.180,50").
const NUM = '\\d[\\d.,\\u00a0\\u202f]*\\d|\\d';
const MONEY_RE = new RegExp(
    `(?:[${CURRENCY_SIGNS}]|\\b(?:${CODES}))[\\s\\u00a0]?(${NUM})`
    + `|(${NUM})[\\s\\u00a0]?(?:[${CURRENCY_SIGNS}]|\\b(?:${CODES})\\b)`,
    'gi',
);

/**
 * "1,180.50", "1.180,50" and "1 180,50" all → 1180.5. The last separator is a
 * decimal point when 1–2 digits follow it, or 3 digits follow it and the
 * number also uses the OTHER separator earlier ("1,180.500" OMR). Otherwise
 * separators group thousands ("1,180" / "1.180" → 1180).
 */
export function parseLocaleNumber(raw: string): number | null {
    const s = raw.replace(/[\s\u00a0\u202f]/g, '');
    if (!/^\d[\d.,]*$/.test(s)) return null;
    const last = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','));
    if (last < 0) return Number(s);
    const sep = s[last];
    const tail = s.slice(last + 1);
    const head = s.slice(0, last);
    const other = sep === '.' ? ',' : '.';
    const decimal = tail.length >= 1 && (tail.length <= 2 || (tail.length === 3 && head.includes(other)));
    const n = decimal ? Number(`${head.replace(/[.,]/g, '')}.${tail}`) : Number(s.replace(/[.,]/g, ''));
    return Number.isFinite(n) ? n : null;
}

/** Money amounts written with a currency sign or ISO code, in major units. */
export function extractMoneyAmounts(text: string): number[] {
    const out: number[] = [];
    for (const m of (text ?? '').matchAll(MONEY_RE)) {
        const n = parseLocaleNumber((m[1] ?? m[2] ?? '').replace(/[.,]$/, ''));
        if (n !== null) out.push(n);
    }
    return out;
}

const MONTHS: Record<string, number> = {
    jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5, jun: 6, june: 6,
    jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10,
    nov: 11, november: 11, dec: 12, december: 12,
};
const MONTH_NAMES = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join('|');
const DAY_MONTH_RE = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTH_NAMES})\\b\\.?`, 'gi');
const MONTH_DAY_RE = new RegExp(`\\b(${MONTH_NAMES})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`, 'gi');

/** English day-month mentions as 'MM-DD' (year-less: the model rarely writes one). */
export function extractMonthDays(text: string): string[] {
    const out: string[] = [];
    const push = (day: string, month: string) => {
        const d = Number(day);
        const mo = MONTHS[month.toLowerCase()];
        if (mo && d >= 1 && d <= 31) out.push(`${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
    };
    for (const m of (text ?? '').matchAll(DAY_MONTH_RE)) push(m[1], m[2]);
    for (const m of (text ?? '').matchAll(MONTH_DAY_RE)) push(m[2], m[1]);
    return out;
}

const UNSUPPORTED_ACTIONS: RegExp[] = [
    /\bI(?:'ve| have)?\s+(?:moved|transferred|sent|paid|added|recorded|withdrawn|scheduled|set up|updated|changed)\b/i,
    /\bI(?:'ll| will| can)\s+(?:move|transfer|send|pay|add|record|withdraw|schedule|remind|message|notify|text|email|update|change|set up)\b/i,
    /\b(?:has|have) agreed to\b/i,
    /\bcan (?:easily )?afford\b/i,
    /\b(?:owes?|owing)\b/i,
];

export type GuardVerdict =
    | { ok: true }
    | { ok: false; reason: 'amount' | 'date' | 'action' | 'empty' };

const near = (a: number, b: number) => Math.abs(a - b) < 0.006;

export function validateGroupPlanReply(reply: string, facts: GroupPlanFacts, userMessage = ''): GuardVerdict {
    const text = (reply ?? '').trim();
    if (!text) return { ok: false, reason: 'empty' };
    const allowed = [...facts.allowedAmounts, ...extractMoneyAmounts(userMessage)];
    for (const n of extractMoneyAmounts(text)) {
        if (!allowed.some((a) => near(a, n))) return { ok: false, reason: 'amount' };
    }
    const allowedMd = new Set([
        ...facts.allowedDates.map((k) => k.slice(5)),
        ...extractMonthDays(userMessage),
    ]);
    for (const md of extractMonthDays(text)) {
        if (!allowedMd.has(md)) return { ok: false, reason: 'date' };
    }
    if (UNSUPPORTED_ACTIONS.some((re) => re.test(text))) return { ok: false, reason: 'action' };
    return { ok: true };
}

/** Bounded, typed facts from an untrusted request body. Null when unusable. */
export function parseGroupPlanFacts(raw: unknown): GroupPlanFacts | null {
    if (!raw || typeof raw !== 'object') return null;
    const r = raw as Record<string, unknown>;
    if (r.version !== GROUP_PLAN_FACTS_VERSION) return null;
    const amounts = Array.isArray(r.allowedAmounts)
        ? r.allowedAmounts.filter((n): n is number => typeof n === 'number' && Number.isFinite(n)).slice(0, 200)
        : [];
    const dates = Array.isArray(r.allowedDates)
        ? r.allowedDates.filter((d): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)).slice(0, 200)
        : [];
    return { version: GROUP_PLAN_FACTS_VERSION, allowedAmounts: amounts, allowedDates: dates };
}
