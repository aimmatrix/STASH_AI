/**
 * Merge M4 (the design change: MR2a findings 1, 2, 3, 7, 8, 9). THE reading of a leading yes or no, used by every question that takes one:
 * the flows' read-backs and offers (split, owe, goal, undo, leftover, bank duplicate, forget everything), every yes / no set-up question
 * (setupAnswer.ts), the "use my bank account?" offer and read-back (payeeTurn.ts), the correction ask (router.ts redoFlow) and the send
 * read-back's strict YES (sendMoneyTurn.ts). There is no second copy.
 *
 * Three rounds added words to a take-back DENY-list, and each review found new doubtful yeses it missed. It is inverted here: what follows a
 * leading yes (or no) makes it a reply only when it is
 *  (a) nothing;
 *  (b) only words and phrases from the ALLOW-lists below (politeness, emphasis, agreement, apology, "not a problem", "why not", "can't go
 *      wrong", positive emoji); or
 *  (c) a message of its own that the router reads with confidence (a spend, a new request, a question that stands on its own): kind
 *      'rest', which the caller checks with its own context (router.ts ownRest) and otherwise treats as doubt.
 * Anything else (an unknown word, a doubt, a pause, a question about the item, a negative or doubtful emoji, "?", "..", "…") is 'doubt':
 * nothing is applied, the take-back line is said and the question asked again once. A clear cancel keeps its own meaning ('cancel').
 * A miss now costs "a plain yes was asked again once", never "something applied that the person did not agree to".
 *
 * Emoji and punctuation are judged on the RAW text, before normaliseText strips them.
 */
import { normaliseText } from './rules';

/** The positive emoji a yes (or the strict YES) may carry. Any other emoji after a yes is doubt. */
const POSITIVE_EMOJI = new Set(['👍', '✅', '👌', '🙏', '😊', '🙂', '😀', '😁', '❤', '❤️', '💯', '🎉', '🙌', '😄', '😃', '☺', '☺️', '🤝', '💪', '👏', '🥳', '😍', '🤗', '💚', '💙', '💜', '🧡', '💛', '🤩', '✔', '✔️', '☑', '☑️']);
const EMOJI = /\p{Extended_Pictographic}(?:\u{FE0F})?(?:[\u{1F3FB}-\u{1F3FF}])?(?:\u{200D}\p{Extended_Pictographic}(?:\u{FE0F})?)*/gu;

/** The leading reply words. ("ok", "sure", "go on" lead a yes as they always have; "yes please" is one.) */
const YES_LEAD = String.raw`sure thing|yes|yeah|yea|yeh|yh|yep|yup|ya|ye|aye|yess+|yass+|yas|ok|okay|sure|go on|go ahead`;
const NO_LEAD = String.raw`no|nah|nope|naw`;
const HEAD = new RegExp(`^(${YES_LEAD}|${NO_LEAD})(?![\\p{L}\\p{N}'])`, 'u');

// ---------------------------------------------------------------------------------------------------------------------------------------
// The ALLOW-lists. Be generous: a miss here only means a plain yes is asked again once.
// ---------------------------------------------------------------------------------------------------------------------------------------

/**
 * Harmless phrases that hold a negative or doubtful word ("no worries", "not a bad idea", "can't go wrong", "i don't see why not"). They
 * are dropped first, wherever they are, so their "no" / "not" never reads as a take-back.
 */
