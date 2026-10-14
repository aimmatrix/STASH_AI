import type { PlanDraft, PlanPayment, SwipeAnswer } from '../../components/onboarding/plan/types';
import { calendarDaysBetweenKeys } from '../../utils/calendarDays';
import { translateUiString } from '../i18n/translationStore';
import { addDaysIso } from './planMath';
import { looksLikeSubscription } from '../scanParsing';
import { SWIPE_CARDS, withoutSwipeRows, type SwipeCard } from './swipeCards';
import { STARTER_CATEGORIES, type StarterAmounts, type StarterCategory } from './planBudgetBuilder';

export interface HabitCard extends Omit<SwipeCard, 'paymentKind'> { question: string; paymentKind?: PlanPayment['kind'] }
const original = (id: string) => SWIPE_CARDS.find(card => card.id === id)!;
export const HABIT_CARDS: readonly HabitCard[] = [
    { ...original('going_out'), question: 'Do you ever eat out or get takeaway?', line: 'Even now and then counts: cafés, takeaways, nights out' },
    { ...original('groceries'), question: 'Do you buy your own food?' },
    { ...original('transport'), question: 'Do you pay to get around?', line: 'Bus, train or fuel' },
    { id: 'subscriptions', emoji: '🎧', title: 'Subscriptions', line: 'Music, TV, the gym', question: 'Do you pay for apps or streaming?', pence: 1300, kind: 'payment', paymentKind: 'other' },
    { ...original('bills'), question: 'Do you pay bills?', line: 'Energy, wifi, your phone' },
    { ...original('rent'), question: 'Do you pay rent?', line: 'Your home or shared place' },
];
export const HABIT_SCREEN_ORDER = ['welcome', 'swipe', 'currency', 'money', 'date', 'reveal', 'save'] as const;
export const HABIT_MAX_DAYS = 26 * 7;
export const habitCount = (answers?: Record<string, SwipeAnswer>) => {
    let index = 0;
    while (index < HABIT_CARDS.length && answers?.[HABIT_CARDS[index].id]) index++;
    return index;
};
export const isHabitDraft = (draft: Pick<PlanDraft, 'variant' | 'swipeVersion'>) => draft.variant === 'swipe' && draft.swipeVersion === 3;

/** Spending is in whole currency units, matching the v3 sliders. */
export function habitSpendDefault(monthlyPence: number, days: number): number {
    return Math.round(monthlyPence * days / 3044);
}
export interface HabitRow {
    card: HabitCard;
    unit: number | null;
    total: number;
    count: number;
    typical: number | null;
}
const pad2 = (n: number) => String(n).padStart(2, '0');
const lastDayOfMonth = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();

/** The calendar months ('YYYY-MM') a plan window touches, first to last (at least the start month). */
export function habitWindowMonths(start: string, end: string): string[] {
    const [sy, sm] = start.split('-').map(Number);
    const [ey, em] = end.split('-').map(Number);
    const first = sy * 12 + (sm - 1);
    const last = ey * 12 + (em - 1);
    if (![first, last].every(Number.isFinite) || last < first) return [start.slice(0, 7)];
    const months: string[] = [];
    for (let index = first; index <= last && months.length < 36; index++) {
        months.push(`${Math.floor(index / 12)}-${pad2((index % 12) + 1)}`);
    }
    return months;
}

/**
 * The calendar months that hold at least one day of the plan window (today
 * excluded, the payday included): the months a due date can fall in. Always at
 * least the start month.
 */
export function habitDueMonths(start: string, end: string): string[] {
    if (!(end > start)) return [start.slice(0, 7)];
    const from = addDaysIso(start, 1);
    return habitWindowMonths(start, end).filter(month => {
        const [year, monthNumber] = month.split('-').map(Number);
        const first = `${month}-01`;
        const last = `${month}-${pad2(lastDayOfMonth(year, monthNumber))}`;
        return (first > from ? first : from) <= (last < end ? last : end);
    });
}

