// Atlas for Business, first version: plain-language explanations built ONLY
// from the cash engine's output, with templates and no LLM call (brief,
// "Explanation (Atlas)"). An LLM explainer can sit behind the same `Explainer`
// interface later; `figuresNotFromEngine` is the check it must pass: it may
// rephrase the engine's figures, never invent one.
//
// Pure — no React, no supabase, no react-native.

import type { AffordabilityResult, Assumption, CompleteForecast, IncompleteResult, MissingItem } from './cashEngine';
import { formatDayKey } from './format';
import { formatPence, type Pence } from './money';

export interface ExplanationFigure {
    label: string;
    value: string;
}

export interface Explanation {
    headline: string;
    paragraphs: string[];
    /** The engine figures the text used, so the owner can check them. */
    figures: ExplanationFigure[];
    nextAction: string;
    source: 'template';
    calcVersion: string;
}

export interface Explainer {
    explainForecast(f: CompleteForecast): Explanation;
    explainAffordability(r: AffordabilityResult): Explanation;
    explainIncomplete(r: IncompleteResult): Explanation;
}

const day = (key: string) => formatDayKey(key);
const money = (p: Pence) => formatPence(p);

/** One line per missing input, in the owner's words, naming the fix. */
export function describeMissing(m: MissingItem): string {
    switch (m.kind) {
        case 'no_balance':
            return 'Add your business bank balance and the date you checked it.';
        case 'balance_stale':
            return `Your balance is from ${day(m.asOf)}, ${m.daysOld} days ago. Check your bank and update it.`;
        case 'balance_in_future':
            return `Your balance is dated ${day(m.asOf)}, which hasn't happened yet. Fix the date.`;
        case 'bills_unknown':
            return 'Add the bills due in the next 30 days, or tell us there are none.';
        case 'reserves_unknown':
            return 'Add money you keep aside (like a tax reserve), or tell us there is none.';
        case 'buffer_unset':
            return 'Choose a buffer: the cushion you always want left in the bank.';
        case 'unsupported_currency':
            return 'Some amounts are not in pounds. Stash for Business only works in GBP for now.';
        case 'invalid_record':
            return 'Some entries have a missing amount or date. Fix or remove them.';
        case 'possible_duplicates':
            return m.pairs.length === 1 ? 'One bill or payment looks entered twice. Check it.' : `${m.pairs.length} bills or payments look entered twice. Check them.`;
        case 'invalid_proposal':
            return m.reason === 'amount' ? 'Enter the amount as a number, like 1800.' : 'Choose a date for the payment.';
        case 'date_outside_forecast':
            return `Choose a date up to ${day(m.lastDate)}. The forecast covers the next 30 days.`;
    }
}

/** One plain sentence per assumption the calculation made. */
export function describeAssumption(a: Assumption): string {
    switch (a.kind) {
        case 'balance':
            return `Starts from your balance of ${money(a.amountPence)} on ${day(a.asOf)}.`;
        case 'horizon':
            return `Covers ${a.days} days, ${day(a.from)} to ${day(a.to)}.`;
        case 'buffer':
            return `Keeps your ${money(a.amountPence)} buffer untouched.`;
        case 'reserves':
            return a.amountPence > 0 ? `Keeps ${money(a.amountPence)} in reserves untouched, except bills you said are paid from them.` : 'You said you keep no reserves.';
        case 'no_bills_confirmed':
            return 'You said no bills are due in the next 30 days.';
        case 'unconfirmed_receipts_excluded':
            return `Leaves out ${money(a.amountPence)} you might receive but isn't confirmed.`;
        case 'overdue_receipts_excluded':
            return `Leaves out ${money(a.amountPence)} that is overdue until you give it a new date.`;
        case 'overdue_payments_today':
            return `Assumes ${money(a.amountPence)} of overdue bills are paid today.`;
        case 'transfers_excluded':
            return `Ignores ${money(a.amountPence)} moving between your own accounts; it doesn't change your cash.`;
        case 'non_trading_cash_in':
            return `Counts ${money(a.amountPence)} of owner money or loans as cash, but not as sales.`;
        case 'covered_by_balance':
            return `Treats ${a.count === 1 ? '1 entry' : `${a.count} entries`} dated on or before your balance date as already in it.`;
        case 'receipts_delayed':
            return `Assumes customers pay ${a.days} days late.`;
    }
}

