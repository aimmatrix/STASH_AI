// Hardening C1 (MON-1, MON-13, MON-14; live 8.3 and rig T5): ways people write money that the rules read wrong or not at all, rewritten
// to the plain form the rules already read, before any reading. "4 quid 50" was logged as £4, "£12 50" as £12, "3 pound fifty" as £3
// with the label "fifty snack"; "50p", "a fiver" and "for 3.5" were not read at all.
//
// Only whole, unambiguous shapes are rewritten; anything else is left exactly as typed. The text Stash stores is the person's own (this
// runs on the router's working copy only).

const UNITS: Record<string, string> = { fifty: '50', twenty: '20', thirty: '30', forty: '40', sixty: '60', seventy: '70', eighty: '80', ninety: '90', ten: '10', 'twenty five': '25', 'seventy five': '75', 'ninety nine': '99' };
const PENCE_WORD = Object.keys(UNITS).sort((a, b) => b.length - a.length).join('|');
const pad = (p: string): string => (p.length === 1 ? `${p}0` : p);
/** A private-use character standing for a 9 of "99p Stores" while the money rules run (never typed by a person). */
const HIDDEN_NINE = '\uE009';

/** The text with money rewritten to "£4.50" form, for a pound or naira account; unchanged when there is nothing to rewrite. */
export function moneyWords(raw: string, sign = '£'): string {
  // (Review fix 8, XR7 findings 8, 10: the shop's name "99p Store(s)" is never money, in any rule below: "£2 99p stores" is £2 at 99p
  // Stores, never £2.99. Its digits are hidden while the rules run and put back after. Only that name: "50p store bag", "99 pence store",
  // "99p storage fee", "99p store credit" are money, as before review fix 7.)
  // (Review fix 9, XR8 N3: a text that already holds the stand-in character is left alone, so nothing a person typed is turned into a 9.)
  const src = String(raw ?? '');
  const hide = !src.includes(HIDDEN_NINE);
  let t = hide ? src.replace(/\b99\s?p(?=\s+stores?\b(?!\s+credit\b))/gi, (m) => m.replace(/9/g, HIDDEN_NINE)) : src;
  // "4 quid 50", "12 pounds 50", "£12 50", "£4 and 50p", "4 pounds and 50 pence"
  t = t.replace(/(?<![\d.,])(?:£\s?)?(\d{1,6})\s?(?:quid|pounds?|£)\s+(?:and\s+)?(\d{1,2})(?:\s?(?:p|pence))?\b(?!\s*(?:%|pounds?|quid|percent|times|x\b|days?|weeks?|months?|years?|people|of\b))/gi,
    (_m, a: string, p: string) => `${sign}${a}.${pad(p)}`);
  t = t.replace(/£\s?(\d{1,6})\s+(?:and\s+)?(\d{2})(?:\s?(?:p|pence))?\b(?![\d.,]|\s*(?:%|pounds?|quid|percent|times|x\b|days?|weeks?|months?|years?|people|of\b))/gi,
    (_m, a: string, p: string) => `${sign}${a}.${p}`);
  t = t.replace(/£\s?(\d{1,6})\s+and\s+(\d{1,2})\s?(?:p|pence)\b/gi, (_m, a: string, p: string) => `${sign}${a}.${pad(p)}`);
  // "3 pound fifty", "£4 fifty"
  t = t.replace(new RegExp(`(?<![\\d.,])(?:£\\s?)?(\\d{1,6})\\s?(?:quid|pounds?|£)?\\s+(?:and\\s+)?(${PENCE_WORD})\\b(?!\\s*(?:pounds?|quid|people|times|days?|weeks?))`, 'gi'),
    (m, a: string, w: string) => (/£|quid|pound/i.test(m) ? `${sign}${a}.${UNITS[w.toLowerCase()]}` : m));
  // "50p", "99 pence" on their own (review fix 7, F: never "99p Stores", a shop's name: hidden above)
  t = t.replace(/(?<![\d.,£])(\d{1,2})\s?(?:p|pence)\b/gi, (_m, p: string) => `${sign}0.${p.padStart(2, '0')}`);
  // "a fiver", "a tenner", "two fivers"
  t = t.replace(/\b(?:a|one)\s+fiver\b/gi, `${sign}5`).replace(/\b(?:a|one)\s+tenner\b/gi, `${sign}10`).replace(/\bfiver\b/gi, `${sign}5`).replace(/\btenner\b/gi, `${sign}10`);
  // "for 3.5", "cost 3.5": one decimal is tenths of a pound
  t = t.replace(/\b(for|cost|costs|was|at|paid|spent)\s+(\d{1,6})\.(\d)\b(?![\d%])/gi, (_m, w: string, a: string, d: string) => `${w} ${sign}${a}.${d}0`);
  // "spent 1,200": a grouped figure straight after a spend word is money in the account's currency
  t = t.replace(/\b(spent|paid|cost|costs)\s+(\d{1,3}(?:,\d{3})+)(?![\d.,])/gi, (_m, w: string, a: string) => `${w} ${sign}${a}`);
  return hide ? t.replace(new RegExp(HIDDEN_NINE, 'g'), '9') : t;
}

/** Hardening C1 (live 8.3 "spent €20 on lunch"): an amount in a currency Stash does not keep (euros, and the like). The typed text, or null. */
export function otherCurrency(raw: string): string | null {
  const m = /(?:€|eur\s?)\s?\d[\d,]*(?:\.\d{1,2})?|\d[\d,]*(?:\.\d{1,2})?\s?(?:€|euros?|eur\b)/i.exec(String(raw ?? ''));
  return m ? m[0].trim() : null;
}

/** "spent -£5" on lunch", "£-5", "minus £5": a negative amount (never logged; the router says so). */
export function negativeAmount(raw: string): boolean {
  return /(?:^|[\s(])[-−–]\s?[£₦$€]?\s?\d|[£₦$€]\s?[-−–]\s?\d|\bminus\s+[£₦$€]?\d/i.test(String(raw ?? ''));
}
