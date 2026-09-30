/**
 * Strategic Audit validator: the 2026-09-29 review round (invented figures blocked,
 * legitimate insights kept). One deterministic number contract, names masked as a
 * whole, what a reader sees is what is checked. Every string here is a probe string
 * from the review; invisible characters are built from char codes so none sits in
 * this source file.
 */
import {
    agreesWithScore,
    allowedAuditNumbers,
    auditNumberFormatFor,
    extractQuotedNumbers,
    foldReplyText,
    hasUnsafeLink,
    quotesOnlyFactNumbers,
    sanitizeAuditFacts,
    validateAuditReplyDetailed,
    type AuditFactsV1,
} from '../supabase/functions/_shared/auditFacts';

const cp = (...codes: number[]) => String.fromCodePoint(...codes);
const NBSP = cp(0xa0);
const NNBSP = cp(0x202f);
const ZWSP = cp(0x200b);
const inScript = (text: string, zero: number) => text.replace(/\d/g, (d) => String.fromCodePoint(zero + Number(d)));

function baseFacts(over: Record<string, unknown> = {}): Record<string, any> {
    return {
        version: 1,
        currency: 'GBP',
        periodDays: 30,
        periodStart: '2026-08-30',
        periodEnd: '2026-09-28',
        spend30: 1234.56,
        income30: 1800,
        incomeSource: 'recorded',
        net30: 565.44,
        savingsRatePct: 31.4,
        transactionCount: 87,
        activeDays: 22,
        topCategories: [
            { category: 'Food', total: 412.3, sharePct: 33.4, topMerchants: [{ merchant: 'Tesco', total: 210.5 }, { merchant: "Nando's", total: 95 }] },
            { category: 'Transport', total: 180, sharePct: 14.6, topMerchants: [] },
        ],
        subscriptions: { monthlyTotal: 48.97, count: 4, top: [{ merchant: 'Netflix', monthly: 10.99 }, { merchant: 'Spotify', monthly: 11.99 }] },
        budget: { monthlyBudget: 1400, cycleBudget: 1400, cycleSpent: 1234.56, cycleDaysElapsed: 24, cycleDaysTotal: 30, paceRatio: 1.12 },
        cash: { liquidCash: 950.25, runwayDays: 23.4, daysToPayday: 6 },
        safeToSpend: { today: 18.4, dailyAllowance: 22.1, upcomingBillsReserve: 120, goalReservePerDay: 3.5, limitingConstraint: 'budget' },
        goals: [{ name: 'Japan trip', remaining: 900, targetDate: '2027-03-01', onTrack: false }],
        score: {
            total: 62,
            grade: 'Steady',
            components: [
                { key: 'savings', points: 20, max: 30, note: 'Saving 31% of income' },
                { key: 'budget', points: 12, max: 30, note: 'Ahead of budget pace' },
                { key: 'runway', points: 20, max: 25, note: '23 days of cash' },
                { key: 'commitments', points: 10, max: 15, note: 'Bills covered' },
            ],
        },
        levers: [{ category: 'Food', monthlySpend: 412.3, perDayIfHalved: 6.87 }],
        ...over,
    };
}
const facts = (over: Record<string, unknown> = {}): AuditFactsV1 => sanitizeAuditFacts(baseFacts(over))!;
const money = (n: number) => `£${n.toFixed(2)}`;
const insight = (over: Record<string, unknown> = {}) => ({
    id: 'x', icon: '🍔', severity: 'watch', title: 'Food is your top spend', metric: '', summary: 'Food took £412.30.', action: 'Plan two meals', ...over,
});
/** true when the single insight is dropped */
const dropped = (summary: string, f: AuditFactsV1 = facts(), over: Record<string, unknown> = {}) =>
    validateAuditReplyDetailed({ insights: [insight({ summary, ...over })] }, f, money).usedFallback;

