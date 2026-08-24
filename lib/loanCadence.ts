// lib/loanCadence.ts
//
// Pure student maintenance-loan cadence math — no Supabase/RN imports so jest
// can load it directly.
//
// Cadence facts (verified 2026-08-24 against gov.uk / SAAS / SFW / SFNI for
// the 2026/27 year — see docs/STUDENT_RESEARCH_AND_STRATEGY_2026-08-24.md):
//   England / Wales / NI — 3 termly instalments at the start of each term
//   (autumn ~late Sep, spring ~early Jan, summer ~late Apr), released only
//   after the university confirms registration.
//   Scotland (SAAS) — monthly around the 7th, Sep–May. Those students look
//   like monthly-income users, so termly framing must NOT fire for them —
//   detectInstalmentCadence exists to catch that from deposit spacing.
//
// The documented #1 student failure is a TIMING mismatch misread as a
// shortfall: money arrives 3× a year, costs are weekly. Everything here
// exists to say "you have £X/week until the next instalment" instead of
// letting the panic fill the gap.

export type InstalmentTerm = 'autumn' | 'spring' | 'summer';

export interface InstalmentEstimate {
    date: Date;
    term: InstalmentTerm;
    /** Always true — real dates depend on the individual's SFE schedule. Copy must say "around". */
    approximate: true;
}

// Typical instalment anchors (month index, day). Deliberately mid-window —
// these drive "around <date>" copy and horizon targets, never exact promises.
const INSTALMENT_ANCHORS: { term: InstalmentTerm; month: number; day: number }[] = [
    { term: 'spring', month: 0, day: 9 },   // early January
    { term: 'summer', month: 3, day: 24 },  // late April
    { term: 'autumn', month: 8, day: 25 },  // late September
];

