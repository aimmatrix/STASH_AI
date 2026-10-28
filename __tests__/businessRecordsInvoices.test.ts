import {
    costsByCategory,
    daysOverdue,
    forecastCash,
    invoiceState,
    invoiceSummary,
    isAlreadyRecorded,
    moneyRecordsToCsv,
    monthlySummaries,
    needsNewExpectedDate,
    nextInvoiceNumber,
    parseCsv,
    parseStatement,
    parseStatementAmount,
    parseStatementDate,
    possibleDoubleCharges,
    recentActivity,
    recurringCosts,
    reminderDraft,
    suggestCategory,
    type BusinessInputs,
    type MoneyRecord,
    type Obligation,
} from '../lib/business';

const TODAY = '2026-10-28';
const pounds = (n: number) => Math.round(n * 100);

let n = 0;
function rec(date: string, label: string, amount: number, direction: 'in' | 'out', kind: MoneyRecord['kind'] = direction === 'in' ? 'sale' : 'expense', category = 'Other costs'): MoneyRecord {
    return { id: `r${++n}`, date, label, amountPence: pounds(amount), currency: 'GBP', direction, kind, category, source: 'manual' };
}

function invoiceRow(id: string, amount: number, expected: string, inv: Partial<NonNullable<Obligation['invoice']>>, extra: Partial<Obligation> = {}): Obligation {
    return {
        id,
        direction: 'receipt',
        label: `Invoice ${id}`,
        amountPence: pounds(amount),
        currency: 'GBP',
        dueDate: expected,
        repeat: 'none',
        nature: 'trading',
        confirmed: true,
        status: 'expected',
        invoice: { customer: 'Harbour Café', number: 'NS-0107', issuedOn: '2026-09-19', dueOn: '2026-10-19', remindersSent: [], receivedOn: null, ...inv },
        ...extra,
    };
}

describe('statement CSV import', () => {
    it('reads quoted cells, doubled quotes and commas inside quotes', () => {
        expect(parseCsv('a,"b, c","say ""hi"""\r\n1,2,3')).toEqual([
            ['a', 'b, c', 'say "hi"'],
            ['1', '2', '3'],
        ]);
    });

    it('reads UK date formats day-first and refuses impossible dates', () => {
        expect(parseStatementDate('03/10/2026')).toBe('2026-10-03');
        expect(parseStatementDate('3/10/26')).toBe('2026-10-03');
        expect(parseStatementDate('2026-10-03')).toBe('2026-10-03');
        expect(parseStatementDate('03 Oct 2026')).toBe('2026-10-03');
        expect(parseStatementDate('31/02/2026')).toBeNull();
        expect(parseStatementDate('yesterday')).toBeNull();
    });

    it('reads signed, bracketed and CR/DR amounts as pence', () => {
        expect(parseStatementAmount('£1,234.56')).toBe(123456);
        expect(parseStatementAmount('-12.5')).toBe(-1250);
        expect(parseStatementAmount('(40.00)')).toBe(-4000);
        expect(parseStatementAmount('20.00 DR')).toBe(-2000);
        expect(parseStatementAmount('20.00 CR')).toBe(2000);
        expect(parseStatementAmount('')).toBeNull();
        expect(parseStatementAmount('abc')).toBeNull();
    });

    it('reads paid in / paid out columns, finds the closing balance on a newest-first file, and lists unreadable lines', () => {
        const csv = [
            'Account summary,Business Current',
            'Date,Description,Money Out,Money In,Balance',
            '27/10/2026,SUMUP PAYOUT,,298.60,8000.00',
            '27/10/2026,BOOKER WHOLESALE,41.80,,7701.40',
            'not a date,MYSTERY,1.00,,7743.20',
            '26/10/2026,"OCTOPUS ENERGY, DD",151.00,,7743.20',
            '25/10/2026,TRANSFER TO TAX SAVINGS,200.00,,7894.20',
        ].join('\n');
        const p = parseStatement(csv);
        expect(p.rows).toHaveLength(4);
        expect(p.problems).toEqual([{ line: 5, message: expect.stringContaining('not a date') }]);
        expect(p.rows[0]).toMatchObject({ date: '2026-10-27', direction: 'in', amountPence: 29860, kind: 'sale' });
        expect(p.rows[2]).toMatchObject({ label: 'OCTOPUS ENERGY, DD', direction: 'out', category: 'Utilities' });
        // A transfer to the business's own savings is not a cost.
        expect(p.rows[3]).toMatchObject({ kind: 'transfer' });
        expect(p.closingBalance).toEqual({ amountPence: 800000, date: '2026-10-27' });
        expect([p.firstDate, p.lastDate]).toEqual(['2026-10-25', '2026-10-27']);
    });

    it('takes the last row of the newest day as closing on an oldest-first file', () => {
        const p = parseStatement(['Date,Description,Amount,Balance', '2026-10-26,A,-10,100', '2026-10-27,B,5,105', '2026-10-27,C,-20,85'].join('\n'));
        expect(p.closingBalance).toEqual({ amountPence: 8500, date: '2026-10-27' });
    });

    it('says what is missing when the header is not recognised, and adds nothing', () => {
        const p = parseStatement('foo,bar\n1,2');
        expect(p.rows).toEqual([]);
        expect(p.problems[0].message).toMatch(/column names/);
    });
});

