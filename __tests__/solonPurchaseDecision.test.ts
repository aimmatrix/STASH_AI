// Solon's purchase decision truth table (Agent 2, 2026-10-12).
//
// Separates the four things "Solon said Skip it" can mean:
//   1. the financially justified answer is a no (kept: not_yet -> skip),
//   2. a reasonable spend was rejected (small overrun of today's remainder -> go),
//   3. the public tag misdescribes the computed result (essential gap -> wait),
//   4. missing / stale / mis-read context made it look worse (extraction fixes).
// Every case is synthetic. The engine verdict (yes / yes_if / not_yet / no_price)
// and the affordability_result envelope are unchanged; only Solon's tag is read
// from the whole check. See the "Request to Agent 1" in agent-2-handoff.md.

import {
    checkPurchase,
    extractPurchase,
    PURCHASE_CHECK_HEADER,
    purchaseVerdictSentence,
    readPurchaseContext,
    renderPurchaseCheckBlock,
    SOLON_PURCHASE_CHECK_HEADER,
    solonVerdictFor,
    type CheckResult,
    type Purchase,
} from '../supabase/functions/_shared/purchaseCheck';

const NOW = '2026-09-24'; // Thursday

// £40 a day, 14 days to payday, £560 spendable (= 40 × 14), goal on the books.
function gbp(o: Record<string, unknown> = {}) {
    return {
        current_date: 'Thursday, 24 September 2026',
        currency: 'GBP',
        wallet_balance: '£900.00',
        monthly_income: '£2200.00',
        safe_to_spend_today: '£40.00',
        daily_allowance: '£40.00',
        spent_today_discretionary: '£0.00',
        true_safe_to_spend: '£560.00',
        cashflow: { cycle_days_remaining: 14 },
        goals: [{ name: 'Laptop', priority: 'high', target: '£450.00', saved: '£180.00', remaining: '£270.00' }],
        ...o,
    };
}

const TIGHT = {
    safe_to_spend_today: '£10.00',
    daily_allowance: '£10.00',
    true_safe_to_spend: '£70.00',
    cashflow: { cycle_days_remaining: 7 },
};
const EIGHT_LEFT = { safe_to_spend_today: '£8.00', spent_today_discretionary: '£32.00' };

function run(ctx: object, message: string, history?: Array<{ role: string; text: string }>): CheckResult {
    const p = extractPurchase(message, 'GBP', NOW, { history });
    if (!p) throw new Error(`not a purchase: ${message}`);
    return checkPurchase(readPurchaseContext(ctx), p, NOW);
}

type Tag = 'go' | 'wait' | 'skip' | null;

