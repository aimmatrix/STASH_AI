/**
 * lib/plan/planBills.ts
 *
 * The vNext onboarding's bills: what needs paying before the plan's end date.
 * Pure — no React, no storage, no clock unless one is passed in.
 *
 * What we KNOW about a bill is kept apart from its value (brief invariant 3):
 *  · amount  null = not known yet. Never a zero-cost bill.
 *  · amountBasis says where a known amount came from: typed by the person,
 *    a labelled typical estimate, or a statement they reviewed.
 *  · due  null = the person did not give a date. It is then reserved
 *    conservatively (once, or as many times as a monthly bill could fall in
 *    the window) and every surface says so.
 *  · Confirming an amount never confirms its date, and the reverse.
 *
 * The plan arithmetic itself stays in planMath.computePlan: this module only
 * turns bills into the dated PlanPayment rows computePlan and savePlan
 * already understand (one calculation source, invariant 1).
 *
 * Dates contract (vNext; also shown in "How it's worked out"):
 *  · Spending days run from today up to the day before the end date (the day
 *    money arrives). computePlan's `days` is exactly that count.
 *  · A bill due any day from today up to and INCLUDING the end date is
 *    reserved from the money you have now: new money may land after the bill
 *    leaves. Overdue-but-unpaid bills stay reserved (computePlan policy).
 *  · Bills already paid are not entered: they have left the balance already.
 *  · A monthly bill repeats on its day of the month, clamped to short months
 *    (31 Jan → 28/29 Feb → 31 Mar), only while it is still on or before the
 *    end date. Recurrence is only ever the person's explicit choice.
 */

import type { PaymentKind, PaymentsMode, PlanDraft, PlanPayment, PlanScreen } from '../../components/onboarding/plan/types';
import { currencyMinorUnitFactor } from '../../constants/Currencies';
import { translateUiString } from '../i18n/translationStore';
import { parseMoneyInput } from '../parseMoneyInput';
import { planDate } from '../plannedCashflows';
import { computePlan, daysBetweenIso } from './planMath';
import { habitPaymentCount } from './swipeV3';

export type BillKind = 'rent' | 'bills' | 'subscriptions' | 'other';
export const BILL_KINDS: readonly BillKind[] = ['rent', 'bills', 'subscriptions', 'other'];
export type BillAmountBasis = 'entered' | 'estimate' | 'statement';
export type BillDueBasis = 'entered' | 'statement';
export type BillRepeat = 'once' | 'monthly';

export interface PlanBill {
    /** 'bill-…', minted when the row is created; stable across edits. */
    id: string;
    kind: BillKind;
    /** Typed name, or '' for the kind's own label (translated where shown). */
    name: string;
    /** Positive amount in the plan currency, or null when not known yet. */
    amount: number | null;
    amountBasis: BillAmountBasis | null;
    /** Next due date YYYY-MM-DD, or null when not given. */
    due: string | null;
    dueBasis: BillDueBasis | null;
    /** The person's explicit choice; never inferred from the kind. */
    repeat: BillRepeat;
}

/**
 * The bills question's answer. 'listed' = bills below are the answer (some may
 * still be unknown); 'none' = nothing due before the end date; 'later' = the
 * person chose to add bills later, so every bill is still unknown.
 */
export type BillsAnswer = 'listed' | 'none' | 'later';

/** The ceiling savePlan enforces for every amount, in every currency. */
export const BILL_MAX_AMOUNT = 10_000_000;
/** Plenty for a first plan; keeps the draft and the planned rows bounded. */
export const MAX_BILLS = 20;
/** Same ceiling as the six-habit flow and savePlan's date check. */
export const PLAN_MAX_DAYS = 182;

/** English label for a kind; translate where it is rendered. */
export const BILL_KIND_LABEL: Readonly<Record<BillKind, string>> = {
    rent: 'Rent',
    bills: 'Bills',
    subscriptions: 'Subscriptions',
    other: 'Other payment',
};

