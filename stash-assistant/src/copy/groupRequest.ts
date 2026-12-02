// Words for group links (owner request, 23 Nov 2026; GROUP_REQUEST_ENABLED=1; brain/groupRequestTurn.ts, server/requestRoutes.ts).
// "One link, many payers": the person drops one link in their group chat, each player pays and adds their first name.
// One '?' at most per message; kind, plain words, British English (copy/format.ts checkMessage). Stash never confirms money arrived and
// never moves or holds it (rule C): a payer's tap is what they SAY, and the person checks their bank.
// PRIVACY: payer names are other people's first names. They are shown to the person here and on the page, and never kept in the thread
// a model may read: every line that carries one is sent with its `masked` form as the thread's copy (SendOptions.threadMask). They are
// NOT added to the names masked everywhere (brain/context.ts namesToRedact): a payer called Will or Bill would then blank "will" and
// "bill" out of everything a model sees and says.
import type { PayRequest } from '../types';
import { capital, pageAmount } from '../split/page';
import { displayName, exampleAmount } from './format';

type Group = Pick<PayRequest, 'amountMinor' | 'currency' | 'label' | 'expected'> & { roster?: string[] };

/** Names shown in one chat line at most; the rest are counted ("and 4 more"). */
export const PAYER_NAMES_SHOWN = 20;

const each = (r: Pick<PayRequest, 'amountMinor' | 'currency'>) => `${pageAmount(r.amountMinor, r.currency)} each`;
const forWhat = (label?: string) => (label ? ` for ${label}` : '');

/** "Jay, Sam and Priya" / "Jay, Sam, … and 4 more" (names as they typed them, a lower-case one with its capital). */
export function nameList(names: string[]): string {
  const shown = names.slice(0, PAYER_NAMES_SHOWN).map(displayName);
  const more = names.length - shown.length;
  if (more > 0) return `${shown.join(', ')} and ${more} more`;
  if (shown.length <= 1) return shown.join('');
  return `${shown.slice(0, -1).join(', ')} and ${shown[shown.length - 1]}`;
}

/** What the payers do, said under the link. A roster link lists their names, so each taps their own. */
const howItWorks = (r: Group) => (r.roster?.length
  ? `Drop it in your group chat. Everyone's name is on it: each taps their name, pays and taps "I've paid", and I'll tell you who has.`
  : 'Drop it in your group chat. Each person adds their name and taps "I\'ve paid", and I\'ll tell you who has.');

/** The group link made, with its link on its own line. */
export function groupMade(r: Group, link: string): string {
  return `Here's your ${each(r)} link${forWhat(r.label)}:\n${link}\n${howItWorks(r)}`;
}

/**
 * A pasted list read as one group link (brain/groupRequestTurn.ts parseGroupList): the sum it did, then who pays. No payer's name.
 * "£90 split 18 ways is £5 each. I've left you off, so 17 people pay."
 */
export function groupListLead(o: {
  amountMinor: number; currency: PayRequest['currency']; payers: number; totalMinor?: number; ways?: number; selfOff: boolean; selfNotFound: boolean;
}): string {
  const each = pageAmount(o.amountMinor, o.currency);
  const sum = o.totalMinor && o.ways
    ? `${pageAmount(o.totalMinor, o.currency)} split ${o.ways} ways is ${each} each${o.amountMinor * o.ways !== o.totalMinor ? ', rounded up to the penny' : ''}.`
    : `${each} each.`;
  const who = o.selfOff ? `I've left you off, so ${o.payers} people pay.`
    : o.selfNotFound ? `I couldn't tell which name is you, so all ${o.payers} on the list pay.`
      : `${o.payers} people on your list pay.`;
  return `${sum} ${who}`;
}

/** No usable pay-back details yet: the link waits for them; the details question follows in the same message. */
export function groupNeedsDetails(r: Group, ask: string): string {
  return `I'll make your ${each(r)} link${forWhat(r.label)} as soon as I know where the money should go. ${ask}`;
}

/** No amount (or one that cannot be read whole): one question. The next message answers it ("a fiver", "£5 each, 14 of us"). */
export const groupNoAmountLine = (label?: string): string =>
  `How much should each person pay${forWhat(label)}? Just the amount is fine, like "${exampleAmount(500, 'haircut')}".`;

/** A whole cost with no head count ("the pitch was £70, make a link"): how many share it. "each" says the amount is each person's. */
export const groupCountLine = (r: Pick<PayRequest, 'amountMinor' | 'currency'>, label?: string): string => {
  const total = pageAmount(r.amountMinor, r.currency);
  return `How many people are splitting the ${total}${forWhat(label)}? Just the number is fine. If ${total} is what each person pays, say "each".`;
};

