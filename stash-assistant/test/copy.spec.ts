import { describe, expect, it } from 'vitest';
import type {
  CategorySpend, DayState, Goal, GoalProposal, IncomeStream, Obligation, OutboundKind, Question, WeekPlan, WeekReview,
} from '../src/types';
import { QUESTION_OPTION_KEYS } from '../src/types';
import * as copy from '../src/copy/messages';
import { BANNED_WORDS, LIMITS, billAmount, checkMessage, day, money } from '../src/copy/format';

// ---------------------------------------------------------------------------
// Hand-built engine objects
// ---------------------------------------------------------------------------

function income(over: Partial<IncomeStream> = {}): IncomeStream {
  return {
    id: 'inc1', key: 'ACME LTD', label: 'Salary from ACME LTD', kind: 'salary', cadence: 'monthly', pattern: 'fixed',
    typicalAmount: 214000, weeklyEstimate: 49385, dayOfMonth: 28, txnIds: [], confidence: 0.95, status: 'confirmed',
    counted: true, reasons: [], ...over,
  };
}

function bill(label: string, amount: number, over: Partial<Obligation> = {}): Obligation {
  return {
    id: `ob-${label}`, key: label.toUpperCase(), label, kind: 'bill', category: 'Bills', cadence: 'monthly', amount,
    weeklyEquivalent: Math.round((amount * 12) / 52), txnIds: [], confidence: 0.9, status: 'confirmed', counted: true,
    reasons: [], ...over,
  };
}

const SAM_OBLIGATIONS: Obligation[] = [
  bill('PureGym', 2499), bill('Rent', 85000), bill('Netflix', 1299), bill('Council tax', 11800),
  bill('Apple Music', 1099), bill('Three', 1800),
];

const SAM_SPENDING: CategorySpend[] = [
  { category: 'Food', weeklyAverage: 6400, share: 0.4, topMerchants: [] },
  { category: 'Transport', weeklyAverage: 3100, share: 0.2, topMerchants: [] },
  { category: 'Shopping', weeklyAverage: 2800, share: 0.18, topMerchants: [] },
  { category: 'Other', weeklyAverage: 1000, share: 0.05, topMerchants: [] },
];

function plan(over: Partial<WeekPlan> = {}): WeekPlan {
  return {
    weekStart: '2026-11-09', weekEnd: '2026-11-15', incomeWeekly: 49385, obligationsWeekly: 23884, goalsWeekly: 0,
    buffer: 2469, budget: 23000, available: 23000, prorated: false, countFrom: '2026-11-09', notCounted: [],
    billsThisWeek: [], tight: false, shortfall: false, ...over,
  };
}

function dayState(over: Partial<DayState> = {}): DayState {
  return {
    date: '2026-11-10', spentBeforeToday: 0, spentToday: 0, allowanceToday: 3300, remainingWeek: 16800,
    daysLeftIncludingToday: 6, overToday: false, overWeek: false, ...over,
  };
}

function goal(over: Partial<Goal> = {}): Goal {
  return {
    id: 'g1', name: 'Holiday', target: 40000, saved: 12000, targetDate: '2027-03-01', weeklyContribution: 2500,
    status: 'active', createdAt: '2026-11-01T10:00:00.000Z', ...over,
  };
}

function q(over: Partial<Question> = {}): Question {
  return {
    id: 'q1', kind: 'p2p_in', subjectId: 'J SMITH',
    prompt: 'You get about £200 from J SMITH most months. What is it?',
    options: [
      { key: '1', label: 'Part of my income', effect: { type: 'none' } },
      { key: '2', label: 'Someone paying me back', effect: { type: 'none' } },
      { key: '3', label: 'Something else', effect: { type: 'none' } },
    ],
    allowFreeText: true, impactWeekly: 4600, status: 'queued', ...over,
  };
}

function review(over: Partial<WeekReview> = {}): WeekReview {
  return {
    weekStart: '2026-11-16', weekEnd: '2026-11-22', budget: 23000, spent: 19800, left: 3200, underBudget: true, streak: 2,
    topCategory: { category: 'Food', spent: 7400, usual: 6400, diff: 1000 },
    next: plan({ weekStart: '2026-11-23', weekEnd: '2026-11-29' }),
    billsNextWeek: [{ label: 'Rent', amount: 85000, due: '2025-12-01' }],
    goalProgress: [], leftoverOffer: { amount: 3200, goalId: 'g1', goalName: 'Holiday' }, ...over,
  };
}

function proposal(over: Partial<GoalProposal> = {}): GoalProposal {
  return {
    name: 'Holiday', target: 40000, saved: 0, targetDate: '2027-03-01', weeklyContribution: 2500, weeks: 16,
    suggested: false, budgetBefore: 23000, budgetAfter: 20500, tooTight: false, ...over,
  };
}

const SAM_WELCOME_INPUT = {
  name: 'Sam',
  plan: plan(),
  allowanceToday: 3200,
  incomes: [
    income(),
    income({
      id: 'inc2', key: 'J SMITH', label: 'J SMITH', kind: 'person', cadence: 'monthly', typicalAmount: 20000,
      weeklyEstimate: 4600, status: 'needs_answer', counted: false, confidence: 0.55,
    }),
  ],
  obligations: SAM_OBLIGATIONS,
  spending: SAM_SPENDING,
  usualWeek: 15000,
  questionCount: 2,
};

const SAM_WELCOME = [
  "Hey Sam 👋 I'm Stash. I've read your last 12 months so you don't have to.",
  '',
  "*You've got £230 to spend this week*",
  "That's about £32 a day, Mon to Sun.",
  '',
  '💼 Money in: ACME LTD £2,140 monthly, around the 28th',
  '🏠 Already taken care of (£239 a week set aside):',
  'Rent £850, Council tax £118, PureGym £25, Three £18, Netflix £12.99, Apple Music £10.99',
  '',
  'Where it usually goes:',
  '🍔 Food £64 a week · 🚆 Transport £31 · 🛍️ Shopping £28',
  '',
  "Each Sunday I'll tell you how your week went and what you've got next.",
  'Text me anytime, like "what can I spend today?" or "I spent £12 on lunch".',
].join('\n');

// ---------------------------------------------------------------------------
// format.ts
// ---------------------------------------------------------------------------

