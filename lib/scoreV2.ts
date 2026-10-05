// lib/scoreV2.ts
//
// Stash Score v2, CLIENT half (docs/score/stash-score-v2-spec.md).
//
// The server (supabase/functions/analyze-bank-statement/stashScore.ts) counts
// the statement and computes the score; it adds ONE field, `score_v2`, to the
// analyze-bank-statement response. The app only renders it. Nothing in here
// computes, adjusts or second-guesses a number, and nothing here reads the
// profile's income: the statement is the only source of truth.
//
//   parseScoreV2(raw)             defensive: anything malformed, or any other
//                                 version, is null, and the caller falls back
//                                 to the v1 score exactly as before.
//   buildScoreV2View(score, sym)  render-ready rows: pillar label, points / max
//                                 and the evidence lines, the caps first, or,
//                                 for an ineligible result, the one title / body
//                                 / action that replaces the number.
//
// Evidence is a template key plus numbers, never prose, so it translates:
// every sentence goes through a keyed template (translateUiString does exact
// lookup), and the numbers are substituted AFTER translation. Never put a
// `${}` inside a translation key. Money is whole units in bidi isolates, like
// lib/statementScore.ts. Percentages arrive as whole percent (16 = 16%).
//
// The copy describes the money, not the person. An evidence kind this build
// does not know is skipped, never thrown on, so the server can add kinds
// before the app learns to word them.

import { scoreBand, type ScoreBand } from './scoreBands';
import { formatIsolatedAmount } from './currencyBidi';
import { translateUiString } from './i18n/translationStore';

export const SCORE_V2_VERSION = 'stash-score-v2' as const;

export type ScoreV2PillarKey = 'means' | 'buffer' | 'risk' | 'balance';
/** The cap kinds this build words itself. The server may add more: an unknown kind is kept and shown. */
export type ScoreV2CapKind =
    | 'payday_loan'
    | 'gambling'
    | 'overspend'
    | 'overdrawn'
    | 'overdrawn_often'
    | 'low_savings'
    | 'no_excellent_without_saving'
    | 'balance_unknown'
    | 'overdraft_charges';
export type ScoreV2IneligibleReason = 'short_history' | 'no_rows' | 'no_income';

/** A template key + numbers. `kind` is open: the server may add kinds ahead of the app. */
export interface Evidence {
    kind: string;
    amount?: number;
    amount2?: number;
    pct?: number;
    count?: number;
    days?: number;
    totalDays?: number;
    merchant?: string;
    /** YYYY-MM-DD */
    date?: string;
}

export interface ScoreV2Pillar {
    key: ScoreV2PillarKey;
    points: number;
    max: number;
    evidence: Evidence[];
}

export interface ScoreV2Cap {
    /** A ScoreV2CapKind, or a kind newer than this build (kept, never dropped). */
    kind: ScoreV2CapKind | (string & {});
    cap: number;
    evidence: Evidence;
}

export interface ScoreV2Figures {
    incomeMonthly: number;
    spendMonthly: number;
    keptMonthly: number;
    keptPct: number | null;
    savedToPotsMonthly: number;
    wantsMonthly: number;
    wantsPct: number | null;
    gamblingTotal: number;
    bnplTotal: number;
    highCostLoanTotal: number;
    cashTotal: number;
    feesTotal: number;
    returnedPayments: number;
    overdrawnDays: number | null;
    lowestBalance: number | null;
    balanceKnown: boolean;
}

export interface ScoreV2 {
    version: 'stash-score-v2';
    /** false: no number is shown. */
    eligible: boolean;
    ineligibleReason?: ScoreV2IneligibleReason;
    daysCovered: number;
    /** 0-100 integer after caps; null when not eligible. */
    score: number | null;
    uncappedScore: number | null;
    band: ScoreBand | null;
    pillars: ScoreV2Pillar[];
    caps: ScoreV2Cap[];
    figures: ScoreV2Figures;
}

// ── Parser ──────────────────────────────────────────────────────────────────

const PILLAR_ORDER: ScoreV2PillarKey[] = ['means', 'buffer', 'risk', 'balance'];
export const CAP_KINDS: ReadonlySet<string> = new Set<ScoreV2CapKind>([
    'payday_loan',
    'gambling',
    'overspend',
    'overdrawn',
    'overdrawn_often',
    'low_savings',
    'no_excellent_without_saving',
    'balance_unknown',
    'overdraft_charges',
]);
const REASONS: ReadonlySet<string> = new Set(['short_history', 'no_rows', 'no_income']);
const BANDS: ReadonlySet<string> = new Set(['excellent', 'solid', 'mixed', 'rebuild']);

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const numOrNull = (v: unknown): number | null => (isNum(v) ? v : null);
const numOr = (v: unknown, fallback: number): number => (isNum(v) ? v : fallback);

