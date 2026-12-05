// Owner request, 4 Dec 2026: "users can report issues there in the chat and get it sent to me". A person texts "report a problem: the
// link didn't open", "bug: my balance is wrong", "feedback: love it" or just "REPORT"; their words go to the owner's phone as an iMessage
// (Deps.ownerText, set from REPORT_TEXT_TO or else ALERT_TEXT_TO in server/index.ts) and they get one line back. Rules only: no model is
// called. Always on: with no owner number set up, the person is told to email support instead (never "sent" when it was not).
//
// With no details ("report a problem", "I found a bug", "REPORT") Stash asks what happened and the NEXT text, within REPORT_WAIT_MS, is
// the report ("never mind" drops it). Crisis words, a typed secret (masked) and the security steps are read before this (router.ts).
//
// Broadened (owner, 5 Dec 2026: "people might report it in a different way"): complaints, "tell the devs ...", "the app keeps crashing",
// "why aren't you replying", typos and Pidgin are taken too. A vague complaint that names nothing ("it's not working", "I keep getting an
// error") gets an offer first (copy.OFFER: YES sends it, more words are added to it), and only when nothing else is open; one about a
// link, a bank, a card or a payment is always left to its own handler (NOT_MINE).
//
// FAIL-SAFE: only plain report words are taken ("report on my spending" or "I have a problem with my budget" go where they always went);
// at most REPORTS_PER_DAY per person and OWNER_TEXTS_PER_HOUR in all are texted (an owner's phone is never flooded); links in the words
// are broken so the owner can't tap one by mistake; the words are never logged.
import type { Deps, IsoTime, OutboundKind, UserState } from '../types';
import { channelOf } from '../transport';
import { reportCopy as copy } from '../copy/report';
import { errorName } from '../log';

/** How long Stash waits for the report after asking what happened. */
export const REPORT_WAIT_MS = 30 * 60_000;
/** The most reports one person can send in 24 hours. */
export const REPORTS_PER_DAY = 5;
/** The most report texts the owner gets in one hour (a fixed window from the first). */
export const OWNER_TEXTS_PER_HOUR = 30;
/** The most characters of a report the owner gets. */
export const REPORT_MAX_CHARS = 800;
const DAY_MS = 24 * 60 * 60_000;
const HOUR_MS = 60 * 60_000;

type Kind = 'problem' | 'feedback';
/**
 * What a text says. `words`: what goes to the owner (null: nothing yet, ask what happened). `offer`: a vague complaint ("it's not
 * working") that names nothing: taken only when nothing else is open (reportWants `quiet`), and Stash asks before anything is sent.
 */
type Read = { kind: Kind; words: string | null; offer?: true; /** "I got an error", "the app is broken": left to an open flow or bank linking (they read their own trouble). */ soft?: true };