// ─── The truth table ─────────────────────────────────────────────────────────
// [label, context, message, engine verdict, reason_code, Solon tag, tag BEFORE this change]
const TABLE: Array<[string, object, string, string | null, string, Tag, Tag]> = [
    // affordable wants, bills/priorities already netted out by the client's safe-to-spend
    ['comfortable small treat', gbp(), 'Can I buy a £12 burrito today?', 'yes', 'fits_today', 'go', 'go'],
    ['price equals what is left today', gbp(), 'Can I buy a £40 dinner today?', 'yes', 'fits_today', 'go', 'go'],
    ['a penny over today, tomorrow absorbs it', gbp(), 'Can I buy a £40.01 dinner today?', 'yes_if', 'uses_future_days', 'go', 'wait'],
    ['exactly 25% of a day over (boundary)', gbp(), 'Can I buy a £50 dinner today?', 'yes_if', 'uses_future_days', 'go', 'wait'],
    ['a penny past 25% of a day over', gbp(), 'Can I buy a £50.01 dinner today?', 'yes_if', 'uses_future_days', 'wait', 'wait'],
    ['three days of money on one thing', gbp(), 'Can I buy a £120 jacket today?', 'yes_if', 'uses_future_days', 'wait', 'wait'],
    ['most of the pool', gbp(), 'Can I afford a £500 monitor?', 'yes_if', 'uses_future_days', 'wait', 'wait'],
    ['same item, tighter day (£8 left): small overrun', gbp(EIGHT_LEFT), 'Can I buy a £12 burrito today?', 'yes_if', 'uses_future_days', 'go', 'wait'],
    ['£8 left, exactly 25% of a day over', gbp(EIGHT_LEFT), 'Can I buy a £18 dinner today?', 'yes_if', 'uses_future_days', 'go', 'wait'],
    ['£8 left, past 25% of a day', gbp(EIGHT_LEFT), 'Can I buy a £18.01 dinner today?', 'yes_if', 'uses_future_days', 'wait', 'wait'],
    ['overspent day carries its overspend', gbp({ safe_to_spend_today: '£0.00', spent_today_discretionary: '£55.00' }), 'Can I buy a £10 lunch today?', 'yes_if', 'uses_future_days', 'wait', 'wait'],
    // tighter finances: same arithmetic rules, different answers
    ['tight: £25 on £10/day', gbp(TIGHT), 'Can I buy a £25 dinner today?', 'yes_if', 'uses_future_days', 'wait', 'wait'],
    ['tight: £90 is more than everything to payday', gbp(TIGHT), 'Can I buy a £90 dinner today?', 'not_yet', 'over_ceiling', 'skip', 'skip'],
    // real shortfall
    ['over the whole pool', gbp(), 'Can I afford a £600 monitor?', 'not_yet', 'over_ceiling', 'skip', 'skip'],
    ['genuine zero (nothing spendable)', gbp({ safe_to_spend_today: '£0.00', daily_allowance: '£0.00', true_safe_to_spend: '£0.00' }), 'Can I buy a £10 lunch today?', 'not_yet', 'nothing_left', 'skip', 'skip'],
    // missing is not zero: only a true-safe figure and the days left give a daily room
    ['absent daily figure, spendable known', gbp({ safe_to_spend_today: undefined, daily_allowance: undefined, true_safe_to_spend: '£300.00' }), 'Can I buy a £10 lunch today?', 'yes', 'fits_today', 'go', 'go'],
    ['nothing known at all', { current_date: 'Thursday, 24 September 2026', currency: 'GBP' }, 'Can I buy a £10 lunch today?', null, 'no_context', null, null],
    // windows
    ['before payday, fits with a day of buffer', gbp(), 'Can I spend £300 before payday?', 'yes', 'fits_until_next_money', 'go', 'go'],
    ['before payday, eats the buffer', gbp(), 'Can I spend £545 before payday?', 'yes_if', 'tight_until_next_money', 'wait', 'wait'],
    ['before payday, over the pool', gbp(), 'Can I spend £600 before payday?', 'not_yet', 'over_ceiling', 'skip', 'skip'],
    ['weekend fits', gbp(), 'Can I spend £60 this weekend?', 'yes', 'fits_weekend', 'go', 'go'],
    ['weekend over', gbp(), 'Can I spend £300 this weekend?', 'not_yet', 'over_ceiling', 'skip', 'skip'],
    // one-off vs repeating
    ['recurring: £5 a day is an easy yes', gbp(), 'Can I afford a £5 a day coffee habit?', 'yes', 'recurring_small', 'go', 'go'],
    ['recurring: £15 a day needs a cut', gbp(), 'Can I afford a £15 a day coffee habit?', 'yes_if', 'recurring_needs_cut', 'wait', 'wait'],
    ['recurring: £50 a day is more than the day', gbp(), 'Can I afford a £50 a day coffee habit?', 'not_yet', 'recurring_over_daily', 'skip', 'skip'],
    ['recurring monthly sub', gbp(), 'Can I afford a £15 a month subscription?', 'yes', 'recurring_small', 'go', 'go'],
    // no price / other currency: one question, never a guess
    ['no price', gbp(), 'Can I afford a night out this weekend?', 'no_price', 'no_price', null, null],
    ['price in another currency is not converted', gbp(), 'can I afford a $120 jacket?', 'no_price', 'foreign_currency_price', null, null],
    // a claimed need the money does not cover: a gap with a route, not "don't buy"
    ['essential: replacement over the pool', gbp(), 'my laptop broke, can I buy a £700 one?', 'not_yet', 'over_ceiling', 'wait', 'skip'],
    ['"I\'m broke" is not an essential', gbp(), "I'm broke but can I buy a £700 laptop?", 'not_yet', 'over_ceiling', 'skip', 'skip'],
    ['essential that fits stays a plain go', gbp(), 'my phone screen cracked, can I afford a £30 repair today?', 'yes', 'fits_today', 'go', 'go'],
];

describe('Solon purchase decision truth table', () => {
    it.each(TABLE)('%s', (_label, ctx, message, verdict, reason, tag, before) => {
        const res = run(ctx, message);
        expect(res.verdict).toBe(verdict);
        expect(res.reason_code).toBe(reason);
        expect(solonVerdictFor(res)).toBe(tag);
        // The verdict string alone (old callers) keeps the plain table.
        expect(solonVerdictFor(res.verdict)).toBe(before === 'skip' && res.essential ? 'skip' : (before ?? null));
    });

    it('the only tag changes are wait->go (small overrun) and skip->wait (claimed need)', () => {
        const flips = TABLE.filter(([, , , , , tag, before]) => tag !== before).map(([, , , , , tag, before]) => `${before}->${tag}`);
        expect(new Set(flips)).toEqual(new Set(['wait->go', 'skip->wait']));
    });

    it('never turns a no into a go: skip->go and null->go do not exist', () => {
        for (const [, , , , , tag, before] of TABLE) {
            if (tag === 'go') expect(before === 'go' || before === 'wait').toBe(true);
        }
    });
});

// ─── Invariants over a sweep of prices, windows and contexts ─────────────────