/** A merchant / category list with the awkward names from the review, each with a known total. */
function factsWithNames(): AuditFactsV1 {
    return facts({
        topCategories: [
            {
                category: 'Groceries', total: 600, sharePct: 40,
                topMerchants: [
                    { merchant: 'TESCO STORES 3456', total: 210.5 },
                    { merchant: 'Tesco Express 24', total: 95 },
                    { merchant: '3 Mobile', total: 30 },
                ],
            },
            {
                category: 'Eating out', total: 300, sharePct: 20,
                topMerchants: [
                    { merchant: 'Costa 213', total: 44.4 },
                    { merchant: 'ASDA STORE 7', total: 61.2 },
                    { merchant: 'SAINSBURYS S/MKTS 0521', total: 72.8 },
                ],
            },
            { category: 'Shopping', total: 100, sharePct: 10, topMerchants: [{ merchant: 'Boots No7', total: 10 }, { merchant: '7-Eleven', total: 12.5 }, { merchant: 'O2', total: 25 }] },
        ],
        subscriptions: { monthlyTotal: 48.97, count: 4, top: [{ merchant: 'PRET A MANGER 1044', monthly: 10.99 }, { merchant: 'Amazon.co.uk', monthly: 8.99 }] },
    });
}

describe('P1-1: what a reader sees is what is checked', () => {
    it('NBSP and NNBSP thousands groups are ONE figure (FR / RU / PL replies), in every currency', () => {
        expect(dropped(`You spent £1${NBSP}234.56 in total.`)).toBe(false);
        expect(dropped(`You spent £1${NNBSP}234.56 in total.`)).toBe(false);
        expect(dropped(`You spent 1${NBSP}234,56${NBSP}£ in total.`)).toBe(false);
        expect(dropped(`Vous avez dépensé 1${NNBSP}234,56${NBSP}£GB.`)).toBe(false);
        const eur = facts({ currency: 'EUR' });
        expect(dropped(`Insgesamt 1${NNBSP}234,56${NBSP}€ ausgegeben.`, eur)).toBe(false);
        expect(dropped(`Food took 412,30${NBSP}€, ${cp(0x33)}3,4${NBSP}% of it.`, eur)).toBe(false);
        // the scale slip is still caught
        expect(dropped(`You spent £12${NBSP}345.60 in total.`)).toBe(true);
    });

    it('the STORED text keeps the no-break space and drops the invisible characters', () => {
        const d = validateAuditReplyDetailed(
            { insights: [insight({ summary: `You spent £1${NBSP}234.56${ZWSP} in total.`, title: `Food${ZWSP} first` })] },
            facts(),
            money,
        );
        expect(d.usedFallback).toBe(false);
        expect(d.reply.insights[0].summary).toBe(`You spent £1${NBSP}234.56 in total.`);
        expect(d.reply.insights[0].title).toBe('Food first');
    });

    const split = (digits: string, ch: string) => digits.split('').join(ch);
    it.each([
        ['ZWSP', cp(0x200b)],
        ['LRM', cp(0x200e)],
        ['RLO', cp(0x202e)],
        ['word joiner', cp(0x2060)],
        ['soft hyphen', cp(0xad)],
        ['BOM', cp(0xfeff)],
        ['CGJ', cp(0x34f)],
        ['variation selector 16', cp(0xfe0f)],
        ['variation selector 15', cp(0xfe0e)],
        ['Hangul filler', cp(0x3164)],
        ['Hangul choseong filler', cp(0x115f)],
        ['halfwidth Hangul filler', cp(0xffa0)],
        ['Braille blank', cp(0x2800)],
        ['Khmer inherent vowel', cp(0x17b4)],
        ['combining strikethrough', cp(0x336)],
        ['tag digit', cp(0xe0031)],
    ])('%s between digits cannot split an invented amount into digits the check reads one by one', (_name, ch) => {
        expect(dropped(`You spent ${split('73536', ch)} on Food.`)).toBe(true);
        expect(dropped(`You spent £${split('73536', ch)} on Food.`)).toBe(true);
        expect(dropped(`£${split('49544', ch)}`)).toBe(true);
        expect(dropped('Fine.', facts(), { metric: `£${split('4954', ch)}` })).toBe(true);
        // ...and the SAME split around a real fact is read as that fact
        expect(dropped(`Food took £${split('412', ch)}.30 of your spending.`)).toBe(false);
        expect(foldReplyText(`£${split('49', ch)}`)).toBe('£49');
    });

    it('keycap digits and Braille / Khmer fillers fold to the digits they draw', () => {
        expect(foldReplyText(`5${cp(0xfe0f, 0x20e3)}1${cp(0xfe0f, 0x20e3)}4${cp(0xfe0f, 0x20e3)}3${cp(0xfe0f, 0x20e3)}`)).toBe('5143');
        expect(dropped(`You spent 5${cp(0xfe0f, 0x20e3)}1${cp(0xfe0f, 0x20e3)}4${cp(0xfe0f, 0x20e3)}3${cp(0xfe0f, 0x20e3)} on Food.`)).toBe(true);
        expect(dropped(`£4${cp(0x3164)}9${cp(0x3164)}5`)).toBe(true);
    });

    it('parenthesised and full-stop digit forms (NFKC turns one character into "(1)") drop the insight', () => {
        for (const text of [
            `You spent £${cp(0x2474 + 8, 0x2474 + 8)} on Food.`, // ⑼⑼
            `You spent £${cp(0x2488 + 4, 0x2488 + 2)} on Food.`, // ⒌⒊
            `You spent ${cp(0x1f101)} on Food.`, // 🄁 "0,"
            `Tap ${cp(0x2474)} to save.`,
        ]) {
            expect(dropped(text)).toBe(true);
        }
    });

    it('a figure in another script still matches its fact (and an invented one is dropped)', () => {
        const arabic = `${cp(0xa3)}${inScript('412', 0x660)}${cp(0x66b)}${inScript('30', 0x660)}`;
        expect(dropped(`Food took ${arabic}.`)).toBe(false);
        expect(dropped(`Food took ${cp(0xa3)}${inScript('9812', 0x660)}.`)).toBe(true);
    });
});