/** "football link" with a live football link made earlier today: the same link, and how to get a new one. */
export function groupSameLink(r: Group, link: string, paid: number): string {
  const sofar = paid > 0 ? ` ${paid} ${paid === 1 ? 'has' : 'have'} paid so far.` : '';
  return `Here's your ${each(r)} link${forWhat(r.label)} from earlier:\n${link}\n${sofar ? `${sofar.trim()} ` : ''}For a fresh one, say "new ${r.label ? `${r.label} ` : ''}link".`;
}

/** "never mind" to either question. Nothing was made. */
export const GROUP_ASK_DROPPED = "Okay, I haven't made a link.";

/** A whole cost shared out, said before the link: "£70 split 14 ways is £5 each." */
export function groupSumLead(o: { totalMinor: number; ways: number; amountMinor: number; currency: PayRequest['currency'] }): string {
  const rounded = o.amountMinor * o.ways !== o.totalMinor ? ', rounded up to the penny' : '';
  return `${pageAmount(o.totalMinor, o.currency)} split ${o.ways} ways is ${pageAmount(o.amountMinor, o.currency)} each${rounded}.`;
}

/** The link just made, changed by the next message ("there's 14 of us", "it's for football"). The link itself is the same one. */
export function groupChanged(r: Group, link: string, what: 'count' | 'label' | 'sum', lead?: string): string {
  if (what === 'label') return `Done. Your ${each(r)} link is now for ${r.label}. It's the same link:\n${link}`;
  const said = what === 'count' ? `Got it, ${r.expected} people.` : `${lead ?? 'Changed it.'}`;
  return `${said} Your ${each(r)} link${forWhat(r.label)} is the same one:\n${link}`;
}

/** A head count Stash cannot use (under 2, over 50). Nothing is made. */
export const GROUP_COUNT_RANGE = 'A group link can count 2 to 50 people. Say it again with a number in that range, or leave the number out.';

/** What the person calls it in a line: "football", else "your £5 each link". */
const named = (r: Group) => (r.label ? r.label : `your ${each(r)} link`);
/** The start of a tally line: "Football, £5 each" / "Your £5 each link". */
const head = (r: Group) => (r.label ? `${capital(r.label)}, ${each(r)}` : `Your ${each(r)} link`);
const have = (n: number) => (n === 1 ? 'has' : 'have');

/** "who's paid": the count and the names, in the order they said so. `masked`: the thread's copy, the same line with no names. */
export function groupTally(r: Group, names: string[], masked = false): string {
  if (names.length === 0) return `Nobody has marked ${named(r)} as paid yet.`;
  const n = names.length;
  const who = masked ? '' : ` ${nameList(names)}.`;
  if (r.expected) {
    if (n === r.expected) return `${head(r)}: all ${n} have paid.${who}`;
    if (n > r.expected) return `${head(r)}: ${n} have paid, more than the ${r.expected} you said.${who}`;
    return `${head(r)}: ${n} of ${r.expected} ${have(n)} paid.${who} ${r.expected - n} still to pay.`;
  }
  return `${head(r)}: ${n} ${have(n)} paid.${who}`;
}

/** After "who owes me": the tally with no names (that reply has no thread copy of its own), and where the names are. */
export function groupOwedLine(r: Group, count: number): string {
  const tally = groupTally(r, Array.from({ length: count }, () => ''), true);
  return count > 0 ? `${tally} Say "who's paid" for the names.` : tally;
}

/** "who hasn't paid": Stash only knows who said they have; it never names who has not. `masked`: the thread's copy, with no names. */
export function groupUnpaid(r: Group, names: string[], masked = false): string {
  // A roster link (a pasted list, 24 Nov 2026): Stash knows who is on it, so it names who has not said they've paid.
  if (r.roster?.length) {
    const same = (a: string, b: string) => a.toLocaleLowerCase('en-GB') === b.toLocaleLowerCase('en-GB');
    const left = r.roster.filter((x) => !names.some((p) => same(p, x)));
    if (left.length === 0) return `Everyone on the list has paid${forWhat(r.label)}: all ${r.roster.length}.`;
    const count = `${left.length} of ${r.roster.length} still to pay${forWhat(r.label)}`;
    return masked ? `${count}.` : `${count}: ${nameList(left)}.`;
  }
  const n = names.length;
  if (n === 0) {
    return r.expected ? `All ${r.expected} still to pay${forWhat(r.label)}. Nobody has marked it as paid yet.` : `Nobody has marked ${named(r)} as paid yet.`;
  }
  const who = nameList(names);
  if (r.expected) {
    if (n >= r.expected) return masked ? `Everyone has paid${forWhat(r.label)}: ${n} of ${r.expected}.` : `Everyone has paid${forWhat(r.label)}: ${n} of ${r.expected}. ${who}.`;
    return masked ? `${r.expected - n} of ${r.expected} still to pay${forWhat(r.label)}.` : `${r.expected - n} of ${r.expected} still to pay${forWhat(r.label)}. I only know who has: ${who}.`;
  }
  return masked ? `${n} ${have(n)} said they've paid${forWhat(r.label)}.` : `I only know who has paid${forWhat(r.label)}: ${who}.`;
}