/**
 * How many times a monthly payment can fall inside the plan window, for the worst
 * due day of the month. The window is half-open: today is out (the balance the
 * person typed is "in your bank right now", so a payment due today has normally
 * already left it) and the payday is in (computePlan reserves everything due up to
 * the payday). The cards never ask the day, so the plan reserves what could really
 * be owed and never less: for every day 1-31 (clamped to short months) it counts
 * the due dates inside the window and keeps the largest count.
 *
 * A payday that is not after today is the one-day period computePlan also treats it
 * as, and reserves one payment: never fewer than one.
 *
 * This is NOT the number of calendar months the window touches. A pay cycle of
 * 25 Oct to 23 Nov touches two months but holds at most one due date of any
 * monthly bill, so it reserves one month's rent, not two. And it is NOT days/31:
 * 30 Jan to 1 Mar holds two (the 31st, then 28 Feb), which days/31 reserved once.
 */
export function habitPaymentCount(start: string, end: string): number {
    if (!(end > start)) return 1;
    const months = habitWindowMonths(start, end);
    let most = 1;
    for (let day = 1; day <= 31; day++) {
        let inside = 0;
        for (const month of months) {
            const [year, monthNumber] = month.split('-').map(Number);
            const due = `${month}-${pad2(Math.min(day, lastDayOfMonth(year, monthNumber)))}`;
            if (due > start && due <= end) inside++;
        }
        most = Math.max(most, inside);
    }
    return most;
}

/**
 * A statement row that may lower a payment card's estimate: the same kind of payment
 * (rent for rent, bills for bills). The subscriptions card shares kind 'other' with
 * every regular payment the scan could not name (a loan repayment, a standing
 * order), so only a row that really is a subscription counts for it: the analysis
 * flags none, so this uses the same merchant list the Money Scan review uses
 * (lib/scanParsing.looksLikeSubscription). Any other row stays its own commitment,
 * on top of the estimate.
 */
export function offsetsHabitEstimate(card: Pick<HabitCard, 'id' | 'paymentKind'>, payment: PlanPayment): boolean {
    if (payment.source !== 'statement' || payment.kind !== card.paymentKind) return false;
    return card.id !== 'subscriptions' || looksLikeSubscription(payment.name, '');
}

/**
 * Which months carry the estimate rows: the months a statement already shows this
 * kind of payment in come first (the statement then lowers that month's estimate,
 * so the same rent is not counted twice), then the earliest remaining months.
 */
function habitEstimateMonths(months: string[], count: number, evidenceMonths: Set<string>): string[] {
    const withEvidence = months.filter(month => evidenceMonths.has(month));
    const rest = months.filter(month => !evidenceMonths.has(month));
    return [...withEvidence, ...rest].slice(0, count).sort();
}

export function habitRows(draft: PlanDraft, today: string): HabitRow[] {
    const start = draft.swipeStartDate ?? today;
    const days = Math.max(1, calendarDaysBetweenKeys(start, draft.endDate));
    const rows = HABIT_CARDS.filter(card => draft.swipeAnswers?.[card.id]?.yes).map(card => {
        const typical = draft.currencyCode === 'GBP'
            ? card.kind === 'payment' ? card.pence / 100 : habitSpendDefault(card.pence, days)
            : null;
        const unit = draft.swipeAnswers?.[card.id]?.amount ?? typical;
        const count = card.kind === 'payment' ? habitPaymentCount(start, draft.endDate) : 1;
        return { card, unit, count, typical, total: Math.round((unit ?? 0) * 100) * count / 100 };
    });
    const order = ['rent', 'bills', 'subscriptions', 'groceries', 'transport', 'going_out'];
    return rows.sort((a, b) => order.indexOf(a.card.id) - order.indexOf(b.card.id));
}

/** No due dates are invented as user-confirmed dates. These are labelled estimates:
 * habitPaymentCount of them per payment card, each dated at the end of a calendar
 * month a due date can fall in (capped at the selected payday). Statement evidence
 * of the same kind of payment (offsetsHabitEstimate) lowers the estimate in its own
 * calendar month, and the estimates sit in those months first so a payment the
 * statement shows is not counted again; it is never used to project another
 * payment. A statement row that is not that kind of payment stays a commitment of
 * its own. Legacy anchored drafts use the port. */