function parseEvidence(raw: unknown): Evidence | null {
    if (!isRecord(raw) || typeof raw.kind !== 'string' || !raw.kind) return null;
    const out: Evidence = { kind: raw.kind };
    for (const k of ['amount', 'amount2', 'pct', 'count', 'days', 'totalDays'] as const) {
        if (isNum(raw[k])) out[k] = raw[k] as number;
    }
    if (typeof raw.merchant === 'string' && raw.merchant.trim()) out.merchant = raw.merchant.trim();
    if (typeof raw.date === 'string' && /^\d{4}-\d{2}-\d{2}/.test(raw.date)) out.date = raw.date.slice(0, 10);
    return out;
}

function parseFigures(raw: unknown): ScoreV2Figures {
    // The client never renders from `figures` (the evidence lines are what
    // justify the number), so a missing block is tolerated rather than
    // treated as a malformed result.
    const f = isRecord(raw) ? raw : {};
    return {
        incomeMonthly: numOr(f.incomeMonthly, 0),
        spendMonthly: numOr(f.spendMonthly, 0),
        keptMonthly: numOr(f.keptMonthly, 0),
        keptPct: numOrNull(f.keptPct),
        savedToPotsMonthly: numOr(f.savedToPotsMonthly, 0),
        wantsMonthly: numOr(f.wantsMonthly, 0),
        wantsPct: numOrNull(f.wantsPct),
        gamblingTotal: numOr(f.gamblingTotal, 0),
        bnplTotal: numOr(f.bnplTotal, 0),
        highCostLoanTotal: numOr(f.highCostLoanTotal, 0),
        cashTotal: numOr(f.cashTotal, 0),
        feesTotal: numOr(f.feesTotal, 0),
        returnedPayments: numOr(f.returnedPayments, 0),
        overdrawnDays: numOrNull(f.overdrawnDays),
        lowestBalance: numOrNull(f.lowestBalance),
        balanceKnown: f.balanceKnown === true,
    };
}

/**
 * `response.score_v2` -> ScoreV2, or null for anything that is not a usable v2
 * result (absent, another version, wrong shape). null means "show v1 as before".
 */
export function parseScoreV2(raw: unknown): ScoreV2 | null {
    if (!isRecord(raw) || raw.version !== SCORE_V2_VERSION || typeof raw.eligible !== 'boolean') return null;
    const eligible = raw.eligible;

    const seen = new Set<ScoreV2PillarKey>();
    const pillars: ScoreV2Pillar[] = [];
    if (Array.isArray(raw.pillars)) {
        for (const p of raw.pillars) {
            if (!isRecord(p) || !PILLAR_ORDER.includes(p.key as ScoreV2PillarKey)) continue;
            const key = p.key as ScoreV2PillarKey;
            if (seen.has(key) || !isNum(p.points) || !isNum(p.max) || p.max <= 0) continue;
            seen.add(key);
            pillars.push({
                key,
                max: p.max,
                points: Math.min(p.max, Math.max(0, Math.round(p.points))),
                evidence: (Array.isArray(p.evidence) ? p.evidence : [])
                    .map(parseEvidence)
                    .filter((e): e is Evidence => e !== null),
            });
        }
    }
    pillars.sort((a, b) => PILLAR_ORDER.indexOf(a.key) - PILLAR_ORDER.indexOf(b.key));

    const caps: ScoreV2Cap[] = [];
    if (Array.isArray(raw.caps)) {
        for (const c of raw.caps) {
            // An unknown kind is KEPT: a future server cap must still explain itself.
            if (!isRecord(c) || typeof c.kind !== 'string' || !c.kind || !isNum(c.cap)) continue;
            const evidence = parseEvidence(c.evidence);
            if (evidence) caps.push({ kind: c.kind, cap: c.cap, evidence });
        }
    }

    let score: number | null = null;
    let band: ScoreBand | null = null;
    if (eligible) {
        // An eligible result without a number or without any pillar has
        // nothing to justify it: not usable.
        if (!isNum(raw.score) || pillars.length === 0) return null;
        score = Math.min(100, Math.max(0, Math.round(raw.score)));
        // Same thresholds as lib/scoreBands; derived from the number so the
        // word can never disagree with the ring even if the band is odd.
        band = BANDS.has(String(raw.band)) ? (raw.band as ScoreBand) : scoreBand(score);
        if (band !== scoreBand(score)) band = scoreBand(score);
    }

    return {
        version: SCORE_V2_VERSION,
        eligible,
        ineligibleReason: REASONS.has(String(raw.ineligibleReason))
            ? (raw.ineligibleReason as ScoreV2IneligibleReason)
            : undefined,
        daysCovered: Math.max(0, numOr(raw.daysCovered, 0)),
        score,
        uncappedScore: eligible && isNum(raw.uncappedScore) ? Math.round(raw.uncappedScore) : null,
        band,
        pillars,
        caps,
        figures: parseFigures(raw.figures),
    };
}

