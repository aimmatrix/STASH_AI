// lib/budgetPlan.ts
//
// "Build from spending", end to end and pure: the loaded inputs
// (lib/budgetInputs.ts) → proposed monthly limits, why each one is what it is,
// what was protected, what needs checking, and what is due before payday. The
// budget editor (components/EditBudgetModal.tsx) only loads, calls this and
// shows the result; nothing is saved here. Deterministic: no AI, no clock but
// `inputs.now`. Review: docs/reviews/build-from-spending-review-and-proposal-2026-10-30.md.
//
// The order (the review's calculation contract):
//   1. every commitment in the home currency, unresolved ones named;
//   2. their past payments matched and taken out of spending;
//   3. ordinary spending from the months that were actually logged;
//   4. commitments and essentials protected (buildBudgetFromAudit);
//   5. what is left goes to flexible spending, goals and savings, cuts named;
//   6. the payment window: bills and essentials before payday vs the money now.
// Every sentence is a fixed English source (BUDGET_PLAN_NOTES) the editor
// translates before filling in its values (constants/i18n/budgetNotesStrings.ts).

import { currencyMinorUnitFactor, roundMoney } from '../constants/Currencies';
import {
    budgetCommitmentsFromInputs,
    buildPaymentWindow,
    type BudgetBuildInputs,
    type BudgetCommitment,
    type ChargeMatch,
    type PaymentWindow,
    type PossibleMatch,
    type UnresolvedCommitment,
} from './budgetInputs';
import {
    auditSpending,
    bucketForCategory,
    BUILD_FROM_SPENDING_NOTES,
    buildBudgetFromAudit,
    budgetToCategoryLimits,
    moneyText,
    type NotePart,
    type SpendingAudit,
} from './spendingAudit';
import { BUDGET_PLAN_NOTES } from './budgetPlanNotes';
import { dayKeyFromNumber, localDayNumber } from '../utils/calendarDays';

export { BUDGET_PLAN_NOTES };

export type BudgetPlanStatus = 'no_history' | 'need_more_history' | 'over_income' | 'ready';

export interface BudgetPlan {
    status: BudgetPlanStatus;
    /** Every category → proposed monthly limit (home currency); null without a proposal. */
    limits: Record<string, number> | null;
    /** The builder's note (what changed, savings, goal gap). */
    adviceParts: NotePart[];
    /** Things to look at before saving: unresolved bills, likely or possible
     *  matches, a payment to confirm, stale history, estimated income. Shown, never
     *  tucked away. */
    checks: NotePart[];
    /** One line about the money before payday (null when nothing is due and no cash is known). */
    windowNote: NotePart | null;
    /** "How this was worked out": income, coverage, matches, rates. */
    evidence: NotePart[];
    /** Why each proposed limit is what it is. */
    reasons: Record<string, NotePart>;
    commitments: BudgetCommitment[];
    committedMonthly: Record<string, number>;
    matches: ChargeMatch[];
    possible: PossibleMatch[];
    unresolved: UnresolvedCommitment[];
    window: PaymentWindow;
    audit: SpendingAudit;
    /** Evidence is thin, stale or the income is only estimated. */
    provisional: boolean;
    /** Every required bill was resolved; without it nothing claims the plan fits. */
    validated: boolean;
    /** Essentials and bills in the plan, biggest first (what a shortfall is made of). */
    essentials: { category: string; amount: number }[];
}

export interface BudgetPlanRequest {
    inputs: BudgetBuildInputs;
    /** The limits the plan starts from (the editor's form when the build began). */
    currentBudgets: Record<string, number>;
    /** profiles.monthly_income; 0 = unknown (the audit may estimate it). */
    monthlyIncome: number;
    /** Personal dated goals' monthly need, home currency. */
    monthlyGoalsNeed: number;
    currencySymbol: string;
    /** The canonical categories the editor shows. */
    categories: readonly string[];
    /** Formats a calendar day for the notes ('YYYY-MM-DD' → '6 Nov'). */
    formatDate?: (isoDay: string) => string;
}