describe('format helpers', () => {
  it('money and billAmount follow the house rules', () => {
    expect(money(23000)).toBe('£230');
    expect(money(450)).toBe('£4.50');
    expect(billAmount(1299)).toBe('£12.99');
    expect(billAmount(1800)).toBe('£18');
    expect(billAmount(2499)).toBe('£25');
    expect(billAmount(85000)).toBe('£850');
    expect(day('2026-11-14')).toBe('Sat 14 Nov');
  });

  it('checkMessage catches the problems', () => {
    expect(checkMessage('You overspent', 'reply')).toEqual(['banned word: overspent']);
    expect(checkMessage('Fine. Really?', 'reply')).toEqual([]);
    expect(checkMessage('One? Two?', 'reply')).toHaveLength(1);
    expect(checkMessage('', 'reply')).toEqual(['empty message']);
    expect(checkMessage('   ', 'reply')).toEqual(['empty message']);
    expect(checkMessage('x'.repeat(601), 'reply')[0]).toMatch(/too long/);
    expect(checkMessage('x'.repeat(601), 'welcome')).toEqual([]);
    expect(checkMessage('x'.repeat(1001), 'welcome')[0]).toMatch(/too long/);
    expect(checkMessage('x'.repeat(701), 'weekly_review')[0]).toMatch(/too long/);
    expect(LIMITS).toEqual({ welcome: 1000, weekly_review: 700, default: 600 });
  });

  it('banned words are whole-word and case-insensitive, including phrases and apostrophes', () => {
    expect(checkMessage('That was BAD', 'reply')).toEqual(['banned word: bad']);
    expect(checkMessage('You should have waited', 'reply')).toContain('banned word: should have');
    expect(checkMessage("You should've waited", 'reply')).toContain("banned word: should've");
    expect(checkMessage('Your obligations', 'reply')).toContain('banned word: obligations');
    expect(checkMessage('A badge and a wasteland', 'reply')).toEqual([]);
    expect(checkMessage('You went £14 over today, no stress', 'reply')).toEqual([]);
    expect(BANNED_WORDS.length).toBeGreaterThan(30);
  });

  it('checkMessage flags broken values and markdown', () => {
    expect(checkMessage('Your week is undefined', 'reply')).toContain('broken value in text');
    expect(checkMessage('£NaN left', 'reply')).toContain('broken value in text');
    expect(checkMessage('**bold**', 'reply')).toContain('double asterisk');
    expect(checkMessage('# Title', 'reply')).toContain('markdown header');
  });
});

// ---------------------------------------------------------------------------
// Section 9 examples
// ---------------------------------------------------------------------------