// ── View builder ────────────────────────────────────────────────────────────

export interface ScoreV2PillarView {
    key: ScoreV2PillarKey;
    label: string;
    points: number;
    max: number;
    /** Evidence sentences, most important first. */
    lines: string[];
}

export interface ScoreV2IneligibleView {
    title: string;
    body: string;
    /** The one action: restart the picker. */
    actionLabel: string;
}

export interface ScoreV2View {
    eligible: boolean;
    score: number | null;
    band: ScoreBand | null;
    /** "Based on 31 days of statement"; null when the span is unknown. */
    confidence: string | null;
    /** "Why it can't go higher", present only when a cap fired. */
    capsTitle: string | null;
    /**
     * One sentence per cap shown, ahead of the pillars: the evidence AND why it
     * limits the score ("Overdrawn on 19 of 31 days, more than half the time
     * caps the score at 44"). The lowest cap first, at most MAX_CAP_LINES.
     */
    capLines: string[];
    /**
     * The plain evidence sentence behind each cap shown, so a pillar row that
     * says the same thing is not repeated under its bar.
     */
    capEvidenceLines: string[];
    pillars: ScoreV2PillarView[];
    /** Set instead of a number when the result is not eligible. */
    ineligible: ScoreV2IneligibleView | null;
}

const PILLAR_LABELS: Record<ScoreV2PillarKey, string> = {
    means: 'Living within your means',
    buffer: 'Buffer & bills',
    risk: 'Risky money',
    balance: 'Spending balance',
};

/** Translate the template, THEN substitute: the key never contains a value. */
function tpl(template: string, tokens: Record<string, string | number>): string {
    let out = translateUiString(template);
    for (const [k, v] of Object.entries(tokens)) out = out.split(`{${k}}`).join(String(v));
    return out;
}

function money(symbol: string, n: number): string {
    const whole = Math.round(Math.abs(n));
    const text = formatIsolatedAmount(symbol, whole.toLocaleString());
    // LRM keeps the sign on the left of an isolated amount in RTL text.
    return n < 0 && whole > 0 ? `\u200E-${text}` : text;
}

const pctText = (n: number) => `${Math.round(n)}`;

/** "12 Sep" in the device's language, as one atomic bidi run. */
function defaultFormatDate(iso: string): string {
    const d = new Date(`${iso}T00:00:00`);
    if (Number.isNaN(d.getTime())) return iso;
    return `\u2068${d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}\u2069`;
}

export interface ScoreV2ViewOptions {
    /** Injectable so tests do not depend on the machine's locale. */
    formatDate?: (iso: string) => string;
}

/**
 * One evidence record -> one sentence, or null when the kind is unknown or the
 * numbers it needs are missing (a line we cannot word truthfully is left out,
 * never shown with a hole in it).
 */
