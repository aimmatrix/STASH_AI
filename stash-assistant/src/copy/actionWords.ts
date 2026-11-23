// Say it how you like (20 Nov 2026, brain/actionWords.ts): the one line Stash adds there. Written here, never by a model.

/** "send money to Jay" with no amount: the amount is asked for; the next message, just an amount, is the send. */
import { withCurrency } from '../money';
import { exampleAmount } from './format';

export const sendHowMuch = (name: string): string => `How much do you want to send ${name}?`;
/** Fast transfer (20 Nov 2026): "send £30" with no one named. */
export const sendWho = (amount: string): string => `Who do you want to send ${amount} to?`;

/** "set my weekly budget to £200": the weekly amount comes from their pay and bills; no figure can be set. */
export const BUDGET_FIXED = "Your weekly amount is worked out from your pay and bills, so I can't set it to a number.";
/** The same, when a budget by category cannot be offered: a savings goal is the one way to make the week smaller. */
export const budgetGoalLine = (): string => `To spend less each week, start a savings goal: it comes off your weekly amount. Say "save ${exampleAmount(30_000, 'goal')} by March".`;
// R8-5: kept for callers not yet moved to the function above; it is the pound form only (a naira user must get the function's).
export const BUDGET_GOAL = withCurrency('GBP', budgetGoalLine);

/** "add a payee", "save Jay's bank details": a person is saved the first time they are paid, never on their own. */
export const payeeAddLine = (): string => `I save someone the first time you pay them. Say who and how much, like "send ${exampleAmount(2_000, 'lunch')} to Jay", and I'll ask for their details.`;
// R8-5: kept for callers not yet moved to the function above; it is the pound form only (a naira user must get the function's).
export const PAYEE_ADD = withCurrency('GBP', payeeAddLine);
