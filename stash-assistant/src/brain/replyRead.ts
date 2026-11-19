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
 *  (c) Merge M6 (MR3a, the decided rule): a SEPARATE message, joined on plainly, that is one of exactly two things: a sure spend of its
 *      own (after "and" / "also" / "plus" / "oh and" / "&" / "+" or a comma or full stop: `joined`), not about the open item and not
 *      introduced by "but", "it was", "it's", "make it", "actually", "instead", "not", "only", "just"; or a question the code answers by
 *      itself, read-only, with confidence. Kind 'rest', which the caller checks with its context (router.ts clearRest); else doubt.
 * Anything else (an unknown word, a doubt, a pause, a question about the item, a negative or doubtful emoji, "?", "..", "…") is 'doubt':
 * nothing is applied, the take-back line is said and the question asked again once. A clear cancel keeps its own meaning ('cancel').
 * A miss now costs "a plain yes was asked again once", never "something applied that the person did not agree to".
 *
 * Emoji and punctuation are judged on the RAW text, before normaliseText strips them.
 */
import { normaliseText } from './rules';

/** The positive emoji a yes (or the strict YES) may carry. Any other emoji after a yes is doubt. Judged with skin tones and variation selectors removed. */
const POSITIVE_EMOJI = new Set(['👍', '✅', '👌', '🙏', '😊', '🙂', '😀', '😁', '❤', '💯', '🎉', '🙌', '😄', '😃', '☺', '🤝', '💪', '👏', '🥳', '😍', '🤗', '💚', '💙', '💜', '🧡', '💛', '🤩', '✔', '☑']);
const EMOJI = /\p{Extended_Pictographic}(?:[\u{FE0F}\u{FE0E}])?(?:[\u{1F3FB}-\u{1F3FF}])?(?:\u{200D}\p{Extended_Pictographic}(?:[\u{FE0F}\u{FE0E}])?(?:[\u{1F3FB}-\u{1F3FF}])?)*/gu;
/** Merge M6 (MR3a finding 2): "👍🏽" is "👍": skin-tone modifiers and variation selectors are taken off before the list is checked. */
function emojiBase(e: string): string { return e.replace(/[\u{1F3FB}-\u{1F3FF}\u{FE0F}\u{FE0E}]/gu, ''); }
function goodEmoji(e: string): boolean { return POSITIVE_EMOJI.has(emojiBase(e)); }
/** Merge M6 (finding 8): a lone "👍", "👌" or "✅" (any skin tone, repeated) is a yes at an ordinary yes / no question. Never the strict YES. */
const YES_EMOJI_ALONE = new Set(['👍', '👌', '✅']);
function emojiAloneYes(s: string): boolean {
  const all = s.match(EMOJI) ?? [];
  return all.length > 0 && s.replace(EMOJI, '').trim() === '' && all.every((e) => YES_EMOJI_ALONE.has(emojiBase(e)));
}
/**
 * Merge M6 (MR3a finding 6): text emoticons are judged on the raw text like emoji: ":)", ":-)", ":D", ";)" are fine; any other (":/",
 * ":(", ":s", ":|", "-_-", "¯\_(ツ)_/¯") makes a yes no clear yes. ("x" and "xx" are words: filler.)
 */
const POSITIVE_EMOTICON = new Set([':)', ':-)', ':d', ':-d', ';)', ';-)', '=)', ':]', ':))', ':)))', '(:']);
const EMOTICON = /(?<![\p{L}\p{N}£$€₦])(?:[:;=][-'^o]?[()[\]/\\|*@$<>{}dpsox3]+|[()[\]/\\|]+[-']?[:;=]|[-^>o]_+[-^<o]|¯\\?_\(ツ\)_\/?¯|\(ツ\)|ツ)(?![\p{L}\p{N}])/gu;
function emoticons(s: string): string[] { return s.match(EMOTICON) ?? []; }

