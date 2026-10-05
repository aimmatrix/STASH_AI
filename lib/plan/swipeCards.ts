/**
 * lib/plan/swipeCards.ts
 *
 * The dormant "swipe" variant of the plan onboarding: five yes/no cards
 * between the date step and the reveal, then an "Anything else?" step. Pure
 * (no React, no storage, no network) so the flow, the draft reader, savePlan
 * and the tests all agree on what a card means.
 *
 * Ported from the lab prototype (stash-onboarding-lab, src/flows/swipe) and
 * nothing else: the card list, `paymentCount`, `prorate` and `defaultPence`.
 * The lab's plan maths is NOT here. The number on the reveal is the app's own
 * computePlan, fed by the payments these cards create:
 *
 *   payment card YES  -> PlanPayment rows (source 'manual', id 'swipe-<card>-<n>'),
 *                        one per month the period spans, the whole monthly
 *                        amount each, from a due date the student gives (the
 *                        sheet "When is it next due?"): that date is the first
 *                        occurrence and the series runs forward by calendar
 *                        months to the end date. They are DERIVED, never edited in place:
 *                        syncSwipePayments rebuilds them from the answers and
 *                        the current statement rows whenever either changes, so
 *                        a rescan that no longer finds the rent puts the rent
 *                        estimate back. The confirmed date is the permanent
 *                        calendar-month anchor (day-clamped from its original
 *                        day): a rebuild on a later day never re-anchors on
 *                        today, and an occurrence that has passed stays as an
 *                        overdue unpaid payment (computePlan counts those).
 *                        A statement's real rows (rent and bills alike) lower
 *                        ONLY the estimate occurrence whose monthly window they
 *                        fall in (the window ending on that occurrence's
 *                        date); a row outside [today, end date], or after the
 *                        last occurrence, lowers nothing. Statement rows are
 *                        never projected at any cadence.
 *   spending card YES -> a category budget line (Food / Transport /
 *                        Entertainment), the monthly amount pro-rated to the
 *                        period. savePlan writes them to category_budgets; they
 *                        never change the hero (the lab's rule too: spending
 *                        cards are what the student plans to spend OUT of it).
 *
 * Subscriptions are deliberately not a card: the statement scan finds them.
 * Money is held in pounds here (as everywhere in the draft) but every sum is
 * done in whole pence.
 */

import type { PlanDraft, PlanPayment, SwipeAnswer } from '../../components/onboarding/plan/types';
import { translateUiString } from '../i18n/translationStore';
import { planDate } from '../plannedCashflows';
import { STARTER_CATEGORIES, type StarterAmounts, type StarterCategory } from './planBudgetBuilder';
import { daysBetweenIso } from './planMath';

export type SwipeCardKind = 'payment' | 'spending';

export interface SwipeCard {
    id: string;
    emoji: string;
    /** English source; translated where rendered. */
    title: string;
    /** English source: what it covers, in a few words. */
    line: string;
    /** Typical UK student amount a month, in pence. */
    pence: number;
    kind: SwipeCardKind;
    /** The kind of PlanPayment a payment card creates. */
    paymentKind?: 'rent' | 'bill';
    /** The StarterAmounts line a spending card feeds. */
    category?: StarterCategory;
}

/** Order matters: it is the order the cards are shown in. */
export const SWIPE_CARDS: readonly SwipeCard[] = [
    { id: 'rent', emoji: '🏠', title: 'Rent', line: 'Your rent or halls', pence: 52900, kind: 'payment', paymentKind: 'rent' },
    { id: 'bills', emoji: '💡', title: 'Bills & phone', line: 'Energy, wifi, phone', pence: 8400, kind: 'payment', paymentKind: 'bill' },
    { id: 'groceries', emoji: '🛒', title: 'Food shopping', line: 'Groceries and the weekly shop', pence: 14600, kind: 'spending', category: 'Food' },
    { id: 'transport', emoji: '🚌', title: 'Getting around', line: 'Buses, trains, fuel', pence: 6700, kind: 'spending', category: 'Transport' },
    { id: 'going_out', emoji: '🎉', title: 'Eating out & nights out', line: 'Takeaways, drinks, going out', pence: 11000, kind: 'spending', category: 'Entertainment' },
];

export const SWIPE_CARD_COUNT = SWIPE_CARDS.length;

export function swipeCardById(id: string): SwipeCard | undefined {
    return SWIPE_CARDS.find(card => card.id === id);
}

/* --------------------------------------------------------------- the maths */