/** planned_cashflows.source / PlanPayment.kind for each bill kind. */
const PAYMENT_KIND: Readonly<Record<BillKind, PaymentKind>> = {
    rent: 'rent',
    bills: 'bill',
    subscriptions: 'other',
    other: 'other',
};

/**
 * Typical monthly amounts offered as a labelled ESTIMATE, GBP only: the same
 * "typical UK student" figures the swipe flow already uses (lib/plan/swipeCards
 * pence). Other currencies get no estimate rather than a converted guess.
 */
const TYPICAL_GBP_MONTHLY: Readonly<Partial<Record<BillKind, number>>> = {
    rent: 529,
    bills: 84,
    subscriptions: 13,
};

export function typicalBillAmount(kind: BillKind, currencyCode: string): number | null {
    return currencyCode === 'GBP' ? TYPICAL_GBP_MONTHLY[kind] ?? null : null;
}

/** Prefix of every payment row derived from a bill whose amount AND date the person gave. */
export const BILL_ROW_PREFIX = 'bill-row:';
/** Prefix of a derived row that rests on an estimate or an assumed date. */
export const BILL_ESTIMATE_ROW_PREFIX = 'bill-est:';

export function isBillPaymentRow(payment: Pick<PlanPayment, 'id'>): boolean {
    return payment.id.startsWith(BILL_ROW_PREFIX) || payment.id.startsWith(BILL_ESTIMATE_ROW_PREFIX);
}

/** A derived row that is an estimate (amount or date not confirmed): saved as an estimate cashflow. */
export function isEstimatedBillRow(payment: Pick<PlanPayment, 'id'>): boolean {
    return payment.id.startsWith(BILL_ESTIMATE_ROW_PREFIX);
}

/** The bill a derived payment row came from. */
export function billIdOfRow(payment: Pick<PlanPayment, 'id'>): string | null {
    const prefix = payment.id.startsWith(BILL_ROW_PREFIX) ? BILL_ROW_PREFIX
        : payment.id.startsWith(BILL_ESTIMATE_ROW_PREFIX) ? BILL_ESTIMATE_ROW_PREFIX : null;
    if (!prefix) return null;
    const rest = payment.id.slice(prefix.length);
    const cut = rest.lastIndexOf(':');
    return cut > 0 ? rest.slice(0, cut) : null;
}

export function newBillId(random: () => number = Math.random): string {
    return `bill-${Date.now().toString(36)}-${Math.floor(random() * 1e9).toString(36)}`;
}

export function emptyBill(kind: BillKind, id: string = newBillId()): PlanBill {
    return { id, kind, name: '', amount: null, amountBasis: null, due: null, dueBasis: null, repeat: 'once' };
}

/** The name a bill is saved and shown under: what was typed, else the kind's label (translated). */
export function billDisplayName(bill: Pick<PlanBill, 'name' | 'kind'>, translate: (s: string) => string = translateUiString): string {
    const typed = bill.name.trim();
    return typed !== '' ? typed : translate(BILL_KIND_LABEL[bill.kind]);
}

/* ------------------------------------------------------------------ dates */

const pad2 = (n: number) => String(n).padStart(2, '0');
const lastDayOfMonth = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();

/** `iso` moved `months` calendar months on, keeping its day of the month (clamped to short months). */
export function addMonthsClamped(iso: string, months: number): string {
    const [y, m, d] = iso.split('-').map(Number);
    const index = y * 12 + (m - 1) + months;
    const year = Math.floor(index / 12);
    const month = (index % 12) + 1;
    return `${year}-${pad2(month)}-${pad2(Math.min(d, lastDayOfMonth(year, month)))}`;
}

/** Whether a bill has everything the plan needs to count it (an amount). */
export function billHasAmount(bill: PlanBill): bill is PlanBill & { amount: number } {
    return typeof bill.amount === 'number' && Number.isFinite(bill.amount) && bill.amount > 0;
}

