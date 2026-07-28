// lib/challenges.ts
//
// The pure half of group challenges: templates, the per-day pass/fail rule,
// roster maths, podium ranking. No I/O — that lives in lib/challengeStore.ts.
//
// MIRROR PAIR. supabase/functions/_shared/challengeEval.ts holds a copy of the
// pass/fail rule, because the *server* is what evaluates everyone's day (a
// friend's client cannot read your transactions, by design). Edge functions
// bundle only what lives under supabase/functions/, so it is a copy rather than
// an import — same arrangement as lib/runway.ts ↔ _shared/runwayMath.ts. If you
// change `evaluateChallengeDay` here, change it there in the same commit: the
// app and the evaluator disagreeing about whether Tuesday passed is the worst
// bug this feature can have.
//
// PRIVACY. Nothing in this module formats another member's amount, and nothing
// should. `spent` is not even selectable by the client (see the migration
// 20260728160000_challenges.sql header) — the cross-user unit is ✅/❌ and, for
// make_it_last, a percentage.

import { CATEGORY_NAMES } from '../constants/Categories';
import type { StringKey } from './../constants/i18n/strings';

// ─── Types ───────────────────────────────────────────────────────────────────

export type ChallengeTemplate = 'no_spend' | 'daily_cap' | 'category_freeze' | 'make_it_last';

export type ChallengeStatus = 'active' | 'completed' | 'cancelled';

export type ChallengeMemberStatus = 'active' | 'left' | 'completed' | 'failed';

export interface ChallengeRecord {
    id: string;
    creator_id: string;
    template: ChallengeTemplate;
    name: string;
    cap_amount: number | null;
    category: string | null;
    currency: string;
    start_date: string;
    end_date: string;
    invite_code: string;
    status: ChallengeStatus;
    created_at: string;
}

export interface ChallengeMemberRecord {
    challenge_id: string;
    user_id: string;
    joined_at: string;
    status: ChallengeMemberStatus;
    runway_id: string | null;
    /** make_it_last only, 0–100. Percent, never an amount. */
    pct_remaining: number | null;
}

/**
 * A row of public.challenge_day_results — the view that exists specifically so
 * this shape has no `spent` field. Do not add one.
 */
export interface ChallengeDayResult {
    challenge_id: string;
    user_id: string;
    day: string;
    passed: boolean;
    self_reported: boolean;
}

/** A transaction, reduced to what the pass/fail rule actually looks at. */
export interface ChallengeSpendRow {
    amount: number | string | null;
    category: string | null;
    created_at: string;
    currency_code?: string | null;
    bank_account_id?: string | null;
    merchant?: string | null;
    description?: string | null;
}

// ─── Templates ───────────────────────────────────────────────────────────────

export interface ChallengeTemplateDef {
    id: ChallengeTemplate;
    /** i18n key in constants/i18n/strings.ts. */
    titleKey: StringKey;
    blurbKey: StringKey;
    /** Emoji used on the picker + card. Not user-facing text, so not translated. */
    emoji: string;
    /** Length the picker proposes, in days (inclusive of both ends). */
    defaultDays: number;
    /** Creator must supply a per-day cap. */
    needsCap: boolean;
    /** Creator must pick one of the canonical 10 categories. */
    needsCategory: boolean;
    /** Each member brings their own runway (lib/runway.ts). */
    needsRunway: boolean;
}

/**
 * Exactly four templates in v1. Adding a fifth means touching the DB check
 * constraint, this list, `evaluateChallengeDay`, and the server mirror — the
 * deliberate friction is why the list is short.
 */
export const CHALLENGE_TEMPLATES: ChallengeTemplateDef[] = [
    {
        id: 'no_spend',
        titleKey: 'challenge_tpl_no_spend_title',
        blurbKey: 'challenge_tpl_no_spend_blurb',
        emoji: '🚫',
        defaultDays: 2,
        needsCap: false,
        needsCategory: false,
        needsRunway: false,
    },
    {
        id: 'daily_cap',
        titleKey: 'challenge_tpl_daily_cap_title',
        blurbKey: 'challenge_tpl_daily_cap_blurb',
        emoji: '🪙',
        defaultDays: 7,
        needsCap: true,
        needsCategory: false,
        needsRunway: false,
    },
    {
        id: 'category_freeze',
        titleKey: 'challenge_tpl_category_freeze_title',
        blurbKey: 'challenge_tpl_category_freeze_blurb',
        emoji: '🧊',
        defaultDays: 7,
        needsCap: false,
        needsCategory: true,
        needsRunway: false,
    },
    {
        id: 'make_it_last',
        titleKey: 'challenge_tpl_make_it_last_title',
        blurbKey: 'challenge_tpl_make_it_last_blurb',
        emoji: '🛬',
        defaultDays: 14,
        needsCap: false,
        needsCategory: false,
        needsRunway: true,
    },
];

