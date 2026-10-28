// Money records: what has already gone in and out of the business accounts
// (plan §6.2). They are history, not forecast: the cash engine still starts
// from the dated balance the owner checked. Records feed the monthly summary,
// the spending review (plan §3, "Control spending") and the accountant export.
//
// Cash is not profit (plan §7): transfers between the business's own accounts,
// owner pay, tax and loans are kept apart from customer takings and costs.
//
// Pure — no React, no supabase, no react-native, no clock. `today` is passed in.

import { dayKeyFromNumber, dayNumberFromKey } from '../../utils/calendarDays';
import type { Pence } from './money';
import type { DayKey } from './types';

export type RecordDirection = 'in' | 'out';

/** sale/expense are trading; the rest move cash without being takings or costs. */
export type RecordKind = 'sale' | 'expense' | 'owner' | 'transfer' | 'tax' | 'loan';

/** Where the record came from. Imported rows are always reviewed by the owner before saving. */
export type RecordSource = 'manual' | 'statement' | 'screenshot' | 'demo';

export interface MoneyRecord {
    id: string;
    date: DayKey;
    label: string;
    /** Always positive; direction says which way it went. */
    amountPence: Pence;
    currency: string;
    direction: RecordDirection;
    kind: RecordKind;
    category: string;
    source: RecordSource;
    /** Cash taken in person, not through a bank account. */
    cash?: boolean;
}

export const INCOME_CATEGORIES = ['Sales', 'Other income'] as const;
export const COST_CATEGORIES = [
    'Rent',
    'Staff',
    'Contractors',
    'Stock and supplies',
    'Utilities',
    'Software and subscriptions',
    'Card and bank fees',
    'Marketing',
    'Equipment',
    'Professional fees',
    'Travel',
    'Insurance',
    'Other costs',
] as const;

/** The category each non-trading kind always files under. */
export const KIND_CATEGORY: Record<Exclude<RecordKind, 'sale' | 'expense'>, string> = {
    owner: 'Owner pay',
    transfer: 'Between your accounts',
    tax: 'Tax',
    loan: 'Loans',
};

