// Terra round 3 (S5): cash taken out and spent from (brain/cashOut.ts).
import { formatExact } from '../money';
import type { Pence } from '../types';

export const cashTaken = (amount: Pence): string =>
  `Thanks. I haven't counted ${formatExact(amount)} as spending: cash counts when it leaves your bank, so what you buy with it is counted already. Tell me what you spend from it, like "spent £20 of the cash on lunch", and I'll keep track of what's left.`;
export const cashSpent = (amount: Pence, from: Pence, left: Pence, label?: string): string =>
  `Noted, ${formatExact(amount)}${label ? ` on ${label}` : ''} from your ${formatExact(from)} cash. That cash is counted already, so I haven't added it again. ${formatExact(left)} of it left.`;
export const cashSpentTooMuch = (amount: Pence, from: Pence): string =>
  `That's more than the ${formatExact(from)} cash you took out, so I haven't noted it. If you spent ${formatExact(amount)} in all, say "spent ${formatExact(amount)} on…".`;
export const cashLeftLine = (left: Pence, from: Pence, spends: { amountMinor: Pence; label?: string }[]): string => {
  const said = spends.map((s) => `${formatExact(s.amountMinor)}${s.label ? ` on ${s.label}` : ''}`);
  return `${formatExact(left)} of your ${formatExact(from)} cash left${said.length ? `: ${said.join(', ')}` : ''}.`;
};
export const NO_CASH_KEPT = 'I don\'t know of any cash you took out lately. Tell me when you do, like "took out £100 cash", and I\'ll keep track of what\'s left.';
