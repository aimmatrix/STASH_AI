// supabase/functions/analyze-bank-statement/stashScore.ts
//
// Stash Score v2, SERVER half (docs/score/stash-score-v2-spec.md).
//
// The same verified statement rows always give the same score: this module is
// pure maths over rows. The model never contributes a number to it. It is
// dependency-free (no remote imports, no runtime globals, no clock) so jest can
// import it like rowMath.ts, and so a weight can be tuned with an edge deploy
// and no app update.
//
//   computeScoreV2(input)  ->  ScoreV2 (the contract the client parses in lib/scoreV2.ts)
//   noRowsScore()          ->  the ineligible 'no_rows' result for any path that
//                              has no verified rows (a model-estimate fallback)
//   is*/classify helpers   ->  deterministic merchant classifiers, on word
//                              boundaries, independent of the model's category.
//                              They prefer MISSING a rare edge case to a false
//                              accusation: this score is shown on camera.
//
// Conventions: a row's amount is SIGNED (money out negative). All monthly
// figures are total / (daysCovered / 30.4), never calendar months. Percentages
// in the output are WHOLE percent (16 = 16%), the same as the client expects.

// ── Contract ───────────────────────────────────────────────────────────────

export type ScoreBand = 'excellent' | 'solid' | 'mixed' | 'rebuild';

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
    key: 'means' | 'buffer' | 'risk' | 'balance';
    points: number;
    max: number;
    evidence: Evidence[];
}

export interface ScoreV2Cap {
    kind: 'payday_loan' | 'gambling' | 'overspend' | 'overdrawn' | 'overdrawn_often' | 'low_savings' | 'no_excellent_without_saving' | 'balance_unknown' | 'overdraft_charges';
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
    /** Credit card repayments (a transfer to the card or not): spend, informational here. */
    cardRepaymentsTotal: number;
    feesTotal: number;
    returnedPayments: number;
    overdrawnDays: number | null;
    lowestBalance: number | null;
    balanceKnown: boolean;
}

export interface ScoreV2 {
    version: 'stash-score-v2';
    eligible: boolean;
    ineligibleReason?: 'short_history' | 'no_rows' | 'no_income';
    daysCovered: number;
    score: number | null;
    uncappedScore: number | null;
    band: ScoreBand | null;
    pillars: ScoreV2Pillar[];
    caps: ScoreV2Cap[];
    figures: ScoreV2Figures;
}

// ── Input ──────────────────────────────────────────────────────────────────

/** One statement line. Amount is signed: money out negative, money in positive. */
export interface ScoreRow {
    /** A LOCAL date (the pipeline builds them at noon); null when the row had none. */
    date: Date | null;
    /** Cleaned display name. */
    merchant: string;
    amount: number;
    /** Category the pipeline gave it (CSV rules or the model's extraction). */
    category: string;
    /** The uncleaned description when we have it (CSV): cleanMerchant strips "direct debit", "dd" and every 2+ digit run. */
    raw?: string;
    /** A move between the person's own accounts / pots: neither income nor spend. */
    transfer?: boolean;
}

export interface ScoreInput {
    /** Verified statement rows. Order does not matter (the balance walk is by end of day). */
    rows: ScoreRow[];
    /**
     * False when the figures fell back to a model estimate (the rows are
     * unreadable, partial or unverified): the result is ineligible 'no_rows'.
     */
    rowsUsable?: boolean;
    /**
     * The statement's own balance BEFORE the first row, and whether the rows
     * were proven to add up to it (a PDF balance check or a CSV running-balance
     * column that reconciled). Anything else leaves the balance unknown.
     */
    openingBalance?: number | null;
    balanceVerified?: boolean;
    /**
     * Per-file balance walks for a multi-file upload: each VERIFIED file's own
     * opening balance and its own rows (transfers included, not deduped). Each is
     * walked separately and the overdrawn days are unioned. Files whose balance
     * did not verify are simply absent (their days are unknown). Takes precedence
     * over openingBalance / balanceVerified.
     */
    balanceSegments?: ReadonlyArray<{ opening: number; rows: ReadonlyArray<ScoreRow> }>;
    /**
     * The statement's PRINTED period, when the extraction read one. Used for daysCovered
     * (and so the 28-day gate and the monthly maths) only when it is valid, contains every
     * dated row and spans at most 400 days; otherwise ignored.
     */
    period?: { from: Date; to: Date } | null;
    /** Detected subscriptions; each with duplicate_count >= 2 is one duplicate group. */
    subscriptions?: ReadonlyArray<{ duplicate_count?: number | null }>;
}

// ── Tunables (spec values; every point is explainable) ─────────────────────

export const MIN_DAYS = 28;
/** Rows alone: a statement whose rows span whole calendar months is eligible from this many days. */
export const MIN_ROW_SPAN_WHOLE_MONTHS = 25;
export const MAX_PRINTED_PERIOD_DAYS = 400;
export const DAYS_PER_MONTH = 30.4;
/** A student-finance credit is spread over roughly one term (~4 months). */
export const STUDENT_TERM_DAYS = 121.7;

export const MAX_MEANS = 35;
export const MAX_BUFFER = 25;
export const MAX_RISK = 20;
export const MAX_BALANCE = 20;

/** [keptPct as a fraction, points]; linear between, clamped at the ends. */
export const MEANS_CURVE: ReadonlyArray<readonly [number, number]> = [
    [-0.15, 0],
    [0, 12],
    [0.10, 25],
    [0.20, 35],
];
export const BUFFER_OVERDRAWN_WEIGHT = 0.6;
export const BUFFER_LOWEST_WEIGHT = 0.4;
/** The lowest balance counts as fully safe at this share of a month's spending. */
export const BUFFER_LOWEST_SAFE_SHARE = 0.25;
export const BUFFER_FEE_PENALTY = 0.15;
export const BUFFER_RETURNED_PENALTY = 0.25;
export const RISK_SHARE_ZERO = 0.10;
export const WANTS_FULL_PCT = 0.30;
export const WANTS_ZERO_PCT = 0.60;
export const DUPLICATE_SUB_PENALTY = 3;

