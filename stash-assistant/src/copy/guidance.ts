// Terra stress test (20 Nov 2026, FINDINGS.md section E): general money guidance, written here and chosen by rules (brain/guidanceTurn.ts),
// never by a model. Plain facts and habits that are true for anyone, with the person's own figures where they help. Nothing here names a
// product to buy, a lender, a card or an investment (that stays the can't-advise line, copy/replies.ts cantAdvise). No em dashes.
import { STEPCHANGE_PHONE } from './crisis';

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
  overdraft: (left: string | null) => [
    "Here's what works for most people.",
    left ? `Keep spending inside your weekly amount (${left} left this week) so it stops growing, then pay a set amount back each payday, even a small one.` : 'Keep your spending inside your weekly amount so it stops growing, then pay a set amount back each payday, even a small one.',
    `Ask your bank about a cheaper way to pay it off, as many will help if you ask. If it feels too big, StepChange is free on ${STEPCHANGE_PHONE}.`,
  ].join(' '),

  // Making money last until a date.
  makeLast: (weekly: string | null, left: string | null, weeks: number | null, when: string | null, runway: boolean) => [
    weekly ? `Your weekly amount (${weekly}) already spreads your money in across the weeks, so keeping each week to it is how it lasts.` : 'The simplest way to make it last is to split what you have by the weeks to go and keep each week to that.',
    weeks && when ? `That's about ${weeks} ${weeks === 1 ? 'week' : 'weeks'} until ${when}${left ? `, and you've got ${left} left this week` : ''}.` : left ? `You've got ${left} left this week.` : '',
    runway ? 'Tell me what you have now, like "I\'ve got £600 until 10 January", and I\'ll give you a daily figure that gets you there.' : '',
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
} as const;
