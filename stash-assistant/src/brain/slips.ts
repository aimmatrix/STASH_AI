// Slips of the keyboard (owner, 3 Dec 2026: "have it be smart enough to understand mistakes"). Two tools, both pure:
//
//  1. fixSlips: a misspelt MONEY word in a question is read as the word ("can i aford a jacket", "show my trasnactions", "whats my
//     balence", "how much did i spend in novmber"). Only a word that is one slip away from exactly one word of VOCAB (a letter
//     missing, doubled, wrong or two swapped; two slips for a long word), is not itself a real word (REAL_WORDS: every English word that
//     is one slip from a VOCAB word), and is not one of the person's own words (their people, shops, banks, goals: `own`). A name is
//     never "corrected" here; a text that starts an action (send, pay, remove...) is left exactly as typed, and one that holds a figure
//     only when it is plainly a question ("can i aford a 20 quid tshirt"), so nothing that moves money, logs a spend or changes
//     anything is ever rewritten.
//  2. nearName: a typed name beside the names in the person's own records ("juniad" is Junaid, "tesko" is Tesco), used only where
//     the words are already known to be a name (a question about one person, brain/openChat.ts personPaymentsReply).
//
// FAIL-SAFE: when in doubt the word is left as typed, and the text goes on exactly as before this file existed.
import { REAL_WORDS } from '../fixtures/realWords';

/** Edits between two words, swaps of neighbours counted as one (Damerau-Levenshtein), stopping early past `max`. */
export function slipsBetween(a: string, b: string, max = 2): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const rows: number[][] = [];
  for (let i = 0; i <= a.length; i++) {
    rows.push([i]);
    for (let j = 1; j <= b.length; j++) {
      if (i === 0) { rows[0]!.push(j); continue; }
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(rows[i - 1]![j]! + 1, rows[i]![j - 1]! + 1, rows[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, rows[i - 2]![j - 2]! + 1);
      rows[i]!.push(v);
    }
    if (i > 0 && Math.min(...rows[i]!) > max) return max + 1;
  }
  return rows[a.length]![b.length]!;
}

/** How many slips a typed word of this length may hold: none under 5 letters, one from 5, two from 9. */
const slipsAllowed = (len: number): number => (len >= 9 ? 2 : len >= 5 ? 1 : 0);

/**
 * The money words a slip is read as. Each is a word some answer's rules look for; none is a name. (Short words, "week", "paid", are
 * left out on purpose: one slip from a four-letter word is too often another real word.)
 */
const VOCAB = [
  'balance', 'balances', 'account', 'accounts', 'afford', 'spend', 'spent', 'spending', 'transaction', 'transactions', 'payment', 'payments',
  'month', 'months', 'monthly', 'weekly', 'today', 'yesterday', 'tomorrow', 'budget', 'income', 'salary', 'savings', 'subscription',
  'subscriptions', 'groceries', 'transport', 'shopping', 'entertainment', 'pending', 'transfer', 'transfers', 'received', 'biggest',
  'latest', 'recent', 'total', 'money', 'january', 'february', 'march', 'april', 'august', 'september', 'october', 'november', 'december',
  'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday', 'statement', 'overview', 'summary', 'purchases',
  'between', 'through', 'since', 'altogether', 'everything', 'where', 'which', 'bills', 'direct', 'debit', 'debits', 'payday', 'history',
];
const VOCAB_SET = new Set(VOCAB);

/** Text-speak that is no word of its own and is only ever one word (too short for the slip rule above). */
const SHORTHAND: Record<string, string> = {
  wat: 'what', wats: "what's", wht: 'what', whts: "what's", hw: 'how', hav: 'have', mnth: 'month', mnths: 'months', wek: 'week', spnd: 'spend', spnt: 'spent',
  mony: 'money', tday: 'today', yday: 'yesterday', tmrw: 'tomorrow', tmr: 'tomorrow', wen: 'when', wher: 'where', acct: 'account', accts: 'accounts',
  bal: 'balance', txns: 'transactions', trans: 'transactions',
};
const SHORTHAND_RE = new RegExp(`\\b(?:${Object.keys(SHORTHAND).join('|')})\\b`, 'gi');

export const ACTION_START = /^(?:(?:please|pls|plz|can you|could you|will you|i want to|i need to|i'd like to|id like to|let'?s)\s+)*(?:send|pay|transfer|move|give|request|charge|ask|split|remove|delete|forget|stop|start|cancel|unlink|disconnect|rename|call|save|add|set|change|remember|log|link|connect)\b/i;