export function evidenceLine(
    ev: Evidence,
    currencySymbol: string,
    opts: ScoreV2ViewOptions = {},
): string | null {
    const formatDate = opts.formatDate ?? defaultFormatDate;
    const m = (n: number) => money(currencySymbol, n);

    switch (ev.kind) {
        case 'kept_of_income':
            if (!isNum(ev.amount) || !isNum(ev.amount2) || !isNum(ev.pct)) return null;
            return tpl('Kept {amount} of {amount2} coming in ({pct}%) · target 20%', {
                amount: m(ev.amount),
                amount2: m(ev.amount2),
                pct: pctText(ev.pct),
            });
        case 'spent_vs_income':
            if (!isNum(ev.amount) || !isNum(ev.amount2)) return null;
            return tpl('Spent {amount} against {amount2} coming in', { amount: m(ev.amount), amount2: m(ev.amount2) });
        case 'overdrawn_days':
            if (!isNum(ev.days) || !isNum(ev.totalDays)) return null;
            return tpl('Overdrawn on {days} of {totalDays} days', { days: Math.round(ev.days), totalDays: Math.round(ev.totalDays) });
        case 'lowest_balance':
            if (!isNum(ev.amount)) return null;
            return tpl('Lowest balance {amount}', { amount: m(ev.amount) });
        case 'fees':
            if (!isNum(ev.count) || !isNum(ev.amount)) return null;
            return ev.count === 1
                ? tpl('1 bank fee · {amount}', { amount: m(ev.amount) })
                : tpl('{count} bank fees · {amount}', { count: Math.round(ev.count), amount: m(ev.amount) });
        case 'returned_payments':
            if (!isNum(ev.count)) return null;
            return ev.count === 1
                ? translateUiString('1 payment bounced')
                : tpl('{count} payments bounced', { count: Math.round(ev.count) });
        case 'gambling_spend':
            if (!isNum(ev.amount)) return null;
            if (isNum(ev.pct) && ev.merchant) {
                return tpl('{amount} on gambling ({merchant} biggest) · {pct}% of income', {
                    amount: m(ev.amount),
                    merchant: ev.merchant,
                    pct: pctText(ev.pct),
                });
            }
            if (isNum(ev.pct)) {
                return tpl('{amount} on gambling · {pct}% of income', { amount: m(ev.amount), pct: pctText(ev.pct) });
            }
            return tpl('{amount} on gambling', { amount: m(ev.amount) });
        case 'payday_loan': {
            const date = ev.date ? formatDate(ev.date) : null;
            if (ev.merchant && date) return tpl('High-cost loan from {merchant} on {date}', { merchant: ev.merchant, date });
            if (ev.merchant) return tpl('High-cost loan from {merchant}', { merchant: ev.merchant });
            if (date) return tpl('High-cost loan on {date}', { date });
            return translateUiString('High-cost loan');
        }
        case 'bnpl_spend':
            if (!isNum(ev.amount)) return null;
            return isNum(ev.pct)
                ? tpl('{amount} in buy-now-pay-later repayments · {pct}% of income', { amount: m(ev.amount), pct: pctText(ev.pct) })
                : tpl('{amount} in buy-now-pay-later repayments', { amount: m(ev.amount) });
        case 'wants_share':
            if (!isNum(ev.pct)) return null;
            return tpl('Wants are {pct}% of income · guideline 30%', { pct: pctText(ev.pct) });
        case 'duplicate_subs':
            if (!isNum(ev.count)) return null;
            return ev.count === 1
                ? translateUiString('1 duplicate subscription')
                : tpl('{count} duplicate subscriptions', { count: Math.round(ev.count) });
        case 'balance_unknown':
            return translateUiString("Balance not printed on this statement, so overdraft days weren't checked");
        case 'no_red_flags':
            return translateUiString('No gambling, payday loans or buy-now-pay-later');
        default:
            return null;
    }
}

function ineligibleView(reason: ScoreV2IneligibleReason | undefined): ScoreV2IneligibleView {
    const actionLabel = translateUiString('Upload another statement');
    switch (reason) {
        case 'short_history':
            return {
                title: translateUiString('Upload at least one full month'),
                body: translateUiString('We need 28+ days of statement to give a fair score.'),
                actionLabel,
            };
        case 'no_income':
            return {
                title: translateUiString("We couldn't see your income"),
                body: translateUiString('Upload the account your pay goes into.'),
                actionLabel,
            };
        case 'no_rows':
        default:
            return {
                title: translateUiString("We couldn't read this statement clearly"),
                body: translateUiString('Try the PDF from your banking app.'),
                actionLabel,
            };
    }
}

/** The score is limited by the lowest cap, so one more is the most the card shows. */
export const MAX_CAP_LINES = 2;

/**
 * One cap -> one sentence: what the statement shows and why that limits the
 * score. Known kinds have their own wording; any other kind (including one
 * newer than this build) is its evidence sentence plus "this caps the score
 * at N", and with no usable evidence at all, just the limit.
 */