export const CAP_HIGH_COST_LOAN = 44;
export const CAP_GAMBLING = 44;
export const CAP_GAMBLING_SHARE = 0.10;
export const CAP_OVERSPEND = 54;
export const CAP_OVERSPEND_RATIO = 1.10;
/** Overdrawn on more than half the days. */
export const CAP_OVERDRAWN = 44;
export const CAP_OVERDRAWN_SHARE = 0.5;
/** Overdrawn on more than a quarter (and at most half) of the days. */
export const CAP_OVERDRAWN_OFTEN = 54;
export const CAP_OVERDRAWN_OFTEN_SHARE = 0.25;
/** Keeping under 5% of income can't be Solid; under 10% can't be Excellent. */
export const CAP_LOW_SAVINGS = 64;
export const CAP_LOW_SAVINGS_KEPT = 0.05;
export const CAP_NO_EXCELLENT = 79;
/** No verified balance on the statement: Excellent needs a statement that shows your balance. */
export const CAP_BALANCE_UNKNOWN = 79;
/** No verified balance, but the rows show overdraft interest or fees. */
export const CAP_OVERDRAFT_CHARGES = 54;
/** Unknown balance: neutral buffer = 0.6 x 0.5 (overdraft part) + 0.4 x 0.75 (lowest-balance part) = 0.6. */
export const BUFFER_UNKNOWN_OVERDRAWN_TERM = 0.5;
export const BUFFER_UNKNOWN_LOWEST_TERM = 0.75;
/** When verified balances cover less than this share of the statement's days, Excellent is capped. */
export const BALANCE_COVERAGE_MIN = 0.8;
/** A recurring payer's credits must be within +/-25% of their median. */
export const RECURRING_AMOUNT_TOLERANCE = 0.25;
/** A credit with a company marker counts as earnings from this amount. */
export const COMPANY_CREDIT_MIN = 200;
export const CAP_NO_EXCELLENT_KEPT = 0.10;

export const BAND_EXCELLENT = 80;
export const BAND_SOLID = 65;
export const BAND_MIXED = 45;

// ── Merchant classifiers ───────────────────────────────────────────────────
//
// Run on the lower-cased description with word boundaries. Where a brand name
// is also a common word (coral, sunny, satsuma, grosvenor, gala, mecca) the
// pattern needs a second signal or the whole name to be that brand: a false
// accusation on camera is far worse than a missed edge case.

const GAMBLING_RE = new RegExp(
    [
        'bet\\s?365',
        'paddy\\s?power',
        'sky\\s?bet',
        'sky\\s?vegas',
        'sky\\s?casino',
        'william\\s?hill',
        'ladbrokes',
        // Ambiguous brand words (coral, mecca, gala, grosvenor, star sports) are NEVER enough
        // alone: they need a betting token or the brand's own domain.
        '\\bcoral\\s?(?:\\.co\\.uk|\\.com|racing|bookmakers?|betting|sportsbook|online|bets?|casino|bingo|gaming|interactive)(?![a-z])',
        'gala\\s?coral',
        'betfair',
        'betfred',
        'betway',
        // The CSV cleaner strips a bare "888", so only the branded forms are reliable.
        '\\b888\\s?(?:casino|sports?|poker|bingo|ladies)\\b',
        '\\bunibet',
        '\\bgrosvenor\\s(?:casinos?|g\\s?casino|sport|poker)\\b',
        '\\bpoker\\s?stars?\\b',
        '\\btombola\\b',
        '\\bfoxy\\s?bingo\\b',
        '\\bgala\\s(?:bingo|casino|spins|bet)\\b',
        '\\bmecca\\s?(?:bingo|bets?|casino|gaming|\\.com|\\.co\\.uk)(?![a-z])',
        '\\bfan\\s?duel\\b',
        '\\bdraft\\s?kings\\b',
        '\\bboyle\\s?sports\\b',
        '\\bbet\\s?victor\\b',
        '\\bvirgin\\s?bet\\b',
        '\\bstarsports\\b',
        '\\bstar\\s?sports\\s?(?:bets?|betting|bookmakers?|casino|\\.com|\\.co\\.uk)(?![a-z])',
        '\\bcasinos?\\b(?!\\s*(?:restaurant|cafe|café|pizz|bar\\b|grill|kitchen|hotel|royale))',
        // A bare "Lotto" is also a sportswear brand and "Camelot" a theme park: only the unambiguous forms.
        '\\bnational\\s?lott(?:ery|o)\\b',
        '\\blottoland\\b',
        '\\beuro\\s?millions\\b',
        '\\bbookmakers?\\b',
        '\\bbetting\\b',
        '\\bgambling\\b',
    ].join('|'),
    'i',
);

const BNPL_RE = new RegExp(
    [
        '\\bklarna',
        '\\bclear\\s?pay\\b',
        '\\blaybuy\\b',
        '\\bzilch\\b',
        '\\bafter\\s?pay\\b',
        '\\baffirm\\b',
        '\\bpaypal\\s?(?:\\*\\s?)?pay\\s?in\\s?(?:3|three)\\b',
        '\\bpaypal\\s?(?:\\*\\s?)?credit\\b',
        '\\bmonzo\\s?flex\\b',
        '\\bvery\\s?pay\\b',
    ].join('|'),
    'i',
);

// High-cost / payday lenders. Generic-word names need a loan token or to be the
// whole name ("Sunny Cafe", "Satsuma Tree Nursery", "Peachy Keen Nails" are not lenders).
const HIGH_COST_RE = new RegExp(
    [
        '\\blending\\s?stream\\b',
        '\\bcash\\s?floa?t\\b',
        '\\bmr\\.?\\s?lender\\b',
        '\\bquick\\s?quid\\b',
        '\\bwonga\\b',
        // Generic-word lenders need a loan / credit / finance token or their own domain: never bare "Sunny".
        '\\b(?:sunny|satsuma|peachy)\\s?(?:loans?|credit|finance|financial|\\.co\\.uk|\\.com)(?![a-z])',
        '\\bdrafty\\b',
        '\\bfernovo\\b',
        '\\bpolar\\s?credit\\b',
        '\\bmorses\\s?club\\b',
        '\\bprovident\\s?(?:personal|financial|credit|loans?|finance)\\b',
        '\\b118\\s?118\\s?money\\b',
        '\\bloans\\s?2\\s?go\\b',
        '\\bsalad\\s?money\\b',
        '\\blikely\\s?loans?\\b',
        '\\bcredit\\s?spring\\b',
        '\\bmoney\\s?boat\\b',
        '\\bswift\\s?money\\b(?!\\s*transfer)',
        '\\bpayday\\s?(?:loans?|uk|express)\\b',
    ].join('|'),
    'i',
);

const BANK_FEE_RE = new RegExp(
    [
        '\\b(?:un)?arranged\\s?overdraft\\b',
        '\\boverdraft\\s?(?:interest|fees?|charges?|usage)\\b',
        '\\b(?:overdraft|od)\\s?(?:interest|fee|charge)\\b',
        '\\b(?:unpaid|returned|paid|referral)\\s?item\\s?(?:fee|charge)\\b',
        '\\bunpaid\\s?(?:item|cheque|dd|direct\\s?debit)\\s?(?:fee|charge)\\b',
        '\\blate\\s?payment\\s?(?:fee|charge)\\b',
        '\\b(?:monthly\\s|annual\\s)?account\\s?fee\\b',
        '\\bmaintenance\\s?fee\\b',
    ].join('|'),
    'i',
);