const LEAD = /^(?:hey|hi|hello|hiya|yo|ok|okay|so|um|erm|uh|ugh|omg|bruh|bro|mate|stash(?=\s*[,:!-])|please|pls|plz|sorry|hey stash|hi stash|excuse me|quick one|just so you know|fyi|btw|by the way|heads up)[\s,!.:-]+/i;
const TAIL = /[\s,]+(?:lol|lool|pls|please|plz|again|now|today|tbh|rn|right now|smh|mate|bro|fam|guys|man|ffs|honestly|seriously|tho|though|at all|anymore|any more|for me)[\s!.]*$/i;
/** Stash itself, as people name it. */
const ME = String.raw`(?:stash app|stash bot|stash|you|u|ya|ur app|your app|the app|this app|app|the assistant|this assistant|assistant|the bot|this bot|bot|the chat|this chat|the chatbot|chatbot|the service|the website|the site|the page|this thing)`;
/** "you're", "it's", "stash's": the short form joined to the word before. */
const JOINED = String.raw`(?:'s|'re|s|re)?`;
const ME_OR_IT = String.raw`(?:${ME}|this|it|that)`;
const ABOUT = String.raw`(?:\s+(?:with|about|in|on|for|regarding)\s+${ME_OR_IT})?`;
/** The people behind Stash. */
const TEAM = String.raw`(?:the |your |ur |stash'?s? )?(?:stash team|team|devs?|developers?|dev team|tech team|owners?|founders?|support|support team|customer service|admins?|creators?|makers?|staff|boss|people (?:who|that) (?:made|built|run|make|own) ${ME_OR_IT}|whoever (?:made|built|runs|makes|owns) ${ME_OR_IT}|team behind ${ME_OR_IT})`;
const TO_TEAM = String.raw`(?:\s+to\s+${TEAM})?`;
/** What follows: details after a colon, dash or comma, or after "that", "where", "because", "when"... */
const DETAIL = String.raw`(?:\s*[:;,.!\-–—]+\s*([\s\S]+)|\s+(?:that|where|because|bc|cos|cause|coz|as|when|whenever|every time|everytime|after|if|so|and|but|since)\s+([\s\S]+))?[\s.!]*`;
/** Any words after (a whole complaint is sent as it is). */
const REST = String.raw`(?:[\s\S]*)`;
const INTRO = String.raw`(?:(?:i |i'd |id |i would |we |just )?(?:want|wanted|need|needed|would like|wanna|like|'d like|am trying|'m trying|im trying|tried) to |(?:can|could|may|do) (?:i|we) |how (?:do|can|could|should) (?:i|we) |where (?:do|can) i |let me |i'?m going to |im going to |i'?ll |ill |gonna |i'?m |im |i am |i )?`;
const THING = String.raw`(?:a |an |this |that |the |another |one more |some |my |few |a few )?(?:problems?|issues?|bugs?|faults?|glitch(?:es)?|errors?|complaints?|crash(?:es)?|tickets?|support tickets?|bug reports?|error reports?|problem reports?|feedback|suggestions?|ideas?)`;
const VERB = String.raw`(?:report(?:ing)?|reprot|repot|reoprt|raport|flag(?:ging)?|log(?:ging)?|rais(?:e|ing)|submit(?:ting)?|fil(?:e|ing)|lodg(?:e|ing)|mak(?:e|ing)|open(?:ing)?|send(?:ing)?|leav(?:e|ing)|shar(?:e|ing)|giv(?:e|ing))`;
const BROKEN = String.raw`(?:not working|not workin|not wroking|not owrking|broken|broke|buggy|bugged|bugging(?: out)?|glitching(?: out)?|glitchy|glitched|crashing|crashed|crashes|keeps crashing|frozen|freezing|froze|playing up|acting up|acting weird|acting funny|being weird|messed up|messing up|lagging|laggy|slow|not responding|not replying|not answering|not loading|not opening|not sending|not updating|not showing)`;
/** (A vague "it" can also be "down" or "stuck"; never "wrong" or "not right": those are corrections Stash already reads.) */
const BROKEN_IT = String.raw`(?:${BROKEN}|down|stuck|dead)`;
const NOT_DO = String.raw`(?:isn'?t|isnt|is not|aint|ain'?t|won'?t|wont|will not|doesn'?t|doesnt|does not|didn'?t|didnt|did not|don'?t|dont|do not|can'?t|cant|cannot|couldn'?t|couldnt|wasn'?t|wasnt|haven'?t|havent|hasn'?t|hasnt|stopped|has stopped|keeps? not|never|aren'?t|arent|are not|not)`;
const DOING = String.raw`(?:work|working|workin|load|loading|respond|responding|reply|replying|replied|answer|answering|answered|open|opening|go through|going through|send|sending|sent|update|updating|show|showing)`;