/**
 * The dates on which this bill is reserved inside the window, in order. A bill
 * with no amount reserves nothing (it stays an explicit unknown). A dated
 * bill after the end date reserves nothing either and says so where it is
 * shown. An undated bill is assumed to fall inside the window: once, or the
 * most times a monthly payment could (planMath's half-open window rule via
 * habitPaymentCount); those rows are dated at the end date because no due day
 * is known.
 */
export function billOccurrences(bill: PlanBill, today: string, endDate: string): { dates: string[]; assumedDate: boolean } {
    if (!billHasAmount(bill)) return { dates: [], assumedDate: false };
    if (bill.due === null || !planDate(bill.due)) {
        const count = bill.repeat === 'monthly' ? habitPaymentCount(today, endDate) : 1;
        return { dates: Array.from({ length: count }, () => endDate), assumedDate: true };
    }
    if (bill.due > endDate) return { dates: [], assumedDate: false };
    if (bill.repeat === 'once') return { dates: [bill.due], assumedDate: false };
    const dates: string[] = [];
    for (let n = 0; n < 12; n++) {
        const next = addMonthsClamped(bill.due, n);
        if (next > endDate) break;
        dates.push(next);
    }
    return { dates, assumedDate: false };
}

/** The bill's amount in the plan currency's minor units (OMR keeps its baisa). */
function minorOf(amount: number, currencyCode: string): number {
    return Math.round(amount * currencyMinorUnitFactor(currencyCode));
}

export interface BillLine {
    bill: PlanBill;
    /** Times it is reserved before the end date (0 = not counted). */
    count: number;
    /** amount × count, in major units; null when the amount is unknown. */
    total: number | null;
    /** Reserved on assumed dates (no due date given). */
    assumedDate: boolean;
    /** Dated after the end date: kept, but not counted. */
    afterEnd: boolean;
    /** The amount is an estimate or the date was assumed. */
    estimated: boolean;
}

export function billLines(bills: readonly PlanBill[], today: string, endDate: string, currencyCode: string): BillLine[] {
    const factor = currencyMinorUnitFactor(currencyCode);
    return bills.map((bill) => {
        const { dates, assumedDate } = billOccurrences(bill, today, endDate);
        const total = billHasAmount(bill) ? (minorOf(bill.amount, currencyCode) * dates.length) / factor : null;
        return {
            bill,
            count: dates.length,
            total,
            assumedDate,
            afterEnd: billHasAmount(bill) && bill.due !== null && bill.due > endDate,
            estimated: billHasAmount(bill) && (bill.amountBasis === 'estimate' || assumedDate),
        };
    });
}

/**
 * Counted bills whose AMOUNT is a typical-amount estimate (the person tapped
 * "use a typical…"). These are the only bills the plan may call "estimated":
 * the amount is ours, not theirs.
 */
export function typicalEstimateLines(lines: readonly BillLine[]): BillLine[] {
    return lines.filter((line) => line.count > 0 && line.bill.amountBasis === 'estimate');
}

/**
 * Counted bills the person gave an amount for but no date. Their amount is not
 * an estimate; it is reserved conservatively (once, or per month) before the end
 * date, and the plan says exactly that instead of calling their own number a guess.
 */
export function undatedLines(lines: readonly BillLine[]): BillLine[] {
    return lines.filter((line) => line.count > 0 && line.assumedDate && line.bill.amountBasis !== 'estimate');
}

/**
 * The bills as the dated rows computePlan and savePlan understand. Row ids
 * carry provenance (BILL_ROW_PREFIX / BILL_ESTIMATE_ROW_PREFIX + bill id +
 * occurrence), never a translated name. Names are the display name in the
 * plan's language, like the six-habit flow's rows.
 */
