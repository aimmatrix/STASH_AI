// The thin invoice register (plan §6): customer, number, amount, due date,
// expected date and what is still owed. Invoices are receipts in the cash
// forecast; this module only reads and describes them, and drafts a reminder
// the owner reviews and sends themselves (plan §3: Stash never sends).
//
// Pure — no React, no supabase, no react-native, no clock.

import { dayNumberFromKey } from '../../utils/calendarDays';
import { formatDayKey } from './format';
import { formatPence, type Pence } from './money';
import type { DayKey, Obligation } from './types';

export type InvoiceState = 'paid' | 'overdue' | 'due_soon' | 'open' | 'cancelled';

/** Due within this many days counts as "due soon". */
export const DUE_SOON_DAYS = 7;

export function isInvoice(o: Obligation): o is Obligation & { invoice: NonNullable<Obligation['invoice']> } {
    return o.direction === 'receipt' && !!o.invoice;
}

export function daysOverdue(o: Obligation, today: DayKey): number {
    if (!o.invoice) return 0;
    const due = dayNumberFromKey(o.invoice.dueOn);
    const t = dayNumberFromKey(today);
    return due === null || t === null ? 0 : Math.max(0, t - due);
}

export function invoiceState(o: Obligation, today: DayKey): InvoiceState {
    if (o.status === 'paid') return 'paid';
    if (o.status !== 'expected') return 'cancelled';
    if (daysOverdue(o, today) > 0) return 'overdue';
    const due = dayNumberFromKey(o.invoice?.dueOn ?? o.dueDate);
    const t = dayNumberFromKey(today)!;
    return due !== null && due - t <= DUE_SOON_DAYS ? 'due_soon' : 'open';
}

export interface InvoiceSummary {
    owedPence: Pence;
    openCount: number;
    overduePence: Pence;
    overdueCount: number;
    /** Received in the last 30 days. */
    receivedRecentlyPence: Pence;
}

export function invoiceSummary(obligations: Obligation[], today: DayKey): InvoiceSummary {
    const t = dayNumberFromKey(today)!;
    const s: InvoiceSummary = { owedPence: 0, openCount: 0, overduePence: 0, overdueCount: 0, receivedRecentlyPence: 0 };
    for (const o of obligations) {
        if (!isInvoice(o)) continue;
        const state = invoiceState(o, today);
        if (state === 'paid') {
            const got = dayNumberFromKey(o.invoice.receivedOn ?? o.dueDate);
            if (got !== null && t - got <= 29 && t - got >= 0) s.receivedRecentlyPence += o.amountPence;
        } else if (state !== 'cancelled') {
            s.owedPence += o.amountPence;
            s.openCount += 1;
            if (state === 'overdue') {
                s.overduePence += o.amountPence;
                s.overdueCount += 1;
            }
        }
    }
    return s;
}

/**
 * The expected date is on or before the balance date while the invoice is
 * still unpaid. The engine reads that as "already in the balance", so the
 * owner must either mark it received or give it a new expected date.
 */
export function needsNewExpectedDate(o: Obligation, balanceAsOf: DayKey | null, today: DayKey): boolean {
    if (!isInvoice(o) || o.status !== 'expected') return false;
    const expected = dayNumberFromKey(o.dueDate)!;
    const t = dayNumberFromKey(today)!;
    const asOf = balanceAsOf ? dayNumberFromKey(balanceAsOf) : null;
    return expected < t || (asOf !== null && expected <= asOf);
}

/** INV-1043 after INV-1042; '1' when there are none yet. */
export function nextInvoiceNumber(obligations: Obligation[]): string {
    let best: { prefix: string; n: number; width: number } | null = null;
    for (const o of obligations) {
        const m = o.invoice ? /^(.*?)(\d+)$/.exec(o.invoice.number.trim()) : null;
        if (!m) continue;
        const n = Number(m[2]);
        if (!best || n > best.n) best = { prefix: m[1], n, width: m[2].length };
    }
    return best ? `${best.prefix}${String(best.n + 1).padStart(best.width, '0')}` : 'INV-001';
}

export interface ReminderDraft {
    subject: string;
    body: string;
    /** 1 for the first reminder, 2+ for later ones (firmer wording). */
    reminderNumber: number;
}

/** A reminder the owner reads, edits and sends from their own email. Built only from the invoice record. */
export function reminderDraft(o: Obligation, tradingName: string, today: DayKey): ReminderDraft {
    if (!o.invoice) throw new Error('reminderDraft: not an invoice');
    const inv = o.invoice;
    const n = (inv.remindersSent?.length ?? 0) + 1;
    const late = daysOverdue(o, today);
    const amount = formatPence(o.amountPence, { always2dp: true });
    const due = formatDayKey(inv.dueOn, { year: true });
    const subject = `${n === 1 ? 'Reminder' : 'Second reminder'}: invoice ${inv.number} for ${amount}`;
    const lines =
        n === 1
            ? [
                  `Hi ${inv.customer},`,
                  '',
                  `I hope you're well. A quick reminder that invoice ${inv.number} for ${amount} was due on ${due}${late > 0 ? ` (${late} day${late === 1 ? '' : 's'} ago)` : ''}.`,
                  '',
                  "If it's already on its way, thank you, and please ignore this. If anything is holding it up, just let me know.",
                  '',
                  'Thanks,',
                  tradingName,
              ]
            : [
                  `Hi ${inv.customer},`,
                  '',
                  `I'm following up on invoice ${inv.number} for ${amount}, which was due on ${due} and is now ${late} day${late === 1 ? '' : 's'} overdue.`,
                  '',
                  'Could you let me know when it will be paid? If there is a problem with the invoice, tell me and I will sort it out.',
                  '',
                  'Thanks,',
                  tradingName,
              ];
    return { subject, body: lines.join('\n'), reminderNumber: n };
}
