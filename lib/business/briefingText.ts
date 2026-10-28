// Plain-English wording for the weekly briefing. Template text only, built
// from the briefing's own figures (draft copy, plan §9).
//
// Pure — no React, no supabase, no react-native.

import type { AttentionItem, Briefing, Change } from './briefing';
import { describeMissing } from './explain';
import { formatDayKey } from './format';
import { formatPence } from './money';

const day = (key: string) => formatDayKey(key);
const money = formatPence;
const list = (labels: string[]) => (labels.length <= 2 ? labels.join(' and ') : `${labels.slice(0, 2).join(', ')} and ${labels.length - 2} more`);

export function describeAttention(a: AttentionItem): string {
    switch (a.kind) {
        case 'incomplete':
            return a.missing.map(describeMissing).join(' ');
        case 'shortfall':
            return `You go below your protections on ${day(a.date)}, by up to ${money(a.gapPence)}.`;
        case 'overdue_receipts':
            return `${money(a.amountPence)} you expected has not arrived: ${list(a.labels)}. It is left out until you give it a new date.`;
        case 'overdue_payments':
            return `${money(a.amountPence)} of bills went past their date without being marked paid: ${list(a.labels)}. Stash assumes they leave today.`;
        case 'balance_ageing':
            return `Your balance was checked ${a.daysOld} days ago. After 7 days Stash stops giving answers.`;
        case 'outdated_decisions':
            return a.count === 1 ? 'One saved decision was made on figures that have since changed.' : `${a.count} saved decisions were made on figures that have since changed.`;
        case 'unconfirmed_receipts':
            return `${money(a.amountPence)} you might receive isn't confirmed, so it isn't counted.`;
    }
}

export function describeChange(c: Change): string {
    switch (c.kind) {
        case 'uncommitted':
            return c.toPence > c.fromPence
                ? `Uncommitted cash went up from ${money(c.fromPence)} to ${money(c.toPence)}.`
                : `Uncommitted cash went down from ${money(c.fromPence)} to ${money(c.toPence)}.`;
        case 'shortfall_new':
            return `A shortfall has appeared on ${day(c.date)}.`;
        case 'shortfall_cleared':
            return `The shortfall on ${day(c.previousDate)} has gone.`;
        case 'shortfall_moved':
            return `The first short day moved from ${day(c.fromDate)} to ${day(c.toDate)}.`;
        case 'now_complete':
            return 'Your records are complete now, so Stash can give answers again.';
        case 'now_incomplete':
            return 'Some records are missing or out of date since last time.';
    }
}

export interface ActionText {
    /** The step, as an instruction. Stored with the review. */
    title: string;
    why: string;
    /** The label of the link that takes the owner to do it. */
    go: string;
}

/** The one next step, in words, from the attention item that chose it. */
export function describeNextAction(b: Briefing): ActionText {
    const top = b.attention[0];
    switch (b.nextAction.kind) {
        case 'complete_records':
            return { title: 'Fill in the missing records', why: 'An answer from missing or old figures could be wrong.', go: 'Go to money setup' };
        case 'chase_overdue': {
            const a = top as Extract<AttentionItem, { kind: 'overdue_receipts' }>;
            return {
                title: `Chase ${list(a.labels)}`,
                why: `${money(a.amountPence)} is overdue. Once you know when it will arrive, give it a new date, or mark it received.`,
                go: 'Update money coming in',
            };
        }
        case 'cover_shortfall': {
            const a = top as Extract<AttentionItem, { kind: 'shortfall' }>;
            return {
                title: `Cover the ${money(a.gapPence)} gap before ${day(a.date)}`,
                why: 'Move a bill to a later date, bring money in sooner, or add money to the business.',
                go: 'Go to money setup',
            };
        }
        case 'mark_paid':
            return { title: 'Mark paid bills as paid', why: 'Bills past their date are assumed to leave today. Mark the ones already paid and update your balance.', go: 'Go to money setup' };
        case 'update_balance':
            return { title: 'Update your bank balance', why: 'A fresh balance keeps every answer accurate.', go: 'Update balance' };
        case 'recheck_decisions':
            return { title: 'Check saved decisions again', why: 'Your figures changed after you saved them, so the answers may no longer hold.', go: 'See saved decisions' };
        case 'confirm_receipts':
            return { title: 'Confirm money you might receive', why: 'Once a customer confirms, mark it confirmed so it counts.', go: 'Update money coming in' };
        case 'check_purchase':
            return { title: 'Nothing needs fixing', why: 'Before a big purchase or withdrawal, check it against every day of the month.', go: 'Check a purchase' };
    }
}