export function syncHabitPayments(draft: PlanDraft, today: string): PlanPayment[] {
    const start = draft.swipeStartDate ?? today;
    const base = withoutSwipeRows(draft.payments);
    const rows = [...base];
    const months = habitDueMonths(start, draft.endDate);
    for (const row of habitRows(draft, today)) {
        if (row.card.kind !== 'payment' || row.unit === null) continue;
        const evidence = base.filter(p => offsetsHabitEstimate(row.card, p) && p.due >= start && p.due <= draft.endDate);
        const chosen = habitEstimateMonths(months, row.count, new Set(evidence.map(p => p.due.slice(0, 7))));
        chosen.forEach((month, i) => {
            const [year, monthNumber] = month.split('-').map(Number);
            const monthEnd = `${month}-${pad2(lastDayOfMonth(year, monthNumber))}`;
            const until = monthEnd < draft.endDate ? monthEnd : draft.endDate;
            const found = evidence.filter(p => p.due.slice(0, 7) === month)
                .reduce((sum, p) => sum + Math.round(p.amount * 100), 0);
            const minor = Math.max(0, Math.round(row.unit! * 100) - found);
            if (!minor) return;
            rows.push({ id: `swipe-${row.card.id}-${i}`, name: `${translateUiString(row.card.title)} (${translateUiString('Estimate')})`,
                amount: minor / 100, due: until, kind: row.card.paymentKind ?? 'other', source: 'manual' });
        });
    }
    return rows.sort((a, b) => a.due.localeCompare(b.due));
}
export function habitCategoryBudget(draft: PlanDraft, today: string): StarterAmounts {
    const amounts = Object.fromEntries(STARTER_CATEGORIES.map(({ category }) => [category, 0])) as StarterAmounts;
    for (const row of habitRows(draft, today)) if (row.card.category && row.unit !== null) amounts[row.card.category as StarterCategory] += row.unit;
    return amounts;
}
/** The most a typed amount may be: the ceiling savePlan and the saved draft enforce for every amount, in every currency. */
export const HABIT_MAX_AMOUNT = 10_000_000;
/** The slider's range only (about three times the typical cost). A typed amount may go past it, up to HABIT_MAX_AMOUNT. */
export function habitSliderMax(row: HabitRow): number {
    if (row.card.kind === 'payment' && row.typical !== null) return row.card.pence / 100 * 3;
    return Math.min(10_000_000, Math.max(50, (row.typical ?? row.unit ?? 1000) * 3));
}

/** Keep yes/no answers when changing date/currency. Only amounts tied to the old
 * period/currency are cleared; an explicit monthly amount survives a date edit. */
export function retuneHabits(draft: PlanDraft, changes: Partial<PlanDraft>): Partial<PlanDraft> {
    const currencyChanged = changes.currencyCode !== undefined && changes.currencyCode !== draft.currencyCode;
    const dateChanged = changes.endDate !== undefined && changes.endDate !== draft.endDate;
    if (!currencyChanged && !dateChanged) return changes;
    const answers = { ...draft.swipeAnswers };
    for (const card of HABIT_CARDS) {
        const answer = answers[card.id];
        if (answer && (currencyChanged || card.kind === 'spending')) answers[card.id] = { yes: answer.yes };
    }
    return { ...changes, swipeAnswers: answers, ...(currencyChanged ? { currencyConfirmed: false } : {}) };
}

/** Six weeks at first; expands all the way to today + 182 days, not 26 weeks
 * from this week's Monday (which would silently lose up to six valid dates). */
export function habitCalendar(today: string, weeks: number): string[] {
    const date = new Date(`${today}T12:00:00`);
    const sinceMonday = (date.getDay() + 6) % 7;
    const start = addDaysIso(today, -sinceMonday);
    return Array.from({ length: Math.min(26, weeks) * 7 + sinceMonday + 1 }, (_, i) => addDaysIso(start, i));
}