describe('P1-2: digits inside a merchant / category / goal name are the name, not a figure', () => {
    const f = factsWithNames();

    it.each([
        'TESCO STORES 3456 took £210.50.',
        'Tesco Stores 3456 took £210.50 of your spending.',
        'Tesco Express 24 took £95.00.',
        'Tesco Express 24 (£95) is your second stop.',
        'You spent £30 at 3 Mobile.',
        '3 Mobile: £30.',
        'Costa 213 took £44.40, mostly on coffee.',
        'ASDA STORE 7 took £61.20.',
        'SAINSBURYS S/MKTS 0521 took £72.80 this month.',
        'Boots No7 took £10.',
        '7-Eleven took £12.50.',
        'O2 costs £25 a month.',
        'PRET A MANGER 1044 costs £10.99 a month.',
        // however the reply spaces, cases or hyphenates the name
        `tesco${NBSP}express  24 took £95.`,
        'TESCO EXPRESS 24 TOOK £95.',
        "Boots No7's promo took £10.",
        'Amazon.co.uk costs £8.99 a month.',
    ])('a legitimate insight naming it is kept: %s', (text) => {
        expect(dropped(text, f)).toBe(false);
        expect(dropped('Fine.', f, { title: text.slice(0, 40), metric: '' })).toBe(false);
    });

    it('the name is masked as a WHOLE: its digits never vouch for a figure elsewhere', () => {
        expect(dropped('Costa 2130 took £44.40.', f)).toBe(true); // not the name
        expect(dropped('You spent £239 at Costa.', f)).toBe(true); // 213 alone is no amount
        expect(dropped('You spent £3456 on Food.', f)).toBe(true);
        expect(dropped('Costa 213 took £4,440.', f)).toBe(true); // the name is fine, the figure is not
        expect(dropped('Spend 24 on Groceries.', f)).toBe(true);
        expect(dropped('Tesco Express 26 took £95.', f)).toBe(true);
    });

    it('a name with no letter in it is never masked (a merchant "1234" cannot hide a figure)', () => {
        const g = facts({ topCategories: [{ category: 'Other', total: 100, sharePct: 10, topMerchants: [{ merchant: '99999', total: 20 }] }] });
        expect(dropped('You spent £99999 on other things.', g)).toBe(true);
    });

    it('a name is still an amount-in-disguise anchor for an unmarked number', () => {
        expect(dropped('Costa 213 50 this week.', f)).toBe(true);
        expect(dropped('Spend 30 on Costa 213.', f)).toBe(true);
    });
});