export const HARMLESS = new RegExp(String.raw`(?:\b(?:` + [
  String.raw`no,? not a problem`, String.raw`no (?:problem|probs|prob|worries|worry|doubt(?: about it)?|bother|rush|stress|issues?|harm|hassle|drama|complaints?|objections?|question(?: about it)?|reason not to|fuss|bother at all)(?: at all)?`,
  String.raw`not (?:a|an) (?:problem|bother|bad idea|issue|worry|bad shout|bad plan)`, String.raw`not at all a problem`, String.raw`not bad(?: at all)?`, String.raw`not too bad`,
  String.raw`not at all`, String.raw`not to worry`, String.raw`not long now`, String.raw`not complaining`, String.raw`nae bother`,
  String.raw`(?:you(?: are|'re|re)|that(?:'s| is|s)|thats) not wrong`, String.raw`not wrong`, String.raw`(?:absolutely )?nothing wrong(?: with (?:that|it|this))?`,
  String.raw`never (?:better|been (?:surer|more sure))`, String.raw`why (?:ever )?not(?: then)?`, String.raw`(?:i )?(?:don'?t|dont|do not) see why not`,
  String.raw`(?:can'?t|cant|cannot) (?:go wrong|wait|complain|argue(?: with that)?|fault it)`, String.raw`(?:couldn'?t|couldnt|could not) agree more`,
  String.raw`(?:wouldn'?t|wouldnt|would not) have it any other way`, String.raw`i (?:won'?t|wont|will not) (?:say no|change it|complain)`,
  String.raw`nothing to lose`, String.raw`(?:i )?(?:really )?(?:don'?t|dont|do not) mind`, String.raw`(?:don'?t|dont|do not) worry(?: about it| i will)?`,
  String.raw`wait for it`, String.raw`nothing (?:else|more)`, String.raw`no more than that`, String.raw`that'?s all`, String.raw`thats all`,
  String.raw`(?:i )?(?:was|been|i'?ve been|ive been) (?:driving|at work|working|busy|asleep|out|in a meeting|in the shower|away|offline)`,
  String.raw`i forgot`, String.raw`(?:only |just )+(?:seen|saw|got) (?:this|it|that|your message|the message)`, String.raw`(?:only )?just seen (?:this|it)`,
  String.raw`(?:i )?(?:didn'?t|didnt|did not) see (?:this|it|that|your message|the message)(?: (?:before|earlier|sooner))?`,
  String.raw`(?:i )?missed (?:this|it|that|your message|the message)`, String.raw`(?:i )?(?:wasn'?t|wasnt|was not) (?:looking at|on|checking) my phone`,
  String.raw`no (?:problem|worries) at all`,
].join('|') + String.raw`)\b|\b100+ ?%|\b100+ percent\b|\b1000\b)`, 'g');