/** Plan a budget from loaded inputs. Pure. */
export function planBudgetFromSpending(req: BudgetPlanRequest): BudgetPlan {
    const { inputs } = req;
    const ccy = inputs.homeCurrency;
    const fmt = (n: number) => `${req.currencySymbol}${moneyText(Math.max(0, n), ccy)}`;
    // A balance can be below zero: an overdraft is never shown as £0.
    const fmtSigned = (n: number) => (roundMoney(n, ccy) < 0 ? `-${fmt(-n)}` : fmt(n));
    const date = req.formatDate ?? ((d: string) => d);
    const N = BUDGET_PLAN_NOTES;

    // 1–2. Commitments, their categories and past payments.
    const collected = budgetCommitmentsFromInputs(inputs);
    const { commitments, committedMonthly, matches, possible, chargeIds } = collected;
    const until = collected.windowEnd;
    const untilIsPayday = collected.untilIsPayday;
    const nameOf = new Map(commitments.map(c => [c.id, c.name]));

    // 3. Ordinary spending, from logged months only.
    const audit = auditSpending(inputs.transactions, {
        monthlyIncome: req.monthlyIncome,
        currencySymbol: req.currencySymbol,
        currencyCode: ccy,
        analysisStart: inputs.historyStart,
        analysisEnd: inputs.now.toISOString(),
        commitmentChargeIds: chargeIds,
    });

    // What to check, whatever the outcome below.
    const checks: NotePart[] = [];
    const rateNames = collected.unresolved.filter(u => u.reason === 'needs_exchange_rate').map(u => u.name || u.currency || '?');
    if (rateNames.length > 0) checks.push({ text: N.needsChecking, tokens: { '{names}': rateNames.join(', ') } });
    for (const u of collected.unresolved.filter(x => x.reason === 'invalid')) {
        checks.push({ text: N.noDueDate, tokens: { '{name}': u.name } });
    }
    for (const m of matches.filter(x => x.basis === 'amount' || x.basis === 'previous')) {
        checks.push({ text: N.matchedByAmount, tokens: { '{merchant}': m.merchant, '{bill}': nameOf.get(m.commitmentId) ?? '' } });
    }
    for (const p of possible) {
        checks.push({ text: N.possibleDuplicate, tokens: { '{bill}': nameOf.get(p.commitmentId) ?? '', '{merchant}': p.merchants.join(', ') } });
    }
    // Two bills that look alike are both in the plan until the user says otherwise.
    for (const { ids: [a, b] } of collected.inventory.possibleDuplicates ?? []) {
        const first = nameOf.get(a);
        const second = nameOf.get(b);
        if (first != null && second != null) checks.push({ text: N.possibleSameBill, tokens: { '{first}': first, '{second}': second } });
    }
    for (const charge of audit.provisionalCharges ?? []) {
        // No payee: name the day instead ("payment to Housing" read as nonsense).
        const named = !!charge.name?.trim();
        checks.push({
            text: charge.treatment === 'monthly'
                ? (named ? N.regularBill : N.regularBillNoName)
                : (named ? N.spreadBill : N.spreadBillNoName),
            tokens: named
                ? { '{amount}': fmt(charge.amount), '{name}': charge.name }
                : { '{amount}': fmt(charge.amount), '{date}': date(localDay(charge.date)) },
            sourceTokens: { '{category}': charge.category },
        });
    }
    if (audit.coverage?.stale && audit.coverage.lastRecordAt) {
        checks.push({ text: N.stale, tokens: { '{date}': date(localDay(audit.coverage.lastRecordAt)) } });
    }
    if (audit.incomeBasis?.source === 'history_irregular') {
        checks.push({ text: N.incomeIrregular, tokens: { '{amount}': fmt(audit.income) } });
    } else if (audit.incomeBasis?.source === 'history') {
        checks.push({ text: N.incomeEstimated, tokens: { '{amount}': fmt(audit.income) } });
    }

    const evidence = evidenceLines({ audit, commitments, matches, nameOf, inputs, fmt, fmtSigned, date, N });
    const hasExistingPlan = Object.entries(req.currentBudgets).some(([, amount]) => Number(amount) > 0);
    // Limits of their own, not just the bills: a saved bills-only plan (each
    // limit its bills) is not one, or saving it once would let a handful of
    // purchases set everyday limits.
    const hasOwnPlan = Object.entries(req.currentBudgets).some(([category, amount]) =>
        category !== 'Savings' && Number(amount) > 0 && Math.abs(Number(amount) - (committedMonthly[category] ?? 0)) > 0.5);
    const validated = collected.unresolved.length === 0;
    const base = {
        checks, evidence, commitments, committedMonthly, matches, possible,
        unresolved: collected.unresolved, audit, validated,
        essentials: [] as { category: string; amount: number }[],
    };
    const emptyWindow = (essentialMonthly: number) => buildPaymentWindow({
        commitments, funding: collected.inventory.funding, now: inputs.now, until, untilIsPayday,
        cash: inputs.cash, essentialMonthly, homeCurrency: ccy,
    });
    const noteCtx = { fmt, fmtSigned, date, N, validated };
    // Without a plan the window can still say a bill does not fit, never that it all does.
    const warningOnly = (w: PaymentWindow) => windowNoteOf(w, { ...noteCtx, claimFits: false });

    const hasBills = commitments.some(c => c.monthly > 0);
    if (!audit.hasData && !hasBills && !hasExistingPlan) {
        const window = emptyWindow(0);
        return { ...base, status: 'no_history', limits: null, adviceParts: [{ text: BUILD_FROM_SPENDING_NOTES.noHistory }], windowNote: warningOnly(window), reasons: {}, window, provisional: true };
    }
    // Thin history and no plan of their own: everyday limits from a handful of
    // purchases would be guesses, so the plan covers the bills it knows (or says
    // it needs more history when there are none).
    const billsOnly = !audit.hasSufficientData && !hasOwnPlan;
    if (billsOnly && !hasBills) {
        const window = emptyWindow(0);
        return {
            ...base,
            status: 'need_more_history',
            limits: null,
            adviceParts: [audit.transactionCount === 1
                ? { text: BUILD_FROM_SPENDING_NOTES.needMoreHistoryOne }
                : { text: BUILD_FROM_SPENDING_NOTES.needMoreHistory, tokens: { '{count}': String(audit.transactionCount) } }],
            windowNote: warningOnly(window),
            reasons: {},
            window,
            provisional: true,
        };
    }

    // 4–5. Protect, then allocate.
    const auditForBuild: SpendingAudit = billsOnly
        ? { ...audit, byCategory: [], buckets: { needs: 0, wants: 0, savings: 0 } }
        : audit;
    const budget = buildBudgetFromAudit(auditForBuild, {
        currencySymbol: req.currencySymbol,
        currencyCode: ccy,
        currentBudgets: req.currentBudgets,
        committedMonthly,
        commitmentsSeparateFromSpending: true,
        monthlyGoalsNeed: req.monthlyGoalsNeed,
        keepSavedLimits: hasExistingPlan,
    });
    // Without every bill resolved, or with no everyday costs in the plan (bills
    // only), nothing may claim the spending fits or money is spare.
    let adviceParts: NotePart[] = validated && !billsOnly
        ? budget.adviceParts
        : budget.adviceParts.filter(p => p.text !== BUILD_FROM_SPENDING_NOTES.fits && p.text !== BUILD_FROM_SPENDING_NOTES.spare);
    if (billsOnly) adviceParts = [{ text: N.billsOnly }, ...adviceParts.slice(1)];
    const provisional = billsOnly || audit.confidence === 'low' || !!audit.coverage?.stale || audit.incomeWasEstimated;

    // Everything that cannot move: essentials, and the bills in flexible lines
    // (a subscription), so the list adds up to the gap the note names.
    base.essentials = [...budget.needs.breakdown, ...budget.wants.breakdown]
        .filter(line => line.amount > 0)
        .map(line => ({ category: line.category, amount: line.amount }))
        .sort((a, b) => b.amount - a.amount || a.category.localeCompare(b.category));
    if (audit.income > 0 && budget.needs.amount + budget.wants.amount > audit.income + 0.01) {
        const needsMonthly = budget.needs.breakdown
            .reduce((sum, line) => sum + Math.max(0, line.amount - (committedMonthly[line.category] ?? 0)), 0);
        const window = emptyWindow(needsMonthly);
        return { ...base, status: 'over_income', limits: null, adviceParts, windowNote: warningOnly(window), reasons: {}, window, provisional };
    }

    const raw = budgetToCategoryLimits(budget);
    const limits: Record<string, number> = {};
    for (const name of req.categories) limits[name] = roundMoney(raw[name] ?? 0, ccy);

    // 6. Before payday: bills plus everyday essentials (what each essentials line
    // holds beyond its bills), against the money there now.
    const essentialMonthly = req.categories
        .filter(c => bucketForCategory(c) === 'needs')
        .reduce((sum, c) => sum + Math.max(0, (limits[c] ?? 0) - (committedMonthly[c] ?? 0)), 0);
    const window = emptyWindow(essentialMonthly);

    return {
        ...base,
        status: 'ready',
        limits,
        adviceParts,
        // A bills-only plan has no everyday costs in it: no "leaving" claim.
        windowNote: windowNoteOf(window, { ...noteCtx, claimFits: !billsOnly }),
        reasons: reasonsFor({ limits, req, audit, committedMonthly, savings: budget.savings.amount, income: audit.income, fmt, N }),
        window,
        provisional,
    };
}