export function capLine(cap: ScoreV2Cap, currencySymbol: string, opts: ScoreV2ViewOptions = {}): string {
    const ev = cap.evidence;
    const limit = `${Math.round(cap.cap)}`;
    const m = (n: number) => money(currencySymbol, n);

    switch (cap.kind) {
        case 'low_savings':
            if (isNum(ev.pct)) {
                return tpl("You kept {pct}% of your income — under 5% can't score above {cap}", { pct: pctText(ev.pct), cap: limit });
            }
            break;
        case 'no_excellent_without_saving':
            if (isNum(ev.pct)) {
                return tpl('You kept {pct}% of your income — Excellent needs at least 10%', { pct: pctText(ev.pct) });
            }
            break;
        case 'overdrawn':
            if (isNum(ev.days) && isNum(ev.totalDays)) {
                return tpl('Overdrawn on {days} of {totalDays} days — more than half the time caps the score at {cap}', {
                    days: Math.round(ev.days),
                    totalDays: Math.round(ev.totalDays),
                    cap: limit,
                });
            }
            break;
        case 'overdrawn_often':
            if (isNum(ev.days) && isNum(ev.totalDays)) {
                return tpl('Overdrawn on {days} of {totalDays} days — more than a quarter of the time caps the score at {cap}', {
                    days: Math.round(ev.days),
                    totalDays: Math.round(ev.totalDays),
                    cap: limit,
                });
            }
            break;
        case 'balance_unknown':
            return translateUiString(
                "Your statement doesn't show your balance, so we can't check for overdraft — Excellent needs a statement that shows it",
            );
        case 'overdraft_charges':
            if (isNum(ev.count) && isNum(ev.amount)) {
                return ev.count === 1
                    ? tpl('1 overdraft charge ({amount}) — using your overdraft caps the score at {cap}', { amount: m(ev.amount), cap: limit })
                    : tpl('{count} overdraft charges ({amount}) — using your overdraft caps the score at {cap}', {
                          count: Math.round(ev.count),
                          amount: m(ev.amount),
                          cap: limit,
                      });
            }
            break;
        case 'overspend':
            if (isNum(ev.amount) && isNum(ev.amount2)) {
                return tpl('Spent {amount} against {amount2} coming in — spending more than you earn caps the score at {cap}', {
                    amount: m(ev.amount),
                    amount2: m(ev.amount2),
                    cap: limit,
                });
            }
            break;
        default:
            break;
    }

    // gambling, payday_loan, a kind from a newer server, or a known kind whose
    // numbers did not arrive: the evidence sentence, then the limit as its own
    // templated sentence.
    const evidence = evidenceLine(ev, currencySymbol, opts);
    if (evidence) return `${evidence} — ${tpl('this caps the score at {cap}', { cap: limit })}`;
    return tpl("The score can't go above {cap}", { cap: limit });
}

const lines = (evidence: Evidence[], symbol: string, opts: ScoreV2ViewOptions): string[] =>
    evidence.map((e) => evidenceLine(e, symbol, opts)).filter((l): l is string => !!l);

export function buildScoreV2View(
    score: ScoreV2,
    currencySymbol: string,
    opts: ScoreV2ViewOptions = {},
): ScoreV2View {
    if (!score.eligible || score.score == null) {
        return {
            eligible: false,
            score: null,
            band: null,
            confidence: null,
            capsTitle: null,
            capLines: [],
            capEvidenceLines: [],
            pillars: [],
            ineligible: ineligibleView(score.ineligibleReason),
        };
    }

    // The server sends the lowest cap first; sort anyway (stable) because the
    // score is limited by the lowest, and show it plus at most one more.
    const shownCaps = score.caps
        .map((c, i) => ({ c, i }))
        .sort((a, b) => a.c.cap - b.c.cap || a.i - b.i)
        .map(({ c }) => c)
        .slice(0, MAX_CAP_LINES);
    const capLines = shownCaps.map((c) => capLine(c, currencySymbol, opts));
    const capEvidenceLines = lines(shownCaps.map((c) => c.evidence), currencySymbol, opts);
    const days = Math.round(score.daysCovered);
    return {
        eligible: true,
        score: score.score,
        band: score.band ?? scoreBand(score.score),
        confidence: days > 0 ? tpl('Based on {n} days of statement', { n: days }) : null,
        capsTitle: capLines.length > 0 ? translateUiString("Why it can't go higher") : null,
        capLines,
        capEvidenceLines,
        pillars: score.pillars.map((p) => ({
            key: p.key,
            label: translateUiString(PILLAR_LABELS[p.key]),
            points: p.points,
            max: p.max,
            lines: lines(p.evidence, currencySymbol, opts),
        })),
        ineligible: null,
    };
}
