import {
    buildBriefing,
    comparePurchaseDates,
    csvText,
    describeNextAction,
    forecastCash,
    forecastToCsv,
    penceToCsvAmount,
    recordsToCsv,
    reviewSnapshot,
    shortlistDates,
    type BusinessInputs,
    type CompleteForecast,
    type DateComparison,
    type Obligation,
    type ReviewSnapshot,
} from '../lib/business';

const TODAY = '2026-10-28';
const pounds = (n: number) => Math.round(n * 100);

let nextId = 0;
function bill(label: string, amount: number, dueDate: string, extra: Partial<Obligation> = {}): Obligation {
    nextId += 1;
    return {
        id: `o${nextId}`,
        direction: 'payment',
        label,
        amountPence: pounds(amount),
        currency: 'GBP',
        dueDate,
        repeat: 'none',
        nature: 'trading',
        confirmed: true,
        status: 'expected',
        ...extra,
    };
}
const receipt = (label: string, amount: number, dueDate: string, extra: Partial<Obligation> = {}) => bill(label, amount, dueDate, { direction: 'receipt', ...extra });

function inputs(over: Partial<BusinessInputs> = {}): BusinessInputs {
    const hasBills = (over.obligations ?? []).some((o) => o.direction === 'payment');
    return {
        currency: 'GBP',
        balance: { id: 'b1', amountPence: pounds(8000), currency: 'GBP', asOf: TODAY },
        billsState: hasBills ? 'entered' : 'confirmed_none',
        obligations: [],
        reservesState: 'confirmed_none',
        reserves: [],
        bufferPence: 0,
        ...over,
    };
}

/** The plan §4 barber, as in businessCashEngine.test.ts. */
function barber(): BusinessInputs {
    return inputs({
        obligations: [
            bill('Shop rent', 1200, '2026-11-01'),
            bill('Stylist wages', 900, '2026-11-08'),
            bill('Products and supplies', 350, '2026-11-12'),
            bill('Utilities', 200, '2026-11-16'),
            bill('Card machine and booking app', 150, '2026-11-21'),
            receipt('Wedding party booking', 1500, '2026-11-14', { confirmed: false }),
        ],
        reservesState: 'entered',
        reserves: [{ id: 'tax', label: 'Tax reserve', amountPence: pounds(2000), currency: 'GBP' }],
        bufferPence: pounds(1000),
    });
}

function compared(r: ReturnType<typeof comparePurchaseDates>): DateComparison {
    if (r.status !== 'complete') throw new Error(`expected complete, got ${JSON.stringify(r.missing)}`);
    return r;
}

describe('compare purchase dates', () => {
    // £3,000 now, a £2,000 bill on 1 Nov, a £3,000 invoice on 10 Nov, no buffer.
    const waitingOnInvoice = () =>
        inputs({ balance: { id: 'b', amountPence: pounds(3000), currency: 'GBP', asOf: TODAY }, obligations: [bill('Van lease', 2000, '2026-11-01'), receipt('Invoice 1042', 3000, '2026-11-10')] });

    it('finds the earliest date a purchase fits on every day after it', () => {
        const c = compared(comparePurchaseDates(waitingOnInvoice(), TODAY, { label: 'Laptop', amountPence: pounds(1500), date: TODAY, repeat: 'none' }));
        expect(c.options).toHaveLength(30);
        expect(c.options[0]).toEqual({ date: TODAY, fits: false, lowestHeadroomPence: pounds(-500), firstShortfallDate: '2026-11-01' });
        expect(c.options.find((o) => o.date === '2026-11-09')!.fits).toBe(false);
        expect(c.earliestFit).toEqual({ date: '2026-11-10', fits: true, lowestHeadroomPence: pounds(1000), firstShortfallDate: null });
        expect(c.horizonEnd).toBe('2026-11-26');
    });

    it('uses the same figures as the affordability check (barber chair leaves £400 on any date)', () => {
        const c = compared(comparePurchaseDates(barber(), TODAY, { label: 'Chair', amountPence: pounds(1800), date: TODAY, repeat: 'none' }));
        expect(c.earliestFit?.date).toBe(TODAY);
        expect(c.options.every((o) => o.fits && o.lowestHeadroomPence === pounds(400))).toBe(true);
    });

    it('has no earliest date when the purchase never fits in the window', () => {
        const c = compared(comparePurchaseDates(barber(), TODAY, { label: 'Chair and more', amountPence: pounds(2400), date: TODAY, repeat: 'none' }));
        expect(c.earliestFit).toBeNull();
    });

    it('returns incomplete, not options, when the base forecast is incomplete or the amount is invalid', () => {
        expect(comparePurchaseDates(inputs({ balance: null }), TODAY, { label: 'x', amountPence: 100, date: TODAY, repeat: 'none' }).status).toBe('incomplete');
        const bad = comparePurchaseDates(barber(), TODAY, { label: 'x', amountPence: 0, date: TODAY, repeat: 'none' });
        expect(bad.status === 'incomplete' && bad.missing).toEqual([{ kind: 'invalid_proposal', reason: 'amount' }]);
    });

    it('shortlists the asked date, the earliest fit and weekly steps, in date order, without repeats', () => {
        const c = compared(comparePurchaseDates(waitingOnInvoice(), TODAY, { label: 'Laptop', amountPence: pounds(1500), date: '2026-10-30', repeat: 'none' }));
        expect(shortlistDates(c, '2026-10-30').map((o) => o.date)).toEqual(['2026-10-30', '2026-11-06', '2026-11-10', '2026-11-13', '2026-11-20']);
        // The last weekly step past the horizon is simply left out.
        expect(shortlistDates(c, '2026-11-10').map((o) => o.date)).toEqual(['2026-11-10', '2026-11-17', '2026-11-24']);
    });
});

