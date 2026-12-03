// The search box on the "Pick your bank" page (server/linkRoutes.ts pickBank, owner 3 Dec 2026: the full list is too long to scroll).
//
// Pure: it only ever filters the provider's own list, so whatever is typed can never pick a bank that is not on it.
// A bank matches when its name contains what was typed, ignoring case, spaces and punctuation ("nat west" finds NatWest, "m&s" finds
// M&S Bank), or when what was typed is the start of its initials (3+ letters: "rbs" finds The Royal Bank of Scotland).
// Best first: names that start with it, then the more popular banks, then A to Z.

/** The longest search kept (anything longer is cut, never an error). */
export const BANK_SEARCH_MAX = 60;

interface Bank { id: string; name: string; popularity?: number }

const squash = (s: string): string => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '');
const SMALL_WORDS = new Set(['the', 'of', 'and', 'plc', 'uk']);
const initials = (name: string, skipSmall: boolean): string =>
  name.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w && !(skipSmall && SMALL_WORDS.has(w))).map((w) => w[0]).join('');

export function matchBanks<B extends Bank>(list: readonly B[], typed: string): B[] {
  const q = squash(typed.slice(0, BANK_SEARCH_MAX));
  if (!q) return [];
  const scored: { b: B; starts: boolean }[] = [];
  for (const b of list) {
    const name = squash(b.name);
    const hit = name.includes(q) || (q.length >= 3 && (initials(b.name, false).startsWith(q) || initials(b.name, true).startsWith(q)));
    if (hit) scored.push({ b, starts: name.startsWith(q) });
  }
  return scored
    .sort((x, y) => Number(y.starts) - Number(x.starts) || (y.b.popularity ?? 0) - (x.b.popularity ?? 0) || x.b.name.localeCompare(y.b.name))
    .map((s) => s.b);
}
