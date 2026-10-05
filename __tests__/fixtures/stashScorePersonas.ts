// Synthetic UK statements for the Stash Score v2 calibration (no real data).
//
// Each persona is a deterministic row generator: the same call always returns
// the same rows. Amounts are signed (money out negative) and dates are LOCAL
// noon dates, the shape the extraction and CSV paths both produce.

import type { ScoreInput, ScoreRow } from '../../supabase/functions/analyze-bank-statement/stashScore';

/** [day of month, merchant, signed amount, category, flags] */
export type Entry = [number, string, number, string?, { transfer?: boolean; raw?: string }?];

export const localDay = (y: number, m: number, d: number): Date => new Date(y, m - 1, d, 12, 0, 0, 0);

/** Repeat `fn`'s entries for `count` consecutive calendar months from y/m. */
export function monthSeries(y: number, m: number, count: number, fn: (index: number) => Entry[]): ScoreRow[] {
    const rows: ScoreRow[] = [];
    for (let i = 0; i < count; i++) {
        const month0 = m - 1 + i;
        const year = y + Math.floor(month0 / 12);
        const month = (month0 % 12) + 1;
        for (const [day, merchant, amount, category, flags] of fn(i)) {
            rows.push({
                date: localDay(year, month, day),
                merchant,
                amount,
                category: category ?? (amount > 0 ? 'Income' : 'Other'),
                ...(flags?.raw ? { raw: flags.raw } : {}),
                ...(flags?.transfer ? { transfer: true } : {}),
            });
        }
    }
    return rows;
}

/** End-of-day running balance (opening 0) walked over the rows: lowest and highest points. */
function walkExtremes(rows: ScoreRow[]): { lowest: number; highest: number } {
    const byDay = new Map<number, number>();
    for (const r of rows) {
        const key = Date.UTC((r.date as Date).getFullYear(), (r.date as Date).getMonth(), (r.date as Date).getDate());
        byDay.set(key, (byDay.get(key) ?? 0) + r.amount);
    }
    let bal = 0;
    let lowest = Infinity;
    let highest = -Infinity;
    for (const key of [...byDay.keys()].sort((a, b) => a - b)) {
        bal += byDay.get(key) as number;
        lowest = Math.min(lowest, bal);
        highest = Math.max(highest, bal);
    }
    return { lowest, highest };
}
/** An opening balance chosen so the statement's lowest end-of-day balance is `lowest`. */
const openingForLowest = (rows: ScoreRow[], lowest: number): number => Math.round((lowest - walkExtremes(rows).lowest) * 100) / 100;
/** An opening balance chosen so the statement's highest end-of-day balance is `highest`. */
const openingForHighest = (rows: ScoreRow[], highest: number): number => Math.round((highest - walkExtremes(rows).highest) * 100) / 100;

const input = (rows: ScoreRow[], opening: number | null, extra: Partial<ScoreInput> = {}): ScoreInput => ({
    rows,
    openingBalance: opening,
    balanceVerified: opening !== null,
    subscriptions: [],
    ...extra,
});

// Cycles through plausible shop totals so no two weeks are identical.
const GROCERIES = [62.4, 48.15, 71.3, 39.8, 58.05, 66.2];
const grocery = (i: number, week: number) => GROCERIES[(i * 4 + week) % GROCERIES.length];