function protectionsSentence(f: CompleteForecast): string {
    const parts: string[] = [];
    if (f.reservePence > 0) parts.push(`${money(f.reservePence)} in reserves`);
    parts.push(`your ${money(f.bufferPence)} buffer`);
    return parts.join(' and ');
}

const CAVEAT = 'This is a cash-planning answer from the figures you entered. It is not a tax calculation, and it is not permission to take money out of the business.';

export const templateExplainer: Explainer = {
    explainForecast(f) {
        const short = f.firstShortfall;
        const headline = short
            ? `You could be ${money(f.largestGap!.gapPence)} short by ${day(f.largestGap!.date)}.`
            : `${money(f.uncommittedPence)} is free after your bills and protections.`;
        const paragraphs = [
            `You have ${money(f.cashPence)} in the bank as of ${day(f.balanceAsOf)}. Over the next 30 days, ${money(f.commitmentsPence)} of bills are due` +
                (f.receiptsPence > 0 ? ` and ${money(f.receiptsPence)} of confirmed money comes in.` : '.'),
            short
                ? `After keeping ${protectionsSentence(f)}, you go below zero on ${day(short.date)}. The lowest point is ${money(f.lowest.headroomPence)} on ${day(f.lowest.date)}.`
                : `After keeping ${protectionsSentence(f)}, the lowest point is ${money(f.lowest.headroomPence)} on ${day(f.lowest.date)}. That is what you could spend today without breaking a protection on any day.`,
        ];
        if (f.unconfirmedReceipts.length) {
            const total = f.unconfirmedReceipts.reduce((s, r) => s + r.amountPence, 0);
            paragraphs.push(`${money(total)} you might receive isn't counted because it isn't confirmed.`);
        }
        paragraphs.push(CAVEAT);
        return {
            headline,
            paragraphs,
            figures: [
                { label: 'Cash', value: money(f.cashPence) },
                { label: 'Bills in the next 30 days', value: money(f.commitmentsPence) },
                { label: 'Reserves', value: money(f.reservePence) },
                { label: 'Buffer', value: money(f.bufferPence) },
                { label: 'Lowest point', value: `${money(f.lowest.headroomPence)} on ${day(f.lowest.date)}` },
            ],
            nextAction: short ? 'Review the shortfall.' : "Review this week's plan.",
            source: 'template',
            calcVersion: f.calcVersion,
        };
    },

    explainAffordability(r) {
        const { proposal, before, after, afterIfPaidLate } = r;
        const what = proposal.label.trim() || 'this';
        const how = proposal.repeat === 'monthly' ? `${money(proposal.amountPence)} a month for ${what} from ${day(proposal.date)}` : `${money(proposal.amountPence)} for ${what} on ${day(proposal.date)}`;
        const paragraphs: string[] = [];
        let headline: string;
        let nextAction: string;
        if (r.fits) {
            headline = `Yes. It leaves ${money(after.uncommittedPence)} above your protections.`;
            paragraphs.push(`Paying ${how} leaves ${money(after.uncommittedPence)} above your protections at the lowest point, on ${day(after.lowest.date)}.`);
            nextAction = 'Save this decision so you can check it again if your figures change.';
        } else {
            const gap = after.largestGap!;
            headline = `Not yet. It would leave you ${money(gap.gapPence)} short.`;
            paragraphs.push(
                `Paying ${how} would leave you ${money(gap.gapPence)} short of your protections on ${day(gap.date)}. The first short day is ${day(after.firstShortfall!.date)}.`,
            );
            paragraphs.push(
                r.roomOnDatePence > 0
                    ? `The most you could spend on ${day(proposal.date)} and stay within them is ${money(r.roomOnDatePence)}.`
                    : `There is no room on ${day(proposal.date)} without breaking a protection.`,
            );
            nextAction = 'Try a smaller amount or a later date.';
        }
        paragraphs.push(
            `Your protections are ${protectionsSentence(before)}. The ${money(before.commitmentsPence)} of bills due by ${day(before.endDate)} are already counted. Before this, ${money(before.uncommittedPence)} was free.`,
        );
        if (before.unconfirmedReceipts.length) {
            const total = before.unconfirmedReceipts.reduce((s, x) => s + x.amountPence, 0);
            paragraphs.push(`${money(total)} you might receive isn't counted because it isn't confirmed.`);
        }
        if (afterIfPaidLate.lowest.headroomPence !== after.lowest.headroomPence) {
            paragraphs.push(
                afterIfPaidLate.firstShortfall
                    ? `If customers pay two weeks late, you would be ${money(afterIfPaidLate.largestGap!.gapPence)} short on ${day(afterIfPaidLate.largestGap!.date)}.`
                    : `If customers pay two weeks late, the lowest point would be ${money(afterIfPaidLate.lowest.headroomPence)} on ${day(afterIfPaidLate.lowest.date)}.`,
            );
        }
        paragraphs.push(CAVEAT);
        const figures: ExplanationFigure[] = [
            { label: 'Free before this', value: money(before.uncommittedPence) },
            { label: proposal.repeat === 'monthly' ? 'This costs (a month)' : 'This costs', value: money(proposal.amountPence) },
            { label: 'Lowest point after this', value: `${money(after.lowest.headroomPence)} on ${day(after.lowest.date)}` },
            { label: 'Reserves kept', value: money(before.reservePence) },
            { label: 'Buffer kept', value: money(before.bufferPence) },
            { label: 'Bills counted', value: money(before.commitmentsPence) },
        ];
        if (!r.fits) figures.splice(3, 0, { label: 'Most you could spend that day', value: money(Math.max(0, r.roomOnDatePence)) });
        return { headline, paragraphs, figures, nextAction, source: 'template', calcVersion: r.calcVersion };
    },

    explainIncomplete(r) {
        return {
            headline: "We can't answer yet.",
            paragraphs: [
                'An answer from missing or old figures could be wrong, so Stash waits until they are filled in.',
                ...r.missing.map(describeMissing),
            ],
            figures: [],
            nextAction: 'Review missing records.',
            source: 'template',
            calcVersion: r.calcVersion,
        };
    },
};