/** Words and phrases that leave a yes a plain yes (each read off the front, repeatedly). */
const YES_FILLER = new RegExp(String.raw`^(?:` + [
  // politeness and apology
  String.raw`actually`, String.raw`sorry(?: about that| for the (?:late reply|delay|wait|slow reply)| for being slow)?`, String.raw`so sorry`, String.raw`soz`, String.raw`apologies`,
  String.raw`for the late reply`, String.raw`for the delay`, String.raw`for the wait`, String.raw`for being slow`,
  String.raw`thanks a lot`, String.raw`thank you so much`, String.raw`thank you very much`, String.raw`thanks so much`, String.raw`thank you`, String.raw`thanks`, String.raw`thank u`,
  String.raw`thx`, String.raw`ty`, String.raw`ta`, String.raw`cheers`, String.raw`please and thank you`, String.raw`please do`, String.raw`please`, String.raw`pls`, String.raw`plz`,
  // address and laughter
  String.raw`mate`, String.raw`bro`, String.raw`pal`, String.raw`hun`, String.raw`babe`, String.raw`love`, String.raw`dude`, String.raw`man`, String.raw`lol`, String.raw`lmao`,
  String.raw`haha+`, String.raw`ha+`, String.raw`hehe+`, String.raw`x+`,
  // emphasis and agreement
  String.raw`of course`, String.raw`ofc`, String.raw`course`, String.raw`definitely`, String.raw`absolutely`, String.raw`certainly`, String.raw`totally`, String.raw`completely`,
  String.raw`entirely`, String.raw`exactly`, String.raw`indeed`, String.raw`defo`, String.raw`deffo`, String.raw`def`, String.raw`obviously`, String.raw`obvs`, String.raw`naturally`,
  String.raw`for sure`, String.raw`for real`, String.raw`fr`, String.raw`sure thing`, String.raw`sure`, String.raw`ok`, String.raw`okay`, String.raw`oh yes`, String.raw`oh yeah`,
  String.raw`yes`, String.raw`yeah`, String.raw`yep`, String.raw`yup`, String.raw`yea`, String.raw`yh`, String.raw`aye`, String.raw`agreed`, String.raw`i agree`, String.raw`you bet`, String.raw`too right`,
  String.raw`go on then`, String.raw`go on`, String.raw`go ahead`, String.raw`go for it`, String.raw`do it now`, String.raw`do it`, String.raw`please do`, String.raw`lets do it`, String.raw`let'?s do it`,
  String.raw`lets go`, String.raw`let'?s go`, String.raw`crack on`, String.raw`right away`, String.raw`right now`, String.raw`now`, String.raw`then`,
  String.raw`(?:save|start|send|split|add|use|keep|move|count|log|plan on|book|confirm) (?:it|that|this|them)(?: all| please| now)?`, String.raw`add them all`,
  String.raw`that'?s (?:fine|great|good|right|perfect|it|the one|correct|spot on|lovely|brilliant|grand|ideal|ok|okay|grand|cool)`, String.raw`thats (?:fine|great|good|right|perfect|it|the one|correct|spot on|lovely|brilliant|grand|ideal|ok|okay|cool)`,
  String.raw`that is (?:fine|right|correct|it)`, String.raw`that works`, String.raw`works for me`, String.raw`fine by me`, String.raw`happy with that`, String.raw`(?:i'?m|im) happy(?: with that)?`,
  String.raw`all good`, String.raw`sounds (?:good|great|perfect|fine|right|lovely|grand)`, String.raw`spot on`, String.raw`bang on`, String.raw`i think so`, String.raw`(?:i do|it is|it was|it does|i am|i have)(?! ?[£$€₦]?\d)`, String.raw`great`, String.raw`perfect`, String.raw`cool`, String.raw`nice one`, String.raw`nice`, String.raw`brilliant`,
  String.raw`amazing`, String.raw`sweet`, String.raw`alright`, String.raw`all right`, String.raw`lovely`, String.raw`grand`, String.raw`ideal`, String.raw`fine`, String.raw`correct`, String.raw`right`,
  String.raw`so much`, String.raw`very much`, String.raw`at all`, String.raw`really`, String.raw`very`, String.raw`honestly`, String.raw`tbh`, String.raw`just`, String.raw`well`,
  // connectives and sounds, filler only before more words (TRAILS)
  String.raw`but`, String.raw`oh`, String.raw`ah`, String.raw`um+`, String.raw`erm+`, String.raw`hmm+`, String.raw`er+`, String.raw`and`, String.raw`so`, String.raw`like`,
].join('|') + String.raw`)\b[\s,]*`);
/** Words that are filler only when more words follow ("yes um sure"). As the last word a yes trails off ("yes hmm", "yes but"): doubt. */
const TRAILS = /^(?:but|um+|erm+|hmm+|er+|and|so)$/;