/** 1. Salaried Londoner, ~20% kept (a standing ISA transfer plus a little left over), never overdrawn. Sep-Nov 2026 spans the 25 Oct clock change. */
export function saverWithIsa(): ScoreInput {
    const rows = monthSeries(2026, 9, 3, (i) => [
        [25, 'Acme Ltd Salary', 3200, 'Income'],
        [1, 'Landlord Rent', -1350, 'Housing'],
        [3, 'Tesco', -grocery(i, 0), 'Food'],
        [8, 'Sainsburys', -grocery(i, 1), 'Food'],
        [13, 'Tesco', -grocery(i, 2), 'Food'],
        [18, 'Aldi', -grocery(i, 3), 'Food'],
        [29, 'Tesco', -45, 'Food'],
        [5, 'British Gas', -95, 'Bills'],
        [6, 'EE Mobile', -25, 'Bills'],
        [7, 'Council Tax', -145, 'Bills'],
        [4, 'Thames Water', -40, 'Bills'],
        [9, 'TFL Travel', -48, 'Transport'],
        [19, 'TFL Travel', -48, 'Transport'],
        [12, 'Netflix', -10.99, 'Subscriptions'],
        [13, 'Spotify', -11.99, 'Subscriptions'],
        [14, 'Pret A Manger', -14.2, 'Food'],
        [20, 'Nandos', -38.6, 'Food'],
        [21, 'Wagamama', -52, 'Food'],
        [10, 'Amazon', -34.99, 'Shopping'],
        [22, 'Zara', -59, 'Shopping'],
        [23, 'Odeon Cinema', -24, 'Entertainment'],
        [15, 'Gym Membership', -60, 'Health'],
        [17, 'Boots', -18.5, 'Health'],
        [24, 'Gift shop', -70, 'Other'],
        [27, 'Hairdresser', -35, 'Other'],
        [28, 'Holiday deposit', -55, 'Entertainment'],
        [26, 'Transfer to ISA', -640, 'Other', { transfer: true }],
    ]);
    return input(rows, openingForLowest(rows, 700));
}

/** 2. Monzo user: pots in and out all month, keeps ~15%. Pot moves are not spend. */
export function monzoPotsUser(): ScoreInput {
    const rows = monthSeries(2026, 6, 3, (i) => [
        [28, 'Bright Ltd Payroll', 2600, 'Income'],
        [1, 'Rent', -1150, 'Housing'],
        [4, 'Lidl', -grocery(i, 0), 'Food'],
        [10, 'Tesco', -grocery(i, 1), 'Food'],
        [17, 'Co-op', -grocery(i, 2), 'Food'],
        [24, 'Aldi', -grocery(i, 3), 'Food'],
        [29, 'Tesco', -45, 'Food'],
        [6, 'Octopus Energy', -88, 'Bills'],
        [7, 'Vodafone', -22, 'Bills'],
        [8, 'Car insurance', -110, 'Bills'],
        [9, 'TFL Travel', -60, 'Transport'],
        [11, 'Spotify', -11.99, 'Subscriptions'],
        [15, 'Deliveroo', -27.5, 'Food'],
        [20, 'Restaurant', -85, 'Food'],
        [18, 'Uniqlo', -65, 'Shopping'],
        [21, 'Asos', -54, 'Shopping'],
        [27, 'Amazon', -70, 'Shopping'],
        [26, 'Pub', -45, 'Entertainment'],
        [3, 'Gym', -40, 'Health'],
        [2, 'Boots', -22, 'Health'],
        [19, 'Cinema', -30, 'Entertainment'],
        // Pots: lots of movement, all own-account.
        [28, 'To Holiday pot', -250, 'Other', { transfer: true }],
        [12, 'From Holiday pot', 120, 'Other', { transfer: true }],
        [14, 'To Bills pot', -150, 'Other', { transfer: true }],
        [16, 'From Bills pot', 150, 'Other', { transfer: true }],
        [23, 'Round up to Spare change pot', -18, 'Other', { transfer: true }],
    ]);
    return input(rows, openingForLowest(rows, 450));
}