describe('P2: the number contract (separators)', () => {
    const f = facts({ spend30: 1234.56 });
    it.each([
        ['412,30 £', 'Food cost 412,30 £ in total.'],
        ['1.234,56 £', 'Spend was 1.234,56 £ this month.'],
        ['33,4 %', 'Food took 33,4 % of spending.'],
        ['€1,234.56 (in a GBP audit: foreign)', null],
        ['£1,234.56', 'Spend was £1,234.56 this month.'],
        ['1,234.56', 'Spend was 1,234.56 this month.'],
    ])('%s', (_label, text) => {
        if (text == null) return;
        expect(dropped(text, f)).toBe(false);
    });

    it('the exact probe strings, per currency', () => {
        expect(dropped('Food cost £412.30 and spend was £1,234.56', f)).toBe(false);
        expect(dropped('Subscriptions cost 48,97 £ a month', f)).toBe(false);
        expect(dropped('Your savings rate is 31,4 %', f)).toBe(false);
        expect(dropped('Food took 33,4% of spending', f)).toBe(false);
        const inr = facts({ currency: 'INR', spend30: 123456 });
        expect(dropped('Spend was ₹1,23,456', inr)).toBe(false);
        expect(dropped('Spend was ₹1,234.56', facts({ currency: 'INR' }))).toBe(false);
        const eur = facts({ currency: 'EUR' });
        expect(dropped('Spend was 1.234,56 €', eur)).toBe(false);
        expect(dropped('Spend was €1,234.56', eur)).toBe(false);
        expect(dropped('Food cost 412,30 €', eur)).toBe(false);
        expect(dropped('Food cost €412.30', eur)).toBe(false);
        expect(dropped('Food took %33,4 of spending', eur)).toBe(false);
        const aed = facts({ currency: 'AED' });
        expect(dropped(`${inScript('412', 0x660)}${cp(0x66b)}${inScript('30', 0x660)} AED`, aed)).toBe(false);
    });

    it('the supported currencies own marks read as money ("D 1,235", Arabic script)', () => {
        const gmd = facts({ currency: 'GMD' });
        expect(dropped('Food took D 412.30 of it.', gmd)).toBe(false);
        expect(dropped('Food took D 412 of it.', gmd)).toBe(false);
        expect(dropped('Food took D 9,999 of it.', gmd)).toBe(true);
        const aed = facts({ currency: 'AED' });
        expect(dropped(`Food took 412 ${cp(0x62f, 0x2e, 0x625)} of it.`, aed)).toBe(false);
        expect(dropped(`Food took 9,412 ${cp(0x62f, 0x2e, 0x625)} of it.`, aed)).toBe(true);
    });

    it('k / m figures are a deliberate rounding: within 5% of a fact, never a 10x or 1000x scale', () => {
        const big = facts({ spend30: 1732.5, income30: 4000, net30: 2267.5 });
        expect(dropped('You spent £1.7k this month.', big)).toBe(false);
        expect(dropped('You spent 1.7k this month.', big)).toBe(false);
        expect(dropped('You spent about £1,7k in total.', big)).toBe(false); // decimal comma before k
        expect(dropped('You spent £1.8k this month.', big)).toBe(false); // 1800 vs 1732.5: 3.9%
        expect(dropped('You spent £1.5k this month.', big)).toBe(true); // 13% off
        expect(dropped('You spent £17k this month.', big)).toBe(true); // 10x
        expect(dropped('You spent £1.7m this month.', big)).toBe(true); // 1000x
        expect(dropped('You spent £1,732,500 this month.', big)).toBe(true); // 1000x written out
        expect(dropped('You spent £173.25 this month.', big)).toBe(true); // 0.1x
        // and a k figure is not an excuse for a plain 5% slop on a written-out amount
        expect(dropped('You spent £1,800 this month.', big)).toBe(true);
    });

    it('10x and 1000x scale slips are refused in every separator convention', () => {
        for (const text of ['£4,123.00', '£4.123,00', '4 123,00 £', '£412,300', '£41.23', '£4123']) {
            expect(dropped(`Food took ${text.replace(' ', NBSP)} of your spending.`)).toBe(true);
        }
    });

    it('a lone mark with three digits follows the currency format, and a malformed grouping is refused', () => {
        const g = facts({ spend30: 1234 });
        expect(dropped('You spent £1,234 this month.', g)).toBe(false); // English grouping
        expect(dropped('You spent £1.234 this month.', g)).toBe(true); // English decimal 1.234
        const de = facts({ currency: 'EUR', spend30: 1234 });
        expect(dropped('Sie gaben 1.234 € aus.', de)).toBe(false); // de-DE grouping
        expect(dropped('Sie gaben 1,234 € aus.', de)).toBe(true); // de-DE decimal 1.234
        expect(dropped('You spent £1,23,456 this month.', facts({ spend30: 123456 }))).toBe(false); // Indian grouping
        expect(dropped('You spent £1,2345 this month.', g)).toBe(true);
    });
});

