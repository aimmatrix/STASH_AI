// "Remind Jay to pay me", "nudge Jay", "chase Jay for the money" (open wordings, 20 Nov 2026). SPLIT_ENABLED=1 only: with it unset
// `remindTurn` returns false before reading anything and the router behaves exactly as before.
//
//   Jay owes a share of a split, or a pay request has Jay's name on it:
//     "remind jay to pay me"  -> "Jay owes you £30 for dinner. I can't message Jay myself, so forward the next message to them."
//                                "Hi Jay, just a reminder about the £30 for dinner. You can pay me here: <Jay's own link>"
//     "remind jay about dinner", "chase jay for the £30": only what matches (none matches: everything Jay owes)
//   Nothing open with Jay's name:
//     "remind jay to pay me"  -> "I can't see anything Jay owes you. To ask Jay for money, say "request £20 from Jay"."
//     "nudge jay", "chase jay" (no word about money) -> said only when Jay is someone Stash knows (a split or a request); otherwise the
//                                text is routed exactly as before.
//
// Rule C (splitTurn.ts): Stash never messages the people who owe and never moves money. This only READS what is already saved and
// writes the message for the person to forward: nothing is saved, changed or logged, so there is nothing to undo. Rules only: nothing
// here goes to a model. The link is the one already handed out for that share or request (the person's own page for a split share).
// FAIL-SAFE (a user's sentence): each shape matches the WHOLE sentence; "remind me to pay jay", "chase my refund", "nudge me tomorrow"
// and "chase the bank" are not read here. Nothing is read while a flow is open (its own step reads the message), while linking a bank,
// paused or stopped.
import type { Deps, OutboundKind, Pence, UserState } from '../types';
import { requestsOn } from '../features';
import { normaliseText, parseBareAmount } from './rules';
import { splitOn } from './splitTurn';
import { looksLikeAShop } from './sendMoneyTurn';
import { leftToPay, splitLinkLive, splitPersonLinkFor } from '../split/token';
import { requestLinkFor, requestLive } from '../request/token';
import { displayName } from '../copy/format';
import * as copy from '../copy/remind';

export interface RemindAsk {
  /** The first name as typed ("jay"). */
  name: string;
  /** "remind jay about the £30": only a share or request of that amount. */
  amountMinor?: Pence;
  /** "remind jay about dinner": only one whose label has that word. */
  label?: string;
  /** The sentence is plainly about being paid ("to pay me", "owes me", "for the money"), not just "nudge jay". */
  sure: boolean;
}

