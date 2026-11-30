// Polish run (17 Nov 2026, rig B row 31): "when is rent due" got this week's bills (Netflix) and never the rent. A question that names
// ONE bill ("when is rent due", "when does netflix come out", "how much is my phone bill", "is rent paid yet") is answered about that
// bill from the engine's own record of it (analysis.obligations): its name, amount, next date and whether the week already allows for it.
// A bill word they have no bill for gets one line saying so. Anything else (no bill named, "any bills coming up", two bills) is null and
// the text is routed as before. Read-only: nothing is changed, no model is asked.
import { coreThreeOn } from '../features';
import type { Obligation, Snapshot, Txn, UserState } from '../types';
import { addDays } from '../clock';
import { billAmount, day, dueWhen } from '../copy/format';
import { normaliseText } from './rules';

/** Plain words for a kind of bill, and the payees that usually stand behind it. */
// Fix round 1 (review finding 7): `say` is how the "can't see" line names it ("an energy bill", "rent" with no article); `plain` kinds
// are bills even in a bare "how much is <word>"; the phone is not (it needs bill / contract / plan, or the bill's own name: "how much
// is my phone" may be about the phone itself).
const KINDS: { words: RegExp; name: string; say: string; payees: RegExp; plain?: true }[] = [
  { words: /^(?:rent|my rent|the rent)$/, name: 'rent', say: 'rent', payees: /\b(?:rent|landlord|lettings?|estates?)\b/, plain: true },
  { words: /^mortgage$/, name: 'mortgage', say: 'a mortgage', payees: /\b(?:mortgage|nationwide bs|halifax mortgage)\b/, plain: true },
  { words: /^council tax$/, name: 'council tax', say: 'council tax', payees: /\bcouncil\b/, plain: true },
  { words: /^(?:phone|mobile|phone contract|mobile contract|phone plan|mobile plan)$/, name: 'phone bill', say: 'a phone bill', payees: /\b(?:mobile|ee|o2|vodafone|three|giffgaff|lebara|voxi|smarty|id mobile|tesco mobile|sky mobile|lyca)\b/ },
  { words: /^(?:internet|broadband|wifi|wi fi)$/, name: 'broadband', say: 'a broadband bill', payees: /\b(?:broadband|bt|virgin media|plusnet|talktalk|hyperoptic|community fibre|sky broadband)\b/, plain: true },
  { words: /^(?:electric|electricity|energy|gas|gas and electric)$/, name: 'energy bill', say: 'an energy bill', payees: /\b(?:octopus|british gas|edf|e on|eon|ovo|scottish power|so energy|energy|electric|gas)\b/, plain: true },
  { words: /^water$/, name: 'water bill', say: 'a water bill', payees: /\bwater\b/, plain: true },
  { words: /^gym$/, name: 'gym', say: 'a gym payment', payees: /\b(?:gym|puregym|the gym|david lloyd|nuffield|fitness)\b/, plain: true },
  { words: /^(?:tv licence|tv license|telly licence)$/, name: 'TV licence', say: 'a TV licence', payees: /\btv licen[cs]e\b/, plain: true },
  { words: /^(?:car insurance|insurance)$/, name: 'insurance', say: 'an insurance payment', payees: /\binsurance\b/, plain: true },
  // (Terra round 3, S6: "when is my tax bill" got this week's bills. Income tax paid to HMRC; council tax has its own line above.)
  { words: /^(?:tax|income tax|self assessment|hmrc|tax return)$/, name: 'tax bill', say: 'a tax bill', payees: /\b(?:hmrc|hm revenue|self assessment)\b/, plain: true },
];
/** Fix round 1: words that make a payment a different kind of thing ("phone INSURANCE" is no phone bill) unless the question says them. */
const OTHER_KIND = /\b(?:insurance|protection|cover|repairs?|warranty|care plan|loan|finance)\b/;
/** Fix round 1: a number word is never a bill's exact name on its own ("how much is three"); the bill's full name is ("three mobile"). */
const NUMBER_WORD = /^(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|fifty|hundred)$/;

/** Known subscriptions, named outright: no such bill gets the "can't see" line. */
const SUBSCRIPTIONS = /^(?:netflix|spotify|apple music|disney|disney plus|amazon prime|prime|youtube premium|now tv|icloud|xbox|playstation|ps plus|audible)$/;

