// Security run S6.3: a scam warning. SCAM_GUARD_ENABLED=1 only: unset, scamLineFor returns null before reading anything.
//
// When a person's message matches one of SCAM_PATTERNS (well-known scam shapes, as whole phrases, by rules only), ONE warning line
// (copy/security.ts SCAM_LINE) is added to Stash's normal reply to that message: it does not replace the reply and is never a message of
// its own (brain/router.ts say() adds it to the first message of the turn that it fits on; none fits -> it is not said). At most
// SCAM_LINE_PER_DAY a day per person (their own local day).
//
// FAIL-SAFE: unsure means say nothing extra. A false alarm about someone's ordinary message is worse than silence here, so each
// pattern needs the scam's own shape (someone TOLD or ASKED them to move money, buy gift cards, give a code, pay a release fee), not
// just a word ("safe account", "gift card", "code" alone never match). Accepted limits (both ways) are listed in test/scamGuard.spec.ts.
import type { UserState } from '../types';
import { timeZoneFor } from '../bank/countries';
import { toLocalIsoDay } from '../clock';
import { normaliseText } from './rules';
import * as copy from '../copy/security';

type Env = Record<string, string | undefined>;

/** SCAM_GUARD_ENABLED: on only when exactly '1'. */
export function scamGuardOn(env: Env = process.env): boolean {
  return env.SCAM_GUARD_ENABLED === '1';
}

/** The most warning lines one person gets in their own local day. */
export const SCAM_LINE_PER_DAY = 1;

/** Up to `n` words in between (normaliseText has removed punctuation, so a gap is counted in words). */
const gap = (n: number) => String.raw`(?:\S+ ){0,${n}}`;
const TOLD = String.raw`(?:told|asked|asking|asks|want|wants|wanted|said|says|instructed|advised|telling|tells)`;
const MOVE = String.raw`(?:move|moving|moved|transfer|transferring|transferred|send|sending|sent|shift|shifting)`;
const MONEY = String.raw`(?:money|savings|funds|cash|balance|everything)`;
const SAFE_ACC = String.raw`(?:safe|secure|safety|holding|protected) account`;
const WHO_OFFICIAL = String.raw`(?:police|hmrc|tax office|taxman|tax man|court|bailiffs?|national crime agency|nca|fraud team|fraud department|scotland yard|met police)`;

/**
 * The patterns, each a whole phrase with the scam's own shape. One named list: owner question C1 covers it with the line's wording.
 *   safe_account   "move my money to a safe account", "they told me to transfer my savings to a secure account" (a move TO it)
 *   bank_move      "my bank told me to move my money", "the fraud team asked me to transfer my savings"
 *   gift_cards     "they asked me to buy gift cards", "he wants me to pay in itunes cards"
 *   code           "someone asked for my code", "they asked me for the code I got", "the bank wants my one time code"
 *   release_fee    "I have to pay a fee to release my parcel", "pay a release fee"
 *   official_pay   "the police called and I need to pay", "HMRC rang and said I owe tax and must pay today"
 */
export const SCAM_PATTERNS: Record<string, RegExp> = {
  safe_account: new RegExp(String.raw`\b${MOVE} ${gap(4)}(?:to|into) (?:a |the |my |another |their |this |our )?(?:new )?${SAFE_ACC}\b`),
  bank_move: new RegExp(String.raw`\b(?:my |the |our )?(?:bank|banks|bank's fraud team|${WHO_OFFICIAL})\b ${gap(2)}${TOLD} ${gap(1)}(?:me|us) (?:to )?${gap(2)}${MOVE} ${gap(3)}${MONEY}\b`),
  gift_cards: new RegExp(String.raw`\b${TOLD} (?:me|us) (?:to )?(?:buy|get|pay (?:in|with|using)|send|purchase) ${gap(3)}(?:gift ?cards?|itunes (?:gift )?cards?|apple (?:gift )?cards?|google play (?:gift )?cards?|steam (?:gift )?cards?|amazon (?:gift )?(?:cards?|vouchers?))\b`),
  code: new RegExp(String.raw`\b(?:(?:asked|asking|asks|told)(?: me)? (?:for |to give (?:them |him |her )?|to read out |to send (?:them |him |her )?)|(?:wants|wanted)(?: me to give (?:them |him |her )?)? )(?:my |the |a )(?:one[ -]time |verification |sms |text |login |banking |bank |6[ -]digit |six[ -]digit )?(?:code|passcode|otp)\b`),
  release_fee: new RegExp(String.raw`\bpay (?:a |the |an )?(?:\S+ )?fee (?:to|so they can|before they) (?:release|unlock|unfreeze|free up|get back)\b|\b(?:pay|paying) (?:a |the )?release fee\b`),
  official_pay: new RegExp(String.raw`\b${WHO_OFFICIAL} (?:just |have |has )?(?:called|rang|phoned|texted|messaged|emailed|contacted|been in touch)\b ${gap(8)}(?:pay|payment|owe|send money|transfer)\b`),
};

/** The pattern a whole message matches, or null. */
export function scamPatternOf(raw: string): string | null {
  const t = normaliseText(String(raw ?? ''));
  if (!t) return null;
  for (const [name, re] of Object.entries(SCAM_PATTERNS)) if (re.test(t)) return name;
  return null;
}

/**
 * The line to add to this turn's reply, or null (switch off, no pattern, or the day's line has gone). Reads only: the router calls
 * noteScamLine once the line was really added to a message.
 */
export function scamLineFor(state: UserState, raw: string, now: Date, env: Env = process.env): string | null {
  if (!scamGuardOn(env) || !raw) return null;
  if (!scamPatternOf(raw)) return null;
  const day = toLocalIsoDay(now, timeZoneFor(state.profile));
  const seen = state.flags.scamLine;
  if (seen && seen.day === day && seen.count >= SCAM_LINE_PER_DAY) return null;
  return copy.SCAM_LINE;
}

/** The line went (it was added to a message): counted for the person's local day. Mutates `state` (the turn saves it). */
export function noteScamLine(state: UserState, now: Date): void {
  const day = toLocalIsoDay(now, timeZoneFor(state.profile));
  const seen = state.flags.scamLine;
  state.flags.scamLine = { day, count: seen && seen.day === day ? seen.count + 1 : 1 };
}