/** The leading reply words. ("ok", "sure", "go on" lead a yes as they always have; "yes please" is one.) Longest first. */
// (Merge M6, finding 8: "100%", "fine by me", "lovely", "great", "okey dokey" lead a yes too; "not this time", "no need" lead a no.)
// (Merge M7, T3: "that works", "works for me", "sounds good (to me)", "that would be great" lead a yes, so "that works 🤔" and "that works.." are
// judged here, as a yes with doubt, never applied by another reader.)
const YES_LEAD = String.raw`sounds good to me|sounds great to me|sounds good|sounds great|that works for me|that works|works for me|that would be (?:great|lovely|brilliant|perfect|amazing|good|ideal)|that'?d be (?:great|lovely|brilliant|perfect|amazing|good|ideal)|sure thing|okey dokey|okie dokie|okey doke|fine by me|100 ?%|100 percent|lovely|great|yes|yeah|yea|yeh|yh|yep|yup|ya|ye|aye|yess+|yass+|yas|ok|okay|sure|go on|go ahead`;
// (Merge M7, T3: "absolutely not", "of course not", "definitely not", "certainly not", "no way", "not at all" are plain noes; GENERIC_YES and
// yesNoOf read them as a yes.)
const NO_LEAD = String.raw`(?:absolutely|of course|definitely|certainly|defo|deffo|course) not|no way|no need|not (?:at all|this time|now|today|yet|for now|right now|at the moment|atm|for me|really|interested|needed)|no|nah|nope|naw`;
const HEAD = new RegExp(`^(${YES_LEAD}|${NO_LEAD})(?![\\p{L}\\p{N}'])`, 'u');
/**
 * Merge M6 (finding 8): everyday yes / no words that are a reply only as the WHOLE text (with filler round them): "absolutely", "fine",
 * "of course", "kk", "y", "n", "don't". Leading a longer text ("right, I spent £5…", "fine, whatever") they are no reply at all.
 */