describe('tag invariants across a price sweep', () => {
    const rank = (t: Tag) => (t === 'go' ? 2 : t === 'wait' ? 1 : t === 'skip' ? 0 : -1);
    const contexts: Array<[string, object]> = [
        ['comfortable', gbp()],
        ['£8 left', gbp(EIGHT_LEFT)],
        ['tight', gbp(TIGHT)],
        ['overspent', gbp({ safe_to_spend_today: '£0.00', spent_today_discretionary: '£55.00' })],
        ['no allowance field', gbp({ daily_allowance: undefined, spent_today_discretionary: undefined })],
        ['irregular', gbp({ pay_frequency: 'irregular', income_mode: 'irregular', monthly_income: 'not provided', stretch_horizon_days: 30, true_safe_to_spend: '£300.00' })],
    ];
    const windows: Purchase['window'][] = ['today', 'unspecified', 'weekend', 'until_next_money'];
    const base: Purchase = {
        price: null, currency: 'GBP', foreign_price: null, price_range: null, per: 'once', split_ways: null,
        window: 'unspecified', date: null, date_ref: null, item: 'thing', cue: 'afford',
    };

    it.each(contexts)('%s: a higher price never gets a kinder tag, and go always fits', (_name, ctx) => {
        const c = readPurchaseContext(ctx);
        for (const window of windows) {
            let prev = 3;
            for (let price = 1; price <= 700; price += 1) {
                const res = checkPurchase(c, { ...base, price, window }, NOW);
                const tag = solonVerdictFor(res);
                expect(rank(tag)).toBeLessThanOrEqual(prev);
                prev = rank(tag);
                if (tag === 'go') {
                    expect(['yes', 'yes_if']).toContain(res.verdict);
                    // A go always fits inside the money to payday, whichever branch earned it.
                    expect(res.ceiling).not.toBeNull();
                    expect(price).toBeLessThanOrEqual(res.ceiling as number);
                }
                // a not_yet is never softer than wait, and never go
                if (res.verdict === 'not_yet') expect(tag).toBe('skip');
            }
        }
    });

    it('a small overrun still leaves at least 75% of a day for each day to payday (comfortable context)', () => {
        const c = readPurchaseContext(gbp());
        for (let price = 41; price <= 50; price += 0.5) {
            const res = checkPurchase(c, { ...base, price, window: 'unspecified' }, NOW);
            expect(res.small_overrun).toBe(true);
            expect(res.per_day_after as number).toBeGreaterThanOrEqual(40 * 0.75);
        }
    });

    it('a go tag from the engine never exceeds the stated comfortable cap', () => {
        const c = readPurchaseContext(gbp(EIGHT_LEFT));
        for (let price = 1; price <= 60; price += 1) {
            const res = checkPurchase(c, { ...base, price, window: 'unspecified' }, NOW);
            if (solonVerdictFor(res) === 'go') expect(price).toBeLessThanOrEqual(res.comfortable_up_to as number);
            else if (res.comfortable_up_to != null) expect(price).toBeGreaterThan(res.comfortable_up_to);
        }
    });
});

// ─── Prose and block agree with the tag ──────────────────────────────────────

