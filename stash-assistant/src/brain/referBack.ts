// Terra round 3 (20 Nov 2026, FINDINGS-ROUND3 S4): texts that refer back to something said before, in the words people actually use.
//   - a fix to a logged spend named by its thing, in any wording: "I made a mistake earlier, the butcher was £12.40 not £14.20", "it was the
//     coffee that was wrong, it was 6.90", "please change the butcher expense from £14.20 to £12.40, rather than adding another one",
//     "the butcher wasn't 14.20, it was 12.40". Each is said again as the one form the correction code reads surely ("the butcher was
//     £12.40 not £14.20", "actually the coffee was £6.90"), so which spend may change, and when Stash asks first, stay that code's.
//   - "and 4 on a monster", "plus 2.50 for a coffee", "oh and another 3 on crisps": one more spend, said straight after one.
// Pure functions on the text as normaliseText leaves it (lower case, commas before a space gone). No imports from rules.ts (it imports this).
// FAIL-SAFE (a user's sentence): anything these shapes do not match whole is null and read exactly as before.

/** An amount as typed: "£12.40", "12.40", "12 quid", "£1,200". */
const AMT = "(£?\\d{1,3}(?:,\\d{3})+(?:\\.\\d{1,2})?|£?\\d{1,6}(?:\\.\\d{1,2})?)(?:\\s?(?:quid|pounds?|p))?";
/** The thing a spend is called: one to four words. */
const THING = "([a-z][a-z'&-]*(?:\\s+[a-z][a-z'&-]*){0,3}?)";
/** Words after the thing that only say it is an entry: "the butcher expense", "the coffee one". */
const ENTRY = "(?:\\s+(?:one|spend|spending|expense|entry|item|purchase|payment|log|amount|price|cost|bill|total))?";
/** Never the name of a spend: the last thing ("it", "that"), a goal, the week's figures, a date. */
const NOT_A_LABEL = /^(?:it|that|this|which|what|there|one|the last one|last one|amount|price|cost|total|figure|number|goal|goals|pot|target|budget|limit|weekly|daily|plan|week|day|name|date|time|rent|bill|bills|mortgage|reminder|reminders|it all|everything|all|savings?|my savings|balance|income|salary|pay)$/;

/** What people say before a fix: "I made a mistake earlier", "I got it wrong", "small correction", "oops", "sorry", "no wait". */
const LEAD = new RegExp('^(?:'
  + '(?:no|nah|nope|oh|ah|ok|okay|so|sorry|soz|oops|whoops|wait|hang on|hold on|actually|um|erm|hi|hello|hey|please|pls|right|yeah|yes)'
  + '|i (?:think i |just )?(?:made|have made|\'?ve made|ve made) (?:a |an |one )?(?:little |small |slight )?(?:mistake|error|typo|boo boo)(?: there| earlier| before| just now| today| this morning)?'
  + '|i (?:got|typed|put|entered|logged|wrote|gave you) (?:it|that|one|something|the (?:wrong )?(?:amount|price|figure|number)|the wrong (?:amount|price|figure|number))(?: in)?(?: wrong(?:ly)?| incorrectly)?(?: earlier| before)?'
  + '|i messed (?:it |that |up )?(?:up )?(?:earlier|before)?|i was wrong(?: earlier| before)?'
  + '|(?:a |one )?(?:small |quick |slight |little )?(?:correction|mistake|error|typo)(?: there| earlier| on my part)?'
  + '|my (?:mistake|bad|error)|that was wrong|that\'?s wrong|thats wrong'
  + ')(?:\\s*[:,-])?\\s+(?:(?:but|so|and|because)\\s+)?');