describe('categories', () => {
    it('keeps transfers, owner pay and tax out of costs', () => {
        expect(suggestCategory('Transfer to savings', 'out').kind).toBe('transfer');
        expect(suggestCategory('Owner drawings', 'out').kind).toBe('owner');
        expect(suggestCategory('HMRC VAT', 'out').kind).toBe('tax');
        expect(suggestCategory('Shop rent', 'out')).toEqual({ kind: 'expense', category: 'Rent' });
        expect(suggestCategory('Something new', 'in')).toEqual({ kind: 'sale', category: 'Sales' });
        expect(suggestCategory('Something new', 'out')).toEqual({ kind: 'expense', category: 'Other costs' });
    });
});

describe('money records', () => {
    const records = [
        rec('2026-09-05', 'Card takings', 1000, 'in'),
        rec('2026-09-06', 'Refund to customer', 50, 'out', 'sale', 'Sales'),
        rec('2026-09-10', 'Shop rent', 400, 'out', 'expense', 'Rent'),
        rec('2026-09-20', 'Owner drawings', 300, 'out', 'owner', 'Owner pay'),
        rec('2026-09-21', 'Transfer to savings', 500, 'out', 'transfer', 'Between your accounts'),
        rec('2026-10-10', 'Shop rent', 400, 'out', 'expense', 'Rent'),
        rec('2026-10-12', 'HMRC', 200, 'out', 'tax', 'Tax'),
        rec('2026-10-27', 'Card takings', 800, 'in'),
    ];

    it('summarises months: takings net of refunds, costs, owner pay and tax apart, transfers left out', () => {
        const [aug, sep, oct] = monthlySummaries(records, TODAY, 3);
        expect(aug).toMatchObject({ month: '2026-08', takingsPence: 0, count: 0 });
        expect(sep).toMatchObject({ month: '2026-09', takingsPence: pounds(950), costsPence: pounds(400), leftPence: pounds(550), ownerPayPence: pounds(300), taxPence: 0 });
        expect(oct).toMatchObject({ takingsPence: pounds(800), costsPence: pounds(400), taxPence: pounds(200) });
    });

    it('steps back across a year boundary', () => {
        expect(monthlySummaries([], '2026-01-15', 3).map((m) => m.month)).toEqual(['2025-11', '2025-12', '2026-01']);
    });

    it('totals costs by category in a date range, largest first', () => {
        expect(costsByCategory(records, '2026-09-01', TODAY)).toEqual([{ category: 'Rent', totalPence: pounds(800), count: 2 }]);
    });

    it('gives the last 30 days without transfers, and the newest record date', () => {
        expect(recentActivity(records, TODAY)).toEqual({ inPence: pounds(800), outPence: pounds(600), count: 3, lastRecordOn: '2026-10-27' });
    });

    it('flags a price rise only on a fixed price, not on a cost that already varies', () => {
        const rows = [
            rec('2026-08-21', 'Fresha subscription', 45, 'out'),
            rec('2026-09-21', 'Fresha subscription', 45, 'out'),
            rec('2026-10-21', 'Fresha subscription', 55, 'out'),
            rec('2026-08-16', 'Octopus Energy DD', 151, 'out'),
            rec('2026-09-16', 'Octopus Energy DD', 159, 'out'),
            rec('2026-10-16', 'Octopus Energy DD', 168, 'out'),
            rec('2026-10-01', 'One-off chair', 300, 'out'),
        ];
        const r = recurringCosts(rows);
        expect(r.map((x) => [x.payee, x.change, x.months])).toEqual([
            ['Octopus Energy DD', 'varies', 3],
            ['Fresha subscription', 'up', 3],
        ]);
        expect(r[1]).toMatchObject({ latestPence: 5500, previousPence: 4500 });
    });

    it('finds the same charge twice within three days, not a month apart', () => {
        const rows = [rec('2026-10-18', 'Sally Pro Supplies', 86.4, 'out'), rec('2026-10-20', 'Sally Pro Supplies', 86.4, 'out'), rec('2026-09-18', 'Sally Pro Supplies', 86.4, 'out')];
        const d = possibleDoubleCharges(rows);
        expect(d).toHaveLength(1);
        expect(d[0].dates).toEqual(['2026-10-18', '2026-10-20']);
    });

    it('spots an import row that is already recorded', () => {
        const existing = [rec('2026-10-27', 'SUMUP PAYOUT', 298.6, 'in')];
        expect(isAlreadyRecorded(existing, { date: '2026-10-27', direction: 'in', amountPence: 29860, label: 'SumUp payout' })).toBe(true);
        expect(isAlreadyRecorded(existing, { date: '2026-10-26', direction: 'in', amountPence: 29860, label: 'SumUp payout' })).toBe(false);
    });

    it('exports money records with in and out columns, formula-safe text', () => {
        const csv = moneyRecordsToCsv([rec('2026-10-02', '=HYPERLINK("x")', 10, 'out'), rec('2026-10-01', 'Takings', 25.5, 'in')]);
        const lines = csv.trim().split('\r\n');
        expect(lines[0]).toBe('date,description,in_gbp,out_gbp,kind,category,cash,source');
        expect(lines[1]).toBe('2026-10-01,Takings,25.50,,sale,Other costs,,manual');
        expect(lines[2]).toBe(`2026-10-02,"'=HYPERLINK(""x"")",,10.00,expense,Other costs,,manual`);
    });
});