/**
 * What a plan's checks concluded, besides its limits (re-review 2026-10-31,
 * R1/R2). A suggestion in the form keeps the one it was shown with; Save
 * compares a fresh plan's with it, because income, a bill that cannot be
 * checked, an unreadable balance or a new shortfall before payday can all
 * change while every limit stays the same.
 */
export interface PlanCheckState {
    status: BudgetPlanStatus;
    /** The income the plan used (profile; 0 = not set). */
    income: number;
    /** Personal dated goals' monthly need. */
    goalsNeed: number;
    unresolved: UnresolvedCommitment[];
    cashKnown: boolean;
    shortfall: PaymentWindow['shortfall'];
}

export function planCheckState(plan: BudgetPlan, basis: { income: number; goalsNeed: number }): PlanCheckState {
    return {
        status: plan.status,
        income: Math.max(0, basis.income || 0),
        goalsNeed: Math.max(0, basis.goalsNeed || 0),
        unresolved: plan.unresolved,
        cashKnown: plan.window.cash != null,
        shortfall: plan.window.shortfall,
    };
}

/** One thing that changed for the worse (or changed an assumption) since `before`. */
export type PlanCheckChange =
    | { kind: 'income'; from: number; to: number }
    | { kind: 'goals'; from: number; to: number }
    /** It was a plan; now it is not (over income, say). */
    | { kind: 'not_ready' }
    /** Required bills that can no longer be checked. */
    | { kind: 'unresolved'; added: UnresolvedCommitment[] }
    /** The balance could be read before and cannot now. */
    | { kind: 'cash_unknown' }
    /** A shortfall before payday that is new, earlier or bigger. */
    | { kind: 'shortfall' };