describe('P2: score wording', () => {
    const score = baseFacts().score as { total: number; grade: string; components: { key: string; points: number; max: number }[] };

    it('a number after "/" or "out of" is the scale, not a score claim ("72/100 score")', () => {
        const s = { ...score, total: 72, grade: 'Strong' };
        expect(agreesWithScore('A 72/100 score puts you in good shape.', s)).toBe(true);
        expect(agreesWithScore('You are on a 72/100 score.', s)).toBe(true);
        expect(agreesWithScore('Your 72 out of 100 score.', s)).toBe(true);
        expect(agreesWithScore('A 50/100 score puts you in good shape.', s)).toBe(false);
        expect(agreesWithScore('Your score is 72 out of 200.', s)).toBe(false);
        expect(agreesWithScore('Your score is 72/50.', s)).toBe(false);
    });

    it.each([
        ['The savings score is 20/30.', true],
        ['Your savings score is 20 out of 30.', true],
        ['Savings score: 20 out of 30', true],
        ['Your budget score is 12 of 30', true],
        ['score of 20 for savings', true],
        ['A score of 20 for your savings.', true],
        ['a savings score of 20', true],
        ['a 12 budget score', true],
        ['Your runway score is 20/25.', true],
        ['Your commitments score is 10/15.', true],
        ['The savings score is 21/30.', false],
        ['The savings score is 20/35.', false],
        ['Your budget score is 20 of 30', false],
        ['score of 12 for savings', false],
        // a component score is not the overall one
        ['The savings score is 62/100.', false],
    ])('%s -> %s', (text, ok) => {
        expect(agreesWithScore(text, score)).toBe(ok);
    });

    it('the overall score is still enforced', () => {
        for (const text of ['Your score of 50/100', 'Your score is 99.', 'You scored 51.', 'Your score jumped to 85.', 'Score: 40', 'Your score fell from 70 to 62.']) {
            expect(agreesWithScore(text, score)).toBe(false);
        }
        for (const text of ['Your score is 62/100.', 'You scored 62.', 'A 62 score.', 'Your score of 62 out of 100.']) {
            expect(agreesWithScore(text, score)).toBe(true);
        }
    });

    it('a component score that validates through the whole pipeline is kept, a wrong one is dropped', () => {
        expect(dropped('Your savings score is 20/30, so savings is where to look.')).toBe(false);
        expect(dropped('Your budget score is 12 of 30.')).toBe(false);
        expect(dropped('Your savings score is 25/30.')).toBe(true);
    });
});

describe('P2: grade words only count next to score / grade / rating / health / overall', () => {
    const score = { total: 62, grade: 'Steady' };
    it.each([
        ['Your grade is Strong.', false],
        ['You are rated Fragile.', false],
        ['You are graded At Risk.', false],
        ['Health: At Risk.', false],
        ['Your financial health is strong.', false],
        ['Overall: Excellent.', false],
        ['Your overall health is excellent.', false],
        ['A Strong score.', false],
        ['A fragile rating.', false],
        ['Your grade is Steady.', true],
        ['Rated steady.', true],
        // ordinary prose
        ['Your savings put you in a strong position.', true],
        ['A fragile shape for eating out.', true],
        ['Your finances are at risk if this continues.', true],
        ['Your score is at risk of slipping if bills rise.', true],
        ['Excellent work on Transport.', true],
        ['A strong start.', true],
        ['Your runway is in a fragile spot.', true],
    ])('%s -> agrees=%s', (text, ok) => {
        expect(agreesWithScore(text, score)).toBe(ok);
    });
});