export function billPayments(
    bills: readonly PlanBill[],
    today: string,
    endDate: string,
    translate: (s: string) => string = translateUiString,
): PlanPayment[] {
    const rows: PlanPayment[] = [];
    for (const bill of bills) {
        const { dates, assumedDate } = billOccurrences(bill, today, endDate);
        if (!billHasAmount(bill)) continue;
        const estimated = bill.amountBasis === 'estimate' || assumedDate;
        dates.forEach((due, i) => {
            rows.push({
                id: `${estimated ? BILL_ESTIMATE_ROW_PREFIX : BILL_ROW_PREFIX}${bill.id}:${String(i)}`,
                name: billDisplayName(bill, translate).slice(0, 120),
                amount: bill.amount,
                due,
                kind: PAYMENT_KIND[bill.kind],
                source: bill.amountBasis === 'statement' ? 'statement' : 'manual',
            });
        });
    }
    return rows.sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0));
}

/* ------------------------------------------------------- knowledge states */

/**
 * What the plan knows about bills, as one closed enum shared by Reveal, Save,
 * Home and analytics:
 *  · none_due   — the person said nothing is due before the end date.
 *  · confirmed  — every bill has an amount and a date they gave or reviewed.
 *  · estimated  — every bill has an amount, but at least one amount is an
 *                 estimate or one date was assumed.
 *  · partial    — some bills are counted and at least one amount is unknown.
 *  · unknown    — no bill amount is known (all unknown, or "add later").
 */
export type BillsState = 'none_due' | 'confirmed' | 'estimated' | 'partial' | 'unknown';

export function billsState(answer: BillsAnswer | null | undefined, bills: readonly PlanBill[], today: string, endDate: string, currencyCode: string): BillsState | null {
    if (answer === 'none') return 'none_due';
    if (answer === 'later') return 'unknown';
    if (answer !== 'listed') return null;
    if (bills.length === 0) return null;
    const lines = billLines(bills, today, endDate, currencyCode);
    const unknown = lines.filter((line) => line.total === null).length;
    if (unknown === lines.length) return 'unknown';
    if (unknown > 0) return 'partial';
    return lines.some((line) => line.estimated && line.count > 0) ? 'estimated' : 'confirmed';
}

/** paymentsMode for the stored draft, computePlan and savePlan (old enum semantics untouched). */
export function billsPaymentsMode(answer: BillsAnswer | null | undefined, payments: readonly PlanPayment[]): PaymentsMode {
    if (answer === 'none') return 'none';
    if (answer === 'later') return 'later';
    if (answer === 'listed') return payments.length > 0 ? 'added' : 'later';
    return null;
}

/* ----------------------------------------------------------------- inputs */

export interface VNextInputs {
    /** Parsed balance, or null when blank/unreadable. May be negative (overdrawn). */
    balance: number | null;
    /** Money kept outside the plan, >= 0. */
    reserve: number;
    /** Why the reserve cannot be used as typed, or null. */
    reserveProblem: 'unreadable' | 'negative' | 'over_balance' | null;
    /** Why the end date cannot be used, or null. */
    dateProblem: 'unanswered' | 'past' | 'too_far' | null;
    payments: PlanPayment[];
    paymentsMode: PaymentsMode;
}

export function balanceProblem(balanceText: string, currencyCode: string): 'blank' | 'unreadable' | 'too_large' | null {
    if (balanceText.trim() === '') return 'blank';
    const n = parseMoneyInput(balanceText, currencyCode);
    if (!Number.isFinite(n)) return 'unreadable';
    if (Math.abs(n) > BILL_MAX_AMOUNT) return 'too_large';
    return null;
}