/** After a no: words that leave it a plain no ("no thanks", "nah im alright", "no definitely not", "no sorry for the late reply"). */
const NO_FILLER = new RegExp(String.raw`^(?:` + [
  String.raw`no`, String.raw`nah`, String.raw`nope`, String.raw`not really`, String.raw`not now`, String.raw`not today`, String.raw`not this time`, String.raw`not yet`, String.raw`not for now`,
  String.raw`not at the moment`, String.raw`not atm`, String.raw`not right now`, String.raw`not for me`, String.raw`not interested`, String.raw`not needed`, String.raw`no need`,
  String.raw`(?:definitely|absolutely|certainly|of course|course|really|honestly) not`, String.raw`not at all`, String.raw`no way`, String.raw`never`, String.raw`(?:i'?d|id) rather not`, String.raw`rather not`,
  String.raw`(?:i'?m|im|i am) (?:good|alright|all right|ok|okay|fine|sorted)`, String.raw`all good`, String.raw`(?:it'?s|its|that'?s|thats) (?:ok|okay|fine|alright|all right)`,
  String.raw`you'?re (?:ok|okay|alright|good)`, String.raw`youre (?:ok|okay|alright|good)`, String.raw`(?:i'?m|im) ok thanks`,
  String.raw`thanks a lot`, String.raw`thank you so much`, String.raw`thank you`, String.raw`thanks`, String.raw`thank u`, String.raw`thx`, String.raw`ta`, String.raw`cheers`,
  String.raw`sorry(?: about that| for the (?:late reply|delay|wait|slow reply))?`, String.raw`so sorry`, String.raw`soz`, String.raw`apologies`, String.raw`for the late reply`, String.raw`for the delay`,
  String.raw`mate`, String.raw`bro`, String.raw`pal`, String.raw`hun`, String.raw`babe`, String.raw`love`, String.raw`dude`, String.raw`lol`, String.raw`lmao`, String.raw`haha+`, String.raw`x+`,
  String.raw`honestly`, String.raw`tbh`, String.raw`really`, String.raw`i'?m afraid`, String.raw`im afraid`, String.raw`just`, String.raw`for now`,
  String.raw`skip it`, String.raw`leave it`, String.raw`forget it`, String.raw`never ?mind`, String.raw`(?:don'?t|dont) bother`,
].join('|') + String.raw`)\b[\s,]*`);
/** After a no, any of these anywhere means it is no clear no: "no ok yes", "no thanks yes please", "no actually yes", "no go ahead". */
const NO_TURNED = /\b(?:yes|yeah|yea|yep|yup|ya|yh|aye|ok|okay|sure|go on|go ahead|go for it|do it|save it|start it|please do|maybe|probably|possibly|perhaps|i think|i guess|kind of|kinda|sort of|sorta|ish|idk|dunno|not sure|unsure)\b/;

// ---------------------------------------------------------------------------------------------------------------------------------------
// Take-back and cancel words keep their own meaning: a clear cancel still lets a flow go; a pause then a yes again ("yes wait yes") is a yes.
// ---------------------------------------------------------------------------------------------------------------------------------------

