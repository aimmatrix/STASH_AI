// Terra stress test, round 3 (20 Nov 2026, FINDINGS-ROUND3 S6): questions about Stash itself that got the wrong answer or none:
//   "Is my information kept private?" listed what Stash keeps and never said private; "Who else can see my messages?" and "Would you
//   please tell me whether a member of your staff can read this conversation?" never said who can (the second got the week's sum);
//   "My son would like to see my spending too. Can he?" got the week's status; "How do I stop the messages if I go on holiday?" got the
//   help menu (PAUSE exists); "what can you not do" got the help menu; "how does this even work" got the week's sum.
// Each gets a fixed answer here (copy/product.ts), by rules, before any open question or model. A question is read by its PARTS (what it
// is about and what it asks) with every other word checked, so the same question in other words is the same question, and a sentence
// that only shares a word ("stop texting me", "pause the gym goal", "can he pay me back") is not. Reads only.
import type { Snapshot, UserState } from '../types';
import { normaliseText } from './rules';
import { productCopy } from '../copy/product';
import { oweOn, sendMoneyOn } from '../features';
import { splitOn } from './splitTurn';

const MAX_WORDS = 24;

/** The text as these readers see it: lower case, no punctuation, one space, a greeting or "sorry" in front dropped. */
function plain(raw: string): string {
  let t = normaliseText(String(raw ?? '')).replace(/[?!.,;:]+/g, ' ').replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 3; i++) t = t.replace(/^(?:hey|hi|hello|ok|okay|so|um|erm|stash|sorry|right|thanks|thank you|good morning|morning|quick question|i understand|one more thing|also|and|but|just wondering)\s+/, '');
  return t;
}

