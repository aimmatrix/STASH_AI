// Hardening C17: "split £60 dinner" with nobody named is never a £60 spend labelled "split dinner" (rig T2 SPLIT-3).
import type { Pence } from '../types';
import { formatExact } from '../money';

/** Splitting is on: who with, as a sentence that works. Nothing logged. */
export const splitWho = (amount: Pence, what: string): string =>
  `Who are you splitting the ${formatExact(amount)} with? Say "split ${formatExact(amount)} ${what} with Jay".`.replace(/  +/g, ' ');

/** Splitting is off: nothing logged, and how to log it if it was all theirs. */
export const splitOff = (amount: Pence, what: string): string =>
  `I can't split bills yet, so I haven't counted ${formatExact(amount)}. If it was all yours, say "spent ${formatExact(amount)}${what ? ` on ${what}` : ''}".`;

/** "Jay paid 10" with no split or IOU for Jay. Nothing logged; both ways to say it are given. */
export const whoPaid = (name: string, amount: Pence): string =>
  `Did ${name} pay you back ${formatExact(amount)}? Say "${name} paid me back ${formatExact(amount)}". If you spent it, say "spent ${formatExact(amount)} on…".`;
