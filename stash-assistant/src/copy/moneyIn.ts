// Terra round 3 (20 Nov 2026, FINDINGS-ROUND3 S5 income): what Stash says to money coming in, by where it came from. One stance, said the
// same way everywhere: money in is never spending; the weekly amount is worked out from the income the person's BANK shows, so pay that
// lands in the bank is counted with the rest of their income, and cash in hand or a gift is extra on top (it never changes the weekly
// amount by itself). "how much have I made" answers from the bank too (dataAnswers), so the two agree.
import type { Pence } from '../types';
import { formatExact } from '../money';

const lead = (amount: Pence): string => `That's money coming in, not spending, so I haven't counted ${formatExact(amount)}.`;
/** Pay for work that goes to the bank ("got paid 1.5k for the bathroom job"). */
export const workPaid = (amount: Pence): string => `${lead(amount)} When it lands in your bank, I'll count it with the rest of your income.`;
/** Cash in hand for work ("another 250ish cash from a boiler fix"). */
export const cashPaid = (amount: Pence): string => `${lead(amount)} Your weekly amount comes from the income in your bank, so cash in hand is extra on top.`;
/** A gift ("my nan gave me 100 for my birthday"). */
export const giftIn = (amount: Pence, birthday: boolean): string =>
  `${lead(amount)} Your weekly amount stays the same, so it's extra on top.${birthday ? ' Happy birthday! 🎂' : ''}`;
/** "does that change anything" straight after one of those lines. */
export const changesNothing = (amount: Pence | undefined, bank: boolean): string => (bank
  ? `Not straight away. Your weekly amount comes from your income over the last few months, so ${amount ? `the ${formatExact(amount)}` : 'it'} is counted with the rest once it lands in your bank.`
  : `No, your weekly amount stays the same: it comes from the income in your bank. ${amount ? `The ${formatExact(amount)}` : 'It'} is extra on top, so you have that much more than I'm showing.`);
