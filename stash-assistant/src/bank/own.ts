// Is this payment's text one of the user's OWN accounts or their own name? Shared by the TrueLayer and Mono adapters.
// A move between a person's own accounts is neither spending nor income, so it is told apart at the door.
import { lookupMerchant } from '../fixtures/merchants';
import { namesInstitution } from '../engine/moves';
import { isCompanyName, looksLikePerson } from '../engine/normalise';

const words = (s: string): string[] => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

/**
 * True when `text` names one of `ownNames` as a whole phrase: an account's display name ('Easy Access Saver', 'AMEX GOLD').
 * With `anyOrder` (a person's own name, which banks write in either order) the words may come in any order, so 'OLAMIDE SAMUEL'
 * is 'Samuel Olamide'; one word alone never counts as a name.
 */
/**
 * Bugbot on #284 (high): the names in `ownNames` that `text` holds as WHOLE words ("Monzo" in "MONZOFLEX" or inside another word is no
 * match), for a move between two linked banks. Pure.
 */
export function wholeNamesIn(text: string, ownNames: readonly string[]): string[] {
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return ownNames.filter((n) => {
    const name = n.trim();
    return name.length > 3 && new RegExp(`(?<![\\p{L}\\p{N}])${esc(name).replace(/\s+/g, '\\s+')}(?![\\p{L}\\p{N}])`, 'iu').test(text);
  });
}

/** `name` (lower case) stands in `lower` as whole words: no letter or digit right before or after it. */
function wholePhraseIn(lower: string, name: string): boolean {
  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  return new RegExp(`(?<![\\p{L}\\p{N}])${esc}(?![\\p{L}\\p{N}])`, 'u').test(lower);
}

/**
 * New-user review (3 Dec 2026): who a transfer was with ("To Muhammad Usman", the party a provider's wording names) is one of the
 * person's own accounts. As namesOwn, except that an account name found only INSIDE a longer word of a person's name is no match: an
 * account nicknamed "Ammad" made every transfer to a "Muhammad ..." or "Mohammad ..." a move to their own account, so money sent to
 * other people was hidden from the week and from "who did I send money to". A product name inside one word ("Saver" in "EASYSAVER")
 * still matches, as before. FAIL-SAFE as bank/banks.ts: unsure, it stays a transfer that is counted, never hidden.
 */
export function partyNamesOwn(party: string, ownNames: readonly string[]): boolean {
  const lower = party.toLowerCase();
  const person = looksLikePerson({ description: party });
  return isHolder(party, ownNames) || ownNames.some((n) => {
    const name = n.trim().toLowerCase();
    return name.length > 3 && lower.includes(name) && (!person || wholePhraseIn(lower, name));
  });
}

const ACCOUNT_WORDS = /\b(?:account|current|saver|savings?|card|pot|joint|bills?|business|personal|isa|reserve|wallet|everyday|club|plus|premier|select|rewards?|easy|instant|flex|student|graduate|basic|cash|bonus|limited|ltd)\b/i;
/**
 * A name that reads like a person's own: two to six plain words and none of an account's own words. Some banks name an account after
 * its holder when it has no nickname (Monzo through Fena gives the full legal name, "Muhammad Tukur Musa Usman", live test 2 Dec 2026).
 */
export function holderNamed(name: string | null | undefined): boolean {
  const n = String(name ?? '').trim();
  return /^[A-Za-z][A-Za-z'.-]*(?:\s+[A-Za-z][A-Za-z'.-]*){1,5}$/.test(n) && !ACCOUNT_WORDS.test(n);
}

const TITLES = new Set(['mr', 'mrs', 'ms', 'miss', 'mx', 'dr']);
/**
 * A name's words, each with a letter typed twice or more read as one: a payee they saved as "Muhammmad Usman" is "Muhammad Usman"
 * (live check, 3 Dec 2026: three transfers to their own account, under a payee name with a slip in it, were counted as sent to a
 * person). Only a repeated letter is forgiven: any other difference ("Mohammed", "Daniela") may be someone else, and stays counted.
 */
