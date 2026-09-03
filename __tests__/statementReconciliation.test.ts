// __tests__/statementReconciliation.test.ts
//
// Bug (c): the statement's balance column was only ever used to FIND the header
// row. Nothing checked that the rows we read add up to the statement's own
// opening→closing change, so a half-read file produced a confident analysis of
// half a month. `ok` is deliberately three-valued: false means mismatch, null
// means we could not tell — never "fine".

import {
    openingClosingFrom,
    reconcile,
} from '../supabase/functions/_shared/statementParsing';

const d = (iso: string) => new Date(`${iso}T12:00:00`);

/** opening 500 → -10, -20, +100 → closing 570. Oldest first. */
const CHRONOLOGICAL = [
    { amount: -10, balance: 490, date: d('2026-03-01') },
    { amount: -20, balance: 470, date: d('2026-03-02') },
    { amount: 100, balance: 570, date: d('2026-03-03') },
];

describe('reconcile', () => {
    it('passes when the rows add up to the balance change', () => {
        const result = reconcile([{ amount: -10 }, { amount: -20 }, { amount: 100 }], 500, 570);
        expect(result.ok).toBe(true);
        expect(result.net).toBe(70);
        expect(result.expectedNet).toBe(70);
        expect(result.delta).toBe(0);
        expect(result.deltaPct).toBe(0);
    });

    it('fails when one row is missing', () => {
        const result = reconcile([{ amount: -10 }, { amount: -20 }], 500, 570);
        expect(result.ok).toBe(false);
        expect(result.net).toBe(-30);
        expect(result.expectedNet).toBe(70);
        expect(result.delta).toBe(-100);
        expect(result.deltaPct).toBeCloseTo(142.86, 1);
    });

    it('fails when a row is duplicated', () => {
        const result = reconcile(
            [{ amount: -10 }, { amount: -20 }, { amount: 100 }, { amount: 100 }],
            500,
            570,
        );
        expect(result.ok).toBe(false);
        expect(result.delta).toBe(100);
    });

    it('returns ok: null when either balance is missing', () => {
        expect(reconcile([{ amount: -10 }], null, 570)).toMatchObject({ ok: null, expectedNet: null, delta: null, deltaPct: null });
        expect(reconcile([{ amount: -10 }], 500, null)).toMatchObject({ ok: null });
        expect(reconcile([{ amount: -10 }], null, null)).toMatchObject({ ok: null, net: -10 });
    });

    it('tolerates rounding noise but not a real gap', () => {
        // Tolerance is max(£1.00, 0.5% of TURNOVER = Σ|amount|).
        expect(reconcile([{ amount: 70.4 }], 500, 570).ok).toBe(true);
        expect(reconcile([{ amount: 72 }], 500, 570).ok).toBe(false);
        // 0.5% of a large turnover is wider than £1.00
        expect(reconcile([{ amount: 9960 }], 0, 10000).ok).toBe(true);
        expect(reconcile([{ amount: 9800 }], 0, 10000).ok).toBe(false);
    });

    it('scales the tolerance with turnover, not with the net change', () => {
        // A busy month that nets almost nothing: £4,000 in, £3,950 out.
        // Under the old |expectedNet|-based rule the tolerance was 50p, so a
        // whole missing £30 row read as "reconciled".
        const busy = [{ amount: 4000 }, { amount: -3950 }];
        expect(reconcile(busy, 1000, 1050).ok).toBe(true);
        // 0.5% of £7,950 turnover ≈ £39.75 — £30 of noise is inside it...
        expect(reconcile([{ amount: 4000 }, { amount: -3980 }], 1000, 1050).ok).toBe(true);
        // ...but a missing £300 row is not.
        expect(reconcile([{ amount: 4000 }, { amount: -4250 }], 1000, 1050).ok).toBe(false);
    });

    it('handles a zero balance change', () => {
        const result = reconcile([{ amount: -50 }, { amount: 50 }], 500, 500);
        expect(result.ok).toBe(true);
        expect(result.expectedNet).toBe(0);
        expect(result.deltaPct).toBeNull();
    });

    it('ignores non-finite amounts rather than producing NaN', () => {
        const result = reconcile([{ amount: 70 }, { amount: Number.NaN }], 500, 570);
        expect(result.net).toBe(70);
        expect(result.ok).toBe(true);
    });
});

describe('openingClosingFrom', () => {
    it('derives opening from the first row and closing from the last (oldest first)', () => {
        expect(openingClosingFrom(CHRONOLOGICAL)).toEqual({ opening: 500, closing: 570 });
    });

    it('handles a newest-first export (reversed chronological order)', () => {
        const reversed = [...CHRONOLOGICAL].reverse();
        expect(openingClosingFrom(reversed)).toEqual({ opening: 500, closing: 570 });
    });

    it('reconciles identically whichever direction the file runs', () => {
        for (const ledger of [CHRONOLOGICAL, [...CHRONOLOGICAL].reverse()]) {
            const { opening, closing } = openingClosingFrom(ledger);
            expect(reconcile(ledger, opening, closing).ok).toBe(true);
        }
    });

    it('returns nulls when the statement carried no balance column', () => {
        const noBalance = CHRONOLOGICAL.map((row) => ({ ...row, balance: null }));
        expect(openingClosingFrom(noBalance)).toEqual({ opening: null, closing: null });
        expect(reconcile(noBalance, null, null).ok).toBeNull();
    });

    it('falls back to file order when rows carry no parseable date', () => {
        const dateless = CHRONOLOGICAL.map((row) => ({ ...row, date: null }));
        expect(openingClosingFrom(dateless)).toEqual({ opening: 500, closing: 570 });
    });

    it('reads a dateless NEWEST-first export from the balances, not file order', () => {
        // Same ledger, exported newest-first, with no readable dates: file
        // order alone would give opening 470 / closing 490 and invent a
        // mismatch. Only one orientation satisfies opening + net = closing.
        const dateless = [...CHRONOLOGICAL].reverse().map((row) => ({ ...row, date: null }));
        expect(openingClosingFrom(dateless)).toEqual({ opening: 500, closing: 570 });
        const { opening, closing } = openingClosingFrom(dateless);
        expect(reconcile(dateless, opening, closing).ok).toBe(true);
    });

    it('returns nulls (ok: null) when neither orientation fits the balances', () => {
        const incoherent = [
            { amount: -10, balance: 100, date: null },
            { amount: -20, balance: 200, date: null },
            { amount: 100, balance: 300, date: null },
        ];
        expect(openingClosingFrom(incoherent)).toEqual({ opening: null, closing: null });
        const { opening, closing } = openingClosingFrom(incoherent);
        expect(reconcile(incoherent, opening, closing).ok).toBeNull();
    });

    it('detects a partially-read newest-first statement as a mismatch', () => {
        // The oldest row never made it into the parse (a truncated export).
        const truncated = [...CHRONOLOGICAL].reverse().slice(0, 2);
        const { opening, closing } = openingClosingFrom(truncated);
        const result = reconcile(truncated, opening, closing);
        expect(result.ok).toBe(true); // self-consistent subset
        // ...but measured against the TRUE statement balances it is not.
        expect(reconcile(truncated, 500, 570).ok).toBe(false);
    });
});
