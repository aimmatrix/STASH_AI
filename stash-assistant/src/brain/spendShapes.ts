// Terra round 3 (20 Nov 2026, FINDINGS-ROUND3 S5): more everyday ways people word a spend that the rules did not read, said again in the
// plain form they read surely ("spent £43.20 on parts at screwfix"), so every check on a spend (amount cap, same bank payment, the dated
// rule, undo) applies unchanged:
//   "coffee and a croissant came to 6.40", "the shop set me back 23"           -> spent £6.40 on coffee and a croissant
//   "screwfix 43.20 for parts", "b&q 30 for paint"                              -> spent £43.20 on parts at screwfix
//   "van insurance 89 went out", "89 went out for van insurance"                -> spent £89 on van insurance
//   "paid the flatmate 25 for the electric", "gave my mate 10 for petrol"       -> spent £25 on electric
//   "bought a birthday card for £3.50 and sent her £20 in it"                   -> spent £3.50 on birthday card and £20 on a gift
// Pure. The router uses it where it uses plainWords.ts (never while a question waits for a typed answer).
// FAIL-SAFE (a user's sentence): anything these shapes do not match whole is null and read exactly as before.
import { guessCategory } from './intents';

/** A figure as typed: "6.40", "£6.40", "43", "1,250", "6.40 quid". */
const FIG = '£?(\\d{1,3}(?:,\\d{3})+(?:\\.\\d{1,2})?|\\d{1,6}(?:\\.\\d{1,2})?)(?:\\s?(?:quid|pounds?))?';
/** A thing: one to five words, no figure. */
const THING = "([a-z][a-z'&-]*(?:\\s+[a-z][a-z'&-]*){0,4}?)";
const OPENER = /^(?:(?:so|ok|okay|right|oh|um|erm|also|and|then|btw|just|ugh|well)\s+)+/;
const TAIL = /\s+(?:today|this morning|just now|earlier|earlier today|ugh|lol|btw|smh|sadly|again|too|as well|innit|mate|x+)$/;

/** Never what was bought: money in or out, a person, a time, a goal, a reply word. */
const NOT_A_THING = /\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|tues|wed|thu|thurs|fri|sat|sun|weekend|tonight|morning|night|it|that|this|they|which|me|you|him|her|them|us|week|weeks|month|months|year|years|day|days|today|tonight|yesterday|tomorrow|savings?|goal|pot|isa|budget|limit|left|back|owe|owes|owed|wages?|salary|income|refund|cash|pocket money|interest|each|per|yes|no|what|how|why|when|which|who)\b/;
/** People a payment can go to that are no shop: "the flatmate", "my mate", "my landlord". */
const PERSON = '(?:(?:the|my|our)\\s+)?(?:flatmate|housemate|roommate|mate|friend|pal|landlord|landlady|boss|brother|sister|mum|mom|dad|nan|gran|cousin|partner|boyfriend|girlfriend|neighbour|neighbor|colleague|bro|sis|son|daughter|kid|niece|nephew|uncle|aunt|auntie|grandma|grandad|grandpa|wife|husband)';
/** Family and friends money is handed to ("gave my brother 20 cash"): the person, never a shop. Only with "my" or "the". */
const GIVEN_TO = '(?:my|the|our)\\s+(?:little\\s+|big\\s+|younger\\s+|older\\s+)?(flatmate|housemate|roommate|mate|friend|pal|brother|sister|mum|mom|dad|nan|gran|cousin|partner|boyfriend|girlfriend|neighbour|neighbor|colleague|son|daughter|kid|kids|niece|nephew|uncle|aunt|auntie|grandma|grandad|grandpa|wife|husband)';
/** Cards and meters people put money on ("put 50 on my oyster", "topped up the gas meter 20"): a spend, never a goal top-up. */
const TOP_UP_ON = '(oyster(?:\\s+card)?|travel\\s?card|bus\\s+pass|bus\\s+card|train\\s+card|tfl|metro\\s+card|(?:gas|electric|electricity|leccy|prepay|prepayment)(?:\\s+(?:meter|key|card))?|meter|(?:gas|electric|leccy)\\s+key|phone|phone\\s+credit|sim|mobile|starbucks(?:\\s+card)?|costa(?:\\s+card)?|parking(?:\\s+app)?|ringgo|paybyphone|school\\s+dinners?|dinner\\s+money|lunch\\s+card|laundry(?:\\s+card)?|steam(?:\\s+wallet)?|xbox|playstation|psn|roblox|fortnite)';
/** When it was, as said at the end ("yesterday", "last night"): kept, so the spend goes on that day. */
const WHEN_SAID = '(?:\\s+(yesterday|last night|yesterday (?:morning|afternoon|evening)|this morning|today|earlier|earlier today|tonight|just now))?';
/** People a gift can go to. */
const GIFT_TO = '(?:her|him|them|my\\s+[a-z]+|the\\s+[a-z]+)';