const RETURNED_RE = new RegExp(
    [
        '\\b(?:returned|unpaid|rejected|bounced)\\s?(?:direct\\s?debit|dd|standing\\s?order|so\\b|payment|item|cheque)',
        '\\brefer\\s?to\\s?payer\\b',
        '\\bunpaid\\s?dd\\b',
        '\\bdd\\s?(?:returned|unpaid|rejected)\\b',
        '\\bdirect\\s?debit\\s?(?:returned|unpaid|rejected|failed)\\b',
        '\\bstanding\\s?order\\s?(?:returned|unpaid|rejected|failed)\\b',
    ].join('|'),
    'i',
);

const CASH_RE = /\batm\b|\bcash\s?(?:withdrawal|machine|point|wdl)\b|\bcashpoint\b|\bcash\s?advance\b/i;
// LINK is only meaningful in capitals ("LINK ATM"); "Link Hotel" must not match.
const CASH_LINK_RE = /\bLINK\b/;

// Credits that are earnings. Deliberately NOT a bare "pay": "PayPal refund" is not salary.
const INCOME_RE = new RegExp(
    [
        '\\bsalary\\b',
        '\\bpayroll\\b',
        '\\bwages?\\b',
        '\\bhmrc\\b',
        '\\bdwp\\b',
        '\\buniversal\\s?credit\\b',
        '\\bchild\\s?benefit\\b',
        '\\btax\\s?credits?\\b',
        '\\b(?:state\\s)?pension\\b(?!\\s*contribution)',
        '\\bbenefits?\\b(?!\\s*cosmetics)',
        '\\bbursary\\b',
        '\\bincome\\b',
    ].join('|'),
    'i',
);

const STUDENT_FINANCE_RE = /\bstudent\s?(?:finance|loans?\s?company)\b|\bslc\b|\bsfe\b|\bmaintenance\s?loan\b/i;

const REFUND_RE = /\b(?:refund(?:ed)?|reversal|reversed|cash\s?back|cashback|chargeback|reimburs\w*|rebate|credit\s?adjustment|returns|returned\s+(?:purchase|item|goods|order))\b/i;

// Own-account moves need an own-account signal. A bare "transfer to J Smith" is
// rent or a friend: real spend. A missed transfer costs a point or two; a false
// transfer would hide spending, so the error is made on the honest side.
// Unambiguous own-account signals: nobody names a shop "round up" or "own account".
const OWN_TRANSFER_STRONG_RE = new RegExp(
    [
        '\\b(?:to|from)\\s+(?:my\\s+|your\\s+)?(?:\\w+\\s+){0,2}(?:savings?|isa)\\b',
        '\\b(?:savings?|saver|isa)\\s+(?:pot|space|vault|jar|account|transfer)\\b',
        '\\b(?:monzo|starling|revolut)\\s+(?:pots?|spaces?|vaults?|jars?)\\b',
        '\\bpot\\s?(?:transfer|deposit|withdrawal)\\b',
        '\\bvault\\s?(?:transfer|deposit|withdrawal)\\b',
        '\\b(?:starling\\s)?space\\s?(?:transfer|deposit|withdrawal)\\b',
        '^pots?\\s?:',
        '\\bround[-\\s]?ups?\\b',
        '\\bown\\s?account\\b',
        '\\bbetween\\s?(?:my\\s)?accounts?\\b',
        '\\binternal\\s?transfer\\b',
        '\\bisa\\b',
        '\\bflexible\\s?saver\\b',
        '\\binvestment\\s?account\\b',
    ].join('|'),
    'i',
);
// Words that are also ordinary merchant names ("The Vault Bar", "Space NK", "Pot Noodle",
// "Saver Store"): they need transfer context. Either a transfer word / type column
// (TRANSFER, TFR, "Pot transfer") anywhere, or "to / from [my] [name] <word>" ENDING the
// description. A card-purchase marker on the line always means a purchase.
const AMBIGUOUS_WORD = '(?:savers?|pots?|spaces?|vaults?|jars?)';
const OWN_TRANSFER_WEAK_END_RE = new RegExp(`\\b(?:to|from)\\s+(?:my\\s+|your\\s+)?(?:\\w+\\s+){0,2}${AMBIGUOUS_WORD}\\s*$`, 'i');
const AMBIGUOUS_WORD_RE = new RegExp(`\\b${AMBIGUOUS_WORD}\\b`, 'i');
const TRANSFER_CONTEXT_RE = /\b(?:transfer|tfr)\b/i;
const CARD_PURCHASE_RE = /\b(?:card\s?(?:payment|purchase)|pos|visa\s?purchase|contactless|debit\s?card)\b/i;

/** A transfer OUT whose destination is savings / a pot / an ISA / investments. */
const SAVINGS_DESTINATION_RE = new RegExp(
    [
        '\\bsavings?\\b', '\\bsavers?\\b', '\\bpots?\\b', '\\bspaces?\\b', '\\bvaults?\\b', '\\bjars?\\b', '\\bisa\\b',
        '\\binvest', '\\bpension\\b', '\\btrading\\s?212\\b', '\\bvanguard\\b', '\\bfreetrade\\b', '\\bnutmeg\\b',
        '\\bmoneybox\\b', '\\bhargreaves\\b', '\\bround[-\\s]?ups?\\b', '\\bgoals?\\b', '\\brainy\\s?day\\b',
        '\\bemergency\\b', '\\bholiday\\b', '\\bfund\\b', '\\bns&i\\b|\\bpremium\\s?bonds?\\b',
    ].join('|'),
    'i',
);

/** The uncleaned description when we have it (CSV), else the display name (PDF / screenshot). */
const text = (row: { merchant?: string; raw?: string }): string => (row.raw && row.raw.trim() ? row.raw : row.merchant ?? '').trim();

export const isGambling = (s: string): boolean => GAMBLING_RE.test(s);
export const isBnpl = (s: string): boolean => BNPL_RE.test(s);
export const isHighCostLender = (s: string): boolean => HIGH_COST_RE.test(s);
export const isBankFee = (s: string): boolean => BANK_FEE_RE.test(s);
export const isReturnedPayment = (s: string): boolean => RETURNED_RE.test(s);
export const isCashWithdrawal = (s: string): boolean => CASH_RE.test(s) || CASH_LINK_RE.test(s);
export const isIncomeText = (s: string): boolean => INCOME_RE.test(s);
export const isStudentFinance = (s: string): boolean => STUDENT_FINANCE_RE.test(s);
export const isRefundText = (s: string): boolean => REFUND_RE.test(s);
// A credit card repayment is SPEND: the card's purchases only ever reach this account as
// the repayment, whether the bank or the extraction model calls it a transfer or not.
// "card payment" alone is deliberately absent: every debit-card line on a CSV says it.
const CARD_REPAYMENT_RE = new RegExp(
    [
        '\\b(?:amex|american\\s?express|barclaycard|mbna|capital\\s?one|vanquis)\\b',
        '\\b(?:aqua|marbles|fluid|zopa)\\s?(?:credit\\s?)?card\\b',
        '\\bcredit\\s?card\\b',
        '\\bpartnership\\s?card\\b',
        '\\bcard\\s?repayments?\\b',
        '\\bcc\\s?(?:payment|repayment)\\b',
    ].join('|'),
    'i',
);
export const isCardRepayment = (s: string): boolean => CARD_REPAYMENT_RE.test(s);
export const isSavingsDestination = (s: string): boolean => SAVINGS_DESTINATION_RE.test(s);
const OVERDRAFT_CHARGE_RE = /\boverdraft\b|\bod\s?(?:interest|fee|charge)/i;
/** An overdraft interest / fee row (a bank fee whose text says overdraft). */
export const isOverdraftCharge = (s: string): boolean => isBankFee(s) && OVERDRAFT_CHARGE_RE.test(s);
// Employer-style payer markers: "ACME LTD", "BGC" / bank giro credit (the UK payroll rail).
const COMPANY_MARKER_RE = /\b(?:ltd|limited|plc|llp|payroll|bgc|bank\s?giro\s?credit)\b/i;
export const hasCompanyMarker = (s: string): boolean => COMPANY_MARKER_RE.test(s);

