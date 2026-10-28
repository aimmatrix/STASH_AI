// CSV exports for the owner to take to an accountant (plan §6.9): every record
// they entered, and the 30-day forecast day by day.
//
// Amounts are plain pounds with two decimals ("1200.00", "-200.00") so a
// spreadsheet reads them as numbers. Text cells that a spreadsheet could run as
// a formula (=, +, -, @, tab, return) get a leading apostrophe.
//
// Pure — no React, no supabase, no react-native, no clock.

import type { CompleteForecast } from './cashEngine';
import type { ReviewSnapshot } from './briefing';
import type { Pence } from './money';
import type { MoneyRecord } from './records';
import type { BusinessInputs, DayKey, Repeat } from './types';

/** The parts of a saved decision the export needs. */
export interface ExportDecision {
    label: string;
    amountPence: Pence;
    date: DayKey;
    repeat: Repeat;
    fits: boolean;
    calculatedOn: DayKey;
    calcVersion: string;
}

export interface RecordsExport {
    tradingName: string;
    entityType: string;
    exportedOn: DayKey;
    inputs: BusinessInputs;
    decisions: ExportDecision[];
    reviews: ReviewSnapshot[];
}

/** Pence as "1200.00" / "-200.00". */
export function penceToCsvAmount(p: Pence): string {
    const neg = p < 0;
    const abs = Math.abs(p);
    return `${neg ? '-' : ''}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

/** Owner-typed text: a leading apostrophe stops a spreadsheet running it as a formula. */
function formulaSafe(value: string): string {
    return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

function quote(cell: string): string {
    return /[",\n\r]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell;
}

/** One owner-typed text cell exactly as written to the file. */
export function csvText(value: string): string {
    return quote(formulaSafe(value));
}

/** Every cell is quoted when needed here; owner-typed text is made formula-safe by the caller. */
function csv(rows: string[][]): string {
    return rows.map((r) => r.map(quote).join(',')).join('\r\n') + '\r\n';
}

const RECORD_HEADER = ['record', 'name', 'kind', 'amount_gbp', 'date', 'repeats', 'status', 'counted', 'note'];

/** Every record the owner entered, one row each, plus saved decisions and weekly reviews. */
export function recordsToCsv(e: RecordsExport): string {
    const t = formulaSafe;
    const rows: string[][] = [RECORD_HEADER];
    const reserveName = (id: string | null | undefined) => (id ? e.inputs.reserves.find((r) => r.id === id)?.label ?? 'a reserve' : '');

    rows.push(['business', t(e.tradingName), t(e.entityType.replace('_', ' ')), '', e.exportedOn, '', 'active', '', 'GBP; exported on this date']);
    if (e.inputs.balance) rows.push(['bank balance', 'All business accounts', '', penceToCsvAmount(e.inputs.balance.amountPence), e.inputs.balance.asOf, '', 'checked', 'yes', 'date the owner checked the balance']);
    else rows.push(['bank balance', 'All business accounts', '', '', '', '', 'not entered', 'no', '']);
    for (const r of e.inputs.reserves) rows.push(['money set aside', t(r.label), 'reserve', penceToCsvAmount(r.amountPence), '', '', 'active', 'yes', 'protected, not spendable']);
    if (e.inputs.reservesState === 'confirmed_none') rows.push(['money set aside', 'None', '', '0.00', '', '', 'owner confirmed none', 'yes', '']);
    rows.push(['buffer', 'Operating buffer', '', e.inputs.bufferPence === null ? '' : penceToCsvAmount(e.inputs.bufferPence), '', '', e.inputs.bufferPence === null ? 'not chosen' : 'active', 'yes', 'cushion always left in the bank']);
    if (e.inputs.billsState === 'confirmed_none') rows.push(['bill', 'None due in 30 days', '', '0.00', '', '', 'owner confirmed none', 'yes', '']);

    const obligations = [...e.inputs.obligations].sort((a, b) => (a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : 0));
    for (const o of obligations) {
        const bill = o.direction === 'payment';
        const counted =
            o.status !== 'expected' ? 'no' : !bill && !o.confirmed ? 'no (not confirmed)' : o.nature === 'internal_transfer' ? 'no (own accounts)' : 'yes';
        const notes: string[] = [];
        if (bill && o.reserveId) notes.push(`paid from ${reserveName(o.reserveId)}`);
        if (o.status === 'duplicate') notes.push('owner marked as entered twice');
        if (o.invoice) {
            notes.push(`invoice ${o.invoice.number} to ${o.invoice.customer}, issued ${o.invoice.issuedOn}, due ${o.invoice.dueOn}`);
            if (o.invoice.receivedOn) notes.push(`received ${o.invoice.receivedOn}`);
            if (o.invoice.remindersSent?.length) notes.push(`reminders ${o.invoice.remindersSent.join(' ')}`);
        }
        rows.push([
            bill ? 'bill' : 'money coming in',
            t(o.label),
            o.nature.replace('_', ' '),
            penceToCsvAmount(bill ? -o.amountPence : o.amountPence),
            o.dueDate,
            o.repeat === 'monthly' ? 'monthly' : '',
            o.status === 'paid' ? (bill ? 'paid' : 'received') : o.status,
            counted,
            t(notes.join('; ')),
        ]);
    }
    for (const d of e.decisions) {
        rows.push([
            'saved decision',
            t(d.label),
            'purchase check',
            penceToCsvAmount(-d.amountPence),
            d.date,
            d.repeat === 'monthly' ? 'monthly' : '',
            d.fits ? 'fitted' : 'did not fit',
            'no',
            t(`calculated ${d.calculatedOn} with ${d.calcVersion}`),
        ]);
    }
    for (const r of e.reviews) {
        rows.push(['weekly review', t(r.actionTitle), r.actionKind.replace(/_/g, ' '), '', r.reviewedOn, '', r.outcome === 'done' ? 'done' : 'not now', 'no', t(`calculated with ${r.calcVersion}`)]);
    }
    return csv(rows);
}

const FORECAST_HEADER = ['date', 'opening_gbp', 'money_in_gbp', 'money_out_gbp', 'closing_gbp', 'reserves_left_gbp', 'buffer_gbp', 'headroom_gbp', 'items'];

/** The 30-day forecast, one row per day, with the same figures the website shows. */
export function forecastToCsv(f: CompleteForecast): string {
    const a = penceToCsvAmount;
    const rows: string[][] = [FORECAST_HEADER];
    for (const d of f.days) {
        const items = d.items.map((i) => `${i.label} ${i.direction === 'receipt' ? '+' : '-'}${a(i.amountPence)}${i.fromReservePence > 0 ? ' (from reserve)' : ''}`).join('; ');
        rows.push([d.date, a(d.openingPence), a(d.receiptsPence), a(d.paymentsPence), a(d.closingPence), a(d.reserveRemainingPence), a(f.bufferPence), a(d.headroomPence), formulaSafe(items)]);
    }
    return csv(rows);
}

const MONEY_HEADER = ['date', 'description', 'in_gbp', 'out_gbp', 'kind', 'category', 'cash', 'source'];

/** Money already in and out (records), oldest first, one row each. */
export function moneyRecordsToCsv(records: MoneyRecord[]): string {
    const rows: string[][] = [MONEY_HEADER];
    const sorted = [...records].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    for (const r of sorted) {
        const amount = penceToCsvAmount(r.amountPence);
        rows.push([r.date, formulaSafe(r.label), r.direction === 'in' ? amount : '', r.direction === 'out' ? amount : '', r.kind, formulaSafe(r.category), r.cash ? 'yes' : '', r.source]);
    }
    return csv(rows);
}
