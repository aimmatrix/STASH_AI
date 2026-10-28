import {
    assessAffordability,
    forecastCash,
    templateExplainer,
    type BusinessInputs,
    type DayKey,
    type InvoiceInfo,
    type MoneyRecord,
    type Obligation,
    type Proposal,
    type RecordKind,
} from '@business';
import { dayNumberFromKey } from '../../../utils/calendarDays';
import { addDays } from '../dates';
import type { Store } from './localRepository';
import type { Business, Decision, WeeklyReview } from './types';

// Two illustrative demo businesses with made-up figures, dated from the day
// the demo opens so the balance is never stale. Not real customers.
//
// - Fade & Co. Barbers keeps the plan §4 figures exactly: £8,000 cash, £2,000
//   tax reserve, £2,800 of bills in the next 30 days, £1,000 buffer, and a
//   possible £1,500 booking that is not confirmed. Uncommitted cash is £2,200.
// - Northlight Studio is the plan §4 freelancer: a £1,200 invoice is overdue
//   while contractor costs fall due next week, so the forecast is short.

export const DEMO_BUSINESS_ID = 'demo-barber';
export const DEMO_STUDIO_ID = 'demo-studio';
export const DEMO_BUSINESS_IDS = [DEMO_BUSINESS_ID, DEMO_STUDIO_ID];
/** Bump when the seed changes, so browsers holding an older demo get the new one. */
export const DEMO_SEED_VERSION = 2;

export function isDemoBusinessId(id: string): boolean {
    return DEMO_BUSINESS_IDS.includes(id);
}

/** A small seeded generator, so the demo's history is the same every time it is built. */
function rng(seed: number) {
    let s = seed >>> 0;
    return () => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 2 ** 32;
    };
}

/** 0 = Sunday. Day 0 (1 Jan 1970) was a Thursday. */
const weekday = (key: DayKey) => ((dayNumberFromKey(key)! % 7) + 7 + 4) % 7;

function obligation(today: DayKey, id: string, label: string, pounds: number, inDays: number, extra: Partial<Obligation> = {}): Obligation {
    return {
        id,
        direction: 'payment',
        label,
        amountPence: Math.round(pounds * 100),
        currency: 'GBP',
        dueDate: addDays(today, inDays),
        repeat: 'none',
        nature: 'trading',
        confirmed: true,
        status: 'expected',
        reserveId: null,
        ...extra,
    };
}

function invoice(today: DayKey, customer: string, number: string, issuedAgo: number, dueIn: number, extra: Partial<InvoiceInfo> = {}): InvoiceInfo {
    return { customer, number, issuedOn: addDays(today, -issuedAgo), dueOn: addDays(today, dueIn), remindersSent: [], receivedOn: null, ...extra };
}

class History {
    readonly rows: MoneyRecord[] = [];
    private n = 0;
    constructor(private readonly prefix: string) {}
    add(date: DayKey, label: string, pounds: number, direction: 'in' | 'out', kind: RecordKind, category: string, cash = false) {
        this.rows.push({
            id: `${this.prefix}-r${++this.n}`,
            date,
            label,
            amountPence: Math.round(pounds * 100),
            currency: 'GBP',
            direction,
            kind,
            category,
            source: 'demo',
            ...(cash ? { cash: true } : {}),
        });
    }
}

/** Every date from `from` days ago to yesterday. */
function pastDays(today: DayKey, from: number): DayKey[] {
    const out: DayKey[] = [];
    for (let i = from; i >= 1; i--) out.push(addDays(today, -i));
    return out;
}

/** A monthly item's earlier dates: the next due date stepped back a month at a time, kept in the past. */
function monthlyBack(today: DayKey, nextInDays: number, count: number): DayKey[] {
    const out: DayKey[] = [];
    const [y, m, d] = addDays(today, nextInDays).split('-').map(Number);
    for (let i = 1; i <= count; i++) {
        const first = new Date(Date.UTC(y, m - 1 - i, 1));
        const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
        first.setUTCDate(Math.min(d, last));
        const key = first.toISOString().slice(0, 10);
        if (key < today) out.push(key);
    }
    return out;
}

// ---------------------------------------------------------------- Barber