/**
 * What a fresh plan's checks say that `before`'s did not. Improvements (a
 * shortfall gone, a bill now resolved) need no review. Goal needs drift by a few
 * pence a day as a deadline nears, so only a change of at least one unit and 5%
 * counts; income only moves when someone changes it, so any change counts.
 */
export function planCheckChanges(before: PlanCheckState, after: PlanCheckState, homeCurrency: string): PlanCheckChange[] {
    const tolerance = 0.5 / currencyMinorUnitFactor(homeCurrency);
    const changes: PlanCheckChange[] = [];
    if (Math.abs(after.income - before.income) > tolerance) changes.push({ kind: 'income', from: before.income, to: after.income });
    if (Math.abs(after.goalsNeed - before.goalsNeed) >= Math.max(1, before.goalsNeed * 0.05)) {
        changes.push({ kind: 'goals', from: before.goalsNeed, to: after.goalsNeed });
    }
    if (before.status === 'ready' && after.status !== 'ready') changes.push({ kind: 'not_ready' });
    const known = new Set(before.unresolved.map(u => u.id));
    const added = after.unresolved.filter(u => !known.has(u.id));
    if (added.length > 0) changes.push({ kind: 'unresolved', added });
    if (before.cashKnown && !after.cashKnown) changes.push({ kind: 'cash_unknown' });
    const was = before.shortfall;
    const now = after.shortfall;
    if (now && (!was || now.date < was.date || now.amount > was.amount + Math.max(1, was.amount * 0.05))) {
        changes.push({ kind: 'shortfall' });
    }
    return changes;
}