describe('invoices', () => {
    const late = invoiceRow('late', 1200, '2026-10-27', { remindersSent: ['2026-10-23'] });
    const soon = invoiceRow('soon', 2400, '2026-11-01', { number: 'NS-0109', customer: 'Kite', dueOn: '2026-11-01' });
    const later = invoiceRow('later', 3600, '2026-11-24', { number: 'NS-0110', customer: 'Oak', dueOn: '2026-11-24' }, { confirmed: false });
    const paid = invoiceRow('paid', 960, '2026-10-22', { number: 'NS-0108', receivedOn: '2026-10-22' }, { status: 'paid' });

    it('works out state and days overdue from the invoice due date', () => {
        expect(daysOverdue(late, TODAY)).toBe(9);
        expect(invoiceState(late, TODAY)).toBe('overdue');
        expect(invoiceState(soon, TODAY)).toBe('due_soon');
        expect(invoiceState(later, TODAY)).toBe('open');
        expect(invoiceState(paid, TODAY)).toBe('paid');
    });

    it('summarises what is owed, overdue and recently received', () => {
        expect(invoiceSummary([late, soon, later, paid], TODAY)).toEqual({ owedPence: pounds(7200), openCount: 3, overduePence: pounds(1200), overdueCount: 1, receivedRecentlyPence: pounds(960) });
    });

    it('asks for a new expected date when the old one has passed or is inside the balance', () => {
        expect(needsNewExpectedDate(late, '2026-10-26', TODAY)).toBe(true);
        expect(needsNewExpectedDate(soon, '2026-10-26', TODAY)).toBe(false);
        expect(needsNewExpectedDate(invoiceRow('x', 1, '2026-10-28', {}), '2026-10-28', TODAY)).toBe(true);
    });

    it('does not count an overdue invoice in the forecast until it has a new date (plan §4 freelancer)', () => {
        const inputs: BusinessInputs = {
            currency: 'GBP',
            balance: { id: 'b', amountPence: pounds(2000), currency: 'GBP', asOf: '2026-10-26' },
            billsState: 'entered',
            obligations: [
                { ...late, invoice: { ...late.invoice! } },
                { id: 'dev', direction: 'payment', label: 'Contractor', amountPence: pounds(1800), currency: 'GBP', dueDate: '2026-11-02', repeat: 'none', nature: 'trading', confirmed: true, status: 'expected' },
            ],
            reservesState: 'confirmed_none',
            reserves: [],
            bufferPence: pounds(500),
        };
        const before = forecastCash(inputs, TODAY);
        if (before.status !== 'complete') throw new Error('expected complete');
        expect(before.firstShortfall?.date).toBe('2026-11-02');
        expect(before.overdueReceipts.map((r) => r.id)).toEqual(['late']);
        const after = forecastCash({ ...inputs, obligations: inputs.obligations.map((o) => (o.id === 'late' ? { ...o, dueDate: '2026-10-31' } : o)) }, TODAY);
        if (after.status !== 'complete') throw new Error('expected complete');
        expect(after.firstShortfall).toBeNull();
        expect(after.uncommittedPence).toBe(pounds(900));
    });

    it('numbers the next invoice after the highest, keeping the prefix and width', () => {
        expect(nextInvoiceNumber([late, soon, later])).toBe('NS-0111');
        expect(nextInvoiceNumber([])).toBe('INV-001');
    });

    it('drafts a first and then a firmer reminder from the invoice record only', () => {
        const first = reminderDraft({ ...late, invoice: { ...late.invoice!, remindersSent: [] } }, 'Northlight Studio', TODAY);
        expect(first.reminderNumber).toBe(1);
        expect(first.subject).toBe('Reminder: invoice NS-0107 for £1,200.00');
        expect(first.body).toContain('was due on Mon 19 Oct 2026 (9 days ago)');
        expect(first.body.endsWith('Northlight Studio')).toBe(true);
        const second = reminderDraft(late, 'Northlight Studio', TODAY);
        expect(second.reminderNumber).toBe(2);
        expect(second.subject).toMatch(/^Second reminder/);
        expect(second.body).toContain('now 9 days overdue');
    });
});
