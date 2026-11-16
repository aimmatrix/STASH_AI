// "What's my balance?" in the chat (BALANCE_ENABLED=1 only, features.ts balanceOn). Rules and stored figures only, no model: the answer
// lists each linked account's balance as the bank last gave it (bank/balances.ts), cards as owed, and adds up the current accounts.
// The router asks this after an open flow has had its go and before the rules, so a waiting question still gets its answer first.
//
// FAIL-SAFE (a user's sentence): only a QUESTION about the balance is taken. Anything with a figure in it ("my balance is £300", "I've
// got £20 in my account") is a statement of money they have and goes where it always went (brain/rules.ts BALANCE_BEFORE, a not-spend);
// "how much have I got left" / "how much can I spend" stay the week's and today's figures (they are about the budget, not the bank).
// Unset: balanceTurn returns null before reading anything, so a bare "balance" is the week's status as before.
import type { UserState } from '../types';
import { balanceOn } from '../features';
import { balancesOf } from '../bank/balances';
import { formatDayShort, localParts } from '../clock';
import { timeZoneFor } from '../bank/countries';
import * as copy from '../copy/balance';

/** Older than this, the answer says when the figures were read. */
export const BALANCE_STALE_MS = 60 * 60 * 1000;

const BUDGET_WORDS = /\b(?:left|spend|spent|spending|remaining|spare|budget|allowance|afford|today|tonight|week|month|save|saved|saving|owe)\b/;
const BANK_WORDS = /\b(?:balances?|account|accounts|bank|banks|current account)\b/;

/** Is this text a question about their bank balance? Pure; exported for tests. */
export function isBalanceQuestion(raw: string): boolean {
  const t = raw.toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ').replace(/[.!?\s]+$/g, '').trim();
  if (!t || t.length > 80) return false;
  if (/\d/.test(t)) return false; // a figure: a statement of money they have, never this question
  if (/^(?:my |bank |account |current |the )?balances?$/.test(t) || /^(?:my )?(?:bank|account) balances?$/.test(t)) return true;
  if (/\bbalances?\b/.test(t)) {
    return /^(?:what|whats|what's|how|show|check|tell|give|can|could|do|is|any|and|so|ok|okay|hey|hi|please|stash)\b/.test(t) || /\?\s*$/.test(raw.trim());
  }
  // No "balance" word: only the plain "how much is in my account" / "how much money do I have" shapes, never a budget question.
  if (BUDGET_WORDS.test(t)) return false;
  if (/^how much(?: money)? (?:is|have i got|do i have|i have|is there|have i)(?: got)? (?:in|on) (?:my|the|all my)? ?(?:accounts?|bank|banks|current account)\b/.test(t)) return true;
  if (/^how much money (?:do i have|have i got|i have|i got)(?: in total| altogether| overall)?$/.test(t)) return true;
  if (/^how much (?:is|have i got|do i have) in (?:my|the) (?:account|bank)$/.test(t)) return true;
  return BANK_WORDS.test(t) && /^what'?s in my (?:account|bank|accounts|banks)$/.test(t);
}

/** "9:14am Fri 14 Nov" in their time zone. */
function shortWhen(at: Date, tz: string): string {
  const p = localParts(at, tz);
  const h12 = p.hour % 12 === 0 ? 12 : p.hour % 12;
  const day = `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
  return `${h12}:${String(p.minute).padStart(2, '0')}${p.hour < 12 ? 'am' : 'pm'} ${formatDayShort(day)}`;
}

/** The reply, or null when the switch is off or the text is not a balance question. Reads only; nothing is written. */
export function balanceTurn(state: UserState, raw: string, o: { now: Date }): string | null {
  if (!balanceOn() || !isBalanceQuestion(raw)) return null;
  const b = balancesOf(state);
  if (!b.linked) return copy.balanceNoBank();
  if (b.rows.length === 0) return copy.balanceNotYet();
  const own = state.profile.currency ?? 'GBP';
  const at = b.oldestAt ? new Date(b.oldestAt) : null;
  const stale = at && o.now.getTime() - at.getTime() > BALANCE_STALE_MS ? shortWhen(at, timeZoneFor(state.profile)) : undefined;
  return copy.balances(
    b.rows.map((r) => ({ bank: r.bank, account: r.account, balance: r.balance, own: r.currency === own, currency: r.currency, card: r.card })),
    { ...(stale ? { asOf: stale } : {}), missing: b.missing },
  );
}