/** 3. Paycheck to paycheck: breaks even (kept about -1%), wants ~27% of income, never overdrawn. */
export function paycheckToPaycheck(): ScoreInput {
    const rows = monthSeries(2026, 7, 3, (i) => [
        [27, 'Metro Retail Salary', 2000, 'Income'],
        [1, 'Landlord Rent', -950, 'Housing'],
        [3, 'Asda', -grocery(i, 0), 'Food'],
        [10, 'Asda', -grocery(i, 1), 'Food'],
        [17, 'Asda', -grocery(i, 2), 'Food'],
        [24, 'Asda', -grocery(i, 3), 'Food'],
        [29, 'Asda', -50, 'Food'],
        [5, 'Southern Electric', -70, 'Bills'],
        [6, 'Three Mobile', -20, 'Bills'],
        [7, 'Council Tax', -73, 'Bills'],
        [8, 'Bus Pass', -62, 'Transport'],
        [9, 'Boots', -30, 'Health'],
        [11, 'Netflix', -10.99, 'Subscriptions'],
        [12, 'Amazon', -100, 'Shopping'],
        [14, 'Primark', -70, 'Shopping'],
        [20, 'Vue Cinema', -60, 'Entertainment'],
        [21, 'Pub', -80, 'Entertainment'],
        [25, 'Takeaway', -100, 'Other'],
        [23, 'Tiger', -120, 'Other'],
    ]);
    return input(rows, openingForLowest(rows, 15));
}

/** 4. Lives in the overdraft with fees: overdrawn most days, kept about -3%, wants ~25% of income. */
export function overdraftLiver(): ScoreInput {
    const rows = monthSeries(2026, 6, 3, (i) => [
        [26, 'Care Co Wages', 1750, 'Income'],
        [1, 'Landlord Rent', -750, 'Housing'],
        [3, 'Tesco', -grocery(i, 0), 'Food'],
        [9, 'Tesco', -grocery(i, 1), 'Food'],
        [15, 'Tesco', -grocery(i, 2), 'Food'],
        [21, 'Tesco', -grocery(i, 3), 'Food'],
        [29, 'Tesco', -35, 'Food'],
        [5, 'EDF Energy', -90, 'Bills'],
        [6, 'O2', -30, 'Bills'],
        [7, 'Council Tax', -100, 'Bills'],
        [8, 'Bus', -70, 'Transport'],
        [10, 'Boots', -51, 'Health'],
        [11, 'Amazon', -120, 'Shopping'],
        [12, 'Netflix', -10.99, 'Subscriptions'],
        [13, 'Takeaway', -80, 'Other'],
        [17, 'Primark', -50, 'Shopping'],
        [19, 'Pub', -70, 'Entertainment'],
        [24, 'Argos', -55, 'Shopping'],
        [27, 'Overdraft interest', -31.4, 'Other'],
        [27, 'Unarranged overdraft fee', -20, 'Other'],
        [14, 'Unpaid item fee', -10, 'Other'],
    ]);
    return input(rows, openingForLowest(rows, -1000));
}

/** 9. Keeps ~7% of income, no red flags, never overdrawn: solid at best, never excellent. */
export function sevenPercentSaver(): ScoreInput {
    const rows = monthSeries(2026, 7, 3, (i) => [
        [26, 'Harbour Ltd Salary', 2600, 'Income'],
        [1, 'Landlord Rent', -950, 'Housing'],
        [3, 'Tesco', -grocery(i, 0), 'Food'],
        [10, 'Tesco', -grocery(i, 1), 'Food'],
        [17, 'Aldi', -grocery(i, 2), 'Food'],
        [24, 'Tesco', -grocery(i, 3), 'Food'],
        [29, 'Tesco', -45, 'Food'],
        [5, 'British Gas', -85, 'Bills'],
        [6, 'EE Mobile', -25, 'Bills'],
        [7, 'Council Tax', -130, 'Bills'],
        [8, 'Rail Season', -120, 'Transport'],
        [11, 'Netflix', -10.99, 'Subscriptions'],
        [12, 'Amazon', -90, 'Shopping'],
        [14, 'Zara', -130, 'Shopping'],
        [18, 'Restaurant', -90, 'Food'],
        [20, 'Cinema', -40, 'Entertainment'],
        [21, 'Pub', -70, 'Entertainment'],
        [22, 'Gym', -40, 'Health'],
        [23, 'Gift shop', -60, 'Other'],
        [25, 'Holiday deposit', -230, 'Entertainment'],
        [15, 'Takeaway', -75, 'Other'],
        [28, 'Transfer to savings', -100, 'Other', { transfer: true }],
    ]);
    return input(rows, openingForLowest(rows, 400));
}