export function demoBusiness(createdAt: string, today: DayKey): Business {
    return {
        id: DEMO_BUSINESS_ID,
        tradingName: 'Fade & Co. Barbers',
        entityType: 'sole_trader',
        currency: 'GBP',
        createdAt,
        isDemo: true,
        details: { legalName: 'Jordan Reyes', yearEnd: '04-05', vatStatus: 'not_registered', accountantName: 'Priya Shah, Shah & Co.', accountantEmail: 'priya@shahandco.example' },
        access: { kind: 'founding', startedOn: addDays(today, -6), includedUntil: addDays(today, 359) },
    };
}

export function demoInputs(today: DayKey): BusinessInputs {
    const bill = (id: string, label: string, pounds: number, inDays: number, extra: Partial<Obligation> = {}) => obligation(today, id, label, pounds, inDays, extra);
    return {
        currency: 'GBP',
        balance: { id: 'demo-balance', amountPence: 800_000, currency: 'GBP', asOf: today },
        billsState: 'entered',
        obligations: [
            bill('demo-rent', 'Shop rent', 1200, 4),
            bill('demo-wages', 'Stylist wages', 900, 11),
            bill('demo-supplies', 'Products and supplies', 350, 15),
            bill('demo-utilities', 'Electricity and water', 200, 19),
            bill('demo-card', 'Card machine and booking app', 150, 24),
            bill('demo-wedding', 'Wedding party booking', 1500, 17, {
                direction: 'receipt',
                confirmed: false,
                invoice: invoice(today, 'Ellis & Okafor wedding party', 'FC-016', 2, 17),
            }),
            // Settled invoices: already in the balance, so the engine leaves them out.
            bill('demo-inv-hotel', 'Grand Hotel staff grooming day', 650, -8, {
                direction: 'receipt',
                status: 'paid',
                invoice: invoice(today, 'The Grand Hotel', 'FC-014', 24, -10, { receivedOn: addDays(today, -8), remindersSent: [addDays(today, -9)] }),
            }),
            bill('demo-inv-shoot', 'Brightside Studios photoshoot', 420, -3, {
                direction: 'receipt',
                status: 'paid',
                invoice: invoice(today, 'Brightside Studios', 'FC-015', 15, -1, { receivedOn: addDays(today, -3) }),
            }),
        ],
        reservesState: 'entered',
        reserves: [{ id: 'demo-tax', label: 'Tax reserve', amountPence: 200_000, currency: 'GBP' }],
        bufferPence: 100_000,
    };
}

function barberHistory(today: DayKey): MoneyRecord[] {
    const h = new History('barber');
    const r = rng(7);
    let weekCash = 0;
    for (const d of pastDays(today, 92)) {
        const wd = weekday(d);
        if (wd >= 2 && wd <= 6) {
            // Tuesday to Saturday: card takings; Saturdays are busiest.
            const base = wd === 6 ? 280 : 150;
            h.add(d, 'SumUp payout', Math.round((base + r() * 120) * 100) / 100, 'in', 'sale', 'Sales');
            weekCash += Math.round(25 + r() * 40);
        }
        if (wd === 6) {
            h.add(d, 'Cash takings banked', weekCash, 'in', 'sale', 'Sales', true);
            weekCash = 0;
        }
        if (wd === 3 && r() < 0.5) h.add(d, 'Product sales (wax, beard oil)', Math.round(30 + r() * 50), 'in', 'sale', 'Sales', true);
    }
    const monthly = (nextIn: number, label: string, amounts: number[], kind: RecordKind, category: string) => {
        monthlyBack(today, nextIn, amounts.length).forEach((d, i) => h.add(d, label, amounts[i], 'out', kind, category));
    };
    monthly(4, 'Shop rent – Harlow Properties', [1200, 1200, 1200], 'expense', 'Rent');
    monthly(11, 'Stylist wages – M. Okoro', [900, 900, 900], 'expense', 'Staff');
    monthly(15, 'Sally Pro Supplies', [362.4, 318.9, 341.15], 'expense', 'Stock and supplies');
    monthly(19, 'Octopus Energy', [168, 159, 151], 'expense', 'Utilities');
    monthly(21, 'Thames Water', [42, 42, 42], 'expense', 'Utilities');
    // The booking app went up from £45 to £55 last month: the spending review spots it.
    monthly(24, 'Fresha booking subscription', [55, 45, 45], 'expense', 'Software and subscriptions');
    monthly(24, 'SumUp card fees', [118.4, 104.75, 97.2], 'expense', 'Card and bank fees');
    monthly(9, 'Hiscox shop insurance', [38.5, 38.5, 38.5], 'expense', 'Insurance');
    monthly(2, 'Owner drawings', [2000, 2000, 2000], 'owner', 'Owner pay');
    monthly(3, 'Transfer to tax savings', [600, 600, 600], 'transfer', 'Between your accounts');
    const [lastSupplies] = monthlyBack(today, 15, 1);
    // Charged twice two days apart: one for the owner to check.
    h.add(addDays(lastSupplies, 6), 'Sally Pro Supplies', 86.4, 'out', 'expense', 'Stock and supplies');
    h.add(addDays(lastSupplies, 8), 'Sally Pro Supplies', 86.4, 'out', 'expense', 'Stock and supplies');
    h.add(addDays(today, -40), 'Instagram ads', 60, 'out', 'expense', 'Marketing');
    h.add(addDays(today, -12), 'Instagram ads', 75, 'out', 'expense', 'Marketing');
    h.add(addDays(today, -33), 'New clippers – Wahl', 129.99, 'out', 'expense', 'Equipment');
    h.add(addDays(today, -8), 'The Grand Hotel – FC-014', 650, 'in', 'sale', 'Sales');
    h.add(addDays(today, -3), 'Brightside Studios – FC-015', 420, 'in', 'sale', 'Sales');
    return h.rows;
}