/**
 * CSV rows carry no direction code, so own-account moves are found by text. An
 * income word (a salary credited as "TRANSFER FROM ACME LTD SALARY") wins over
 * the transfer signal.
 */
export function isOwnAccountTransferText(s: string, amount: number): boolean {
    if (amount > 0 && INCOME_RE.test(s)) return false;
    if (OWN_TRANSFER_STRONG_RE.test(s)) return true;
    if (CARD_PURCHASE_RE.test(s) || !AMBIGUOUS_WORD_RE.test(s)) return false;
    return TRANSFER_CONTEXT_RE.test(s) || OWN_TRANSFER_WEAK_END_RE.test(s.trim());
}

export type MerchantFlag = 'returned' | 'fee' | 'highcost' | 'bnpl' | 'gambling' | 'cash';

/** The ONE special bucket a description belongs to (checked in this order: fee, returned, high-cost, BNPL, gambling, cash), or null. */
export function classifyMerchant(s: string): MerchantFlag | null {
    // A fee for a bounced payment ("Unpaid item fee") is a FEE; the bounced payment itself is 'returned'.
    if (isBankFee(s)) return 'fee';
    if (isReturnedPayment(s)) return 'returned';
    if (isHighCostLender(s)) return 'highcost';
    if (isBnpl(s)) return 'bnpl';
    if (isGambling(s)) return 'gambling';
    if (isCashWithdrawal(s)) return 'cash';
    return null;
}

// ── Small helpers ──────────────────────────────────────────────────────────

const round2 = (n: number): number => Math.round(n * 100) / 100;
const round1 = (n: number): number => Math.round(n * 10) / 10;
const clamp01 = (n: number): number => (n < 0 ? 0 : n > 1 ? 1 : n);

/** Whole days since the epoch of a LOCAL y/m/d (DST cannot make a day 23 or 25 hours). */
function dayNumber(date: Date): number {
    return Math.round(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);
}

