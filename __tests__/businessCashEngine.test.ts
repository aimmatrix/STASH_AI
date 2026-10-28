import {
    addMonthsToKey,
    assessAffordability,
    CALC_VERSION,
    forecastCash,
    inputsFingerprint,
    LATE_RECEIPT_DELAY_DAYS,
    resolveAsDistinct,
    resolveAsDuplicate,
    type BusinessInputs,
    type CompleteForecast,
    type ForecastResult,
    type Obligation,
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
function receipt(label: string, amount: number, dueDate: string, extra: Partial<Obligation> = {}): Obligation {
    return bill(label, amount, dueDate, { direction: 'receipt', ...extra });
}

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

function complete(result: ForecastResult): CompleteForecast {
    if (result.status !== 'complete') throw new Error(`expected complete, got ${JSON.stringify(result.missing)}`);
    return result;
}

/** The plan §4 barber: £8,000 cash, £2,000 tax reserve, £2,800 bills, £1,000 buffer, a possible £1,500 not confirmed. */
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

describe('business cash engine', () => {
    it('stamps every result with the calculation version', () => {
        expect(forecastCash(barber(), TODAY).calcVersion).toBe(CALC_VERSION);
        expect(forecastCash(inputs({ balance: null }), TODAY).calcVersion).toBe(CALC_VERSION);
    });

    // §14: a positive period-end balance does not conceal an earlier shortfall.
    it('1. finds a day-12 shortfall hidden behind a positive day-30 balance', () => {
        const f = complete(
            forecastCash(
                inputs({
                    balance: { id: 'b', amountPence: pounds(3000), currency: 'GBP', asOf: TODAY },
                    obligations: [
                        bill('Van lease', 2500, '2026-11-01'),
                        bill('Contractor', 1000, '2026-11-08'),
                        receipt('Big job invoice', 3000, '2026-11-15'),
                    ],
                }),
                TODAY,
            ),
        );
        expect(f.days).toHaveLength(30);
        const last = f.days[f.days.length - 1];
        expect(last.closingPence).toBe(pounds(2500));
        expect(last.headroomPence).toBeGreaterThan(0);
        expect(f.days[11].date).toBe('2026-11-08');
        expect(f.firstShortfall).toEqual({ date: '2026-11-08', gapPence: pounds(500) });
        expect(f.lowest).toEqual({ date: '2026-11-08', headroomPence: pounds(-500), closingPence: pounds(-500) });
        expect(f.uncommittedPence).toBe(pounds(-500));
    });

    // §14: duplicates are reviewed, not silently doubled or dropped.
    describe('2. the same bill entered twice', () => {
        const twice = () =>
            inputs({
                obligations: [bill('Shop rent', 1200, '2026-11-01', { id: 'manual' }), bill('shop rent ', 1200, '2026-11-02', { id: 'import' })],
            });

        it('withholds a verdict until the owner reviews the pair', () => {
            const r = forecastCash(twice(), TODAY);
            expect(r.status).toBe('incomplete');
            if (r.status !== 'incomplete') return;
            expect(r.missing).toEqual([{ kind: 'possible_duplicates', pairs: [{ aId: 'manual', bId: 'import' }] }]);
        });

        it('"same bill": counts it once', () => {
            const resolved = twice();
            resolved.obligations = resolveAsDuplicate(resolved.obligations, 'manual', 'import');
            const f = complete(forecastCash(resolved, TODAY));
            expect(f.commitmentsPence).toBe(pounds(1200));
            expect(f.uncommittedPence).toBe(pounds(6800));
        });

        it('"both are real": counts both and does not ask again', () => {
            const resolved = twice();
            resolved.obligations = resolveAsDistinct(resolved.obligations, 'manual', 'import');
            const f = complete(forecastCash(resolved, TODAY));
            expect(f.commitmentsPence).toBe(pounds(2400));
            expect(f.uncommittedPence).toBe(pounds(5600));
        });

        it('does not flag two different bills of the same amount', () => {
            const f = forecastCash(inputs({ obligations: [bill('Insurance', 100, '2026-11-01'), bill('Software', 100, '2026-11-01')] }), TODAY);
            expect(f.status).toBe('complete');
        });
    });

    // §14: internal transfers are not income.
    it('3. never counts an internal transfer as income', () => {
        const base = complete(forecastCash(inputs({ obligations: [bill('Rent', 1200, '2026-11-01')] }), TODAY));
        const f = complete(
            forecastCash(
                inputs({
                    obligations: [
                        bill('Rent', 1200, '2026-11-01'),
                        receipt('From business savings', 5000, '2026-11-02', { nature: 'internal_transfer' }),
                        bill('To business savings', 500, '2026-11-03', { nature: 'internal_transfer' }),
                    ],
                }),
                TODAY,
            ),
        );
        expect(f.receiptsPence).toBe(0);
        expect(f.commitmentsPence).toBe(pounds(1200));
        expect(f.uncommittedPence).toBe(base.uncommittedPence);
        expect(f.days.map((d) => d.closingPence)).toEqual(base.days.map((d) => d.closingPence));
        expect(f.excludedTransfers.map((t) => t.label)).toEqual(['From business savings', 'To business savings']);
        expect(f.assumptions).toContainEqual({ kind: 'transfers_excluded', count: 2, amountPence: pounds(5500) });
    });

    it('counts owner money as cash in but reports it as not sales', () => {
        const f = complete(forecastCash(inputs({ obligations: [bill('Rent', 1200, '2026-11-01'), receipt('Owner top-up', 1000, '2026-11-02', { nature: 'owner_money' })] }), TODAY));
        expect(f.receiptsPence).toBe(pounds(1000));
        expect(f.nonTradingReceiptsPence).toBe(pounds(1000));
    });

    // §4 freelancer, §14: do not assume every invoice is paid on time.
    it('4. shows an invoice paid two weeks late against the on-time case', () => {
        const freelancer = inputs({
            balance: { id: 'b', amountPence: pounds(2000), currency: 'GBP', asOf: TODAY },
            bufferPence: pounds(500),
            obligations: [receipt('Invoice 1042', 1200, '2026-11-03'), bill('Contractor', 2000, '2026-11-10')],
        });
        const onTime = complete(forecastCash(freelancer, TODAY));
        expect(onTime.firstShortfall).toBeNull();
        expect(onTime.uncommittedPence).toBe(pounds(700));

        const late = complete(forecastCash(freelancer, TODAY, { delayReceiptsByDays: LATE_RECEIPT_DELAY_DAYS }));
        expect(late.firstShortfall).toEqual({ date: '2026-11-10', gapPence: pounds(500) });
        expect(late.days.find((d) => d.receiptsPence > 0)?.date).toBe('2026-11-17');
        expect(late.assumptions).toContainEqual({ kind: 'receipts_delayed', days: 14 });

        const check = assessAffordability(freelancer, TODAY, { label: 'Laptop', amountPence: pounds(300), date: '2026-10-30', repeat: 'none' });
        expect(check.status).toBe('complete');
        if (check.status !== 'complete') return;
        expect(check.fits).toBe(true);
        expect(check.afterIfPaidLate.firstShortfall).toEqual({ date: '2026-11-10', gapPence: pounds(800) });
    });

    it('keeps an overdue invoice out of the verdict until it has a new date', () => {
        const f = complete(
            forecastCash(
                inputs({ balance: { id: 'b', amountPence: pounds(1000), currency: 'GBP', asOf: '2026-10-24' }, obligations: [receipt('Invoice 1038', 1200, '2026-10-26'), bill('Rent', 500, '2026-11-01')] }),
                TODAY,
            ),
        );
        expect(f.receiptsPence).toBe(0);
        expect(f.overdueReceipts.map((r) => r.label)).toEqual(['Invoice 1038']);
    });

    // §14: missing/stale inputs produce a visible incomplete state, not an invented zero.
    describe('5. stale, unknown and confirmed zero', () => {
        it('a balance 8 days old is stale: incomplete, no verdict', () => {
            const r = forecastCash(inputs({ balance: { id: 'b', amountPence: pounds(8000), currency: 'GBP', asOf: '2026-10-20' } }), TODAY);
            expect(r).toMatchObject({ status: 'incomplete', missing: [{ kind: 'balance_stale', asOf: '2026-10-20', daysOld: 8 }] });
            expect(assessAffordability(inputs({ balance: { id: 'b', amountPence: pounds(8000), currency: 'GBP', asOf: '2026-10-20' } }), TODAY, { label: 'Chair', amountPence: 100, date: TODAY, repeat: 'none' }).status).toBe(
                'incomplete',
            );
        });

        it('a balance exactly 7 days old is still usable', () => {
            expect(forecastCash(inputs({ balance: { id: 'b', amountPence: pounds(8000), currency: 'GBP', asOf: '2026-10-21' } }), TODAY).status).toBe('complete');
        });

        it('no balance at all is missing, not £0', () => {
            expect(forecastCash(inputs({ balance: null }), TODAY)).toMatchObject({ status: 'incomplete', missing: [{ kind: 'no_balance' }] });
        });

        it('unknown bills never become "no bills due"', () => {
            const unknown = forecastCash(inputs({ billsState: 'unknown' }), TODAY);
            expect(unknown).toMatchObject({ status: 'incomplete', missing: [{ kind: 'bills_unknown' }] });
            // Entered, then every bill deleted: back to unknown.
            expect(forecastCash(inputs({ billsState: 'entered', obligations: [] }), TODAY)).toMatchObject({ missing: [{ kind: 'bills_unknown' }] });
            // The owner said there are none: a real zero.
            const none = complete(forecastCash(inputs({ billsState: 'confirmed_none' }), TODAY));
            expect(none.commitmentsPence).toBe(0);
            expect(none.assumptions).toContainEqual({ kind: 'no_bills_confirmed' });
        });

        it('an unchosen buffer and unknown reserves are missing too', () => {
            const r = forecastCash(inputs({ bufferPence: null, reservesState: 'unknown' }), TODAY);
            expect(r).toMatchObject({ status: 'incomplete', missing: [{ kind: 'reserves_unknown' }, { kind: 'buffer_unset' }] });
        });

        it('refuses a non-GBP record rather than adding it', () => {
            const r = forecastCash(inputs({ obligations: [bill('US software', 50, '2026-11-01', { id: 'usd', currency: 'USD' })] }), TODAY);
            expect(r).toMatchObject({ status: 'incomplete', missing: [{ kind: 'unsupported_currency', ids: ['usd'] }] });
        });
    });

    // §14: tax reserve consumption does not produce a double deduction.
    describe('6. a bill paid from the reserve', () => {
        const withVat = (amount: number, fromReserve: boolean) =>
            inputs({
                obligations: [bill('VAT return', amount, '2026-11-05', { reserveId: fromReserve ? 'tax' : null })],
                reservesState: 'entered',
                reserves: [{ id: 'tax', label: 'Tax reserve', amountPence: pounds(2000), currency: 'GBP' }],
                bufferPence: pounds(1000),
            });

        it('reduces the reserve once, not twice', () => {
            const f = complete(forecastCash(withVat(2000, true), TODAY));
            expect(new Set(f.days.map((d) => d.headroomPence))).toEqual(new Set([pounds(5000)]));
            const vatDay = f.days.find((d) => d.date === '2026-11-05')!;
            expect(vatDay.closingPence).toBe(pounds(6000));
            expect(vatDay.reserveRemainingPence).toBe(0);
            expect(f.commitmentsPence).toBe(pounds(2000));
            expect(f.commitmentsFromCashPence).toBe(0);
        });

        it('the same bill NOT marked as from the reserve costs free cash', () => {
            const f = complete(forecastCash(withVat(2000, false), TODAY));
            expect(f.uncommittedPence).toBe(pounds(3000));
        });

        it('a bill bigger than the reserve takes only the excess from free cash', () => {
            const f = complete(forecastCash(withVat(2500, true), TODAY));
            expect(f.uncommittedPence).toBe(pounds(4500));
            expect(f.commitmentsFromCashPence).toBe(pounds(500));
        });
    });

    describe('7. the plan §4 barber', () => {
        it('has £2,200 uncommitted, with the unconfirmed £1,500 shown apart', () => {
            const f = complete(forecastCash(barber(), TODAY));
            expect(f.cashPence).toBe(pounds(8000));
            expect(f.reservePence).toBe(pounds(2000));
            expect(f.commitmentsPence).toBe(pounds(2800));
            expect(f.bufferPence).toBe(pounds(1000));
            expect(f.uncommittedPence).toBe(pounds(2200));
            expect(f.firstShortfall).toBeNull();
            expect(f.receiptsPence).toBe(0);
            expect(f.unconfirmedReceipts.map((r) => [r.label, r.amountPence])).toEqual([['Wedding party booking', pounds(1500)]]);
        });

        it('an £1,800 chair leaves £400', () => {
            const check = assessAffordability(barber(), TODAY, { label: 'Chair', amountPence: pounds(1800), date: '2026-11-04', repeat: 'none' });
            expect(check.status).toBe('complete');
            if (check.status !== 'complete') return;
            expect(check.fits).toBe(true);
            expect(check.after.uncommittedPence).toBe(pounds(400));
            expect(check.after.firstShortfall).toBeNull();
        });

        it('a further £600 creates a £200 gap', () => {
            const withChair = barber();
            withChair.obligations = [...withChair.obligations, bill('Chair', 1800, '2026-11-04')];
            const check = assessAffordability(withChair, TODAY, { label: 'Owner withdrawal', amountPence: pounds(600), date: '2026-11-06', repeat: 'none' });
            expect(check.status).toBe('complete');
            if (check.status !== 'complete') return;
            expect(check.fits).toBe(false);
            expect(check.after.uncommittedPence).toBe(pounds(-200));
            expect(check.after.largestGap?.gapPence).toBe(pounds(200));
            // Headroom on 6 Nov itself is still positive: rent and the chair are paid, wages are not yet.
            expect(check.after.firstShortfall?.date).toBe('2026-11-16');
        });
    });

    describe('proposals and dates', () => {
        it('refuses a proposal outside the 30-day window', () => {
            const r = assessAffordability(barber(), TODAY, { label: 'Chair', amountPence: pounds(100), date: '2026-12-31', repeat: 'none' });
            expect(r).toMatchObject({ status: 'incomplete', missing: [{ kind: 'date_outside_forecast', lastDate: '2026-11-26' }] });
        });

        it('pays a monthly cost every month inside the window', () => {
            const feb = inputs({ balance: { id: 'b', amountPence: pounds(8000), currency: 'GBP', asOf: '2027-02-01' }, billsState: 'confirmed_none' });
            const r = assessAffordability(feb, '2027-02-01', { label: 'Second chair lease', amountPence: pounds(500), date: '2027-02-01', repeat: 'monthly' });
            expect(r.status).toBe('complete');
            if (r.status !== 'complete') return;
            expect(r.occurrences).toEqual(['2027-02-01', '2027-03-01']);
            expect(r.after.uncommittedPence).toBe(pounds(7000));
        });

        it('treats items dated on or before the balance date as already in it', () => {
            const f = complete(forecastCash(inputs({ balance: { id: 'b', amountPence: pounds(8000), currency: 'GBP', asOf: '2026-10-26' }, obligations: [bill('Old bill', 300, '2026-10-25'), bill('Rent', 500, '2026-11-01')] }), TODAY));
            expect(f.commitmentsPence).toBe(pounds(500));
            expect(f.assumptions).toContainEqual({ kind: 'covered_by_balance', count: 1 });
        });

        it('steps whole calendar days across the 25 October clock change', () => {
            const f = complete(forecastCash(inputs({ balance: { id: 'b', amountPence: 100, currency: 'GBP', asOf: '2026-10-20' } }), '2026-10-20'));
            expect(f.days.slice(4, 7).map((d) => d.date)).toEqual(['2026-10-24', '2026-10-25', '2026-10-26']);
            expect(f.endDate).toBe('2026-11-18');
        });

        it('clamps monthly dates to the end of a short month', () => {
            expect(addMonthsToKey('2026-01-31', 1)).toBe('2026-02-28');
            expect(addMonthsToKey('2028-01-31', 1)).toBe('2028-02-29');
        });
    });

    describe('inputs fingerprint (outdated decisions)', () => {
        it('ignores row order but notices a changed amount', () => {
            const a = barber();
            const reordered = { ...a, obligations: [...a.obligations].reverse() };
            expect(inputsFingerprint(reordered)).toBe(inputsFingerprint(a));
            const changed = { ...a, obligations: a.obligations.map((o, i) => (i === 0 ? { ...o, amountPence: o.amountPence + 1 } : o)) };
            expect(inputsFingerprint(changed)).not.toBe(inputsFingerprint(a));
        });

        it('reads the same after a database round trip (absent = null = empty) and ignores labels and snapshot ids', () => {
            const a = barber();
            const roundTrip = {
                ...a,
                balance: { ...a.balance!, id: 'server-generated' },
                obligations: a.obligations.map((o) => ({ ...o, reserveId: o.reserveId ?? null, duplicateOf: null, distinctFrom: [] as string[] })),
            };
            expect(inputsFingerprint(roundTrip)).toBe(inputsFingerprint(a));
            const relabelled = { ...a, obligations: a.obligations.map((o) => ({ ...o, label: o.label.toUpperCase() })) };
            expect(inputsFingerprint(relabelled)).toBe(inputsFingerprint(a));
            const newDate = { ...a, balance: { ...a.balance!, asOf: '2026-10-27' } };
            expect(inputsFingerprint(newDate)).not.toBe(inputsFingerprint(a));
        });
    });
});