// ---------------------------------------------------------------- Studio

export function demoStudio(createdAt: string, today: DayKey): Business {
    return {
        id: DEMO_STUDIO_ID,
        tradingName: 'Northlight Studio',
        entityType: 'limited_company',
        currency: 'GBP',
        createdAt,
        isDemo: true,
        details: {
            legalName: 'Northlight Studio Ltd',
            yearEnd: '03-31',
            vatStatus: 'registered',
            vatNumber: 'GB 000 0000 00',
            accountantName: 'Tom Avery, Avery & Lane',
            accountantEmail: 'tom@averylane.example',
        },
        access: { kind: 'founding', startedOn: addDays(today, -4), includedUntil: addDays(today, 361) },
    };
}

export function studioInputs(today: DayKey): BusinessInputs {
    const o = (id: string, label: string, pounds: number, inDays: number, extra: Partial<Obligation> = {}) => obligation(today, id, label, pounds, inDays, extra);
    const receipt = { direction: 'receipt' as const };
    return {
        currency: 'GBP',
        balance: { id: 'studio-balance', amountPence: 640_000, currency: 'GBP', asOf: addDays(today, -2) },
        billsState: 'entered',
        obligations: [
            o('studio-software', 'Software subscriptions', 140, 3, { repeat: 'monthly' }),
            o('studio-dev', 'Freelance developer – Sam Patel', 1800, 5),
            o('studio-vat', 'VAT return (Jul–Sep)', 1650, 9, { reserveId: 'studio-vat-reserve' }),
            o('studio-dividend', "Director's dividend", 1200, 10, { nature: 'owner_money' }),
            o('studio-desk', 'Desk rent – Forge Coworking', 300, 12, { repeat: 'monthly' }),
            o('studio-salary', "Director's salary", 1000, 20, { repeat: 'monthly' }),
            // Due nine days ago and still unpaid: the engine leaves it out until it has a new date.
            o('studio-inv-harbour', 'Harbour Café rebrand', 1200, -1, {
                ...receipt,
                invoice: invoice(today, 'Harbour Café', 'NS-0107', 39, -9, { remindersSent: [addDays(today, -5)] }),
            }),
            o('studio-inv-kite', 'Kite Running Club website', 2400, 14, { ...receipt, invoice: invoice(today, 'Kite Running Club', 'NS-0109', 16, 14) }),
            o('studio-inv-oak', 'Oak & Ash Interiors brand book', 3600, 27, {
                ...receipt,
                confirmed: false,
                invoice: invoice(today, 'Oak & Ash Interiors', 'NS-0110', 3, 27),
            }),
            o('studio-inv-meridian', 'Meridian Dental signage', 2850, -12, {
                ...receipt,
                status: 'paid',
                invoice: invoice(today, 'Meridian Dental', 'NS-0106', 44, -14, { receivedOn: addDays(today, -12) }),
            }),
            o('studio-inv-field', 'Field Notes Coffee menus', 960, -6, {
                ...receipt,
                status: 'paid',
                invoice: invoice(today, 'Field Notes Coffee', 'NS-0108', 20, -6, { receivedOn: addDays(today, -6) }),
            }),
        ],
        reservesState: 'entered',
        reserves: [
            { id: 'studio-vat-reserve', label: 'VAT reserve', amountPence: 165_000, currency: 'GBP' },
            { id: 'studio-ct-reserve', label: 'Corporation tax reserve', amountPence: 120_000, currency: 'GBP' },
        ],
        bufferPence: 75_000,
    };
}