/** A text that plainly asks: a figure in one of these is part of the question, never a spend being logged. */
const ASKS = /^(?:(?:hey|hi|ok|okay|so|and|but|please|pls)[,\s]+)*(?:can|could|how|what|whats|what's|wats|wat|where|when|which|who|whos|did|do|does|have|has|is|are|am|will|would|should|show|list|any)\b|\?\s*$/i;

/**
 * The text with each slipped money word read as the word. `own`: the person's own words (lower case), never changed and never a
 * reason to change another. The text comes back untouched when it starts an action, holds a figure without asking anything, or nothing is a slip.
 */
export function fixSlips(text: string, own: ReadonlySet<string> = new Set()): string {
  const raw = String(text ?? '');
  if (!raw || raw.length > 300 || ACTION_START.test(raw.trim()) || (/\d/.test(raw) && !ASKS.test(raw.trim()))) return raw;
  return raw.replace(SHORTHAND_RE, (word) => SHORTHAND[word.toLowerCase()] ?? word).replace(/[A-Za-z]{5,}/g, (word) => {
    const w = word.toLowerCase();
    if (VOCAB_SET.has(w) || REAL_WORDS.has(w) || own.has(w)) return word;
    const max = slipsAllowed(w.length);
    let best: string | null = null;
    let bestN = max + 1;
    let tie = false;
    for (const v of VOCAB) {
      // (The first letter is almost never the slip, and holding to it keeps "honey" away from "money".)
      if (v[0] !== w[0] && !(v[0] === w[1] && v[1] === w[0])) continue;
      const n = slipsBetween(w, v, max);
      if (n < bestN) { best = v; bestN = n; tie = false; } else if (n === bestN && n <= max && v !== best) tie = true;
    }
    return best && bestN <= max && !tie ? best : word;
  });
}

/**
 * The names (each as its lower-case words) a typed name is nearest to: every typed word of three letters or more must be the start of
 * one of the name's words or within its slips of one. Exact and start matches win over slips: with any, only those come back.
 */
export function nearNames<T>(typed: readonly string[], names: readonly { words: string[]; value: T }[]): T[] {
  const exact = (w: string, q: string) => (w.length >= 3 ? q.startsWith(w) : q === w);
  const near = (w: string, q: string) => exact(w, q) || (slipsAllowed(w.length) > 0 && slipsBetween(w, q, slipsAllowed(w.length)) <= slipsAllowed(w.length));
  const hits = names.filter((n) => typed.every((w) => n.words.some((q) => exact(w, q))));
  if (hits.length > 0) return hits.map((n) => n.value);
  return names.filter((n) => typed.every((w) => n.words.some((q) => near(w, q)))).map((n) => n.value);
}

/**
 * The person's own words (lower case, five letters or more): every word in their payments, goals, banks and profile. fixSlips leaves
 * each exactly as typed, so a shop or a person whose name sits one slip from a money word ("Monzy", "Totel") is never rewritten.
 */
export function ownWords(parts: readonly unknown[]): Set<string> {
  const out = new Set<string>();
  const walk = (v: unknown, depth: number): void => {
    if (typeof v === 'string') { for (const w of v.toLowerCase().match(/[a-z]{5,}/g) ?? []) out.add(w); return; }
    if (!v || typeof v !== 'object' || depth > 4) return;
    for (const x of Array.isArray(v) ? v : Object.values(v as Record<string, unknown>)) walk(x, depth + 1);
  };
  for (const p of parts) walk(p, 0);
  return out;
}

/**
 * The one word of `words` this typed word is a slip from ("tesko" beside the person's own shops is "tesco"), or null: the same first
 * letter, within the slips its length allows, and no other word as near.
 */
export function nearWord(typed: string, words: Iterable<string>): string | null {
  const w = typed.toLowerCase();
  const max = slipsAllowed(w.length);
  if (max === 0) return null;
  let best: string | null = null;
  let bestN = max + 1;
  let tie = false;
  for (const v of words) {
    if (v === w) return v;
    if (v[0] !== w[0]) continue;
    const n = slipsBetween(w, v, max);
    if (n < bestN) { best = v; bestN = n; tie = false; } else if (n === bestN && n <= max && v !== best) tie = true;
  }
  return best && bestN <= max && !tie ? best : null;
}