/** Plain report words: "report: ...", "report a problem", "tell the team ...". Detail = the words after them. */
const STRONG_DETAIL: readonly (readonly [RegExp, Kind, true?])[] = [
  [/^(report|bug|bug report|problem|issue|feedback|complaint|suggestion|idea|error|glitch|crash)\s*[:\-–—]\s*([\s\S]+)$/i, 'problem'],
  [new RegExp(String.raw`^(?:please |pls |can you |could you |i want to |i'd like to |id like to |i wanna )?(?:report|reprot|repot|raport|flag)(?: (?:a |an |this |that )?(?:bug|problem|issue|error|glitch|complaint)s?)?(?: this| that| it| something)?${ABOUT}${TO_TEAM}${DETAIL}$`, 'i'), 'problem'],
  [new RegExp(String.raw`^${INTRO}${VERB}\s+${THING}${ABOUT}${TO_TEAM}${DETAIL}$`, 'i'), 'problem'],
  [new RegExp(String.raw`^(?:(?:i (?:think )?)?(?:i )?(?:found|'?ve found|ve found|have found|spotted|noticed|discovered|got|have|hit|ran into|run into|came across|keep getting|kept getting|am getting|'?m getting|im getting|get|keep seeing|am seeing|'?m seeing|see)|there'?s|theres|there is|there are|there was|found|got|getting|seeing) (?:a |an |some |this |another |the same |a weird |a strange |a big |a small |a little )?(?:bugs?|glitch(?:es)?|errors?|error messages?|error codes?|crash(?:es)?)${ABOUT}${DETAIL}$`, 'i'), 'problem', true],
  [new RegExp(String.raw`^(?:i (?:have|'?ve got|ve got|got|found|noticed|am having|'?m having|im having|keep having|had)|there'?s|theres|there is|there are|having|got) (?:a |an |some |this |another |one |a few |a small |a big |a little )?(?:problems?|issues?|complaints?|suggestions?|ideas?) (?:with|in|on|about|for) ${ME}${DETAIL}$`, 'i'), 'problem'],
  [new RegExp(String.raw`^(?:i (?:have|'?ve got|ve got|got) (?:a |one |another )?(?:complaint|suggestion|idea)|${INTRO}(?:complain|make a complaint|raise a complaint|file a complaint|suggest something|make a suggestion))(?: about ${ME_OR_IT}| for ${ME_OR_IT})?${TO_TEAM}${DETAIL}$`, 'i'), 'problem'],
  [new RegExp(String.raw`^(?:(?:i )?(?:have|got|want to give|wanna give|would like to give|'d like to give|want to leave|want to share|can i give|can i leave|can i send|how (?:do|can) i (?:give|send|leave))\s+(?:some |a bit of |you some |a little |quick |some quick |a little bit of )?feedback|feedback|quick feedback)${ABOUT}${TO_TEAM}${DETAIL}$`, 'i'), 'feedback'],
  // "tell the team the recap is broken", "let the devs know ...", "can you message the owner": the words after are the report.
  [new RegExp(String.raw`^(?:can you |could you |can u |please |pls |plz |would you |will you |i want you to |i need you to )?(?:tell|let|inform|message|text|email|notify|ping|alert|warn|update|contact|reach|get hold of) ${TEAM}(?: know)?(?:(?:\s*[:,\-–—]\s*|\s+(?:that|about)\b\s*|\s+)([\s\S]+))?[\s.!]*$`, 'i'), 'problem'],
  // "pass this on to the team: ...", "send this to the devs", "forward it to support".
  [new RegExp(String.raw`^(?:can you |could you |please |pls |plz )?(?:pass|send|forward|give|escalate|report) (?:this|that|it|these|this message|my message|this on|it on|that on)(?: on)?(?: to ${TEAM}| up)${DETAIL}$`, 'i'), 'problem'],
];