function studioHistory(today: DayKey): MoneyRecord[] {
    const h = new History('studio');
    const r = rng(11);
    const clients: [number, string, number][] = [
        [86, 'Bramble Bakery – NS-0101', 1450],
        [79, 'Wildflower Yoga – NS-0100', 980],
        [71, 'Copperline Cycles – NS-0102', 3200],
        [58, 'Harbour Café – NS-0103', 1100],
        [49, 'Tidewater Books – NS-0104', 2150],
        [37, 'Lantern Theatre – NS-0105', 1875],
        [12, 'Meridian Dental – NS-0106', 2850],
        [6, 'Field Notes Coffee – NS-0108', 960],
    ];
    for (const [ago, label, amount] of clients) h.add(addDays(today, -ago), label, amount, 'in', 'sale', 'Sales');
    const monthly = (nextIn: number, label: string, amounts: number[], kind: RecordKind, category: string) => {
        monthlyBack(today, nextIn, amounts.length).forEach((d, i) => h.add(d, label, amounts[i], 'out', kind, category));
    };
    monthly(3, 'Figma', [45, 45, 45], 'expense', 'Software and subscriptions');
    // Adobe and Google both put their prices up last month.
    monthly(3, 'Adobe Creative Cloud', [62.99, 56.98, 56.98], 'expense', 'Software and subscriptions');
    monthly(4, 'Google Workspace', [16.8, 14, 14], 'expense', 'Software and subscriptions');
    monthly(12, 'Forge Coworking desk', [300, 300, 300], 'expense', 'Rent');
    monthly(20, "Director's salary – A. Mensah", [1000, 1000, 1000], 'expense', 'Staff');
    monthly(8, 'Avery & Lane accountants', [180, 180, 180], 'expense', 'Professional fees');
    monthly(16, 'Hiscox professional indemnity', [32.4, 32.4, 32.4], 'expense', 'Insurance');
    monthly(1, 'Transfer to VAT savings', [550, 550, 550], 'transfer', 'Between your accounts');
    monthly(25, 'Stripe fees', [38.2, 21.75, 44.1], 'expense', 'Card and bank fees');
    h.add(addDays(today, -64), 'Freelance developer – Sam Patel', 1500, 'out', 'expense', 'Contractors');
    h.add(addDays(today, -27), 'Freelance developer – Sam Patel', 1650, 'out', 'expense', 'Contractors');
    h.add(addDays(today, -55), 'HMRC VAT', 1420, 'out', 'tax', 'Tax');
    h.add(addDays(today, -45), 'Dividend – A. Mensah', 1200, 'out', 'owner', 'Owner pay');
    h.add(addDays(today, -15), 'Dividend – A. Mensah', 1000, 'out', 'owner', 'Owner pay');
    h.add(addDays(today, -31), 'Meta ads', 120, 'out', 'expense', 'Marketing');
    h.add(addDays(today, -19), 'Shutterstock', 29, 'out', 'expense', 'Software and subscriptions');
    h.add(addDays(today, -18), 'Shutterstock', 29, 'out', 'expense', 'Software and subscriptions');
    h.add(addDays(today, -41), 'Trainline – client visit', 48.6, 'out', 'expense', 'Travel');
    h.add(addDays(today, -9), 'Trainline – client visit', 52.3, 'out', 'expense', 'Travel');
    h.add(addDays(today, -70), 'Wacom tablet', 349, 'out', 'expense', 'Equipment');
    for (const d of pastDays(today, 90)) if (weekday(d) === 5 && r() < 0.4) h.add(d, 'Pret – client lunch', Math.round(12 + r() * 20), 'out', 'expense', 'Other costs');
    return h.rows;
}

// ---------------------------------------------------------------- Decisions and reviews

function decision(businessId: string, inputs: BusinessInputs, today: DayKey, proposal: Proposal, opts: { hoursAgo: number; calculatedOn?: DayKey }): Decision {
    const check = assessAffordability(inputs, today, proposal);
    if (check.status !== 'complete') throw new Error(`demo decision ${proposal.label}: inputs incomplete`);
    const text = templateExplainer.explainAffordability(check);
    return {
        id: `${businessId}-d-${proposal.label.toLowerCase().replace(/[^a-z]+/g, '-')}`,
        businessId,
        createdAt: new Date(Date.now() - opts.hoursAgo * 3_600_000).toISOString(),
        label: proposal.label,
        amountPence: proposal.amountPence,
        date: proposal.date,
        repeat: proposal.repeat,
        fits: check.fits,
        headroomAfterPence: check.after.uncommittedPence,
        firstShortfallDate: check.after.firstShortfall?.date ?? null,
        calculatedOn: opts.calculatedOn ?? today,
        calcVersion: check.calcVersion,
        inputsFingerprint: check.inputsFingerprint,
        explanation: [text.headline, ...text.paragraphs],
    };
}