/** Reserve text → amount. Blank is zero (the default: nothing kept outside). */
export function parseReserve(reserveText: string | undefined, balance: number | null, currencyCode: string): { amount: number; problem: VNextInputs['reserveProblem'] } {
    const raw = (reserveText ?? '').trim();
    if (raw === '') return { amount: 0, problem: null };
    const n = parseMoneyInput(raw, currencyCode);
    if (!Number.isFinite(n)) return { amount: 0, problem: 'unreadable' };
    if (n < 0) return { amount: 0, problem: 'negative' };
    // The reserve is a plan choice about money you have; it can never exceed it.
    if (balance !== null && n > Math.max(0, balance)) return { amount: 0, problem: 'over_balance' };
    // weekly_plans.protected_amount keeps 2 decimals, so a 3-decimal reserve (OMR)
    // is rounded to it here, up (never less kept aside than asked), unless that
    // would pass the balance. The reveal then uses what Home reads back.
    const up = Math.ceil(n * 100 - 1e-9) / 100;
    const amount = balance !== null && up > Math.max(0, balance) ? Math.floor(n * 100 + 1e-9) / 100 : up;
    return { amount, problem: null };
}

export function dateProblem(today: string, endDate: string): Exclude<VNextInputs['dateProblem'], 'unanswered'> {
    const days = daysBetweenIso(today, endDate);
    if (!Number.isFinite(days) || days <= 0) return 'past';
    if (days > PLAN_MAX_DAYS) return 'too_far';
    return null;
}

type VNextDraftFields = Pick<PlanDraft, 'balanceText' | 'currencyCode' | 'endDate' | 'reserveText' | 'bills' | 'billsAnswer'>
    & Partial<Pick<PlanDraft, 'dateAnswered'>>;

export function vnextInputs(draft: VNextDraftFields, today: string): VNextInputs {
    const problem = balanceProblem(draft.balanceText, draft.currencyCode);
    const balance = problem === null ? parseMoneyInput(draft.balanceText, draft.currencyCode) : null;
    const reserve = parseReserve(draft.reserveText, balance, draft.currencyCode);
    const payments = billPayments(draft.bills ?? [], today, draft.endDate);
    return {
        balance,
        reserve: reserve.amount,
        reserveProblem: reserve.problem,
        // A pre-seeded end date nobody chose is not an answer.
        dateProblem: draft.dateAnswered === false ? 'unanswered' : dateProblem(today, draft.endDate),
        payments,
        paymentsMode: billsPaymentsMode(draft.billsAnswer, payments),
    };
}

/* ---------------------------------------------------------------- outcome */

/**
 * The Reveal's state, one closed enum (brief §S4):
 *  · missing   — a required input is blank or invalid; no number is shown.
 *  · positive  — money left to spend; `daily` > 0.
 *  · thin      — money left, but less than one minor unit a day; shown as a total.
 *  · zero      — exactly nothing left after what was counted.
 *  · shortfall — what was counted is more than the money.
 */
export type PlanOutcomeKind = 'missing' | 'positive' | 'thin' | 'zero' | 'shortfall';

/** What causes a shortfall: never blame bills for a gap the reserve made. */
export type ShortfallCause = 'bills' | 'bills_and_reserve' | 'reserve' | 'overdrawn';

export type MissingInput = 'balance' | 'date' | 'reserve' | 'bills';

export interface PlanOutcome {
    kind: PlanOutcomeKind;
    billsState: BillsState | null;
    missing: MissingInput | null;
    balance: number | null;
    reserve: number;
    /** Sum of counted bills in the window. */
    billsCounted: number;
    /** balance − reserve − billsCounted; null when missing. */
    left: number | null;
    /** Floor'd daily amount in the currency's minor unit; null unless positive. */
    daily: number | null;
    days: number;
    shortBy: number;
    shortfallCause: ShortfallCause | null;
    /** Bills with no amount yet. */
    unknownCount: number;
    /** Counted bills whose amount is an estimate or whose date was assumed. */
    estimatedCount: number;
    lines: BillLine[];
    payments: PlanPayment[];
    paymentsMode: PaymentsMode;
}