/** Shops and suppliers people name with a figure and what it was for ("b&q 30 for paint", "halfords 25 for wipers"). */
const SHOPS = /^(?:screwfix|toolstation|wickes|b&q|b and q|homebase|halfords|ikea|argos|amazon|ebay|currys|boots|superdrug|primark|tesco|asda|aldi|lidl|sainsburys|sainsbury's|morrisons|waitrose|co-?op|iceland|m&s|poundland|b&m|the range|dunelm|travis perkins|jewson|selco|wilko|costco|makro|booker|shell|bp|esso|texaco|plumbase|city plumbing|cef|edmundson|euro car parts|machine mart)$/;
const money = (fig: string): string => `£${fig.replace(/,/g, '')}`;
const plainThing = (raw: string): string | null => {
  const w = raw.trim().replace(/^(?:the|a|an|some|my|our)\s+/, '');
  if (!w || NOT_A_THING.test(w) || /\d/.test(w)) return null;
  return w;
};

export function everydaySpendWording(raw: string, normalise: (s: string) => string): string | null {
  if (/\?/.test(raw ?? '')) return null;
  let t = normalise(raw ?? '').replace(/[.!]+$/, '').trim().replace(OPENER, '');
  for (let i = 0; i < 2; i++) t = t.replace(TAIL, '').trim();
  if (!t || /^(?:yes|yeah|yep|no|nah|nope|ok|okay)\b/.test(t)) return null;
  let m: RegExpMatchArray | null;

  // "bought a birthday card for my granddaughter for £3.50 and sent her £20 in it": the card and the money given in it, both spent.
  m = t.match(new RegExp(`^(?:i\\s+)?(?:also\\s+|just\\s+)?(?:bought|got|picked up)\\s+(?:a\\s+|an\\s+|some\\s+)?${THING}(?:\\s+for\\s+${GIFT_TO})?\\s+for\\s+${FIG}\\s+(?:and|&)\\s+(?:i\\s+)?(?:sent|gave|put|popped|stuck|added|slipped|included)\\s+(?:${GIFT_TO}\\s+)?${FIG}(?:\\s+(?:cash|in cash))?\\s+(?:in|inside|with)\\s+(?:it|the card|there)$`));
  if (m) {
    const thing = plainThing(m[1]);
    if (thing) return `spent ${money(m[2])} on ${thing} and ${money(m[3])} on a gift`;
  }

  // "coffee and a croissant came to 6.40", "the big shop set me back 84", "dinner cost me 30", "tesco totalled 23.50"
  m = t.match(new RegExp(`^(?:(?:the|my|our)\\s+)?${THING}\\s+(?:came to|came out at|cost me|set me back|totalled|totaled|added up to|ran me|was in total|cost in total)\\s+(?:about\\s+|around\\s+|like\\s+|roughly\\s+)?${FIG}$`));
  if (m) {
    const thing = plainThing(m[1]);
    if (thing) return `spent ${money(m[2])} on ${thing}`;
  }

  // "van insurance 89 went out", "89 went out for van insurance", "the gas came out today 40", "netflix 10.99 came out"
  m = t.match(new RegExp(`^(?:(?:the|my|our)\\s+)?${THING}\\s+(?:of\\s+)?${FIG}\\s+(?:went out|came out|has gone out|has come out|was taken|got taken|left my account)(?:\\s+of my (?:account|bank))?$`))
    ?? t.match(new RegExp(`^(?:(?:the|my|our)\\s+)?${THING}\\s+(?:went out|came out|has gone out|has come out)\\s+(?:at\\s+|for\\s+)?${FIG}$`));
  if (m) {
    const thing = plainThing(m[1]);
    if (thing) return `spent ${money(m[2])} on ${thing}`;
  }
  m = t.match(new RegExp(`^${FIG}\\s+(?:went out|came out|has gone out|left my account)\\s+(?:for|on)\\s+(?:the\\s+|my\\s+)?${THING}$`));
  if (m) {
    const thing = plainThing(m[2]);
    if (thing) return `spent ${money(m[1])} on ${thing}`;
  }

  // "screwfix 43.20 for parts", "b&q 30 for paint", "amazon 12.99 for a charger": the shop, the figure, what for.
  m = t.match(new RegExp(`^([a-z][a-z'&-]*(?:\\s+[a-z][a-z'&-]*)?)\\s+${FIG}\\s+(?:for|on)\\s+(?:a\\s+|an\\s+|some\\s+|the\\s+|my\\s+)?${THING}$`));
  // ("diesel 70 for work", "parts 43 for the job": a work cost, said so; the router leaves it out and asks.)
  if (m && /^(?:work|(?:the |a |my )?(?:[a-z]+ )?(?:job|van|business|client|customer))$/.test(m[3].trim()) && plainThing(m[1]) && !new RegExp(`^${PERSON}$`).test(m[1])) {
    return `spent ${money(m[2])} on ${plainThing(m[1])} for work`;
  }
  // (Only a shop said as one: a figure to the penny, or a shop people name this way. "jay 20 for dinner" may be Jay paying: read as typed.)
  if (m && (/\.\d{2}$/.test(m[2]) || SHOPS.test(m[1])) && !new RegExp(`^${PERSON}$`).test(m[1]) && !/^(?:spent|paid|got|gave|sent|owe|owes|lent|made|earned|saved|put|i|we|it|that|this|another|about|around|like)$/.test(m[1].split(' ')[0])) {
    const shop = plainThing(m[1]);
    const thing = plainThing(m[3]);
    if (shop && thing) return `spent ${money(m[2])} on ${shop} ${thing}`;
  }

  // Terra round 4 (H2): "bought tyres for the car 180 yesterday", "ordered a new kettle 25", "picked up paint for the bathroom 30": the
  // thing, maybe who or what it was for, then the figure. Logged at once (the day kept), never read back.
  const day = (w: string | undefined): string => (w && /^(?:yesterday|last night|yesterday )/.test(w) ? ' yesterday' : '');
  m = t.match(new RegExp(`^(?:i\\s+)?(?:just\\s+)?(bought|ordered|purchased|picked up|got|grabbed)\\s+(?:a\\s+|an\\s+|some\\s+|the\\s+|my\\s+|new\\s+|a\\s+new\\s+)?${THING}((?:\\s+for\\s+(?:the|my|our|a)\\s+[a-z][a-z'&-]*(?:\\s+[a-z][a-z'&-]*)?)?)\\s+(?:for\\s+)?${FIG}${WHEN_SAID}$`));
  if (m) {
    const thing = plainThing(m[2]);
    const forWhat = m[3].trim();
    // ("got wages 500", "got tips 40": "got" only with something people buy, never money in.)
    const bought = m[1] !== 'got' && m[1] !== 'grabbed' || (thing && guessCategory(thing) !== 'Other');
    const forPerson = new RegExp(`^for\\s+${GIVEN_TO}$`).test(forWhat);
    // ("bought tyres for work 180", "picked up parts for the job 43": a work cost, said the way the router leaves one out and asks.)
    const work = /^(.+?)\s+for\s+(?:work|(?:the|a|my)\s+(?:job|client|customer|business|van))$/.exec(thing ?? '') ?? (/^for\s+(?:work|(?:the|a|my)\s+(?:job|client|customer|business|van))$/.test(forWhat) ? [thing, thing] : null);
    if (thing && work?.[1] && plainThing(work[1])) return `spent ${money(m[4])} on ${plainThing(work[1])} for work${day(m[5])}`;
    if (thing && bought && !/\b(?:paid|refund|back|change|cash|tips?|wages?|salary)\b/.test(thing) && !forPerson && !/\b(?:work|job|business|client|van)\b/.test(forWhat)) {
      return `spent ${money(m[4])} on ${thing}${forWhat ? ` ${forWhat}` : ''}${day(m[5])}`;
    }
  }
  // "put 50 on my oyster", "topped up my oyster 30", "put a tenner on the gas meter", "30 on my oyster": money on a card or meter.
  {
    const a = t.match(new RegExp(`^(?:i\\s+)?(?:just\\s+)?(?:put|stuck|loaded|added|chucked|popped)\\s+${FIG}\\s+(?:on|onto)\\s+(?:my|the|our)\\s+${TOP_UP_ON}${WHEN_SAID}$`));
    const b = a ? null : t.match(new RegExp(`^(?:i\\s+)?(?:just\\s+)?(?:topped up|top up|topped-up|loaded|recharged)\\s+(?:my|the|our)\\s+${TOP_UP_ON}\\s+(?:with\\s+|by\\s+)?${FIG}${WHEN_SAID}$`));
    if (a) return `spent ${money(a[1])} on ${a[2]}${day(a[3])}`;
    if (b) return `spent ${money(b[2])} on ${b[1]}${day(b[3])}`;
  }
  // "gave my brother 20 cash", "handed my mum a tenner", "sent my sister 15": money given to family or a friend, logged at once with who
  // it went to (undo takes it back; "he owes me it" saves it as owed instead).
  m = t.match(new RegExp(`^(?:i\\s+)?(?:just\\s+)?(?:gave|handed|slipped|bunged)\\s+${GIVEN_TO}\\s+${FIG}(?:\\s+(?:in\\s+)?cash)?${WHEN_SAID}$`));
  if (m) return `spent ${money(m[2])} on ${m[1]}${day(m[3])}`;

  // "paid the flatmate 25 for the electric", "gave my mate 10 for petrol", "sent my landlord 650 for rent": money to a person for a thing.
  m = t.match(new RegExp(`^(?:i\\s+)?(?:just\\s+)?(?:paid|gave|sent|transferred)\\s+${PERSON}\\s+${FIG}\\s+(?:for|towards)\\s+(?:the\\s+|my\\s+|our\\s+|a\\s+|some\\s+)?${THING}$`));
  if (m) {
    const thing = plainThing(m[2]);
    if (thing) return `spent ${money(m[1])} on ${thing}`;
  }
  return null;
}

/** The person word a "paid the flatmate 25 for…" text names ("flatmate"), so the router can leave it to an owe that is open for them. */
export function paidPersonWord(raw: string, normalise: (s: string) => string): string | null {
  const m = normalise(raw ?? '').match(new RegExp(`^(?:i\\s+)?(?:just\\s+)?(?:paid|gave|sent|transferred)\\s+(${PERSON})\\s`));
  return m ? m[1].replace(/^(?:the|my|our)\s+/, '') : null;
}

/** One person, as a word: "my flatmate", "jay", "my sister". */
const ONE_PERSON = "((?:my |the |our )?[a-z][a-z'-]{1,20})";

/**
 * "ordered dominos 22 split with my flatmate", "dominos 22 split with jay", "got a taxi 18 and split it with my sister": a bill they paid
 * and split with one person, said the way the split code reads it ("split £22 dominos with my flatmate"). Null for anything else.
 */
export function oneSplitWording(raw: string, normalise: (s: string) => string): string | null {
  if (/\?/.test(raw ?? '')) return null;
  const t = normalise(raw ?? '').replace(/[.!]+$/, '').trim().replace(OPENER, '');
  const m = t.match(new RegExp(`^(?:i\\s+)?(?:just\\s+)?(?:(?:ordered|got|bought|had|paid for|paid)\\s+)?(?:a\\s+|an\\s+|some\\s+|the\\s+)?${THING}\\s+(?:for\\s+)?${FIG}\\s+(?:and\\s+)?(?:we\\s+)?(?:split|shared|halved|going halves)(?:\\s+(?:it|that|the bill|the cost))?\\s+(?:with|between me and|between us,? me and)\\s+${ONE_PERSON}$`));
  if (!m) return null;
  const thing = plainThing(m[1]);
  if (!thing || /^(?:split|bill|total)$/.test(thing)) return null;
  return `split ${money(m[2])} ${thing} with ${m[3]}`;
}

/** Work that pays: "a boiler fix", "the bathroom job", "a shift", "a client". */
const WORK = /\b(?:job|jobs|fix|repair|install|installation|fit|fitting|gig|shift|work|callout|call out|call-out|contract|client|customer|commission|tips?|service|clean|survey|delivery|deliveries|lesson|session|booking|order|sale)\b/;

/**
 * Terra round 3 (S5): money in from work, said the self-employed way: "another 250ish cash from a boiler fix", "got 1.5k for the bathroom
 * job", "made 80 in tips", "earned 2k on a job today, not spent". Said as "got paid £250 cash for a boiler fix", which the rules read as
 * money coming in (never a spend). Null for anything else.
 */
export function workIncomeWording(raw: string, normalise: (s: string) => string): string | null {
  if (/\?/.test(raw ?? '')) return null;
  const t = normalise(raw ?? '').replace(/[.!]+$/, '').trim().replace(OPENER, '').replace(/(?:\s+(?:not spent|not spending|lol|yay|today|tonight|this week|this morning|nice|get in|x+))+$/, '');
  const m = t.match(new RegExp(`^(?:another\\s+|got\\s+(?:another\\s+)?|made\\s+(?:another\\s+)?|earned\\s+(?:another\\s+)?|took\\s+(?:in\\s+)?|received\\s+|pulled in\\s+|brought in\\s+|been paid\\s+|got paid\\s+)(?:about\\s+|around\\s+|like\\s+|roughly\\s+)?£?(\\d{1,3}(?:,\\d{3})+|\\d{1,6}(?:\\.\\d{1,2})?k?)(?:ish|\\s?quid|\\s?pounds?)?(\\s+(?:in\\s+)?cash(?:\\s+in\\s+hand)?)?\\s+(?:from|for|on|in)\\s+(?:a\\s+|an\\s+|the\\s+|another\\s+|some\\s+)?([a-z][a-z' -]{1,30})$`));
  // ("got £200 for my car repair": paid for theirs, or given money for it? Not said: read as typed, never money in.)
  if (!m || !WORK.test(m[3]) || /^(?:my|his|her|our|their)\b/.test(m[3])) return null;
  const fig = m[1].replace(/,/g, '');
  return `got paid £${fig}${m[2] ? ' in cash' : ''} for ${m[3].trim()}`;
}

/** The money-in text was cash in hand. */
export const CASH_IN_HAND = /\bcash\b|\bin hand\b/;
/** The money-in text was a gift. */
export const GIFT_IN = /\b(?:gave me|gift|present|birthday|christmas|xmas|for my (?:birthday|bday)|bday)\b/;
