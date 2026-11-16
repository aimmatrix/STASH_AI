// Is this payment's text one of the user's OWN accounts or their own name? Shared by the TrueLayer and Mono adapters.
// A move between a person's own accounts is neither spending nor income, so it is told apart at the door.

const words = (s: string): string[] => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

/**
 * True when `text` names one of `ownNames` as a whole phrase: an account's display name ('Easy Access Saver', 'AMEX GOLD').
 * With `anyOrder` (a person's own name, which banks write in either order) the words may come in any order, so 'OLAMIDE SAMUEL'
 * is 'Samuel Olamide'; one word alone never counts as a name.
 */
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
 */
const SAYS_OWN = /\b(?:own\s+acc(?:ount|t)?|to\s+(?:my)?self)\b/i;
const TOP_UP = /\btop[\s-]?ups?\b/i;
const OWN_APPS = /\b(?:monzo|revolut|starling|chase|wise|kroo|chip|plum|moneybox|curve|zopa|monese|atom)\b/i;
export function saysOwnMove(text: string): boolean {
  return SAYS_OWN.test(text) || (TOP_UP.test(text) && OWN_APPS.test(text));
}