const TAKE_BACK_WORD = /^(?:give me (?:a|one) (?:min|minute|sec|second|moment|mo)|(?:just )?(?:a|one) (?:min|minute|moment|mo)|bear with(?: me)?|hang fire|let me (?:think|check|see|look)|one moment|no|nah|nope|don'?t|dont|do not|not|never|cancel|stop|abort|undo|wait|hang on|hold on|hold up|hold off|hold that(?: thought)?|scrap(?: that| it)?|scratch that|strike that|jk|j k|just kidding|just joking|kidding|joking|psych|never ?mind|nvm|on second thoughts?|second thoughts|forget (?:it|that|about it)|leave it|one sec|a sec|changed my mind|i'?ve changed my mind|oops|whoops|my bad|my mistake|wrong|that'?s wrong|thats wrong|that'?s not right|maybe|probably|possibly|perhaps|i think|i guess|i suppose|kind of|kinda|sort of|sorta|ish|idk|dunno|i dunno|i don'?t know|i dont know|not sure|unsure|or|unless|if|except|however|though|although|later|tomorrow|in a bit|in a minute|after payday|another time|some other time)\b/;
const PAUSE_WORD = /^(?:wait|hang on|hold on|hold up|one sec|a sec|hold that(?: thought)?)$/;
export const CLEAR_CANCEL = /\b(?:cancel|scrap|never ?mind|nvm|forget (?:it|that|about it)|don'?t bother|leave it|changed my mind)\b/;
/** "make it £40", "change it to 40", "£40 instead": the amount just read back, changed. */
export const AMOUNT_CHANGE = /^(?:(?:can you |could you |please )?(?:make|change|put|set|update|switch|bump|drop|lower|raise|up) (?:it|that|this|the (?:amount|total|split|goal|target|price|figure|bill))(?: (?:up |down )?to)? [£$€₦]?\d|[£$€₦]?\d[\d,]*(?:\.\d{1,2})?k? instead\b)/;

export type ReplyRead =
  | { lead: null }
  /** (a) or (b): a plain yes or no. */
  | { lead: 'confirm' | 'decline'; kind: 'plain' }
  /** A clear cancel after the yes or no ("yes cancel", "ok scrap it"). */
  | { lead: 'confirm' | 'decline'; kind: 'cancel'; after: string }
  /** No clear yes or no: nothing is applied, the question is asked again. `after`: a question left after a pause or take-back. */
  | { lead: 'confirm' | 'decline'; kind: 'doubt'; after: string; amount?: boolean }
  /** (c) candidate: something of its own may follow. The caller decides with its context; if it is not sure, it is doubt. */
  | { lead: 'confirm' | 'decline'; kind: 'rest'; rest: string; but?: boolean };

function clean(s: string): string {
  return normaliseText(s).replace(/[?!,;:/]+/g, ' ').replace(/\.(?!\d)/g, ' ').replace(/(?:^|\s)-+(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim();
}
function past(re: RegExp, text: string, trails: boolean): string {
  let t = text;
  for (let i = 0; i < 16; i++) {
    const m = re.exec(t);
    if (!m || !m[0]) break;
    const next = t.slice(m[0].length).trim();
    if (trails && !next && TRAILS.test(m[0].replace(/[\s,]+$/, ''))) break;
    t = next;
  }
  return t;
}
/** The yes-side fillers read off the front ("actually", "sorry", "of course mate"). Exported for the router's amount readers. */
export function pastYesFillers(text: string): string { return past(YES_FILLER, text, true); }

/** THE reading. Pure: no state. */
export function readReply(raw: string): ReplyRead {
  const lower = String(raw ?? '').trim().toLowerCase().replace(/[’‘`]/g, "'");
  const head = HEAD.exec(lower);
  if (!head) return { lead: null };
  const lead: 'confirm' | 'decline' = new RegExp(`^(?:${NO_LEAD})$`).test(head[1]) ? 'decline' : 'confirm';
  let tail = lower.slice(head[0].length);
  const emoji = tail.match(EMOJI) ?? [];
  const badEmoji = emoji.some((e) => !POSITIVE_EMOJI.has(e) && !POSITIVE_EMOJI.has(e.replace(/\u{FE0F}/gu, '')));
  tail = tail.replace(EMOJI, ' ');
  const asked = /\?/.test(tail);
  const dots = /\.\.|…/.test(tail);
  const t = clean(tail);
  if (lead === 'decline') {
    const rest = past(NO_FILLER, t.replace(HARMLESS, ' ').replace(/\s+/g, ' ').trim(), false);
    if (!rest) return asked ? { lead, kind: 'doubt', after: '' } : { lead, kind: 'plain' };
    if (NO_TURNED.test(rest)) return { lead, kind: 'doubt', after: '' };
    if (CLEAR_CANCEL.test(rest) && rest.split(' ').length <= 3) return { lead, kind: 'cancel', after: '' };
    return { lead, kind: 'rest', rest };
  }
  // (A doubtful emoji, "?" or trailing dots make the yes no clear yes, whatever else is said.)
  const whole = t.replace(HARMLESS, ' ').replace(/\s+/g, ' ').trim();
  const rest = pastYesFillers(whole);
  if (!rest) return badEmoji || asked || dots ? { lead, kind: 'doubt', after: '' } : { lead, kind: 'plain' };
  if (TRAILS.test(rest)) return { lead, kind: 'doubt', after: '' };
  // ("yes it was £40", "yes £40", "yes it's £40 now": another amount than the one asked about. No yes to it as asked.)
  if (/^(?:(?:it was|it'?s|its|it is|that was|should be|it should be|should have been|it should have been|i meant|meant|now)\s+)?[£$€₦]?\d[\d,]*(?:\.\d{1,2})?k?(?:\s+(?:now|instead))?$/.test(rest)) return { lead, kind: 'doubt', after: '', amount: true };
  if (AMOUNT_CHANGE.test(rest) || /\bbut (?:(?:make it|it'?s|its|it is|it was|should be|it should be|only|just) )?[£$€₦]?\d[\d,]*(?:\.\d{1,2})?k?$/.test(whole)) return { lead, kind: 'doubt', after: '', amount: true };
  if (TAKE_BACK_WORD.test(rest)) {
    // (What is left once the take-back words are dropped: "how much is left this week" of "yes wait how much is left this week".)
    let after = rest;
    let paused = true;
    for (let i = 0; i < 6; i++) {
      const m = TAKE_BACK_WORD.exec(after);
      if (!m) break;
      if (!PAUSE_WORD.test(m[0])) paused = false;
      after = pastYesFillers(after.slice(m[0].length).replace(/^(?:(?:a|one) (?:sec|second|minute|min)|that|it|this|a moment|mate|thoughts?)\b/, '').trim());
    }
    // ("yes wait yes", "yes hang on, yes go ahead": a yes again after a pause only. Never after a negation, a doubt or a cancel.)
    if (paused && after && /^(?:yes|yeah|yep|yup|go on|go ahead|do it|save it|start it)\b/.test(after) && !CLEAR_CANCEL.test(after) && !badEmoji && !asked && !dots) {
      const again = readReply(after);
      if (again.lead === 'confirm' && again.kind === 'plain') return { lead, kind: 'plain' };
    }
    return CLEAR_CANCEL.test(rest) ? { lead, kind: 'cancel', after } : { lead, kind: 'doubt', after };
  }
  if (badEmoji || dots) return { lead, kind: 'doubt', after: '' };
  // ("yes but £40 on games": a "but" straight after the yes makes it no plain yes; the rest may still be a message of its own.)
  return { lead, kind: 'rest', rest, ...(/^but\b/.test(whole) ? { but: true } : {}) };
}

/** A plain yes: (a) or (b) above. */
export function plainYes(raw: string): boolean {
  const r = readReply(raw);
  return r.lead === 'confirm' && r.kind === 'plain';
}
/** A plain no: (a) or (b) above. */
export function plainNo(raw: string): boolean {
  const r = readReply(raw);
  return r.lead === 'decline' && r.kind === 'plain';
}

/**
 * MR2a finding 1: the strict YES (send money's read-back, forget everything) judged on the RAW text: the yes word(s), then only "!", one
 * ".", a comma, and positive emoji. "yes 🤔", "yes 👎", "yes..", "yes…", "yes?" are never it. `words` is the caller's own strict pattern
 * for the words (send money keeps its "yes send it", "aye", "yass"); it is tested on the text with the allowed marks removed.
 */
export function strictYesRaw(raw: string, words: RegExp): boolean {
  const s = String(raw ?? '').trim().replace(/[’‘`]/g, "'");
  if (!s || /\?|\.\.|…/.test(s)) return false;
  const emoji = s.match(EMOJI) ?? [];
  if (emoji.some((e) => !POSITIVE_EMOJI.has(e) && !POSITIVE_EMOJI.has(e.replace(/\u{FE0F}/gu, '')))) return false;
  const bare = s.replace(EMOJI, ' ').replace(/\s+/g, ' ').trim();
  // (Letters, spaces, commas and apostrophes, then optional "!"s or one ".".)
  if (!/^[\p{L}' ,]+(?:!+|\.)?$/u.test(bare)) return false;
  return words.test(bare.toLowerCase().replace(/[!.,]+/g, ' ').replace(/\s+/g, ' ').trim());
}