/** Stash itself named as broken ("the app keeps crashing when I open the recap", "why aren't you replying"): the whole text is sent. */
const STRONG_WHOLE: readonly RegExp[] = [
  new RegExp(String.raw`^(?:why (?:is|are|does|do|did|has|have|won'?t|isn'?t|aren'?t|doesn'?t|don'?t|didn'?t|hasn'?t|haven'?t|do you keep|does it keep) )?(?:the |this |your |ur )?${ME}${JOINED}(?: (?:is|'s|s|are|'re|re|r|keeps?|kept|has|seems|seems to be|has been|'?ve been|have been|is being|keeps on|just|literally|actually|always|still|really|so|is so|is really|is still|is just|always))* ${BROKEN}\b${REST}$`, 'i'),
  new RegExp(String.raw`^(?:why )?(?:the |this |your |ur )?${ME}${JOINED} ${NOT_DO}(?: (?:even|seem to|seems to|really|actually|properly|just|ever|always|want to|wanna|let me|letting me))? ${DOING}\b${REST}$`, 'i'),
  // "why aren't you replying", "why isn't the app loading", "why won't stash open".
  new RegExp(String.raw`^why (?:aren'?t|arent|isn'?t|isnt|won'?t|wont|don'?t|dont|doesn'?t|doesnt|didn'?t|didnt|haven'?t|havent|hasn'?t|hasnt|can'?t|cant|are|is|do|does|did|has|have) (?:the |this |your |ur )?${ME} (?:not |still not |even )?${DOING}\b${REST}$`, 'i'),
  new RegExp(String.raw`^(?:there'?s |theres |there is )?(?:something|sumn|smth|summat|somethings?) (?:went |has gone |is |'s |s |seems |looks )?(?:wrong|off|broken|not right|weird|funny) (?:with|in|on) ${ME}${REST}$`, 'i'),
  new RegExp(String.raw`^(?:what'?s|whats|what is|what'?s going on|whats going on|what happened|what'?s up|whats up|what'?s wrong) with ${ME}${REST}$`, 'i'),
  // Nigerian Pidgin: "the app no dey work", "stash don spoil", "this bot dey hang".
  new RegExp(String.raw`^(?:the |dis |this |una |your )?(?:app|stash|bot|chat|you|una) (?:no dey|nor dey|no de|no wan|don|done|dey) (?:work|reply|respond|load|spoil|crash|hang|die|show|send|answer)\b${REST}$`, 'i'),
];

/** A vague complaint that names nothing ("it's not working", "something went wrong", "I keep getting an error"): Stash asks first. */
const WEAK: readonly RegExp[] = [
  new RegExp(String.raw`^(?:why )?(?:it|this|that|nothing|everything|things|stuff|all this)${JOINED}(?: (?:is|'s|s|are|keeps?|kept|has|seems|seems to be|has been|just|still|literally|always|really|so))* ${BROKEN_IT}\b${REST}$`, 'i'),
  new RegExp(String.raw`^(?:nothing|everything)${JOINED}(?: (?:is|seems|seems to be|just))? (?:working|loading|happening|showing|sending|updating|opening)\b${REST}$`, 'i'),
  new RegExp(String.raw`^(?:why )?(?:it|this|that|nothing|things|stuff)${JOINED} ${NOT_DO}(?: (?:even|seem to|seems to|really|actually|properly|just|ever|always))? ${DOING}\b${REST}$`, 'i'),
  new RegExp(String.raw`^(?:why (?:is|does|won'?t|isn'?t|doesn'?t|didn'?t|did|will) (?:it|this|that|nothing) (?:not )?|(?:isn'?t|doesn'?t|won'?t) (?:it|this|that) )${DOING}\b${REST}$`, 'i'),
  new RegExp(String.raw`^(?:there'?s |theres |there is )?(?:something|sumn|smth|summat) (?:went |has gone |is |'s |s |seems |looks )?(?:wrong|off|broken|not right)${REST}$`, 'i'),
  new RegExp(String.raw`^(?:error|glitch|crash|crashed|bug|bugged|broken|not working|doesn'?t work|doesnt work|it broke|it crashed|it froze|frozen|stuck)$`, 'i'),
  new RegExp(String.raw`^(?:(?:e|it|dis|this|am) (?:no dey|nor dey|no de) (?:work|load|show|send)|e don (?:spoil|crash|hang)|e dey hang)\b${REST}$`, 'i'),
];
/** A vague complaint about one of these is about their bank, a payment or a link: their own handlers answer it, never a report. */
const NOT_MINE = /\b(?:link|links|bank|banks|card|cards|payment|payments|pay|paid|transfer|transfers|send money|request|split|balance|account|accounts|monzo|revolut|barclays|lloyds|hsbc|natwest|santander|nationwide|starling|plaid|fena|£|₦|\$|€|\d)/i;