/** 3b. Harsher variant: breaks even but wants are ~44% of income. */
export function paycheckHighWants(): ScoreInput {
    const rows = monthSeries(2026, 7, 3, (i) => [
        [27, 'Metro Retail Salary', 2000, 'Income'],
        [1, 'Landlord Rent', -700, 'Housing'],
        [3, 'Asda', -grocery(i, 0), 'Food'],
        [10, 'Asda', -grocery(i, 1), 'Food'],
        [17, 'Asda', -grocery(i, 2), 'Food'],
        [24, 'Asda', -grocery(i, 3), 'Food'],
        [5, 'Southern Electric', -70, 'Bills'],
        [6, 'Three Mobile', -20, 'Bills'],
        [8, 'Bus Pass', -62, 'Transport'],
        [11, 'Netflix', -10.99, 'Subscriptions'],
        [12, 'Amazon', -170, 'Shopping'],
        [14, 'Primark', -95, 'Shopping'],
        [13, 'Sports Direct', -60, 'Shopping'],
        [25, 'Takeaway', -60, 'Other'],
        [15, 'Just Eat', -76, 'Other'],
        [19, 'Argos', -150, 'Shopping'],
        [20, 'Vue Cinema', -62, 'Entertainment'],
        [21, 'Pub', -84, 'Entertainment'],
        [22, 'Steam', -62, 'Entertainment'],
        [23, 'Tiger', -55.1, 'Other'],
        [29, 'Asda', -50, 'Food'],
    ]);
    return input(rows, openingForLowest(rows, 15));
}

/** 4b. Harsher variant: overspends by ~10% with wants ~38% of income. */
export function overdraftHighWants(): ScoreInput {
    const rows = monthSeries(2026, 6, 3, (i) => [
        [26, 'Care Co Wages', 1750, 'Income'],
        [1, 'Landlord Rent', -750, 'Housing'],
        [3, 'Tesco', -grocery(i, 0), 'Food'],
        [9, 'Tesco', -grocery(i, 1), 'Food'],
        [15, 'Tesco', -grocery(i, 2), 'Food'],
        [21, 'Tesco', -grocery(i, 3), 'Food'],
        [29, 'Tesco', -35, 'Food'],
        [5, 'EDF Energy', -90, 'Bills'],
        [6, 'O2', -30, 'Bills'],
        [8, 'Bus', -70, 'Transport'],
        [11, 'Amazon', -160, 'Shopping'],
        [12, 'Netflix', -10.99, 'Subscriptions'],
        [13, 'Takeaway', -100, 'Other'],
        [17, 'Primark', -100, 'Shopping'],
        [18, 'Sports Direct', -100, 'Shopping'],
        [19, 'Pub', -90, 'Entertainment'],
        [24, 'Argos', -100, 'Shopping'],
        [27, 'Overdraft interest', -31.4, 'Other'],
        [27, 'Unarranged overdraft fee', -20, 'Other'],
        [14, 'Unpaid item fee', -10, 'Other'],
    ]);
    return input(rows, openingForLowest(rows, -950));
}

/** 5. Decent saver, but ~£400 a month on betting apps. */
export function saverWhoBets(): ScoreInput {
    const rows = monthSeries(2026, 6, 3, (i) => [
        [25, 'Brightside Ltd Salary', 2200, 'Income'],
        [1, 'Landlord Rent', -650, 'Housing'],
        [4, 'Tesco', -grocery(i, 0), 'Food'],
        [11, 'Tesco', -grocery(i, 1), 'Food'],
        [18, 'Aldi', -grocery(i, 2), 'Food'],
        [29, 'Tesco', -45, 'Food'],
        [5, 'British Gas', -70, 'Bills'],
        [6, 'EE Mobile', -22, 'Bills'],
        [9, 'Train', -90, 'Transport'],
        [12, 'Netflix', -10.99, 'Subscriptions'],
        [20, 'Boots', -15, 'Health'],
        [2, 'Bet365', -50, 'Entertainment'],
        [6, 'Bet365', -50, 'Entertainment'],
        [10, 'Paddy Power', -50, 'Entertainment'],
        [13, 'Bet365', -50, 'Entertainment'],
        [16, 'Sky Bet', -50, 'Entertainment'],
        [20, 'Bet365', -50, 'Entertainment'],
        [23, 'Paddy Power', -50, 'Entertainment'],
        [27, 'Bet365', -50, 'Entertainment'],
        [26, 'Transfer to savings', -300, 'Other', { transfer: true }],
    ]);
    return input(rows, openingForLowest(rows, 600));
}