export function vnextOutcome(draft: VNextDraftFields, today: string): PlanOutcome {
    const inputs = vnextInputs(draft, today);
    const bills = draft.bills ?? [];
    const lines = billLines(bills, today, draft.endDate, draft.currencyCode);
    const state = billsState(draft.billsAnswer, bills, today, draft.endDate, draft.currencyCode);
    const missing: MissingInput | null = inputs.balance === null ? 'balance'
        : inputs.dateProblem !== null ? 'date'
            : inputs.reserveProblem !== null ? 'reserve'
                : state === null ? 'bills' : null;
    const result = computePlan({
        today,
        balance: missing ? null : inputs.balance,
        protectedAmount: inputs.reserve,
        endDate: draft.endDate,
        dateMode: 'date',
        payments: inputs.payments,
        paymentsMode: inputs.paymentsMode ?? 'later',
        currencyCode: draft.currencyCode,
    });
    const base = {
        billsState: state,
        missing,
        balance: inputs.balance,
        reserve: inputs.reserve,
        billsCounted: result.dueCounted,
        days: result.days,
        unknownCount: lines.filter((line) => line.total === null).length,
        estimatedCount: lines.filter((line) => line.estimated && line.count > 0).length,
        lines,
        payments: inputs.payments,
        paymentsMode: inputs.paymentsMode,
    };
    if (missing || result.kind === 'missing' || result.left === null) {
        return { ...base, kind: 'missing', missing: missing ?? 'balance', left: null, daily: null, shortBy: 0, shortfallCause: null };
    }
    if (result.kind === 'shortfall') {
        const balance = inputs.balance ?? 0;
        // The reserve can never exceed a non-negative balance (parseReserve), so
        // an overdrawn balance is its own cause, and with money in the account
        // the gap is the bills' unless they fit and only the reserve tips it.
        const cause: ShortfallCause = balance < 0 ? 'overdrawn'
            : result.dueCounted > balance ? (inputs.reserve > 0 ? 'bills_and_reserve' : 'bills')
                : 'reserve';
        return { ...base, kind: 'shortfall', left: result.left, daily: null, shortBy: result.shortBy, shortfallCause: cause };
    }
    if (result.left === 0) return { ...base, kind: 'zero', left: 0, daily: 0, shortBy: 0, shortfallCause: null };
    const daily = result.daily ?? 0;
    return { ...base, kind: daily > 0 ? 'positive' : 'thin', left: result.left, daily: daily > 0 ? daily : null, shortBy: 0, shortfallCause: null };
}

/* ------------------------------------------------------------ draft glue */

/** The rows and mode the stored draft carries for a vNext plan (rebuilt on every change). */
export function syncBillPayments(draft: Pick<PlanDraft, 'bills' | 'billsAnswer' | 'endDate'>, today: string): Pick<PlanDraft, 'payments' | 'paymentsMode'> {
    const payments = billPayments(draft.bills ?? [], today, draft.endDate);
    return { payments, paymentsMode: billsPaymentsMode(draft.billsAnswer, payments) };
}

const AMOUNT_BASES: readonly BillAmountBasis[] = ['entered', 'estimate', 'statement'];
const DUE_BASES: readonly BillDueBasis[] = ['entered', 'statement'];

/**
 * Bills read back from storage. A malformed bill is dropped on its own, never
 * a reason to lose the draft. An amount whose origin is unreadable is kept as
 * an ESTIMATE (the label that claims least), never promoted to "entered".
 */
export function sanitizeBills(raw: unknown): PlanBill[] {
    if (!Array.isArray(raw)) return [];
    const seen = new Set<string>();
    const out: PlanBill[] = [];
    for (const item of raw) {
        if (!item || typeof item !== 'object') continue;
        const r = item as Record<string, unknown>;
        if (typeof r.id !== 'string' || r.id === '' || r.id.length > 80 || seen.has(r.id)) continue;
        if (!(BILL_KINDS as readonly unknown[]).includes(r.kind)) continue;
        const amount = typeof r.amount === 'number' && Number.isFinite(r.amount) && r.amount > 0 && r.amount <= BILL_MAX_AMOUNT
            ? r.amount : null;
        const due = typeof r.due === 'string' && planDate(r.due) ? r.due : null;
        seen.add(r.id);
        out.push({
            id: r.id,
            kind: r.kind as BillKind,
            name: typeof r.name === 'string' ? r.name.slice(0, 120) : '',
            amount,
            amountBasis: amount === null ? null
                : (AMOUNT_BASES as readonly unknown[]).includes(r.amountBasis) ? r.amountBasis as BillAmountBasis : 'estimate',
            due,
            dueBasis: due === null ? null
                : (DUE_BASES as readonly unknown[]).includes(r.dueBasis) ? r.dueBasis as BillDueBasis : 'entered',
            repeat: r.repeat === 'monthly' ? 'monthly' : 'once',
        });
        if (out.length >= MAX_BILLS) break;
    }
    return out;
}