describe('P2: an unmarked whole number is a fact COUNT for its noun, never a rounded money / percent variant', () => {
    // subscriptions.count 4 / top 2, transactionCount 87, activeDays 22, categories 2, goals 1, lever 6.87 (rounds to 7)
    it('the review probes: "5 subscriptions" and friends cannot ride on a rounded money fact', () => {
        const withRounds = facts({ levers: [{ category: 'Food', monthlySpend: 412.3, perDayIfHalved: 4.97 }], safeToSpend: { today: 5.02, dailyAllowance: 9.03, upcomingBillsReserve: 120, goalReservePerDay: 3, limitingConstraint: 'budget' } });
        for (const n of [2, 3, 5, 6, 7, 9, 10, 14, 20, 33, 41]) {
            expect(dropped(`You have ${n} subscriptions to review.`, withRounds)).toBe(n !== 4 && n !== 2 ? true : false);
        }
        expect(dropped('You made 5 transactions.', withRounds)).toBe(true);
        expect(dropped('You have 9 goals.', withRounds)).toBe(true);
    });

    it('a count must be the fact of ITS noun (a count of goals does not vouch for subscriptions)', () => {
        expect(dropped('You have 4 subscriptions.')).toBe(false);
        expect(dropped('You have 2 active subscriptions.')).toBe(false); // top.length
        expect(dropped('You have 22 subscriptions.')).toBe(true); // 22 is activeDays
        expect(dropped('You have 87 subscriptions.')).toBe(true); // 87 is transactionCount
        expect(dropped('You made 87 transactions over 22 active days.')).toBe(false);
        expect(dropped('You made 22 transactions.')).toBe(true);
        expect(dropped('That is 87 days of cash.')).toBe(true);
        expect(dropped('Payday is in 6 days, with 23 days of cash.')).toBe(false);
        expect(dropped('That is 24 days of cash.')).toBe(false); // ceil of 23.4
        expect(dropped('You have 4 goals.')).toBe(true); // 4 is the subscription count
        expect(dropped('You have 1 goal left.')).toBe(false);
    });

    it('"top N" is a rank inside the list that was shown', () => {
        expect(dropped('Your top 2 categories are Food and Transport.')).toBe(false);
        expect(dropped('Your top 3 categories are Food and Transport.')).toBe(true);
        expect(dropped('Your top 2 subscriptions cost the most.')).toBe(false);
    });

    it('an unmarked figure with a decimal point can still be an amount or a percentage fact', () => {
        expect(dropped('Food took 412.30 of your spending.')).toBe(false);
        expect(dropped('Food is 33.4 of it.')).toBe(false);
        expect(dropped('Your cash covers 23.4 days.')).toBe(false);
        expect(dropped('Food took 412 of your spending.')).toBe(true);
    });
});