/** Words before the ask that change nothing ("hey stash can you…"). */
const LEAD = /^(?:(?:hey|hi|hiya|ok|okay|so|right|stash|please|pls|just|quickly|also|and|oh|actually)[\s,]+|(?:can|could|would|will) (?:you|u)(?: please| pls)?\s+|(?:i need|i want|i'?d like) (?:you|u) to\s+)+/;
/** Words after the ask that change nothing. */
const TAIL = /(?:[\s,]+(?:please|pls|plz|thanks|thank you|thx|ta|for me|again|now|today|asap|mate))+$/;
const NAME = String.raw`(\p{L}[\p{L}'-]{0,29})`;
const VERB = String.raw`(?:remind|nudge|chase(?: up)?|poke|prod|ping|follow up with)`;
const PRONOUN = String.raw`(?:he|she|they|he'?s|she'?s|they'?re|he is|she is|they are)`;
/** "to pay me", "to pay me back", "to send me the money", "to pay me the £30", "to pay up". */
const TO_PAY = String.raw`(?:to|that ${PRONOUN} (?:needs? to|has to|have to|should|must)) (?:pay|send|give|transfer)(?: me)?(?: (?:back|up|it|the money|the cash|what ${PRONOUN} owes?(?: me)?))?(?: (?<amt1>[£$€₦]?\d[\d,]*(?:\.\d{1,2})?))?(?: back)?`;
const ABOUT = String.raw`(?: (?:about|for|re|over|regarding) (?<about>.{1,40}))?`;

const SHAPES: RegExp[] = [
  // "remind jay", "nudge jay", "chase jay up", "remind jay to pay me back", "chase up jay for the money", "remind jay to pay me 30"
  new RegExp(String.raw`^${VERB} ${NAME}(?: up)?(?: again)?(?: (?<pay>${TO_PAY}))?${ABOUT}$`, 'u'),
  // "remind jay he owes me", "remind jay that she still owes me £30 for dinner"
  new RegExp(String.raw`^(?:remind|tell) ${NAME} (?:that )?(?<pay>(?:${PRONOUN} )?(?:still )?owes? me)(?: (?<amt1>[£$€₦]?\d[\d,]*(?:\.\d{1,2})?))?${ABOUT}$`, 'u'),
  // "send jay a reminder", "give jay a nudge about dinner", "send jay a reminder to pay me"
  new RegExp(String.raw`^(?:send|give|drop) ${NAME} a (?:reminder|nudge|poke|chaser)(?: (?<pay>${TO_PAY}))?${ABOUT}$`, 'u'),
  // "send a reminder to jay (about dinner)"
  new RegExp(String.raw`^(?:send|give) a (?:reminder|nudge|chaser) to ${NAME}${ABOUT}$`, 'u'),
  // "tell jay to pay me back", "ask jay to pay me": read here only when something with Jay's name is open (remindTurn).
  new RegExp(String.raw`^(?:tell|ask) ${NAME} to (?<ask>pay me(?: back)?|pay up|send me the money)$`, 'u'),
];

/** Never the person who owes ("remind me", "chase my refund", "chase the bank", "nudge it"). */
const NOT_A_NAME = new Set([
  'me', 'myself', 'you', 'u', 'yourself', 'him', 'her', 'them', 'they', 'it', 'us', 'we', 'i', 'everyone', 'everybody', 'someone',
  'somebody', 'anyone', 'anybody', 'people', 'the', 'my', 'a', 'an', 'that', 'this', 'these', 'those', 'about', 'to', 'up', 'all',
  'payment', 'payments', 'money', 'cash', 'refund', 'refunds', 'bank', 'banks', 'again', 'later', 'tomorrow', 'today', 'tonight',
  'stash', 'yourself', 'friends', 'mates', 'everything', 'nothing', 'something', 'whoever', 'who', 'what',
]);
/** Words in the "about …" part that name no particular share ("for the money", "about what he owes"). */
const MONEY_WORDS = /^(?:(?:the|my|that|his|her|their|it|what (?:he|she|they) owes?(?: me)?) ?)*(?:money|cash|dosh|debt|payment|it|that|this|what (?:he|she|they) owes?(?: me)?)?$/;

/** Reads a message as a "remind Jay to pay me" ask, by rules alone, or null. Pure. */
export function parseRemindAsk(raw: string): RemindAsk | null {
  let t = normaliseText(String(raw ?? '')).replace(/[?!.]+$/, '').trim();
  for (let i = 0; i < 3; i++) t = t.replace(LEAD, '').replace(TAIL, '').trim();
  if (!t || t.length > 90) return null;
  for (const re of SHAPES) {
    const m = re.exec(t);
    if (!m) continue;
    const name = m[1];
    if (NOT_A_NAME.has(name)) return null;
    const g = m.groups ?? {};
    let amountMinor = g.amt1 ? parseBareAmount(g.amt1) ?? undefined : undefined;
    let label: string | undefined;
    let aboutMoney = false;
    const about = g.about?.trim();
    if (about) {
      const read = readAbout(about);
      if (!read) return null; // ("remind jay about the party on saturday": not about money owed)
      amountMinor ??= read.amountMinor;
      label = read.label;
      aboutMoney = read.money;
    }
    const sure = !!g.pay || !!g.ask || aboutMoney || amountMinor !== undefined;
    return { name, ...(amountMinor !== undefined ? { amountMinor } : {}), ...(label ? { label } : {}), sure };
  }
  return null;
}

/** "the £30", "dinner", "the dinner money", "the £30 for dinner", "the money": what it is about, or null when it is not about money owed. */
function readAbout(about: string): { amountMinor?: Pence; label?: string; money: boolean } | null {
  const a = about.replace(/^(?:the|my|that|his|her|their) /, '').trim();
  if (MONEY_WORDS.test(a)) return { money: true };
  const amtFor = /^([£$€₦]?\d[\d,]*(?:\.\d{1,2})?)(?: (?:for|on) (?:the |my |our )?([a-z][a-z' ]{0,29}))?$/.exec(a);
  if (amtFor) {
    const minor = parseBareAmount(amtFor[1]);
    if (minor === null) return null;
    return { amountMinor: minor, ...(amtFor[2] ? { label: amtFor[2].trim() } : {}), money: true };
  }
  const named = /^([a-z][a-z']{1,20}(?: (?!(?:money|cash|split|bill|payment|share)$)[a-z][a-z']{1,20})?)(?: (money|cash|split|bill|payment|share))?$/.exec(a);
  if (!named) return null;
  return { label: named[1], money: !!named[2] };
}

interface Owed extends copy.RemindItem { name: string; owedMinor: Pence; at: string }

const sameName = (a: string, b: string): boolean => a.trim().toLocaleLowerCase('en-GB') === b.trim().toLocaleLowerCase('en-GB');
const words = (s: string): string[] => s.toLowerCase().replace(/[^a-z' ]+/g, ' ').split(/\s+/).filter((w) => w.length > 1);
const sameWord = (a: string, b: string): boolean => a === b || a === `${b}s` || b === `${a}s` || a === `${b}es` || b === `${a}es`;

/** Everything still owed by that first name: unpaid split shares and live pay requests with their name, newest first. Pure. */
export function owedBy(state: UserState, name: string, now: Date, baseUrl: string): Owed[] {
  const out: Owed[] = [];
  for (const split of state.splits ?? []) {
    if (split.cancelledAt) continue;
    const live = splitLinkLive(split, now);
    for (const p of split.people) {
      const left = leftToPay(p);
      if ((p.status !== 'open' && p.status !== 'claimed') || left <= 0 || !sameName(p.name, name)) continue;
      out.push({
        name: p.name, leftMinor: left, owedMinor: p.owedMinor, currency: split.currency, ...(split.label ? { label: split.label } : {}),
        claimed: p.status === 'claimed', ...(live ? { link: splitPersonLinkFor(baseUrl, split.token, p.ref) } : {}), at: split.createdAt ?? '',
      });
    }
  }
  if (requestsOn()) {
    for (const r of state.requests ?? []) {
      // (A request still waiting for pay-back details was never handed out: no link to remind with.)
      if (!r.fromName || !sameName(r.fromName, name) || !requestLive(r, now) || r.waitsForDetails) continue;
      out.push({
        name: r.fromName, leftMinor: r.amountMinor, owedMinor: r.amountMinor, currency: r.currency, ...(r.label ? { label: r.label } : {}),
        claimed: r.status === 'claimed', link: requestLinkFor(baseUrl, r.token), at: r.createdAt,
      });
    }
  }
  return out.sort((x, y) => (x.at < y.at ? 1 : x.at > y.at ? -1 : 0));
}

/** Someone Stash has a record of: a split share or a request with that name, open or not. */
function knownPerson(state: UserState, name: string): boolean {
  return (state.splits ?? []).some((s) => s.people.some((p) => sameName(p.name, name)))
    || (state.requests ?? []).some((r) => !!r.fromName && sameName(r.fromName, name));
}

/** Only what the ask points at ("about dinner", "the £30"); none of them: everything (the line says what each is). */
function narrowed(items: Owed[], ask: RemindAsk): Owed[] {
  const hits = items.filter((i) => (ask.amountMinor === undefined || i.leftMinor === ask.amountMinor || i.owedMinor === ask.amountMinor)
    && (!ask.label || words(ask.label).some((w) => words(i.label ?? '').some((l) => sameWord(l, w)))));
  return hits.length ? hits : items;
}

/** Whether "remind/ask/tell <name> to pay me" should be read as a reminder (something with that name is open). For actionWords.ts. */
export function hasOpenOwedBy(state: UserState, name: string, now: Date): boolean {
  return splitOn() && owedBy(state, name, now, '').length > 0;
}

export interface RemindTurnCtx {
  deps: Pick<Deps, 'baseUrl'>;
  now: Date;
  linking: boolean;
  say: (kind: OutboundKind, text: string) => Promise<void>;
  /** Says a line whose link leads to the person's bank details (router.ts sayLocked 'payee_details'). */
  sayDetails: (kind: OutboundKind, text: string) => Promise<void>;
}

/** Returns true when the message was a "remind Jay to pay me" ask and has been answered. See the top of the file. */
export async function remindTurn(state: UserState, raw: string, c: RemindTurnCtx): Promise<boolean> {
  if (!splitOn() || !raw || c.linking || state.flow || state.profile.paused || state.profile.stopped) return false;
  const ask = parseRemindAsk(raw);
  if (!ask) return false;
  const all = owedBy(state, ask.name, c.now, c.deps.baseUrl ?? 'http://localhost:4400');
  if (all.length === 0) {
    // "tell jay to pay me back" with nothing open is the request it was before (actionWords.ts); "nudge jay" about someone Stash has
    // no record of, or a shop ("chase amazon"), is routed as before.
    if (/^(?:tell|ask) /.test(normaliseText(raw).replace(LEAD, ''))) return false;
    if (looksLikeAShop(state, ask.name) || (!ask.sure && !knownPerson(state, ask.name))) return false;
    await c.say('reply', copy.nothingOwed(displayName(ask.name), requestsOn()));
    return true;
  }
  const items = narrowed(all, ask);
  const shown = items.slice(0, copy.REMIND_MAX_ITEMS);
  const name = displayName(shown[0].name);
  await c.say('reply', copy.remindLine(name, shown, items.length - shown.length));
  const forward = copy.remindForward(name, shown);
  await (shown.some((i) => i.link) ? c.sayDetails('reply', forward) : c.say('reply', forward));
  return true;
}