type ReviewFields = Pick<WeeklyReview, 'uncommittedPence' | 'firstShortfallDate' | 'actionKind' | 'actionTitle' | 'outcome'>;

function review(businessId: string, today: DayKey, daysAgo: number, calcVersion: string, r: ReviewFields): WeeklyReview {
    return {
        ...r,
        id: `${businessId}-w-${daysAgo}`,
        businessId,
        createdAt: new Date(Date.now() - daysAgo * 86_400_000).toISOString(),
        reviewedOn: addDays(today, -daysAgo),
        calcVersion,
        // Earlier figures: deliberately not today's fingerprint.
        inputsFingerprint: `demo-${daysAgo}`,
    };
}

/** The whole demo store for one browser, built for `today`. */
export function demoStore(today: DayKey, now: Date): Store {
    const createdAt = new Date(now.getTime() - 40 * 86_400_000).toISOString();
    const barber = demoInputs(today);
    const studio = studioInputs(today);
    const v = forecastCash(barber, today).calcVersion;

    // An older check, made when rent was still £1,150: its figures have since changed, so it shows as outdated.
    const olderBarber: BusinessInputs = { ...barber, obligations: barber.obligations.map((o) => (o.id === 'demo-rent' ? { ...o, amountPence: 115_000 } : o)) };
    const barberDecisions = [
        decision(DEMO_BUSINESS_ID, olderBarber, today, { label: 'Shop sign repaint', amountPence: 35_000, date: addDays(today, 3), repeat: 'none' }, { hoursAgo: 9 * 24, calculatedOn: addDays(today, -9) }),
        decision(DEMO_BUSINESS_ID, barber, today, { label: 'Second barber chair', amountPence: 180_000, date: addDays(today, 6), repeat: 'none' }, { hoursAgo: 2 }),
    ];
    const studioDecisions = [decision(DEMO_STUDIO_ID, studio, today, { label: 'New laptop', amountPence: 219_900, date: addDays(today, 3), repeat: 'none' }, { hoursAgo: 26 })];

    return {
        seedVersion: DEMO_SEED_VERSION,
        seededOn: today,
        businesses: [demoBusiness(createdAt, today), demoStudio(createdAt, today)],
        inputs: { [DEMO_BUSINESS_ID]: barber, [DEMO_STUDIO_ID]: studio },
        decisions: { [DEMO_BUSINESS_ID]: barberDecisions, [DEMO_STUDIO_ID]: studioDecisions },
        reviews: {
            [DEMO_BUSINESS_ID]: [
                review(DEMO_BUSINESS_ID, today, 21, v, { uncommittedPence: 140_000, firstShortfallDate: null, actionKind: 'confirm_receipts', actionTitle: 'Confirm Wedding party booking', outcome: 'not_now' }),
                review(DEMO_BUSINESS_ID, today, 14, v, { uncommittedPence: 160_000, firstShortfallDate: null, actionKind: 'mark_paid', actionTitle: 'Mark Shop rent as paid', outcome: 'done' }),
                review(DEMO_BUSINESS_ID, today, 7, v, { uncommittedPence: 190_000, firstShortfallDate: null, actionKind: 'update_balance', actionTitle: 'Update your bank balance', outcome: 'done' }),
            ],
            [DEMO_STUDIO_ID]: [
                review(DEMO_STUDIO_ID, today, 15, v, { uncommittedPence: 92_000, firstShortfallDate: null, actionKind: 'check_purchase', actionTitle: 'Check a purchase before you make it', outcome: 'not_now' }),
                review(DEMO_STUDIO_ID, today, 8, v, { uncommittedPence: 41_000, firstShortfallDate: null, actionKind: 'chase_overdue', actionTitle: 'Chase Harbour Café rebrand', outcome: 'done' }),
            ],
        },
        records: { [DEMO_BUSINESS_ID]: barberHistory(today), [DEMO_STUDIO_ID]: studioHistory(today) },
    };
}