describe('section 9 examples', () => {
  it('Sam welcome is exactly the section 9 block', () => {
    const text = copy.welcome(SAM_WELCOME_INPUT);
    expect(text).toBe(SAM_WELCOME);
    expect(checkMessage(text, 'welcome')).toEqual([]);
    expect((text.match(/\?/g) ?? []).length).toBe(1);
    expect(text.length).toBeLessThanOrEqual(1000);
  });

  it('welcome with notCounted shows the extra line, one item and several', () => {
    const one = copy.welcome({
      ...SAM_WELCOME_INPUT,
      plan: plan({ notCounted: [{ label: 'J SMITH', amount: 20000, why: 'someone paying you' }] }),
    });
    expect(one).toContain("I haven't counted the £200 from J SMITH yet. Question below.");
    expect(checkMessage(one, 'welcome')).toEqual([]);

    const noQuestion = copy.welcome({
      ...SAM_WELCOME_INPUT, questionCount: 0,
      plan: plan({ notCounted: [{ label: 'J SMITH', amount: 20000, why: '' }] }),
    });
    expect(noQuestion).toContain("I haven't counted the £200 from J SMITH yet.\n");
    expect(noQuestion).not.toContain('Question below');

    const two = copy.welcome({
      ...SAM_WELCOME_INPUT,
      plan: plan({ notCounted: [{ label: 'J SMITH', amount: 20000, why: '' }, { label: 'PAYPAL', amount: 4500, why: '' }] }),
    });
    expect(two).toContain("I haven't counted 2 things yet. Questions below.");
    expect(checkMessage(two, 'welcome')).toEqual([]);
  });

  it('question message', () => {
    expect(copy.question(q(), 1, 2)).toBe([
      'One thing so I get this right (1 of 2):',
      'You get about £200 from J SMITH most months. What is it?',
      '1 Part of my income',
      '2 Someone paying me back',
      '3 Something else',
    ].join('\n'));
    expect(copy.question(q(), 1, 1).split('\n')[0]).toBe('One thing so I get this right:');
    expect(copy.question(q(), 2, 3).split('\n')[0]).toBe('One thing so I get this right (2 of 3):');
    expect(copy.question(q(), 0, 0).split('\n')[0]).toBe('Quick one:');
  });

  it('over alert', () => {
    const d = dayState({ date: '2026-11-09', spentToday: 4700, allowanceToday: 3200, remainingWeek: 18300, daysLeftIncludingToday: 7, overToday: true });
    expect(copy.overAlert({ day: d, tomorrow: { amount: 3000, days: 6 } })).toBe(
      "Heads up: today's £47 is £15 over your £32 for today. No stress.\nYou've got £183 left for the week, about £30 a day from tomorrow.",
    );
    expect(copy.overAlert({ day: d, tomorrow: { amount: 3000, days: 1 } })).toContain('about £30 tomorrow.');
    expect(copy.overAlert({ day: d, tomorrow: null })).toBe(
      "Heads up: today's £47 is £15 over your £32 for today. No stress.\nYou've got £183 left for the week.",
    );
  });

  it('over alert when over the week', () => {
    const d = dayState({ spentBeforeToday: 20000, spentToday: 4200, remainingWeek: -1200, overToday: true, overWeek: true, daysLeftIncludingToday: 2 });
    const withDays = copy.overAlert({ day: d, tomorrow: { amount: 0, days: 1 } });
    expect(withDays).toBe("You've gone £12 past this week's £230. No stress, it happens.\nKeeping the rest of the week light will help.");
    const lastDay = copy.overAlert({ day: { ...d, daysLeftIncludingToday: 1 }, tomorrow: null });
    expect(lastDay).toBe("You've gone £12 past this week's £230. No stress, it happens.\nNext week starts fresh on Monday.");
  });

  it('end of day', () => {
    expect(copy.eodRebalance({ spentToday: 4700, tomorrow: { amount: 3000, days: 6 }, remainingWeek: 18300, overWeek: false })).toBe(
      'Today: £47. Your new daily amount is *£30* for the next 6 days.',
    );
    expect(copy.eodRebalance({ spentToday: 4700, tomorrow: { amount: 9000, days: 1 }, remainingWeek: 9000, overWeek: false })).toBe(
      'Today: £47. Your new daily amount is *£90* for tomorrow.',
    );
    expect(copy.eodRebalance({ spentToday: 4700, tomorrow: null, remainingWeek: 1500, overWeek: false })).toBe(
      "Today: £47. That's your week done, with *£15* left.",
    );
    expect(copy.eodRebalance({ spentToday: 4700, tomorrow: { amount: 0, days: 2 }, remainingWeek: -1200, overWeek: true })).toBe(
      "Today: £47. You're *£12* past this week's amount. Next week starts fresh on Monday.",
    );
  });

  it('daily reminder', () => {
    const text = copy.dailyReminder({
      name: 'Sam', day: dayState({ allowanceToday: 3300, remainingWeek: 16800 }),
      billsSoon: [{ label: 'Three', amount: 1800, due: '2026-11-11' }], today: '2026-11-10',
    });
    expect(text).toBe('Morning Sam ☀️ *£33 to spend today.* £168 left this week.\nThree £18 goes out tomorrow.');
  });

  it('daily reminder: today, later date, held-over line', () => {
    const text = copy.dailyReminder({
      name: 'Sam', day: dayState(),
      billsSoon: [{ label: 'Rent', amount: 85000, due: '2026-11-12' }, { label: 'Three', amount: 1800, due: '2026-11-10' }],
      today: '2026-11-10', heldOver: { spent: 4700, allowance: 3200 },
    });
    expect(text).toContain('Yesterday you spent £47, £15 over your £32. No stress');
    expect(text).toContain('Three £18 goes out today.');
    expect(text).toContain('Rent £850 goes out on Thu 12 Nov.');
    expect(checkMessage(text, 'daily_reminder')).toEqual([]);
  });

  it('weekly review (under, with streak, leftover offer)', () => {
    const text = copy.weeklyReview(review());
    expect(text).toBe([
      'Your week: *£198 of £230* 🎉 £32 left, 2 weeks in a row.',
      'Food was £74, £10 more than usual.',
      '',
      'Next week: £230, about £32 a day. Rent £850 goes out Mon 1 Dec.',
      '',
      "Move the £32 you didn't spend into Holiday?",
      '1 Yes',
      '2 Keep it',
    ].join('\n'));
    expect(text.match(/\*/g)).toHaveLength(2); // one bold headline only
    expect(checkMessage(text, 'weekly_review')).toEqual([]);
  });

  it('weekly review (over, no streak line, less than usual, about usual)', () => {
    const over = copy.weeklyReview(review({
      spent: 26200, left: -3200, underBudget: false, streak: 0, leftoverOffer: undefined,
      topCategory: { category: 'Food', spent: 5400, usual: 6400, diff: -1000 },
    }));
    expect(over.split('\n')[0]).toBe('Your week: *£262 of £230*. £32 over, no stress.');
    expect(over).toContain('Food was £54, £10 less than usual.');
    expect(over).not.toContain('?');
    const usual = copy.weeklyReview(review({ topCategory: { category: 'Transport', spent: 3200, usual: 3000, diff: 200 } }));
    expect(usual).toContain('Transport was £32, about usual.');
    const single = copy.weeklyReview(review({ streak: 1 }));
    expect(single.split('\n')[0]).toBe('Your week: *£198 of £230* 🎉 £32 left.');
  });

  it('weekly review shows goals and the two biggest bills, and stays under 700 with a long input', () => {
    const r = review({
      billsNextWeek: [
        { label: 'Netflix', amount: 1299, due: '2025-11-25' },
        { label: 'Rent', amount: 85000, due: '2025-12-01' },
        { label: 'PureGym', amount: 2499, due: '2025-11-26' },
      ],
      goalProgress: [{ goalId: 'g1', name: 'Holiday', saved: 12000, target: 40000 }],
    });
    const text = copy.weeklyReview(r);
    expect(text).toContain('Rent £850 goes out Mon 1 Dec. PureGym £25 goes out Wed 26 Nov.');
    expect(text).not.toContain('Netflix');
    expect(text).toContain('Holiday: £120 of £400 saved.');
    expect(checkMessage(text, 'weekly_review')).toEqual([]);

    const long = review({
      billsNextWeek: [
        { label: 'A very long bill name that goes on and on for quite a while indeed', amount: 85000, due: '2026-12-01' },
        { label: 'Another extremely long subscription name for the second bill here', amount: 25000, due: '2026-12-02' },
      ],
      goalProgress: [
        { goalId: 'a', name: 'A holiday to somewhere very far away with a very long name', saved: 12000, target: 400000 },
        { goalId: 'b', name: 'Emergency fund for the rainy days that might come along', saved: 5000, target: 100000 },
        { goalId: 'c', name: 'Third goal', saved: 100, target: 1000 },
      ],
      leftoverOffer: { amount: 3200, goalId: 'a', goalName: 'A holiday to somewhere very far away with a very long name' },
    });
    const longText = copy.weeklyReview(long);
    expect(longText.length).toBeLessThanOrEqual(700);
    expect(checkMessage(longText, 'weekly_review')).toEqual([]);
    expect(longText).toContain('1 Yes\n2 Keep it');
  });

  it('weekly review edge cases: zero budget, exactly on budget, next week shortfall', () => {
    const zero = copy.weeklyReview(review({ budget: 0, spent: 0, left: 0, streak: 0, leftoverOffer: undefined, next: plan({ budget: 0, available: 0, shortfall: true }) }));
    expect(zero.split('\n')[0]).toBe('Your week: *£0 spent*.');
    expect(zero).toContain('Next week: £0.');
    const exact = copy.weeklyReview(review({ spent: 23000, left: 0, streak: 0, leftoverOffer: undefined }));
    expect(exact.split('\n')[0]).toBe('Your week: *£230 of £230* 🎉 Spot on.');
    for (const t of [zero, exact]) expect(checkMessage(t, 'weekly_review')).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Each message in detail
// ---------------------------------------------------------------------------

describe('welcome variants', () => {
  it('prorated', () => {
    const text = copy.welcome({
      ...SAM_WELCOME_INPUT, allowanceToday: 3200,
      plan: plan({ prorated: true, countFrom: '2026-11-11', available: 16400 }),
    });
    expect(text).toContain("You've got *£164 to spend for the rest of this week*");
    expect(text).toContain("That's about £32 a day, Wed to Sun.");
    expect(checkMessage(text, 'welcome')).toEqual([]);
  });

  it('prorated on the last day', () => {
    const text = copy.welcome({ ...SAM_WELCOME_INPUT, allowanceToday: 3300, plan: plan({ prorated: true, countFrom: '2026-11-15', available: 3300 }) });
    expect(text).toContain("You've got *£33 to spend today*");
    expect(checkMessage(text, 'welcome')).toEqual([]);
  });

  it('tight', () => {
    const text = copy.welcome({ ...SAM_WELCOME_INPUT, plan: plan({ tight: true }), usualWeek: 40000 });
    expect(text).toContain("Tighter than you usually spend (about £400 a week). I'll help you stretch it.");
    expect(checkMessage(text, 'welcome')).toEqual([]);
  });

  it('shortfall: no blame and no daily figure', () => {
    const text = copy.welcome({
      ...SAM_WELCOME_INPUT, allowanceToday: 0,
      plan: plan({ shortfall: true, tight: true, budget: 0, available: 0 }),
    });
    expect(text).toContain("Your bills come to more than I can see coming in, so I've set your week at *£0* for now.");
    expect(text).not.toContain('a day');
    expect(text).not.toContain('Tighter');
    expect(checkMessage(text, 'welcome')).toEqual([]);
  });

  it('income cadences and bill cycles read in plain words', () => {
    const text = copy.welcome({
      ...SAM_WELCOME_INPUT,
      incomes: [
        income({ label: 'Wages from CAFE', cadence: 'weekly', typicalAmount: 25000, dayOfMonth: undefined }),
        income({ id: 'x2', label: 'Wages from SHOP', cadence: 'fortnightly', typicalAmount: 30000, dayOfMonth: undefined }),
        income({ id: 'x3', label: 'Pay from DEPOT', cadence: 'four_weekly', typicalAmount: 90000, dayOfMonth: undefined }),
        income({ id: 'x4', label: 'Salary from NOTCOUNTED', counted: false }),
        income({ id: 'x5', label: 'Extra A' }),
        income({ id: 'x6', label: 'Extra B' }),
      ],
      obligations: [bill('Rent', 165000, { cadence: 'quarterly' }), bill('Netflix', 1299), bill('Car tax', 18000, { cadence: 'yearly' })],
    });
    expect(text).toContain('CAFE £250 every week');
    expect(text).toContain('SHOP £300 every 2 weeks');
    expect(text).toContain('DEPOT £900 every 4 weeks');
    expect(text).toContain('and 2 more');
    expect(text).not.toContain('NOTCOUNTED');
    expect(text).toContain('Rent £1,650 every 3 months');
    expect(text).toContain('Car tax £180 every year');
    expect(checkMessage(text, 'welcome')).toEqual([]);

    const termly = copy.welcome({
      ...SAM_WELCOME_INPUT,
      incomes: [income({ label: 'SLC', cadence: 'termly', typicalAmount: 150000, kind: 'student_loan', dayOfMonth: undefined })],
    });
    expect(termly).toContain('💼 Money in: SLC £1,500 3 times a year');

    const irregular = copy.welcome({
      ...SAM_WELCOME_INPUT,
      incomes: [income({ label: 'Deliveroo', cadence: 'irregular', pattern: 'irregular', weeklyEstimate: 18000, typicalAmount: 9000 })],
    });
    expect(irregular).toContain("💼 Money in: Deliveroo changes week to week, I've planned on about £180 a week");
  });

  it('no counted income, no obligations, no spending', () => {
    const text = copy.welcome({
      ...SAM_WELCOME_INPUT, incomes: [], obligations: [], spending: [], questionCount: 0,
      plan: plan({ budget: 0, available: 0, shortfall: true, obligationsWeekly: 0 }), allowanceToday: 0,
    });
    expect(text).toContain("Money in: nothing I'm sure of yet");
    expect(text).not.toContain('Already taken care of');
    expect(text).not.toContain('Where it usually goes');
    expect(checkMessage(text, 'welcome')).toEqual([]);
  });

  it('stays under 1,000 characters with a huge input', () => {
    const many = Array.from({ length: 25 }, (_, n) => bill(`Subscription number ${n}`, 1000 + n * 150));
    const text = copy.welcome({
      ...SAM_WELCOME_INPUT, obligations: many,
      incomes: [1, 2, 3, 4, 5].map((n) => income({ id: `i${n}`, label: `Salary from EMPLOYER NUMBER ${n} LIMITED`, typicalAmount: 100000 * n })),
      plan: plan({ notCounted: [{ label: 'J SMITH', amount: 20000, why: '' }, { label: 'X', amount: 100, why: '' }, { label: 'Y', amount: 1, why: '' }] }),
    });
    expect(text.length).toBeLessThanOrEqual(1000);
    expect(checkMessage(text, 'welcome')).toEqual([]);
  });
});

describe('questions', () => {
  it('appendQuestion adds a queued question only when the text has no question', () => {
    expect(copy.appendQuestion('Morning Sam ☀️ *£33 to spend today.*', q())).toBe([
      'Morning Sam ☀️ *£33 to spend today.*',
      '',
      'Quick one: You get about £200 from J SMITH most months. What is it?',
      '1 Part of my income',
      '2 Someone paying me back',
      '3 Something else',
    ].join('\n'));
    const asks = 'Move the £32 into Holiday?\n1 Yes\n2 Keep it';
    expect(copy.appendQuestion(asks, q())).toBe(asks);
  });

  it('a prompt with two question marks is reduced to one', () => {
    const text = copy.question(q({ prompt: 'Is this rent? Or something else?' }), 1, 2);
    expect(text.match(/\?/g)).toHaveLength(1);
    expect(copy.askAgainSimpler(q({ prompt: 'Is this rent? Or something else?' })).match(/\?/g)).toHaveLength(1);
  });

  it('askAgainSimpler ends with SKIP', () => {
    const text = copy.askAgainSimpler(q());
    expect(text).toContain('Just reply with the number, or SKIP.');
    expect(text).toContain('1 Part of my income');
  });

  it('answerAck: up, down, same, with a note', () => {
    expect(copy.answerAck({ before: 16800, after: 21400 })).toBe('Got it. Your week is now *£214*, up £46.');
    expect(copy.answerAck({ before: 23000, after: 21800 })).toBe('Got it. Your week is now *£218*, down £12.');
    expect(copy.answerAck({ before: 23000, after: 23000 })).toBe('Got it. Your week stays *£230*.');
    expect(copy.answerAck({ before: 23000, after: 23000, note: "I won't count J SMITH as income." })).toBe(
      "Got it, I won't count J SMITH as income. Your week stays *£230*.", // task 6.3: "Got it," joins the note, so the text stays two sentences
    );
  });
});

describe('goals', () => {
  it('goalConfirm with a date', () => {
    expect(copy.goalConfirm(proposal())).toBe(
      'Holiday: £400 by 1 Mar is *£25 a week*. Your week goes from £230 to £205.\n1 Yes, start it\n2 Make it smaller\n3 Cancel',
    );
  });

  it('goalConfirm suggested', () => {
    const text = copy.goalConfirm(proposal({ suggested: true, targetDate: undefined, weeklyContribution: 2300, weeks: 18, budgetAfter: 20700 }));
    expect(text).toBe(
      "Holiday: £400 at *£23 a week* takes about 18 weeks. Your week goes from £230 to £207.\n1 Yes, start it\n2 Make it smaller\n3 Cancel",
    );
    expect(copy.goalConfirm(proposal({ suggested: true, targetDate: undefined, weeks: 1 }))).toContain('takes about 1 week.');
  });

  it('goalConfirm tooTight offers the later date', () => {
    const text = copy.goalConfirm(proposal({ tooTight: true, budgetAfter: 3000, laterDate: '2027-05-01', laterWeekly: 1500 }));
    expect(text).toContain('That leaves less than half what you usually spend. 1 May at £15 a week is easier.');
    expect(text).toContain('1 Yes, start it\n2 Use 1 May instead\n3 Cancel');
    const noLater = copy.goalConfirm(proposal({ tooTight: true, budgetAfter: 3000 }));
    expect(noLater).toContain('That leaves less than half what you usually spend.');
    expect(noLater).toContain('2 Make it smaller');
  });

  it('goalConfirm mentions money already saved', () => {
    expect(copy.goalConfirm(proposal({ saved: 5000 }))).toContain("You've already got £50.");
  });

  it('goalUpdate kinds', () => {
    expect(copy.goalUpdate({ kind: 'started', goal: goal(), budgetNow: 20500 })).toBe('Done, Holiday is on with *£25 a week* set aside. Your week is now £205.');
    expect(copy.goalUpdate({ kind: 'added', goal: goal({ saved: 17000 }), amount: 5000 })).toBe("Added £50 to Holiday. You've got *£170 of £400*.");
    expect(copy.goalUpdate({ kind: 'done', goal: goal({ saved: 40000, status: 'done' }), budgetNow: 23000 })).toBe(
      'You did it! Holiday is fully saved. *£400* saved. 🎉 Your week is now £230.',
    );
    expect(copy.goalUpdate({ kind: 'cancelled', goal: goal(), budgetNow: 23000 })).toBe("Okay, I've dropped Holiday. Your week is back to *£230*.");
    expect(copy.goalUpdate({ kind: 'kept', goal: goal(), budgetNow: 20500 })).toBe('Okay, Holiday stays as it is. Your week stays *£205*.');
  });

  it('goalsList and goalAsk', () => {
    expect(copy.goalsList({ goals: [] })).toBe('No goals yet. Text something like "save £400 for a holiday by March".');
    expect(copy.goalsList({ goals: [goal({ status: 'pending_confirm' })] })).toContain('No goals yet');
    const list = copy.goalsList({ goals: [goal(), goal({ id: 'g2', name: 'Bike', target: 30000, saved: 0, targetDate: undefined, status: 'paused' })] });
    expect(list).toBe('Your goals:\nHoliday: £120 of £400 saved, by 1 Mar, £25 a week\nBike: £0 of £300 saved (paused)');
    expect(copy.goalAsk('name')).toBe("What's it for?");
    expect(copy.goalAsk('target')).toBe('How much do you want to save?');
    expect(copy.goalAsk('date')).toBe('By when? Reply with a month, like "March", or SKIP.');
  });
});

describe('bills and income', () => {
  it('billHeadsUp', () => {
    expect(copy.billHeadsUp({ label: 'Rent', amount: 85000, due: '2025-12-01', today: '2025-11-29' })).toBe(
      "Heads up: Rent £850 goes out on Mon 1 Dec. It's already set aside, nothing to do.",
    );
    expect(copy.billHeadsUp({ label: 'Netflix', amount: 1299, due: '2025-11-30', today: '2025-11-29' })).toContain('Netflix £12.99 goes out tomorrow.');
  });

  it('incomeLanded lower, higher and the same', () => {
    expect(copy.incomeLanded({ label: 'Deliveroo', amount: 10800, estimate: 18000, before: 18000, after: 15000 })).toBe(
      'Your Deliveroo pay landed: £108, less than usual (about £180). Your week is now *£150*, down £30.',
    );
    expect(copy.incomeLanded({ label: 'Deliveroo', amount: 25000, estimate: 18000, before: 15000, after: 15000 })).toBe(
      "Your Deliveroo pay landed: £250, more than usual (about £180). I've left your week at *£150* so the extra stays with you.",
    );
    expect(copy.incomeLanded({ label: 'Deliveroo', amount: 25000, estimate: 18000, before: 15000, after: 19000 })).toContain('Your week is now *£190*, up £40.');
    expect(copy.incomeLanded({ label: 'Deliveroo', amount: 10800, estimate: 18000, before: 15000, after: 15000 })).toBe(
      "Your Deliveroo pay landed: £108, less than usual (about £180). I'd already planned on your quieter weeks, so your week stays *£150*.",
    );
    expect(copy.incomeLanded({ label: 'Gig pay', amount: 18000, estimate: 18000, before: 15000, after: 15000 })).toContain('Your Gig pay landed');
  });
});

describe('replies', () => {
  it('spendToday', () => {
    expect(copy.spendToday({ day: dayState({ allowanceToday: 3200, remainingWeek: 18300 }) })).toBe('*£32 to spend today.* £183 left this week.');
    expect(copy.spendToday({ day: dayState({ allowanceToday: 3200, spentToday: 800, remainingWeek: 17500 }) })).toBe('*£24 left to spend today.* £175 left this week.');
    expect(copy.spendToday({ day: dayState({ allowanceToday: 3200, spentToday: 4700, remainingWeek: 18300, overToday: true }) })).toBe(
      "You've spent £47 today, £15 over today's £32. You've got *£183 for the rest of the week*.",
    );
    expect(copy.spendToday({ day: dayState({ remainingWeek: -1200, overToday: true, overWeek: true }) })).toBe(
      "You're *£12 past this week's amount*. Next week starts fresh on Monday.",
    );
    expect(copy.spendToday({ day: dayState({ allowanceToday: 0, remainingWeek: 0 }) })).toContain('*£0 to spend today.*');
    expect(copy.spendToday({ day: dayState({ allowanceToday: 0, remainingWeek: 300 }) })).toContain('a light day helps');
    expect(copy.spendToday({ day: dayState({ allowanceToday: 3200, remainingWeek: 3200, daysLeftIncludingToday: 1 }) })).toContain("last day of your week");
  });

  it('weekStatus', () => {
    const p = plan();
    expect(copy.weekStatus({ plan: p, day: dayState({ spentBeforeToday: 3000, spentToday: 1700, remainingWeek: 18300 }) })).toBe(
      '*£47 of £230 spent* this week. £183 left, about £30 a day.',
    );
    expect(copy.weekStatus({ plan: p, day: dayState({ spentBeforeToday: 24000, spentToday: 2200, remainingWeek: -3200 }) })).toBe(
      "*£262 of £230 spent* this week. That's £32 over, no stress. Next week starts fresh on Monday.",
    );
    expect(copy.weekStatus({ plan: p, day: dayState({ spentBeforeToday: 23000, remainingWeek: 0 }) })).toContain("all of this week's amount");
    expect(copy.weekStatus({ plan: p, day: dayState({ spentBeforeToday: 22700, remainingWeek: 300 }) })).toBe('*£227 of £230 spent* this week. £3 left.');
  });

  it('upcomingBills', () => {
    const text = copy.upcomingBills({
      today: '2026-11-10',
      bills: [
        { label: 'Rent', amount: 85000, due: '2026-11-13' },
        { label: 'Three', amount: 1800, due: '2026-11-11' },
        { label: 'Old one', amount: 500, due: '2026-11-08' },
      ],
    });
    expect(text).toBe('Coming out this week:\nThree £18, tomorrow\nRent £850, Fri 13 Nov\nAll already set aside.');
    expect(copy.upcomingBills({ today: '2026-11-10', bills: [] })).toBe('Nothing else is due this week.');
    expect(copy.upcomingBills({ today: '2026-11-10', bills: [{ label: 'Old', amount: 500, due: '2026-11-08' }] })).toBe('Nothing else is due this week.');
    const lots = copy.upcomingBills({ today: '2026-11-10', bills: Array.from({ length: 12 }, (_, n) => ({ label: `Bill ${n}`, amount: 1000 + n, due: '2026-11-12' })) });
    expect(lots).toContain('and 4 more');
  });

  it('spendLogged', () => {
    const base = dayState({ allowanceToday: 3200, spentToday: 800, remainingWeek: 17500 });
    expect(copy.spendLogged({ amount: 800, label: 'a haircut', day: base, tomorrow: { amount: 3000, days: 5 } })).toBe('Got it, £8 on a haircut. £24 left for today.');
    expect(copy.spendLogged({ amount: 800, day: base, tomorrow: { amount: 3000, days: 5 } })).toBe('Got it, £8. £24 left for today.');
    const over = dayState({ allowanceToday: 3200, spentToday: 3500, remainingWeek: 17000, overToday: true });
    expect(copy.spendLogged({ amount: 800, label: 'a haircut', day: over, tomorrow: { amount: 2900, days: 5 } })).toBe(
      "Got it, £8 on a haircut. That's £3 over today's £32. About £29 a day from tomorrow.",
    );
    expect(copy.spendLogged({ amount: 800, day: over, tomorrow: { amount: 2900, days: 1 } })).toContain('About £29 tomorrow.');
    expect(copy.spendLogged({ amount: 800, day: over, tomorrow: null })).toBe("Got it, £8. That's £3 over today's £32.");
    const overWeek = dayState({ allowanceToday: 3200, spentToday: 3500, remainingWeek: -1200, overToday: true, overWeek: true });
    expect(copy.spendLogged({ amount: 800, day: overWeek, tomorrow: { amount: 0, days: 2 } })).toContain("That puts you £12 past this week's amount. Keeping the rest of the week light will help.");
    expect(copy.spendLogged({ amount: 800, day: overWeek, tomorrow: null })).toContain('Next week starts fresh on Monday.');
  });

  it('fixed phrases', () => {
    expect(copy.paused()).toBe("Paused. I won't message you. Text RESUME to start again.");
    expect(copy.pausedNotice()).toBe("I'm paused. Text RESUME to start again.");
    expect(copy.cantAdvise()).toBe("I can't advise on that, but I can show you what you've got to spend.");
    expect(copy.shortfallQuestion()).toBe("Your bills come to more than I can see coming in. Is there money I'm missing?\n1 Yes\n2 No, it's tight right now");
    expect(copy.didYouMean({ options: [{ key: '1', label: 'What you can spend today' }, { key: '2', label: 'How your week is going' }] })).toBe(
      'Did you mean one of these?\n1 What you can spend today\n2 How your week is going',
    );
  });

  it('leftover, fallback, resumed', () => {
    expect(copy.leftoverMoved({ amount: 3200, goal: goal() })).toBe('Done, *£32* moved into Holiday.');
    expect(copy.leftoverKept({ amount: 3200 })).toBe('Okay, *£32* stays with you.');
    const p = plan();
    const d = dayState({ spentBeforeToday: 3000, spentToday: 1700, remainingWeek: 18300 });
    expect(copy.fallbackKnown({ plan: p, day: d })).toBe("Good question. Here's what I know: *£47 of £230 spent* this week. £183 left, about £30 a day.");
    expect(copy.resumed({ day: dayState({ allowanceToday: 3200, remainingWeek: 18300 }) })).toBe('Welcome back 👋 *£32 to spend today.* £183 left this week.');
  });

  it('explain uses only plan figures', () => {
    const text = copy.explain({ plan: plan(), incomes: [income()], obligations: SAM_OBLIGATIONS });
    expect(text).toBe([
      "Here's how I got *£230* for your week:",
      '💼 Money in: about £494 a week (ACME LTD)',
      '🏠 Set aside for bills: £239 a week',
      '🛟 Small cushion: £25',
    ].join('\n'));
    const rich = copy.explain({
      plan: plan({ goalsWeekly: 2500, shortfall: true, budget: 0, available: 0, prorated: true, notCounted: [{ label: 'J SMITH', amount: 20000, why: '' }] }),
      incomes: [income(), income({ id: 'b', label: 'Wages from X' }), income({ id: 'c', label: 'Wages from Y' })], obligations: [],
    });
    expect(rich).toContain('Set aside for goals: £25 a week');
    expect(rich).toContain('set your week at £0 for now');
    expect(rich).toContain('You joined part way');
    expect(rich).toContain("I haven't counted the £200 from J SMITH yet.");
    expect(rich).toContain('ACME LTD and X and more');
  });

  it('help has no question mark and lists what to text', () => {
    const text = copy.help();
    expect(text).not.toContain('?');
    expect(text).toContain('"daily on"');
    expect(text.split('\n').length).toBeGreaterThanOrEqual(5);
  });

  it('daily on/off say how to undo', () => {
    expect(copy.dailyOn()).toContain('"daily off"');
    expect(copy.dailyOff()).toContain('"daily on"');
  });

  it('system passes text through, trimmed', () => {
    expect(copy.system('  Reset done.\n')).toBe('Reset done.');
  });
});

// ---------------------------------------------------------------------------
// checkMessage over every exported function, with edge inputs
// ---------------------------------------------------------------------------

type Case = { name: string; kind: OutboundKind; text: string };

function allCases(): Case[] {
  const out: Case[] = [];
  const add = (name: string, kind: OutboundKind, text: string) => out.push({ name, kind, text });

  const days: DayState[] = [
    dayState(),
    dayState({ allowanceToday: 0, remainingWeek: 0, daysLeftIncludingToday: 3 }),
    dayState({ allowanceToday: 0, remainingWeek: 300 }),
    dayState({ spentToday: 800, remainingWeek: 16000 }),
    dayState({ spentToday: 4700, allowanceToday: 3200, remainingWeek: 18300, overToday: true }),
    dayState({ spentBeforeToday: 24000, spentToday: 2200, remainingWeek: -3200, overToday: true, overWeek: true, daysLeftIncludingToday: 1 }),
    dayState({ remainingWeek: 3200, allowanceToday: 3200, daysLeftIncludingToday: 1 }),
    dayState({ spentToday: 0, allowanceToday: 0, remainingWeek: -100, overWeek: true, daysLeftIncludingToday: 2 }),
  ];
  const tomorrows: ({ amount: number; days: number } | null)[] = [{ amount: 3000, days: 6 }, { amount: 9000, days: 1 }, { amount: 0, days: 2 }, null];
  const plans: WeekPlan[] = [
    plan(),
    plan({ prorated: true, countFrom: '2026-11-12', available: 13000 }),
    plan({ tight: true }),
    plan({ shortfall: true, budget: 0, available: 0, tight: true }),
    plan({ budget: 0, available: 0, incomeWeekly: 0, obligationsWeekly: 0, buffer: 0 }),
    plan({ notCounted: [{ label: 'J SMITH', amount: 20000, why: '' }] }),
  ];

  // welcome
  for (const [n, p] of plans.entries()) {
    for (const questionCount of [0, 1, 3]) {
      add(`welcome plan${n} q${questionCount}`, 'welcome', copy.welcome({
        ...SAM_WELCOME_INPUT, plan: p, questionCount, allowanceToday: p.shortfall ? 0 : 3200,
      }));
    }
  }
  add('welcome empty lists', 'welcome', copy.welcome({ ...SAM_WELCOME_INPUT, incomes: [], obligations: [], spending: [] }));

  // questions
  for (const kind of Object.keys(QUESTION_OPTION_KEYS) as (keyof typeof QUESTION_OPTION_KEYS)[]) {
    const opts = QUESTION_OPTION_KEYS[kind].map((o) => ({ key: o.key, label: `Option ${o.meaning.replace(/_/g, ' ')}`, effect: { type: 'none' as const } }));
    const qq = q({ kind, options: opts, prompt: `What is the ${kind.replace(/_/g, ' ')} thing?` });
    add(`question ${kind}`, 'question', copy.question(qq, 1, 2));
    add(`question ${kind} solo`, 'question', copy.question(qq, 1, 1));
    add(`question ${kind} quick`, 'question', copy.question(qq, 0, 0));
    add(`askAgainSimpler ${kind}`, 'question', copy.askAgainSimpler(qq));
    add(`appendQuestion ${kind}`, 'daily_reminder', copy.appendQuestion('Morning Sam ☀️ *£33 to spend today.* £168 left this week.', qq));
  }
  add('shortfallQuestion', 'question', copy.shortfallQuestion());

  // answerAck
  for (const [before, after] of [[0, 0], [0, 2300], [23000, 0], [23000, 23000], [16800, 21400], [21400, 16800]] as const) {
    add(`answerAck ${before}->${after}`, 'answer_ack', copy.answerAck({ before, after }));
    add(`answerAck note ${before}->${after}`, 'answer_ack', copy.answerAck({ before, after, note: "I won't count J SMITH as income." }));
  }

  // daily reminder, over alert, eod
  for (const [n, d] of days.entries()) {
    add(`dailyReminder day${n}`, 'daily_reminder', copy.dailyReminder({ name: 'Sam', day: d, billsSoon: [], today: '2026-11-10' }));
    add(`dailyReminder bills day${n}`, 'daily_reminder', copy.dailyReminder({
      name: 'Sam', day: d, today: '2026-11-10', heldOver: { spent: 4700, allowance: 3200 },
      billsSoon: [{ label: 'Three', amount: 1800, due: '2026-11-11' }, { label: 'Rent', amount: 85000, due: '2026-11-10' }, { label: 'PureGym', amount: 2499, due: '2026-11-13' }],
    }));
    for (const [t, tom] of tomorrows.entries()) {
      add(`overAlert day${n} t${t}`, 'over_alert', copy.overAlert({ day: d, tomorrow: tom }));
      add(`eod day${n} t${t}`, 'eod_rebalance', copy.eodRebalance({ spentToday: d.spentToday, tomorrow: tom, remainingWeek: d.remainingWeek, overWeek: d.overWeek }));
      add(`spendLogged day${n} t${t}`, 'reply', copy.spendLogged({ amount: 800, label: n % 2 ? 'a haircut' : undefined, day: d, tomorrow: tom }));
    }
    add(`spendToday day${n}`, 'reply', copy.spendToday({ day: d }));
    add(`resumed day${n}`, 'reply', copy.resumed({ day: d }));
    for (const [pn, p] of plans.entries()) {
      add(`weekStatus day${n} plan${pn}`, 'reply', copy.weekStatus({ day: d, plan: p }));
      add(`fallbackKnown day${n} plan${pn}`, 'reply', copy.fallbackKnown({ day: d, plan: p }));
    }
  }
  add('eod zero', 'eod_rebalance', copy.eodRebalance({ spentToday: 0, tomorrow: { amount: 3000, days: 6 }, remainingWeek: 18000, overWeek: false }));

  // weekly review
  const goalsMany = [1, 2, 3, 4].map((n) => ({ goalId: `g${n}`, name: `Goal number ${n} with a long name`, saved: n * 1000, target: n * 100000 }));
  const reviews: WeekReview[] = [
    review(),
    review({ underBudget: false, spent: 26200, left: -3200, streak: 0, leftoverOffer: undefined }),
    review({ topCategory: undefined, leftoverOffer: undefined, billsNextWeek: [], goalProgress: [] }),
    review({ budget: 0, spent: 0, left: 0, streak: 0, leftoverOffer: undefined, next: plan({ budget: 0, available: 0, shortfall: true }) }),
    review({ spent: 23000, left: 0 }),
    review({ streak: 12, goalProgress: goalsMany, billsNextWeek: [{ label: 'Rent', amount: 85000, due: '2026-12-01' }, { label: 'PureGym', amount: 2499, due: '2026-12-02' }] }),
    review({ topCategory: { category: 'Entertainment', spent: 1000, usual: 1000, diff: 0 } }),
    review({ topCategory: { category: 'Subscriptions', spent: 100, usual: 1100, diff: -1000 } }),
  ];
  for (const [n, r] of reviews.entries()) add(`weeklyReview ${n}`, 'weekly_review', copy.weeklyReview(r));

  // goals
  const proposals: GoalProposal[] = [
    proposal(),
    proposal({ suggested: true, targetDate: undefined, weeks: 18, weeklyContribution: 2300, budgetAfter: 20700 }),
    proposal({ suggested: true, targetDate: undefined, weeks: 1 }),
    proposal({ tooTight: true, budgetAfter: 3000, laterDate: '2027-05-01', laterWeekly: 1500 }),
    proposal({ tooTight: true, budgetAfter: 3000 }),
    proposal({ saved: 5000, budgetAfter: 0 }),
  ];
  for (const [n, p] of proposals.entries()) add(`goalConfirm ${n}`, 'goal_confirm', copy.goalConfirm(p));
  for (const kind of ['started', 'added', 'done', 'cancelled', 'kept'] as const) {
    add(`goalUpdate ${kind}`, 'goal_update', copy.goalUpdate({ kind, goal: goal(), amount: 5000, budgetNow: 20500 }));
    add(`goalUpdate ${kind} bare`, 'goal_update', copy.goalUpdate({ kind }));
  }
  add('goalsList none', 'reply', copy.goalsList({ goals: [] }));
  add('goalsList many', 'reply', copy.goalsList({ goals: Array.from({ length: 8 }, (_, n) => goal({ id: `g${n}`, name: `Goal ${n}`, status: n % 3 === 0 ? 'paused' : n === 4 ? 'done' : 'active' })) }));
  for (const f of ['name', 'target', 'date'] as const) add(`goalAsk ${f}`, 'reply', copy.goalAsk(f));
  add('leftoverMoved', 'reply', copy.leftoverMoved({ amount: 3200, goal: goal() }));
  add('leftoverKept', 'reply', copy.leftoverKept({ amount: 3200 }));

  // bills and income
  for (const due of ['2026-11-10', '2026-11-11', '2026-12-01']) {
    add(`billHeadsUp ${due}`, 'bill_heads_up', copy.billHeadsUp({ label: 'Rent', amount: 85000, due, today: '2026-11-10' }));
    add(`billHeadsUp small ${due}`, 'bill_heads_up', copy.billHeadsUp({ label: 'Netflix', amount: 1299, due, today: '2026-11-10' }));
  }
  for (const [amount, before, after] of [[10800, 18000, 15000], [25000, 15000, 15000], [25000, 15000, 19000], [18000, 15000, 15000], [0, 18000, 0]] as const) {
    add(`incomeLanded ${amount}`, 'income_landed', copy.incomeLanded({ label: 'Deliveroo', amount, estimate: 18000, before, after }));
  }

  // replies
  const bills = [{ label: 'Rent', amount: 85000, due: '2026-11-13' }, { label: 'Three', amount: 1800, due: '2026-11-10' }];
  add('upcomingBills some', 'reply', copy.upcomingBills({ bills, today: '2026-11-10' }));
  add('upcomingBills none', 'reply', copy.upcomingBills({ bills: [], today: '2026-11-10' }));
  add('upcomingBills long', 'reply', copy.upcomingBills({ bills: Array.from({ length: 30 }, (_, n) => ({ label: `A reasonably long bill name ${n}`, amount: 12345, due: '2026-11-12' })), today: '2026-11-10' }));
  add('dailyOn', 'reply', copy.dailyOn());
  add('dailyOff', 'reply', copy.dailyOff());
  add('paused', 'reply', copy.paused());
  add('pausedNotice', 'reply', copy.pausedNotice());
  add('help', 'reply', copy.help());
  for (const [n, p] of plans.entries()) {
    add(`explain plan${n}`, 'reply', copy.explain({ plan: p, incomes: [income()], obligations: SAM_OBLIGATIONS }));
  }
  add('explain no incomes', 'reply', copy.explain({ plan: plan(), incomes: [], obligations: [] }));
  add('smalltalk', 'reply', copy.smalltalk({ name: 'Sam' }));
  add('didYouMean', 'reply', copy.didYouMean({ options: [{ key: '1', label: 'What you can spend today' }, { key: '2', label: 'How your week is going' }] }));
  add('skipped', 'reply', copy.skipped());
  add('cantAdvise', 'reply', copy.cantAdvise());
  add('system', 'system', copy.system('Demo reset. Back to Monday.'));
  return out;
}

describe('every message passes checkMessage', () => {
  const cases = allCases();
  it('builds a broad set of cases', () => {
    expect(cases.length).toBeGreaterThan(250);
  });
  it.each(cases.map((c) => [c.name, c] as const))('%s', (_name, c) => {
    expect(checkMessage(c.text, c.kind)).toEqual([]);
  });
  it('no message is empty or has stray whitespace at the ends', () => {
    for (const c of cases) {
      expect(c.text, c.name).toBe(c.text.trim());
    }
  });
  it('messages have at most one bold headline', () => {
    for (const c of cases) {
      const bolds = c.text.match(/\*[^*\n]+\*/g) ?? [];
      expect(bolds.length, `${c.name}: ${c.text}`).toBeLessThanOrEqual(1);
    }
  });
  it('most messages carry no question mark; at most one anywhere', () => {
    for (const c of cases) expect((c.text.match(/\?/g) ?? []).length, c.name).toBeLessThanOrEqual(1);
  });
});