function review(over: Partial<ReviewSnapshot> = {}): ReviewSnapshot {
    return {
        reviewedOn: '2026-10-21',
        uncommittedPence: pounds(5000),
        firstShortfallDate: null,
        actionKind: 'check_purchase',
        actionTitle: 'Nothing needs fixing',
        outcome: 'done',
        calcVersion: 'business-cash/1.0.0',
        inputsFingerprint: 'x',
        ...over,
    };
}

describe('weekly briefing', () => {
    it('with no review yet: due now, and the barber is asked to confirm the possible booking', () => {
        const b = buildBriefing(forecastCash(barber(), TODAY), TODAY, 0, null);
        expect(b.reviewDue).toBe(true);
        expect(b.nextReviewOn).toBeNull();
        expect(b.changes).toEqual([]);
        expect(b.attention).toEqual([{ kind: 'unconfirmed_receipts', count: 1, amountPence: pounds(1500) }]);
        expect(b.nextAction).toEqual({ kind: 'confirm_receipts', place: 'setup' });
    });

    it('asks for the missing records first when the forecast is incomplete', () => {
        const b = buildBriefing(forecastCash(inputs({ balance: null }), TODAY), TODAY, 2, null);
        expect(b.attention.map((a) => a.kind)).toEqual(['incomplete', 'outdated_decisions']);
        expect(b.nextAction).toEqual({ kind: 'complete_records', place: 'setup' });
    });

    it('puts chasing an overdue invoice before the shortfall it causes', () => {
        const f = forecastCash(
            inputs({
                balance: { id: 'b', amountPence: pounds(3000), currency: 'GBP', asOf: '2026-10-25' },
                obligations: [receipt('Invoice 1042', 1200, '2026-10-26'), bill('Contractor', 3500, '2026-11-01')],
            }),
            TODAY,
        );
        const b = buildBriefing(f, TODAY, 0, null);
        expect(b.attention.map((a) => a.kind)).toEqual(['overdue_receipts', 'shortfall']);
        expect(b.attention[0]).toEqual({ kind: 'overdue_receipts', count: 1, amountPence: pounds(1200), labels: ['Invoice 1042'] });
        expect(b.attention[1]).toEqual({ kind: 'shortfall', date: '2026-11-01', gapPence: pounds(500) });
        expect(b.nextAction.kind).toBe('chase_overdue');
        expect(describeNextAction(b).title).toBe('Chase Invoice 1042');
    });

    it('warns before the balance goes stale, and flags overdue unpaid bills', () => {
        const f = forecastCash(inputs({ balance: { id: 'b', amountPence: pounds(8000), currency: 'GBP', asOf: '2026-10-23' }, obligations: [bill('Insurance', 300, '2026-10-25')] }), TODAY);
        const b = buildBriefing(f, TODAY, 0, null);
        expect(b.attention).toEqual([
            { kind: 'overdue_payments', count: 1, amountPence: pounds(300), labels: ['Insurance'] },
            { kind: 'balance_ageing', asOf: '2026-10-23', daysOld: 5 },
        ]);
        expect(b.nextAction.kind).toBe('mark_paid');
    });

    it('with nothing to fix, suggests checking a purchase', () => {
        const b = buildBriefing(forecastCash(inputs({ obligations: [bill('Rent', 1000, '2026-11-01')] }), TODAY), TODAY, 0, null);
        expect(b.attention).toEqual([]);
        expect(b.nextAction).toEqual({ kind: 'check_purchase', place: 'afford' });
    });

    it('is due again 7 days after the last review, not before', () => {
        const f = forecastCash(barber(), TODAY);
        const six = buildBriefing(f, TODAY, 0, review({ reviewedOn: '2026-10-22' }));
        expect(six.reviewDue).toBe(false);
        expect(six.nextReviewOn).toBe('2026-10-29');
        expect(buildBriefing(f, TODAY, 0, review({ reviewedOn: '2026-10-21' })).reviewDue).toBe(true);
    });

    it('says what changed since the last review', () => {
        const f = forecastCash(barber(), TODAY) as CompleteForecast;
        expect(buildBriefing(f, TODAY, 0, review()).changes).toEqual([{ kind: 'uncommitted', fromPence: pounds(5000), toPence: pounds(2200) }]);
        expect(buildBriefing(f, TODAY, 0, review({ uncommittedPence: pounds(2200), firstShortfallDate: '2026-11-03' })).changes).toEqual([
            { kind: 'shortfall_cleared', previousDate: '2026-11-03' },
        ]);
        expect(buildBriefing(f, TODAY, 0, review({ uncommittedPence: null })).changes).toEqual([{ kind: 'now_complete' }]);
        expect(buildBriefing(forecastCash(inputs({ balance: null }), TODAY), TODAY, 0, review()).changes).toEqual([{ kind: 'now_incomplete' }]);
    });

    it('records the action the owner responded to, with the figures of the day', () => {
        const f = forecastCash(barber(), TODAY) as CompleteForecast;
        const b = buildBriefing(f, TODAY, 0, null);
        expect(reviewSnapshot(b, f, describeNextAction(b).title, 'not_now')).toEqual({
            reviewedOn: TODAY,
            uncommittedPence: pounds(2200),
            firstShortfallDate: null,
            actionKind: 'confirm_receipts',
            actionTitle: 'Confirm money you might receive',
            outcome: 'not_now',
            calcVersion: f.calcVersion,
            inputsFingerprint: f.inputsFingerprint,
        });
    });
});