/** Asks: a question word, "can", "is", a question mark, or "tell me / explain / i'd like to know". */
function asks(raw: string, t: string): boolean {
  return /\?/.test(String(raw ?? '')) || /^(?:what|whats|what's|how|who|whos|who's|is|are|can|could|would|will|do|does|did|may|might|tell me|explain|i'?d like to know|i want to know|i wonder|wondering|please (?:tell|explain))\b/.test(t)
    || /\b(?:can (?:he|she|they)|is it|are they|is that)\b/.test(t);
}

/** Words that say the question is about something else (a payment, a goal, a split, a feature): never these answers. */
const OTHER_THING = /\b(?:goal|goals|split|splits|pot|pots|link|page|budget(?:ing)? plan|reminder|reminders|refund|payment link|request|qr|receipt|photo|screenshot|search|find)\b/;

// ("is my data safe", "who can see my bank details" keep trust's own line, copy/trust.ts TRUST_DATA; "is this safe?" at the bank link step
// keeps linking's. These answers are for the chat itself and for "private".)
const DATA = /\b(?:info|information|data|details|messages?|chats?|conversations?|texts?|spending|transactions|payments|account|finances|money stuff|stuff|what i (?:say|tell you|send|text)|everything)\b/;
const CHAT = /\b(?:messages?|chats?|conversations?|texts?|what i (?:say|tell you|send|text|write)|this)\b/;
const PRIVATE = /\b(?:private|privately|privacy|confidential|kept private|kept secret|secret)\b/;
const SEE = /\b(?:see|seeing|read|reading|look at|looking at|access|view|viewing|monitor|monitoring|check|checking|go through|listen|look through|has access|have access)\b/;
const WHO = /\b(?:who|anyone|anybody|someone|somebody|people|person|humans?|staff|employees?|team|member of (?:your |the )?(?:staff|team)|members of (?:your |the )?(?:staff|team)|your staff|your team|stash staff|stash team|you guys|admins?|developers?|engineers?|workers?|company|real person)\b/;
const RELATIVE = /\b(?:son|daughter|wife|husband|partner|mum|mom|mam|dad|mother|father|parents?|family|kids?|children|child|carer|brother|sister|boyfriend|girlfriend|fiance|fiancee|other half|grandson|granddaughter|friend|flatmate|accountant)\b/;
const SHARE_ASK = /\b(?:see|look at|access|view|share|sharing|join|add|added|have access|get access|use it|use this|check|keep an eye|follow|watch|read|show)\b/;
const MINE = /\b(?:spending|account|money|finances|figures|budget|this|it|my stuff|chat|messages|what i spend|how i'?m doing|transactions)\b/;

const STOP_WORD = /\b(?:stop|pause|mute|quiet|silence|turn off|switch off|hold|break from|snooze|suspend|freeze)\b/;
const MESSAGES = /\b(?:messages?|texts?|texting|notifications?|you|stash|it|everything|updates|daily|morning)\b/;
const AWAY = /\b(?:holiday|holidays|vacation|away|abroad|travelling|traveling|break|trip|for a (?:week|bit|while|few days|month|fortnight)|while i'?m|when i'?m|until i'?m back|till i'?m back|for now|for a few weeks)\b/;

const LIMITS = [
  /^what (?:can'?t|cant|can not|cannot|can you not|can stash not|don'?t|dont|do you not|won'?t|wont) (?:you|u|stash|you guys)? ?(?:do|help with|help me with)$/,
  /^what can (?:you|u|stash) not (?:do|help with)$/,
  /^(?:what are|whats|what's|what is) (?:your|stash'?s|the) (?:limits|limitations|limit)$/,
  /^(?:is there|are there) (?:anything|things|stuff) (?:you|u|stash) (?:can'?t|cant|cannot|can not|don'?t|dont|won'?t) (?:do|help with)$/,
  /^(?:what do|what does) (?:you|u|stash) not do$/,
  /^(?:anything|what) (?:you|u|stash) (?:can'?t|cant|cannot|can not) do$/,
  /^what (?:are|is) (?:you|u|stash) (?:unable|not able|not allowed) to (?:do|help with|help me with)$/,
  /^what (?:can'?t|cant|cannot|can not|won'?t|wont) (?:you|u|stash) help (?:me )?with$/,
  /^(?:what (?:don'?t|dont|do) (?:you|u|stash) (?:not )?(?:cover|handle))$/,
];

const THING = String.raw`(?:this|stash|you|u|this app|the app|this service|the service|this thing|this bot|it all|all this)`;
const HOW = [
  new RegExp(String.raw`^how (?:does|do|will) ${THING} (?:even |actually |really |exactly )?work(?: exactly)?(?: then)?(?: in simple terms| simply| in plain english)?$`),
  new RegExp(String.raw`^(?:can|could|would) you (?:please )?explain (?:to me )?how ${THING} works(?: in simple terms| simply| in plain english)?(?: to me)?(?: please)?$`),
  new RegExp(String.raw`^(?:can|could|would) you (?:please )?explain (?:${THING}|it) (?:to me )?(?:in simple terms|simply|in plain english)(?: please)?$`),
  new RegExp(String.raw`^(?:explain|tell me) how ${THING} works(?: in simple terms| simply)?$`),
  new RegExp(String.raw`^i'?m (?:not (?:entirely |really |quite )?sure|unsure|confused about) how ${THING} works(?: could you explain(?: it)?(?: to me)?(?: in simple terms)?(?: please)?)?$`),
  /^(?:what do you (?:actually |even )?do|what does stash (?:actually |even )?do|what is (?:this|stash)|whats this|what's this|what is this app|what are you for|what's the point of (?:this|you|stash))$/,
  /^how (?:does|do) (?:this|it) (?:even |actually )?work then$/,
  /^how do i use (?:this|stash|you|the app)$/,
  new RegExp(String.raw`^what (?:exactly |actually |even )?(?:does|do) ${THING} (?:actually |even )?do(?: exactly)?(?: for me)?$`),
];

/** How Stash works asked at more length: "I am not entirely sure how this service works. Could you explain it to me in simple terms?" */
const HOW_CORE = /\b(?:how (?:does |do |will )?(?:this|stash|the app|this app|this service|the service|this thing|you) (?:even |actually |really |exactly )?works?|how (?:you|stash|this) works|what (?:do|does) (?:you|stash) (?:actually |even )?do)\b/;
const HOW_ALSO = new Set(['i', 'am', "i'm", 'im', 'not', 'entirely', 'really', 'quite', 'sure', 'unsure', 'confused', 'about', 'could', 'can', 'would', 'will',
  'you', 'u', 'please', 'explain', 'it', 'this', 'that', 'to', 'me', 'in', 'simple', 'simply', 'plain', 'english', 'terms', 'words', 'good', 'morning',
  'afternoon', 'evening', 'hello', 'hi', 'tell', 'how', 'so', 'just', 'bit', 'a', 'little', 'the', 'basics', 'help', 'understand', 'know', 'want', 'to',
  'like', "i'd", 'id', 'wondering', 'wonder', 'if', 'exactly', 'what', 'is', 'and', 'thank', 'thanks', 'you', 'kindly', 'briefly', 'again', 'me', 'pls']);
function howItWorks(t: string): boolean {
  if (!HOW_CORE.test(t) || t.split(' ').length > 24) return false;
  return t.replace(new RegExp(HOW_CORE.source, 'g'), ' ').split(/\s+/).filter((w) => w && !HOW_ALSO.has(w)).length === 0;
}

/** The fixed answer for a question about how Stash works or who sees what, or null. Reads only. */
export function productReply(_state: UserState, raw: string, snapFor: () => Snapshot | undefined = () => undefined): string | null {
  const t = plain(raw);
  if (!t || t.split(' ').length > MAX_WORDS) return null;
  // ("how do I stop the messages if I go on holiday", "can you pause while i'm away": PAUSE, never the help menu.)
  if (STOP_WORD.test(t) && MESSAGES.test(t) && AWAY.test(t) && !OTHER_THING.test(t) && !/\b(?:spending|buying|paying)\b/.test(t)) return productCopy.PAUSE;
  if (!asks(raw, t) || OTHER_THING.test(t)) return null;
  // ("My son would like to see my spending too. Can he?", "can my wife have access", "can i share this with my partner".)
  if (RELATIVE.test(t) && SHARE_ASK.test(t) && MINE.test(t) && !/\b(?:owe|owes|pay|paid|send|sent|split|lend|lent)\b/.test(t)) return productCopy.SHARE;
  // ("who else can see my messages", "can a member of your staff read this conversation", "does anyone at stash read this".)
  if (WHO.test(t) && SEE.test(t) && CHAT.test(t) && !/\bbank details\b/.test(t)) return productCopy.WHO_SEES;
  // ("Is my information kept private?", "is this chat confidential", "do you keep my data safe".)
  if (PRIVATE.test(t) && (DATA.test(t) || CHAT.test(t)) && !/\bprivate mode\b/.test(t) && /^(?:is|are|do|does|will|can|how|i'?d like to know|tell me)\b/.test(t)) return productCopy.PRIVATE;
  if (LIMITS.some((re) => re.test(t))) return productCopy.limits({ send: sendMoneyOn(), split: splitOn(), owe: oweOn() });
  if (HOW.some((re) => re.test(t)) || howItWorks(t)) {
    const snap = snapFor();
    const plan = snap && snap.plan.incomeWeekly > 0 ? snap.plan : null;
    return productCopy.how(plan ? { budget: plan.budget, available: plan.available, prorated: plan.prorated } : null);
  }
  return null;
}

export const _test = { plain };
