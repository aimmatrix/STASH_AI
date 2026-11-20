// Terra round 3 (S2, 20 Nov 2026): "screwfix 43.20 for parts" got "I can't log that amount for you" and "spent 20 of the cash on lunch"
// got "I cannot log that cash spend". A text with one amount and a thing in it, that nothing before (the rules, a flow, a model's own
// read) took, is a spend said in words nobody planned for. It is never refused: it ends in one read-back, "Log £43.20 on parts at Screwfix?
// Reply yes or no.", and only a yes logs it (router.ts askBeforeSaving).
//
// FAIL-SAFE (a user's sentence): anything that may be money in, owed, split, saved, moved, a plan, a question, a negation or a "what if"
// is never offered as a spend here: null, and the text goes on exactly as before. Pure: reads the text only.
import type { IsoDay, Pence } from '../types';
import { amountOf, normaliseText, spendDayIn } from './rules';
import { spendVerdict } from './spendClause';

/** Words that make the text something other than money spent. */
const NOT_A_SPEND = new RegExp([
  String.raw`\b(?:paid me|pay me|pays me|got paid|get paid|getting paid|be paid|earn\w*|made|make|income|salary|wages?|pension|benefits?|universal credit|loan|gave me|give me|gives me|given me|sent me|send me|sends me|owes?|owed|owing|lent|lend|lending|borrow\w*|split\w*|halves|go halves|back from|paid back|pay back|pays back|refund\w*|won|winnings|win|transfer\w*|moved?|moving|sav(?:e|ed|es|ing|ings)|goal|target|towards?|put (?:away|aside|by)|set aside|afford|budget|need|needs|took out|take out|taking out|withdr\w*|cashpoint|atm|cash ?back|top(?:ped)? ?up|deposit\w*|sold|sell\w*|selling|invoice\w*|charge (?:them|him|her|a customer)|quoted?|quote)\b`,
  // A plan, a wish or a "what if": nothing was spent yet.
  String.raw`\b(?:if|would|might|could|should|thinking|planning|plan|gonna|going to|want|wanna|wants|hoping|maybe|might|later|tomorrow|next (?:week|month)|every (?:week|month|day)|a (?:week|month|day)|per (?:week|month|day)|each (?:week|month|day))\b`,
].join('|'));

