// Terra stress test (20 Nov 2026, FINDINGS.md section E): the words for questions about Stash itself (brain/aboutTurn.ts). Written here,
// never by a model. Every fact is one the code or the repo already holds: the price (billing/price.ts), the free week (copy/linking.ts
// TRIAL_DAYS), the company (STASH AI LTD, as web/waitlist.html says), the support address (support@stashai.co.uk), DELETE MY DATA
// (brain/stop.ts) and the age rule (PRIVACY_POLICY.md section 9: 13 and over, a parent or guardian's okay under 18).
// Short, plain, kind. No em dashes.

import { exampleAmount } from './format';

export const SUPPORT_EMAIL = 'support@stashai.co.uk';
/** PRIVACY_POLICY.md section 9: the minimum age to use Stash. */
export const MIN_AGE = 13;
/** PRIVACY_POLICY.md section 9: under this age a parent or guardian must agree. */
export const ADULT_AGE = 18;

export const aboutCopy = {
  freeTrial: (days: number, price: string) => `You get your first ${days} days free, no card needed. After that Stash is ${price}, and you can cancel any time.`,
  freeTrialEnds: (days: number, price: string, ends: string) => `You're on your ${days} days free, which end ${ends}. After that Stash is ${price}, and you can cancel any time.`,
  freeFounder: (until: string | null) => (until ? `You're on founder access, so Stash is free for you until ${until}.` : "You're on founder access, so Stash is free for you for now."),
  subscribed: (price: string) => `You're subscribed at ${price}. Text BILLING to change or cancel it.`,
  priceSoon: (days: number) => `You get your first ${days} days free. The price where you live isn't set yet, and I'll tell you before you're ever asked to pay.`,

  MADE_BY: `I'm Stash, made by STASH AI LTD, a small company in England. I'm an automated money assistant, not a person. To reach the team, email ${SUPPORT_EMAIL}.`,
  HUMAN: `You can reach the Stash team, real people, by emailing ${SUPPORT_EMAIL}. Tell them what's going on and they'll get back to you. If something isn't working, you can also text REPORT and I'll pass it straight to them.`,
  DELETE_ACCOUNT: "Text DELETE MY DATA and I'll delete your account and everything Stash holds about you. I'll ask you to confirm first, because it can't be undone.",

  ageOk: `Thanks for checking. Stash is for people aged ${MIN_AGE} and over, and if you're under ${ADULT_AGE} you need a parent or guardian's okay to use it. If they're happy, I'm here to help you keep track of your money.`,
  ageTooYoung: `Thanks for checking. Stash is for people aged ${MIN_AGE} and over, so it isn't for you just yet. If you've signed up, text DELETE MY DATA and I'll remove everything.`,
  ageRule: `Stash is for people aged ${MIN_AGE} and over. If you're under ${ADULT_AGE}, you need a parent or guardian's okay to use it.`,

  cancelSub: (name: string, where: string, amount: string | null) =>
    `I can't cancel subscriptions for you, as Stash can only read your bank. You can cancel ${name} ${where}.${amount ? ` That saves ${amount} each time.` : ''} Once it stops, I'll stop counting it.`,

  budgetLower: (budget: string, target: string, diff: string) =>
    `Your weekly amount is ${budget}, worked out from your money in and your bills, so I can't set it by hand. To keep to ${target}, put the other ${diff} a week towards a goal (try "save ${exampleAmount(20_000, 'goal')} for a rainy day by March") and I'll take it off each week.`,
  budgetHigher: (budget: string) =>
    `I can't raise your weekly amount: ${budget} is what's left after your bills and a small cushion, so spending more would eat into your bill money.`,
  BUDGET_NO_FIGURE: "I can't set your weekly amount by hand: I work it out from your money in and your bills, so it stays true. To spend less than it, start a goal for the difference and I'll take it off each week.",
} as const;