// (Merge M7, T3: every yes word of rules.ts YES_WORDS and engine/answers.ts GENERIC_YES is read here, so the one reader decides them all.)
// (Review MR5a A1: "that's ok", "that's fine" alone often mean "no thanks, leave it": never a yes on their own; filler after a real yes.
// A2: a verb yes, "save it", "start it", "use it", "send it", names an action: alone it is a yes only where the caller says the question is
// about that action (readReply's `verbs`); at "Undo the £12?" or "Cancel your goal?" it would mean the opposite.)
const ALONE_YES = /^(?:yee|okey|confirm|confirmed|let'?s do it|lets do it|let'?s go|lets go|i do|it is|totally|absolutely|definitely|defo|deffo|of course|ofc|course|certainly|alright|all right|alright then|fine|perfect|correct|right|that'?s right|thats right|that'?s correct|sounds good|sounds great|go for it|do it|please do|k|kk|y|cool|brilliant|nice one|spot on|bang on|grand|sweet|exactly|indeed|agreed|go on then|alright go on|alright go ahead|all right go on|that'?s (?:great|perfect|brilliant|lovely|spot on)|thats (?:great|perfect|brilliant|lovely|spot on)|(?:i'?m |im )?happy with that|deal|sounds like a plan|that'?s a plan|let'?s do that|lets do that|go for it then|do it then)$/;
// (Review MR5a A4: "i'm good" and "not quite" are no answer to a question of fact, "Was it a refund?": never a no on their own.)
const ALONE_NO = /^(?:n|don'?t|dont|do not|no no|nah nah|negative)$/;
/** The action verbs a yes may carry: "save it", "start it", "use that". A yes only where the caller passes them (readReply `verbs`). */
const VERB_PHRASE = String.raw`(?:save|start|send|split|add|use|move|count|log|plan on|book) (?:it|that|this|them)(?: all| please| now)?|add them all|put it on`;
const VERB_ALONE = new RegExp(`^(?:${VERB_PHRASE})$`);
const VERB_HEAD = new RegExp(String.raw`^(?:${VERB_PHRASE})\b[\s,]*`);

// ---------------------------------------------------------------------------------------------------------------------------------------
// The ALLOW-lists. Be generous: a miss here only means a plain yes is asked again once.
// ---------------------------------------------------------------------------------------------------------------------------------------

/**
 * Harmless phrases that hold a negative or doubtful word ("no worries", "not a bad idea", "can't go wrong", "i don't see why not"). They
 * are dropped first, wherever they are, so their "no" / "not" never reads as a take-back.
 */
export const HARMLESS = new RegExp(String.raw`(?:\b(?:` + [
  String.raw`no,? not a problem`, String.raw`no (?:problem|probs|prob|worries|worry|doubt(?: about it)?|bother|stress|issues?|harm|hassle|drama|complaints?|objections?|question(?: about it)?|reason not to|fuss|bother at all)(?: at all)?`,
  String.raw`not (?:a|an) (?:problem|bother|bad idea|issue|worry|bad shout|bad plan)`, String.raw`not at all a problem`, String.raw`not bad(?: at all)?`, String.raw`not too bad`,
  String.raw`not complaining`, String.raw`nae bother`,
  String.raw`(?:you(?: are|'re|re)|that(?:'s| is|s)|thats) not wrong`, String.raw`not wrong`, String.raw`(?:absolutely )?nothing wrong(?: with (?:that|it|this))?`,
  String.raw`never (?:better|been (?:surer|more sure))`, String.raw`why (?:ever )?not(?: then)?`,
  String.raw`(?:can'?t|cant|cannot) (?:go wrong|complain|argue(?: with that)?|fault it)`, String.raw`(?:couldn'?t|couldnt|could not) agree more`,
  String.raw`(?:wouldn'?t|wouldnt|would not) have it any other way`,
  String.raw`nothing to lose`,
  String.raw`nothing (?:else|more)`, String.raw`no more than that`, String.raw`that'?s all`, String.raw`thats all`,
  String.raw`(?:i )?(?:was|been|i'?ve been|ive been) (?:driving|at work|working|busy|asleep|out|in a meeting|in the shower|away|offline)`,
  String.raw`i forgot`, String.raw`(?:only |just )+(?:seen|saw|got) (?:this|it|that|your message|the message)`, String.raw`(?:only )?just seen (?:this|it)`,
  String.raw`(?:i )?(?:didn'?t|didnt|did not) see (?:this|it|that|your message|the message)(?: (?:before|earlier|sooner))?`,
  String.raw`(?:i )?missed (?:this|it|that|your message|the message)`, String.raw`(?:i )?(?:wasn'?t|wasnt|was not) (?:looking at|on|checking) my phone`,
  String.raw`no (?:problem|worries) at all`,
].join('|') + String.raw`)\b|\b100+ ?%|\b100+ percent\b|\b1000\b)`, 'g');

/** Words and phrases that leave a yes a plain yes (each read off the front, repeatedly). */
const YES_FILLER = new RegExp(String.raw`^(?:` + [
  String.raw`(?:thanks|thank you|cheers) for (?:the|that|your) (?:reminder|nudge|heads up|message|help|check)`, String.raw`(?:thanks|thank you|cheers) for (?:that|this|asking|checking)`,
  String.raw`(?:please )?do that`, String.raw`that'?s fine (?:by|with) me`, String.raw`thats fine (?:by|with) me`, String.raw`that is fine (?:by|with) me`, String.raw`fine with me`, String.raw`sounds about right`,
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
  String.raw`confirm (?:it|that|this|them)(?: all| please| now)?`,
  String.raw`that'?s (?:fine|great|good|right|perfect|it|the one|correct|spot on|lovely|brilliant|grand|ideal|ok|okay|grand|cool)`, String.raw`thats (?:fine|great|good|right|perfect|it|the one|correct|spot on|lovely|brilliant|grand|ideal|ok|okay|cool)`,
  // (Merge M7, finding 9: "yes that would be great", "yeah sounds good to me", "yeah that works for me", "yes do that", "yes confirm", "yes and thanks
  // for the reminder".)
  String.raw`that would be (?:great|lovely|brilliant|perfect|amazing|good|ideal)`, String.raw`that'?d be (?:great|lovely|brilliant|perfect|amazing|good|ideal)`,
  String.raw`(?:that )?sounds (?:good|great|perfect|fine|right|lovely|grand)(?: to me)?`, String.raw`(?:please )?do that`, String.raw`confirm(?:ed)?`,
  String.raw`that is (?:fine|right|correct|it)`, String.raw`that works(?: for me)?`, String.raw`works for me`, String.raw`fine by me`, String.raw`happy with that`, String.raw`(?:i'?m|im) happy(?: with that)?`,
  String.raw`all good`, String.raw`sounds (?:good|great|perfect|fine|right|lovely|grand)`, String.raw`spot on`, String.raw`bang on`, String.raw`(?:i do|it is|it was|it does|i am|i have|it has|i did)(?=[\s,]*$)`, String.raw`great`, String.raw`perfect`, String.raw`cool`, String.raw`nice one`, String.raw`nice`, String.raw`brilliant`,
  String.raw`amazing`, String.raw`sweet`, String.raw`alright`, String.raw`all right`, String.raw`lovely`, String.raw`grand`, String.raw`ideal`, String.raw`fine`, String.raw`correct`, String.raw`right`,
  String.raw`so much`, String.raw`very much`, String.raw`at all`, String.raw`really`, String.raw`very`, String.raw`honestly`, String.raw`tbh`, String.raw`just`, String.raw`well`,
  // connectives and sounds, filler only before more words (TRAILS)
  String.raw`but`, String.raw`oh`, String.raw`ah`, String.raw`um+`, String.raw`erm+`, String.raw`hmm+`, String.raw`er+`, String.raw`and`, String.raw`so`, String.raw`like`,
].join('|') + String.raw`)\b[\s,]*`);
/** Words that are filler only when more words follow ("yes um sure"). As the last word a yes trails off ("yes hmm", "yes but"): doubt. */
const TRAILS = /^(?:but|um+|erm+|hmm+|er+|and|so)$/;

/** After a no: words that leave it a plain no ("no thanks", "nah im alright", "no definitely not", "no sorry for the late reply"). */
const NO_FILLER = new RegExp(String.raw`^(?:` + [
  // (Reply edges, 19 Nov: "never mind" is read before "never", so "no never mind" is a plain no, not "no" + "mind". "no not quite", "no i
  // don't think so", "no that's not right", "no he hasn't paid yet": the no said again.)
  // (Each only as the whole rest: "no not quite, £40" or "no he hasn't paid £10" may be a correction, so no plain no.)
  String.raw`never ?mind`, String.raw`not quite(?=[\s,]*$)`, String.raw`(?:i )?(?:don'?t|dont|do not) think so(?=[\s,]*$)`,
  String.raw`(?:that'?s|thats|that is|it'?s|its|it is) not (?:right|correct|true|it)(?=[\s,]*$)`,
  String.raw`(?:it|that|he|she|they|[a-z]+) (?:hasn'?t|hasnt|has not|haven'?t|havent|have not|didn'?t|didnt|did not)(?: paid(?: (?:me|it|that))?)?(?: yet)?(?=[\s,]*$)`,
  String.raw`no need`, String.raw`no way`, String.raw`no`, String.raw`nah`, String.raw`nope`, String.raw`naw`, String.raw`not really`, String.raw`not now`, String.raw`not today`, String.raw`not this time`, String.raw`not yet`, String.raw`not for now`,
  String.raw`not at the moment`, String.raw`not at the min(?:ute)?`, String.raw`not atm`, String.raw`not right now`, String.raw`not for me`, String.raw`not interested`, String.raw`not needed`, String.raw`no need`,
  String.raw`(?:definitely|absolutely|certainly|of course|course|really|honestly) not`, String.raw`not at all`, String.raw`no way`, String.raw`never`, String.raw`(?:i'?d|id) rather not`, String.raw`rather not`,
  String.raw`(?:i'?m|im|i am) (?:good|alright|all right|ok|okay|fine|sorted)`, String.raw`all good`, String.raw`(?:it'?s|its|that'?s|thats) (?:ok|okay|fine|alright|all right)`,
  String.raw`you'?re (?:ok|okay|alright|good)`, String.raw`youre (?:ok|okay|alright|good)`, String.raw`(?:i'?m|im) ok thanks`,
  String.raw`thanks a lot`, String.raw`thank you so much`, String.raw`thank you`, String.raw`thanks`, String.raw`thank u`, String.raw`thx`, String.raw`ta`, String.raw`cheers`,
  String.raw`sorry(?: about that| for the (?:late reply|delay|wait|slow reply))?`, String.raw`so sorry`, String.raw`soz`, String.raw`apologies`, String.raw`for the late reply`, String.raw`for the delay`,
  String.raw`mate`, String.raw`bro`, String.raw`pal`, String.raw`hun`, String.raw`babe`, String.raw`love`, String.raw`dude`, String.raw`lol`, String.raw`lmao`, String.raw`haha+`, String.raw`x+`,
  String.raw`honestly`, String.raw`tbh`, String.raw`really`, String.raw`i'?m afraid`, String.raw`im afraid`, String.raw`just`, String.raw`for now`,
  String.raw`skip it`, String.raw`leave it as (?:it is|is)`, String.raw`leave it`, String.raw`forget it`, String.raw`never ?mind`, String.raw`(?:don'?t|dont) bother`,
  // (Merge M7, finding 9: the no said back, "no i haven't", "no i don't", "no it isn't", "no he hasn't"; "no don't (save it)", "no keep it":
  // after a no these agree with it. "no, thank you though".)
  String.raw`(?:i|we) (?:haven'?t|havent|have not|don'?t|dont|do not|didn'?t|didnt|did not|wasn'?t|wasnt|was not|am not|'?m not|m not)`,
  String.raw`(?:it|that|he|she|they|jay) (?:isn'?t|isnt|is not|wasn'?t|wasnt|was not|hasn'?t|hasnt|has not|haven'?t|havent|have not|doesn'?t|doesnt|does not|didn'?t|didnt|did not|won'?t|wont)`,
  String.raw`(?:it|that)'?s not`, String.raw`thats not`,
  String.raw`(?:please )?(?:don'?t|dont|do not)(?: (?:save|start|send|split|add|log|move|count|use|do|undo|cancel|change|touch|bother with) (?:it|that|this|them)(?: please)?)?`,
  String.raw`keep (?:it|them|that|this)(?: as (?:it is|is))?`, String.raw`though`,
].join('|') + String.raw`)\b[\s,]*`);
/** After a no, any of these anywhere means it is no clear no: "no ok yes", "no thanks yes please", "no actually yes", "no go ahead". */
const NO_TURNED = /\b(?:yes|yeah|yea|yep|yup|ya|yh|aye|ok|okay|sure|go on|go ahead|go for it|do it|save it|start it|please do|maybe|probably|possibly|perhaps|i think|i guess|kind of|kinda|sort of|sorta|ish|idk|dunno|not sure|unsure)\b/;

// ---------------------------------------------------------------------------------------------------------------------------------------
// Take-back and cancel words keep their own meaning: a clear cancel still lets a flow go; a pause then a yes again ("yes wait yes") is a yes.
// ---------------------------------------------------------------------------------------------------------------------------------------

// (Merge M7, T2: "keep it" after a yes means "leave it as it is" at an undo or a cancel: no clear yes.)
const TAKE_BACK_WORD = /^(?:keep (?:it|them|that|this)|give me (?:a|one) (?:min|minute|sec|second|moment|mo)|(?:just )?(?:a|one) (?:min|minute|moment|mo)|bear with(?: me)?|hang fire|let me (?:think|check|see|look)|one moment|no|nah|nope|don'?t|dont|do not|not|never|cancel|stop|abort|undo|wait|hang on|hold on|hold up|hold off|hold that(?: thought)?|scrap(?: that| it)?|scratch that|strike that|jk|j k|just kidding|just joking|kidding|joking|psych|never ?mind|nvm|on second thoughts?|second thoughts|forget (?:it|that|about it)|leave it|one sec|a sec|changed my mind|i'?ve changed my mind|oops|whoops|my bad|my mistake|wrong|that'?s wrong|thats wrong|that'?s not right|maybe|probably|possibly|perhaps|i think|i guess|i suppose|kind of|kinda|sort of|sorta|ish|idk|dunno|i dunno|i don'?t know|i dont know|not sure|unsure|or|unless|if|except|however|though|although|later|tomorrow|in a bit|in a minute|after payday|another time|some other time)\b/;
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
  /**
   * (c) candidate: something follows that may be a SEPARATE message. The caller (router.ts clearRest) decides with its context, under
   * Merge M6's rule: only a sure spend of its own, joined on plainly (`joined`: after "and" / "also" / "plus" / "oh and" / "&" / "+", or a
   * comma or full stop), not about the open item; or a question the code answers by itself. Anything else is doubt.
   */
  | { lead: 'confirm' | 'decline'; kind: 'rest'; rest: string; joined: boolean; amount?: boolean };

/** A rest the reader hands the caller for (c). */
export type RestRead = { rest: string; joined: boolean };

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

/**
 * Merge M6 (MR3a finding 6): the harmless phrases count only as WHOLE units, read off the front of the tail in order with the fillers.
 * One holding a negation ("not at all", "no rush", "can't complain") may be followed only by another harmless phrase or by soft filler
 * (thanks, mate, lol, x, please…), never by a word of agreement or certainty: "yes not at all sure" is no clear yes.
 */
const HARMLESS_HEAD = new RegExp(String.raw`^(?:` + HARMLESS.source.slice(3, -1) + String.raw`)[\s,]*`);
const SOFT = /^(?:thanks a lot|thank you so much|thank you very much|thanks so much|thank you|thanks|thank u|thx|ty|ta|cheers|please|pls|plz|mate|bro|pal|hun|babe|love|dude|man|lol|lmao|haha+|ha+|hehe+|x+|then|honestly|tbh|really|so much|very much|at all|go ahead|go on(?: then)?|go for it|do it|please do|yes|yeah|yep|yup|confirm (?:it|that|this|them)(?: all| please| now)?)\b[\s,]*/;
/** Corrections of the item: a rest introduced by one of these (or holding "instead") is never a message of its own. */
const CORRECTS = /^(?:but|it was|it'?s|its|it is|that was|that'?s|thats|make it|make that|actually|instead|not|only|just|should be|it should be|should have been|i meant|meant|no)\b|\binstead\b/;
/**
 * Merge M7 (T1, MR4a finding 1): a correction or approximation word ANYWHERE in what follows a yes or no: the rest may be the item said
 * again in other words ("yes, more like £40 on food", "yes, it was for food £40", "yes, i do £40 for food"), never a message of its own.
 */
export const CORRECTION_ANY = /\b(?:it was|it is|it'?s|its|that was|that'?s|thats|more like|rather|closer to|nearer|about|roughly|around|approx(?:imately)?|ish|make it|make that|should be|should have been|meant|actually|instead|not|only|just|really|i do|i did)\b|-ish\b|~/;
/**
 * Merge M7 (T1): after a comma or full stop only an explicit spend verb starts a spend of its own ("yes, spent 5 on coffee", "yes. paid £3 for
 * the bus"). A bare amount there ("yes, £40 on food", "yes. £40 on food") may be the item's new amount: never joined.
 */
export const SPEND_VERB_START = /^(?:i\s+)?(?:also\s+)?(?:spent|paid|bought|got|had|logged)\b/;
/** Filler words that, read off before a rest, make the rest a correction of the item ("yes actually, £40", "yes but, £40 dinner"). */
const CORRECTING_FILLER = /^(?:actually|just|but|only)$/;
function consumeYes(text: string, verbs?: RegExp): { rest: string; joined: boolean; correcting: boolean; but: boolean } {
  let t = text;
  let neg = false;
  let joined = false;
  let correcting = false;
  let but = false;
  for (let i = 0; i < 24 && t; i++) {
    // (Review MR5a A2: an action verb after the yes, "yes save it", is filler only where the caller says the question is about that action.)
    const v = verbs ? VERB_HEAD.exec(t) : null;
    if (v && v[0] && verbs && verbs.test(v[0].replace(/[\s,]+$/, '').replace(/ (?:all|please|now)$/, ''))) { t = t.slice(v[0].length).trim(); continue; }
    const h = HARMLESS_HEAD.exec(t);
    if (h && h[0]) {
      const next = t.slice(h[0].length).trim();
      neg = neg || /\b(?:no|not|never|nothing|n't|nt|cant|dont|wont|couldnt|wouldnt|didnt|wasnt|cannot)\b|n'?t\b/.test(h[0]);
      t = next;
      continue;
    }
    const re = neg ? SOFT : YES_FILLER;
    const m = re.exec(t);
    if (!m || !m[0]) break;
    const word = m[0].replace(/[\s,]+$/, '');
    const next = t.slice(m[0].length).trim();
    if (!next && TRAILS.test(word)) break;
    if (/^(?:and|oh)$/.test(word) && next) joined = joined || word === 'and';
    if (CORRECTING_FILLER.test(word) && next) correcting = true;
    // (Review MR5a A8: "yes but thanks", "yes but cheers": a "but" after a yes is never only politeness. No clear yes.)
    if (word === 'but') but = true;
    t = next;
  }
  const j = /^(?:also|plus|and)\b\s*/.exec(t);
  if (j && t.slice(j[0].length).trim()) { t = t.slice(j[0].length).trim(); joined = true; }
  return { rest: t, joined, correcting, but };
}
/** "absolutely mate", "fine thanks": the soft filler after an alone word read off its end. */
function consumeYesFillersBack(t: string): string {
  return t.replace(/(?:\s+(?:thanks|thank you|cheers|ta|mate|then|please|pls|lol|x+|haha+))+$/, '').trim();
}
/** The part of the raw tail before its first separator (a comma, a full stop, ";", "!", a new line, a spaced dash). */
function beforeSeparator(rawTail: string): string | null {
  const m = /[,;!\n]|\.(?!\d)|\s[-–—]\s/.exec(rawTail);
  return m ? rawTail.slice(0, m.index) : null;
}

/** THE reading. Pure: no state. */
export function readReply(raw: string, verbs?: RegExp): ReplyRead {
  const lower = String(raw ?? '').trim().toLowerCase().replace(/[’‘`]/g, "'");
  // (Merge M6, finding 8: a lone "👍", "👌", "✅" is a plain yes. Never the strict YES: strictYesRaw wants the word.)
  if (emojiAloneYes(lower)) return { lead: 'confirm', kind: 'plain' };
  const head = HEAD.exec(lower);
  if (!head) {
    const whole = clean(lower.replace(EMOJI, ' ').replace(EMOTICON, ' '));
    const alone = consumeYesFillersBack(whole);
    if (whole && (ALONE_YES.test(alone) || (!!verbs && VERB_ALONE.test(alone) && verbs.test(alone.replace(/ (?:all|please|now)$/, ''))))) {
      const bad = (lower.match(EMOJI) ?? []).some((e) => !goodEmoji(e)) || emoticons(lower).some((f) => !POSITIVE_EMOTICON.has(f));
      return bad || /\?|\.\.|…|[\u200B-\u200D\u2060\uFEFF\u00AD]/.test(lower) ? { lead: 'confirm', kind: 'doubt', after: '' } : { lead: 'confirm', kind: 'plain' };
    }
    if (ALONE_NO.test(whole)) return { lead: 'decline', kind: 'plain' };
    // (Review MR6a: an action verb alone, "save it", "start it", where the caller did not say the question is about that action: a yes
    // that is not clear, asked again once: never read as a message of its own that lets the open item go.)
    if (whole && VERB_ALONE.test(alone)) return { lead: 'confirm', kind: 'doubt', after: '' };
    return { lead: null };
  }
  const lead: 'confirm' | 'decline' = new RegExp(`^(?:${NO_LEAD})$`).test(head[1]) ? 'decline' : 'confirm';
  let tail = lower.slice(head[0].length).replace(/\s[&+]\s/g, ' and ');
  const emoji = tail.match(EMOJI) ?? [];
  const faces = emoticons(tail);
  const badEmoji = emoji.some((e) => !goodEmoji(e)) || faces.some((f) => !POSITIVE_EMOTICON.has(f));
  tail = tail.replace(EMOJI, ' ').replace(EMOTICON, ' ');
  // (Zero-width and other invisible characters are no space: "yes​no" is never "yes".)
  const hidden = /[​-‍⁠﻿­]/.test(tail);
  const asked = /\?/.test(tail);
  const dots = /\.\.|…/.test(tail);
  const t = clean(tail);
  const sep = beforeSeparator(tail);
  const amountIn = (s: string) => /[£$€₦]\s?\d|\d/.test(s);
  if (lead === 'decline') {
    // (Merge M6, findings 2, 7: the no-filler is tested on the WHOLE text, so "no need" and "nah no need" are plain noes; the harmless
    // phrases are not dropped after a no: "no not a problem", "no worries" mean yes as often as no, so they are no clear no.)
    const whole = clean(lower.replace(EMOJI, ' ').replace(EMOTICON, ' '));
    const rest = past(NO_FILLER, whole, false);
    // (Emoji after a no are not judged: "nope 👎" is a no. An invisible character is never a space.)
    if (hidden) return { lead, kind: 'doubt', after: '' };
    if (!rest) return asked || dots ? { lead, kind: 'doubt', after: '' } : { lead, kind: 'plain' };
    if (NO_TURNED.test(rest) || /\b(?:problem|probs|worries|bother)\b/.test(rest)) return { lead, kind: 'doubt', after: '' };
    if (CLEAR_CANCEL.test(rest) && rest.split(' ').length <= 3) return { lead, kind: 'cancel', after: '' };
    // (Merge M7, T1: as after a yes, a comma or full stop joins only a spend verb.)
    const joined = (sep !== null && past(NO_FILLER, clean(sep), false) === '' && SPEND_VERB_START.test(rest)) || /^(?:and|also|plus)\b/.test(rest);
    return { lead, kind: 'rest', rest: rest.replace(/^(?:and|also|plus)\s+/, ''), joined, ...(amountIn(rest) ? { amount: true } : {}) };
  }
  if (hidden) return { lead, kind: 'doubt', after: '' };
  // (A doubtful emoji or emoticon, "?" or trailing dots make the yes no clear yes, whatever else is said.)
  // (Review MR6a C3: "ok that's fine", "ok that's ok": behind the weakest yes lead this is A1's "no thanks, leave it" again. No clear yes.)
  if (/^(?:ok|okay|k|kk|sure|fine by me)$/.test(head[1]) && /^(?:that'?s|thats|that is|it'?s|its) (?:fine|ok|okay|alright|all right)\b(?! (?:by|with) me\b)/.test(t)) return { lead, kind: 'doubt', after: '' };
  const read = consumeYes(t, verbs);
  const rest = read.rest;
  if (!rest) return badEmoji || asked || dots || read.but ? { lead, kind: 'doubt', after: '' } : { lead, kind: 'plain' };
  if (TRAILS.test(rest)) return { lead, kind: 'doubt', after: '' };
  // ("yes it was £40", "yes £40", "yes it's £40 now": another amount than the one asked about. No yes to it as asked.)
  if (/^(?:(?:it was|it'?s|its|it is|that was|should be|it should be|should have been|it should have been|i meant|meant|now)\s+)?[£$€₦]?\d[\d,]*(?:\.\d{1,2})?k?(?:\s+(?:now|instead))?$/.test(rest)) return { lead, kind: 'doubt', after: '', amount: true };
  if (AMOUNT_CHANGE.test(rest)) return { lead, kind: 'doubt', after: '', amount: true };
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
      const again = readReply(after, verbs);
      if (again.lead === 'confirm' && again.kind === 'plain') return { lead, kind: 'plain' };
    }
    if (CLEAR_CANCEL.test(rest)) return { lead, kind: 'cancel', after };
    return { lead, kind: 'doubt', after, ...(amountIn(rest) ? { amount: true } : {}) };
  }
  if (badEmoji || dots) return { lead, kind: 'doubt', after: '', ...(amountIn(rest) ? { amount: true } : {}) };
  // (Merge M6, findings 5, 6: a rest that corrects the item, "yes but it was £40 on dinner", "yes actually £40 dinner", "yes not at all
  // sure", "yes make it £40", is doubt: nothing applied, nothing logged; when it held an amount the line says the amount was not changed.)
  if (read.correcting || CORRECTS.test(rest)) return { lead, kind: 'doubt', after: '', ...(amountIn(rest) ? { amount: true } : {}) };
  // (Merge M7, T1: a correction or approximation word anywhere after the yes: no message of its own, so no clear yes.)
  if (CORRECTION_ANY.test(t.replace(/\bsounds about right\b/g, ' '))) return { lead, kind: 'doubt', after: '', ...(amountIn(rest) ? { amount: true } : {}) };
  // (Merge M7, T1: joined by a word, or by a comma / full stop FOLLOWED BY a spend verb. "yes £40 for the food", "yes, £40 on food": not.)
  const joined = read.joined || (sep !== null && consumeYes(clean(sep)).rest === '' && SPEND_VERB_START.test(rest));
  return { lead, kind: 'rest', rest, joined, ...(amountIn(rest) ? { amount: true } : {}) };
}

/** A plain yes: (a) or (b) above. */
export function plainYes(raw: string, verbs?: RegExp): boolean {
  const r = readReply(raw, verbs);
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
  // (Merge M6: zero-width and other invisible characters are never part of the strict YES.)
  if (/[​-‍⁠﻿­]/.test(s)) return false;
  const emoji = s.match(EMOJI) ?? [];
  if (emoji.some((e) => !goodEmoji(e))) return false;
  const bare = s.replace(EMOJI, ' ').replace(/\s+/g, ' ').trim();
  // (Letters, spaces, commas and apostrophes, then optional "!"s or one ".". Merge M6, finding 11: never a trailing comma, "yes," / "yes ,":
  // it says more is coming.)
  if (!/^[\p{L}' ,]+(?:!+|\.)?$/u.test(bare) || /,\s*$/.test(bare)) return false;
  return words.test(bare.toLowerCase().replace(/[!.,]+/g, ' ').replace(/\s+/g, ' ').trim());
}

/**
 * Merge M6 (MR3a findings 4, 10): the one reader for a question that keeps its own short word lists (the home-country ask, the onboarding
 * reminders question): the caller's yes or no words, judged on the RAW text as readReply judges it. A yes with a doubtful emoji or
 * emoticon, "?", "..", "…" or an invisible character is no yes ('doubt'); a no with "?" or an invisible character is no no. `t` is the
 * caller's own normalised form of the text, tested against its lists.
 */
export function yesNoWords(raw: string, t: string, yes: RegExp | null, no: RegExp | null): 'yes' | 'no' | 'doubt' | null {
  const s = String(raw ?? '').trim().toLowerCase().replace(/[’‘`]/g, "'");
  const hidden = /[​-‍⁠﻿­]/.test(s);
  const asked = /\?/.test(s);
  if (no && no.test(t)) return hidden || asked ? 'doubt' : 'no';
  if (yes && yes.test(t)) {
    const bad = (s.match(EMOJI) ?? []).some((e) => !goodEmoji(e)) || emoticons(s).some((f) => !POSITIVE_EMOTICON.has(f));
    return bad || hidden || asked || /\.\.|…/.test(s) ? 'doubt' : 'yes';
  }
  return null;
}
/** Merge M6 (finding 10): a doubt mark on the raw text: a doubtful emoji or emoticon, "?", "..", "…", or an invisible character. */
export function doubtMarks(raw: string): boolean {
  const s = String(raw ?? '').trim().toLowerCase();
  return /\?|\.\.|…|[​-‍⁠﻿­]/.test(s) || (s.match(EMOJI) ?? []).some((e) => !goodEmoji(e)) || emoticons(s).some((f) => !POSITIVE_EMOTICON.has(f));
}