export function isBillsAnswer(value: unknown): value is BillsAnswer {
    return value === 'listed' || value === 'none' || value === 'later';
}

/** The screens a vNext draft can be on. */
export const VNEXT_SCREENS = ['welcome', 'money', 'date', 'statement', 'payments', 'reveal', 'budget', 'save'] as const;

/**
 * Where Back goes from each vNext screen. The header's Back and Android's
 * hardware Back both use this, so they can never disagree. Welcome has nowhere
 * to go (null): Back there leaves onboarding the way the system would.
 */
export function vnextBackScreen(screen: PlanScreen, skipStatement = false, hasBudget = false): PlanScreen | null {
    switch (screen) {
        case 'money': return 'welcome';
        case 'date': return 'money';
        case 'statement': return 'date';
        // botOnboarding: the statement upload lives on Bills, so there is no statement step to go back to.
        case 'payments': return skipStatement ? 'date' : 'statement';
        case 'reveal': return 'payments';
        case 'budget': return 'reveal';
        // The budget step only shows when there is money left to split (vnextHasBudgetStep).
        case 'save': return hasBudget ? 'budget' : 'reveal';
        default: return null;
    }
}

export const isVNextDraft = (draft: Pick<PlanDraft, 'variant'>) => draft.variant === 'vnext';

/** The budget step sits between the plan and Save only when there is money left to split. */
export const vnextHasBudgetStep = (outcome: Pick<PlanOutcome, 'kind' | 'left'> | null) =>
    !!outcome && (outcome.kind === 'positive' || outcome.kind === 'thin') && (outcome.left ?? 0) > 0;

/**
 * Why a vNext draft cannot be saved as it stands, or null. savePlan refuses
 * anything this names; the Reveal never offers a save in those states.
 */
export function vnextSaveProblem(draft: VNextDraftFields, today: string): MissingInput | 'amount' | null {
    const inputs = vnextInputs(draft, today);
    if (inputs.balance === null) return 'balance';
    if (inputs.dateProblem !== null) return 'date';
    if (inputs.reserveProblem !== null) return 'reserve';
    if (!isBillsAnswer(draft.billsAnswer) || (draft.billsAnswer === 'listed' && (draft.bills ?? []).length === 0)) return 'bills';
    if (inputs.payments.some((p) => !Number.isFinite(p.amount) || p.amount <= 0 || p.amount > BILL_MAX_AMOUNT || !planDate(p.due))) return 'amount';
    return null;
}

/**
 * A currency change clears only what belonged to the old currency: a typical
 * estimate is a GBP figure, so it goes back to "No amount yet" rather than
 * pass as a local cost. Amounts the person typed stay, shown beside the new
 * symbol where they can see and fix them.
 */
export function retuneBills(draft: Pick<PlanDraft, 'bills' | 'currencyCode'>, changes: Partial<PlanDraft>): Partial<PlanDraft> {
    const currencyChanged = changes.currencyCode !== undefined && changes.currencyCode !== draft.currencyCode;
    if (!currencyChanged || !(draft.bills ?? []).length || 'bills' in changes) return changes;
    return {
        ...changes,
        bills: (draft.bills ?? []).map((bill) => (bill.amountBasis === 'estimate' ? { ...bill, amount: null, amountBasis: null } : bill)),
    };
}