/** A month, for counting payments: 1-31 days is one payment, 32-62 two, 63-93 three... */
export const PAYMENT_PERIOD_DAYS = 31;

/**
 * How many times a monthly payment falls due in a period of `days`: one per
 * month or part of a month, so always at least one. Only the lab's typical
 * amount (defaultPence) uses it. The rows a YES makes are counted by stepping
 * forward from the due date the student gave, never from this guess (a period
 * from 1 Sep to 2 Oct with rent on the 2nd has two dues, not one).
 */
export function paymentCount(days: number): number {
    return Math.max(1, Math.ceil(days / PAYMENT_PERIOD_DAYS));
}

/** monthly x days / 30, to a whole pound, never below £1. Integer arithmetic: a tie rounds up. */
export function prorate(monthlyPence: number, days: number): number {
    const wholePounds = Math.floor((monthlyPence * days + 1500) / 3000);
    return Math.max(100, wholePounds * 100);
}

/**
 * What a card counts as in pence for a period of `days`: a payment in full for
 * each month the period spans (monthly x paymentCount), a spend pro-rated.
 */
export function defaultPence(card: { kind: SwipeCardKind; pence: number }, days: number): number {
    return card.kind === 'payment' ? card.pence * paymentCount(days) : prorate(card.pence, days);
}

/** Days from today to the end date, at least one (the app's rule: same-day or past means 1). */
export function periodDays(today: string, endDate: string): number {
    return Math.max(1, daysBetweenIso(today, endDate));
}

function toMinor(amount: number): number {
    return Math.round(amount * 100);
}

/* ------------------------------------------------------------------- dates */