const RULES: { test: RegExp; kind: RecordKind; category: string; direction?: RecordDirection }[] = [
    { test: /\b(transfer to|transfer from|tfr|to savings|from savings|own account|internal)\b/, kind: 'transfer', category: KIND_CATEGORY.transfer },
    { test: /\b(drawings|owner pay|dividend|director'?s? loan)\b/, kind: 'owner', category: KIND_CATEGORY.owner },
    { test: /\b(hmrc|vat|paye|corporation tax|self assessment|tax)\b/, kind: 'tax', category: KIND_CATEGORY.tax },
    { test: /\b(loan|bounce back|finance repayment)\b/, kind: 'loan', category: KIND_CATEGORY.loan },
    { test: /\b(rent|landlord|lease)\b/, kind: 'expense', category: 'Rent', direction: 'out' },
    { test: /\b(wages|salary|payroll|staff)\b/, kind: 'expense', category: 'Staff', direction: 'out' },
    { test: /\b(contractor|freelance|developer|subcontract)\b/, kind: 'expense', category: 'Contractors', direction: 'out' },
    { test: /\b(electric|energy|octopus|british gas|edf|water|thames|broadband|bt |phone|vodafone|ee )\b/, kind: 'expense', category: 'Utilities', direction: 'out' },
    { test: /\b(adobe|figma|google|microsoft|xero|quickbooks|notion|slack|fresha|booksy|squarespace|subscription|software)\b/, kind: 'expense', category: 'Software and subscriptions', direction: 'out' },
    { test: /\b(sumup|square fees|card fees|stripe fees|zettle|bank charge|account fee|fee)\b/, kind: 'expense', category: 'Card and bank fees', direction: 'out' },
    { test: /\b(supplies|supplier|wholesale|stock|products|booker|sally)\b/, kind: 'expense', category: 'Stock and supplies', direction: 'out' },
    { test: /\b(ads|advert|facebook|instagram|meta|marketing|flyers|print)\b/, kind: 'expense', category: 'Marketing', direction: 'out' },
    { test: /\b(accountant|solicitor|legal|companies house)\b/, kind: 'expense', category: 'Professional fees', direction: 'out' },
    { test: /\b(insurance|hiscox|axa)\b/, kind: 'expense', category: 'Insurance', direction: 'out' },
    { test: /\b(train|uber|fuel|parking|travel|tfl)\b/, kind: 'expense', category: 'Travel', direction: 'out' },
    { test: /\b(equipment|chair|clippers|laptop|monitor)\b/, kind: 'expense', category: 'Equipment', direction: 'out' },
];

/** A first guess the owner reviews before saving. Never saved without that review. */
export function suggestCategory(label: string, direction: RecordDirection): { kind: RecordKind; category: string } {
    const text = ` ${label.toLowerCase()} `;
    for (const r of RULES) {
        if (r.direction && r.direction !== direction) continue;
        if (r.test.test(text)) return { kind: r.kind, category: r.category };
    }
    return direction === 'in' ? { kind: 'sale', category: 'Sales' } : { kind: 'expense', category: 'Other costs' };
}

function normalisePayee(label: string): string {
    return label
        .toLowerCase()
        .replace(/\d{2,}/g, '')
        .replace(/[^a-z ]/g, ' ')
        .replace(/\b(ltd|limited|plc|uk|card|payment|dd|direct debit|so|standing order)\b/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

const month = (key: DayKey) => key.slice(0, 7);

export interface MonthSummary {
    /** 'YYYY-MM' */
    month: string;
    /** Customer takings and other trading income. */
    takingsPence: Pence;
    /** Business costs (kind 'expense'). */
    costsPence: Pence;
    /** takings − costs: before owner pay and tax. Not a profit figure. */
    leftPence: Pence;
    ownerPayPence: Pence;
    taxPence: Pence;
    count: number;
}

/** The last `count` calendar months up to and including today's month, oldest first. */
export function monthlySummaries(records: MoneyRecord[], today: DayKey, count: number): MonthSummary[] {
    const [y, m] = today.split('-').map(Number);
    const months: string[] = [];
    for (let i = count - 1; i >= 0; i--) {
        const d = new Date(Date.UTC(y, m - 1 - i, 1));
        months.push(d.toISOString().slice(0, 7));
    }
    return months.map((key) => {
        const rows = records.filter((r) => month(r.date) === key);
        const total = (pred: (r: MoneyRecord) => boolean) => rows.filter(pred).reduce((s, r) => s + r.amountPence, 0);
        const takings = total((r) => r.direction === 'in' && r.kind === 'sale') - total((r) => r.direction === 'out' && r.kind === 'sale');
        const costs = total((r) => r.direction === 'out' && r.kind === 'expense') - total((r) => r.direction === 'in' && r.kind === 'expense');
        return {
            month: key,
            takingsPence: takings,
            costsPence: costs,
            leftPence: takings - costs,
            ownerPayPence: total((r) => r.direction === 'out' && r.kind === 'owner'),
            taxPence: total((r) => r.direction === 'out' && r.kind === 'tax'),
            count: rows.length,
        };
    });
}

export interface CategoryTotal {
    category: string;
    totalPence: Pence;
    count: number;
}

/** Costs by category between two days inclusive, largest first. */
export function costsByCategory(records: MoneyRecord[], from: DayKey, to: DayKey): CategoryTotal[] {
    const totals = new Map<string, CategoryTotal>();
    for (const r of records) {
        if (r.kind !== 'expense' || r.date < from || r.date > to) continue;
        const t = totals.get(r.category) ?? { category: r.category, totalPence: 0, count: 0 };
        t.totalPence += r.direction === 'out' ? r.amountPence : -r.amountPence;
        t.count += 1;
        totals.set(r.category, t);
    }
    return [...totals.values()].filter((t) => t.totalPence > 0).sort((a, b) => b.totalPence - a.totalPence);
}

export interface RecentActivity {
    inPence: Pence;
    outPence: Pence;
    count: number;
    /** The newest record's date, or null when there are none. */
    lastRecordOn: DayKey | null;
}

/** Trading money in and out over the 30 days up to today (transfers left out). */
export function recentActivity(records: MoneyRecord[], today: DayKey): RecentActivity {
    const t = dayNumberFromKey(today);
    if (t === null) throw new Error(`recentActivity: invalid today ${today}`);
    const from = dayKeyFromNumber(t - 29);
    const rows = records.filter((r) => r.date >= from && r.date <= today && r.kind !== 'transfer');
    const last = records.reduce<DayKey | null>((latest, r) => (latest === null || r.date > latest ? r.date : latest), null);
    return {
        inPence: rows.filter((r) => r.direction === 'in').reduce((s, r) => s + r.amountPence, 0),
        outPence: rows.filter((r) => r.direction === 'out').reduce((s, r) => s + r.amountPence, 0),
        count: rows.length,
        lastRecordOn: last,
    };
}

export interface RecurringCost {
    payee: string;
    category: string;
    latestPence: Pence;
    latestOn: DayKey;
    /** The payment before the latest one. */
    previousPence: Pence;
    /** Distinct months it was paid in. */
    months: number;
    /**
     * Only for a fixed price (every earlier payment the same, at least two of
     * them): 'up' or 'down' when the latest differs by 5% or more. A cost that
     * already varies (energy, card fees, ads) is 'varies': a bigger month there
     * is usage, not a price rise.
     */
    change: 'up' | 'down' | 'same' | 'varies';
}

/** Costs paid in at least two different months under the same payee. Biggest first. */
export function recurringCosts(records: MoneyRecord[]): RecurringCost[] {
    const groups = new Map<string, MoneyRecord[]>();
    for (const r of records) {
        if (r.direction !== 'out' || r.kind !== 'expense') continue;
        const key = normalisePayee(r.label);
        if (!key) continue;
        groups.set(key, [...(groups.get(key) ?? []), r]);
    }
    const out: RecurringCost[] = [];
    for (const rows of groups.values()) {
        const sorted = [...rows].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
        const months = new Set(sorted.map((r) => month(r.date))).size;
        if (months < 2) continue;
        const latest = sorted[sorted.length - 1];
        const previous = sorted[sorted.length - 2];
        const earlier = sorted.slice(0, -1);
        const fixed = earlier.length >= 2 && earlier.every((r) => Math.abs(r.amountPence - previous.amountPence) <= previous.amountPence * 0.01);
        const ratio = previous.amountPence === 0 ? 1 : latest.amountPence / previous.amountPence;
        out.push({
            payee: latest.label,
            category: latest.category,
            latestPence: latest.amountPence,
            latestOn: latest.date,
            previousPence: previous.amountPence,
            months,
            change: !fixed ? 'varies' : ratio >= 1.05 ? 'up' : ratio <= 0.95 ? 'down' : 'same',
        });
    }
    return out.sort((a, b) => b.latestPence - a.latestPence);
}

export interface DoubleCharge {
    aId: string;
    bId: string;
    label: string;
    amountPence: Pence;
    dates: [DayKey, DayKey];
}

/** The same payee charging the same amount twice within 3 days. For the owner to check, never auto-removed. */
export function possibleDoubleCharges(records: MoneyRecord[]): DoubleCharge[] {
    const costs = records.filter((r) => r.direction === 'out' && r.kind === 'expense');
    const pairs: DoubleCharge[] = [];
    for (let i = 0; i < costs.length; i++) {
        for (let j = i + 1; j < costs.length; j++) {
            const a = costs[i];
            const b = costs[j];
            if (a.amountPence !== b.amountPence || normalisePayee(a.label) !== normalisePayee(b.label)) continue;
            const gap = Math.abs(dayNumberFromKey(a.date)! - dayNumberFromKey(b.date)!);
            if (gap > 3) continue;
            const [first, second] = a.date <= b.date ? [a, b] : [b, a];
            pairs.push({ aId: first.id, bId: second.id, label: first.label, amountPence: a.amountPence, dates: [first.date, second.date] });
        }
    }
    return pairs;
}

/** Same day, direction, amount and payee as a record already saved: an import would add it twice. */
export function isAlreadyRecorded(existing: MoneyRecord[], row: Pick<MoneyRecord, 'date' | 'direction' | 'amountPence' | 'label'>): boolean {
    const payee = normalisePayee(row.label);
    return existing.some((r) => r.date === row.date && r.direction === row.direction && r.amountPence === row.amountPence && normalisePayee(r.label) === payee);
}
