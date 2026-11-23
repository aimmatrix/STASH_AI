// Words for splitting a bill in the chat (task 11.1). Every figure comes from the engine (src/engine/split.ts) and is shown to the
// penny (pageAmount: people type these amounts into a bank app, so "£33" for £33.33 would be wrong). One '?' at most per message;
// kind, plain words (copy/format.ts checkMessage holds both). Names are first names only, as the person typed them.
import type { CurrencyCode, IsoDay, Pence } from '../types';
import { formatDayShort } from '../clock';
import { pageAmount } from '../split/page';
import { SPLIT_MAX_MINOR, SPLIT_MAX_PEOPLE, splitsPerDay } from '../engine/split';
import { exampleAmount } from './format';

const amt = (p: Pence, currency: CurrencyCode): string => pageAmount(p, currency);
const cap = (s: string): string => (s ? s.charAt(0).toLocaleUpperCase('en-GB') + s.slice(1) : s);

/** "Jay", "Jay and Priya", "Jay, Priya and Sam". */
export function nameList(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** Things said without "the" ("for dinner", "for drinks"); anything else gets it ("for the gig", "for the taxi"). */
const NO_ARTICLE = /^(?:dinner|lunch|breakfast|brunch|supper|tea|drinks|food|coffee|coffees|takeaway|groceries|shopping|petrol|fuel|rent|bills)$/;
// A shop's own name ("Nandos", from the bank payment) takes no article: "for Nandos", not "for the Nandos".
const forLabel = (label?: string): string => (!label ? '' : NO_ARTICLE.test(label.toLowerCase()) || /^\p{Lu}/u.test(label) ? ` for ${label}` : ` for the ${label}`);

/** Every person owes the same (always so for an even split: the odd penny is the person's own). */
function sameShare(people: { owedMinor: Pence }[]): Pence | null {
  return people.length > 0 && people.every((p) => p.owedMinor === people[0].owedMinor) ? people[0].owedMinor : null;
}

/** The shares on one line: "£20 each for you, Jay and Priya" or "£3.33 each for Jay and Priya, and £3.34 for you". */
function sharesLine(d: { ownShareMinor: Pence; people: { name: string; owedMinor: Pence }[]; currency: CurrencyCode }): string {
  const each = sameShare(d.people);
  const names = d.people.map((p) => p.name);
  if (each !== null && each === d.ownShareMinor) return `${amt(each, d.currency)} each for ${nameList(['you', ...names])}`;
  if (each !== null && d.people.length > 1) return `${amt(each, d.currency)} each for ${nameList(names)}, and ${amt(d.ownShareMinor, d.currency)} for you`;
  const theirs = d.people.map((p) => `${amt(p.owedMinor, d.currency)} for ${p.name}`);
  return `${theirs.join(', ')}, and ${amt(d.ownShareMinor, d.currency)} for you`;
}

/** What the read-back's one question asks about a payment already in Stash. */
export type AskAbout = { kind: 'bank'; name: string } | { kind: 'cash'; label?: string };

/**
 * The read-back with its one question. A split of a spend: "Split £60 for dinner: £20 each for you, Jay and Priya. Shall I save it?".
 * Money owed: "Jay owes you £25 for the gig. Shall I save it?". With `ask`, the question is whether a payment already in Stash is
 * this bill ("Is this the £60 Dishoom payment already in your spending?").
 */
export function readBack(d: {
  label?: string; totalMinor: Pence; ownShareMinor: Pence; people: { name: string; owedMinor: Pence }[]; currency: CurrencyCode; owed?: boolean;
}, ask?: AskAbout): string {
  const question = !ask ? 'Shall I save it?'
    : ask.kind === 'bank' ? `Is this the ${amt(d.totalMinor, d.currency)} ${ask.name} payment already in your spending?`
      : `Is this the ${amt(d.totalMinor, d.currency)} you logged${ask.label ? ` for ${ask.label}` : ' earlier'}?`;
  if (d.owed) {
    const p = d.people[0];
    const of = d.totalMinor > p.owedMinor ? ` of the ${amt(d.totalMinor, d.currency)}` : '';
    return `${p.name} owes you ${amt(p.owedMinor, d.currency)}${of}${forLabel(d.label)}. ${question}`;
  }
  return `Split ${amt(d.totalMinor, d.currency)}${forLabel(d.label)}: ${sharesLine(d)}. ${question}`;
}

/** After the yes: "Split saved: Jay and Priya owe you £20 each. Forward the next message and its link to them." */
export function savedLine(d: { people: { name: string; owedMinor: Pence }[]; currency: CurrencyCode }): string {
  const each = sameShare(d.people);
  const names = nameList(d.people.map((p) => p.name));
  const owes = d.people.length === 1
    ? `${names} owes you ${amt(d.people[0].owedMinor, d.currency)}`
    : each !== null ? `${names} owe you ${amt(each, d.currency)} each`
      : `${d.people.map((p) => `${p.name} owes you ${amt(p.owedMinor, d.currency)}`).join(', ')}`;
  // (Polish run, rig D row 35: its parts on their own lines.)
  // (Live findings L6, 19 Nov 2026: on iMessage the message to forward shows as two bubbles, its words and its link: both are named.)
  return `Split saved: ${owes}.\n\nForward the next message and its link to ${d.people.length === 1 ? names : 'them'}.`;
}

/** The one message to forward: "Dinner, £20 each. Pay me here: <link>". No phone, no surname, no other split. */
export function forwardText(d: { label?: string; people: { owedMinor: Pence }[]; currency: CurrencyCode; link: string }): string {
  const each = sameShare(d.people);
  const amounts = each === null ? 'your share is on the page' : `${amt(each, d.currency)}${d.people.length > 1 ? ' each' : ''}`;
  return d.label ? `${cap(d.label)}, ${amounts}. Pay me here: ${d.link}` : `${cap(amounts)}. Pay me here: ${d.link}`;
}

/** PAYEE_HOOK default (task 11.2 replaces it with its one question): no confirmed payee details yet. */
export const PAYEE_NOT_YET = "The page doesn't show how to pay you yet.";

/** "No" to "Is this the £18 … payment already in your spending?": one more yes before a new spend is logged and the split saved. */
export function logInstead(d: { label?: string; totalMinor: Pence; currency: CurrencyCode }): string {
  return `OK, not that one. Add ${amt(d.totalMinor, d.currency)}${forLabel(d.label)} to your spending and save the split?`;
}

export function notSaved(owed = false): string {
  // "Jay owes me £20" is not a split: "I haven't split it" read oddly there (owner test, 16 Nov 2026).
  if (owed) return "OK, I haven't saved it.";
  return "OK, I haven't split it. Nothing's saved.";
}

/**
 * "I owe Jay £20": out of scope (owner question). With OWE_ENABLED people are read by brain/oweTurn.ts first, so what gets here is
 * owed to a company ("i owe klarna 120", Terra stress test T2#27): the line says the real reason, and that the payment still counts.
 */
export function iOwe(owe = false): string {
  if (owe) return `I can only note money you owe a person, like "I owe Jay ${exampleAmount(2_000, 'lunch')}", so I haven't saved that. When the payment leaves your bank, I'll count it.`;
  return "I only keep track of money people owe you, so I haven't saved that.";
}

export function whoWith(): string {
  return `Who is it with? Say it like "split ${exampleAmount(6_000, 'jacket')} dinner with Jay and Priya".`;
}

/** Asking who a split is with, saying what Stash already has: "Who's the £60 for dinner with? Just the names is fine, like "Jay and Priya"." */
export function askWho(totalMinor: Pence | undefined, currency: CurrencyCode, label?: string, ways?: number): string {
  // Terra round 2 (R3): with the number of ways known and an even split, the shares first ("£84 for dinner split 4 ways is £21 each, so the
  // other 3 owe you £63."), then who they are.
  if (totalMinor !== undefined && ways !== undefined && ways >= 2 && totalMinor % ways === 0) {
    const each = totalMinor / ways;
    return `${amt(totalMinor, currency)}${forLabel(label)} split ${ways} ways is ${amt(each, currency)} each, so the other ${ways - 1} owe you ${amt(each * (ways - 1), currency)}. Who are they? Just the names is fine, like "Jay and Priya".`;
  }
  const what = totalMinor !== undefined ? `the ${amt(totalMinor, currency)}${forLabel(label)}` : label ? `the ${label}` : 'it';
  return `Who are you splitting ${what} with? Just the names is fine, like "Jay and Priya".`;
}

/** "split £90 three ways" with fewer names than that: "You said 3 ways. Who else is it with, besides Jay?" */
export function askWhoElse(names: string[], ways: number): string {
  return `You said ${ways} ways. Who else is it with, besides ${nameList(names)}?`;
}

/** "three ways" but more names than that: who is it with, all of them. */
export function waysClash(ways: number, names: string[]): string {
  return `You said ${ways} ways, but that's ${names.length + 1} of you with ${nameList(names)}. Who's it with? Say all the names, like "Jay and Sam".`;
}

/** "split that with Jay" with no spend just logged: which one, by its amount. */
export type PayOption = { amountMinor: Pence; name?: string };
export function whichAmount(names: string[], options: PayOption[] = [], currency?: CurrencyCode): string {
  const named = currency ? options.filter((o) => o.name) : [];
  if (named.length >= 2) {
    const [a, b] = named.map((o) => `"${amt(o.amountMinor, currency!)}" for ${o.name}`);
    return `Which one do you want to split with ${nameList(names)}? Just say the amount, like ${a} or ${b}.`;
  }
  return `Which one do you want to split with ${nameList(names)}? Just say the amount, like "${exampleAmount(6_000, 'jacket')}".`;
}

/** Asking how much a split with these people was: "How much was it with Jay? Just the amount is fine, like "£60"." */
export function askAmount(names: string[], label?: string): string {
  return `How much was ${label ? `the ${label}` : 'it'}, to split with ${nameList(names)}? Just the amount is fine, like "${exampleAmount(6_000, 'jacket')}".`;
}

export function whichSpend(): string {
  return `Which one? Say it with the amount, like "split ${exampleAmount(6_000, 'jacket')} dinner with Jay".`;
}

export function alreadySplit(): string {
  return "That one's already split. Say \"who owes me\" to see it.";
}

export function tooManyToday(): string {
  return `That's ${splitsPerDay()} splits today, the most I save in a day. Try again tomorrow.`;
}

export function tooManyPeople(): string {
  return `I can split a bill between up to ${SPLIT_MAX_PEOPLE} people, you included.`;
}

export function tooBig(currency: CurrencyCode): string {
  return `I can only split bills up to ${amt(SPLIT_MAX_MINOR[currency], currency)}.`;
}

export function shareZero(): string {
  return "That's too small to split between that many people.";
}

export function shareOverTotal(i: { name: string; totalMinor: Pence; currency: CurrencyCode }): string {
  return `${i.name}'s share can't be more than the ${amt(i.totalMinor, i.currency)} it was.`;
}

export function sameName(): string {
  return "I can't save two people with the same name on one split. Use a different name for one of them.";
}

// ---- who owes me ----------------------------------------------------------------------------------------------------------------

export interface OwedRow { name: string; leftMinor: Pence; label?: string; claimed: boolean }
/** At most this many people are listed; the rest are counted. */
export const OWED_ROWS_SHOWN = 6;

/**
 * Live findings L3 (19 Nov 2026): six entries oldest first then "and 6 more" hid a split saved a minute ago. Now one line per person, in
 * the order `rows` gives (newest split first, splitTurn.ts owedRows): one split as before ("Jay £24 for dinner"); several as their total
 * ("Jay £43.20 across 4 splits"). Past six people, how many more people.
 */
export function whoOwes(rows: OwedRow[], currency: CurrencyCode): string {
  if (rows.length === 0) return 'Nobody owes you anything right now.';
  const people = new Map<string, OwedRow[]>();
  for (const r of rows) {
    const key = r.name.trim().toLowerCase();
    people.set(key, [...(people.get(key) ?? []), r]);
  }
  const lines = [...people.values()].map((rs) => {
    const total = rs.reduce((n, r) => n + r.leftMinor, 0);
    const claimed = rs.filter((r) => r.claimed).length;
    const says = claimed === 0 ? '' : claimed === rs.length ? ' (says paid)' : ` (says paid for ${claimed === 1 ? 'one' : claimed})`;
    return rs.length === 1 ? `${rs[0].name} ${amt(total, currency)}${forLabel(rs[0].label)}${says}` : `${rs[0].name} ${amt(total, currency)} across ${rs.length} splits${says}`;
  });
  const shown = lines.slice(0, OWED_ROWS_SHOWN);
  const left = lines.length - shown.length;
  const more = left > 0 ? `, and ${left} more ${left === 1 ? 'person' : 'people'}` : '';
  return `Owed to you: ${shown.join(', ')}${more}.`;
}

// ---- paid --------------------------------------------------------------------------------------------------------------------

export function paidAll(i: { name: string; amount: Pence; label?: string; everyone: boolean; currency: CurrencyCode }): string {
  return `Got it, ${i.name} has paid the ${amt(i.amount, i.currency)}${forLabel(i.label)}.${i.everyone ? ` That's everyone${forLabel(i.label)}.` : ''}`;
}

export function paidPart(i: { name: string; amount: Pence; left: Pence; label?: string; currency: CurrencyCode }): string {
  return `Got it, ${i.name} paid ${amt(i.amount, i.currency)}. ${amt(i.left, i.currency)} left${forLabel(i.label)}.`;
}

export function paidTooMuch(i: { name: string; left: Pence; label?: string; currency: CurrencyCode }): string {
  return `${i.name} only owes ${amt(i.left, i.currency)}${forLabel(i.label)}, so I haven't changed it.`;
}

export function paidWhich(i: { name: string; labels: string[] }): string {
  const what = i.labels.length ? `: ${nameList(i.labels)}` : '';
  return `${i.name} is on ${i.labels.length > 0 ? i.labels.length : 'more than one'} splits${what}. Say which, like "${i.name} paid me for ${i.labels[0] ?? 'dinner'}".`;
}

// ---- cancel ------------------------------------------------------------------------------------------------------------------

const splitName = (label?: string): string => (label ? `the ${label} split` : 'the split');

export function cancelled(label?: string): string {
  return `Cancelled ${splitName(label)}. Its page won't work any more, and the payment stays in your spending.`;
}

export function cancelNone(): string {
  return "There's no open split to cancel.";
}

export interface OpenSplitLine { label: string; totalMinor: Pence; currency: CurrencyCode; names: string[]; day: IsoDay }

/**
 * More than one open split fits. Labels told apart by name alone, as before. Live test (17 Nov): two "dinner" splits were listed as
 * "dinner and dinner" and nothing said could pick one: a label that repeats gets its amount and who it's with, and the example uses
 * the amount ("cancel the £30 dinner split").
 */
export function cancelWhich(splits: OpenSplitLine[]): string {
  const labels = splits.map((x) => x.label);
  const repeats = new Set(labels.filter((l, i) => labels.indexOf(l) !== i));
  const shown = splits.map((x) => {
    const name = x.label || 'one with no name';
    return repeats.has(x.label) ? `${name} (${amt(x.totalMinor, x.currency)} with ${nameList(x.names)})` : name;
  });
  const first = splits.find((x) => repeats.has(x.label)) ?? splits.find((x) => x.label);
  const example = first && repeats.has(first.label)
    ? `cancel the ${amt(first.totalMinor, first.currency)} ${first.label ? `${first.label} ` : ''}split`
    : `cancel the ${first?.label ?? 'dinner'} split`;
  return `You have ${splits.length} splits open: ${nameList(shown)}. Say which, like "${example}".`;
}

// ---- undo -----------------------------------------------------------------------------------------------------------------------

export function undoneSplitNew(i: { label?: string; spend?: { amount: Pence; label?: string; currency: CurrencyCode }; figure?: string }): string {
  const spend = i.spend ? ` and the ${amt(i.spend.amount, i.spend.currency)}${i.spend.label ? ` on ${i.spend.label}` : ''}` : '';
  return `Removed ${splitName(i.label)}${spend}.${i.figure ? ` ${i.figure}` : ''}`;
}

export function undonePaid(i: { name: string; left: Pence; label?: string; currency: CurrencyCode }): string {
  return `${i.name} owes ${amt(i.left, i.currency)}${forLabel(i.label)} again.`;
}

export function undoneCancel(label?: string): string {
  return `${cap(splitName(label))} is open again.`;
}

/** How a split change is named in "Do you mean...?" and matched by "undo the dinner split". */
export function splitChangeName(kind: 'split_new' | 'split_paid' | 'split_cancel', label: string, name?: string): { what: string; say: string; text: string } {
  const s = splitName(label || undefined);
  if (kind === 'split_new') return { what: s, say: `undo ${s}`, text: `${label} split` };
  const who = (name ?? '').toLowerCase();
  if (kind === 'split_paid') return { what: `${name}'s payment${forLabel(label || undefined)}`, say: `undo ${name}'s payment`, text: `${who} ${who}'s payment paid ${label}` };
  return { what: `cancelling ${s}`, say: `undo cancelling ${s}`, text: `${label} split cancel cancelling` };
}

// ---- run 10 task 26 (PHOTO_SPLIT_ENABLED=1): splitting from a photo -----------------------------------------------------------------

/**
 * A split of a receipt or a screenshot payment from a day Stash does not add spending to: saved as a split that stands alone, and the
 * read-back says so (no question of its own: the read-back's question stays the one question).
 */
export function notAddedDay(what: 'receipt' | 'payment', day: IsoDay): string {
  return `That ${what} is from ${formatDayShort(day)}, so I won't add it to your spending.`;
}

/** Several payments on a screenshot and nothing in the words picks one: "Which one do you want to split with Jay: Nando's £42 or Uber £12.40?" */
export function whichRow(names: string[], options: { amountMinor: Pence; label: string }[], currency: CurrencyCode): string {
  const named = options.slice(0, 2).map((o) => `${o.label} ${amt(o.amountMinor, currency)}`);
  return `Which one do you want to split with ${nameList(names)}: ${named.join(' or ')}?`;
}

/** Puts a plain line into a read-back before its closing question, so the question stays the last thing said. */
/** Terra round 6 (G4): a repayment plan said with an owe, on its read-back: how each part is taken off. Nothing is scheduled. */
export function repayPlanLine(each: string, unit: 'week' | 'month' | 'fortnight', example: string): string {
  return `Paying back ${each} a ${unit}: when some comes in, text "${example}" and I'll take it off.`;
}

export function beforeQuestion(text: string, line: string | undefined): string {
  if (!line) return text;
  const cut = text.lastIndexOf('. ');
  return cut < 0 ? `${line} ${text}` : `${text.slice(0, cut + 1)} ${line} ${text.slice(cut + 2)}`;
}

/**
 * Fix round 4 (M-3): a correction to the amount of a spend that is split. Nothing changes (the split would still say the old shares); the
 * line says how to change both.
 */
export function splitSpendFixed(i: { amount: Pence; label: string; names: string[]; currency: CurrencyCode }): string {
  const what = i.label ? `${i.label} split` : 'split';
  return `That ${pageAmount(i.amount, i.currency)} is split with ${nameList(i.names)}, so I've left it as it is. To change it, say "cancel the ${what}", then split the new amount.`;
}

/** Open items (19 Nov, MR2b F1 a): a new split asked while another split's read-back was open: the old one is not saved. */
export function splitReplaced(i: { amount: Pence; label?: string; currency: CurrencyCode }): string {
  return `I've let the ${amt(i.amount, i.currency)}${i.label ? ` ${i.label}` : ''} split go, so it isn't saved.`;
}

// Terra round 2 (R7): "was the nandos one added twice?" with the split read-back open: whether the bill is in their spending (the
// read-back is asked again under it).
export const splitInOnce = (total: string, of: string): string => `No, the ${total}${of} is in your spending once.`;
export const splitTwiceMaybe = (total: string, of: string): string => `It might be: I can see two payments of ${total}${of} around that day.`;
export const splitNotInYet = (total: string, of: string): string => `No, the ${total}${of} isn't in your spending yet. Saving the split adds it once.`;
export const splitNotIn = (total: string, of: string): string => `No, the ${total}${of} isn't in your spending at all, so it can't be in twice.`;

// Terra round 4 (H3): "Jay owes you £15 for the takeaway. Shall I save it?" and then…
/** "she's paid me back now": nothing left to save. */
export const OWE_REPAID_UNSAVED = "Nice, so nothing to save. I've left it.";
/** "how much does my sister owe me": the owe still being asked about. */
export function oweNotSavedYet(d: { label?: string; totalMinor: Pence; people: { name: string; owedMinor: Pence }[]; currency: CurrencyCode }): string {
  const p = d.people[0];
  return `${p.name} owes you ${amt(p.owedMinor, d.currency)}${forLabel(d.label)}, not saved yet. Reply yes to save it.`;
}

// Terra round 5 (F1): "Cousin owes you £50. Shall I save it?" then "he gave me 20 of it back": what is still owed, asked again.
export function owePartUnsaved(d: { label?: string; people: { name: string; owedMinor: Pence }[]; currency: CurrencyCode }, paid: Pence): string {
  const p = d.people[0];
  return `Got it, ${amt(paid, d.currency)} back, so ${p.name} owes you ${amt(p.owedMinor, d.currency)}${forLabel(d.label)}. Shall I save it?`;
}