function startOfLocalDay(date: Date): Date {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** The next likely termly instalment strictly after `now` (England/Wales/NI cadence). */
export function nextInstalmentEstimate(now: Date = new Date()): InstalmentEstimate {
    const today = startOfLocalDay(now);
    for (const yearOffset of [0, 1]) {
        for (const anchor of INSTALMENT_ANCHORS) {
            const candidate = new Date(today.getFullYear() + yearOffset, anchor.month, anchor.day);
            if (candidate.getTime() > today.getTime()) {
                return { date: candidate, term: anchor.term, approximate: true };
            }
        }
    }
    // Unreachable — the next year's spring anchor always lies ahead.
    return { date: new Date(today.getFullYear() + 1, 0, 9), term: 'spring', approximate: true };
}

/** True when the profile says loans/grants fund this user. */
export function isStudentLoanFunded(opts: {
    incomeMode?: string | null;
    incomeSources?: unknown;
}): boolean {
    if (opts.incomeMode === 'student') return true;
    return Array.isArray(opts.incomeSources) && opts.incomeSources.includes('student_loan');
}

export interface TermAllowance {
    /** Calendar days until the instalment, floored at 1. */
    days: number;
    /** Whole weeks (rounded up) — display convenience. */
    weeks: number;
    perDay: number;
    perWeek: number;
    /** Balance minus committed bills, floored at 0. */
    spendable: number;
}

/**
 * "You have £X/week until your next instalment" — the calculation 100 people
 * did by hand in the r/UniUK panic thread. Committed bills due before the
 * instalment come off the top first.
 */
export function termAllowance(opts: {
    balance: number;
    committedBeforeNext: number;
    nextInstalment: Date;
    now?: Date;
}): TermAllowance | null {
    const now = startOfLocalDay(opts.now ?? new Date());
    const target = startOfLocalDay(opts.nextInstalment);
    const msPerDay = 24 * 60 * 60 * 1000;
    const days = Math.max(1, Math.round((target.getTime() - now.getTime()) / msPerDay));
    if (!Number.isFinite(opts.balance)) return null;
    const committed = Number.isFinite(opts.committedBeforeNext) ? Math.max(0, opts.committedBeforeNext) : 0;
    const spendable = Math.max(0, opts.balance - committed);
    const perDay = spendable / days;
    return {
        days,
        weeks: Math.ceil(days / 7),
        perDay,
        perWeek: Math.min(spendable, perDay * 7),
        spendable,
    };
}

export interface LoanDepositTxn {
    amount: number | string | null | undefined;
    created_at: string | Date;
    merchant?: string | null;
    description?: string | null;
}

const LOAN_REFERENCE = /student\s*finance|student\s*loan|maintenance\s*loan|\bslc\b|\bsaas\b|\bsfe\b/i;

/** Deposits at/above this look loan-instalment-shaped even without a matching reference. */
const LARGE_LUMP_THRESHOLD = 800;
const NAMED_DEPOSIT_MIN = 200;

function txnDate(value: string | Date): Date | null {
    const parsed = value instanceof Date ? value : new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function looksLikeLoanDeposit(txn: LoanDepositTxn, amount: number): boolean {
    const reference = `${txn.merchant ?? ''} ${txn.description ?? ''}`;
    if (LOAN_REFERENCE.test(reference)) return amount >= NAMED_DEPOSIT_MIN;
    return amount >= LARGE_LUMP_THRESHOLD;
}

export interface LoanDepositMatch {
    amount: number;
    date: Date;
}

/**
 * The most recent loan-instalment-shaped credit inside the window — the
 * trigger for offering Runway ("loan landed? make it last").
 */
export function findRecentLoanStyleDeposit(
    txns: LoanDepositTxn[] | null | undefined,
    opts: { now?: Date; windowDays?: number } = {},
): LoanDepositMatch | null {
    if (!txns?.length) return null;
    const now = opts.now ?? new Date();
    const windowDays = opts.windowDays ?? 14;
    const cutoff = now.getTime() - windowDays * 24 * 60 * 60 * 1000;

    let best: LoanDepositMatch | null = null;
    for (const txn of txns) {
        const amount = typeof txn.amount === 'number' ? txn.amount : parseFloat(String(txn.amount ?? ''));
        if (!Number.isFinite(amount) || amount <= 0) continue;
        const date = txnDate(txn.created_at);
        if (!date || date.getTime() < cutoff || date.getTime() > now.getTime()) continue;
        if (!looksLikeLoanDeposit(txn, amount)) continue;
        if (!best || date.getTime() > best.date.getTime()) {
            best = { amount, date };
        }
    }
    return best;
}

export type InstalmentCadence = 'termly' | 'monthly' | 'unknown';

/**
 * Distinguish SAAS-style monthly payments from termly lumps by the spacing of
 * loan-style deposits. Monthly students already fit the app's pay-cycle
 * model — termly framing would be wrong for them.
 */
export function detectInstalmentCadence(
    txns: LoanDepositTxn[] | null | undefined,
    opts: { now?: Date; lookbackDays?: number } = {},
): InstalmentCadence {
    if (!txns?.length) return 'unknown';
    const now = opts.now ?? new Date();
    const lookbackDays = opts.lookbackDays ?? 240;
    const cutoff = now.getTime() - lookbackDays * 24 * 60 * 60 * 1000;

    const dates: number[] = [];
    for (const txn of txns) {
        const amount = typeof txn.amount === 'number' ? txn.amount : parseFloat(String(txn.amount ?? ''));
        if (!Number.isFinite(amount) || amount <= 0) continue;
        const date = txnDate(txn.created_at);
        if (!date || date.getTime() < cutoff) continue;
        if (!looksLikeLoanDeposit(txn, amount)) continue;
        dates.push(date.getTime());
    }
    if (dates.length < 2) return 'unknown';
    dates.sort((a, b) => a - b);

    const gaps: number[] = [];
    for (let i = 1; i < dates.length; i += 1) {
        gaps.push((dates[i] - dates[i - 1]) / (24 * 60 * 60 * 1000));
    }
    const median = gaps.sort((a, b) => a - b)[Math.floor(gaps.length / 2)];
    if (median >= 20 && median <= 45) return 'monthly';
    if (median > 60) return 'termly';
    return 'unknown';
}

const RENT_REFERENCE = /rent|accommodation|halls|housing|landlord|lettings|tenancy/i;

export interface RentCrunch {
    obligationName: string;
    dueDate: Date;
    amount: number;
    /** How much the payment exceeds today's balance (0 when it fits but leaves nothing). */
    shortfall: number;
}

/**
 * A rent-shaped obligation due BEFORE the next instalment that would consume
 * >=80% of today's balance. This is the "£17 until October 27th" pattern —
 * the single highest-leverage nudge in the research is telling the student
 * they can ask the accommodation office to re-time the schedule, BEFORE the
 * panic.
 */
export function rentTimingCrunch(opts: {
    obligations:
        | {
              name?: string | null;
              total_amount: number | string | null | undefined;
              next_due_date?: string | Date | null;
              is_active?: boolean | null;
          }[]
        | null
        | undefined;
    balance: number;
    nextInstalment: Date;
    now?: Date;
}): RentCrunch | null {
    if (!opts.obligations?.length || !Number.isFinite(opts.balance)) return null;
    const now = startOfLocalDay(opts.now ?? new Date());
    const instalment = startOfLocalDay(opts.nextInstalment);

    let worst: RentCrunch | null = null;
    for (const obligation of opts.obligations) {
        if (obligation.is_active === false) continue;
        const name = obligation.name ?? '';
        if (!RENT_REFERENCE.test(name)) continue;
        const amount =
            typeof obligation.total_amount === 'number'
                ? obligation.total_amount
                : parseFloat(String(obligation.total_amount ?? ''));
        if (!Number.isFinite(amount) || amount <= 0) continue;
        const rawDue = obligation.next_due_date;
        const due = rawDue
            ? rawDue instanceof Date
                ? startOfLocalDay(rawDue)
                : (() => {
                      const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(rawDue).trim());
                      return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
                  })()
            : null;
        if (!due) continue;
        if (due.getTime() <= now.getTime() || due.getTime() >= instalment.getTime()) continue;
        if (amount < opts.balance * 0.8) continue;
        if (!worst || amount > worst.amount) {
            worst = {
                obligationName: name,
                dueDate: due,
                amount,
                shortfall: Math.max(0, amount - opts.balance),
            };
        }
    }
    return worst;
}