export function templateDef(template: ChallengeTemplate): ChallengeTemplateDef {
    const found = CHALLENGE_TEMPLATES.find(t => t.id === template);
    // Every caller passes a value that came out of the DB check constraint, so
    // this is a type-narrowing convenience rather than a real fallback.
    return found ?? CHALLENGE_TEMPLATES[0];
}

/** Categories offerable for a Category Freeze. Savings is not a spend you freeze. */
export const FREEZABLE_CATEGORIES: string[] = CATEGORY_NAMES.filter(name => name !== 'Savings');

/**
 * What a No-Spend day forbids. Everything NOT in here counts against you.
 *
 * Rent leaving your account on a Saturday must not fail a No-Spend Weekend —
 * you did not choose it that day. Food IS discretionary here, including
 * groceries: the single canonical 'Food' category covers both, and a no-spend
 * challenge that waves through the supermarket is not a no-spend challenge.
 * Savings is exempt because moving money into a pot is the opposite of the
 * behaviour we are asking them to stop.
 */
export const NO_SPEND_EXEMPT_CATEGORIES = new Set(['Bills', 'Housing', 'Health', 'Savings']);

/** Mirrors lib/transactionFilters.ts INTERNAL_TRANSFER_CATEGORIES. */
const INTERNAL_TRANSFER_CATEGORIES = new Set(['Manual Stash', 'Goal']);

const CARD_REPAYMENT_RE =
    /\bcredit[\s-]*card\s+(payment|repayment)\b|\bcard\s+repayment\b|\bpayment\s+to\s+(my\s+)?credit[\s-]*card\b/i;

/**
 * Is this row real, countable, outgoing spend? Same rule as
 * `countsTowardRunway` in _shared/runwayMath.ts: negative amount, not an
 * adjustment, not an internal transfer, not a card repayment, and not a
 * foreign-currency linked row we cannot sum into one total.
 */
export function countsAsChallengeSpend(tx: ChallengeSpendRow, currency: string): boolean {
    const amt = Number(tx.amount);
    if (!Number.isFinite(amt) || amt >= 0) return false;
    if (tx.category === 'Adjustment') return false;
    if (tx.category && INTERNAL_TRANSFER_CATEGORIES.has(tx.category)) return false;
    if (tx.bank_account_id) {
        const text = `${tx.category ?? ''} ${tx.merchant ?? ''} ${tx.description ?? ''}`;
        if (CARD_REPAYMENT_RE.test(text)) return false;
        if (tx.currency_code && tx.currency_code.toUpperCase() !== currency.toUpperCase()) return false;
    }
    return true;
}

// ─── Dates ───────────────────────────────────────────────────────────────────

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** 'YYYY-MM-DD' → UTC midnight, or null for junk. */
export function parseChallengeDate(value: string | null | undefined): Date | null {
    if (!value) return null;
    const m = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return null;
    const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
    return Number.isNaN(d.getTime()) ? null : d;
}