type Notes = typeof BUDGET_PLAN_NOTES;

/** 'YYYY-MM-DD' of an instant in the person's own day (a 00:30 BST check is that day, not yesterday's UTC). */
function localDay(iso: string): string {
    if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
    const d = new Date(iso);
    return Number.isFinite(d.getTime()) ? dayKeyFromNumber(localDayNumber(d)) : iso.slice(0, 10);
}

function windowNoteOf(
    w: PaymentWindow,
    ctx: { fmt: (n: number) => string; fmtSigned: (n: number) => string; date: (d: string) => string; N: Notes; validated: boolean; claimFits?: boolean },
): NotePart | null {
    const { fmt, date, N } = ctx;
    const payday = w.untilIsPayday;
    if (w.cash == null) {
        if (w.billsDue <= 0) return null;
        return { text: payday ? N.windowNoCash : N.windowNoCash30, tokens: { '{bills}': fmt(w.billsDue) } };
    }
    if (w.shortfall) {
        return w.shortfall.name
            ? { text: payday ? N.windowShortNamed : N.windowShortNamed30, tokens: { '{amount}': fmt(w.shortfall.amount), '{date}': date(w.shortfall.date), '{name}': w.shortfall.name } }
            : { text: payday ? N.windowShort : N.windowShort30, tokens: { '{amount}': fmt(w.shortfall.amount) } };
    }
    // An unchecked bill could be the one that does not fit, and a plan without
    // everyday costs cannot say what is left: claim nothing more.
    if (!ctx.validated || ctx.claimFits === false) return null;
    if ((w.left ?? 0) < 1) return { text: payday ? N.windowTight : N.windowTight30 };
    // "about" is an estimate: whole units, never pennies.
    const tokens = { '{cash}': ctx.fmtSigned(w.cash), '{bills}': fmt(w.billsDue), '{essentials}': fmt(Math.round(w.essentials)), '{left}': fmt(w.left ?? 0) };
    return payday
        ? { text: N.windowFits, tokens: { ...tokens, '{date}': date(w.until) } }
        : { text: N.windowFits30, tokens };
}

function reasonsFor(ctx: {
    limits: Record<string, number>;
    req: BudgetPlanRequest;
    audit: SpendingAudit;
    committedMonthly: Record<string, number>;
    savings: number;
    income: number;
    fmt: (n: number) => string;
    N: Notes;
}): Record<string, NotePart> {
    const { limits, req, audit, committedMonthly, fmt, N } = ctx;
    const variable = new Map(audit.byCategory.map(c => [c.category, c.monthlyAvg]));
    const provisional = new Map<string, number>();
    for (const p of audit.provisionalCharges ?? []) {
        if (p.treatment === 'monthly') provisional.set(p.category, (provisional.get(p.category) ?? 0) + p.amount);
    }
    const out: Record<string, NotePart> = {};
    for (const category of req.categories) {
        const to = limits[category] ?? 0;
        const saved = Math.max(0, Number(req.currentBudgets[category]) || 0);
        if (Math.abs(to - saved) < 0.005) continue;
        if (category === 'Savings') {
            // Lowered (to nothing too) only ever because the plan did not fit.
            if (saved > 0 && to + 0.5 < saved) out[category] = { text: N.reasonBelowSetIncome, tokens: { '{amount}': fmt(saved) } };
            else if (to > 0) out[category] = { text: N.reasonSavings, tokens: { '{amount}': fmt(to) } };
            continue;
        }
        const committed = committedMonthly[category] ?? 0;
        const usual = (variable.get(category) ?? 0) + committed;
        if (to + 0.5 < usual) {
            out[category] = { text: ctx.savings > 0.5 ? N.reasonCutSavings : N.reasonCutIncome };
        } else if (to + 0.5 < saved) {
            // Below the limit they set, not below any spending.
            out[category] = { text: ctx.savings > 0.5 ? N.reasonBelowSetSavings : N.reasonBelowSetIncome, tokens: { '{amount}': fmt(saved) } };
        } else if ((provisional.get(category) ?? 0) > 0) {
            out[category] = { text: N.reasonProvisional, tokens: { '{amount}': fmt(provisional.get(category) ?? 0) } };
        } else if (committed > 0) {
            out[category] = { text: N.reasonCommitted, tokens: { '{amount}': fmt(committed) } };
        } else if (saved > 0 && Math.abs(to - saved) < 0.5) {
            out[category] = { text: N.reasonKept };
        } else if ((variable.get(category) ?? 0) > 0) {
            out[category] = { text: N.reasonSpending, tokens: { '{amount}': fmt(variable.get(category) ?? 0) } };
        }
    }
    return out;
}