/** Added after a group answer when splits are owed too, so "who's paid" never hides them. */
export const SPLITS_TOO = 'For your splits, say "who owes me".';

/** "take Jay off football" */
export function payerRemoved(name: string, r: Group): string {
  return `OK, I've taken ${displayName(name)} off the ${r.label ? `${r.label} list` : `${each(r)} list`}.`;
}

/** "take Jay off football" when Jay is not on it. Nothing changed. */
export function payerNotOnList(name: string, r: Group): string {
  return `${displayName(name)} isn't on the ${r.label ? `${r.label} list` : `${each(r)} list`}, so nothing changed.`;
}

/** A payer tapped "I've paid" with their name (server/requestRoutes.ts). The same honesty line as a single request's note. */
export function groupPaidLine(r: Pick<PayRequest, 'amountMinor' | 'currency' | 'label' | 'expected' | 'ref'>, name: string, count: number): string {
  const sofar = !r.expected ? `That's ${count} so far.`
    : count === r.expected ? `That's all ${r.expected}.`
      : count > r.expected ? `That's ${count}, more than the ${r.expected} you said.`
        : `That's ${count} of ${r.expected}.`;
  return `${displayName(name)} says they've paid ${pageAmount(r.amountMinor, r.currency)}${forWhat(r.label)}. ${sofar} ` +
    `Check your bank for the reference ${r.ref}.`;
}

/** "cancel the football link". */
export function groupCancelled(r: Group, payers: number): string {
  const said = payers === 0 ? '' : ` ${payers} ${payers === 1 ? 'person had' : 'people had'} said they've paid.`;
  return `Done. Your ${each(r)} link${forWhat(r.label)} is closed and no longer works.${said}`;
}

/** "cancel the football request" for a single request found by its name. */
export function namedRequestCancelled(r: Pick<PayRequest, 'amountMinor' | 'currency' | 'label'>): string {
  return `Done. Your ${pageAmount(r.amountMinor, r.currency)} request${forWhat(r.label)} is cancelled and its link no longer works.`;
}

/** A group link still waiting for pay-back details, cancelled: it was never handed out. */
export function groupNotMade(r: Group): string {
  return `Okay, I won't make your ${each(r)} link${forWhat(r.label)}. It was still waiting for your pay-back details, so no link was sent.`;
}

/** "cancel the dinner link" with nothing open by that name. Nothing changed. */
export function noRequestNamed(label: string): string {
  return `I can't find an open request or link for ${label}. Say "my requests" to see them.`;
}

/** "who's paid for chess" with group links open and none by that name. */
export function noGroupNamed(label: string): string {
  return `I can't find a group link for ${label}. Say "my requests" to see them.`;
}

/** Bare "cancel my request" when the only one left is a group link people have paid on: kept (the named form closes it). */
export function groupHasPayers(r: Group): string {
  const name = r.label ? `the ${r.label} link` : 'the group link';
  return `Your ${each(r)} link${forWhat(r.label)} has people on it, so I haven't cancelled it. Say "cancel ${name}" to close it.`;
}

/** Bare "cancel my request" when every open one is marked as paid or has people on it. Nothing cancelled. */
export const ALL_PAID_OR_GROUP = "Your open requests are all marked as paid or have people on them, so I haven't cancelled any.";

/** "my requests": a group row's count ("(9 of 14 paid)", "(9 paid)", "(none paid yet)"). */
export function groupRowCount(paid: number, expected?: number): string {
  if (expected) return `(${paid} of ${expected} paid)`;
  return paid === 0 ? '(none paid yet)' : `(${paid} paid)`;
}

/** Pay-back details saved: a group link that waited for them. */
export function groupReady(r: Group, link: string): string {
  return `Your ${each(r)} link${forWhat(r.label)} is ready:\n${link}`;
}
