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