/** 6. Heavy Klarna / Clearpay, wants ~55% of income. */
export function bnplHeavy(): ScoreInput {
    const rows = monthSeries(2026, 7, 3, (i) => [
        [26, 'Northern Ltd Salary', 2000, 'Income'],
        [1, 'Landlord Rent', -600, 'Housing'],
        [3, 'Tesco', -grocery(i, 0), 'Food'],
        [10, 'Tesco', -grocery(i, 1), 'Food'],
        [17, 'Lidl', -grocery(i, 2), 'Food'],
        [5, 'EDF Energy', -60, 'Bills'],
        [6, 'Vodafone', -24, 'Bills'],
        [8, 'Bus', -50, 'Transport'],
        [4, 'Klarna', -90, 'Shopping'],
        [12, 'Klarna', -90, 'Shopping'],
        [19, 'Klarna', -70, 'Shopping'],
        [7, 'Clearpay', -60, 'Shopping'],
        [14, 'Clearpay', -60, 'Shopping'],
        [21, 'Clearpay', -80, 'Shopping'],
        [9, 'Asos', -330, 'Shopping'],
        [15, 'Zara', -250, 'Shopping'],
        [18, 'Amazon', -250, 'Shopping'],
        [22, 'Odeon', -60, 'Entertainment'],
        [23, 'Pub', -120, 'Entertainment'],
        [24, 'Deliveroo', -80, 'Other'],
        [29, 'Tesco', -30, 'Food'],
    ]);
    return input(rows, openingForLowest(rows, -300));
}

/** 7. Student: a Student Loans Company lump plus part-time wages, Oct-Dec 2026. */
export function student(): ScoreInput {
    const rows: ScoreRow[] = monthSeries(2026, 10, 3, (i) => [
        [28, 'Costa Coffee Wages', 480, 'Income'],
        [1, 'Uni Halls Rent', -520, 'Housing'],
        [4, 'Aldi', -grocery(i, 0), 'Food'],
        [11, 'Aldi', -grocery(i, 1), 'Food'],
        [18, 'Tesco', -grocery(i, 2), 'Food'],
        [25, 'Aldi', -grocery(i, 3), 'Food'],
        [6, 'Giffgaff', -12, 'Bills'],
        [9, 'Bus', -30, 'Transport'],
        [14, 'Spotify', -5.99, 'Subscriptions'],
        [16, 'Pub', -30, 'Entertainment'],
        [22, 'Primark', -20, 'Shopping'],
    ]);
    rows.push({ date: localDay(2026, 10, 2), merchant: 'Student Loans Company', amount: 1820, category: 'Income' });
    return input(rows, openingForLowest(rows, 80));
}

/** 8. A 16-day statement: not enough history for a score. */
export function sixteenDays(): ScoreInput {
    const rows: ScoreRow[] = [
        { date: localDay(2026, 9, 10), merchant: 'Acme Ltd Salary', amount: 2400, category: 'Income' },
        { date: localDay(2026, 9, 11), merchant: 'Landlord Rent', amount: -800, category: 'Housing' },
        { date: localDay(2026, 9, 14), merchant: 'Tesco', amount: -64.2, category: 'Food' },
        { date: localDay(2026, 9, 20), merchant: 'Tesco', amount: -51.9, category: 'Food' },
        { date: localDay(2026, 9, 25), merchant: 'Pub', amount: -34, category: 'Entertainment' },
    ];
    return input(rows, 500);
}
