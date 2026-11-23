// Terra round 3 (20 Nov 2026, FINDINGS-ROUND3 S5 work costs): what Stash says about costs of their work (a van, parts, tools). A work cost
// is left out of their everyday spending when they say so, one at a time: Stash cannot tell work from everyday spending on its own.
import { formatExact, formatMoney, withCurrency } from '../money';
import { exampleMinor } from './format';
import type { Pence } from '../types';

/** "is screwfix a work cost or does it count": their call, and the words that mark one. */
export const workCostHow = (label?: string): string =>
  `Your call. If it was for work, say "the ${label ?? 'diesel'} was for work" and I'll leave it out of your spending. If not, it counts.`;
/** "dont count work stuff in my budget": no standing rule (it cannot be told apart), so how to say it each time. */
export const workKeptOutLine = (): string => {
  const minor = exampleMinor(7_000, 'jacket');
  return `Happy to. I can't tell work costs apart on my own, so say it as you go: "diesel ${minor / 100} for work" when you log one, or "the ${formatMoney(minor)} diesel was for work" for one that's already in. I'll leave those out of your spending.`;
};
// R8-5: kept for callers not yet moved to the function above; it is the pound form only (a naira user must get the function's).
export const WORK_KEPT_OUT = withCurrency('GBP', workKeptOutLine);
/** A spend said with "for work": left out of their week, and asked whether to count it anyway (the claim-back question's twin). */
export const workCostAsk = (amount: Pence, label?: string): string =>
  `That's a work cost, so I've left ${formatExact(amount)}${label ? ` on ${label}` : ''} out of your week. Want it counted anyway? Reply yes or no.`;
