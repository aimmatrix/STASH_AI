// Terra stress test (20 Nov 2026, FINDINGS.md section E): general money guidance, written here and chosen by rules (brain/guidanceTurn.ts),
// never by a model. Plain facts and habits that are true for anyone, with the person's own figures where they help. Nothing here names a
// product to buy, a lender, a card or an investment (that stays the can't-advise line, copy/replies.ts cantAdvise). No em dashes.
import { STEPCHANGE_PHONE } from './crisis';
import { exampleAmount, exampleMoney, money } from './format';

/**
 * R8-17 (23 Nov 2026): the UK tax year the ISA limits below are for, said with them so they never read as timeless. Update each April
 * (with the limits, from gov.uk) when a new tax year starts.
 */
export const UK_TAX_YEAR = '2026/27';

export const guidanceCopy = {
  // Simple sums ("whats 15% of 84").
  percentOf: (pct: string, of: string, result: string) => `${pct}% of ${of} is ${result}.`,
  percentOff: (pct: string, of: string, result: string, saved: string) => `${pct}% off ${of} is ${result}, so you save ${saved}.`,
  tip: (pct: string, of: string, tip: string, total: string) => `A ${pct}% tip on ${of} is ${tip}, so ${total} in all.`,
  sum: (a: string, op: string, b: string, result: string) => `${a} ${op} ${b} is ${result}.`,

  // Credit cards, in general.
  CREDIT_CARD: "I can't pick a card for you, but here's how they work. A credit card is borrowing: clear it in full every month and it costs nothing and can build your credit score, but anything left over is charged interest, often over 20% a year.",
  creditCardFit: (left: string) => `If you get one, only put on it what already fits your week (${left} left this week).`,
  CREDIT_CARD_FIT_PLAIN: 'If you get one, only put on it what already fits your week.',

  // Buy now, pay later.
  bnpl: (name: string) => `${name} splits a buy into smaller payments. It's usually interest-free if every payment goes out on time, but a missed one can mean fees and can show on your credit file.`,
  bnplStillSpending: (part: string, whole: string) => `It's still spending: three payments of ${part} is ${whole} out of your next few weeks, so only use it for something that fits your week anyway.`,

  // Getting out of an overdraft.
  // R8-6: StepChange is a UK charity; anyone else is pointed at free debt help where they live. `uk` from brain/guidanceTurn.ts ukPerson.
  overdraft: (left: string | null, uk = true) => [
    "Here's what works for most people.",
    left ? `Keep spending inside your weekly amount (${left} left this week) so it stops growing, then pay a set amount back each payday, even a small one.` : 'Keep your spending inside your weekly amount so it stops growing, then pay a set amount back each payday, even a small one.',
    uk
      ? `Ask your bank about a cheaper way to pay it off, as many will help if you ask. If it feels too big, StepChange is free on ${STEPCHANGE_PHONE}.`
      : 'Ask your bank about a cheaper way to pay it off, as many will help if you ask. If it feels too big, a free debt advice service where you live can help.',
  ].join(' '),

  // Using an overdraft (Terra round 6, G1): how it costs, for anyone; never "you should".
  overdraftUse: (left: string | null) => [
    "Using an overdraft is borrowing. Most banks charge interest for every day you're in it, often around 35 to 40% a year, so a few days now and then costs a little, but living in it costs a lot.",
    left ? `Keeping each week inside your weekly amount (${left} left this week) stops it growing.` : 'Keeping each week inside your weekly amount stops it growing.',
  ].join(' '),

  // Making money last until a date.
  makeLast: (weekly: string | null, left: string | null, weeks: number | null, when: string | null, runway: boolean) => [
    weekly ? `Your weekly amount (${weekly}) already spreads your money in across the weeks, so keeping each week to it is how it lasts.` : 'The simplest way to make it last is to split what you have by the weeks to go and keep each week to that.',
    weeks && when ? `That's about ${weeks} ${weeks === 1 ? 'week' : 'weeks'} until ${when}${left ? `, and you've got ${left} left this week` : ''}.` : left ? `You've got ${left} left this week.` : '',
    runway ? `Tell me what you have now, like "I've got ${exampleAmount(60_000, 'weekly')} until 10 January", and I'll give you a daily figure that gets you there.` : '',
  ].filter(Boolean).join(' '),

  // Cutting a habit ("i keep spending on uber eats how do i stop").
  habit: (thing: string, spent: string | null) => [
    spent ? `${thing} has been ${spent} so far this month.` : '',
    'What helps most people: delete the app or log out for a couple of weeks, keep one order a week as a planned treat, and have something quick in for tired nights.',
    "Whatever you don't spend stays in your week.",
  ].filter(Boolean).join(' '),
  HABIT_GENERIC: "What helps most people: make it a bit harder (delete the app or remove your saved card), keep one a week as a planned treat, and swap in something cheaper for the rest. Whatever you don't spend stays in your week.",

  // Making money.
  MAKE_MONEY: "Quick, safe ways people make extra: sell things you don't use (Vinted, eBay or Facebook Marketplace), pick up extra shifts, or do one-off jobs like pet sitting, tutoring or deliveries. Steer clear of anything that asks you to pay first or promises fast money, and betting, as that's how people lose more.",

  // "should i get them or nah".
  decide: (left: string | null) => left
    ? `That's your call, but here's a simple test: if it fits in what's left after your bills (${left} this week) and you'd still want it in a month, it's a fair buy. Tell me the price and I'll show you what it leaves.`
    : "That's your call, but here's a simple test: if it fits in what's left after your bills and you'd still want it in a month, it's a fair buy. Tell me the price and I'll show you what it leaves.",

  // "my parents give me 200 a month, does that count".
  allowanceCounted: (weekly: string, from: string) => `Yes. I already count about ${weekly} a week from ${from} in your weekly amount.`,
  ALLOWANCE_NOT_SEEN: "Only money that lands in your bank can count. I can't see that coming in yet, so it isn't in your weekly amount. Once it shows up in your bank, I'll ask you about it and count it from then.",

  // "explain like im 5" right after an answer: the same thing, simply.
  eli5Budget: (income: string, bills: string, cushion: string, goals: string | null, budget: string) =>
    `Think of it like a jar. Each week about ${income} goes in. ${bills} comes straight out for bills${goals ? `, ${goals} goes to your goals` : ''}, and ${cushion} stays at the bottom just in case. The ${budget} left is yours to spend that week.`,
  ELI5_BUDGET_PLAIN: 'Think of it like a jar. Your money goes in each week, your bills come out first, a little stays at the bottom just in case, and what is left is yours to spend that week.',
  ELI5_OVERDRAFT: 'An overdraft is your bank letting you spend more than you have. It is borrowing, and the bank charges you a little for every day you stay in it, until you pay it back.',
  ELI5_CREDIT_CARD: 'A credit card is the bank paying for things now, and you paying the bank back later. Pay it all back each month and it costs nothing; leave some and they charge you extra.',
  ELI5_BNPL: 'Buy now, pay later lets you have something now and pay for it in a few smaller bits. Miss a bit and it can cost you extra.',
  ELI5_INTEREST: 'Interest is the price of borrowing money, or the reward for saving it.',
  ELI5_CREDIT_SCORE: 'A credit score is like a school report on how you pay money back. Paying on time makes it better.',
  ELI5_SAVINGS: 'Saving is putting a bit away now so future you has it when you need it.',
  ELI5_FALLBACK: "Sure. Tell me which bit didn't make sense and I'll put it simply.",

  // Terra round 3 (S1, S2): "whats an isa", "what's interest", "what does apr mean": plain definitions, true for anyone, no product named.
  DEFINE_ISA: `An ISA is a savings or investing account you pay no tax on: no tax on the interest or the growth. In the ${UK_TAX_YEAR} tax year you can put in up to £20,000 across all your ISAs. A cash ISA is plain savings; a stocks and shares ISA is investing, so it can go down as well as up.`,
  DEFINE_LISA: `A Lifetime ISA is for a first home or for later life. You open it between 18 and 39, put in up to £4,000 a year (the ${UK_TAX_YEAR} limit), and the government adds 25% on top. Taking money out for anything else usually costs a 25% charge.`,
  // R8-5: the example sums in the person's own currency (a getter, read inside the turn). On a pound account, word for word as before.
  get DEFINE_INTEREST() { return `Interest is the price of borrowing money, or what you earn for saving it. Borrow ${money(10_000)} at 20% a year and it costs about ${money(2_000)} a year on top; save ${money(10_000)} at 4% and you earn about ${money(400)}.`; },
  DEFINE_COMPOUND: "Compound interest is interest on your interest: each time interest is added, the next lot is worked out on the bigger total. It helps savings grow, and it makes debt you don't pay off grow faster.",
  get DEFINE_APR() { return `APR is the yearly cost of borrowing, with the interest and most fees in. The lower it is, the cheaper the borrowing: at 25% APR, every ${money(10_000)} left unpaid for a year costs about ${money(2_500)}.`; },
  get DEFINE_AER() { return `AER is the yearly interest a savings account pays, counting interest on interest. ${money(100_000)} at 4% AER earns about ${money(4_000)} over a year.`; },
  DEFINE_OVERDRAFT: "An overdraft lets you spend more than is in your account, down to a set limit. It's borrowing, and most banks charge interest for every day you're in it, often around 35 to 40% a year.",
  DEFINE_CREDIT_SCORE: "A credit score is how lenders judge the way you handle borrowing. Paying on time, staying under your limits and being on the electoral roll help it; missed payments hurt it. You can check yours free with the credit reference agencies.",
  DEFINE_DIRECT_DEBIT: "A direct debit lets a company take a payment from your account when it's due, and the amount can change. If one goes wrong, the Direct Debit Guarantee gets your money back, and you can cancel one in your banking app.",
  DEFINE_STANDING_ORDER: "A standing order is a fixed amount you tell your bank to send on a set day, like rent to a landlord. Only you can change or stop it.",
  DEFINE_INFLATION: "Inflation is prices going up over time, so the same money buys a bit less each year.",
  DEFINE_NI: "National Insurance is a tax on what you earn from work, on top of Income Tax. It builds your right to the State Pension and some benefits.",
  // Terra round 4 (H6): two terms people mix up, side by side ("what's the difference between a debit and credit card").
  DEFINE_DEBIT_CARD: "A debit card spends your own money straight from your current account, so you can only spend what's there (or your overdraft).",
  DEFINE_DEBIT_VS_CREDIT: "A debit card spends your own money, straight from your current account. A credit card spends the bank's money: you pay it back later, and if you don't clear the whole bill each month you pay interest on what's left.",
  DEFINE_DD_VS_SO: "A direct debit lets a company take what it's owed from your account, and the amount can change. A standing order is a fixed amount you tell your bank to send on a set day, and only you can change it.",
  DEFINE_APR_VS_AER: "APR is what borrowing costs you in a year, with the interest and most fees in. AER is what savings earn you in a year, counting interest on interest. Low APR is good for borrowing; high AER is good for saving.",
  DEFINE_ISA_VS_LISA: `Any ISA lets your savings grow with no tax on them, up to £20,000 in the ${UK_TAX_YEAR} tax year. A Lifetime ISA is a kind of ISA for a first home or later life: up to £4,000 a year with 25% added by the government, but a charge if you take it out for anything else.`,
  DEFINE_PENSION: "A pension is money put away for when you stop working. A workplace pension takes a bit from your pay, your employer adds some, and you get tax relief on what goes in.",

  // Terra round 3 (S1): "should i put it in savings or spend it".
  saveOrSpend: (left: string | null) => left
    ? `That's your call, but a simple rule: keep what your week needs (${left} left this week), then put some of the rest by, even a little, so it's there when something comes up. Want a goal for it? Say "save ${exampleAmount(10_000, 'weekly')} for a rainy day".`
    : `That's your call, but a simple rule: keep what your week needs, then put some of the rest by, even a little, so it's there when something comes up. Want a goal for it? Say "save ${exampleAmount(10_000, 'weekly')} for a rainy day".`,

  // Terra round 3 (S1): "how much should i put aside for tax" (self-employed).
  TAX_SET_ASIDE: "A simple rule many self-employed people use: put aside about 25 to 30% of your profit (what you make after work costs) for Income Tax and National Insurance. HMRC's online calculator gives a closer figure. Want it kept as a goal? Say \"save £1,200 for tax by January\".",
  /** R8-6: the same rule for someone outside the UK: no UK tax names, and the example goal in their own currency. */
  taxSetAsideAbroad: () => `A simple rule many self-employed people use: put aside about 25 to 30% of your profit (what you make after work costs) for tax. Your tax authority's website has a calculator. Want it kept as a goal? Say "save ${exampleMoney('goal')} for tax by January".`,
};