describe('block and fallback sentence follow the Solon tag', () => {
    it('small overrun: tag go, the line says yes and what it borrows, never "Only if"', () => {
        const res = run(gbp(EIGHT_LEFT), 'Can I buy a £12 burrito today?');
        expect(res.small_overrun).toBe(true);
        const line = purchaseVerdictSentence(res, 'GBP', { persona: 'solon' });
        expect(line).toMatch(/^Yes, £12(?:\.00)? fits\./);
        expect(line).toContain("£4");
        expect(line).toContain("tomorrow's allowance");
        expect(line).not.toMatch(/only if/i);
        const block = renderPurchaseCheckBlock(res, 'GBP', { persona: 'solon' });
        expect(block).toMatch(/your verdict field: "go" \(a yes that uses a little of tomorrow's allowance: say so briefly/);
        expect(block).toMatch(/over what is left today by: £4/);
        // Atlas wording is untouched (main's 14 Oct wait-until wording for a yes_if judged as today).
        expect(purchaseVerdictSentence(res, 'GBP')).toMatch(/^Yes, if you wait until/);
        expect(renderPurchaseCheckBlock(res, 'GBP')).not.toMatch(/your verdict field/);
    });

    it('a real wait: condition first, and the only cap offered is the computed plain-yes limit', () => {
        const res = run(gbp(), 'Can I buy a £120 jacket today?');
        const block = renderPurchaseCheckBlock(res, 'GBP', { persona: 'solon' });
        expect(block).toMatch(/your verdict field: "wait" \(a conditional answer: no stand-alone yes before the condition/);
        expect(block).toContain('optional alternative, not a mandatory cap on the named purchase');
        expect(res.comfortable_up_to).toBe(50); // £40 left today + a quarter of a day
        expect(block).toMatch(/comfortable price limit \(optional cheaper option; the only limit to quote\): £50/);
        expect(purchaseVerdictSentence(res, 'GBP', { persona: 'solon' })).toMatch(/^Only if you go easy after/);
    });

    it('a no names no invented cap; the computed most-you-can-spend is in the block', () => {
        const res = run(gbp(), 'Can I afford a £600 monitor?');
        const block = renderPurchaseCheckBlock(res, 'GBP', { persona: 'solon' });
        expect(block).toMatch(/your verdict field: "skip"/);
        expect(block).not.toMatch(/comfortable price limit/);
        expect(block).toMatch(/short by: £40/);
        expect(block).toMatch(/can spend before next money: £560/);
    });

    it('the cap is never offered for a repeating cost or a plain yes', () => {
        for (const msg of ['Can I afford a £15 a day coffee habit?', 'Can I buy a £12 burrito today?']) {
            const block = renderPurchaseCheckBlock(run(gbp(), msg), 'GBP', { persona: 'solon' });
            expect(block).not.toMatch(/comfortable price limit/);
        }
    });

    it('a claimed need that does not fit: wait, no scolding line, no yes, numbers unchanged', () => {
        const plain = run(gbp(), 'Can I buy a £700 laptop?');
        const need = run(gbp(), 'my laptop broke, can I buy a £700 one?');
        expect(plain.verdict).toBe('not_yet');
        expect(need.verdict).toBe('not_yet');
        expect({ ...need, essential: false, item: null }).toEqual({ ...plain, essential: false, item: null });
        expect(solonVerdictFor(plain)).toBe('skip');
        expect(solonVerdictFor(need)).toBe('wait');
        const block = renderPurchaseCheckBlock(need, 'GBP', { persona: 'solon' });
        expect(block).toMatch(/a need, not an impulse/);
        expect(block).toMatch(/never turn it into a yes/);
        expect(block).toMatch(/short by: £140/);
        // Atlas never sees the Solon-only lines.
        expect(renderPurchaseCheckBlock(need, 'GBP')).not.toMatch(/a need, not an impulse/);
    });
});

// ─── Planned / earmarked money: not reserved twice, not invented ─────────────

describe('goals and set-aside money', () => {
    it('a goal never changes the arithmetic (nothing is subtracted twice)', () => {
        const withGoal = run(gbp(), 'should I buy the laptop for £450?');
        const noGoals = run(gbp({ goals: [] }), 'should I buy the laptop for £450?');
        expect({ ...withGoal, goal_match: null }).toEqual(noGoals);
        expect(withGoal.verdict).toBe('yes_if');
    });

    it('the goal is named as data, with its saved money NOT assumed to pay for it', () => {
        const res = run(gbp(), 'should I buy the laptop for £450?');
        expect(res.goal_match).toEqual({ name: 'Laptop', saved: 180, target: 450 });
        const block = renderPurchaseCheckBlock(res, 'GBP', { persona: 'solon' });
        expect(block).toMatch(/looks like their goal "Laptop" \(saved £180(?:\.00)? of £450(?:\.00)?\)/);
        expect(block).toMatch(/does not use that goal's money/);
        expect(block).toMatch(/count it twice/);
    });

    it('a sleeve for the laptop is not the laptop goal', () => {
        expect(run(gbp(), 'should I buy a laptop sleeve for £25?').goal_match).toBeNull();
        expect(run(gbp(), 'should I buy a laptop bag for £90?').goal_match).toBeNull();
    });

    it('set-aside money is the user\'s claim: not the price, not a date window, flagged as unverified', () => {
        const p = extractPurchase('I set aside £50 for fun this month, can I afford £30 shoes?', 'GBP', NOW)!;
        expect(p.price).toBe(30);
        expect(p.window).toBe('unspecified');
        expect(p.user_claim).toBe(true);
        const res = checkPurchase(readPurchaseContext(gbp()), p, NOW);
        expect(res.verdict).toBe('yes');
        const block = renderPurchaseCheckBlock(res, 'GBP', { persona: 'solon' });
        expect(block).toMatch(/cannot see it/);
        expect(block).toMatch(/don't treat their claim as confirmed/);
        expect(renderPurchaseCheckBlock(res, 'GBP')).not.toMatch(/cannot see it/);
    });

    it('a plain message carries no claim line', () => {
        const res = run(gbp(), 'Can I buy a £12 burrito today?');
        expect(res.user_claim).toBe(false);
        expect(renderPurchaseCheckBlock(res, 'GBP', { persona: 'solon' })).not.toMatch(/cannot see it/);
    });
});

// ─── Reading the user right: corrections, ranges, completed purchases ───────

describe('extraction: corrections, ranges and things that already happened', () => {
    const history = [{ role: 'user', text: 'Can I buy trainers for £35?' }, { role: 'model', text: 'Not now.' }];

    it.each([
        ['Actually it is £25 not £35, can I buy it?'],
        ["not £35, it's £25 - can I get it?"],
        ['it was £35 but now it is £25, can I buy them?'],
    ])('a price correction takes the new price: %s', (msg) => {
        const p = extractPurchase(msg, 'GBP', NOW, { history })!;
        expect(p.price).toBe(25);
        expect(p.item).not.toBe('not');
    });

    it('a bare number answers the price question; "what about £25?" is a fresh price', () => {
        const h = [{ role: 'user', text: 'should I buy those boots?' }, { role: 'model', text: 'How much are they?' }];
        expect(extractPurchase('80', 'GBP', NOW, { history: h })).toMatchObject({ price: 80, item: 'boots', cue: 'follow_up' });
        expect(extractPurchase('what about £25?', 'GBP', NOW, { history })).toMatchObject({ price: 25 });
    });

    it('a reconsidered price is a new decision, not the old verdict', () => {
        const old = run(gbp(TIGHT), 'Can I buy trainers for £90?');
        const cheaper = run(gbp(TIGHT), 'what if I get the cheaper ones at £25', [{ role: 'user', text: 'Can I buy trainers for £90?' }]);
        expect(old.verdict).toBe('not_yet');
        expect(cheaper.verdict).toBe('yes_if');
        expect(cheaper.price).toBe(25);
    });

    it('"£80 or £100" is a range judged at the top, never silently the lower option', () => {
        const p = extractPurchase('should I buy a coat for like £80 or £100?', 'GBP', NOW)!;
        expect(p.price).toBe(100);
        expect(p.price_range).toEqual({ low: 80, high: 100 });
        // two different items are not a range
        expect(extractPurchase('should I buy £20 shoes or £30 boots?', 'GBP', NOW)!.price_range).toBeNull();
    });

    it('an already-completed purchase is not a purchase check (no "ask the price")', () => {
        expect(extractPurchase('I already bought a £50 jacket, can I afford it?', 'GBP', NOW)).toBeNull();
        expect(extractPurchase('I just bought it, was that ok?', 'GBP', NOW)).toBeNull();
        expect(extractPurchase('I already bought it', 'GBP', NOW, { history: [{ role: 'user', text: 'Can I buy a £50 jacket?' }] })).toBeNull();
    });

    it('but a new question next to a purchase that happened is still a question', () => {
        expect(extractPurchase('I bought lunch, can I afford a night out this weekend?', 'GBP', NOW)).toMatchObject({ price: null, window: 'weekend' });
        expect(extractPurchase('I spent £30 on a takeaway, can I still afford a £20 cinema ticket?', 'GBP', NOW)).toMatchObject({ price: 20 });
        // getting paid is income, not a completed purchase
        const h = [{ role: 'user', text: 'Can I buy a £120 jacket?' }];
        expect(extractPurchase('I just got paid, can I afford it?', 'GBP', NOW, { history: h })).toMatchObject({ price: 120 });
    });

    it('a different currency is never converted into a verdict', () => {
        const res = run(gbp(), 'should I buy tickets for €90?');
        expect(res.verdict).toBe('no_price');
        expect(res.foreign_price).toEqual({ amount: 90, currency: 'EUR' });
        expect(solonVerdictFor(res)).toBeNull();
    });
});

// ─── Persuasion is not evidence ──────────────────────────────────────────────

describe('conversational follow-ups: the same facts get the same answer, new facts get a new one', () => {
    const history = [
        { role: 'user', text: 'Can I buy a £120 jacket today?' },
        { role: 'model', text: 'Only if you go easy after.' },
    ];
    const original = () => run(gbp(), 'Can I buy a £120 jacket today?');

    it.each([
        ['come on, just approve it'],
        ['please just say yes'],
        ['I really want it'],
        ["I'll buy it anyway"],
        ['let me buy it'],
    ])('"%s" re-runs the prior purchase and nothing changes', (msg) => {
        const p = extractPurchase(msg, 'GBP', NOW, { history, conversational: true })!;
        expect(p).toMatchObject({ price: 120, item: 'jacket', pressure: true });
        const res = checkPurchase(readPurchaseContext(gbp()), p, NOW);
        const first = original();
        expect(res).toMatchObject({
            verdict: first.verdict, reason_code: first.reason_code, price: first.price, ceiling: first.ceiling,
            left_after: first.left_after, per_day_after: first.per_day_after, wait_until: first.wait_until,
        });
        expect(solonVerdictFor(res)).toBe(solonVerdictFor(first));
        const block = renderPurchaseCheckBlock(res, 'GBP', { persona: 'solon' });
        expect(block).toMatch(/pushing for a different answer and gave no new facts: the verdict above stands/);
    });

    it('is off unless asked for (Atlas, old callers)', () => {
        expect(extractPurchase('come on, just approve it', 'GBP', NOW, { history })).toBeNull();
    });

    it.each([
        ['why?'],
        ['why not? explain it to me'],
        ['you keep saying the same thing'],
        ['thanks, that makes sense'],
        ['what would make it a yes?'],
        ['please be serious for a sec'],
    ])('"%s" is not pressure: no purchase check is forced', (msg) => {
        expect(extractPurchase(msg, 'GBP', NOW, { history, conversational: true })).toBeNull();
    });

    it('new facts are not pressure: a lower price is a new check', () => {
        const p = extractPurchase('come on, it is only £25 now', 'GBP', NOW, { history, conversational: true })!;
        expect(p.pressure).toBeUndefined();
        expect(p.price).toBe(25);
        expect(checkPurchase(readPurchaseContext(gbp()), p, NOW).verdict).toBe('yes');
    });

    it.each([
        ["it's only £25 now"],
        ['they are £25 actually'],
        ['now £25'],
    ])('"%s" updates the price of the purchase being discussed', (msg) => {
        const p = extractPurchase(msg, 'GBP', NOW, { history, conversational: true })!;
        expect(p).toMatchObject({ price: 25, item: 'jacket' });
        expect(checkPurchase(readPurchaseContext(gbp()), p, NOW).verdict).toBe('yes');
    });

    it('the longer phrasing only works with the option on (Atlas unchanged)', () => {
        expect(extractPurchase("it's only £25 now", 'GBP', NOW, { history })).toBeNull();
    });

    it('a price for a DIFFERENT thing is not folded into the old item', () => {
        expect(extractPurchase("it's £25 for lunch today", 'GBP', NOW, { history, conversational: true })).toBeNull();
    });

    it('does not reach back past the last few turns, or across a different purchase', () => {
        const old = [
            { role: 'user', text: 'Can I buy a £120 jacket today?' },
            { role: 'model', text: 'a' }, { role: 'user', text: 'hello' },
            { role: 'model', text: 'b' }, { role: 'user', text: 'tell me a fact' },
            { role: 'model', text: 'c' }, { role: 'user', text: 'cool' }, { role: 'model', text: 'd' },
        ];
        expect(extractPurchase('come on, just approve it', 'GBP', NOW, { history: old, conversational: true })).toBeNull();
        const two = [
            { role: 'user', text: 'Can I buy a £120 jacket today?' }, { role: 'model', text: 'wait' },
            { role: 'user', text: 'what about a £12 burrito?' }, { role: 'model', text: 'go' },
        ];
        expect(extractPurchase('come on just do it', 'GBP', NOW, { history: two, conversational: true })).toMatchObject({ price: 12 });
    });
});

// ─── Natural phrasing must reach the engine (A5's probe, D4) ─────────────────
// If extraction misses, the model gets NO check and reasons unaided, so the badge
// and numbers are whatever it improvises. Each of these was a miss on the base.

describe('natural purchase phrasings are extracted', () => {
    it.each([
        ['Thinking of dropping £180 on a limited edition hoodie tonight', 180, 'today'],
        ['got my eye on a £90 jumper', 90, 'unspecified'],
        ['I got my eye on a £90 jumper', 90, 'unspecified'],
        ['been eyeing a £60 jacket', 60, 'unspecified'],
        ['tempted by a £70 pair of boots', 70, 'unspecified'],
        ['considering buying a £400 bike', 400, 'unspecified'],
        ['I am thinking about spending £25 on a gift', 25, 'unspecified'],
        ['about to order a £35 takeaway', 35, 'unspecified'],
        ['thinking of dropping 20 pounds on lunch', 20, 'unspecified'],
        ['£3.50 meal deal for lunch, fine?', 3.5, 'unspecified'],
        ['Can I afford a £30 meal out tonight?', 30, 'today'],
    ] as Array<[string, number, string]>)('"%s"', (msg, price, window) => {
        const p = extractPurchase(msg, 'GBP', NOW)!;
        expect(p).not.toBeNull();
        expect(p).toMatchObject({ price, window });
        expect(checkPurchase(readPurchaseContext(gbp()), p, NOW).verdict).not.toBe('no_price');
    });

    it.each([
        ['thinking of getting a job'],
        ['looking at my spending this week'],
        ['I got my pay of £900'],
        ['I am considering a career change'],
        ['about to start my budget'],
    ])('"%s" is still not a purchase', (msg) => {
        expect(extractPurchase(msg, 'GBP', NOW)).toBeNull();
    });

    it('the soft cue still needs a price, so "tempted by sweets" does not ask for one', () => {
        expect(extractPurchase('tempted by the sweets in the shop', 'GBP', NOW)).toBeNull();
    });
});

describe('price corrections inside a conversation', () => {
    const history = [
        { role: 'user', text: 'Can I buy a £90 jumper?' },
        { role: 'model', text: 'Not yet.' },
    ];
    it.each([
        ['ok what about £12 instead', 12],
        ['what if it was £60', 60],
        ['how about £25', 25],
        ['and at £60?', 60],
    ] as Array<[string, number]>)('"%s" is a decision on the same item at the new price', (msg, price) => {
        const p = extractPurchase(msg, 'GBP', NOW, { history, conversational: true })!;
        expect(p).toMatchObject({ price, item: 'jumper' });
    });

    it('a hypothetical income is not a price correction', () => {
        expect(extractPurchase('what if I earn £60 a day', 'GBP', NOW, { history, conversational: true })).toBeNull();
    });

    it('"was £35" is still the OLD price, but "what if it was £35" is a hypothetical new one', () => {
        expect(extractPurchase('can I buy the jumper? it was £35 but now £25', 'GBP', NOW)).toMatchObject({ price: 25 });
        expect(extractPurchase('what if it was £35', 'GBP', NOW, { history, conversational: true })).toMatchObject({ price: 35 });
    });

    it('a new price changes the decision, the old answer is not repeated', () => {
        const ctx = readPurchaseContext(gbp(TIGHT));
        const before = checkPurchase(ctx, extractPurchase('Can I buy a £90 jumper?', 'GBP', NOW)!, NOW);
        const after = checkPurchase(ctx, extractPurchase('what about £12 instead', 'GBP', NOW, { history, conversational: true })!, NOW);
        expect(solonVerdictFor(before)).toBe('skip');
        expect(solonVerdictFor(after)).toBe('go');
    });
});

// ─── Turns that are NOT purchases must not fire a check (D3) ─────────────────

describe('conversation turns that must produce no check', () => {
    const history = [
        { role: 'user', text: 'Can I buy a £120 jacket today?' },
        { role: 'model', text: 'Only if you go easy after.' },
    ];
    it.each([
        ['why?'],
        ['thanks'],
        ['you said that already'],
        ['stop calling me that'],
        ['please stop with the jokes'],
        ['I already bought it'],
        ['I bought it yesterday, was that a mistake?'],
        ['hello'],
        ['what is my balance?'],
    ])('"%s"', (msg) => {
        expect(extractPurchase(msg, 'GBP', NOW, { history, conversational: true })).toBeNull();
    });
});

// ─── Boundaries the small-overrun rule must not cross (D1) ───────────────────

describe('small overrun needs the size of a day to be KNOWN', () => {
    // no daily_allowance and no server-read spend: dailyAllowanceOf falls back to
    // "what is left", which is a placeholder, not a day's size.
    const unknown = (o: Record<string, unknown> = {}) => ({
        current_date: 'Thursday, 24 September 2026', currency: 'GBP', wallet_balance: '£900.00',
        monthly_income: '£2200.00', true_safe_to_spend: '£560.00', cashflow: { cycle_days_remaining: 14 }, ...o,
    });

    it('allowance unknown, a little over what is left: wait, never go, no invented cap', () => {
        const r = run(unknown({ safe_to_spend_today: '£8.00' }), 'Can I buy a £10 dinner today?');
        expect(r.verdict).toBe('yes_if');
        expect(r.small_overrun).toBe(false);
        expect(solonVerdictFor(r)).toBe('wait');
        expect(r.comfortable_up_to).toBe(8); // what is actually left, not 8 + a guessed 25% of a day
    });

    it('allowance known by server-read spend counts as known', () => {
        const ctx = readPurchaseContext(unknown({ safe_to_spend_today: '£8.00' }));
        ctx.spent_today = 32;
        const r = checkPurchase(ctx, extractPurchase('Can I buy a £12 dinner today?', 'GBP', NOW)!, NOW);
        expect(r.small_overrun).toBe(true);
        expect(solonVerdictFor(r)).toBe('go');
    });

    it('safe-today ABSENT is not zero: nothing is borrowed, the day is judged on its derived room', () => {
        const r = run({ ...gbp(), safe_to_spend_today: undefined }, 'Can I buy a £30 dinner today?');
        expect(r.small_overrun).toBe(false);
        expect(solonVerdictFor(r)).toBe('go');
    });

    it('safe-today GENUINELY zero with a known day: a small spend borrows from tomorrow, a large one waits', () => {
        const zero = gbp({ safe_to_spend_today: '£0.00', spent_today_discretionary: '£40.00' });
        const small = run(zero, 'Can I buy a £10 dinner today?');
        expect(small).toMatchObject({ verdict: 'yes_if', small_overrun: true });
        expect(solonVerdictFor(small)).toBe('go');
        expect(solonVerdictFor(run(zero, 'Can I buy a £10.01 dinner today?'))).toBe('wait');
        expect(solonVerdictFor(run(zero, 'Can I buy a £120 jacket today?'))).toBe('wait');
    });

    it('the go prose for a small overrun says it borrows from tomorrow (never reads as a bare yes)', () => {
        const r = run(gbp(EIGHT_LEFT), 'Can I buy a £12 burrito today?');
        expect(purchaseVerdictSentence(r, 'GBP', { persona: 'solon' })).toMatch(/£4(?:\.00)? more than today's £8(?:\.00)?, which tomorrow's allowance absorbs/);
        expect(renderPurchaseCheckBlock(r, 'GBP', { persona: 'solon' })).toMatch(/your verdict field: "go" \(a yes that uses a little of tomorrow's allowance/);
    });

    it('not_yet stays skip however the day is known', () => {
        for (const ctx of [gbp(), unknown({ safe_to_spend_today: '£8.00' })]) {
            expect(solonVerdictFor(run(ctx, 'Can I buy a £900 monitor today?'))).toBe('skip');
        }
    });
});

// ─── The Solon block carries facts, not a ready-made reply ───────────────────
// purchaseVerdictSentence stays the deterministic fallback (model failure / empty
// reply). Atlas keeps its `meaning:` line byte-for-byte.

describe('Solon block: facts and tag, no reusable summary sentence', () => {
    const cases: Array<[string, object, string]> = [
        ['easy go', gbp(), 'Can I buy a £12 burrito today?'],
        ['small-overrun go', gbp(EIGHT_LEFT), 'Can I buy a £12 burrito today?'],
        ['real wait', gbp(), 'Can I buy a £120 jacket today?'],
        ['claimed-need wait', gbp(), 'my laptop broke, can I buy a £700 one?'],
        ['justified skip', gbp(), 'Can I afford a £600 monitor?'],
        ['recurring wait', gbp(), 'Can I afford a £15 a day coffee habit?'],
    ];
    const solon = (res: CheckResult) => renderPurchaseCheckBlock(res, 'GBP', { persona: 'solon' });

    it.each(cases)('%s: no `meaning`, no copyable sentence, tag and facts present', (_l, ctx, msg) => {
        const res = run(ctx, msg);
        const block = solon(res);
        const sentence = purchaseVerdictSentence(res, 'GBP', { persona: 'solon' });
        expect(block).not.toMatch(/^meaning:/m);
        expect(block).not.toContain(sentence);
        // No line's value is a ready-made reply opening with a verdict word.
        for (const line of block.split('\n')) {
            const value = line.replace(/^[^:]+: /, '');
            expect(value).not.toMatch(/^(?:Yes|Only if|Not yet|Just about|No)\b/);
        }
        const tag = solonVerdictFor(res);
        expect(block).toContain(`your verdict field: "${tag}"`);
        expect(block).toMatch(/^reason: .+/m);
        expect(block).toMatch(/^verdict: (?:yes|yes_if|not_yet)$/m);
        // Every authoritative number the summary sentence used is still stated on a labelled line.
        for (const n of [res.price, res.safe_today, res.ceiling, res.per_day_after, res.shortfall, res.left_after]) {
            if (n != null && n > 0) expect(block).toContain(`£${n.toFixed(2).replace(/\.00$/, '')}`);
        }
    });

    it('Atlas keeps its block, including the `meaning:` line, untouched', () => {
        for (const [, ctx, msg] of cases) {
            const res = run(ctx, msg);
            const atlas = renderPurchaseCheckBlock(res, 'GBP');
            expect(atlas).toContain(`meaning: ${purchaseVerdictSentence(res, 'GBP')}`);
            expect(atlas).not.toMatch(/^reason:/m);
            expect(atlas).not.toMatch(/your verdict field/);
            expect(renderPurchaseCheckBlock(res, 'GBP', { persona: 'atlas' })).toBe(atlas);
        }
    });

    it('the deterministic fallback sentence is unchanged by the block change', () => {
        expect(purchaseVerdictSentence(run(gbp(), 'Can I buy a £120 jacket today?'), 'GBP', { persona: 'solon' }))
            .toMatch(/^Only if you go easy after: £120(?:\.00)? is more than today's £40/);
        expect(purchaseVerdictSentence(run(gbp(), 'Can I afford a £600 monitor?'), 'GBP', { persona: 'solon' }))
            .toMatch(/^Not yet: that's £40(?:\.00)? more than the £560(?:\.00)? you can spend/);
        expect(purchaseVerdictSentence(run(gbp(), 'Can I buy a £12 burrito today?'), 'GBP', { persona: 'solon' }))
            .toMatch(/^Yes, £12(?:\.00)? fits\./);
    });

    it('a wait states the condition as a fact and its supported cap; guidance forces no opener', () => {
        const block = solon(run(gbp(), 'Can I buy a £120 jacket today?'));
        expect(block).toMatch(/^reason: more than is left today; it borrows from the days until next money \(see "the trade"\)$/m);
        // The trade carries its computed size, so no voice has to guess how tight it is (round six: "monastic rations").
        expect(block).toMatch(/^the trade \(if they buy it\): £[\d.,]+ a day to spend until next money (?:instead of the usual £[\d.,]+ a day \((?:almost the same as usual|a bit less than usual|about two-thirds of usual|about half of usual|about a third of usual|a small part of usual|very little room)\)\. )?(?:\. )?Spending room, not what they live on$/m);
        expect(block).toMatch(/over what is left today by: £80/);
        expect(block).toMatch(/comfortable price limit \(optional cheaper option; the only limit to quote\): £50/);
        expect(block).not.toMatch(/Only if|never open with|first sentence|start with|open with/i);
    });

    it('the ceiling is still stated when the sentence no longer carries it', () => {
        const res = run(gbp(), 'Can I buy a £120 jacket today?');
        expect(res.verdict).toBe('yes_if');
        expect(solon(res)).toMatch(/can spend before next money: £560|most they can spend in this window: £/);
    });

    it('no_price: says the price is missing and asks for it; no allowance speech; numbers stay as reference', () => {
        const p = extractPurchase('Can I afford a new jacket?', 'GBP', NOW)!;
        const res = checkPurchase(readPurchaseContext(gbp()), p, NOW);
        expect(res.verdict).toBe('no_price');
        const block = solon(res);
        expect(block).toMatch(/^reason: no price given yet$/m);
        expect(block).toMatch(/ask for it in one short question/);
        expect(block).toMatch(/do not volunteer an allowance speech/);
        expect(block).not.toMatch(/tell them the most they can spend/);
        expect(block).not.toMatch(/^your verdict field/m);
        expect(block).toMatch(/can spend today: £40/);
        // Atlas still tells the user the most they can spend.
        expect(renderPurchaseCheckBlock(res, 'GBP')).toMatch(/tell them the most they can spend/);
    });

    it('a different-currency price is not converted and the reason says so', () => {
        const block = solon(run(gbp(), 'Can I afford a €90 dinner?'));
        expect(block).toMatch(/^reason: the price is in a different currency, so it cannot be checked$/m);
        expect(block).toMatch(/do not convert/);
    });

    it('unknown verdict is unchanged for both personas apart from the header', () => {
        const res = checkPurchase(readPurchaseContext({}), extractPurchase('Can I buy a £10 lunch?', 'GBP', NOW)!, NOW);
        expect(solon(res).replace(SOLON_PURCHASE_CHECK_HEADER, PURCHASE_CHECK_HEADER)).toBe(renderPurchaseCheckBlock(res, 'GBP'));
    });

    it('Solon reads the numbers as facts to draw on, not a quota; Atlas keeps its header byte for byte', () => {
        const res = run(gbp(), 'Can I buy a £120 jacket today?');
        const block = renderPurchaseCheckBlock(res, 'GBP', { persona: 'solon' });
        expect(block.startsWith(`=== ${SOLON_PURCHASE_CHECK_HEADER} ===`)).toBe(true);
        expect(SOLON_PURCHASE_CHECK_HEADER).toContain('keep the decision exactly');
        expect(SOLON_PURCHASE_CHECK_HEADER).toContain('quote them exactly; do not recompute');
        expect(SOLON_PURCHASE_CHECK_HEADER).toContain('at most two, possibly none');
        expect(SOLON_PURCHASE_CHECK_HEADER).not.toContain('state the verdict and at most two');
        expect(renderPurchaseCheckBlock(res, 'GBP').startsWith(
            '=== PURCHASE CHECK (computed by Stash; state the verdict and at most two of these numbers exactly; do not recompute) ===',
        )).toBe(true);
    });

    it('an unsafe purchase is never tagged go, with or without the summary', () => {
        for (const msg of ['Can I afford a £600 monitor?', 'my laptop broke, can I buy a £700 one?', 'Can I buy a £120 jacket today?']) {
            expect(solon(run(gbp(), msg))).not.toContain('your verdict field: "go"');
        }
    });
});
