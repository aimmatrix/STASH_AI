// Words for "did they pay?" (task 11.4). Every figure comes from the split or the bank credit (engine/splitMatch.ts), to the penny
// (pageAmount, as copy/split.ts). One '?' at most per message and kind, plain words (copy/format.ts checkMessage holds both). Names are
// first names as the person typed them; the payer is shown as the person's own bank shows it ('J OKAFOR').
import type { CurrencyCode, Pence } from '../types';
import { pageAmount } from '../split/page';
import { forwardText } from './split';
import { aliasLearned, heldFit, isCheckAsk, type SplitAsk } from '../engine/splitMatch';

const amt = (p: Pence, currency: CurrencyCode): string => pageAmount(p, currency);
const NO_ARTICLE = /^(?:dinner|lunch|breakfast|brunch|supper|tea|drinks|food|coffee|coffees|takeaway|groceries|shopping|petrol|fuel|rent|bills)$/;
const forLabel = (label?: string): string => (!label ? '' : NO_ARTICLE.test(label.toLowerCase()) ? ` for ${label}` : ` for the ${label}`);
/** "Jay's £20 for dinner". */
const share = (a: { name: string; owed: Pence; label?: string; cur: CurrencyCode }): string => `${a.name}'s ${amt(a.owed, a.cur)}${forLabel(a.label)}`;

/**
 * Run 8 task 17.1, "Is this from Max?" (the amount fits, only who sent it is in doubt: engine/splitMatch.ts CHECK_WHYS):
 * "£30 came in from A SMITH. Is this from Max? I'll mark it paid." Every other match (a part amount, a reference with another amount,
 * a spend Stash cannot find) keeps run 7's words: "£20 came in from J OKAFOR. Is that Jay's £20 for dinner?" ("Is that part of ...").
 */
export function matchPrompt(a: Pick<SplitAsk, 'name' | 'owed' | 'left' | 'label' | 'cur' | 'amt' | 'payer'> & Partial<Pick<SplitAsk, 't' | 'why'>>): string {
  const got = a.amt ?? 0;
  const from = a.payer ? ` from ${a.payer}` : '';
  if (isCheckAsk({ t: a.t ?? 'match', why: a.why }) && got === a.left) return `${amt(got, a.cur)} came in${from}. Is this from ${a.name}? I'll mark it paid.`;
  const part = got < a.left ? 'part of ' : '';
  return `${amt(got, a.cur)} came in${from}. Is that ${part}${share(a)}?`;
}

/** Run 8 task 17.1 (URGENT_NOTES_ENABLED=1): the note as its own message once a credit was sure to be a share. "Max paid £30 for dinner." */
export function paidNote(i: { name: string; amount: Pence; label?: string; currency: CurrencyCode }): string {
  return `${i.name} paid ${amt(i.amount, i.currency)}${forLabel(i.label)}.`;
}

/** "Jay says they've paid the £20 for dinner. Has it arrived?" */
export function claimPrompt(a: Pick<SplitAsk, 'name' | 'left' | 'label' | 'cur'>): string {
  return `${a.name} says they've paid the ${amt(a.left, a.cur)}${forLabel(a.label)}. Has it arrived?`;
}

/** "Has Jay paid the £20 for dinner?" */
export function nudgePrompt(a: Pick<SplitAsk, 'name' | 'left' | 'label' | 'cur'>): string {
  return `Has ${a.name} paid the ${amt(a.left, a.cur)}${forLabel(a.label)}?`;
}

/** The two options of each kind ('1' yes, '2' no: QUESTION_OPTION_KEYS.split_paid). */
export function optionLabels(a: Pick<SplitAsk, 't' | 'name'>): [string, string] {
  if (a.t === 'match') return [`Yes, that's ${a.name}`, 'No, something else'];
  if (a.t === 'claim') return ["Yes, it's arrived", 'Not yet'];
  return [`Yes, ${a.name} paid`, 'Not yet'];
}

/** The note that rides the next message going out anyway, after a credit was SURE to be a share. "Jay's £20 for dinner came in." */
export function cameIn(i: { name: string; amount: Pence; label?: string; currency: CurrencyCode }): string {
  return `${i.name}'s ${amt(i.amount, i.currency)}${forLabel(i.label)} came in.`;
}

/** The ready-to-forward reminder for one person: "Dinner, £20. Pay me here: <link>". */
export function reminderText(i: { label?: string; left: Pence; currency: CurrencyCode; link: string }): string {
  return forwardText({ ...(i.label ? { label: i.label } : {}), people: [{ owedMinor: i.left }], currency: i.currency, link: i.link });
}

/**
 * What the answer says (copy/messages.ts answerAck puts "Got it" in front and the week after). A yes to a credit that is netted says
 * so; a yes with nothing to net (no spend, a spend Stash cannot find, a part it cannot place) says nothing about spending.
 */
export function answerNote(a: SplitAsk, yes: boolean): string {
  if (a.t === 'match') {
    if (!yes) return `I'll keep ${share(a)} open.`;
    const got = a.amt ?? 0;
    if (got < a.left) {
      return `I've noted ${amt(got, a.cur)} from ${a.name}${forLabel(a.label)}, so ${amt(a.left - got, a.cur)} is left${a.net ? ', and it comes off your spending' : ''}.`;
    }
    // Run 8 task 17.1: a yes to "Is this from Max?" also remembers the bank name, and says so.
    const learnt = aliasLearned(a) ? ` Next time ${a.payer} pays, I'll know it's ${a.name}.` : '';
    return `I've marked ${share(a)} as paid${a.net ? ', and it comes off your spending' : ''}.${learnt}`;
  }
  if (yes) {
    // A yes to "Has Jay paid?" while one held credit was exactly the share (run 7 tester N2): settled against that credit.
    const fit = heldFit(a);
    const off = fit && fit.net ? `, and the ${amt(fit.amt, a.cur)} from ${fit.payer} comes off your spending` : '';
    return `I've marked ${a.name}'s ${amt(a.left, a.cur)}${forLabel(a.label)} as paid${off}.`;
  }
  if (a.t === 'claim') return `I'll keep ${a.name}'s ${amt(a.left, a.cur)}${forLabel(a.label)} open.`;
  return a.fwd
    ? `I'll keep it open. To remind ${a.name}, forward this: ${a.fwd}`
    : `I'll keep ${a.name}'s ${amt(a.left, a.cur)}${forLabel(a.label)} open.`;
}

/** Asked once when a yes carries a part word and no amount ("yes half of it"): "How much did Jay pay?" ("How much of the £20 was Jay's?"). */
export function howMuch(a: Pick<SplitAsk, 't' | 'name' | 'amt' | 'cur'>): string {
  return a.t === 'match' && a.amt ? `How much of the ${amt(a.amt, a.cur)} was ${a.name}'s?` : `How much did ${a.name} pay?`;
}

/** The reply to "How much did Jay pay?" did not say: nothing changes. */
export function leftAsIs(a: Pick<SplitAsk, 'name' | 'owed' | 'label' | 'cur'>): string {
  return `OK, I've left ${share(a)} as it is.`;
}