/** What people say after it: "rather than adding another one", "instead of a new one", "please", "sorry". */
const TAIL = /\s+(?:(?:rather than|instead of|not) (?:adding|logging|making|putting in|a new|another|a second)\b.*|(?:don'?t|dont|do not) (?:add|log) (?:a new|another|a second)\b.*|instead|please|pls|thanks|thank you|ta|sorry|soz|my bad|lol|cheers|x+)$/;

function cleanLabel(raw: string): string | null {
  const w = raw.replace(/^(?:the|my|that|this|a|an)\s+/, '').trim();
  if (!w || NOT_A_LABEL.test(w) || /\d/.test(w) || w.split(' ').length > 4) return null;
  // (Never a clause: "for the taxi it", "was wrong".)
  if (/^(?:for|on|at|to|in|of|by)\b/.test(w) || /\b(?:it|was|is|were|should|be|been|but|i)\b/.test(w)) return null;
  return w;
}

const fig = (a: string): string => (a.startsWith('£') ? a : `£${a}`);

/**
 * A fix to a logged spend named by its thing, said again as "the <thing> was £N not £M" (both amounts said) or "actually the <thing> was
 * £N" (marked as a fix). Null when the text is not plainly that. `t` is the text as normaliseText leaves it.
 */
export function fixByNameCanon(t0: string): string | null {
  let t = t0.replace(/[.!]+$/, '').trim();
  // ("I entered the wrong amount for the taxi, it was £14": the lead names the thing, so it is read before the leads come off.)
  const typed = t.replace(/^(?:(?:oh|ah|sorry|soz|oops|whoops|so|ok|okay|um|erm|hi|hey)\s+)+/, '').replace(TAIL, '');
  const wrongFor = typed.match(new RegExp(`^i (?:typed|put|entered|logged|wrote|gave you) (?:in |down )?(?:the )?wrong (?:amount|price|figure|number|total) (?:for|on) (?:the |my |that )?${THING}${ENTRY}(?: (?:it|that))? (?:was|is|should be|should have been|should'?ve been|was actually|it'?s|its) ${AMT}$`));
  if (wrongFor) { const label = cleanLabel(wrongFor[1]); if (label) return `actually the ${label} was ${fig(wrongFor[2])}`; }
  let marked = false;
  for (let i = 0; i < 4; i++) {
    const next = t.replace(LEAD, '').trim();
    if (next === t || !next) break;
    t = next;
    marked = true;
  }
  for (let i = 0; i < 3; i++) t = t.replace(TAIL, '').trim();
  const say = (thing: string, to: string, from?: string): string | null => {
    const label = cleanLabel(thing);
    if (!label) return null;
    return from ? `the ${label} was ${fig(to)} not ${fig(from)}` : `actually the ${label} was ${fig(to)}`;
  };
  let m: RegExpMatchArray | null;
  // "it was the coffee that was wrong, it was 6.90", "the coffee one is wrong, should be 6.90", "coffee was wrong it should have been £6.90"
  m = t.match(new RegExp(`^(?:it was |it'?s |its )?(?:the |my |that )?${THING}${ENTRY}(?: that)? (?:was|is|were|are) (?:wrong|incorrect|off|a typo|a mistake|not right)(?: amount)?(?:\\s+(?:it|that|this|which))?(?:\\s+(?:was|is|should be|should have been|should'?ve been|shouldve been|was actually|is actually|it'?s|its|=|meant to be|was meant to be))?\\s+${AMT}(?: not ${AMT})?$`));
  if (m) return say(m[1], m[2], m[3]);
  // "change the butcher expense from £14.20 to £12.40", "can you update the coffee to 6.90", "make the lunch 16", "set the taxi to 12"
  m = t.match(new RegExp(`^(?:(?:can|could|would) you |can u |could u |pls |please |i need you to |i want to |i'?d like to |id like to )?(?:please |kindly )*(?:change|update|correct|fix|amend|edit|make|set|alter|adjust|switch)(?: the amount (?:of|for|on))? (?:the |my |that |this )?${THING}${ENTRY}(?: (?:from|that was|which was|at) ${AMT})? (?:to|into|be|so it'?s|so its|as)\\s+${AMT}$`));
  if (m) return say(m[1], m[3], m[2]);
  // "make the lunch 16" (no "to")
  m = t.match(new RegExp(`^(?:please |pls )?make (?:the |my |that )${THING}${ENTRY} ${AMT}$`));
  if (m) return say(m[1], m[2]);
  // "the butcher wasn't 14.20, it was 12.40", "the coffee wasn't £6.40 it was £6.90"
  m = t.match(new RegExp(`^(?:the |my |that )?${THING}${ENTRY} (?:wasn'?t|was not|isn'?t|is not|weren'?t) ${AMT}(?: it| that)? (?:was|is|it'?s|its|should be) ${AMT}$`));
  if (m) return say(m[1], m[3], m[2]);
  // "the butcher should have been £12.40 (not £14.20)", "the coffee was meant to be 6.90"
  m = t.match(new RegExp(`^(?:the |my |that )?${THING}${ENTRY} (?:should be|should have been|should'?ve been|shouldve been|was meant to be|is meant to be|was supposed to be|was actually|is actually|was really|actually was|actually cost) ${AMT}(?: not ${AMT})?$`));
  if (m) return say(m[1], m[2], m[3]);
  // "I typed 14.20 for the butcher but it was 12.40", "i put 20 for the taxi, should be 12"
  m = t.match(new RegExp(`^i (?:typed|put|entered|logged|wrote|said|put in|put down|gave you) (?:in |down )?${AMT} (?:for|on) (?:the |my |that )?${THING}${ENTRY}(?: but| when| and)? (?:it was|it'?s|its|it should be|it should have been|should be|should have been|it was actually|was actually) ${AMT}$`));
  if (m) return say(m[2], m[3], m[1]);
  // "I entered the wrong amount for the taxi, it was £14", "i put the wrong price on the coffee should be 6.90"
  m = t.match(new RegExp(`^i (?:typed|put|entered|logged|wrote|gave you) (?:in |down )?(?:the )?wrong (?:amount|price|figure|number|total) (?:for|on) (?:the |my |that )?${THING}${ENTRY}(?: (?:it|that))? (?:was|is|should be|should have been|was actually|it'?s|its) ${AMT}$`));
  if (m) return say(m[1], m[2]);
  // "that coffee was 6.90 not 6.40", "my lunch was 12 not 15": both amounts say it is a fix.
  m = t.match(new RegExp(`^(?:the |my |that )${THING}${ENTRY} (?:was|is|cost|came to) ${AMT} not ${AMT}$`));
  if (m) return say(m[1], m[2], m[3]);
  // With a fix said first ("I made a mistake earlier, the butcher was £12.40 not £14.20", "oops butcher was 12.40"): the plain form.
  if (marked) {
    m = t.match(new RegExp(`^(?:the |my |that )?${THING}${ENTRY} (?:was|is|cost|came to|were) ${AMT}(?: not ${AMT})?$`));
    if (m) return say(m[1], m[2], m[3]);
  }
  return null;
}

/**
 * "and 4 on a monster", "plus £2.50 for a coffee", "oh and another 3 on crisps", "also 1.20 on a kitkat": one more spend said as a follow-on
 * to the one just logged. Returned as "spent £4 on a monster". Only the follow-on shapes (a joining word first, then an amount and what
 * on); the router uses it only straight after a spend was logged.
 */
export function moreSpendWording(t0: string): string | null {
  const t = t0.replace(/[.!]+$/, '').trim();
  const m = t.match(new RegExp(`^(?:(?:oh|ah|oops|and|plus|also|then|oh and|ah and|and also|and then|forgot|i forgot|oh i forgot|&)\\s+)+(?:i\\s+)?(?:(?:spent|paid|got|bought|grabbed|had)\\s+)?(?:another\\s+|a further\\s+|an extra\\s+)?${AMT}\\s+(?:more\\s+)?(?:on|for|at)\\s+(?:a |an |some |the |my )?${THING}(?:\\s+(?:too|as well|aswell|also|and all))?$`));
  // "also grabbed a coffee for 3", "and a 4 quid monster": the thing first, or the figure inside.
  const alt = m ? null : t.match(new RegExp(`^(?:(?:oh|ah|and|plus|also|then|oh and|and also|and then)\\s+)+(?:i\\s+)?(?:(?:grabbed|got|bought|had|picked up)\\s+)?(?:a\\s+|an\\s+|some\\s+)?${THING}\\s+for\\s+${AMT}$`))
    ?? t.match(new RegExp(`^(?:(?:oh|ah|and|plus|also|then|oh and|and also|and then)\\s+)+(?:a\\s+|an\\s+)${AMT}\\s+${THING}$`));
  if (alt) {
    const [thingA, figA] = /^\d|^£/.test(alt[1]) ? [alt[2], alt[1]] : [alt[1], alt[2]];
    if (/^(?:it|that|this|them|me|you|him|her|us|savings?|goal|pot|week|month)$/.test(thingA.trim())) return null;
    return `spent ${fig(figA)} on ${thingA.trim()}`;
  }
  if (!m) return null;
  const thing = m[2].trim();
  if (/^(?:it|that|this|them|me|you|him|her|us|top|savings?|my savings|goal|pot)$/.test(thing) || /\b(?:a week|a month|each|per)\b/.test(thing)) return null;
  return `spent ${fig(m[1])} on ${thing}`;
}

/** Words that say a figure is a guess: "like", "about", "idk", "i think". */
const GUESS_LEAD = '(?:(?:like|about|around|roughly|maybe|probably|prob|approx|approximately|somewhere around|something like|i think|i reckon)\\s+)*';
const GUESS_TAIL = /(?:\s+(?:idk|i dunno|dunno|i think|i reckon|or something|or so|ish|maybe|probably|cant remember|can'?t remember|not sure|lol|tbh|i forget|forgot))+$/;

/**
 * "spent like 15 or 16 on lunch idk", "lunch was 15-16 quid", "paid about 15/16 for lunch": a spend whose amount is one of two close
 * figures. Said again as the higher one ("spent £16 on lunch"), so it is logged at once and never undercounted; "make that 15" then fixes
 * it as any just-logged spend. Only two figures close together (at most £2 or a tenth apart): "spent 10-15 on lunch" is still asked about.
 */
export function rangeSpendWording(t0: string): string | null {
  const t = t0.replace(/[.!]+$/, '').trim().replace(GUESS_TAIL, '').trim();
  const pair = `${GUESS_LEAD}£?(\\d{1,4}(?:\\.\\d{1,2})?)\\s*(?:or|-|/|to|or maybe|maybe)\\s*£?(\\d{1,4}(?:\\.\\d{1,2})?)(?:\\s?(?:quid|pounds?|ish))?`;
  const m = t.match(new RegExp(`^(?:i\\s+)?(?:just\\s+)?(?:(?:spent|paid|blew|dropped)\\s+)?${pair}\\s+(?:on|for|at)\\s+(?:a |an |some |the |my )?${THING}$`))
    ?? t.match(new RegExp(`^(?:(?:the|my)\\s+)?${THING}\\s+(?:was|cost|cost me|came to)\\s+${pair}$`));
  if (!m) return null;
  const first = /^\d/.test(m[1]) ? 1 : 2;
  const lo = Number(m[first]);
  const hi = Number(m[first + 1]);
  const thing = (first === 1 ? m[3] : m[1]).trim();
  // (Two figures a pound or two apart, "15 or 16": the higher. Further apart, "10-15", it is a guess: asked, as before, never logged.)
  if (!(hi > lo) || lo <= 0 || hi - lo > Math.max(2, hi * 0.1)) return null;
  if (/^(?:it|that|this|them|savings?|goal|pot|rent|bills?)$/.test(thing)) return null;
  const shown = Number.isInteger(hi) ? String(hi) : hi.toFixed(2);
  return `spent £${shown} on ${thing}`;
}

/** What a text with a pronoun for a person says (Terra round 3, S4). */
export type PronounRead = { kind: 'paid_me' } | { kind: 'i_paid' } | { kind: 'owed_list' };

const P_SUBJ = '(?:he|she|they)';
const P_OBJ = '(?:him|her|them)';
const P_TAIL = '(?:\\s+(?:over|across|today|now|finally|already|at last|just now|this morning|lol|yay|thank god|thankfully|btw|x+))*';

/**
 * "he sent it", "she paid me", "he paid me back", "they've paid up", "she transferred the money", "got it back from him": the person they
 * just talked about paid them. "paid him", "i sent her the money", "paid them back": they paid that person. "how much does he owe me",
 * "has she paid yet": who owes them. Null for anything else (a pronoun with a name or an amount is read as typed). `t`: normalised.
 */
export function pronounRead(t0: string): PronounRead | null {
  const t = t0.replace(/[.!?]+$/, '').trim().replace(/^(?:(?:ok|okay|so|oh|yeah|yes|good news|update|btw|and|right)\s+)+/, '');
  if (/\d/.test(t)) return null;
  if (new RegExp(`^${P_SUBJ}(?:'?s|'ve| has| have| just| finally| already| now)*\\s+(?:paid|payed|sent|transferred|given|gave|repaid|settled|squared)(?:\\s+(?:me|it|that|the money|the cash|up|back|me back|it back|the money back|me the money|me it|me what (?:he|she|they) owed?|what (?:he|she|they) owed?|(?:his|her|their) (?:share|half|bit)))*${P_TAIL}$`).test(t)) return { kind: 'paid_me' };
  if (new RegExp(`^(?:i\\s+)?(?:got|received|had)\\s+(?:it|the money|the cash|my money|paid)\\s+(?:back\\s+)?(?:from\\s+)${P_OBJ}${P_TAIL}$`).test(t)) return { kind: 'paid_me' };
  if (new RegExp(`^(?:i(?:'ve| have|ve)?\\s+)?(?:just\\s+|finally\\s+|already\\s+)?(?:paid|payed|sent|transferred|repaid|paid back|gave)\\s+${P_OBJ}(?:\\s+(?:back|the money|it|the cash|what i owed?|my share))*${P_TAIL}$`).test(t)) return { kind: 'i_paid' };
  if (new RegExp(`^(?:how much|what)\\s+(?:does|do|did)\\s+${P_SUBJ}\\s+(?:still\\s+)?owe(?:\\s+me)?(?:\\s+(?:now|again|then|still))?$|^(?:has|have|did)\\s+${P_SUBJ}\\s+(?:paid|pay|sent|send)(?:\\s+(?:me|it|up|back|me back))*(?:\\s+yet)?$|^(?:is|are)\\s+${P_SUBJ}\\s+still\\s+owing(?:\\s+me)?$|^(?:how much\\s+(?:is|are)|what(?:'s|s|\\s+is|\\s+are))\\s+${P_SUBJ}\\s+(?:still\\s+)?owing(?:\\s+me)?(?:\\s+(?:now|still))?$`).test(t)) return { kind: 'owed_list' };
  return null;
}

/** Work words: what a cost was for when it was for their job. */
export const WORK_FOR = "(?:for\\s+)?(?:work|(?:the|a|my)\\s+(?:[a-z]+\\s+)?(?:job|van|business|client|customer|contract)|the\\s+van\\s+job|business|my business)|(?:a\\s+|an\\s+)?(?:work|business|job)\\s+(?:cost|expense|thing|purchase|stuff)|(?:a\\s+|an\\s+)?expense";

/**
 * Terra round 3 (S4, S5): a cost already in, said to be for work: "that 70 diesel was for the van job", "the £43.20 at screwfix was a work
 * cost", "the diesel was for work", "screwfix was for the job". The amount (when said) and the thing (when said); the router finds the
 * spend and takes it out of their spending (undo puts it back). Null for anything else.
 */
export function workCostRef(t0: string): { amount?: string; label?: string } | null {
  const t = t0.replace(/[.!]+$/, '').trim().replace(/^(?:(?:oh|ah|btw|also|and|actually|fyi|just so you know|right|tbh|oh wait|wait|sorry|nah|no)\s+)+/, '')
    .replace(/(?:\s+(?:tbh|tho|though|lol|btw|actually|really|to be fair|tbf|fyi|x+))+$/, '');
  // (Terra round 4, H2: "that was for work tbh", "it was a work expense", "that's for work": the spend just logged, no name or amount.)
  if (new RegExp(`^(?:that|it|this|that one|this one)\\s+(?:was|is|were)\\s+(?:(?:all|actually|really|just)\\s+)?(?:${WORK_FOR})$|^(?:that'?s|thats|it'?s|its)\\s+(?:(?:all|actually|really|just)\\s+)?(?:${WORK_FOR})$`).test(t)) return {};
  const m = t.match(new RegExp(`^(?:that|the|my)\\s+(?:(?:£?(\\d{1,5}(?:\\.\\d{1,2})?)(?:\\s?quid)?)\\s+)?(?:(?:on|for|at)\\s+)?(?:(?:the|my)\\s+)?([a-z][a-z'&-]*(?:\\s+(?!one\\b|spend\\b|payment\\b)[a-z][a-z'&-]*)?)?\\s*(?:(?:one|spend|payment)\\s+)?(?:£?(\\d{1,5}(?:\\.\\d{1,2})?)\\s+)?(?:was|is|were)\\s+(?:(?:all|actually|really|just)\\s+)?(?:${WORK_FOR})$`));
  if (!m) return null;
  const amount = m[1] ?? m[3];
  const label = m[2]?.trim();
  if (label && /^(?:it|that|this|one|spend|payment|money|amount)$/.test(label)) return amount ? { amount } : null;
  if (!amount && !label) return null;
  return { ...(amount ? { amount } : {}), ...(label ? { label } : {}) };
}

/** "is screwfix a work cost or does it count", "does the diesel count if its for work", "should work stuff count": how to mark one. */
export function asksWorkCost(t0: string): boolean {
  const t = t0.replace(/[?.!]+$/, '').trim();
  return /^(?:is|was|are|does|do|did|should|would|will|can|how)\b/.test(t) && /\b(?:work|business|job)\s+(?:cost|costs|expense|expenses|stuff|thing|things|purchase|related)\b|\bfor\s+(?:work|the job|the business)\b/.test(t);
}

/** "dont count work stuff in my budget", "leave my work costs out", "work expenses shouldn't count": work kept out from now on. */
export function workKeptOut(t0: string): boolean {
  const t = t0.replace(/[.!]+$/, '').trim();
  const work = '(?:my\\s+|the\\s+|any\\s+|all\\s+)?(?:work|business|job|van)\\s*(?:stuff|costs?|expenses?|things?|spending|purchases?|related stuff)?';
  return new RegExp(`^(?:please\\s+|pls\\s+|can you\\s+|could you\\s+)?(?:don'?t|dont|do not|never|stop)\\s+(?:count(?:ing)?|includ(?:e|ing)|add(?:ing)?|track(?:ing)?)\\s+${work}(?:\\s+(?:in|as part of|towards|against)\\s+(?:my\\s+|the\\s+)?(?:budget|spending|week|weekly amount|money))?$`).test(t)
    || new RegExp(`^(?:please\\s+)?(?:leave|keep)\\s+${work}\\s+out(?:\\s+of\\s+(?:my\\s+|the\\s+)?(?:budget|spending|week))?$`).test(t)
    || new RegExp(`^${work}\\s+(?:shouldn'?t|should not|doesn'?t|does not|don'?t|do not|won'?t)\\s+(?:count|be counted|go in)(?:\\s+(?:in|towards|against)\\s+(?:my\\s+|the\\s+)?(?:budget|spending|week))?$`).test(t);
}

/**
 * Terra round 4 (H3): a text about the one person in an owe that is read back but not saved yet ("Flatmate owes you £30 for the internet.
 * Shall I save it?"): 'paid' when they say that person has paid it back ("she's paid me back now", "flatmate paid me already", "got it
 * back"), 'asked' when they ask what that person owes ("how much does my sister owe me", "what does she owe me", "who owes me"). Null for
 * anything else. `name`: the person as the read-back names them ("Sister"). `t`: normalised.
 */
export function unsavedOweRead(t0: string, name: string): 'paid' | 'asked' | null {
  const t = t0.replace(/[.!?]+$/, '').trim().replace(/^(?:(?:oh|ah|ok|okay|actually|wait|so|well|nah|no|haha|lol|update|btw|good news)\s+)+/, '');
  if (!t || /\d/.test(t)) return null;
  const who = `(?:(?:my|the|our)\\s+)?${name.toLowerCase().replace(/[^a-z' -]/g, '')}`;
  const tail = '(?:\\s+(?:now|already|today|yesterday|just now|this morning|earlier|lol|haha|btw|tbh|actually|tho|though|x+|in full|at last|finally))*';
  const read = pronounRead(t);
  if (read?.kind === 'paid_me') return 'paid';
  if (read?.kind === 'owed_list') return 'asked';
  if (new RegExp(`^${who}(?:'?s|\\s+has|\\s+have|\\s+just|\\s+finally|\\s+already|\\s+now)*\\s+(?:paid|payed|sent|transferred|given|gave|repaid|settled|squared)(?:\\s+(?:me|it|up|back|me back|it back|the money|the money back|me the money|me it))*${tail}$`).test(t)) return 'paid';
  if (new RegExp(`^(?:(?:she|he|they|it|that)(?:'?s|\\s+has|\\s+have|'ve|\\s+was|\\s+is)?\\s+)?(?:already\\s+|just\\s+)?(?:been\\s+)?(?:paid|sorted|settled)(?:\\s+(?:back|up|off))?(?:\\s+(?:already|now|in full))*$|^(?:already\\s+)?paid\\s+(?:me\\s+)?back(?:\\s+already)?$|^(?:i\\s+)?(?:(?:'ve|ve|have)\\s+)?(?:already\\s+)?(?:got|had|received)\\s+(?:it|the money|my money|paid)\\s+back(?:\\s+from\\s+(?:her|him|them|${who}))?${tail}$`).test(t)) return 'paid';
  const whoP = `(?:${who}|she|he|they)`;
  if (new RegExp(`^(?:how much|what)\\s+(?:does|do|did)\\s+${whoP}\\s+(?:still\\s+)?owe(?:\\s+me)?(?:\\s+(?:again|now|then|still))?$|^(?:does|is|do|are)\\s+${whoP}\\s+(?:still\\s+)?(?:owe|owes|owing)(?:\\s+me)?(?:\\s+(?:anything|money|much))?$|^(?:how much is|how much are|what'?s|whats)\\s+${whoP}\\s+(?:still\\s+)?(?:owing|in for)(?:\\s+me)?$|^who\\s+(?:still\\s+)?owes\\s+me(?:\\s+(?:money|anything|what))?$`).test(t)) return 'asked';
  return null;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Terra round 5 (20 Nov 2026, FINDINGS-ROUND5 F1, F2): lending said without "owes me" up front, a part paid back, and follow-ups that
// point at the last spend(s): "another one", "the cocktails were 9 each", "forget the second one".
// ---------------------------------------------------------------------------------------------------------------------------------

/** People money is lent to, said with "my" / "the" ("my cousin", "the boss"). "mate", "friend", "pal" only ever with "my" or "our". */
const LEND_PERSON = '(?:little|big|older|younger|best|twin|step)?\\s*(mate|friend|pal|buddy|bestie|cousin|uncle|auntie|aunty|aunt|colleague|workmate|boss|flatmate|housemate|roommate|brother|sister|bro|sis|mum|mom|mam|dad|nan|nana|gran|grandma|grandad|grandpa|son|daughter|partner|boyfriend|girlfriend|husband|wife|neighbour|neighbor|niece|nephew|grandson|granddaughter|grandkid|grandchild|stepson|stepdaughter|godson|goddaughter)';
/** Words that are never a person's name in a lending sentence ("lent out 20", "lent it 20"). */
const NOT_LENT_TO = /^(?:out|up|it|that|this|them|him|her|me|you|us|money|cash|some|someone|somebody|everyone|back|over|a|an|the|my|our|his|their|on|for|to|from|off|of|in|at|and|loads|lots|quid|pounds?|tenner|fiver|score|grand|half|all|again|too|today|yesterday|tonight|sth|smth|something|mum's|dad's)$/;
/** Slang amounts: "a tenner", "a fiver", "a score", "a grand". */
const SLANG_AMT = '(?:a\\s+)?(tenner|fiver|score|grand|pony|ton)';
const SLANG: Record<string, number> = { tenner: 10, fiver: 5, score: 20, grand: 1000, pony: 25, ton: 100 };
/** A lent amount: a figure (group 1) or a slang word (group 2). */
const LENT_AMT = `(?:${AMT}|${SLANG_AMT})`;
/** The thing it was for, one to four words, no figure. */
const FOR_THING = "(?:a |an |the |his |her |their |some |my )?([a-z][a-z'&-]*(?:\\s+[a-z][a-z'&-]*){0,3}?)";
/** "he owes me", "she'll pay me back", "they're paying me back", "i'll get it back": the money is coming back. */
const OWES_BACK = "(?:(?:and|but|so)\\s+)?(?:(?:he|she|they|[a-z]+)(?:'ll|'d|'s|'re|\\s+will|\\s+would|\\s+is|\\s+are|\\s+said\\s+(?:he|she|they)(?:'d|'ll|\\s+would|\\s+will))?\\s+(?:owes|owe|still owes|will owe|pay|paying|gonna pay|going to pay|promised to pay)\\s+me(?:\\s+(?:back|it|for it|for that|later|tomorrow|next week|next month|on payday|at the weekend|soon|this week|this month|bit by bit|monthly|weekly))*|i'?ll get it back|ill get it back|getting it back|(?:he|she|they)(?:'s|'re| is| are)? (?:gonna|going to) pay (?:it )?back)";
const LEND_LEAD = /^(?:(?:so|ok|okay|oh|btw|also|and|just|right|update|um|erm|fyi)\s+)+/;
const LEND_TAIL = /(?:\s+(?:lol|haha|tbh|btw|x+|innit|again|today|yesterday|last night|earlier|the other day|last week|this morning|tonight))+$/;

/** The person said as the split code reads it ("my cousin", "jay"), or null when it is no person. */
function lentTo(my: string | undefined, word: string | undefined, name: string | undefined): string | null {
  if (word) return `${my && my !== 'the' ? my : 'my'} ${word === 'bro' ? 'brother' : word === 'sis' ? 'sister' : word}`;
  if (name && !NOT_LENT_TO.test(name) && !/\d/.test(name)) return name;
  return null;
}
/** The figure as "£50" ("a tenner" -> "£10"). */
function lentFig(fig: string | undefined, slang: string | undefined): string | null {
  if (fig) return fig.startsWith('£') ? fig : `£${fig}`;
  return slang && SLANG[slang] ? `£${SLANG[slang]}` : null;
}
/** What it was for, as a label, or '' (never a pronoun, a time or money word). */
function lentFor(raw: string | undefined): string | null {
  if (!raw) return '';
  const w = raw.trim();
  if (/\d/.test(w) || /^(?:it|that|this|them|him|her|me|now|later|today|tonight|tomorrow|ages|a bit|a while|the week|the month|cash|money)$/.test(w)) return null;
  return w;
}

/**
 * Money lent, said the everyday ways, as the split code's one owed sentence ("my cousin owes me £50", "jay owes me £6 for cinema ticket"):
 *   "lent my cousin 50", "loaned my mate 20", "lent 50 to my cousin", "spotted my mate a tenner", "subbed jay 20 for the train",
 *   "my brother borrowed 40 off me", "covered my sister's bus fare 5", "covered my mate 12 for lunch",
 *   "paid 6 for a cinema ticket for my mate, he owes me", "bought my mate a pint 5 he owes me", "paid for jay's ticket 6, he'll pay me back".
 * Buying something for someone counts as lending only when the text says it is coming back ("he owes me", "she'll pay me back"); a lend
 * word ("lent", "loaned", "spotted", "covered", "borrowed off me") says so itself. Null for anything else (read as before). `t`: normalised.
 */
export function lentWording(t0: string): string | null {
  let t = t0.replace(/[.!]+$/, '').trim().replace(LEND_LEAD, '');
  for (let i = 0; i < 2; i++) t = t.replace(LEND_TAIL, '').trim();
  if (!t || /\?/.test(t) || t.split(' ').length > 22) return null;
  const P = `(?:(my|our|the)\\s+${LEND_PERSON}|([a-z][a-z'-]{1,20}))`;
  const POSS = `(?:(my|our|the)\\s+${LEND_PERSON}'s|([a-z][a-z-]{1,20})'s)`;
  const say = (my: string | undefined, word: string | undefined, name: string | undefined, fig: string | undefined, slang: string | undefined, thing?: string): string | null => {
    const who = lentTo(my, word?.trim(), name);
    const amount = lentFig(fig, slang);
    const label = lentFor(thing);
    if (!who || !amount || label === null) return null;
    // ("mate" or "friend" with no "my": never a person: "cheers mate", "lent mate 20".)
    if (!word && name && /^(?:mate|friend|pal|buddy|bro|sis|bestie)$/.test(name)) return null;
    return `${who} owes me ${amount}${label ? ` for ${label}` : ''}`;
  };
  const back = `(?:\\s+${OWES_BACK})`;
  let m: RegExpMatchArray | null;
  // "lent my cousin 50", "spotted my mate a tenner", "subbed jay 20 for the train" (and an owe said after it, "...he'll pay me back")
  m = t.match(new RegExp(`^(?:i\\s+)?(?:just\\s+|have\\s+|'ve\\s+)?(?:lent|leant|loaned|lend|loan|spotted|fronted|subbed|sub|advanced|bailed out)\\s+${P}\\s+${LENT_AMT}(?:\\s+(?:for|towards)\\s+${FOR_THING})?${back}?$`));
  if (m) return say(m[1], m[2], m[3], m[4], m[5], m[6]);
  // "lent 50 to my cousin", "loaned a tenner to jay for the bus"
  m = t.match(new RegExp(`^(?:i\\s+)?(?:just\\s+)?(?:lent|leant|loaned|fronted|advanced|spotted)\\s+${LENT_AMT}\\s+to\\s+${P}(?:\\s+(?:for|towards)\\s+${FOR_THING})?${back}?$`));
  if (m) return say(m[3], m[4], m[5], m[1], m[2], m[6]);
  // "my brother borrowed 40 off me", "jay borrowed a tenner from me for the bus"
  m = t.match(new RegExp(`^${P}\\s+(?:just\\s+|has\\s+|'s\\s+)?(?:borrowed|borrowed|has borrowed|nicked)\\s+${LENT_AMT}\\s+(?:off|from|of|off of)\\s+me(?:\\s+(?:for|towards)\\s+${FOR_THING})?$`));
  if (m) return say(m[1], m[2], m[3], m[4], m[5], m[6]);
  // "covered my sister's bus fare 5", "covered jay's lunch £12" (and "paid for my mate's ticket 6, he owes me": the owe said)
  m = t.match(new RegExp(`^(?:i\\s+)?(?:just\\s+)?(covered|paid for|bought|got|sorted)\\s+${POSS}\\s+${FOR_THING}\\s+(?:for\\s+)?${LENT_AMT}(${back})?$`));
  if (m && (m[1] === 'covered' || m[8])) return say(m[2], m[3], m[4], m[6], m[7], m[5]);
  // "covered my mate 12 for lunch", "covered jay for lunch 12"
  m = t.match(new RegExp(`^(?:i\\s+)?(?:just\\s+)?covered\\s+${P}\\s+${LENT_AMT}\\s+for\\s+${FOR_THING}${back}?$`));
  if (m) return say(m[1], m[2], m[3], m[4], m[5], m[6]);
  m = t.match(new RegExp(`^(?:i\\s+)?(?:just\\s+)?covered\\s+${P}\\s+for\\s+${FOR_THING}\\s+${LENT_AMT}${back}?$`));
  if (m) return say(m[1], m[2], m[3], m[5], m[6], m[4]);
  // With the owe said: "paid 6 for a cinema ticket for my mate, he owes me", "spent 12 on lunch for jay she'll pay me back"
  m = t.match(new RegExp(`^(?:i\\s+)?(?:just\\s+)?(?:paid|spent|put|forked out|shelled out)\\s+${LENT_AMT}\\s+(?:for|on)\\s+${FOR_THING}\\s+for\\s+${P}${back}$`));
  if (m) return say(m[4], m[5], m[6], m[1], m[2], m[3]);
  // "bought my mate a pint 5 he owes me", "got jay a ticket for 6, she'll pay me back"
  m = t.match(new RegExp(`^(?:i\\s+)?(?:just\\s+)?(?:bought|got|paid for|grabbed|ordered)\\s+${P}\\s+${FOR_THING}\\s+(?:for\\s+)?${LENT_AMT}${back}$`));
  if (m) return say(m[1], m[2], m[3], m[5], m[6], m[4]);
  // "got a ticket for my mate 6 he owes me", "bought a pint for jay for 5, he'll pay me back"
  m = t.match(new RegExp(`^(?:i\\s+)?(?:just\\s+)?(?:bought|got|paid for|grabbed|ordered)\\s+${FOR_THING}\\s+for\\s+${P}\\s+(?:for\\s+)?${LENT_AMT}${back}$`));
  if (m) return say(m[2], m[3], m[4], m[5], m[6], m[1]);
  return null;
}

/** Terra round 6 (G4): a repayment plan said after the owe ("he's paying me back £20 a month", ", paying 50 a week"). */
export type RepayPlan = { rest: string; each: string; unit: 'week' | 'month' | 'fortnight'; who: 'he' | 'she' | 'they' };
const PLAN_TAIL = new RegExp(String.raw`\s+(?:and\s+|but\s+|so\s+)?(?:(he|she|they)(?:'s|'re|'ll|\s+is|\s+are|\s+will|\s+said\s+(?:he|she|they)(?:'ll|\s+will|'d|\s+would))?(?:\s+be)?\s+)?`
  + String.raw`(?:paying|pay|giving|sending|gonna pay|going to pay)(?:\s+(?:me|it|me it|it to me))?(?:\s+back)?(?:\s+(?:at|in))?\s+${AMT}\s+(?:a|per|each|every)\s+(week|month|fortnight)(?:\s+(?:till|until)\s+(?:it'?s|its)\s+(?:paid|done|cleared)(?:\s+off)?)?$`);

/**
 * Terra round 6 (G4): "I bought my grandson a bike for £120, he's paying me back £20 a month", "my son owes me 300, paying 50 a week": the
 * plan, and the text without it (with "he'll pay me back" kept where a pronoun said it, so the lending readers still see the owe). `t`:
 * normalised. Null when no plan is said at the end.
 */
export function repayPlanOf(t0: string): RepayPlan | null {
  const t = t0.replace(/[.!]+$/, '').trim();
  const m = PLAN_TAIL.exec(t);
  if (!m || m.index === 0) return null;
  const each = m[2] ?? '';
  if (!each || !/\d/.test(each)) return null;
  const who = (m[1] as RepayPlan['who'] | undefined) ?? 'they';
  const rest = `${t.slice(0, m.index).trim()}${m[1] ? ` ${m[1]}'ll pay me back` : ''}`;
  return { rest, each: each.startsWith('£') ? each : `£${each}`, unit: m[3] as RepayPlan['unit'], who };
}

/** A part paid back: a figure ("£20") or half of what is left. */
export type PartPaid = { amount: string } | { half: true };

/**
 * Terra round 5 (F1): part of an owe paid back, said with a pronoun or the person's own word: "he gave me 20 of it back", "she paid me
 * back 20", "he paid back half", "my cousin sent me 20 of it", "got 20 of it back", "got 20 back from him". Null for anything else (a
 * whole repayment, "he paid me back", is pronounRead's). `name`: the person as the owe names them ("Cousin"), when known. `t`: normalised.
 */
export function partPaidRead(t0: string, name?: string): PartPaid | null {
  const t = t0.replace(/[.!]+$/, '').trim().replace(/^(?:(?:oh|ah|ok|okay|so|update|btw|and|right|good news|yay|nice)\s+)+/, '')
    .replace(/(?:\s+(?:now|already|today|yesterday|just now|this morning|earlier|lol|haha|btw|tbh|tho|x+|at least|so far))+$/, '');
  if (!t || t.split(' ').length > 14) return null;
  const who = name ? `|(?:(?:my|the|our)\\s+)?${name.toLowerCase().replace(/[^a-z' -]/g, '')}` : '';
  const SUBJ = `(?:he|she|they${who})(?:'s|'ve|\\s+has|\\s+have|\\s+just|\\s+finally|\\s+already|\\s+now)*`;
  const VERB = '(?:paid|payed|gave|given|sent|transferred|repaid|handed|bunged)';
  const FIG = `(${AMT}|half|a tenner|a fiver)`;
  const read = (fig: string): PartPaid | null => {
    if (fig === 'half') return { half: true };
    const slang = /^a (tenner|fiver)$/.exec(fig);
    if (slang) return { amount: `£${SLANG[slang[1]]}` };
    const f = fig.replace(/\s?(?:quid|pounds?|p)$/, '');
    return /\d/.test(f) ? { amount: f.startsWith('£') ? f : `£${f}` } : null;
  };
  let m: RegExpMatchArray | null;
  // "he gave me 20 of it back", "she paid me back 20", "he paid 20 back", "he sent me half of it", "he's paid back half"
  m = t.match(new RegExp(`^${SUBJ}\\s+${VERB}\\s+(?:me\\s+)?(?:back\\s+)?${FIG}(?:\\s+of\\s+(?:it|that|the money|what (?:he|she|they) owes?))?(?:\\s+back)?(?:\\s+(?:of it|so far))?$`));
  // ("she sent 20" alone, no "me", no "back", no "of it": read as before.)
  if (m && /\b(?:me|back|of it|of that|of the money|half)\b/.test(t)) return read(m[1]);
  // "got 20 of it back", "got 20 back from him", "i've had 20 back off her"
  m = t.match(new RegExp(`^(?:i\\s+)?(?:'ve\\s+|ve\\s+|have\\s+)?(?:got|had|received|been given|been paid)\\s+${FIG}(?:\\s+of\\s+it)?\\s+back(?:\\s+(?:from|off)\\s+(?:him|her|them${who}))?$`));
  if (m) return read(m[1]);
  return null;
}

/** "another one", "same again", "and another 8 lol", "x2": one more of the spend just logged; `amount` when a new figure is said. */
/** Terra round 6 (G5): a day said and then taken back in the same text ("tomorrow, no wait today"): the day meant. */
const DAY_FIX = /\b(?:today|tonight|tomorrow|yesterday)\s+(?:(?:no|nah|nope|sorry|oops|erm|um)\s+)*(?:wait|i mean|i meant|actually|scratch that)\s+(today|tonight|tomorrow|yesterday)\b/;
/** What the spend was for and when, said after "same again" ("for my lunch", "today", "for lunch today"). */
const AGAIN_FOR = /(?:\s+(?:for|with)\s+(?:my\s+|the\s+|me\s+)?(?:lunch|dinner|breakfast|brekkie|tea|supper|snack|lunchtime|dinnertime|elevenses|coffee break))?(?:\s+(today|tonight|now|this morning|this afternoon|this evening|yesterday|last night|tomorrow))?$/;

export function sameAgainRead(t0: string): { amount?: string; yesterday?: true } | null {
  let t = t0.replace(/[.!]+$/, '').trim().replace(/(?:\s+(?:lol|haha+|lmao|oops|ugh|tbh|x+|innit|mate|again lol|too|as well|aswell))+$/, '');
  // (Terra round 6, G5: "same again for my lunch tomorrow, no wait today": the day taken back, then what it was for and the day go.)
  t = t.replace(DAY_FIX, '$1');
  const when = AGAIN_FOR.exec(t);
  const day = when?.[1];
  // (A day still to come is no spend yet: "same again tomorrow" is left as it was read before.)
  if (day === 'tomorrow') return null;
  if (when && when[0]) t = t.slice(0, when.index).trim();
  const past = day === 'yesterday' || day === 'last night' ? { yesterday: true as const } : {};
  if (!t || t.split(' ').length > 8) return null;
  const lead = '(?:(?:oh|ah|and|plus|then|oops|also|ok|okay|so|right|whoops|ffs)\\s+)*';
  const had = '(?:(?:i\\s+)?(?:had|got|bought|grabbed|ordered|dropped|spent)\\s+)?';
  if (new RegExp(`^${lead}${had}(?:another|one more|another one|1 more|same again|the same again|same again please|another of (?:those|them|them lot)|one more of (?:those|them)|x2|again|same as (?:before|earlier|that|that one|last time)|the same as (?:before|earlier|that)|ditto)$`).test(t)) return { ...past };
  const m = t.match(new RegExp(`^${lead}${had}another\\s+${AMT}$`));
  return m ? { amount: m[1].startsWith('£') ? m[1] : `£${m[1]}`, ...past } : null;
}

/**
 * "the cocktails were actually 9 each", "they were 9 each", "each cocktail was 9", "both were 9 not 8": a new amount for each of the
 * spends of one thing just logged. `label` when said (the word as typed, "cocktails"). Null for anything else. `t`: normalised.
 */
export function eachFixRead(t0: string): { label?: string; amount: string } | null {
  const t = t0.replace(/[.!]+$/, '').trim().replace(/^(?:(?:oh|ah|actually|sorry|soz|oops|wait|no|nah|correction|so|um|erm)\s+)+/, '')
    .replace(/(?:\s+(?:actually|sorry|soz|my bad|lol|tbh|x+))+$/, '');
  const amt = (a: string): string => (a.startsWith('£') ? a : `£${a}`);
  let m = t.match(new RegExp(`^(?:the\\s+|my\\s+|those\\s+|both\\s+(?:the\\s+)?)?(?:\\d\\s+|two\\s+)?([a-z][a-z'&-]*s)\\s+(?:were|was|are|cost)\\s+(?:actually\\s+|really\\s+)?${AMT}\\s+each(?:\\s+not\\s+${AMT}(?:\\s+each)?)?$`));
  if (m && !/^(?:they|these|those|things|ones|drinks?s)$/.test(m[1])) return { label: m[1], amount: amt(m[2]) };
  m = t.match(new RegExp(`^(?:they|both|both of them|them|those|the two|the 2)\\s+(?:were|was|are|cost)\\s+(?:actually\\s+|really\\s+)?${AMT}\\s+each(?:\\s+not\\s+${AMT}(?:\\s+each)?)?$|^(?:both|both of them)\\s+(?:were|was|cost)\\s+(?:actually\\s+)?${AMT}(?:\\s+not\\s+${AMT})?$`));
  if (m) return { amount: amt(m[1] ?? m[3]) };
  m = t.match(new RegExp(`^each\\s+([a-z][a-z'&-]*)\\s+(?:was|is|cost)\\s+(?:actually\\s+)?${AMT}(?:\\s+not\\s+${AMT})?$`));
  if (m) return { label: m[1], amount: amt(m[2]) };
  return null;
}

const ORDINALS: Record<string, number | 'last'> = { first: 1, '1st': 1, second: 2, '2nd': 2, third: 3, '3rd': 3, last: 'last', latest: 'last' };

/**
 * "forget the second one", "delete the first cocktail", "scrap the 2nd one", "the second one didn't happen", "remove the last cocktail":
 * one of the spends just logged, by its place. `label` when a thing is said. Null for anything else. `t`: normalised.
 */
export function ordinalRemovalRead(t0: string): { nth: number | 'last'; label?: string } | null {
  const t = t0.replace(/[.!]+$/, '').trim().replace(/^(?:(?:oh|ah|actually|sorry|oops|wait|no|nah|nope|ok|okay|and|please|pls|can you|could you)\s+)+/, '')
    .replace(/(?:\s+(?:please|pls|thanks|lol|tbh|x+|then|too))+$/, '');
  const ORD = '(first|1st|second|2nd|third|3rd|last|latest)';
  const THE = "(?:the\\s+|that\\s+)";
  const WHAT = "(?:\\s+(one|spend|entry|([a-z][a-z'&-]*)))";
  let m = t.match(new RegExp(`^(?:forget|delete|remove|scrap|bin|cancel|undo|drop|ditch|get rid of|take off|lose|ignore)\\s+${THE}${ORD}${WHAT}(?:\\s+(?:one|i logged|i added))?$`));
  if (!m) m = t.match(new RegExp(`^${THE}${ORD}${WHAT}\\s+(?:didn'?t happen|did not happen|was a mistake|is wrong|was wrong|shouldn'?t be there|doesn'?t count|is a duplicate|was a duplicate|was a typo)$`));
  if (!m) return null;
  // ("delete the second goal", "the first week was hard": never a spend.)
  if (m[3] && /^(?:time|times|week|day|month|year|goal|goals|pot|bill|split|question|message|text|reminder|payment|transfer|option|page|bank|card|account)$/.test(m[3])) return null;
  const nth = ORDINALS[m[1]];
  const label = m[3] && !/^(?:one|spend|entry|thing|item|log)$/.test(m[3]) ? m[3] : undefined;
  return { nth, ...(label ? { label } : {}) };
}