/** The bill named in a question about one bill, or null when the text is not such a question. */
export function billNamed(raw: string): { name: string; ask: 'when' | 'how_much' | 'paid'; billWord?: true } | null {
  const t = normaliseText(raw).replace(/[?.!]+$/, '').replace(/^(?:hey |hi |stash |so |and |ok |okay |quick question )+/, '').trim();
  const m = t.match(/^when(?:'s| is| does| do| will| are)? (?:my |the |our )?(.+?)(?: bill| payment)? (?:due|come out|comes out|coming out|go out|goes out|going out|leave|leaving|taken|get taken|paid|being paid)(?: next| this month| again)?$/)
    ?? t.match(/^when do (?:i|we) pay (?:my |the |our )?(.+?)(?: bill)?(?: next| this month)?$/)
    ?? t.match(/^what day (?:is|does) (?:my |the )?(.+?)(?: bill)? (?:due|come out|go out)$/)
    // (Terra round 3, S6: "when is my tax bill", "when's the vodafone payment", "when is my next phone bill": the bill word says which.)
    ?? t.match(/^when(?:'s|s| is| will| does| do)? (?:my |the |our )?(?:next )?(.+?) (?:bill|payment|direct debit|instalment|installment)(?: due| next| due next| going out| coming out| out)?$/)
    ?? t.match(/^when(?:'s|s| is)? (?:my |the |our )?next (.+?)(?: bill| payment)?(?: due)?$/);
  if (m) return clean(m[1], 'when');
  const h = t.match(/^how much (?:is|are|was|does|do) (?:my |the |our )?(.+?)(?: bill| payment)?(?: cost| come to| each month| a month| per month)?$/);
  if (h) {
    const c = clean(h[1], 'how_much');
    // (Fix round 1: whether the question says it is a bill: "how much is my phone BILL", "my phone contract", "my Netflix subscription".)
    return c && /\b(?:bill|payment|contract|plan|subscription|direct debit|cost each month|a month|per month|each month)\b/.test(t) ? { ...c, billWord: true } : c;
  }
  const p = t.match(/^(?:is|has) (?:my |the |our )?(.+?)(?: bill| payment)? (?:been )?(?:paid|gone out|come out|left)(?: yet| already)?$/)
    ?? t.match(/^have (?:i|we) paid (?:my |the |our )?(.+?)(?: bill)?(?: yet| already)?$/)
    ?? t.match(/^did (?:my |the |our )?(.+?)(?: bill| payment)? (?:go out|come out|get paid)(?: yet)?$/);
  if (p) return clean(p[1], 'paid');
  return null;
}

function clean(name: string, ask: 'when' | 'how_much' | 'paid'): { name: string; ask: 'when' | 'how_much' | 'paid'; billWord?: true } | null {
  const n = name.replace(/\b(?:bill|bills|payment|direct debit|subscription)$/, '').trim();
  // A question about money in general is no bill ("how much is left", "when is payday", "how much are my bills").
  if (!n || /^(?:bills?|it|that|this|everything|anything|left|payday|pay day|my pay|salary|wages?|the next one|next|due|spent|my spending|my week|my budget)$/.test(n)) return null;
  if (n.split(' ').length > 4) return null;
  return { name: n, ask };
}

/** The bills that answer to `name` (Terra round 3: also the bill worry answer's, brain/moreAnswers.ts). */
export function billsNamed(obligations: readonly Obligation[], name: string): Obligation[] { return matching(obligations, name); }

/** The bills that answer to `name`: by the words of their own name or payee, or by the kind of bill the word names. */
function matching(obligations: readonly Obligation[], name: string): Obligation[] {
  const kind = KINDS.find((k) => k.words.test(name));
  const said = name.split(' ').filter((w) => w.length > 1);
  return obligations.filter((o) => {
    const own = `${o.label} ${o.key}`.toLowerCase().replace(/[^a-z0-9& ]+/g, ' ');
    // (Fix round 1: "phone insurance" is not the phone bill: a payment of another kind answers only a question that names that kind.)
    const otherKind = own.match(OTHER_KIND)?.[0];
    if (otherKind && !new RegExp(`\\b${otherKind}\\b`).test(name)) return false;
    if (said.length && said.every((w) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(own))) return true;
    if (kind?.name === 'rent' && o.kind === 'housing' && !/mortgage/.test(own)) return true;
    return !!kind && kind.payees.test(own);
  });
}

/** Whether the bill has gone out since its last due date: the day it went, or null. */
function lastPaid(state: UserState, o: Obligation, today: string): string | null {
  const days = o.txnIds.map((id) => state.txns.find((t: Txn) => t.id === id)?.date).filter((d): d is string => !!d && d <= today).sort();
  return days.at(-1) ?? null;
}

function previousDue(o: Obligation): string | undefined {
  if (!o.nextDue) return undefined;
  const back = o.cadence === 'weekly' ? 7 : o.cadence === 'fortnightly' ? 14 : o.cadence === 'four_weekly' ? 28 : o.cadence === 'yearly' ? 365 : o.cadence === 'quarterly' ? 91 : o.cadence === 'termly' ? 120 : 30;
  return addDays(o.nextDue as never, -back);
}

/**
 * The answer about one named bill, or null (not a one-bill question, or the name fits several bills or none and is no bill word).
 * "Rent is £850, next due Tue 1 Dec. It's already set aside in your week."
 */
export function billReply(raw: string, state: UserState, snap: Snapshot): string | null {
  const asked = billNamed(raw);
  if (!asked) return null;
  const kind = KINDS.find((k) => k.words.test(asked.name));
  const all = (snap.analysis.obligations ?? []).filter((o) => o.kind !== 'savings');
  // Fix round 1 (review finding 7): a bare "how much is <word>" is a bill question only when the word is a bill's own name as the engine
  // has it (its label, or its payee in full; never a number word alone) or a plain bill kind (rent, council tax); otherwise it needs
  // bill / contract / plan ("how much is my phone" may be about the phone).
  if (asked.ask === 'how_much' && !asked.billWord && !kind?.plain) {
    const exact = all.some((o) => (o.label.toLowerCase() === asked.name && !NUMBER_WORD.test(asked.name)) || o.key.toLowerCase() === asked.name);
    if (!exact && !SUBSCRIPTIONS.test(asked.name)) return null;
  }
  const found = matching(all.filter((o) => o.status !== 'excluded'), asked.name);
  if (found.length === 0) {
    // (Fix round 1: "can't see" only when they truly have no such payment: none the engine found, even one set aside, and none in
    // their payments. Otherwise the question goes on to be answered from their spending.)
    if (matching(all, asked.name).length > 0 || paidTo(state, asked.name)) return null;
    if (kind) return `I can't see ${kind.say} going out of your bank. If you pay one, tell me how much and when and I'll count it.`;
    if (SUBSCRIPTIONS.test(asked.name)) return `I can't see ${titleCase(asked.name)} going out of your bank.`;
    return null;
  }
  if (found.length > 1) return null;
  const o = found[0];
  const name = o.label;
  const amount = billAmount(o.amount);
  const today = snap.today;
  // (Launch scope, CORE_THREE_ENABLED: there is no weekly budget to set it aside in, so nothing is said about it. Sol, 30 Nov 2026.)
  const set = coreThreeOn() ? '' : o.counted ? "It's already set aside in your week." : "It isn't set aside in your week yet.";
  const next = o.nextDue && o.nextDue >= today ? dueWhen(o.nextDue as never, today, false) : null;
  if (asked.ask === 'paid') {
    const paid = lastPaid(state, o, today);
    const prev = previousDue(o);
    if (paid && (!prev || paid >= prev)) return `Yes, ${name} (${amount}) went out on ${day(paid as never)}.${next ? ` The next one is due ${next}.` : ''}`;
    return `Not yet. ${name} (${amount}) is due ${next ?? 'soon'}.${set ? ` ${set}` : ''}`;
  }
  if (!next) return `${name} is ${amount}. I'm not sure when it's next due.`;
  return `${name} is ${amount}, next due ${next}.${set ? ` ${set}` : ''}`;
}

/** Fix round 1: any payment out to a payee named by every word of `name` ("spotify" -> "SPOTIFY P1234"). */
function paidTo(state: UserState, name: string): boolean {
  const words = name.split(' ').filter((w) => w.length > 1).map((w) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`));
  return words.length > 0 && state.txns.some((t) => {
    if (t.amount >= 0) return false;
    const own = `${t.description ?? ''} ${(t as { counterparty?: string }).counterparty ?? ''}`.toLowerCase();
    return words.every((w) => w.test(own));
  });
}

function titleCase(s: string): string {
  return s.replace(/\b\p{L}/gu, (c) => c.toUpperCase());
}