/** Questions and replies: never a spend said in passing. */
const QUESTION = /\?|^(?:what|whats|what's|when|where|which|who|why|how|can|could|should|would|is|are|am|do|does|did|will|tell|show|give|any|have|has)\b/;
/** A clock time or a date: the figure is not money ("at 7.30", "on the 15th", "3 weeks"). */
const TIME_OR_DATE = /\b(?:at|by|before|after|till|until|around|from) \d{1,2}(?:[.:]\d{2})?\b(?! ?(?:quid|pounds?|p\b))|\b\d{1,2}(?:[.:]\d{2})? ?(?:am|pm|o'?clock)\b|\b\d+(?:st|nd|rd|th)\b|\b\d+ ?(?:days?|weeks?|months?|years?|hours?|mins?|minutes?|miles?|km|kg|litres?|liters?|%|percent|people|of us|mates|friends|times?|x)\b/;
/** Words that are not the thing bought. */
const FILLER = new Set(['used', 'use', 'using', 'i', 'ive', "i've", 'just', 'only', 'spent', 'spend', 'paid', 'pay', 'bought', 'buy', 'got', 'get', 'grabbed', 'grab', 'had', 'on', 'for',
  'a', 'an', 'the', 'some', 'my', 'me', 'it', 'that', 'this', 'was', 'were', 'is', 'came', 'come', 'to', 'cost', 'costs', 'costed', 'total', 'in', 'all', 'about',
  'around', 'roughly', 'like', 'ish', 'quid', 'pound', 'pounds', 'p', 'today', 'yesterday', 'tonight', 'earlier', 'now', 'btw', 'lol', 'haha', 'ugh', 'idk', 'innit',
  'tbh', 'and', 'of', 'at', 'from', 'with', 'went', 'out', 'gone', 'off', 'by', 'card', 'cash', 'so', 'oh', 'also', 'too', 'again', 'there', 'then', 'ok', 'okay',
  'right', 'well', 'yeah', 'yes', 'no', 'mate', 'bro', 'just', 'literally', 'basically', 'think', 'reckon', 'last', 'night', 'morning', 'this', 'afternoon',
  'evening', 'week', 'on', 'be', 'been', 'did', 'do', 'least']);
const NUMBER = /(?:£|₦|\$|€)?\d{1,6}(?:\.\d{1,2})?(?:k\b)?(?: ?(?:quid\b|pounds?\b|p\b))?/g;

export interface NetSpend { amount: Pence; label?: string; day?: IsoDay }

/** The one amount in the text: amountOf's, or a lone bare figure ("dominos 22", "van insurance 89 went out"). Null for none or several. */
function oneAmount(t: string, raw: string): Pence | null {
  const figures = t.match(NUMBER) ?? [];
  if (figures.length !== 1) return null;
  const m = /^(£|₦|\$|€)?(\d{1,6})(?:\.(\d{1,2}))?(k)?( ?(?:quid|pounds?|p))?$/.exec(figures[0]);
  if (!m || m[4]) return null; // ("5k run" is a distance, "1.5k" is income: never here)
  // A bare whole number straight before a thing is a count ("2 coffees", "3 pints", "5 bank accounts"), never money.
  const money = !!m[1] || m[3] !== undefined || !!m[5];
  if (!money) {
    const after = t.slice(t.indexOf(figures[0]) + figures[0].length).trim().split(' ')[0] ?? '';
    if (after && !FILLER.has(after)) return null;
  }
  const typed = amountOf(raw);
  if (typed !== null) return typed;
  const p = Number(m[2]) * 100 + (m[3] ? Number(m[3].padEnd(2, '0')) : 0);
  return p > 0 ? p : null;
}

/** "screwfix for parts" -> "parts at Screwfix"; otherwise the words left once the figure and filler are taken out, as typed. */
function labelOf(t: string, raw: string): string | undefined {
  // (Terra round 4, H2: a giving or loading word is never the thing: "gave my brother 20" is brother, "put 50 on my oyster" is oyster.)
  const words = t.replace(NUMBER, ' ').replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(Boolean).filter((w) => !GIVE_WORD.has(w));
  const kept = words.filter((w) => !FILLER.has(w));
  if (kept.length === 0 || kept.length > 5) return undefined;
  const shopFor = /^([a-z][a-z'&]+)\s+(?:£|₦|\$|€)?\d[\d.]*(?:\s?(?:quid|pounds?))?\s+(?:for|on)\s+(?:some |the |a |an )?([a-z][a-z' ]{1,30})$/.exec(t);
  const typed = (w: string): string => String(raw ?? '').match(new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i'))?.[0] ?? w;
  if (shopFor && !FILLER.has(shopFor[1])) {
    const thing = shopFor[2].trim().split(' ').filter((w) => !FILLER.has(w)).join(' ');
    const shop = typed(shopFor[1]);
    if (thing) return `${thing} at ${shop.charAt(0).toUpperCase()}${shop.slice(1)}`;
  }
  // (Terra round 4, H2: a joining word between two words of the thing stays: "tyres for the car", "sandwich and crisps".)
  const out: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (!FILLER.has(w)) { out.push(typed(w)); continue; }
    if (!/^(?:and|for|of)$/.test(w) || out.length === 0 || FILLER.has(words[i - 1] ?? 'and')) continue;
    let j = i + 1;
    while (j < words.length && /^(?:the|a|an|my|some)$/.test(words[j])) j++;
    if (j < words.length && !FILLER.has(words[j])) { out.push(...words.slice(i, j)); i = j - 1; }
  }
  return out.join(' ');
}
const GIVE_WORD = new Set(['gave', 'give', 'handed', 'hand', 'put', 'stuck', 'loaded', 'chucked', 'popped', 'topped', 'top', 'bunged', 'slipped']);

/**
 * The spend to read back, or null when the text is not plainly one: one amount, a thing (a word of three letters or more that is not
 * filler), said as done (no question, plan, negation or "what if"), and nothing in it about money in, owing, splitting or saving.
 */
export function spendNet(raw: string, today: IsoDay): NetSpend | null {
  const t = normaliseText(String(raw ?? '')).replace(/[.!]+$/, '').trim();
  if (!t || t.split(' ').length > 14 || /\?|\d\s?%/.test(String(raw)) || QUESTION.test(t) || NOT_A_SPEND.test(t) || TIME_OR_DATE.test(t)) return null;
  // (A question or a statement of how things are, anywhere in it: "and what about my goals", "my birthday is 12.05", "my rent is 650" (a
  // bill), "my mate has 5 accounts". A spend is said as done: "was", "came to", "went out".)
  if (/\b(?:what|how|when|why|where|which|whats)\b|\b(?:is|are|am|has|have got|has got|be)\b/.test(t)) return null;
  // (Someone else in it, "with sam", "for my mum": maybe a split or money for them: the rules' own menu, never this read-back.)
  if (/\b(?:with|for|to|from) (?:my )?(?:mum|mom|dad|sister|brother|nan|gran|mate|mates|friend|friends|flatmate|partner|boyfriend|girlfriend|wife|husband|son|daughter|boss|him|her|them|[a-z]+'s)\b|\bwith [a-z]+\b(?! (?:card|cash|paypal|apple pay))/.test(t) && !/\bwith (?:card|cash|my card|paypal|apple pay)\b/.test(t)) return null;
  const amount = oneAmount(t, raw);
  if (amount === null) return null;
  const v = spendVerdict(String(raw));
  if (v === 'negated' || v === 'taken_back' || v === 'not_done') return null;
  const label = labelOf(t, raw);
  if (!label || !/[a-z]{3,}/.test(label)) return null;
  const when = spendDayIn(raw, today);
  if (when === 'other') return null;
  return { amount, label, ...(when.day ? { day: when.day } : {}) };
}