function formatLocal(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

/**
 * The same day `n` calendar months later (earlier for a negative `n`),
 * clamped to the end of a shorter month (31 March plus one month is 30 April,
 * never 1 May). Local calendar dates only; a bare date string is never handed
 * to `new Date`.
 */
export function monthsAfterIso(iso: string, n: number): string {
    const parsed = planDate(iso);
    if (!parsed) return iso;
    const year = parsed.getFullYear();
    const month = parsed.getMonth() + n;
    const lastDay = new Date(year, month + 1, 0).getDate();
    return formatLocal(new Date(year, month, Math.min(parsed.getDate(), lastDay)));
}

/** The same day `n` calendar months earlier (day-clamped). */
export function monthsBeforeIso(iso: string, n: number): string {
    return monthsAfterIso(iso, -n);
}

/** `first`, then each following calendar month on the same day, while on or before `end`. Always at least `first`. */
export function datesForwardFrom(first: string, end: string): string[] {
    const dates = [first];
    for (let i = 1; i < 120; i++) {
        const next = monthsAfterIso(first, i);
        if (next > end) break;
        dates.push(next);
    }
    return dates;
}

/* ---------------------------------------------------------------- payments */

const SWIPE_ROW_PREFIX = 'swipe-';

export function swipeRowPrefix(cardId: string): string {
    return `${SWIPE_ROW_PREFIX}${cardId}-`;
}

export function isSwipeRow(payment: Pick<PlanPayment, 'id'>, cardId?: string): boolean {
    return payment.id.startsWith(cardId ? swipeRowPrefix(cardId) : SWIPE_ROW_PREFIX);
}

/** The payment card a swipe row (or a line still needing its amount, 'pending-<card>') belongs to. */
export function swipeCardOfPayment(payment: Pick<PlanPayment, 'id'>): SwipeCard | undefined {
    return SWIPE_CARDS.find(card => isSwipeRow(payment, card.id) || payment.id === `pending-${card.id}`);
}

function sortByDue(payments: PlanPayment[]): PlanPayment[] {
    // Ties keep their order (rent was answered before bills), so the list reads like the cards did.
    return [...payments].sort((a, b) => (a.due === b.due ? 0 : a.due < b.due ? -1 : 1));
}

/** The draft's payments without this card's swipe rows (or every swipe row). */
export function withoutSwipeRows(payments: PlanPayment[], cardId?: string): PlanPayment[] {
    return payments.filter(payment => !isSwipeRow(payment, cardId));
}

type SyncDraft = Pick<PlanDraft, 'payments' | 'swipeAnswers' | 'endDate'>;

/** The confirmed first due date of a card's series: the permanent anchor, never moved to today. */
function seriesFirst(answer: SwipeAnswer | undefined): string | undefined {
    return answer?.first && planDate(answer.first) ? answer.first : undefined;
}

/**
 * Which estimate occurrence each statement row (of the card's kind) falls in. Occurrence i owns
 * the monthly window that ends on its due date (and starts the day after the
 * previous occurrence; the first starts today). A row due outside
 * [today, end date], or after the last occurrence, covers none.
 */
function statementCoverage(
    statementRows: PlanPayment[],
    occurrences: string[],
    today: string,
    end: string,
): { index: number; minor: number; due: string }[] {
    const byIndex = new Map<number, { minor: number; due: string }>();
    for (const row of statementRows) {
        if (row.due < today || row.due > end) continue;
        const index = occurrences.findIndex(date => row.due <= date);
        if (index < 0) continue;
        const have = byIndex.get(index);
        byIndex.set(index, { minor: (have?.minor ?? 0) + toMinor(row.amount), due: have && have.due < row.due ? have.due : row.due });
    }
    return [...byIndex.entries()].sort((a, b) => a[0] - b[0]).map(([index, v]) => ({ index, ...v }));
}

/**
 * The swipe estimate rows, REBUILT from the answers and the current statement
 * rows (never deleted by a statement): the card's own series, forward from the
 * date the student gave, with each statement row of the card's kind (rent or
 * bill) lowering only the occurrence it falls in (floor 0 per occurrence; a
 * month the statement covers fully has no estimate row). Every other row
 * (statement, hand-typed) is passed through untouched. A card answered no, or
 * still without an amount or a date, has no rows.
 */
export function syncSwipePayments(draft: SyncDraft, today: string): PlanPayment[] {
    const base = withoutSwipeRows(draft.payments);
    const answers = draft.swipeAnswers;
    if (!answers) return base;
    const rows: PlanPayment[] = [...base];
    for (const card of SWIPE_CARDS) {
        const answer = answers[card.id];
        if (card.kind !== 'payment' || !answer?.yes || !card.paymentKind) continue;
        const first = seriesFirst(answer);
        if (answer.amount === undefined || !first) continue;
        const occurrences = datesForwardFrom(first, draft.endDate);
        const reduction = new Map<number, number>();
        const statementRows = base.filter(p => p.source === 'statement' && p.kind === card.paymentKind);
        for (const c of statementCoverage(statementRows, occurrences, today, draft.endDate)) reduction.set(c.index, c.minor);
        occurrences.forEach((due, i) => {
            const cut = reduction.get(i) ?? 0;
            const monthly = Math.max(0, toMinor(answer.amount ?? 0) - cut);
            if (monthly === 0) return;
            rows.push({
                id: `${swipeRowPrefix(card.id)}${String(i)}`,
                name: answer.name ?? (cut > 0 && card.paymentKind === 'bill' ? translateUiString('Other bills (estimate)') : translateUiString(card.title)),
                amount: monthly / 100,
                due,
                kind: card.paymentKind ?? 'other',
                source: 'manual',
            });
        });
    }
    return sortByDue(rows);
}

/** What a statement did to one month of the rent or bills estimate, for the plain lines on the extras step. */
export interface StatementNote {
    card: 'rent' | 'bills';
    /** What the statement found in that month, and what is left of that month's estimate. */
    found: number;
    left: number;
    /** The earliest statement row's due date in that month. */
    due: string;
}

export function statementNotes(draft: Pick<PlanDraft, 'payments' | 'swipeAnswers' | 'endDate'>, today: string): StatementNote[] {
    const notes: StatementNote[] = [];
    for (const card of SWIPE_CARDS) {
        const answer = draft.swipeAnswers?.[card.id];
        const first = seriesFirst(answer);
        if (card.kind !== 'payment' || !answer?.yes || answer.amount === undefined || !first) continue;
        const statementRows = draft.payments.filter(p => p.source === 'statement' && p.kind === card.paymentKind);
        for (const c of statementCoverage(statementRows, datesForwardFrom(first, draft.endDate), today, draft.endDate)) {
            notes.push({ card: card.paymentKind === 'rent' ? 'rent' : 'bills', found: c.minor / 100, left: Math.max(0, toMinor(answer.amount) - c.minor) / 100, due: c.due });
        }
    }
    return notes;
}

/* ----------------------------------------------------------------- answers */

/** Number of leading cards answered. Answers are always given in card order. */
export function answeredCount(answers: Record<string, SwipeAnswer> | undefined): number {
    let n = 0;
    while (n < SWIPE_CARDS.length && answers?.[SWIPE_CARDS[n].id] !== undefined) n++;
    return n;
}

/** Shape check for anything read back from storage. Unknown ids and bad values are dropped, never the draft. */
export function sanitizeSwipeAnswers(value: unknown): Record<string, SwipeAnswer> | undefined {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
    const out: Record<string, SwipeAnswer> = {};
    for (const card of SWIPE_CARDS) {
        const raw = (value as Record<string, unknown>)[card.id];
        if (!raw || typeof raw !== 'object') continue;
        const { yes, amount, first, name } = raw as Record<string, unknown>;
        if (typeof yes !== 'boolean') continue;
        if (!yes) { out[card.id] = { yes: false }; continue; }
        const answer: SwipeAnswer = { yes: true };
        if (typeof amount === 'number' && Number.isFinite(amount) && amount > 0 && amount <= 10_000_000) answer.amount = amount;
        if (card.kind === 'payment') {
            if (typeof first === 'string' && planDate(first)) answer.first = first;
            if (typeof name === 'string' && name.trim() && name.trim().length <= 120) answer.name = name.trim();
        }
        out[card.id] = answer;
    }
    return Object.keys(out).length ? out : undefined;
}

/** The answers were made for another end date or currency: their amounts and dates no longer fit. */
export function isSwipeStale(draft: Pick<PlanDraft, 'swipeAnswers' | 'swipeFor' | 'endDate' | 'currencyCode'>): boolean {
    if (!draft.swipeAnswers || Object.keys(draft.swipeAnswers).length === 0) return false;
    return !draft.swipeFor || draft.swipeFor.endDate !== draft.endDate || draft.swipeFor.currencyCode !== draft.currencyCode;
}

/**
 * Draft changes that forget every card answer. The rows they made go with
 * them at the next sync (the flow runs one on every change to the answers).
 */
export function clearSwipe(): Partial<PlanDraft> {
    return { swipeAnswers: undefined, swipeFor: undefined };
}

type SwipeDraft = Pick<PlanDraft, 'swipeAnswers' | 'swipeFor' | 'endDate' | 'currencyCode'>;

/**
 * The draft changes for one swipe. GBP is the only currency the typical
 * amounts are right for: any other starts a YES with no amount, which the
 * extras screen makes the student type (together with the date, for a
 * payment). A payment YES in pounds comes with the first due date the student
 * confirmed (`ctx.first`). No rows are made here; the sync that follows every
 * change to the answers builds them.
 */
export function answerCard(
    draft: SwipeDraft,
    card: SwipeCard,
    yes: boolean,
    ctx: { today: string; first?: string },
): Partial<PlanDraft> {
    const answers: Record<string, SwipeAnswer> = { ...(draft.swipeAnswers ?? {}) };
    if (!yes) answers[card.id] = { yes: false };
    else if (draft.currencyCode !== 'GBP') answers[card.id] = { yes: true };
    else if (card.kind === 'payment') answers[card.id] = { yes: true, amount: card.pence / 100, ...(ctx.first ? { first: ctx.first } : {}) };
    else answers[card.id] = { yes: true, amount: defaultPence(card, periodDays(ctx.today, draft.endDate)) / 100 };
    return {
        swipeAnswers: answers,
        swipeFor: { endDate: draft.endDate, currencyCode: draft.currencyCode },
    };
}

/** Takes back the most recent answer. */
export function undoLastCard(draft: SwipeDraft): Partial<PlanDraft> {
    const count = answeredCount(draft.swipeAnswers);
    if (count === 0) return {};
    const answers = { ...draft.swipeAnswers };
    delete answers[SWIPE_CARDS[count - 1].id];
    const empty = Object.keys(answers).length === 0;
    return { swipeAnswers: empty ? undefined : answers, swipeFor: empty ? undefined : draft.swipeFor };
}

/**
 * The student fixed a payment card's series in the payment sheet (or typed the
 * amount and date it was missing): `amount` is the monthly amount and `first`
 * the first due date, from which the series runs forward. When the row they
 * edited is a bills occurrence a statement had lowered, what it was lowered by
 * is added back, so the estimate (not the remainder) is what is stored.
 */
export function editSeries(
    draft: Pick<PlanDraft, 'swipeAnswers'>,
    card: SwipeCard,
    entry: { amount: number; due: string; name: string },
    row?: Pick<PlanPayment, 'id' | 'amount'>,
): Partial<PlanDraft> {
    const before = draft.swipeAnswers?.[card.id]?.amount;
    const addBack = row && isSwipeRow(row, card.id) && before !== undefined
        ? Math.max(0, toMinor(before) - toMinor(row.amount)) : 0;
    const amount = (toMinor(entry.amount) + addBack) / 100;
    const name = entry.name.trim();
    const own = translateUiString(card.title);
    const answer: SwipeAnswer = { yes: true, amount, first: entry.due };
    // A name left as the card's own (or the generated "Other bills (estimate)") stays unset.
    if (name && name !== own && name !== translateUiString('Other bills (estimate)')) answer.name = name;
    return { swipeAnswers: { ...draft.swipeAnswers, [card.id]: answer } };
}

/**
 * The draft changes for taking one payment out. A swipe row takes its whole
 * estimate with it (the answer becomes no; rows are rebuilt from answers, so
 * nothing else would stick). Any other row only leaves the list.
 */
export function removePayment(draft: Pick<PlanDraft, 'payments' | 'swipeAnswers'>, payment: PlanPayment): Partial<PlanDraft> {
    const payments = draft.payments.filter(x => x.id !== payment.id);
    const card = SWIPE_CARDS.find(c => isSwipeRow(payment, c.id));
    if (!card) return { payments };
    return { payments: withoutSwipeRows(payments, card.id), swipeAnswers: { ...draft.swipeAnswers, [card.id]: { yes: false } } };
}

/** A new amount for a card's line (typed), or `null` to take the line out (the answer becomes no). */
export function setCardAmount(draft: Pick<PlanDraft, 'swipeAnswers'>, card: SwipeCard, amount: number | null): Partial<PlanDraft> {
    return {
        swipeAnswers: { ...draft.swipeAnswers, [card.id]: amount === null ? { yes: false } : { yes: true, amount } },
    };
}

/* ------------------------------------------------------------- the budget */

/**
 * The category budget savePlan writes: the YES spending cards' amounts on
 * their StarterAmounts lines, every other line 0. Always all four lines.
 */
export function swipeCategoryBudget(draft: Pick<PlanDraft, 'swipeAnswers'>): StarterAmounts {
    const minor = Object.fromEntries(STARTER_CATEGORIES.map(({ category }) => [category, 0])) as Record<StarterCategory, number>;
    for (const card of SWIPE_CARDS) {
        const answer = draft.swipeAnswers?.[card.id];
        if (card.kind !== 'spending' || !card.category || !answer?.yes || answer.amount === undefined) continue;
        minor[card.category] += toMinor(answer.amount);
    }
    return Object.fromEntries(STARTER_CATEGORIES.map(({ category }) => [category, minor[category] / 100])) as StarterAmounts;
}

/* ------------------------------------------------------------ extras lines */

export type ExtrasLine =
    /** A row that is not a swipe estimate: statement, hand-typed. */
    | { kind: 'payment'; payment: PlanPayment }
    /** A payment card's estimate: every occurrence, as one line. */
    | { kind: 'series'; card: SwipeCard; rows: PlanPayment[] }
    | { kind: 'budget'; card: SwipeCard; amount: number }
    /** A YES with no amount yet (non-GBP): the student has to type one. */
    | { kind: 'pending'; card: SwipeCard };

/** Cards answered YES that still need an amount. */
export function pendingCards(draft: Pick<PlanDraft, 'payments' | 'swipeAnswers'>): SwipeCard[] {
    return SWIPE_CARDS.filter(card => {
        const answer = draft.swipeAnswers?.[card.id];
        if (!answer?.yes) return false;
        if (card.kind === 'payment') {
            return answer.amount === undefined || !answer.first;
        }
        return answer.amount === undefined;
    });
}

/** Everything the extras screen lists: pending cards, then payments and estimate series by date, then the spending lines. */
export function extrasLines(draft: Pick<PlanDraft, 'payments' | 'swipeAnswers'>): ExtrasLine[] {
    const lines: ExtrasLine[] = pendingCards(draft).map(card => ({ kind: 'pending', card }));
    const dated: { due: string; line: ExtrasLine }[] = [];
    for (const payment of withoutSwipeRows(draft.payments)) dated.push({ due: payment.due, line: { kind: 'payment', payment } });
    for (const card of SWIPE_CARDS) {
        const rows = draft.payments.filter(payment => isSwipeRow(payment, card.id));
        if (rows.length === 0) continue;
        dated.push({
            due: rows[0].due,
            line: { kind: 'series', card, rows },
        });
    }
    dated.sort((a, b) => (a.due === b.due ? 0 : a.due < b.due ? -1 : 1));
    for (const { line } of dated) lines.push(line);
    for (const card of SWIPE_CARDS) {
        const answer = draft.swipeAnswers?.[card.id];
        if (card.kind === 'spending' && answer?.yes && answer.amount !== undefined) {
            lines.push({ kind: 'budget', card, amount: answer.amount });
        }
    }
    return lines;
}