function dayKey(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function validDate(date: Date | null | undefined): date is Date {
    return date instanceof Date && !Number.isNaN(date.getTime());
}

/** Piecewise-linear interpolation over an ascending [x, y] curve, clamped at both ends. */
function curve(x: number, points: ReadonlyArray<readonly [number, number]>): number {
    if (x <= points[0][0]) return points[0][1];
    for (let i = 1; i < points.length; i++) {
        const [x1, y1] = points[i];
        if (x <= x1) {
            const [x0, y0] = points[i - 1];
            return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
        }
    }
    return points[points.length - 1][1];
}

/** "BET365 SPORT" -> "Bet365 Sport"; a name that already has lower case is left alone. */
function displayMerchant(name: string): string {
    const clean = name.replace(/\s+/g, ' ').trim();
    if (!clean) return clean;
    if (clean !== clean.toUpperCase()) return clean;
    return clean.toLowerCase().replace(/(^|[\s\-/&.*])([a-z])/g, (_m, sep: string, ch: string) => sep + ch.toUpperCase());
}

export function bandFor(score: number): ScoreBand {
    if (score >= BAND_EXCELLENT) return 'excellent';
    if (score >= BAND_SOLID) return 'solid';
    if (score >= BAND_MIXED) return 'mixed';
    return 'rebuild';
}

const WANTS_CATEGORIES: ReadonlySet<string> = new Set(['Shopping', 'Entertainment', 'Subscriptions', 'Other']);
const SPECIFIC_CATEGORIES: ReadonlySet<string> = new Set([
    'Food', 'Transport', 'Housing', 'Bills', 'Shopping', 'Entertainment', 'Health', 'Subscriptions',
]);

// ── Ineligible results ─────────────────────────────────────────────────────

function emptyFigures(): ScoreV2Figures {
    return {
        incomeMonthly: 0, spendMonthly: 0, keptMonthly: 0, keptPct: null,
        savedToPotsMonthly: 0, wantsMonthly: 0, wantsPct: null,
        gamblingTotal: 0, bnplTotal: 0, highCostLoanTotal: 0, cashTotal: 0, cardRepaymentsTotal: 0,
        feesTotal: 0, returnedPayments: 0,
        overdrawnDays: null, lowestBalance: null, balanceKnown: false,
    };
}

function ineligible(
    reason: 'short_history' | 'no_rows' | 'no_income',
    daysCovered: number,
    figures: ScoreV2Figures = emptyFigures(),
): ScoreV2 {
    return {
        version: 'stash-score-v2',
        eligible: false,
        ineligibleReason: reason,
        daysCovered,
        score: null,
        uncappedScore: null,
        band: null,
        pillars: [],
        caps: [],
        figures,
    };
}

/** The result for any path that has no verified rows (a model-estimate fallback, an unreadable statement). */
export function noRowsScore(): ScoreV2 {
    return ineligible('no_rows', 0);
}

// ── The score ──────────────────────────────────────────────────────────────

type Kind = 'income' | 'student' | 'proceeds' | 'transfer' | 'returned' | 'refund' | 'spend' | 'ignored';
type Bucket = MerchantFlag | 'category' | 'card';

interface Classified {
    row: ScoreRow;
    kind: Kind;
    bucket: Bucket;
    /** Spend category for a 'category' bucket. */
    category: string;
    /** The merchant text the classifiers saw. */
    name: string;
    /** A transfer out to savings / pots / ISA / investments (or a savings-category outflow). */
    saved: boolean;
    /** Money coming back from savings / pots (nets against `saved`). */
    savedBack: boolean;
    /** A credit with no keyword and no refund evidence: income only if it recurs or names a company (see resolveCandidates). */
    candidate?: boolean;
}

function classify(row: ScoreRow): Classified {
    const name = text(row);
    const out = row.amount < 0;
    const base: Classified = { row, kind: 'ignored', bucket: 'category', category: row.category || 'Other', name, saved: false, savedBack: false };
    const savingsLike = isSavingsDestination(name) || row.category === 'Savings';

    // A credit card repayment is spend, even when flagged as a transfer (never saved, never wants).
    if (out && isCardRepayment(name)) {
        const flag0 = classifyMerchant(name);
        if (flag0 === 'fee' || flag0 === 'returned') return flag0 === 'fee' ? { ...base, kind: 'spend', bucket: 'fee' } : { ...base, kind: 'returned', bucket: 'returned' };
        return { ...base, kind: 'spend', bucket: 'card' };
    }

    // Own-account moves: the pipeline's own transfer flag, or the 'Savings' category
    // (savings / ISA / investment platforms), which is kept money, not spend.
    if (row.transfer === true || row.category === 'Savings') {
        base.kind = 'transfer';
        if (out) base.saved = row.transfer === true ? savingsLike : true;
        else base.savedBack = savingsLike;
        return base;
    }

    const flag = classifyMerchant(name);
    if (flag === 'returned') return { ...base, kind: 'returned', bucket: 'returned' };

    if (out) {
        if (flag) return { ...base, kind: 'spend', bucket: flag };
        const category = row.category === 'Income' ? 'Other' : (row.category || 'Other');
        return { ...base, kind: 'spend', bucket: 'category', category };
    }

    // Money in.
    if (flag === 'highcost') return { ...base, kind: 'proceeds', bucket: 'highcost' };
    // Winnings, a BNPL refund or a fee refund net against that bucket's spend; never income.
    if (flag === 'gambling' || flag === 'bnpl' || flag === 'fee') return { ...base, kind: 'refund', bucket: flag };
    if (flag === 'cash') return { ...base, kind: 'ignored', bucket: 'cash' };
    if (isStudentFinance(name)) return { ...base, kind: 'student' };
    // (a) An income keyword. The model's own 'Income' label is NOT evidence on its own.
    if (isIncomeText(name) && !isRefundText(name)) return { ...base, kind: 'income' };
    // A refund needs refund EVIDENCE: wording that says so (here) or an earlier debit it matches
    // (resolveCandidates). A category label alone (a Shopping-labelled "ETSY PAYOUT") is not evidence.
    if (isRefundText(name)) {
        const category = SPECIFIC_CATEGORIES.has(row.category) ? row.category : 'Other';
        return { ...base, kind: 'refund', bucket: 'category', category };
    }
    // Anything else (a friend paying back, a one-off credit, an employer with no keyword) is
    // neither income nor a refund unless it matches an earlier debit, recurs or names a company.
    return { ...base, candidate: true };
}

const MERCHANT_NOISE: ReadonlySet<string> = new Set(['ltd', 'limited', 'plc', 'uk', 'co', 'com', 'www', 'eu', 'gb', 'sarl', 'inc', 'llc', 'the', 'store', 'stores', 'payments', 'payment']);
/** A merchant name reduced to its letters minus company noise: "AMAZON.CO.UK" and "Amazon" are one merchant. */
function merchantCore(name: string): string {
    return name.toLowerCase().split(/[^a-z]+/).filter((w) => w && !MERCHANT_NOISE.has(w)).join(' ');
}
const REFUND_MATCH_DAYS = 90;

/** Lower-case letters only, so "ACME LTD 0042" and "Acme Ltd" are one payer. */
function payerKey(row: ScoreRow): string {
    return row.merchant.toLowerCase().replace(/[^a-z]+/g, ' ').trim();
}

/** Gap ranges (days) for weekly, fortnightly and four-weekly / monthly pay. */
const PAY_CADENCES: ReadonlyArray<readonly [number, number]> = [[5, 9], [12, 16], [26, 35]];

/**
 * (b) Two or more credits from one payer, amounts within +/-25% of their median,
 * every gap in the same weekly / fortnightly / 4-weekly-or-monthly range.
 */
function isRecurringPayer(credits: ScoreRow[]): boolean {
    const dated = credits.filter((r) => validDate(r.date)).sort((a, b) => (a.date as Date).getTime() - (b.date as Date).getTime());
    if (dated.length < 2) return false;
    const amounts = dated.map((r) => r.amount).sort((a, b) => a - b);
    const mid = amounts.length >> 1;
    const median = amounts.length % 2 ? amounts[mid] : (amounts[mid - 1] + amounts[mid]) / 2;
    if (!dated.every((r) => Math.abs(r.amount - median) <= RECURRING_AMOUNT_TOLERANCE * median)) return false;
    const gaps: number[] = [];
    for (let i = 1; i < dated.length; i++) gaps.push(dayNumber(dated[i].date as Date) - dayNumber(dated[i - 1].date as Date));
    return PAY_CADENCES.some(([lo, hi]) => gaps.every((g) => g >= lo && g <= hi));
}

/** Promote keyword-free credits that look like pay: a recurring payer, or a company marker on a credit >= 200. */
function resolveCandidates(items: Classified[]): void {
    // Refund evidence from the rows themselves: an earlier debit to the same merchant, at least
    // as large, within 90 days. Only ordinary category spend can be refunded this way.
    const debits = items.filter((i) => i.kind === 'spend' && i.bucket === 'category' && validDate(i.row.date))
        .map((i) => ({ item: i, core: merchantCore(i.row.merchant), day: dayNumber(i.row.date as Date), amount: Math.abs(i.row.amount) }))
        .filter((d) => d.core);
    for (const item of items) {
        if (!item.candidate || !validDate(item.row.date)) continue;
        const core = merchantCore(item.row.merchant);
        if (!core) continue;
        const day = dayNumber(item.row.date);
        const match = debits
            .filter((d) => d.core === core && d.day <= day && day - d.day <= REFUND_MATCH_DAYS && item.row.amount <= d.amount)
            // Closest earlier debit first; ties on amount then category, never on input order.
            .sort((a, b) => b.day - a.day || a.amount - b.amount || a.item.category.localeCompare(b.item.category))[0];
        if (match) {
            item.kind = 'refund';
            item.bucket = 'category';
            item.category = match.item.category;
            item.candidate = false;
        }
    }
    const byPayer = new Map<string, Classified[]>();
    for (const item of items) {
        if (!item.candidate) continue;
        const key = payerKey(item.row);
        if (!key) continue;
        const list = byPayer.get(key) ?? [];
        list.push(item);
        byPayer.set(key, list);
    }
    const recurring = new Set<string>();
    for (const [key, list] of byPayer) if (isRecurringPayer(list.map((i) => i.row))) recurring.add(key);
    for (const item of items) {
        if (!item.candidate) continue;
        const marked = item.row.amount >= COMPANY_CREDIT_MIN && hasCompanyMarker(`${item.row.raw ?? ''} ${item.row.merchant}`);
        if (recurring.has(payerKey(item.row)) || marked) item.kind = 'income';
    }
}

interface MerchantTotal { name: string; total: number; count: number; firstDate: Date | null }

function groupByMerchant(items: Classified[]): MerchantTotal[] {
    const map = new Map<string, MerchantTotal>();
    for (const item of items) {
        const key = item.row.merchant.toLowerCase().replace(/\s+/g, ' ').trim() || item.name.toLowerCase();
        const cur = map.get(key) ?? { name: displayMerchant(item.row.merchant), total: 0, count: 0, firstDate: null };
        cur.total += Math.abs(item.row.amount);
        cur.count += 1;
        const d = item.row.date;
        if (validDate(d) && (!cur.firstDate || d.getTime() < cur.firstDate.getTime())) cur.firstDate = d;
        map.set(key, cur);
    }
    // Biggest first; ties break on name so the output never depends on row order.
    return [...map.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
}

export function computeScoreV2(input: ScoreInput): ScoreV2 {
    const rows = (input.rows ?? []).filter((r) => r && Number.isFinite(r.amount) && r.amount !== 0);
    if (input.rowsUsable === false || rows.length === 0) return noRowsScore();

    const dated = rows.filter((r) => validDate(r.date));
    if (dated.length === 0) return noRowsScore();
    const dayNumbers = dated.map((r) => dayNumber(r.date as Date));
    const firstDay = Math.min(...dayNumbers);
    const lastDay = Math.max(...dayNumbers);
    const rowSpan = lastDay - firstDay + 1;
    // A printed period (a real month is 1-31 even when the first and last transactions are the 4th and 27th).
    let daysCovered = rowSpan;
    let periodUsed = false;
    const period = input.period;
    if (period && validDate(period.from) && validDate(period.to)) {
        const from = dayNumber(period.from);
        const to = dayNumber(period.to);
        if (from <= firstDay && to >= lastDay && to - from + 1 <= MAX_PRINTED_PERIOD_DAYS) {
            daysCovered = to - from + 1;
            periodUsed = true;
        }
    }
    // Without a printed period, rows that touch whole calendar months count from 25 days:
    // two consecutive months, or one month with the first row by the 7th and the last from the 24th.
    const monthIndexes = [...new Set(dated.map((r) => (r.date as Date).getFullYear() * 12 + (r.date as Date).getMonth()))].sort((a, b) => a - b);
    const firstRowDate = new Date(firstDay * 86_400_000);
    const lastRowDate = new Date(lastDay * 86_400_000);
    const touchesWholeMonths = monthIndexes.some((m, i) => i > 0 && m - monthIndexes[i - 1] === 1)
        || (monthIndexes.length === 1 && firstRowDate.getUTCDate() <= 7 && lastRowDate.getUTCDate() >= 24);
    const longEnough = periodUsed
        ? daysCovered >= MIN_DAYS
        : rowSpan >= MIN_DAYS || (touchesWholeMonths && rowSpan >= MIN_ROW_SPAN_WHOLE_MONTHS);
    const months = daysCovered / DAYS_PER_MONTH;
    const perMonth = (total: number): number => round2(total / months);

    const items = rows.map(classify);
    resolveCandidates(items);

    // ── Gross flows by bucket ──
    const grossByBucket = new Map<Bucket, number>();
    const grossByCategory = new Map<string, number>();
    const refundByBucket = new Map<Bucket, number>();
    const refundByCategory = new Map<string, number>();
    let regularIncome = 0;
    let studentIncome = 0;
    let savedOut = 0;
    let savedBack = 0;
    let returnedCount = 0;
    const lenderItems: Classified[] = [];
    const gamblingItems: Classified[] = [];
    const feeItems: Classified[] = [];
    const bnplItems: Classified[] = [];
    const cashItems: Classified[] = [];
    let lenderCredits = 0;
    let lenderDebits = 0;

    for (const item of items) {
        const amt = Math.abs(item.row.amount);
        switch (item.kind) {
            case 'income': regularIncome += amt; break;
            case 'student': studentIncome += amt; break;
            case 'returned': returnedCount += 1; break;
            case 'proceeds': lenderCredits += amt; lenderItems.push(item); break;
            case 'transfer':
                if (item.saved) savedOut += amt;
                if (item.savedBack) savedBack += amt;
                break;
            case 'spend':
                grossByBucket.set(item.bucket, (grossByBucket.get(item.bucket) ?? 0) + amt);
                if (item.bucket === 'category') grossByCategory.set(item.category, (grossByCategory.get(item.category) ?? 0) + amt);
                if (item.bucket === 'highcost') { lenderDebits += amt; lenderItems.push(item); }
                if (item.bucket === 'gambling') gamblingItems.push(item);
                if (item.bucket === 'fee') feeItems.push(item);
                if (item.bucket === 'bnpl') bnplItems.push(item);
                if (item.bucket === 'cash') cashItems.push(item);
                break;
            case 'refund':
                if (item.bucket === 'category') refundByCategory.set(item.category, (refundByCategory.get(item.category) ?? 0) + amt);
                else refundByBucket.set(item.bucket, (refundByBucket.get(item.bucket) ?? 0) + amt);
                break;
            default: break;
        }
    }

    // ── Net spend: refunds come off the bucket they belong to, never below zero ──
    // A refund of an unknown category ('Other') comes off whatever category spend remains.
    const netCategory = new Map<string, number>();
    for (const [cat, gross] of grossByCategory) {
        netCategory.set(cat, Math.max(0, gross - Math.min(gross, refundByCategory.get(cat) ?? 0)));
    }
    let otherPool = Math.max(0, (refundByCategory.get('Other') ?? 0) - (grossByCategory.get('Other') ?? 0));
    if (otherPool > 0) {
        for (const cat of [...netCategory.keys()].sort()) {
            const cut = Math.min(netCategory.get(cat) as number, otherPool);
            netCategory.set(cat, (netCategory.get(cat) as number) - cut);
            otherPool -= cut;
            if (otherPool <= 0) break;
        }
    }
    const netBucket = (bucket: Bucket): number => {
        const gross = grossByBucket.get(bucket) ?? 0;
        return Math.max(0, gross - Math.min(gross, refundByBucket.get(bucket) ?? 0));
    };

    let spendTotal = 0;
    let wantsTotal = 0;
    for (const [cat, net] of netCategory) {
        spendTotal += net;
        if (WANTS_CATEGORIES.has(cat) || !SPECIFIC_CATEGORIES.has(cat)) wantsTotal += net;
    }
    const specialNet: Record<MerchantFlag, number> = {
        returned: 0,
        fee: netBucket('fee'),
        highcost: netBucket('highcost'),
        bnpl: netBucket('bnpl'),
        gambling: netBucket('gambling'),
        cash: netBucket('cash'),
    };
    // Card repayments are spend, but not wants and not a risk bucket.
    spendTotal += specialNet.fee + specialNet.highcost + specialNet.bnpl + specialNet.gambling + specialNet.cash + netBucket('card');

    // ── Income: statement only. A student-finance credit is spread over its term. ──
    const studentShare = Math.min(1, daysCovered / STUDENT_TERM_DAYS);
    const incomeTotal = regularIncome + studentIncome * studentShare;

    const gamblingGross = grossByBucket.get('gambling') ?? 0;
    const bnplGross = grossByBucket.get('bnpl') ?? 0;
    const cashGross = grossByBucket.get('cash') ?? 0;
    const cardGross = grossByBucket.get('card') ?? 0;
    const feesGross = grossByBucket.get('fee') ?? 0;
    const anyHighCost = lenderItems.length > 0;
    const highCostTotal = lenderCredits > 0 ? lenderCredits : lenderDebits;

    const incomeMonthly = perMonth(incomeTotal);
    const spendMonthly = perMonth(spendTotal);
    const keptMonthly = round2(incomeMonthly - spendMonthly);
    const keptFraction = incomeMonthly > 0 ? keptMonthly / incomeMonthly : null;
    const wantsMonthly = perMonth(wantsTotal);
    const wantsFraction = incomeMonthly > 0 ? wantsMonthly / incomeMonthly : null;
    const savedToPotsMonthly = perMonth(Math.max(0, savedOut - savedBack));

    // ── Running balance, end of day (order-independent) ──
    // Each verified segment (a whole statement, or one file of a multi-file upload) is
    // walked from its OWN verified opening balance over its OWN rows; the overdrawn days
    // are unioned and the lowest balance is the lowest of any segment. A segment with an
    // undated row cannot be walked and is unknown, like a file whose balance did not verify.
    const segments: ReadonlyArray<{ opening: number; rows: ReadonlyArray<ScoreRow> }> = input.balanceSegments
        ?? (input.balanceVerified === true && typeof input.openingBalance === 'number' && Number.isFinite(input.openingBalance)
            ? [{ opening: input.openingBalance, rows }]
            : []);
    const knownDays = new Set<number>();
    const overdrawnSet = new Set<number>();
    let lowest = Number.POSITIVE_INFINITY;
    for (const segment of segments) {
        const segRows = segment.rows.filter((r) => r && Number.isFinite(r.amount) && r.amount !== 0);
        if (!Number.isFinite(segment.opening) || segRows.length === 0 || segRows.some((r) => !validDate(r.date))) continue;
        const byDay = new Map<number, number>();
        for (const r of segRows) {
            const n = dayNumber(r.date as Date);
            byDay.set(n, (byDay.get(n) ?? 0) + r.amount);
        }
        const days = [...byDay.keys()];
        let balance = segment.opening;
        for (let d = Math.min(...days); d <= Math.max(...days); d++) {
            balance = round2(balance + (byDay.get(d) ?? 0));
            knownDays.add(d);
            if (balance < 0) overdrawnSet.add(d);
            if (balance < lowest) lowest = balance;
        }
    }
    const balanceKnown = knownDays.size > 0;
    const balanceDays = knownDays.size;
    const overdrawnDays: number | null = balanceKnown ? overdrawnSet.size : null;
    const lowestBalance: number | null = balanceKnown ? round2(lowest) : null;

    const figures: ScoreV2Figures = {
        incomeMonthly,
        spendMonthly,
        keptMonthly,
        keptPct: keptFraction === null ? null : round1(keptFraction * 100),
        savedToPotsMonthly,
        wantsMonthly,
        wantsPct: wantsFraction === null ? null : round1(wantsFraction * 100),
        gamblingTotal: round2(gamblingGross),
        bnplTotal: round2(bnplGross),
        highCostLoanTotal: round2(highCostTotal),
        cashTotal: round2(cashGross),
        cardRepaymentsTotal: round2(cardGross),
        feesTotal: round2(feesGross),
        returnedPayments: returnedCount,
        overdrawnDays,
        lowestBalance,
        balanceKnown,
    };

    if (!longEnough) return ineligible('short_history', daysCovered, figures);
    if (!(incomeTotal > 0)) return ineligible('no_income', daysCovered, figures);

    // ── Pillars ──
    const meansPoints = curve(keptFraction as number, MEANS_CURVE);

    const feeCount = feeItems.length;
    // Overdraft interest / fees on days no verified balance covers (an unverified file, or a
    // statement with no balance at all): proof of an overdraft even though it is not walked.
    const overdraftItems = feeItems.filter((i) => isOverdraftCharge(i.name));
    const unwalkedOverdraft = overdraftItems.filter((i) => !validDate(i.row.date) || !knownDays.has(dayNumber(i.row.date as Date)));
    // Share of the statement's days a verified balance covers (1 = every day walked).
    // (against the rows' own span: a printed period beyond the first and last row has no balance to walk)
    const coverage = balanceKnown ? Math.min(1, balanceDays / rowSpan) : 0;
    // Neutral for the unknown part: never a clean bill of health.
    const unknownBase = BUFFER_OVERDRAWN_WEIGHT * (unwalkedOverdraft.length > 0 ? 0 : BUFFER_UNKNOWN_OVERDRAWN_TERM)
        + BUFFER_LOWEST_WEIGHT * BUFFER_UNKNOWN_LOWEST_TERM;
    let knownBase = 0;
    if (balanceKnown) {
        const overdrawnTerm = 1 - Math.min(1, (overdrawnDays as number) / (CAP_OVERDRAWN_SHARE * balanceDays));
        const safeFloor = BUFFER_LOWEST_SAFE_SHARE * spendMonthly;
        const lowestTerm = safeFloor > 0 ? clamp01((lowestBalance as number) / safeFloor) : ((lowestBalance as number) > 0 ? 1 : 0);
        knownBase = BUFFER_OVERDRAWN_WEIGHT * overdrawnTerm + BUFFER_LOWEST_WEIGHT * lowestTerm;
    }
    // The known part blended with the neutral unknown share.
    let bufferBase = coverage * knownBase + (1 - coverage) * unknownBase;
    bufferBase -= BUFFER_FEE_PENALTY * feeCount + BUFFER_RETURNED_PENALTY * returnedCount;
    const bufferPoints = MAX_BUFFER * clamp01(bufferBase);

    const gamblingShare = gamblingGross / months / incomeMonthly;
    const bnplShare = bnplGross / months / incomeMonthly;
    const riskPoints = MAX_RISK * clamp01(1 - (gamblingShare / RISK_SHARE_ZERO + bnplShare / RISK_SHARE_ZERO + (anyHighCost ? 1 : 0)));

    const duplicateGroups = (input.subscriptions ?? []).filter((s) => Number(s?.duplicate_count) >= 2).length;
    const wantsLine = curve(wantsFraction as number, [[WANTS_FULL_PCT, MAX_BALANCE], [WANTS_ZERO_PCT, 0]]);
    const balancePoints = Math.max(0, wantsLine - DUPLICATE_SUB_PENALTY * duplicateGroups);

    const means = Math.round(meansPoints);
    const buffer = Math.round(bufferPoints);
    const risk = Math.round(riskPoints);
    const balance = Math.round(balancePoints);
    const total = means + buffer + risk + balance;

    // ── Caps ──
    const caps: ScoreV2Cap[] = [];
    const lenders = groupByMerchant(lenderItems);
    if (anyHighCost) {
        const top = lenders[0];
        const credits = lenderItems.filter((i) => i.kind === 'proceeds');
        const pool = credits.length > 0 ? credits : lenderItems;
        const first = [...pool]
            .filter((i) => validDate(i.row.date))
            .sort((a, b) => (a.row.date as Date).getTime() - (b.row.date as Date).getTime())[0];
        const topCredit = groupByMerchant(pool)[0] ?? top;
        const evidence: Evidence = { kind: 'payday_loan', amount: round2(highCostTotal), count: pool.length, merchant: topCredit?.name };
        const when = first?.row.date ?? topCredit?.firstDate ?? null;
        if (validDate(when)) evidence.date = dayKey(when);
        caps.push({ kind: 'payday_loan', cap: CAP_HIGH_COST_LOAN, evidence });
    }
    const gamblingMerchants = groupByMerchant(gamblingItems);
    const gamblingEvidence = (): Evidence => ({
        kind: 'gambling_spend',
        amount: perMonth(gamblingGross),
        pct: round1(gamblingShare * 100),
        count: gamblingItems.length,
        merchant: gamblingMerchants[0]?.name,
    });
    if (gamblingShare >= CAP_GAMBLING_SHARE) caps.push({ kind: 'gambling', cap: CAP_GAMBLING, evidence: gamblingEvidence() });
    if (spendMonthly > CAP_OVERSPEND_RATIO * incomeMonthly) {
        caps.push({ kind: 'overspend', cap: CAP_OVERSPEND, evidence: { kind: 'spent_vs_income', amount: spendMonthly, amount2: incomeMonthly } });
    }
    if (balanceKnown) {
        const overdrawnEvidence: Evidence = { kind: 'overdrawn_days', days: overdrawnDays as number, totalDays: balanceDays };
        if ((overdrawnDays as number) > CAP_OVERDRAWN_SHARE * balanceDays) {
            caps.push({ kind: 'overdrawn', cap: CAP_OVERDRAWN, evidence: overdrawnEvidence });
        } else if ((overdrawnDays as number) > CAP_OVERDRAWN_OFTEN_SHARE * balanceDays) {
            caps.push({ kind: 'overdrawn_often', cap: CAP_OVERDRAWN_OFTEN, evidence: overdrawnEvidence });
        }
    }
    if (unwalkedOverdraft.length > 0) {
        caps.push({
            kind: 'overdraft_charges',
            cap: CAP_OVERDRAFT_CHARGES,
            evidence: { kind: 'fees', count: unwalkedOverdraft.length, amount: round2(unwalkedOverdraft.reduce((sum, i) => sum + Math.abs(i.row.amount), 0)) },
        });
    }
    if (coverage < BALANCE_COVERAGE_MIN) caps.push({ kind: 'balance_unknown', cap: CAP_BALANCE_UNKNOWN, evidence: { kind: 'balance_unknown' } });
    const keptEvidence = (): Evidence => ({ kind: 'kept_of_income', amount: keptMonthly, amount2: incomeMonthly, pct: round1((keptFraction as number) * 100) });
    if ((keptFraction as number) < CAP_LOW_SAVINGS_KEPT) caps.push({ kind: 'low_savings', cap: CAP_LOW_SAVINGS, evidence: keptEvidence() });
    if ((keptFraction as number) < CAP_NO_EXCELLENT_KEPT) caps.push({ kind: 'no_excellent_without_saving', cap: CAP_NO_EXCELLENT, evidence: keptEvidence() });
    // Lowest cap first (the one that decides the score); ties keep their order.
    caps.sort((a, b) => a.cap - b.cap);
    const score = Math.min(total, ...caps.map((c) => c.cap));

    // ── Evidence (a template key + numbers, never prose), most important first, <= 3 ──
    const meansEvidence: Evidence[] = [
        { kind: 'kept_of_income', amount: keptMonthly, amount2: incomeMonthly, pct: round1((keptFraction as number) * 100) },
    ];
    if (spendMonthly > incomeMonthly) meansEvidence.push({ kind: 'spent_vs_income', amount: spendMonthly, amount2: incomeMonthly });

    const bufferEvidence: Evidence[] = [];
    if (!balanceKnown) bufferEvidence.push({ kind: 'balance_unknown' });
    else bufferEvidence.push({ kind: 'overdrawn_days', days: overdrawnDays as number, totalDays: balanceDays });
    if (balanceKnown && coverage < BALANCE_COVERAGE_MIN) bufferEvidence.push({ kind: 'balance_unknown' });
    if (returnedCount > 0) bufferEvidence.push({ kind: 'returned_payments', count: returnedCount });
    if (feeCount > 0) bufferEvidence.push({ kind: 'fees', count: feeCount, amount: round2(feesGross) });
    if (balanceKnown) bufferEvidence.push({ kind: 'lowest_balance', amount: lowestBalance as number });

    const riskEvidence: Evidence[] = [];
    const lenderTop = lenders[0];
    if (anyHighCost) {
        const cap = caps.find((c) => c.kind === 'payday_loan');
        riskEvidence.push(cap ? { ...cap.evidence } : { kind: 'payday_loan', merchant: lenderTop?.name });
    }
    if (gamblingGross > 0) riskEvidence.push(gamblingEvidence());
    if (bnplGross > 0) {
        riskEvidence.push({ kind: 'bnpl_spend', amount: perMonth(bnplGross), pct: round1(bnplShare * 100), count: bnplItems.length, merchant: groupByMerchant(bnplItems)[0]?.name });
    }
    if (riskEvidence.length === 0) riskEvidence.push({ kind: 'no_red_flags' });

    const balanceEvidence: Evidence[] = [{ kind: 'wants_share', pct: round1((wantsFraction as number) * 100), amount: wantsMonthly, amount2: incomeMonthly }];
    if (duplicateGroups > 0) balanceEvidence.push({ kind: 'duplicate_subs', count: duplicateGroups });

    return {
        version: 'stash-score-v2',
        eligible: true,
        daysCovered,
        score,
        uncappedScore: total,
        band: bandFor(score),
        pillars: [
            { key: 'means', points: means, max: MAX_MEANS, evidence: meansEvidence.slice(0, 3) },
            { key: 'buffer', points: buffer, max: MAX_BUFFER, evidence: bufferEvidence.slice(0, 3) },
            { key: 'risk', points: risk, max: MAX_RISK, evidence: riskEvidence.slice(0, 3) },
            { key: 'balance', points: balance, max: MAX_BALANCE, evidence: balanceEvidence.slice(0, 3) },
        ],
        caps,
        figures,
    };
}