/** A link, a payment, a request or a split: their own handlers answer a complaint about one (sendMoneyTurn LINK_TROUBLE, linking). */
const LINKY = /\b(?:link|links|payment|payments|pay|paid|paying|transfer|transfers|request|requests|split|splits|send money|sent|go through|going through|went through)\b/i;

/** During a wait, a text that is plainly something else to do: the wait lets go and it is read as usual. */
const OTHER_ASK = /^(?:send|pay|request|split|transfer|move|what'?s my|whats my|what is my|how much|show me|balance|can i afford|remind|undo|cancel (?:the|that|my) (?:payment|request|split|link)|stop|start|help|billing|delete my data)\b/i;
const CANCEL = /^(?:(?:no|nah|nope|oh|ah|actually)[,\s]+)?(?:cancel|stop|no|nope|nah|no thanks|no thank you|never ?mind|nvm|nothing|forget it|forget that|forget about it|it'?s fine|its fine|all good|it'?s ok|its ok|it'?s okay|don'?t worry|dont worry|no worries|sorted|sorted it|fixed it|it'?s fixed|its fixed|it works now|working now|it'?s working now|its working now|ignore (?:that|me|it)|my bad|my mistake)[\s!.]*$/i;
const YES = /^(?:yes|yeah|yea|ya|yep|yup|yh|ye|sure|ok|okay|k|kk|please|pls|plz|yes please|go on|go ahead|do it|send it|please do|yes send it|sure thing)[\s!.]*$/i;
const ACK = /^(?:hi|hello|hey|thanks|thank you|ty|cool|right|alright|hmm|um|what|huh|\?+)[\s!.]*$/i;

/** Their words, tidied: curly quotes made plain, spaces squashed, the lead ("hey stash,") and tail ("lol") taken off. */
function tidy(raw: string): string {
  let t = String(raw ?? '').replace(/[’‘`]/g, "'").replace(/[ \t]+/g, ' ').trim();
  for (let i = 0; i < 3; i++) t = t.replace(LEAD, '').replace(/[?!]+$/, '').replace(TAIL, '').trim();
  return t;
}

/** A detail worth sending: something more than a word like "pls". */
function detail(s: string | undefined): string | null {
  const d = (s ?? '').trim();
  return d.replace(/[^\p{L}\p{N}]/gu, '').length >= 4 ? d : null;
}

const FEEDBACKISH = /\b(?:feedback|suggestions?|suggest|ideas?)\b/i;
const kindOf = (t: string, kind: Kind): Kind => (kind === 'feedback' || FEEDBACKISH.test(t) ? 'feedback' : 'problem');
/** How many words a complaint has beyond the complaint itself: the whole text goes when it says more than "the app is broken". */
const SAYS_MORE = 7;

/**
 * "report a problem: the link broke" -> a problem with its words; "REPORT" -> a problem, no words yet; "the app keeps crashing when I open
 * my recap" -> a problem, the whole text; "it's not working" -> an offer; anything else null.
 */
export function readReport(raw: string): Read | null {
  const t = tidy(raw);
  if (!t) return null;
  if (/^(?:report|reprot|bug|bug report|issue|problem|complaint|complain|feedback|suggestion)$/i.test(t)) return { kind: kindOf(t, 'problem'), words: null };
  for (const [re, kind, soft] of STRONG_DETAIL) {
    const m = re.exec(t);
    if (!m) continue;
    // (The prefix form captures its label first: the words are the last group that matched.)
    const groups = m.slice(1).filter((g) => g !== undefined);
    const label = re === STRONG_DETAIL[0][0] ? groups.shift() : undefined;
    return { kind: kindOf(label ?? t.slice(0, t.length - (groups.at(-1)?.length ?? 0)), kind), words: detail(groups.at(-1)), ...(soft ? { soft } : {}) };
  }
  if (STRONG_WHOLE.some((re) => re.test(t))) {
    // ("you didn't send the link", "why isn't the payment going through": their own handlers answer those. One about a bank, a card or the
    // balance is offered first, as a vague one is.)
    if (LINKY.test(t)) return null;
    if (NOT_MINE.test(t)) return { kind: 'problem', words: String(raw).trim(), offer: true };
    return { kind: 'problem', words: t.split(/\s+/).length >= SAYS_MORE ? String(raw).trim() : null, soft: true };
  }
  if (WEAK.some((re) => re.test(t)) && !NOT_MINE.test(t) && !LINKY.test(t)) return { kind: 'problem', words: String(raw).trim(), offer: true };
  return null;
}

/** Links broken so they can't be tapped on the owner's phone ("evil.com/x" -> "evil[.]com/x", "https://" -> "https[:]//"). */
export function defang(text: string): string {
  return text.split(/(\s+)/).map((tok) => (/^(?:[a-z][a-z0-9+.-]*:\/\/)?(?:[\w-]+\.)+[a-z]{2,}(?:[/?#:]\S*)?$/i.test(tok.replace(/[),.!?'"]+$/, ''))
    ? tok.replace(/:\/\//g, '[:]//').replace(/\./g, '[.]')
    : tok)).join('');
}

let ownerWindowStart = -Infinity;
let ownerTextsInWindow = 0;
/** Tests: start the owner's hourly count again. */
export function resetOwnerWindow(): void { ownerWindowStart = -Infinity; ownerTextsInWindow = 0; }
function ownerAllowed(nowMs: number): boolean {
  if (!(nowMs - ownerWindowStart < HOUR_MS)) { ownerWindowStart = nowMs; ownerTextsInWindow = 0; }
  if (ownerTextsInWindow >= OWNER_TEXTS_PER_HOUR) return false;
  ownerTextsInWindow += 1;
  return true;
}

/** Sends the report; answers the line for the person. */
async function pass(state: UserState, kind: Kind, words: string, o: { deps: Deps; now: Date }): Promise<string> {
  const nowMs = o.now.getTime();
  const recent = (state.flags.reportsAt ?? []).filter((at) => nowMs - Date.parse(at) < DAY_MS);
  if (recent.length >= REPORTS_PER_DAY) { state.flags.reportsAt = recent; return copy.TOO_MANY; }
  const text = o.deps.ownerText;
  if (!text || !ownerAllowed(nowMs)) {
    o.deps.log?.(`report: not sent to the owner (${text ? 'hourly limit' : 'no owner number set up'})`);
    return copy.NOT_SENT;
  }
  const clipped = words.length > REPORT_MAX_CHARS ? `${words.slice(0, REPORT_MAX_CHARS)}…` : words;
  const name = state.profile.name?.trim() || 'Someone';
  const who = state.profile.phone ? `${name}, ${state.profile.phone}` : name;
  const channel = channelOf(state) === 'imessage' ? 'iMessage' : 'WhatsApp';
  let why: string | null;
  try {
    why = await text(copy.owner(kind, who, channel, defang(clipped)));
  } catch (err) {
    why = errorName(err);
  }
  if (why !== null) {
    o.deps.log?.(`report: the text to the owner was not sent (${String(why).replace(/[^A-Za-z0-9 ]/g, '').replace(/\d{7,}/g, '').trim().slice(0, 40)})`);
    return copy.NOT_SENT;
  }
  state.flags.reportsAt = [...recent, o.now.toISOString() as IsoTime];
  o.deps.log?.('report: sent to the owner');
  return copy.SENT;
}

/**
 * Will reportTurn take this text? Synchronous on purpose: the router asks it first and only awaits the turn when it does, so every other
 * text goes on in the same tick as before (a payment's background status check is timed against that). Lets a stale wait go.
 * `quiet`: something else is open (a flow, bank linking): a vague complaint ("it's not working") is left to it.
 */
export function reportWants(state: UserState, raw: string, now: Date, photoOnly = false, quiet = false): boolean {
  const wait = state.flags.reportWait;
  const waiting = wait !== undefined && now.getTime() - Date.parse(wait.at) < REPORT_WAIT_MS;
  if (wait && !waiting) delete state.flags.reportWait;
  if (waiting && photoOnly) return true;
  if (!raw.trim()) return false;
  const read = readReport(raw);
  if (read && !((read.offer || read.soft) && quiet)) return true;
  if (!waiting) return false;
  // (A text that is plainly something else to do lets the wait go and is read as usual.)
  if (OTHER_ASK.test(tidy(raw)) && !read) { delete state.flags.reportWait; return false; }
  return true;
}

/**
 * The report turn, after reportWants said yes. True when it answered. `photoOnly`: a picture with no words came in.
 */
export async function reportTurn(
  state: UserState,
  raw: string,
  o: { deps: Deps; now: Date; photoOnly?: boolean; quiet?: boolean; say: (kind: OutboundKind, text: string) => Promise<void> },
): Promise<boolean> {
  const wait = state.flags.reportWait;
  const waiting = wait !== undefined && o.now.getTime() - Date.parse(wait.at) < REPORT_WAIT_MS;
  if (wait && !waiting) delete state.flags.reportWait;
  const ask = (kind: Kind): string => (kind === 'feedback' ? copy.ASK_FEEDBACK : copy.ASK_PROBLEM);
  if (waiting && o.photoOnly) { await o.say('question', copy.NEED_WORDS); return true; }
  if (!raw.trim()) return false;
  const t = tidy(raw);
  const read = readReport(raw);
  if (waiting) {
    const stored = wait!.words;
    if (CANCEL.test(t)) { delete state.flags.reportWait; await o.say('reply', copy.DROPPED); return true; }
    if (YES.test(t)) {
      if (!stored) { await o.say('question', ask(wait!.kind)); return true; }
      delete state.flags.reportWait;
      await o.say('reply', await pass(state, wait!.kind, stored, o));
      return true;
    }
    if (!read || read.offer || read.words === null) {
      if (ACK.test(t) || (!detail(t) && !stored)) { await o.say('question', stored ? copy.OFFER : ask(wait!.kind)); return true; }
      if (read && read.words === null && !read.offer && !stored) { await o.say('question', ask(read.kind)); return true; }
      delete state.flags.reportWait;
      const words = stored ? `${stored}\n${raw.trim()}` : raw.trim();
      await o.say('reply', await pass(state, wait!.kind, words, o));
      return true;
    }
  }
  if (!read || ((read.offer || read.soft) && o.quiet)) return false;
  if (read.offer) {
    state.flags.reportWait = { at: o.now.toISOString(), kind: read.kind, ...(read.words ? { words: read.words } : {}) };
    await o.say('question', copy.OFFER);
    return true;
  }
  if (read.words === null) {
    state.flags.reportWait = { at: o.now.toISOString(), kind: read.kind };
    await o.say('question', ask(read.kind));
    return true;
  }
  delete state.flags.reportWait;
  await o.say('reply', await pass(state, read.kind, read.words, o));
  return true;
}