const nameWords = (s: string): string[] => s.toLowerCase().split(/[^\p{L}']+/u).filter((w) => w && !TITLES.has(w)).map((w) => w.replace(/(\p{L})\1+/gu, '$1'));

/**
 * Own-name follow-up (3 Dec 2026, the owner's Chase and Monzo): who a transfer was with is the person THEMSELVES, by their own name as
 * a bank gives it. Monzo names the account "Muhammad Tukur Musa Usman"; a transfer to their other account reads "To Muhammad Usman",
 * which holds no account's name whole, so it was counted as money sent to a person (and, before the new-user review, hidden only by
 * the accident of the nickname "Ammad" sitting inside "Muhammad"). A party is the holder when it is two or more whole words, every one
 * a word of the holder's name, with the holder's first and last name among them (any order: banks write either). FAIL-SAFE: an
 * initial ("M Usman"), a name with a word of its own ("Abba Usman") or a first name alone is someone else: counted, never hidden.
 */
export function isHolder(party: string, names: readonly string[]): boolean {
  if (/\d/.test(party)) return false;
  const said = nameWords(party);
  if (said.length < 2 || said.some((w) => w.length < 2)) return false;
  return names.some((n) => {
    if (!holderNamed(n)) return false;
    const own = nameWords(n);
    return own.length >= 2 && own.every((w) => w.length >= 2) && said.every((w) => own.includes(w)) && said.includes(own[0]!) && said.includes(own[own.length - 1]!);
  });
}

export function namesOwn(text: string, ownNames: readonly string[], anyOrder = false): boolean {
  if (ownNames.length === 0) return false;
  const lower = text.toLowerCase();
  const have = new Set(words(text));
  return ownNames.some((n) => {
    const name = n.trim().toLowerCase();
    if (name.length > 3 && lower.includes(name)) return true;
    if (!anyOrder) return false;
    const parts = words(name).filter((w) => w.length >= 2);
    return parts.length >= 2 && parts.every((w) => have.has(w));
  });
}

/**
 * A payment whose own words say the money went to the person's OWN account somewhere Stash can't see (16 Nov 2026, Terra: a £40
 * "MONZO TOPUP OWN ACCOUNT" was counted as spending and the model called it "sent to someone"). Two shapes only:
 *   - the bank says so: "OWN ACCOUNT", "TO SELF", "TO MYSELF", "OWN ACC";
 *   - a top-up of a bank or e-money app the person holds: "TOPUP"/"TOP UP"/"TOP-UP" with Monzo, Revolut, Starling, Chase, Wise,
 *     Kroo, Chip, Plum, Moneybox, Curve, Zopa, Monese or Atom ("MONZO TOPUP", "Top up Revolut").
 * A mobile or card top-up ("EE TOPUP", "OYSTER TOP UP", "STEAM TOP UP") names no bank, so it stays spending. FAIL-SAFE direction: a
 * miss leaves a payment counted as spending, as before.
 *
 * Run 10 task 27.5 (owner question 6): the first shape is NOT read as own when the payee is someone else: a person's name before the
 * words ("J SMITH OWN ACCOUNT", "JAMIE SMITH TO SELF"), a shop or a company ("TESCO OWN ACCOUNT", "ACME LTD OWN ACCOUNT"), or a payee
 * the provider names (Plaid's merchant / payee / counterparty, `payee`) that is one of those. A bank's own name before the words
 * ("HALIFAX OWN ACCOUNT", "MONZO TOPUP OWN ACCOUNT") is where their own account is, so it stays own. FAIL-SAFE: an excluded payment is
 * read by the usual rules (a transfer is counted and, unless it plainly pays someone, asked about: engine/moves.ts
 * UNMATCHED_TRANSFER_RULE), never hidden.
 */
const SAYS_OWN = /\b(?:own\s+acc(?:ount|t)?|to\s+(?:my)?self)\b/i;
const TOP_UP = /\btop[\s-]?ups?\b/i;
const OWN_APPS = /\b(?:monzo|revolut|starling|chase|wise|kroo|chip|plum|moneybox|curve|zopa|monese|atom)\b/i;

/**
 * UK_OWN_WORDS_ARE_OWN (run 10 task 27.5, owner question 6; default true = 16 Nov fix ab922740): a UK payment out whose own words say
 * it went to the person's own account (saysOwnMove) is read as their own money moving at the door: not spending, not asked about.
 * false: such payments are read by the usual rules instead, so a plain transfer is asked about ("Was the £40 to MONZO TOPUP OWN
 * ACCOUNT your own account, or spending?") and counted meanwhile (engine/moves.ts UNMATCHED_TRANSFER_RULE). Read by the TrueLayer
 * mapper, which the Plaid mapper shares; the Mono adapter has its own SELF_WORDS and is not changed by it.
 */
export const UK_OWN_WORDS_ARE_OWN = false; // owner, 16 Nov 2026: always ask by default (brain/ownWordsTurn.ts lets a person opt in)

/** Bank wording around a payee's name that says nothing about who was paid ("FASTER PAYMENT TO", "ONLINE TRANSFER"). */
const BANK_WORDING = new Set(['TO', 'FROM', 'FASTER', 'PAYMENT', 'PAYMENTS', 'FP', 'FPO', 'TRANSFER', 'TRANSFERS', 'TRF', 'TFR', 'ONLINE', 'MOBILE',
  'INTERNET', 'BANK', 'BANKING', 'APP', 'WEB', 'BILL', 'STANDING', 'ORDER', 'SO', 'REF', 'OUTWARD', 'OUTGOING', 'SENT', 'BACS', 'CHAPS', 'CHANNEL']);

/** Is this payee name someone other than the person: a person's name, a shop (the merchant library) or a company? A bank never is. */
export function someoneElse(name: string): boolean {
  if (namesInstitution(name)) return false; // 'TESCO BANK', 'HALIFAX': where their own account may be
  const rest = name.toUpperCase().replace(/[^A-Z0-9&.'\s-]+/g, ' ').split(/\s+/)
    .filter((w) => w && !BANK_WORDING.has(w) && !/^[\d-]+$/.test(w)).join(' ').trim();
  if (!rest || namesInstitution(rest) || OWN_APPS.test(rest)) return false;
  const shop = lookupMerchant(rest);
  return looksLikePerson({ description: rest }) || (!!shop && shop.kind !== 'savings') || isCompanyName(rest);
}

export function saysOwnMove(text: string, payee?: string, on: boolean = UK_OWN_WORDS_ARE_OWN): boolean {
  if (!on) return false;
  const all = payee ? `${text} ${payee}` : text;
  if (TOP_UP.test(all) && OWN_APPS.test(all)) return true;
  const at = SAYS_OWN.exec(all);
  if (!at) return false;
  // 27.5: who the words come after in the bank's text, and the payee the provider names, must not be someone else.
  const before = at.index < text.length ? text.slice(0, at.index) : text;
  return !someoneElse(before) && !(payee && someoneElse(payee));
}