/**
 * Every £ amount in `text` that is not one of `allowed` (engine figures,
 * formatted). An LLM explainer's output must return [] here before it is shown.
 */
export function figuresNotFromEngine(text: string, allowed: string[]): string[] {
    const found = text.match(/−?£[\d,]+(?:\.\d{2})?/g) ?? [];
    const ok = new Set(allowed);
    return found.filter((f) => !ok.has(f));
}

/** Every formatted £ figure a result could legitimately mention. */
export function engineFigures(r: AffordabilityResult | CompleteForecast): string[] {
    const out = new Set<string>();
    const add = (p: Pence) => {
        out.add(money(p));
        out.add(money(Math.abs(p)));
    };
    const walk = (f: CompleteForecast) => {
        [f.cashPence, f.commitmentsPence, f.commitmentsFromCashPence, f.receiptsPence, f.nonTradingReceiptsPence, f.reservePence, f.bufferPence, f.uncommittedPence].forEach(add);
        f.days.forEach((d) => [d.closingPence, d.headroomPence, d.paymentsPence, d.receiptsPence].forEach(add));
        [...f.unconfirmedReceipts, ...f.overdueReceipts, ...f.overduePayments, ...f.excludedTransfers].forEach((i) => add(i.amountPence));
        add(f.unconfirmedReceipts.reduce((s, i) => s + i.amountPence, 0));
        if (f.largestGap) add(f.largestGap.gapPence);
        if (f.firstShortfall) add(f.firstShortfall.gapPence);
        f.assumptions.forEach((a) => {
            if ('amountPence' in a) add(a.amountPence);
        });
    };
    if ('proposal' in r) {
        add(r.proposal.amountPence);
        add(Math.max(0, r.roomOnDatePence));
        [r.before, r.after, r.afterIfPaidLate].forEach(walk);
    } else {
        walk(r);
    }
    return [...out];
}