describe('CSV export', () => {
    it('writes amounts as plain pounds', () => {
        expect(penceToCsvAmount(120000)).toBe('1200.00');
        expect(penceToCsvAmount(-20050)).toBe('-200.50');
        expect(penceToCsvAmount(5)).toBe('0.05');
    });

    it('stops text cells running as spreadsheet formulas, and quotes where needed', () => {
        expect(csvText('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
        expect(csvText('-5 off')).toBe("'-5 off");
        expect(csvText('@SUM(A1)')).toBe("'@SUM(A1)");
        expect(csvText('Rent, shop')).toBe('"Rent, shop"');
        expect(csvText('Rent')).toBe('Rent');
    });

    it('exports every record, with what was and was not counted', () => {
        const i = barber();
        i.obligations.push(bill('Old phone bill', 40, '2026-10-20', { status: 'paid' }));
        const out = recordsToCsv({
            tradingName: 'Fade & Co. Barbers',
            entityType: 'sole_trader',
            exportedOn: TODAY,
            inputs: i,
            decisions: [{ label: 'Chair', amountPence: pounds(1800), date: '2026-11-04', repeat: 'none', fits: true, calculatedOn: TODAY, calcVersion: 'business-cash/1.0.0' }],
            reviews: [review()],
        });
        const lines = out.trimEnd().split('\r\n');
        expect(lines[0]).toBe('record,name,kind,amount_gbp,date,repeats,status,counted,note');
        expect(lines).toContain('business,Fade & Co. Barbers,sole trader,,2026-10-28,,active,,GBP; exported on this date');
        expect(lines).toContain('bank balance,All business accounts,,8000.00,2026-10-28,,checked,yes,date the owner checked the balance');
        expect(lines).toContain('money set aside,Tax reserve,reserve,2000.00,,,active,yes,"protected, not spendable"');
        expect(lines).toContain('buffer,Operating buffer,,1000.00,,,active,yes,cushion always left in the bank');
        expect(lines).toContain('bill,Shop rent,trading,-1200.00,2026-11-01,,expected,yes,');
        expect(lines).toContain('bill,Old phone bill,trading,-40.00,2026-10-20,,paid,no,');
        expect(lines).toContain('money coming in,Wedding party booking,trading,1500.00,2026-11-14,,expected,no (not confirmed),');
        expect(lines).toContain('saved decision,Chair,purchase check,-1800.00,2026-11-04,,fitted,no,calculated 2026-10-28 with business-cash/1.0.0');
        expect(lines).toContain('weekly review,Nothing needs fixing,check purchase,,2026-10-21,,done,no,calculated with business-cash/1.0.0');
        // 1 header + business + balance + reserve + buffer + 7 obligations + decision + review
        expect(lines).toHaveLength(14);
    });

    it('exports the forecast with one row per day, matching the engine', () => {
        const f = forecastCash(barber(), TODAY) as CompleteForecast;
        const lines = forecastToCsv(f).trimEnd().split('\r\n');
        expect(lines).toHaveLength(31);
        expect(lines[1]).toBe('2026-10-28,8000.00,0.00,0.00,8000.00,2000.00,1000.00,5000.00,');
        expect(lines.find((l) => l.startsWith('2026-11-01'))).toBe('2026-11-01,8000.00,0.00,1200.00,6800.00,2000.00,1000.00,3800.00,Shop rent -1200.00');
        expect(lines[30].split(',')[7]).toBe('2200.00');
    });
});
