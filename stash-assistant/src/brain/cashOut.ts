// Terra round 3 (20 Nov 2026, FINDINGS-ROUND3 S5, D#24, D#25, D#E3): cash they take out, and spends from it.
//   "took out 100 cash for the week"            -> kept (state.cashOut). A cash withdrawal counts as spending when it leaves the bank
//                                                  (engine/filters.ts: an ATM payment is everyday spending), so nothing is logged.
//   "spent 20 of the cash on lunch"              -> kept against it, never logged again (that would count the £20 twice).
//   "how much of the 100 cash is left after lunch" -> "£80 of your £100 cash left: £20 on lunch."
// With no withdrawal kept, "spent 20 of the cash on lunch" is an ordinary cash spend (the router logs it as "spent £20 on lunch").
// Pure readers; the router keeps the record. FAIL-SAFE (a user's sentence): only these shapes; anything else is null.
import type { IsoTime, Pence, UserState } from '../types';

/** A withdrawal is spent from for this long; after that a "from the cash" spend is an ordinary one. */
export const CASH_OUT_KEEP_MS = 14 * 24 * 60 * 60 * 1000;

const FIG = '£?(\\d{1,4}(?:\\.\\d{1,2})?)(?:\\s?(?:quid|pounds?))?';
const fig = (s: string): Pence => Math.round(Number(s) * 100) as Pence;

/** "took out 100 cash for the week", "got 50 cash out", "withdrew £100", "took 40 out at the cashpoint". */
export function readCashOut(t0: string): Pence | null {
  const t = t0.replace(/[.!]+$/, '').trim().replace(/^(?:(?:just|so|ok|i|also|and)\s+)+/, '');
  const m = t.match(new RegExp(`^(?:took|take|taken|got|get|drew|withdrew|withdrawn|pulled)\\s+(?:out\\s+)?${FIG}(?:\\s+(?:in\\s+)?cash)?(?:\\s+out)?(?:\\s+(?:from|at|out of)\\s+(?:the\\s+|an\\s+|a\\s+)?(?:atm|cash ?point|cash machine|hole in the wall|bank))?(?:\\s+(?:for|to last)\\s+(?:the\\s+|this\\s+)?(?:week|weekend|month|trip|holiday|day|night out))?(?:\\s+(?:today|this morning|just now))?$`));
  if (!m) return null;
  // (Only cash said as cash: "took out 100" alone could be anything; "withdrew"/"cashpoint" say it.)
  if (!/\bcash\b|\bwithdr|\batm\b|cash ?point|cash machine|hole in the wall/.test(t)) return null;
  const p = fig(m[1]);
  return p > 0 ? p : null;
}

/** "spent 20 of the cash on lunch", "20 of the cash went on lunch", "used £20 of the cash for lunch". */
export function readCashSpend(t0: string): { amountMinor: Pence; label?: string } | null {
  const t = t0.replace(/[.!]+$/, '').trim().replace(/^(?:(?:just|so|ok|i|also|and)\s+)+/, '');
  const of = '(?:of|from|out of)\\s+(?:the|my|that)\\s+(?:£?\\d{1,4}\\s+)?cash';
  const thing = "(?:\\s+(?:on|for|at)\\s+(?:a\\s+|an\\s+|some\\s+|the\\s+)?([a-z][a-z'&-]*(?:\\s+[a-z][a-z'&-]*){0,3}))?";
  const m = t.match(new RegExp(`^(?:spent|spend|used|paid|blew)\\s+${FIG}\\s+${of}${thing}$`))
    ?? t.match(new RegExp(`^${FIG}\\s+${of}\\s+(?:went|gone|has gone)${thing}$`));
  if (!m) return null;
  const p = fig(m[1]);
  return p > 0 ? { amountMinor: p, ...(m[2] ? { label: m[2] } : {}) } : null;
}

/** "how much of the 100 cash is left", "how much cash have i got left", "whats left of the cash". */
export function asksCashLeft(t0: string): boolean {
  const t = t0.replace(/[?.!]+$/, '').trim();
  return /^(?:so\s+)?(?:how much|what)(?:'?s|\s+is)?\s+(?:of\s+(?:the|my|that)\s+(?:£?\d{1,4}\s+)?cash|cash)\s+(?:is\s+|have i got\s+|do i have\s+|have i\s+)?(?:left|remaining|got left)(?:\s+(?:after|now|then).*)?$/.test(t)
    || /^(?:what'?s|whats|what is)\s+left\s+of\s+(?:the|my|that)\s+(?:£?\d{1,4}\s+)?cash(?:\s+(?:after|now).*)?$/.test(t);
}

/** The withdrawal still being spent from, or undefined. */
export function liveCashOut(state: UserState, now: Date): UserState['cashOut'] {
  const c = state.cashOut;
  if (!c) return undefined;
  const at = Date.parse(c.at);
  return Number.isFinite(at) && now.getTime() - at <= CASH_OUT_KEEP_MS ? c : undefined;
}

export function cashLeft(c: NonNullable<UserState['cashOut']>): Pence {
  return Math.max(0, c.amountMinor - c.spends.reduce((n, s) => n + s.amountMinor, 0)) as Pence;
}

export function keepCashOut(state: UserState, amountMinor: Pence, at: IsoTime): void {
  state.cashOut = { amountMinor, at, spends: [] };
}