/**
 * R8-6 (23 Nov 2026): the definitions that are UK facts (an ISA, National Insurance, the Direct Debit Guarantee, the electoral roll), as
 * said to someone who lives outside the UK: what the thing is, named as the UK's, with no UK limit or UK-only pointer. brain/guidanceTurn.ts
 * uses one of these in place of its UK line when the person is not in the UK.
 */
export const guidanceAbroad: Partial<Record<keyof typeof guidanceCopy, string>> = {
  DEFINE_ISA: 'An ISA is a UK savings or investing account you pay no UK tax on. A cash ISA is plain savings; a stocks and shares ISA is investing, so it can go down as well as up.',
  DEFINE_LISA: 'A Lifetime ISA is a UK account for a first home or for later life, with a bonus from the UK government on top. Taking money out for anything else usually costs a charge.',
  DEFINE_ISA_VS_LISA: 'Both are UK accounts. Any ISA lets your savings grow with no UK tax on them. A Lifetime ISA is a kind of ISA for a first home or later life, with a bonus from the UK government, but a charge if you take it out for anything else.',
  DEFINE_NI: 'National Insurance is a UK tax on what you earn from work, on top of Income Tax. It builds your right to the UK State Pension and some benefits.',
  DEFINE_DIRECT_DEBIT: "A direct debit lets a company take a payment from your account when it's due, and the amount can change. If one looks wrong, ask your bank, and you can usually cancel one in your banking app.",
  DEFINE_CREDIT_SCORE: 'A credit score is how lenders judge the way you handle borrowing. Paying on time and staying under your limits help it; missed payments hurt it. You can usually check yours for free.',
};
