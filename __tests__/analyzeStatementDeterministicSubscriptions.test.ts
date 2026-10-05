/**
 * The website's money check (and the app's CSV import) reports subscriptions
 * for a pure-CSV statement through analyze-bank-statement's
 * buildDeterministicAnalysis. That path used to hand every merchant to
 * classifyRecurringMerchant on regularity alone, so on a synthetic two-month
 * statement rent, TfL, Pret, Sainsbury's, Uber Eats and Amazon were all listed
 * next to Netflix/Spotify/Octopus/Gymbox, and the page said "10 subscriptions
 * cost £1,023/mo - 55% of your income". Rent repeats to the penny on the same
 * day every month, a weekly coffee is "the same price on a clean cadence" - both
 * look exactly like a subscription to a classifier that only sees prices and
 * dates. The statement category (Housing, Food, Transport, Shopping, Savings)
 * now gates them out, and a discretionary brand only counts as its membership
 * product (Deliveroo Plus, Uber One).
 *
 * index.ts is a Deno entry (remote imports), so Jest cannot import it. Like
 * analyzeStatementCategory.test.ts, this lifts the REAL top-level function
 * declarations out of the source with the TypeScript parser (they only run when
 * called, so nothing Deno-specific is evaluated) and runs them against the real
 * shared modules. The whole CSV path is exercised: parseCSV ->
 * parseTransactionsFromCsv (which categorises every row) ->
 * buildDeterministicAnalysis. If the category stops reaching the classifier, or
 * either side drifts, these break.
 */
import fs from 'fs';
import path from 'path';
import * as merchantCategoryRules from '../supabase/functions/_shared/merchantCategoryRules';
import * as statementParsing from '../supabase/functions/_shared/statementParsing';
import * as subscriptionDetection from '../supabase/functions/_shared/subscriptionDetection';

const ts = require('typescript') as typeof import('typescript');

const SOURCE_FILE = path.join(__dirname, '..', 'supabase', 'functions', 'analyze-bank-statement', 'index.ts');

interface ParsedTransaction {
    date: Date | null;
    merchant: string;
    amount: number;
    category: string;
}

interface DeterministicSubscription {
    name: string;
    amount: number;
    frequency: 'weekly' | 'biweekly' | 'monthly' | 'yearly';
    monthly_amount: number;
}

interface DeterministicAnalysis {
    subscriptions: DeterministicSubscription[];
    monthly_income_estimate: number;
    months_covered: number;
    transaction_count: number;
    date_range: { from: string; to: string } | null;
}

interface StatementPath {
    parseCSV(text: string): string[][];
    parseTransactionsFromCsv(csvRows: string[][]): {
        transactions: ParsedTransaction[];
        opening: number | null;
        closing: number | null;
    };
    buildDeterministicAnalysis(transactions: ParsedTransaction[], currencySymbol: string): DeterministicAnalysis;
}

// Top-level consts the lifted functions read on the CSV path.
const LIFTED_CONSTS = new Set(['ITEMIZED_CATEGORIES', 'ITEMIZED_MAX_ROWS', 'ITEMIZED_WINDOW_DAYS']);