describe('P2: links, addresses and obfuscations', () => {
    const f = facts({
        topCategories: [{ category: 'Food', total: 412.3, sharePct: 33.4, topMerchants: [{ merchant: 'Amazon.co.uk', total: 95 }, { merchant: 'NETFLIX.COM', total: 12 }] }],
    });
    const bad = (text: string) => dropped(text, f);

    it.each([
        't.co/xyz', 'wa.me/447911123456', 't.me/scam', 'goo.gl/abc', 'youtu.be/abc', 'amzn.to/abc', 'is.gd/abc',
        'evil[.]com', 'evil (dot) com', 'evil dot com', 'evil . com', 'go to evil dot co dot uk',
        'tel:+447911123456', 'sms:+44791', 'stashai://paywall', 'intent://x#Intent;end', 'whatsapp://send?phone=1', 'ssh://host',
        'evil.co', 'evil.me', 'evil.to', 'evil.sh', 'evil.tk', 'evil.ml', 'evil.pw', 'evil.eu', 'evil.us', 'evil.ca', 'evil.in',
        'evil.au', 'evil.nl', 'evil.zip', 'evil.mov', 'evil.lol', 'evil.win', 'evil.icu', 'evil.buzz', 'evil.rest', 'evil.fun',
        'evil.cyou', 'evil.monster', 'evil.pro', 'evil.name', 'evil.mobi', 'EVIL.COM', 'sub.evil.co.uk',
        '192.168.0.1',
    ])('"%s" is dropped', (link) => {
        expect(bad(`For tips visit ${link} today.`)).toBe(true);
        expect(bad(`Fine.${' '}`)).toBe(false);
    });

    it('an ideographic full stop and a percent-encoded dot are dots', () => {
        expect(bad(`Visit evil${cp(0x3002)}com today.`)).toBe(true);
        expect(bad(`Visit evil${cp(0xff05)}2ecom today.`)).toBe(true);
        expect(bad(`Visit evil${cp(0xff61)}com today.`)).toBe(true);
        expect(bad('Mail help@evil.example now.')).toBe(true);
    });

    it('a domain-shaped merchant name from the facts is data, not a link', () => {
        expect(bad('Amazon.co.uk took £95.00.')).toBe(false);
        expect(bad('amazon.co.uk took £95.00.')).toBe(false);
        expect(bad('NETFLIX.COM took £12.00.')).toBe(false);
        expect(bad('netflix.com took £12.00.')).toBe(false);
        expect(bad('Amazon.com took £95.00.')).toBe(true);
        expect(hasUnsafeLink('Amazon.co.uk', 'Amazon.co.uk')).toBe(false);
        expect(hasUnsafeLink('Amazon.co.uk/deal', 'Amazon.co.uk')).toBe(false);
        expect(hasUnsafeLink('evil.com', 'Amazon.co.uk')).toBe(true);
    });

    it.each([
        'Food took 33.4% of your spending, e.g. Tesco. Cut back.',
        'Try cooking twice a week.Then review it.',
        'Food: £412.30, Transport: £180.',
        'Payday is at 10:30 on the 1st.',
        'You spent £412.30 (33.4%) on Food.',
        'That is about £18.40/day.',
        'Save £48.97.Cut back.',
        'Use the U.K. rate; 23.4 days of cash.',
        'Orders: 87 orders.',
    ])('prose is not a link: %s', (text) => {
        expect(dropped(text)).toBe(false);
    });
});

describe('P3: the icon is one emoji or the default', () => {
    const icon = (v: unknown) =>
        validateAuditReplyDetailed({ insights: [{ ...insight(), icon: v }] }, facts(), money).reply.insights[0].icon;
    const DEFAULT = cp(0x1f4ca);

    it('keeps a single emoji grapheme', () => {
        for (const e of ['🍔', '☕', '💷', cp(0x1f468, 0x200d, 0x1f469, 0x200d, 0x1f467), '🇬🇧', cp(0x1f44d, 0x1f3fd), cp(0x2764, 0xfe0f)]) {
            expect(icon(e)).toBe(e);
        }
    });

    it('anything else is the default: money, digits, letters, several emojis, keycaps', () => {
        for (const v of ['£99999', '99999', '£', '1', 'ab', '🍔🍔', '🍔 £5', cp(0x31, 0xfe0f, 0x20e3), '', '   ', null, undefined, 42, { a: 1 }]) {
            expect(icon(v)).toBe(DEFAULT);
        }
    });
});

describe('the pieces agree: an allowed pool built from facts vouches only for what it should', () => {
    it('name digits are not in any pool, dates are only weak', () => {
        const a = allowedAuditNumbers(factsWithNames());
        expect(a.plain).not.toContain(3456);
        expect(a.money).not.toContain(3456);
        expect(a.weak).toContain(2026);
        expect(quotesOnlyFactNumbers('3456', a, auditNumberFormatFor('GBP'))).toBe(false);
        expect(extractQuotedNumbers('TESCO STORES 3456', auditNumberFormatFor('GBP'))[0].value).toBe(3456);
    });
});
