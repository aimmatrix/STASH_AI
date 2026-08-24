import {
    detectInstalmentCadence,
    findRecentLoanStyleDeposit,
    isStudentLoanFunded,
    nextInstalmentEstimate,
    rentTimingCrunch,
    termAllowance,
} from '../lib/loanCadence';

const AUG = new Date(2026, 7, 24); // 24 Aug 2026

describe('nextInstalmentEstimate', () => {
    it('points at late September from August', () => {
        const est = nextInstalmentEstimate(AUG);
        expect(est.term).toBe('autumn');
        expect(est.date).toEqual(new Date(2026, 8, 25));
        expect(est.approximate).toBe(true);
    });

    it('points at early January from October', () => {
        const est = nextInstalmentEstimate(new Date(2026, 9, 10));
        expect(est.term).toBe('spring');
        expect(est.date).toEqual(new Date(2027, 0, 9));
    });

    it('points at late April from February', () => {
        const est = nextInstalmentEstimate(new Date(2027, 1, 2));
        expect(est.term).toBe('summer');
        expect(est.date).toEqual(new Date(2027, 3, 24));
    });

    it('a date ON an anchor rolls to the next term', () => {
        const est = nextInstalmentEstimate(new Date(2026, 8, 25));
        expect(est.term).toBe('spring');
        expect(est.date).toEqual(new Date(2027, 0, 9));
    });
});

describe('isStudentLoanFunded', () => {
    it('matches income_mode student', () => {
        expect(isStudentLoanFunded({ incomeMode: 'student' })).toBe(true);
    });
    it('matches a student_loan income source', () => {
        expect(isStudentLoanFunded({ incomeMode: 'salary', incomeSources: ['job', 'student_loan'] })).toBe(true);
    });
    it('rejects everyone else and junk shapes', () => {
        expect(isStudentLoanFunded({ incomeMode: 'salary', incomeSources: ['job'] })).toBe(false);
        expect(isStudentLoanFunded({ incomeMode: null, incomeSources: 'student_loan' })).toBe(false);
        expect(isStudentLoanFunded({})).toBe(false);
    });
});

describe('termAllowance', () => {
    it('splits the spendable balance across the days until the instalment', () => {
        // 24 Aug → 25 Sep = 32 days.
        const result = termAllowance({
            balance: 500,
            committedBeforeNext: 180,
            nextInstalment: new Date(2026, 8, 25),
            now: AUG,
        });
        expect(result?.days).toBe(32);
        expect(result?.weeks).toBe(5);
        expect(result?.spendable).toBe(320);
        expect(result?.perDay).toBeCloseTo(10);
        expect(result?.perWeek).toBeCloseTo(70);
    });

    it('floors days at 1 and never returns negative spendable', () => {
        const result = termAllowance({
            balance: 50,
            committedBeforeNext: 200,
            nextInstalment: AUG,
            now: AUG,
        });
        expect(result?.days).toBe(1);
        expect(result?.spendable).toBe(0);
        expect(result?.perWeek).toBe(0);
    });

    it('caps perWeek at the spendable total when fewer than 7 days remain', () => {
        const result = termAllowance({
            balance: 70,
            committedBeforeNext: 0,
            nextInstalment: new Date(2026, 7, 27),
            now: AUG,
        });
        expect(result?.days).toBe(3);
        expect(result?.perWeek).toBe(70);
    });

    it('returns null for a junk balance', () => {
        expect(
            termAllowance({ balance: Number.NaN, committedBeforeNext: 0, nextInstalment: AUG, now: AUG }),
        ).toBeNull();
    });
});