function evidenceLines(ctx: {
    audit: SpendingAudit;
    commitments: BudgetCommitment[];
    matches: ChargeMatch[];
    nameOf: Map<string, string>;
    inputs: BudgetBuildInputs;
    fmt: (n: number) => string;
    fmtSigned: (n: number) => string;
    date: (d: string) => string;
    N: Notes;
}): NotePart[] {
    const { audit, commitments, matches, nameOf, inputs, fmt, date, N } = ctx;
    const lines: NotePart[] = [];
    const source = audit.incomeBasis?.source ?? (audit.income > 0 ? 'profile' : 'none');
    if (source === 'profile') lines.push({ text: N.evidenceIncomeProfile, tokens: { '{amount}': fmt(audit.income) } });
    else if (source === 'none') lines.push({ text: N.evidenceIncomeNone });
    else lines.push({ text: N.evidenceIncomeHistory, tokens: { '{amount}': fmt(audit.income) } });
    for (const c of [...commitments].filter(x => x.monthly > 0).sort((a, b) => b.monthly - a.monthly)) {
        // A catch-up amount says what it is catching up to (a one-off saved
        // toward included), before a finite plan's last payment.
        lines.push(c.savingFor
            ? { text: N.evidenceCommitmentSaving, tokens: { '{name}': c.name, '{monthly}': fmt(c.monthly), '{amount}': fmt(c.savingFor.amount), '{date}': date(c.savingFor.due) } }
            : c.endsOn && Number.isFinite(c.remaining)
                ? { text: N.evidenceCommitmentEnds, tokens: { '{name}': c.name, '{monthly}': fmt(c.monthly), '{date}': date(c.endsOn) } }
                : { text: N.evidenceCommitment, tokens: { '{name}': c.name, '{monthly}': fmt(c.monthly), '{date}': date(c.nextDue) } });
    }
    for (const m of matches.filter(x => x.basis === 'name')) {
        lines.push({ text: N.evidenceMatched, tokens: { '{merchant}': m.merchant, '{bill}': nameOf.get(m.commitmentId) ?? '' } });
    }
    if (audit.coverage && audit.coverage.windowMonths > 0) {
        lines.push({ text: N.evidenceCoverage, tokens: { '{observed}': String(audit.coverage.observedMonths), '{window}': String(audit.coverage.windowMonths) } });
    }
    if (inputs.cash != null) lines.push({ text: N.evidenceCash, tokens: { '{cash}': ctx.fmtSigned(inputs.cash) } });
    if (inputs.ratesCheckedAt) {
        for (const [currency, rate] of inputs.rates) {
            lines.push({ text: N.evidenceRate, tokens: { '{currency}': currency, '{rate}': String(Number(rate.toPrecision(4))), '{date}': date(localDay(inputs.ratesCheckedAt)) } });
        }
    }
    return lines;
}