/** Date → 'YYYY-MM-DD' using LOCAL calendar fields (what the user sees). */
export function toChallengeDate(value: Date): string {
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, '0');
    const d = String(value.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

export function addDays(iso: string, days: number): string {
    const base = parseChallengeDate(iso);
    if (!base) return iso;
    const next = new Date(base.getTime() + days * MS_PER_DAY);
    return next.toISOString().slice(0, 10);
}

/** Every day in the challenge window, inclusive, as 'YYYY-MM-DD'. */
export function challengeDays(challenge: Pick<ChallengeRecord, 'start_date' | 'end_date'>): string[] {
    const start = parseChallengeDate(challenge.start_date);
    const end = parseChallengeDate(challenge.end_date);
    if (!start || !end || end < start) return [];
    const out: string[] = [];
    for (let t = start.getTime(); t <= end.getTime(); t += MS_PER_DAY) {
        out.push(new Date(t).toISOString().slice(0, 10));
        // Defensive bound: the DB caps a challenge at 90 days.
        if (out.length > 92) break;
    }
    return out;
}

export function totalDays(challenge: Pick<ChallengeRecord, 'start_date' | 'end_date'>): number {
    return challengeDays(challenge).length;
}

/** 1-based day number for `today`, clamped into the window. 0 before it starts. */
export function dayIndex(
    challenge: Pick<ChallengeRecord, 'start_date' | 'end_date'>,
    today: Date = new Date(),
): number {
    const start = parseChallengeDate(challenge.start_date);
    const end = parseChallengeDate(challenge.end_date);
    if (!start || !end) return 0;
    const now = parseChallengeDate(toChallengeDate(today));
    if (!now) return 0;
    if (now < start) return 0;
    const capped = now > end ? end : now;
    return Math.round((capped.getTime() - start.getTime()) / MS_PER_DAY) + 1;
}

/** Days still to come, including today. 0 once it is over. */
export function daysLeft(
    challenge: Pick<ChallengeRecord, 'start_date' | 'end_date'>,
    today: Date = new Date(),
): number {
    const end = parseChallengeDate(challenge.end_date);
    const now = parseChallengeDate(toChallengeDate(today));
    if (!end || !now) return 0;
    if (now > end) return 0;
    return Math.round((end.getTime() - now.getTime()) / MS_PER_DAY) + 1;
}

export function isOver(
    challenge: Pick<ChallengeRecord, 'start_date' | 'end_date'>,
    today: Date = new Date(),
): boolean {
    return daysLeft(challenge, today) === 0 && dayIndex(challenge, today) > 0;
}

// ─── The pass/fail rule ──────────────────────────────────────────────────────

export interface ChallengeDayInput {
    template: ChallengeTemplate;
    /** daily_cap: the per-day allowance. */
    capAmount?: number | null;
    /** category_freeze: the frozen category. */
    category?: string | null;
    currency: string;
    /** The member's own transactions. Rows outside `day` are ignored. */
    spendRows: ChallengeSpendRow[];
    /** 'YYYY-MM-DD'. */
    day: string;
    /**
     * make_it_last only: percent of the member's own runway still unspent at the
     * end of `day`. Supplied by the caller because it comes from the runway
     * math, not from this day's transactions.
     */
    pctRemaining?: number | null;
}

export interface ChallengeDayVerdict {
    passed: boolean;
    /**
     * What the member spent against this challenge's rule, in `currency`.
     * NEVER send this to another member — it is here so the evaluator can
     * write challenge_days.spent (service-role-only) and so the member's own
     * screen can show their own number.
     */
    spent: number;
}

/**
 * Did this member pass this day?
 *
 * Deliberately generous at the edges: a day with no data passes. Someone who
 * has not linked a bank and has not self-reported should not be marked ❌ by
 * default — an empty day is "nothing recorded", not "you failed". The
 * self-report path (challenge_self_report) is how a no-bank member turns an
 * assumed pass into a claimed one.
 */
export function evaluateChallengeDay(input: ChallengeDayInput): ChallengeDayVerdict {
    const { template, currency, day } = input;
    const dayStart = parseChallengeDate(day);
    if (!dayStart) return { passed: true, spent: 0 };
    const dayEnd = new Date(dayStart.getTime() + MS_PER_DAY);

    if (template === 'make_it_last') {
        // No runway linked yet → nothing to judge, so do not judge. The null
        // check is explicit because Number(null) is 0, which is finite — reading
        // it as "0% left" would mark every runway-less member ❌ in front of the
        // whole group.
        if (input.pctRemaining == null) return { passed: true, spent: 0 };
        const pct = Number(input.pctRemaining);
        if (!Number.isFinite(pct)) return { passed: true, spent: 0 };
        return { passed: pct > 0, spent: 0 };
    }

    let total = 0;
    for (const row of input.spendRows) {
        if (!countsAsChallengeSpend(row, currency)) continue;
        const when = new Date(row.created_at);
        if (Number.isNaN(when.getTime())) continue;
        if (when < dayStart || when >= dayEnd) continue;

        if (template === 'no_spend') {
            if (row.category && NO_SPEND_EXEMPT_CATEGORIES.has(row.category)) continue;
        } else if (template === 'category_freeze') {
            if (!input.category || row.category !== input.category) continue;
        }
        total += Math.abs(Number(row.amount));
    }

    const spent = roundTo2(total);

    if (template === 'daily_cap') {
        const cap = Number(input.capAmount);
        // A cap challenge with no cap cannot fail anyone; the DB constraint
        // makes this unreachable, but the evaluator must never invent a ❌.
        if (!Number.isFinite(cap) || cap <= 0) return { passed: true, spent };
        return { passed: spent <= cap, spent };
    }

    // no_spend + category_freeze: any qualifying spend at all breaks the day.
    return { passed: spent === 0, spent };
}

function roundTo2(n: number): number {
    return Math.round((n + Number.EPSILON) * 100) / 100;
}

// ─── Roster maths ────────────────────────────────────────────────────────────

/** Index day results by `user_id` → `day` → result, for O(1) strip rendering. */
export function indexResults(
    rows: ChallengeDayResult[],
): Map<string, Map<string, ChallengeDayResult>> {
    const out = new Map<string, Map<string, ChallengeDayResult>>();
    for (const row of rows) {
        let byDay = out.get(row.user_id);
        if (!byDay) {
            byDay = new Map();
            out.set(row.user_id, byDay);
        }
        byDay.set(row.day, row);
    }
    return out;
}

/**
 * Consecutive passed days ending at the most recent evaluated day. A day with
 * no row breaks the streak only if it is in the past — a not-yet-evaluated
 * today should not reset the number the group is looking at.
 */
export function memberStreak(
    days: string[],
    byDay: Map<string, ChallengeDayResult> | undefined,
    todayIso: string,
): number {
    if (!byDay) return 0;
    let streak = 0;
    for (let i = days.length - 1; i >= 0; i -= 1) {
        const day = days[i];
        if (day > todayIso) continue;
        const row = byDay.get(day);
        if (!row) {
            if (day === todayIso) continue;
            break;
        }
        if (!row.passed) break;
        streak += 1;
    }
    return streak;
}

/**
 * The group streak: consecutive days where EVERY active member passed. This is
 * the number the challenge screen leads with, because it is the one that makes
 * the group feel like a group.
 */
export function groupStreak(
    days: string[],
    memberIds: string[],
    results: Map<string, Map<string, ChallengeDayResult>>,
    todayIso: string,
): number {
    if (memberIds.length === 0) return 0;
    let streak = 0;
    for (let i = days.length - 1; i >= 0; i -= 1) {
        const day = days[i];
        if (day > todayIso) continue;
        const rows = memberIds.map(id => results.get(id)?.get(day));
        const anyMissing = rows.some(r => !r);
        if (anyMissing) {
            // Today may simply not be evaluated yet — skip, don't reset.
            if (day === todayIso) continue;
            break;
        }
        if (rows.some(r => r && !r.passed)) break;
        streak += 1;
    }
    return streak;
}

export interface ChallengeStanding {
    userId: string;
    passedDays: number;
    /** Days with a recorded result. The denominator for `completionRate`. */
    evaluatedDays: number;
    /** make_it_last only: 0–100. */
    pctRemaining: number | null;
    selfReportedDays: number;
}

/**
 * Standings for the roster + the end-of-challenge podium.
 *
 * make_it_last ranks on % of your OWN money remaining, so someone stretching
 * £40 can beat someone stretching £400. Every other template ranks on days
 * passed. Ties are broken by fewer self-reported days (verified beats claimed),
 * then by user id so the order is stable across renders.
 */
export function standings(
    challenge: Pick<ChallengeRecord, 'template' | 'start_date' | 'end_date'>,
    members: Pick<ChallengeMemberRecord, 'user_id' | 'pct_remaining' | 'status'>[],
    results: Map<string, Map<string, ChallengeDayResult>>,
): ChallengeStanding[] {
    const days = challengeDays(challenge);
    const rows: ChallengeStanding[] = members
        .filter(m => m.status !== 'left')
        .map(m => {
            const byDay = results.get(m.user_id);
            let passedDays = 0;
            let evaluatedDays = 0;
            let selfReportedDays = 0;
            for (const day of days) {
                const row = byDay?.get(day);
                if (!row) continue;
                evaluatedDays += 1;
                if (row.passed) passedDays += 1;
                if (row.self_reported) selfReportedDays += 1;
            }
            const pct = Number(m.pct_remaining);
            return {
                userId: m.user_id,
                passedDays,
                evaluatedDays,
                pctRemaining: Number.isFinite(pct) ? pct : null,
                selfReportedDays,
            };
        });

    const isRunwayRace = challenge.template === 'make_it_last';
    return rows.sort((a, b) => {
        if (isRunwayRace) {
            const diff = (b.pctRemaining ?? -1) - (a.pctRemaining ?? -1);
            if (diff !== 0) return diff;
        }
        if (b.passedDays !== a.passedDays) return b.passedDays - a.passedDays;
        if (a.selfReportedDays !== b.selfReportedDays) return a.selfReportedDays - b.selfReportedDays;
        return a.userId < b.userId ? -1 : a.userId > b.userId ? 1 : 0;
    });
}

/** Share of member-days passed, 0–1. The `completion_rate` analytics prop. */
export function completionRate(rows: ChallengeStanding[]): number {
    const evaluated = rows.reduce((sum, r) => sum + r.evaluatedDays, 0);
    if (evaluated === 0) return 0;
    const passed = rows.reduce((sum, r) => sum + r.passedDays, 0);
    return Math.round((passed / evaluated) * 100) / 100;
}

// ─── System chat messages ────────────────────────────────────────────────────

export interface SystemDayEvent {
    kind: 'pass' | 'fail' | 'all';
    day: number;
    /** Empty for 'all', which is about the whole group. */
    userId: string;
}

/**
 * Parse a system message written by challenge-daily-eval.
 *
 *   '#day|pass|3|<uuid>'  → { kind: 'pass', day: 3, userId: '<uuid>' }
 *   '#day|all|3|'         → { kind: 'all',  day: 3, userId: '' }
 *
 * The evaluator stores a token rather than a sentence so every member reads the
 * banter in THEIR OWN language — a group is not guaranteed to share one.
 * Returns null for anything unrecognised, and the chat screen then renders the
 * raw body, so an unknown token degrades to something harmless instead of a
 * blank bubble.
 */
export function parseSystemDayToken(body: string): SystemDayEvent | null {
    if (!body.startsWith('#day|')) return null;
    const parts = body.split('|');
    const kind = parts[1];
    const day = Number(parts[2]);
    if (kind !== 'pass' && kind !== 'fail' && kind !== 'all') return null;
    if (!Number.isFinite(day) || day <= 0) return null;
    return { kind, day, userId: parts[3] ?? '' };
}

// ─── Free tier ───────────────────────────────────────────────────────────────

/**
 * How many ACTIVE challenges a free user may have created. Joining is never
 * capped — the invited-friend → signup loop is the reason this feature exists,
 * and a cap on joining would strangle it. Mirrored in create_challenge().
 */
export const FREE_ACTIVE_CHALLENGE_LIMIT = 1;

export function canCreateChallenge(opts: { isPro: boolean; activeCreatedCount: number }): boolean {
    return opts.isPro || opts.activeCreatedCount < FREE_ACTIVE_CHALLENGE_LIMIT;
}

// ─── Validation (client-side mirror of the DB constraints) ────────────────────

export interface ChallengeDraft {
    template: ChallengeTemplate;
    name: string;
    capAmount: number | null;
    category: string | null;
    startDate: string;
    endDate: string;
}

/**
 * Returns an i18n key for the first problem, or null when the draft is good.
 * Mirrors the CHECK constraints and create_challenge() guards so the user gets
 * a sentence instead of a Postgres error.
 */
export function validateDraft(draft: ChallengeDraft): StringKey | null {
    if (!draft.name.trim()) return 'challenge_err_name_required';
    if (draft.name.trim().length > 60) return 'challenge_err_name_too_long';
    const start = parseChallengeDate(draft.startDate);
    const end = parseChallengeDate(draft.endDate);
    if (!start || !end) return 'challenge_err_dates_invalid';
    if (end <= start) return 'challenge_err_end_before_start';
    if (Math.round((end.getTime() - start.getTime()) / MS_PER_DAY) > 90) {
        return 'challenge_err_too_long';
    }
    const def = templateDef(draft.template);
    if (def.needsCap && !(Number(draft.capAmount) > 0)) return 'challenge_err_cap_required';
    if (def.needsCategory && !draft.category) return 'challenge_err_category_required';
    if (draft.category && !FREEZABLE_CATEGORIES.includes(draft.category)) {
        return 'challenge_err_category_invalid';
    }
    return null;
}