function loadStatementPath(): StatementPath {
    const source = fs.readFileSync(SOURCE_FILE, 'utf8');
    const root = ts.createSourceFile(SOURCE_FILE, source, ts.ScriptTarget.Latest, true);
    const parts: string[] = [];
    for (const statement of root.statements) {
        if (ts.isFunctionDeclaration(statement)) {
            parts.push(statement.getText(root));
        } else if (
            ts.isVariableStatement(statement) &&
            statement.declarationList.declarations.some((declaration) => LIFTED_CONSTS.has(declaration.name.getText(root)))
        ) {
            parts.push(statement.getText(root));
        }
    }
    const js = ts.transpileModule(parts.join('\n\n'), { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
    // index.ts imports these by name from ../_shared; hand the lifted code the
    // same bindings as parameters.
    const shared: Record<string, unknown> = {
        ...statementParsing,
        ...subscriptionDetection,
        ...merchantCategoryRules,
    };
    const names = Object.keys(shared).filter((name) => name !== 'default' && name !== '__esModule');
    return new Function(
        ...names,
        `${js}\nreturn { parseCSV, parseTransactionsFromCsv, buildDeterministicAnalysis };`,
    )(...names.map((name) => shared[name])) as StatementPath;
}

const statementPath = loadStatementPath();

/** parseCSV -> parseTransactionsFromCsv -> buildDeterministicAnalysis, as the edge function runs it. */
function analyse(csv: string) {
    const parsed = statementPath.parseTransactionsFromCsv(statementPath.parseCSV(csv));
    const analysis = statementPath.buildDeterministicAnalysis(parsed.transactions, '£');
    const names = analysis.subscriptions.map((subscription) => subscription.name).sort();
    const monthlyTotal = analysis.subscriptions.reduce((sum, subscription) => sum + subscription.monthly_amount, 0);
    return { parsed, analysis, names, monthlyTotal };
}

/** Local calendar date, so the assertion does not depend on the machine's timezone. */
function localDate(date: Date | null): string {
    if (!date) return 'undated';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// ── Fixture 1: the synthetic two-month statement that exposed the bug ────────
// (Date,Description,Amount,Balance; DD/MM/YYYY.) Only Netflix, Spotify, Octopus
// and Gymbox are subscriptions.
const SYNTHETIC_STATEMENT = `Date,Description,Amount,Balance
01/08/2026,SALARY ACME LTD,1850.00,3050.00
02/08/2026,RENT - LANDLORD,-750.00,2300.00
05/08/2026,NETFLIX.COM,-10.99,2289.01
07/08/2026,SPOTIFY UK,-11.99,2277.02
09/08/2026,TESCO STORES 2041,-42.18,2234.84
12/08/2026,TFL TRAVEL CHARGE,-38.40,2196.44
14/08/2026,PRET A MANGER,-6.95,2189.49
16/08/2026,SAINSBURYS S/MKT,-37.62,2151.87
19/08/2026,UBER EATS,-24.50,2127.37
21/08/2026,OCTOPUS ENERGY,-68.00,2059.37
23/08/2026,TESCO STORES 2041,-51.07,2008.30
26/08/2026,AMAZON.CO.UK,-29.99,1978.31
28/08/2026,GYMBOX MEMBERSHIP,-45.00,1933.31
01/09/2026,SALARY ACME LTD,1850.00,3783.31
02/09/2026,RENT - LANDLORD,-750.00,3033.31
05/09/2026,NETFLIX.COM,-10.99,3022.32
07/09/2026,SPOTIFY UK,-11.99,3010.33
09/09/2026,TESCO STORES 2041,-42.18,2968.15
12/09/2026,TFL TRAVEL CHARGE,-38.40,2929.75
14/09/2026,PRET A MANGER,-6.95,2922.80
16/09/2026,SAINSBURYS S/MKT,-37.62,2885.18
19/09/2026,UBER EATS,-24.50,2860.68
21/09/2026,OCTOPUS ENERGY,-68.00,2792.68
23/09/2026,TESCO STORES 2041,-51.07,2741.61
26/09/2026,AMAZON.CO.UK,-29.99,2711.62
28/09/2026,GYMBOX MEMBERSHIP,-45.00,2666.62
`;

// ── Fixture 2: three months of a renter's current account, Nationwide style ──
// Preamble lines before the header, quoted cells, "05 Jul 2026" dates, "£10.99"
// money, separate Paid out / Paid in columns and a running balance (opening
// £2,400.00; the closing balance is the one in the preamble).
const RENTER_STATEMENT = `"Account Name:","FlexDirect ****12345"
"Account Balance:","£3,771.11"
"Available Balance: ","£3,771.11"

"Date","Transaction type","Description","Paid out","Paid in","Balance"
"01 Jul 2026","Standing order","J SMITH REF RENT","£925.00","","£1,475.00"
"01 Jul 2026","Visa purchase","TFL TRAVEL CHARGE","£5.60","","£1,469.40"
"02 Jul 2026","Visa purchase","TESCO STORES 3021","£43.18","","£1,426.22"
"02 Jul 2026","Visa purchase","TFL TRAVEL CHARGE","£8.10","","£1,418.12"
"03 Jul 2026","Direct debit","NETFLIX.COM","£10.99","","£1,407.13"
"03 Jul 2026","Visa purchase","DELIVEROO","£18.40","","£1,388.73"
"04 Jul 2026","Direct debit","SPOTIFY UK","£11.99","","£1,376.74"
"05 Jul 2026","Direct debit","PUREGYM LTD","£24.99","","£1,351.75"
"06 Jul 2026","Direct debit","DELIVEROO PLUS","£3.49","","£1,348.26"
"06 Jul 2026","Visa purchase","TFL TRAVEL CHARGE","£3.50","","£1,344.76"
"06 Jul 2026","Visa purchase","PRET A MANGER","£4.75","","£1,340.01"
"07 Jul 2026","Direct debit","UBER *ONE","£5.99","","£1,334.02"
"07 Jul 2026","Visa purchase","AMAZON.CO.UK","£29.99","","£1,304.03"
"07 Jul 2026","Visa purchase","TFL TRAVEL CHARGE","£8.10","","£1,295.93"
"08 Jul 2026","Direct debit","AMAZON PRIME","£8.99","","£1,286.94"
"08 Jul 2026","Visa purchase","UBER *TRIP","£9.20","","£1,277.74"
"09 Jul 2026","Visa purchase","TESCO STORES 3021","£36.72","","£1,241.02"
"10 Jul 2026","Direct debit","OCTOPUS ENERGY","£72.00","","£1,169.02"
"11 Jul 2026","Visa purchase","DELIVEROO","£24.10","","£1,144.92"
"12 Jul 2026","Direct debit","O2 UK","£32.50","","£1,112.42"
"13 Jul 2026","Visa purchase","TFL TRAVEL CHARGE","£2.80","","£1,109.62"
"13 Jul 2026","Visa purchase","PRET A MANGER","£4.75","","£1,104.87"
"14 Jul 2026","Visa purchase","TFL TRAVEL CHARGE","£5.60","","£1,099.27"
"15 Jul 2026","Direct debit","VANGUARD ISA","£100.00","","£999.27"
"16 Jul 2026","Direct debit","TRAINLINE SEASON TICKET","£186.20","","£813.07"
"16 Jul 2026","Visa purchase","TESCO STORES 3021","£51.07","","£762.00"
"17 Jul 2026","Visa purchase","UBER *TRIP","£14.60","","£747.40"
"19 Jul 2026","Visa purchase","DELIVEROO","£21.75","","£725.65"
"20 Jul 2026","Visa purchase","TFL TRAVEL CHARGE","£8.10","","£717.55"
"20 Jul 2026","Visa purchase","PRET A MANGER","£4.75","","£712.80"
"21 Jul 2026","Visa purchase","AMAZON.CO.UK","£14.50","","£698.30"
"21 Jul 2026","Visa purchase","TFL TRAVEL CHARGE","£3.50","","£694.80"
"23 Jul 2026","Visa purchase","TESCO STORES 3021","£28.44","","£666.36"
"25 Jul 2026","Visa purchase","UBER *TRIP","£11.35","","£655.01"
"26 Jul 2026","Bank credit","ACME LTD SALARY","","£2,240.00","£2,895.01"
"27 Jul 2026","Visa purchase","DELIVEROO","£19.90","","£2,875.11"
"27 Jul 2026","Visa purchase","TFL TRAVEL CHARGE","£5.60","","£2,869.51"
"27 Jul 2026","Visa purchase","PRET A MANGER","£4.75","","£2,864.76"
"28 Jul 2026","Visa purchase","TFL TRAVEL CHARGE","£2.80","","£2,861.96"
"01 Aug 2026","Standing order","J SMITH REF RENT","£925.00","","£1,936.96"
"01 Aug 2026","Visa purchase","TESCO STORES 3021","£39.90","","£1,897.06"
"02 Aug 2026","Visa purchase","DELIVEROO","£22.30","","£1,874.76"
"03 Aug 2026","Direct debit","NETFLIX.COM","£10.99","","£1,863.77"
"03 Aug 2026","Visa purchase","TFL TRAVEL CHARGE","£8.10","","£1,855.67"
"03 Aug 2026","Visa purchase","PRET A MANGER","£4.75","","£1,850.92"
"04 Aug 2026","Direct debit","SPOTIFY UK","£11.99","","£1,838.93"
"04 Aug 2026","Visa purchase","TFL TRAVEL CHARGE","£5.60","","£1,833.33"
"05 Aug 2026","Direct debit","PUREGYM LTD","£24.99","","£1,808.34"
"06 Aug 2026","Direct debit","DELIVEROO PLUS","£3.49","","£1,804.85"
"06 Aug 2026","Visa purchase","UBER *TRIP","£12.80","","£1,792.05"
"07 Aug 2026","Direct debit","UBER *ONE","£5.99","","£1,786.06"
"08 Aug 2026","Direct debit","AMAZON PRIME","£8.99","","£1,777.07"
"08 Aug 2026","Visa purchase","TESCO STORES 3021","£47.33","","£1,729.74"
"10 Aug 2026","Direct debit","OCTOPUS ENERGY","£72.00","","£1,657.74"
"10 Aug 2026","Visa purchase","AMAZON.CO.UK","£8.99","","£1,648.75"
"10 Aug 2026","Visa purchase","TFL TRAVEL CHARGE","£3.50","","£1,645.25"
"10 Aug 2026","Visa purchase","PRET A MANGER","£4.75","","£1,640.50"
"11 Aug 2026","Visa purchase","TFL TRAVEL CHARGE","£2.80","","£1,637.70"
"12 Aug 2026","Direct debit","O2 UK","£35.80","","£1,601.90"
"14 Aug 2026","Visa purchase","DELIVEROO","£17.85","","£1,584.05"
"15 Aug 2026","Direct debit","VANGUARD ISA","£100.00","","£1,484.05"
"15 Aug 2026","Visa purchase","TESCO STORES 3021","£22.16","","£1,461.89"
"16 Aug 2026","Direct debit","TRAINLINE SEASON TICKET","£186.20","","£1,275.69"
"17 Aug 2026","Visa purchase","TFL TRAVEL CHARGE","£8.10","","£1,267.59"
"17 Aug 2026","Visa purchase","PRET A MANGER","£4.75","","£1,262.84"
"18 Aug 2026","Visa purchase","TFL TRAVEL CHARGE","£5.60","","£1,257.24"
"21 Aug 2026","Visa purchase","UBER *TRIP","£8.45","","£1,248.79"
"23 Aug 2026","Visa purchase","DELIVEROO","£26.40","","£1,222.39"
"24 Aug 2026","Visa purchase","TFL TRAVEL CHARGE","£3.50","","£1,218.89"
"24 Aug 2026","Visa purchase","PRET A MANGER","£4.75","","£1,214.14"
"25 Aug 2026","Visa purchase","TFL TRAVEL CHARGE","£8.10","","£1,206.04"
"26 Aug 2026","Bank credit","ACME LTD SALARY","","£2,240.00","£3,446.04"
"26 Aug 2026","Visa purchase","AMAZON.CO.UK","£62.40","","£3,383.64"
"29 Aug 2026","Visa purchase","TESCO STORES 3021","£55.20","","£3,328.44"
"30 Aug 2026","Visa purchase","UBER *TRIP","£16.10","","£3,312.34"
"31 Aug 2026","Visa purchase","TFL TRAVEL CHARGE","£2.80","","£3,309.54"
"31 Aug 2026","Visa purchase","PRET A MANGER","£4.75","","£3,304.79"
"01 Sep 2026","Standing order","J SMITH REF RENT","£925.00","","£2,379.79"
"01 Sep 2026","Visa purchase","TFL TRAVEL CHARGE","£5.60","","£2,374.19"
"03 Sep 2026","Direct debit","NETFLIX.COM","£10.99","","£2,363.20"
"03 Sep 2026","Visa purchase","AMAZON.CO.UK","£17.25","","£2,345.95"
"04 Sep 2026","Direct debit","SPOTIFY UK","£11.99","","£2,333.96"
"04 Sep 2026","Visa purchase","DELIVEROO","£20.15","","£2,313.81"
"05 Sep 2026","Direct debit","PUREGYM LTD","£24.99","","£2,288.82"
"05 Sep 2026","Visa purchase","TESCO STORES 3021","£41.65","","£2,247.17"
"06 Sep 2026","Direct debit","DELIVEROO PLUS","£3.49","","£2,243.68"
"07 Sep 2026","Direct debit","UBER *ONE","£5.99","","£2,237.69"
"07 Sep 2026","Visa purchase","TFL TRAVEL CHARGE","£8.10","","£2,229.59"
"07 Sep 2026","Visa purchase","PRET A MANGER","£4.75","","£2,224.84"
"08 Sep 2026","Direct debit","AMAZON PRIME","£8.99","","£2,215.85"
"08 Sep 2026","Visa purchase","TFL TRAVEL CHARGE","£3.50","","£2,212.35"
"10 Sep 2026","Direct debit","OCTOPUS ENERGY","£72.00","","£2,140.35"
"10 Sep 2026","Visa purchase","UBER *TRIP","£10.90","","£2,129.45"
"12 Sep 2026","Direct debit","O2 UK","£33.10","","£2,096.35"
"12 Sep 2026","Visa purchase","DELIVEROO","£23.60","","£2,072.75"
"12 Sep 2026","Visa purchase","TESCO STORES 3021","£33.08","","£2,039.67"
"14 Sep 2026","Visa purchase","TFL TRAVEL CHARGE","£2.80","","£2,036.87"
"14 Sep 2026","Visa purchase","PRET A MANGER","£4.75","","£2,032.12"
"15 Sep 2026","Direct debit","VANGUARD ISA","£100.00","","£1,932.12"
"15 Sep 2026","Visa purchase","TFL TRAVEL CHARGE","£8.10","","£1,924.02"
"16 Sep 2026","Direct debit","TRAINLINE SEASON TICKET","£186.20","","£1,737.82"
"18 Sep 2026","Visa purchase","DELIVEROO","£19.25","","£1,718.57"
"19 Sep 2026","Visa purchase","UBER *TRIP","£13.25","","£1,705.32"
"20 Sep 2026","Visa purchase","TESCO STORES 3021","£49.50","","£1,655.82"
"21 Sep 2026","Visa purchase","TFL TRAVEL CHARGE","£5.60","","£1,650.22"
"21 Sep 2026","Visa purchase","PRET A MANGER","£4.75","","£1,645.47"
"22 Sep 2026","Visa purchase","TFL TRAVEL CHARGE","£3.50","","£1,641.97"
"24 Sep 2026","Visa purchase","AMAZON.CO.UK","£34.80","","£1,607.17"
"26 Sep 2026","Bank credit","ACME LTD SALARY","","£2,240.00","£3,847.17"
"26 Sep 2026","Visa purchase","UBER *TRIP","£7.80","","£3,839.37"
"27 Sep 2026","Visa purchase","TESCO STORES 3021","£26.71","","£3,812.66"
"28 Sep 2026","Visa purchase","TFL TRAVEL CHARGE","£8.10","","£3,804.56"
"28 Sep 2026","Visa purchase","PRET A MANGER","£4.75","","£3,799.81"
"29 Sep 2026","Visa purchase","DELIVEROO","£25.90","","£3,773.91"
"29 Sep 2026","Visa purchase","TFL TRAVEL CHARGE","£2.80","","£3,771.11"
`;

// ── Fixture 3: a small two-month homeowner statement (Date,Description,Amount,Balance; DD/MM/YYYY) ──
const HOMEOWNER_STATEMENT = `Date,Description,Amount,Balance
01/08/2026,HALIFAX MORTGAGE,-1120.45,779.55
03/08/2026,COUNCIL TAX,-148.00,631.55
06/08/2026,TESCO MOBILE,-12.00,619.55
10/08/2026,ADMIRAL INSURANCE,-41.27,578.28
12/08/2026,AMAZON AUDIBLE,-7.99,570.29
14/08/2026,PAPA JOHNS,-21.99,548.30
15/08/2026,AMAZON MUSIC,-10.99,537.31
18/08/2026,SUBWAY,-6.49,530.82
20/08/2026,SHELL ENERGY,-54.00,476.82
28/08/2026,SALARY,2650.00,3126.82
01/09/2026,HALIFAX MORTGAGE,-1120.45,2006.37
03/09/2026,COUNCIL TAX,-148.00,1858.37
06/09/2026,TESCO MOBILE,-12.00,1846.37
10/09/2026,ADMIRAL INSURANCE,-41.27,1805.10
12/09/2026,AMAZON AUDIBLE,-7.99,1797.11
14/09/2026,PAPA JOHNS,-21.99,1775.12
15/09/2026,AMAZON MUSIC,-10.99,1764.13
18/09/2026,SUBWAY,-6.49,1757.64
20/09/2026,SHELL ENERGY,-54.00,1703.64
28/09/2026,SALARY,2650.00,4353.64
`;

describe('analyze-bank-statement deterministic CSV path: what counts as a subscription', () => {
    describe('the synthetic two-month statement', () => {
        const result = analyse(SYNTHETIC_STATEMENT);

        it('reads every row of the file', () => {
            expect(result.parsed.transactions).toHaveLength(26);
            // Elapsed time (1 Aug - 28 Sep = 59 days inclusive / 30.44), not the two
            // calendar months it touches (2026-10-05 months-covered fix).
            expect(result.analysis.months_covered).toBe(1.94);
        });

        it('lists only the four real subscriptions, not rent, travel, groceries, takeaway or Amazon', () => {
            expect(result.names).toEqual(['Gymbox Membership', 'Netflix.Com', 'Octopus Energy', 'Spotify Uk']);
        });

        it('the subscription load is £135.98 a month, not £1,023', () => {
            expect(result.monthlyTotal).toBeCloseTo(135.98, 2);
        });

        it('still reads income from the salary credit', () => {
            // 2 x 1850 over 1.94 elapsed months: the window ends before the third
            // payday, so elapsed-time averaging reads ~3% above one salary.
            expect(result.analysis.monthly_income_estimate).toBe(1907);
        });
    });

    describe('a renter with three months of statements', () => {
        const result = analyse(RENTER_STATEMENT);

        it('parses every row cleanly (preamble, quoted cells, month-name dates, £ amounts)', () => {
            const { transactions, opening, closing } = result.parsed;
            expect(transactions).toHaveLength(115);
            expect(opening).toBeCloseTo(2400, 2);
            expect(closing).toBeCloseTo(3771.11, 2);

            const dates = transactions.map((tx) => localDate(tx.date)).sort();
            expect(dates[0]).toBe('2026-07-01');
            expect(dates[dates.length - 1]).toBe('2026-09-29');
            expect(dates).not.toContain('undated');

            const credits = transactions.filter((tx) => tx.amount > 0);
            expect(credits.map((tx) => [tx.merchant, tx.amount, tx.category])).toEqual(
                Array(3).fill(['ACME LTD SALARY', 2240, 'Income']),
            );
            expect(transactions.filter((tx) => tx.amount < 0)).toHaveLength(112);
            expect(result.analysis.months_covered).toBe(2.99);
            // 3 x 2240 over 2.99 elapsed months (was an even 3 calendar months).
            expect(result.analysis.monthly_income_estimate).toBe(2247);
        });

        it('lists exactly the eight real subscriptions', () => {
            expect(result.names).toEqual([
                'Amazon Prime',
                'Deliveroo Plus',
                'Netflix.Com',
                'O2 Uk',
                'Octopus Energy',
                'Puregym Ltd',
                'Spotify Uk',
                'Uber *One',
            ]);
        });

        it('adds up to £172.24 a month', () => {
            // 10.99 + 11.99 + 72.00 + 33.80 (O2 averaged) + 24.99 + 3.49 + 5.99 + 8.99
            expect(result.monthlyTotal).toBeCloseTo(172.24, 2);
        });

        it.each([
            ['J SMITH REF RENT', 'J Smith Ref Rent'],
            ['VANGUARD ISA', 'Vanguard Isa'],
            ['TRAINLINE SEASON TICKET', 'Trainline Season Ticket'],
            ['TFL TRAVEL CHARGE', 'Tfl Travel Charge'],
            ['TESCO STORES', 'Tesco Stores'],
            ['PRET A MANGER', 'Pret A Manger'],
            ['DELIVEROO', 'Deliveroo'],
            ['UBER *TRIP', 'Uber *Trip'],
            ['AMAZON.CO.UK', 'Amazon.Co.Uk'],
        ])('%s is on the statement but is not reported as a subscription', (merchant, title) => {
            // Not vacuous: the rows really were parsed...
            expect(result.parsed.transactions.some((tx) => tx.merchant === merchant)).toBe(true);
            // ...and still did not make the list.
            expect(result.names).not.toContain(title);
        });
    });

    describe('a homeowner', () => {
        const result = analyse(HOMEOWNER_STATEMENT);

        it('reads every row', () => {
            expect(result.parsed.transactions).toHaveLength(20);
            expect(result.analysis.months_covered).toBe(1.94);
        });

        it('mortgage, Papa John\'s and Subway are spending, not subscriptions', () => {
            expect(result.names).not.toContain('Halifax Mortgage');
            expect(result.names).not.toContain('Papa Johns');
            expect(result.names).not.toContain('Subway');
        });

        it('Tesco Mobile, Admiral Insurance and Shell Energy are real fixed bills and stay', () => {
            // Shell Energy is a supplier, not a petrol station: it must be filed under
            // Bills, not caught by the Transport "shell" fuel rule and gated out.
            expect(result.names).toEqual(expect.arrayContaining(['Tesco Mobile', 'Admiral Insurance', 'Shell Energy']));
        });

        it('Amazon Audible and Amazon Music stay: a known subscription product is never gated', () => {
            // Both are filed under Shopping (the "amazon" rule), a gated category, but
            // the name itself says Audible / Amazon Music. They keep exactly the
            // behaviour they had before the category gate: a discretionary brand
            // that charges the identical price on a clean monthly cycle.
            const categories = new Set(
                result.parsed.transactions
                    .filter((tx) => tx.merchant === 'AMAZON AUDIBLE' || tx.merchant === 'AMAZON MUSIC')
                    .map((tx) => tx.category),
            );
            expect([...categories]).toEqual(['Shopping']);
            expect(result.names).toEqual(expect.arrayContaining(['Amazon Audible', 'Amazon Music']));
        });

        it('council tax is still returned', () => {
            // Out of scope for this fix: council tax is filed under Bills, a fixed
            // monthly charge, so it is reported like the energy bill.
            expect(result.names).toContain('Council Tax');
            expect(result.names).toEqual([
                'Admiral Insurance',
                'Amazon Audible',
                'Amazon Music',
                'Council Tax',
                'Shell Energy',
                'Tesco Mobile',
            ]);
            expect(result.monthlyTotal).toBeCloseTo(148 + 12 + 41.27 + 54 + 7.99 + 10.99, 2);
        });
    });

    it('buildDeterministicAnalysis passes the row category to classifyRecurringMerchant', () => {
        // Wiring guard: the behaviour above only holds while the category reaches
        // the classifier. Dropping that argument silently reverts to the bug.
        const source = fs.readFileSync(SOURCE_FILE, 'utf8');
        const root = ts.createSourceFile(SOURCE_FILE, source, ts.ScriptTarget.Latest, true);
        const fn = root.statements.find(
            (statement): statement is import('typescript').FunctionDeclaration =>
                ts.isFunctionDeclaration(statement) && statement.name?.text === 'buildDeterministicAnalysis',
        );
        if (!fn) throw new Error('buildDeterministicAnalysis not found in analyze-bank-statement/index.ts');
        expect(fn.getText(root)).toMatch(/classifyRecurringMerchant\(\s*name\s*,\s*rows\s*,[^)]*\bcategory\b/);
    });
});
