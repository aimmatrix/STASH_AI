// Hardening A5 (LLM-1, LLM-5): fixed lines for texts open chat must not answer, and the fallback when the reply guard refuses a model
// reply for a link, a phone number, a claim that something was done, or content that is not about money. Written here, never by a model.
import { withCurrency } from '../money';
import { exampleAmount, exampleMoney } from './format';

/** Off money (a poem, a joke, a website) or a refused model reply: what Stash does, with one example. */
// (Polish run, rig A row 37: the money-only line plus one concrete thing to try.)
export const MONEY_ONLY = 'I only help with your money, spending, bills and goals. Try "what can I spend today?"';
/**
 * Terra round 4 (H1): a text about their money (or about what was just said) that no reader took and whose model reply was refused. Never
 * the money-only line: that told "that was for work tbh" and "nah delete the brother one" they had asked about something else.
 */
export const NOT_FOLLOWED = "Sorry, I didn't follow that one. Could you say it another way?";

/**
 * Terra round 7 (router.ts generalTurn): a general money question ("what happens if i miss a direct debit") the model could not answer
 * this time. Never their week's figures, a menu or the can't-advise line: they asked nothing about those.
 */
export const GENERAL_MISS = "Sorry, I couldn't put a clear answer together for that one just now. Could you ask me again in a minute?";

/** "can u pay jay the 20" with send money on: the words that start it. `amount` is formatted ('£20'). */
export const payVia = (name: string, amount?: string): string => {
  const a = amount ?? exampleMoney('lunch');
  return `To pay ${name}, say "send ${a} to ${name}".`;
};

/** The same with no name Stash could read. */
export const paySomeone = (amount?: string): string => `To pay someone, say "send ${amount ?? exampleMoney('lunch')} to" and their name.`;

/** Send money off: nothing can be paid from the chat. */
export const CANT_PAY = "I can't send money for you. Your bank's app can do it in a minute.";
/** "move 20 from chase to plaid": money between their own accounts (Gemini replies, 19 Nov 2026). */
export const CANT_MOVE_OWN = "I can't move money between your accounts. Your bank's app can do it in a minute.";

/**
 * Intent push (20 Nov 2026): money to one of their OWN accounts, named (typos included): what it is, what to do, and what they owe on a
 * card. `from`: another of their banks with an everyday account. `owed`: formatted ('£142.50').
 */
export function ownAccountPay(i: { bank: string; card: boolean; from?: string; owed?: string }): string {
  const app = i.from ? `your ${i.from} app` : "your bank's app";
  if (i.card) return `${i.bank} is your own card, so I can't pay it off from here yet. You can pay it from ${app} in a minute.${i.owed ? ` You owe ${i.owed} on it right now.` : ''}`;
  return `${i.bank} is one of your own accounts. I can't move money between your own accounts yet, but ${app} can do it in a minute.`;
}

/** "connect my other bank account for me" with multi-bank on, when the bank step did not read it. */
export const ADD_BANK = 'To add another bank, say "add a bank".';

/** "remind me to pay rent on friday": no feature sets that reminder. */
export const CANT_REMIND = 'I can\'t set reminders for that. Try "what bills are coming up?"';
/**
 * Terra stress test (20 Nov 2026, T2#28): with OWE_ENABLED the one reminder Stash can set is for money owed to a person, so the line
 * says that (the real reason) instead of claiming no reminders at all.
 */
export const cantRemindOweLine = (): string => `The only reminder I can set is for money you owe a friend: say "I owe Jay ${exampleAmount(2_000, 'lunch')}" and I'll find a good day to pay and remind you. For anything else, a reminder on your phone is the surest way.`;
// R8-5: kept for callers not yet moved to the function above; it is the pound form only (a naira user must get the function's).
export const CANT_REMIND_OWE = withCurrency('GBP', cantRemindOweLine);