describe('findRecentLoanStyleDeposit', () => {
    it('finds a Student Finance credit inside the window', () => {
        const match = findRecentLoanStyleDeposit(
            [
                { amount: 1450, created_at: new Date(2026, 7, 20), merchant: 'Student Finance England' },
                { amount: 25, created_at: new Date(2026, 7, 22), merchant: 'Refund' },
            ],
            { now: AUG },
        );
        expect(match?.amount).toBe(1450);
    });

    it('accepts an unnamed large lump but not an unnamed small one', () => {
        expect(
            findRecentLoanStyleDeposit([{ amount: 900, created_at: new Date(2026, 7, 20) }], { now: AUG }),
        ).not.toBeNull();
        expect(
            findRecentLoanStyleDeposit([{ amount: 300, created_at: new Date(2026, 7, 20) }], { now: AUG }),
        ).toBeNull();
    });

    it('accepts a smaller credit when the reference names the loan (SAAS monthly)', () => {
        const match = findRecentLoanStyleDeposit(
            [{ amount: 450, created_at: new Date(2026, 7, 21), description: 'SAAS payment' }],
            { now: AUG },
        );
        expect(match?.amount).toBe(450);
    });

    it('ignores deposits outside the window, in the future, and outflows', () => {
        expect(
            findRecentLoanStyleDeposit(
                [
                    { amount: 1450, created_at: new Date(2026, 6, 1), merchant: 'Student Finance England' },
                    { amount: 1450, created_at: new Date(2026, 8, 1), merchant: 'Student Finance England' },
                    { amount: -1450, created_at: new Date(2026, 7, 22), merchant: 'Student Finance England' },
                ],
                { now: AUG },
            ),
        ).toBeNull();
    });

    it('prefers the most recent match', () => {
        const match = findRecentLoanStyleDeposit(
            [
                { amount: 1450, created_at: new Date(2026, 7, 12), merchant: 'Student Finance England' },
                { amount: 900, created_at: new Date(2026, 7, 21) },
            ],
            { now: AUG },
        );
        expect(match?.amount).toBe(900);
    });
});

describe('detectInstalmentCadence', () => {
    it('reads ~monthly SAAS spacing as monthly', () => {
        const cadence = detectInstalmentCadence(
            [
                { amount: 450, created_at: new Date(2026, 4, 7), description: 'SAAS' },
                { amount: 450, created_at: new Date(2026, 5, 7), description: 'SAAS' },
                { amount: 450, created_at: new Date(2026, 6, 7), description: 'SAAS' },
            ],
            { now: AUG },
        );
        expect(cadence).toBe('monthly');
    });

    it('reads termly lumps as termly', () => {
        const cadence = detectInstalmentCadence(
            [
                { amount: 1500, created_at: new Date(2026, 0, 9), merchant: 'Student Finance England' },
                { amount: 1500, created_at: new Date(2026, 3, 24), merchant: 'Student Finance England' },
            ],
            { now: AUG },
        );
        expect(cadence).toBe('termly');
    });

    it('returns unknown with fewer than two matches', () => {
        expect(detectInstalmentCadence([], { now: AUG })).toBe('unknown');
        expect(
            detectInstalmentCadence(
                [{ amount: 1500, created_at: new Date(2026, 3, 24), merchant: 'Student Finance England' }],
                { now: AUG },
            ),
        ).toBe('unknown');
    });
});

describe('rentTimingCrunch', () => {
    const instalment = new Date(2026, 8, 25);

    it('flags rent due before the instalment that swallows the balance', () => {
        const crunch = rentTimingCrunch({
            obligations: [
                { name: 'Halls rent', total_amount: 1200, next_due_date: '2026-09-01' },
                { name: 'Phone', total_amount: 30, next_due_date: '2026-09-02' },
            ],
            balance: 900,
            nextInstalment: instalment,
            now: AUG,
        });
        expect(crunch?.obligationName).toBe('Halls rent');
        expect(crunch?.dueDate).toEqual(new Date(2026, 8, 1));
        expect(crunch?.shortfall).toBe(300);
    });

    it('flags a payment that fits but leaves almost nothing (shortfall 0)', () => {
        const crunch = rentTimingCrunch({
            obligations: [{ name: 'Accommodation', total_amount: 850, next_due_date: '2026-09-10' }],
            balance: 1000,
            nextInstalment: instalment,
            now: AUG,
        });
        expect(crunch?.shortfall).toBe(0);
    });

    it('stays quiet when rent is comfortably affordable', () => {
        expect(
            rentTimingCrunch({
                obligations: [{ name: 'Rent', total_amount: 400, next_due_date: '2026-09-01' }],
                balance: 2000,
                nextInstalment: instalment,
                now: AUG,
            }),
        ).toBeNull();
    });

    it('ignores rent due after the instalment, inactive rows, and non-rent names', () => {
        expect(
            rentTimingCrunch({
                obligations: [
                    { name: 'Rent', total_amount: 1200, next_due_date: '2026-10-01' },
                    { name: 'Rent', total_amount: 1200, next_due_date: '2026-09-01', is_active: false },
                    { name: 'Car insurance', total_amount: 1200, next_due_date: '2026-09-01' },
                ],
                balance: 100,
                nextInstalment: instalment,
                now: AUG,
            }),
        ).toBeNull();
    });
});
