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
  if (new RegExp(`^(?:how much|what)\\s+(?:does|do|did)\\s+${P_SUBJ}\\s+(?:still\\s+)?owe(?:\\s+me)?(?:\\s+(?:now|again|then|still))?$|^(?:has|have|did)\\s+${P_SUBJ}\\s+(?:paid|pay|sent|send)(?:\\s+(?:me|it|up|back|me back))*(?:\\s+yet)?$|^(?:is|are)\\s+${P_SUBJ}\\s+still\\s+owing(?:\\s+me)?$`).test(t)) return { kind: 'owed_list' };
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
