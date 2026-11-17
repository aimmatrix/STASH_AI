// Run 9 task 23.1 (LARGE_PAYMENT_ENABLED=1 only): the words of the big payment note and of its three chat settings. Pure functions:
// every figure comes in already worked out by the engine (brain/largePaymentTurn.ts); this file only writes it with the house format.
import type { Pence } from '../types';
import { money, moneyLeft } from './format';

/**
 * The note, two short sentences: "£240 went to Currys today. That leaves you £31 for today." With more payments over the person's amount
 * in the same sync, the first sentence carries them: "£240 went to Currys today, and 2 more payments over £100. That leaves ...".
 * No merchant name left after cleaning: "£240 went out today." `left` is the engine's today figure ("what can I spend today").
 */
export function largePaymentNote(i: { amount: Pence; merchant: string; when: 'today' | 'yesterday'; more: number; over: Pence; left: Pence }): string {
  const where = i.merchant ? ` went to ${i.merchant}` : ' went out';
  const more = i.more > 0 ? `, and ${i.more} more payment${i.more === 1 ? '' : 's'} over ${money(i.over)}` : '';
  return `${money(i.amount)}${where} ${i.when}${more}. That leaves you ${moneyLeft(i.left)} for today.`;
}

/** "tell me about payments over £250". */
export function largePaymentSet(over: Pence): string {
  return `Done. I'll tell you about payments over ${money(over)}.`;
}

/** "stop telling me about big payments". */
export function largePaymentOff(): string {
  return "Done. I won't tell you about big payments any more.";
}

/** "tell me about big payments again". */
export function largePaymentOn(over: Pence): string {
  return `Done. I'll tell you about payments over ${money(over)} again.`;
}

/** "tell me about payments over" with an amount Stash could not read for sure: nothing is saved. */
export function largePaymentUnclear(example: Pence): string {
  return `I didn't change anything. Tell me the amount, like "tell me about payments over ${money(example)}".`;
}
