// Wording for Atlas search in the chat (task 10.1). Same rules as the rest of copy: pure functions, every figure comes in as an
// argument, one '?' at most, kind plain words, no shame words. Nothing here is written by a model: the result is composed from
// the checked offers and the engine's own figure (rule A, BUILD-LOOP-RESUME-4).
import type { Pence } from '../types';
import { formatDayMonth } from '../clock';
import { formatExact } from '../money';
import { FIND_LIMIT, bold, checkMessage, money } from './format';

/** The offer at the end of a "can I afford it" answer that fits (asked once per item, through the ledger). */
export const FIND_OFFER_LINE = 'Want me to find some?';

/** The first of the two replies: sent at once, before the search runs. */
export function lookingNow(): string {
  return 'Looking now.';
}

/** An item Stash will not search for (adult products). Advice never gets here: it gets the usual "can't advise" line. */
export function findBlocked(): string {
  return "That's not something I can look for, sorry.";
}

/** The sentence asked for a search but named nothing to search for. */
export function findWhat(): string {
  return 'What should I look for? Try "find me running shoes under £60".';
}

/** A typed limit that could not be read whole ("under £ 1 500", "£10-ish"). No limit is guessed. */
export function findUnclearAmount(): string {
  return 'I couldn\'t read that limit. Try "under £60" or "£30 to £50".';
}

/** Not a UK pound account: search only covers UK shops for now. */
export function findOnlyUk(): string {
  return 'I can only search UK shops in pounds for now.';
}

/** Search is switched off, has no key, has no model to read pages, or is paused after a provider error. */
export function findOff(): string {
  return "I can't search shops right now. Try again later.";
}

/** The person's own daily count is spent. */
export function findQuotaUsed(): string {
  return "That's all the searching I can do for you today. Try again tomorrow.";
}

/** The search failed on our side (the person's count was given back). */
export function findFailed(): string {
  return "I couldn't reach the shops just now. Try again in a bit.";
}

/** Nothing passed the checks: one line and one suggestion, never a made-up option. `cap` is the limit the person typed, if any. */
export function findNothing(i: { cap: Pence | null; inclusive?: boolean }): string {
  return i.cap !== null
    ? `Nothing ${i.inclusive ? 'up to' : 'under'} ${money(i.cap)} passed my checks, so I won't guess. A higher limit might find some.`
    : 'Nothing I found passed my checks, so I won\'t guess. A plainer name, like "air fryer", might find some.';
}

/** One checked option. `price` is the amount the page text shows (evidence.priceText), `seen` the day the page was read (YYYY-MM-DD),
 *  `total` item + delivery + fees when every part is confirmed, else null. */
export interface FindOptionView {
  title: string;
  price: Pence;
  shop: string;
  url: string;
  seen: string;
  delivery: 'free' | 'extra' | 'unknown';
  total: Pence | null;
}

const MAX_TITLE = 60;
const MAX_SHOP = 30;

/** A title or shop name from a page, made safe to show: no line breaks, no '?', no markdown, kept short. */
export function tidyName(s: string, max: number): string {
  const one = String(s ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/[?*#|_`<>]/g, '').replace(/\s+/g, ' ').trim();
  if (one.length <= max) return one;
  const cut = one.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return `${(space > max / 2 ? cut.slice(0, space) : cut).replace(/[\s,;:.-]+$/, '')}…`;
}

/** Query words that only track the click: dropped from a shown link. Any other query word keeps the link out (see showableLink). */
const TRACKING_PARAM = /^(?:utm_[a-z_]+|gclid|gclsrc|dclid|fbclid|msclkid|mc_cid|mc_eid|ref|ref_|referrer|tag|affid|aff_id|cmpid|cm_mmc|srsltid|_ga)$/i;

/**
 * The link as it can be shown: https only, tracking words dropped. Null when anything else is left in the query: a '?' would be a
 * second question mark in the message (one '?' a message, PLAN.md 1.2 rule 3), and dropping a real query word ("variant=…") could
 * land on a different product at another price. FAIL-SAFE: that option is left out, never shown with a changed link.
 */
export function showableLink(raw: string): string | null {
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== 'https:') return null;
  for (const key of [...u.searchParams.keys()]) if (TRACKING_PARAM.test(key)) u.searchParams.delete(key);
  u.hash = '';
  const text = u.toString();
  return text.includes('?') ? null : text;
}

/** 'Quest Kettle: £14.99 at Kettle Shop, plus delivery (seen 12 Nov) https://…'. Null when the link cannot be shown. */
export function optionLine(o: FindOptionView): string | null {
  const link = showableLink(o.url);
  const title = tidyName(o.title, MAX_TITLE);
  const shop = tidyName(o.shop, MAX_SHOP);
  if (!link || !title || !shop) return null;
  const delivery = o.delivery === 'free' ? ', free delivery' : o.delivery === 'extra' ? ', plus delivery' : ', delivery not shown';
  return `${title}: ${formatExact(o.price)} at ${shop}${delivery} (seen ${formatDayMonth(o.seen)}) ${link}`;
}

/** The engine's own line: what the cheapest option, delivery included, leaves this week. Only when it fits. */
export function findLeaves(i: { left: Pence; single: boolean }): string {
  return `${i.single ? 'That' : 'The cheapest'}, with delivery, would leave you ${bold(money(i.left))} for the rest of the week.`;
}

/**
 * The second reply: up to 3 options, one per line, then the engine's leave line when every shown option has a confirmed total and the
 * cheapest fits what is left this week (`remainingWeek`, the engine's figure). Kept inside FIND_LIMIT by dropping options from the
 * end; an option line that would break a copy rule on its own (a banned word or a broken value in a page title) is left out, never
 * rewritten. Null when no option can be shown (the caller then sends findNothing).
 */
export function findResult(i: { options: FindOptionView[]; remainingWeek: Pence }): string | null {
  const lines: { o: FindOptionView; line: string }[] = [];
  for (const o of i.options) {
    const line = optionLine(o);
    // (Length is FIND_LIMIT's job below, not the 600 of an ordinary reply.)
    if (line && checkMessage(line, 'reply').filter((p) => !p.startsWith('too long')).length === 0) lines.push({ o, line });
    if (lines.length === 3) break;
  }
  for (let n = lines.length; n > 0; n--) {
    const shown = lines.slice(0, n);
    const totals = shown.map((x) => x.o.total);
    const cheapest = totals.every((t): t is Pence => t !== null) ? Math.min(...totals) : null;
    const left = cheapest !== null && i.remainingWeek > 0 && i.remainingWeek - cheapest >= 0 ? i.remainingWeek - cheapest : null;
    const head = n === 1 ? 'Here is one I found:' : `Here are ${n} I found:`;
    const text = [head, ...shown.map((x) => x.line), ...(left !== null ? [findLeaves({ left, single: n === 1 })] : [])].join('\n');
    if (text.length <= FIND_LIMIT) return text;
  }
  return null;
}
