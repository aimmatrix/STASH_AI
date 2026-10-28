import { suggestCategory, type DayKey, type StatementRow } from '@business';
import { addDays } from '../dates';

/**
 * Reads transactions from a bank-app screenshot (plan §6.2). The real reader
 * is the Stash scanning service, which this website preview does not call
 * (no edge functions are deployed for it). The demo uses a sample reader so
 * the review step can be seen; its rows are labelled as samples, never as a
 * reading of the owner's image.
 */
export interface ScreenshotReader {
    readonly kind: 'sample' | 'unavailable';
    read(file: File, today: DayKey): Promise<StatementRow[]>;
}

export class ReaderUnavailable extends Error {}

export const unavailableReader: ScreenshotReader = {
    kind: 'unavailable',
    async read() {
        throw new ReaderUnavailable("Reading screenshots needs the Stash scanning service, which isn't connected to this preview yet.");
    },
};

export const sampleReader: ScreenshotReader = {
    kind: 'sample',
    async read(_file, today) {
        await new Promise((r) => setTimeout(r, 900));
        const rows: [number, string, number][] = [
            [1, 'SumUp payout', 312.4],
            [1, 'Booker Wholesale', -64.2],
            [2, 'SumUp payout', 268.15],
            [2, 'Transfer to tax savings', -150],
            [3, 'Card payment – Screwfix', -23.99],
        ];
        return rows.map(([ago, label, pounds], i) => {
            const direction = pounds > 0 ? ('in' as const) : ('out' as const);
            return { line: i + 1, date: addDays(today, -ago), label, amountPence: Math.round(Math.abs(pounds) * 100), direction, ...suggestCategory(label, direction), balancePence: null };
        });
    },
};

/** A small statement file in a common UK layout, for trying the import in the demo. */
export function sampleStatementCsv(today: DayKey): string {
    const d = (ago: number) => {
        const [y, m, day] = addDays(today, -ago).split('-');
        return `${day}/${m}/${y}`;
    };
    return [
        'Date,Description,Money Out,Money In,Balance',
        `${d(1)},SUMUP PAYOUT,,298.60,8000.00`,
        `${d(1)},BOOKER WHOLESALE,41.80,,7701.40`,
        `${d(2)},CARD PAYMENT - ARGOS,18.99,,7743.20`,
        `${d(2)},SUMUP PAYOUT,,254.10,7762.19`,
        `${d(3)},"OCTOPUS ENERGY, DD",151.00,,7508.09`,
        `${d(4)},TRANSFER TO TAX SAVINGS,200.00,,7659.09`,
        `${d(4)},SUMUP PAYOUT,,401.75,7859.09`,
    ].join('\n');
}
