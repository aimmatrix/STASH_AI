/**
 * components/chat/chatTokens.ts
 *
 * Design tokens for the redesigned group-goal chat, lifted from the Stash AI
 * design system (stitch-3/DESIGN.md). Kept local to the chat surface — the rest
 * of the app still uses inline hex, and a full token refactor is out of scope.
 *
 * Also houses small presentation helpers (currency symbol/format, date-divider
 * labels) used by the header + message list.
 */

export const C = {
    // True-dark navy foundation (DESIGN: surface / background).
    bg: '#091421',
    surfaceLowest: '#050F1C',
    surfaceLow: '#121C2A',
    surface1: '#16202E',
    surfaceHigh: '#212B39',
    surfaceHighest: '#2B3544',
    surfaceBright: '#303A48',
    hairline: '#1B2735',

    onSurface: '#D9E3F6',
    muted: '#94A3B8',       // names, captions
    mutedDim: '#64748B',    // timestamps, hints

    // Brand emerald — growth / user.
    mint: '#4EDEA3',        // vivid accent: amounts, active send, mint chip
    mintDim: '#34D399',
    userBubble: '#10B981',
    onUser: '#FFFFFF',

    // Neutral "other" bubbles.
    otherBubble: '#1F2937',
    onOther: '#F1F5F9',

    // AI deep indigo (Atlas / Solon).
    aiBubble: '#1E1B3A',
    aiBorder: '#7C3AED',
    aiAccent: '#C4B5FD',
    aiAccentDim: '#A78BFA',
    solonBorder: '#F59E0B',
    solonAccent: '#FBBF24',
    // Simulator (Time-Travel / @simulator) — vivid cyan, distinct from Atlas
    // (indigo/purple) and Solon (amber).
    simBorder: '#22D3EE',
    simAccent: '#67E8F9',

    amber: '#FBBF24',
    danger: '#F87171',
} as const;

export const RADIUS = { bubble: 18, tail: 5, pill: 999, card: 12 } as const;

// ── Currency ────────────────────────────────────────────────────────────────
const CURRENCY_SYMBOLS: Record<string, string> = {
    GBP: '£', USD: '$', EUR: '€', NGN: '₦', TRY: '₺', INR: '₹', JPY: '¥',
    AUD: '$', CAD: '$', CHF: 'CHF ', ZAR: 'R', AED: 'د.إ', SAR: '﷼', QAR: '﷼', OMR: '﷼',
};

/** ISO 4217 code → display symbol. Defaults to '£' (UK-first app) when unknown. */
export function symbolForCurrency(code?: string | null): string {
    if (!code) return '£';
    return CURRENCY_SYMBOLS[code.toUpperCase()] ?? `${code.toUpperCase()} `;
}

/** 1240 → "1,240". Manual grouping — Hermes Intl is not guaranteed on device. */
export function groupThousands(n: number): string {
    const neg = n < 0;
    const s = Math.abs(Math.round(n)).toString();
    const groups: string[] = [];
    for (let i = s.length; i > 0; i -= 3) groups.unshift(s.slice(Math.max(0, i - 3), i));
    return (neg ? '-' : '') + groups.join(',');
}

/** Whole-number money for headers, e.g. "£1,240". */
export function formatMoney(n: number | null | undefined, symbol: string): string {
    const v = typeof n === 'number' && isFinite(n) ? n : 0;
    return `${symbol}${groupThousands(v)}`;
}

// ── Date dividers ─────────────────────────────────────────────────────────────
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

/** Same calendar day in local time? */
export function sameDayLocal(a: string, b: string): boolean {
    const da = new Date(a);
    const db = new Date(b);
    return (
        da.getFullYear() === db.getFullYear() &&
        da.getMonth() === db.getMonth() &&
        da.getDate() === db.getDate()
    );
}

/** "TODAY" / "YESTERDAY" / "3 JUN" / "3 JUN 2025". */
export function dayDividerLabel(iso: string): string {
    const d = new Date(iso);
    const now = new Date();
    const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diffDays = Math.round((startOf(now) - startOf(d)) / 86_400_000);
    if (diffDays <= 0) return 'TODAY';
    if (diffDays === 1) return 'YESTERDAY';
    const label = `${d.getDate()} ${MONTHS[d.getMonth()]}`;
    return d.getFullYear() === now.getFullYear() ? label : `${label} ${d.getFullYear()}`;
}
