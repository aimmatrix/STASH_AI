// A group link however you say it (owner, 2 Dec 2026: "the way we worked on sending money and it just having more context… the same
// for creating a group link, like the one you want when you're sharing it to a group to play football"). A run of 69 everyday asks
// through the real router (scripts/probe-group.ts) showed 43 read wrongly: "football link, fiver a man" was logged as "£5 on man",
// "make a group link, £70 total between 14" made a £70 EACH link, "group link for football" then "a fiver" got a menu, and nothing said
// a message earlier ("the pitch was £70", "there were 14 of us") was ever joined to "make me a link so they can pay me".
// The reader in brain/groupRequestTurn.ts matches the SHAPE of a sentence ("request £5 each for football"); people do not type that shape.
//
// This reader takes the message apart into the pieces a group link is made of, wherever they sit:
//   - a word for the link ("a link", "group link", "collection", "something to send the group");
//   - who pays ("the lads", "everyone", "the football group chat", "14 of us");
//   - one amount, and whether it is what EACH pays ("£5 each", "a fiver a head", "£5pp", "everyone owes £6") or the WHOLE cost to share
//     out ("£70 total", "split £90 between 18", "the pitch was £70" with a head count);
//   - a head count ("14 of us", "14 played", "between 14", "split 12 ways");
//   - what it is for ("for football", "football link", "5 a side");
//   - words that carry nothing ("hey", "can you", "make me", "to drop in", "please").
// What the pieces add up to is said as ONE plain sentence ("group link £5 each from 14 people for football"), which
// brain/groupRequestTurn.ts reads and answers, with its own limits.
//
// FAIL-SAFE (a user's sentence): every word of the message must be one of the pieces above. One word this reader does not know, a
// second amount it cannot place, a second thing it could be for, a negation, a what-if, a question, the past ("everyone paid me £5"),
// bank details or a link: null, and the text is read exactly as before. A text with no word for a link and no ask that everyone pays is
// never a group link ("I spent £5 each on coffees", "send £5 to each of the lads"); one that names no group, no "each", no head count and
// no team game is never one either ("make a link for £20" is still a single request). Rules only: nothing here goes to a model.
// Pound accounts only (the amount words are pounds). Pure: reads `state` and what it is handed, changes nothing.
import type { CurrencyCode, IsoTime, Pence, UserState } from '../types';
import { formatExact } from '../money';
import { amountAt, phraseAt, phraseSet, poundsAndPence } from './sendLoose';
import { GROUP_EXPECTED_MAX, GROUP_EXPECTED_MIN, requestLive } from '../request/token';

/** What is asked after "How much should each person pay?" / "How many people are splitting the £70?" (UserState.groupAsk). */
export interface GroupAskHeld { at: IsoTime; need: 'amount' | 'count'; label?: string; expected?: number; totalMinor?: Pence; again?: true }

export interface GroupPieces {
  /** A word for the link was typed. */
  link: boolean;
  /** "group link", "collection", "kitty": a link for many by its name. */
  groupWord: boolean;
  /** Everyone is asked to pay: "everyone needs to pay me", "the lads owe me", "collect from the group". */
  ask: boolean;
  /** A word for making or handing over was typed ("make", "send", "get"). */
  made: boolean;
  /** A group was named or pointed at. */
  crowd: boolean;
  /** "each", "a head", "pp" was said. */
  eachSaid: boolean;
  /** A cost a group shares was named ("the pitch", "the booking"). */
  sharedCost?: boolean;
  /** "a new link", "another link": never the one made earlier. */
  fresh?: boolean;
  /** What each person pays. */
  eachMinor?: Pence;
  /** The whole cost, said as one ("£70 total", "split £90", "£70 between 14"). */
  totalMinor?: Pence;
  /** A cost with no word for each or total ("the pitch was £70"): the whole cost when a head count makes each share £1 or more. */
  costMinor?: Pence;
  /** An amount with nothing beside it ("link for the group. £5"): what each pays. */
  amountMinor?: Pence;
  count?: number;
  label?: string;
  /** The label is only the cost's own word ("the pitch"): any other name said for the link wins over it. */
  weakLabel?: boolean;
}

const BREAK = ',';
/** "5 a side", typed as one thing: kept whole as what the link is for, never read as an amount. */
const SIDE = /\b(\d{1,2}|five|six|seven|eight|nine|eleven)[ -]?a[ -]?side\b/g;
const SIDE_MARK = /^§(\d+)$/;
const WORD = /^\p{L}[\p{L}'-]*$/u;

/** Never a group link ask: a negation, a what-if, the past, someone else's words, a question in words. */
const NOT_AN_ASK = /\b(?:don'?t|do not|dont|never|not|isn'?t|wasn'?t|won'?t|can'?t|cannot|doesn'?t|aren'?t|haven'?t|hasn'?t|couldn'?t|shouldn'?t|wouldn'?t|weren'?t|no longer|what if|if|should i|shall i|would it|did|didn'?t|didnt|have i|why|how|who|whom|which|whether|unless|without|said|says|told|tells|reckons|thinks|already|each way|e\/w)\b/;

const P_FILLER = phraseSet([
  'hey', 'hi', 'hiya', 'hello', 'yo', 'oi', 'ok', 'okay', 'k', 'right', 'alright', 'so', 'also', 'then', 'now', 'just', 'stash', 'please', 'pls',
  'plz', 'kindly', 'quickly', 'quick', 'real quick', 'thanks', 'thank you', 'thank u', 'thx', 'ta', 'cheers', 'mate', 'bro', 'bruv', 'fam', 'lol',
  'x', 'xx', 'asap', 'rn', 'right now', 'for me', 'if you can', 'if u can', 'when you can', 'can you', 'can u', 'could you', 'could u',
  'would you', 'would u', 'will you', 'will u', 'can i', 'could i', 'may i', 'can we', 'could we', 'can i get', 'can i have', 'could i get',
  'could i have', 'can we get', 'i want to', 'i wanna', 'i need to', 'need to', 'want to', 'wanna', 'i want', 'i need', 'need', 'want',
  'i have to', 'i gotta', 'gotta', "i'd like", 'id like', 'i would like', "i'd like to", 'id like to', 'i want you to', 'i need you to',
  'help me', 'let me', 'lemme', 'lets', "let's", 'go ahead and', 'um', 'erm', 'oh', 'ah', 'yeah', 'yes', 'yep', 'sure', 'and', 'innit', 'man',
  'actually', 'basically', 'literally', 'like', 'tonight', 'today', 'tomorrow', 'yesterday', 'last night', 'this week', 'last week',
  'this evening', 'this morning', 'this afternoon', 'earlier', 'just now', 'later', 'next week', 'at the weekend', 'this weekend',
  'on monday', 'on tuesday', 'on wednesday', 'on thursday', 'on friday', 'on saturday', 'on sunday', 'we played', 'we had', 'we did',
  'we just played', 'just played', 'played', "i'm organising", 'im organising', 'i am organising', 'organising', "i'm sorting",
  'im sorting', "i'm running", 'im running', 'i run', 'i organise', 'we got', 'we have', "we've got", 'weve got', 'got', 'there is',
  "there's", 'theres', 'again',
]);
/** Makes, gets or hands over the link; carries nothing by itself. */
const P_MAKE = phraseSet(['make', 'create', 'set up', 'setup', 'sort', 'sort out', 'whip up', 'knock up', 'do', 'generate', 'build', 'get',
  'give', 'send', 'draft', 'spin up', 'put together', 'rustle up', 'set me up', 'set me up with', 'sort me out', 'sort me out with',
  'hook me up', 'hook me up with', 'fix me up with']);
const P_LINK = phraseSet(['link', 'links', 'group link', 'group links', 'payment link', 'pay link', 'money link', 'group payment link',
  'group pay link', 'group request', 'group collection', 'collection', 'kitty', 'whip round', 'whip-round', 'whipround',
  'one of those links', 'one of them links', 'one link', 'something to send', 'something i can send', 'something to share', 'paylink']);
const GROUP_LINK = /group|collection|kitty|whip/;
const P_GLUE = phraseSet(['a', 'an', 'the', 'of', 'some', 'that', 'it', 'one', 'new', 'another', 'me', 'us', 'money', 'cash', 'their share',
  'the money', 'out', 'up', 'thing', 'for it', 'for that', 'for this', 'for them', 'for everyone', 'for everybody', 'for us', 'so', 'so that',
  'where', 'which', 'here', 'heres', "here's", 'about', 'around', 'roughly', 'only', 'back', 'share', 'using', 'via', 'with a', 'through']);
/** The whole cost, said as one. */
const P_TOTAL = phraseSet(['total', 'in total', 'altogether', 'all in', 'all together', 'overall', 'all told', 'split', 'splitting',
  'split equally', 'split evenly', 'divide', 'divided', 'dividing', 'shared', 'equally', 'evenly', 'for the lot', 'the lot']);
/** A cost, with no word for whether it is each person's or the whole. */
const P_COST = phraseSet(['was', 'cost', 'costs', 'cost me', 'costs me', 'cost us', 'came to', 'comes to', 'is', 'its', "it's", 'it was',
  'it is', 'that was', 'thats', "that's", 'i paid', 'ive paid', "i've paid", 'we paid', 'i put', 'i spent', 'set me back', 'works out at',
  'works out', 'will be', 'is going to be', "i've booked", 'ive booked', 'i booked', 'booked', 'we booked']);
/** What a group's cost is for when nothing else is said: kept as the name only when the message gives no other. */
const P_COST_NOUN = phraseSet(['the pitch', 'pitch', 'pitch fee', 'the pitch fee', 'pitch hire', 'the pitch hire', 'the booking', 'booking',
  'the court', 'court', 'court hire', 'the hall', 'hall hire', 'the bill', 'bill', 'astro', 'the astro', 'the cage', 'on the pitch',
  'for the pitch', 'for pitch', 'for the booking', 'for the court', 'for the bill', 'for the hall']);
/** After an amount: it is what each person pays. */
const P_EACH = phraseSet(['each', 'a head', 'per head', 'per person', 'pp', 'p.p', 'apiece', 'a piece', 'a man', 'per man', 'a player',
  'per player', 'a person', 'each person', 'each player', 'a pop', 'a lad', 'per lad', 'a go', 'a game', 'per game', 'each one', 'a kid',
  'per kid', 'a child', 'per child', 'a ticket', 'per ticket', 'per head each']);
const P_OWE = phraseSet(['owes me', 'owe me', 'owes us', 'owe us', 'owes', 'owe']);
const P_COLLECT = phraseSet(['collect', 'collecting', 'collect money', 'collect the money', 'collect in', 'charge', 'charging', 'gather',
  'raise', 'get money', 'get the money', 'take money', 'take the money']);
const P_EVERYONE = phraseSet(['everyone', 'everybody', 'every one', 'all of us', 'all of you', 'all of them', 'each of us', 'each of them',
  'each of you', 'we all', 'you all', 'them all', 'us all', 'they', 'them', 'people', 'whoever played', 'everyone who played',
  'everybody who played', 'who played', 'who came', 'everyone who came', 'everyone playing', "everyone who's playing",
  'everyone who is playing', 'everyone who plays', 'whoever plays', "whoever's playing", 'whoever is playing', 'everyone in']);
const CROWD_NOUN = new Set(['lads', 'boys', 'girls', 'guys', 'ladies', 'team', 'squad', 'group', 'gc', 'chat', 'players', 'others', 'parents',
  'mums', 'dads', 'office', 'family', 'gang', 'crew', 'mates', 'friends', 'kids', 'housemates', 'flatmates', 'class', 'club', 'band',
  'neighbours', 'colleagues', 'cousins', 'table', 'whatsapp', 'groupchat']);
/** A group by one bare word. */
const CROWD_BARE = new Set(['group', 'gc', 'groupchat', 'lads', 'boys', 'girls', 'squad']);
const CROWD_LEAD = new Set(['from', 'off', 'for', 'in', 'to', 'with', 'between', 'among', 'amongst', 'into']);
const CROWD_DET = new Set(['the', 'my', 'our', 'your', 'all']);
/** People, after a number: "14 of us", "14 players", "14 played". */
const P_PEOPLE = phraseSet(['of us', 'of you', 'of them', 'people', 'players', 'persons', 'friends', 'mates', 'guys', 'lads', 'girls', 'boys',
  'others', 'folks', 'heads', 'men', 'women', 'kids', 'played', 'playing', 'came', 'turned up', 'showed up', 'showed', 'are in', 'were there',
  'are coming', 'coming', 'are playing', 'in the group', 'ppl', 'peeps']);
const P_COUNT_LEAD = phraseSet(['there were', 'there are', 'theres', "there's", 'there is', 'there was', 'we were', 'we are', "we're", 'were',
  'we had', 'we have', 'weve got', "we've got", "there'll be", 'therell be', 'there will be', 'with', 'from', 'for', 'its', "it's", 'and', 'so thats', "so that's", 'about', 'around',
  'the', 'all', 'from the', 'for the', 'for all', 'from all']);
const COUNT_STRONG = new Set(['between', 'among', 'amongst']);
const NUM_WORDS: Readonly<Record<string, number>> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20 };
/** A team game is a group by itself: "a link for football" is a group link with no other group word. */
const TEAM_GAME = /\b(?:football|footy|futsal|padel|tennis|badminton|basketball|cricket|netball|squash|volleyball|rugby|bowling|golf|hockey|dodgeball|rounders|kickabout|kick about|\d{1,2} a side|(?:five|six|seven|eight|nine|eleven) a side)\b/;
/** Never part of what a link is for: a word that would change what the message means. Any of these left over, and the text is not read. */
const STOP = new Set(('to from of at in on by with about into off over under after before during until till up down out i me my mine you your ' +
  'yours he she we they him her his hers them their it its this that these those is are was were be been being am do does did doing done ' +
  'have has had having will would can could should shall may might must not no nor never if when what whats why how who whom whose which ' +
  'where and or but so because then than as a an the send sent sending pay pays paid paying spend spent spending buy bought owe owes owed ' +
  'get got give gave made make making want wants need needs take took put ask asked tell told say said see show list check view cancel ' +
  'close delete remove stop end scrap bin undo change edit update still yet already again same last old open opened closed broken work ' +
  'works working expired gone back please each every all any some more less much many link links request requests video photo pic bank ' +
  'card account balance transfer lend lent borrow borrowed refund refunded return returned win won bet lost lose here there today help hmm ' +
  'idk dunno wait maybe nothing something anything everything nobody someone anyone yes yeah yep nope nah ok okay thanks cheers lol').split(' '));

const numAt = (w: string | undefined): number | null => (w === undefined ? null : /^\d{1,3}$/.test(w) ? Number(w) : NUM_WORDS[w] ?? null);
const labelWord = (w: string | undefined): boolean => !!w && (SIDE_MARK.test(w) || (WORD.test(w) && !STOP.has(w)));

/** A head count starting at token i: how many people, how many tokens it took, and whether its words say the amount is the whole cost. */
function countAt(toks: string[], i: number): { n: number; used: number; strong: boolean } | null {
  let j = i;
  let strong = false;
  if (COUNT_STRONG.has(toks[j])) { strong = true; j += 1; if (toks[j] === 'the' || toks[j] === 'all' || toks[j] === 'us') j += 1; }
  else j += phraseAt(toks, j, P_COUNT_LEAD);
  if (toks[j] === 'about' || toks[j] === 'around') j += 1;
  const n = numAt(toks[j]);
  if (n === null) return null;
  j += 1;
  if (toks[j] === 'ways' || toks[j] === 'way') return { n, used: j + 1 - i, strong: true };
  const people = phraseAt(toks, j, P_PEOPLE);
  if (!people && !strong) return null;
  return { n, used: j + people - i, strong };
}

/** "to send to", "i can share in", "to drop in": what they will do with the link. */
function shareAt(toks: string[], i: number): number {
  let j = i;
  const lead = /^(?:to|and|then)$/.test(toks[j] ?? '') ? 1 : /^(?:i|we)$/.test(toks[j] ?? '') && /^(?:can|could)$/.test(toks[j + 1] ?? '') ? 2
    : /^(?:so|that|which)$/.test(toks[j] ?? '') && /^(?:i|we)$/.test(toks[j + 1] ?? '') && /^(?:can|could)$/.test(toks[j + 2] ?? '') ? 3 : 0;
  if (!lead) return 0;
  j += lead;
  if (!/^(?:send|share|drop|post|put|forward|text|paste|pop|stick|chuck|fire|whatsapp)$/.test(toks[j] ?? '')) return 0;
  j += 1;
  if (/^(?:it|that|this)$/.test(toks[j] ?? '')) j += 1;
  if (/^(?:to|with|in|into|on|round|around|over)$/.test(toks[j] ?? '')) j += 1;
  if (toks[j - 1] === 'over' && toks[j] === 'to') j += 1;
  return j - i;
}

/** "to pay me back", "needs to pay", "can each chip in": paying, and whether it was asked of them ("needs to", "can", "to"). */
function payAt(toks: string[], i: number): { used: number; asked: boolean; each: boolean } | null {
  let j = i;
  let asked = false;
  const two = `${toks[j] ?? ''} ${toks[j + 1] ?? ''}`;
  if (/^(?:needs to|need to|has to|have to|got to|ought to|is to|are to)$/.test(two)) { asked = true; j += 2; }
  else if (/^(?:to|can|could|should|must|will|gotta)$/.test(toks[j] ?? '')) { asked = true; j += 1; }
  let each = false;
  if (toks[j] === 'all' || toks[j] === 'each' || toks[j] === 'just') { each = toks[j] === 'each'; j += 1; }
  const verb = toks[j] ?? '';
  const two2 = `${verb} ${toks[j + 1] ?? ''}`;
  if (/^(?:chip in|chips in|put in|puts in|cough up|settle up|square up|pay up)$/.test(two2)) j += 2;
  else if (/^(?:pay|pays|contribute|contributes)$/.test(verb)) j += 1;
  // ("send me", "give me", "transfer me" are paying only when asked of them: "everyone needs to send me £5".)
  else if (asked && /^(?:send|give|transfer|bung)$/.test(verb) && /^(?:me|us)$/.test(toks[j + 1] ?? '')) j += 1;
  else return null;
  if (/^(?:me|us)$/.test(toks[j] ?? '')) j += 1;
  if (toks[j] === 'back') j += 1;
  if (toks[j] === 'on' && (toks[j + 1] === undefined || toks[j + 1] === BREAK || toks[j + 1] === 'it')) j += toks[j + 1] === 'it' ? 2 : 1;
  return { used: j - i, asked, each };
}

/** A group named at token i ("the lads", "from everyone", "in the football group chat"), and the word inside it that says what for. */
function crowdAt(toks: string[], i: number): { used: number; label?: string } | null {
  let j = i;
  if (CROWD_LEAD.has(toks[j])) j += 1;
  const all = phraseAt(toks, j, P_EVERYONE);
  if (all) {
    j += all;
    // ("everyone in the football group": the group is named after it.)
    if (toks[j - 1] === 'in' || toks[j] === 'in') { const more = crowdAt(toks, toks[j - 1] === 'in' ? j : j + 1); if (more) return { used: j + (toks[j - 1] === 'in' ? 0 : 1) + more.used - i, ...(more.label ? { label: more.label } : {}) }; if (toks[j - 1] === 'in') return null; }
    return { used: j - i };
  }
  let det = false;
  if (CROWD_DET.has(toks[j])) { det = true; j += 1; if (toks[j] === 'the' || toks[j] === 'of') { j += 1; if (toks[j] === 'the') j += 1; } }
  if (toks[j] === 'each' && toks[j + 1] === 'of' && toks[j + 2] === 'the') { det = true; j += 3; }
  // Up to two words before the group's noun say what it is ("the football lads", "the sunday league group").
  const inner: string[] = [];
  const plainWord = (k: number): boolean => labelWord(toks[k]) && !CROWD_NOUN.has(toks[k]);
  if (plainWord(j) && CROWD_NOUN.has(toks[j + 1] ?? '')) { inner.push(toks[j]); j += 1; }
  else if (plainWord(j) && plainWord(j + 1) && CROWD_NOUN.has(toks[j + 2] ?? '')) { inner.push(toks[j], toks[j + 1]); j += 2; }
  if (!CROWD_NOUN.has(toks[j] ?? '')) return null;
  if (!det && inner.length === 0 && !CROWD_BARE.has(toks[j])) return null;
  j += 1;
  if (toks[j] === 'chat' || toks[j] === 'group') j += 1;
  if (toks[j] === 'chat') j += 1;
  return { used: j - i, ...(inner.length ? { label: inner.join(' ') } : {}) };
}

type Kind = 'each' | 'total' | 'cost' | 'plain';

/**
 * The pieces of a group link in a text, wherever they sit, or null when any word of it is not one (see the top). The caller decides what
 * they add up to. `sides`: the "5 a side" words put back into a label.
 */
export function groupPieces(raw: string): GroupPieces | null {
  let s = String(raw ?? '').replace(/[’‘`]/g, "'").replace(/\r/g, '').trim();
  if (!s || s.length > 240 || /[$€₦§]|https?:|www\.|\d{6,}|\d{2}-\d{2}-\d{2}/i.test(s)) return null;
  const lower = s.toLowerCase().replace(/\s+/g, ' ');
  if (NOT_AN_ASK.test(lower)) return null;
  // A question is an ask only as "can you …?", "could I get …?".
  if (/\?/.test(s) && !/^\s*(?:(?:hey|hi|hello|yo|ok|okay|so|stash)[,\s]+)*(?:can|could|will|would) (?:you|u|i|we)\b/i.test(s)) return null;
  const sides: string[] = [];
  s = poundsAndPence(lower.replace(/\n+/g, ` ${BREAK} `).replace(/£\s+(?=\d)/g, '£'))
    .replace(SIDE, (m: string) => { sides.push(m.replace(/-/g, ' ').replace(/\s+/g, ' ')); return ` §${sides.length - 1} `; })
    .replace(/(\d)\s?(pp|p\.p\.?)(?=\s|$|[,.!?])/g, '$1 pp')
    .replace(/(\d),(?=\d{3}(?!\d))/g, '$1');
  const cleaned = s
    .replace(/[,;:()[\]/|!?]|(?:^|\s)[-–—]+(?=\s|$)/g, ` ${BREAK} `)
    .replace(/(?<!\d)\.(?!\d)|\.(?=\s|$)/g, ` ${BREAK} `)
    .replace(/\s+/g, ' ').trim();
  if (!cleaned) return null;
  const toks = cleaned.split(' ');
  const out: GroupPieces = { link: false, groupWord: false, ask: false, made: false, crowd: false, eachSaid: false };
  const amounts: { minor: Pence; kind: Kind }[] = [];
  const labels: string[] = [];
  let run: string[] | null = null;
  let costNoun: string | undefined;
  let crowdLabel: string | undefined;
  let pendingTotal = false; // "split" / "between 14" was said before its amount
  let pendingCost = false; // "was", "cost" was said before its amount
  let pendingEach = false; // "pay", "owes" was said before its amount
  let afterPay = false; // the last piece was "pay" / "owes": a name straight after is someone else being paid
  let collect = false;
  let modal = false;
  const endRun = (): void => { if (run) labels.push(run.join(' ')); run = null; };
  const upgrade = (): boolean => { const last = amounts.at(-1); if (last && (last.kind === 'plain' || last.kind === 'cost')) { last.kind = 'total'; return true; } return false; };
  for (let i = 0; i < toks.length;) {
    const w = toks[i];
    if (w === BREAK) { endRun(); afterPay = false; pendingEach = false; i += 1; continue; }
    if (SIDE_MARK.test(w)) { if (afterPay) return null; if (!run) run = []; run.push(w); i += 1; continue; }
    let n: number;
    if ((n = phraseAt(toks, i, P_LINK))) { endRun(); out.link = true; if (GROUP_LINK.test(toks.slice(i, i + n).join(' '))) out.groupWord = true; afterPay = false; i += n; continue; }
    const share = shareAt(toks, i);
    if (share) { endRun(); afterPay = false; i += share; continue; }
    if ((n = phraseAt(toks, i, P_COST_NOUN))) { endRun(); costNoun = costNoun ?? `the ${toks.slice(i, i + n).filter((x) => !/^(?:the|for|on)$/.test(x)).join(' ')}`; pendingCost = true; pendingEach = false; out.sharedCost = true; afterPay = false; i += n; continue; }
    const count = countAt(toks, i);
    if (count) {
      if (out.count !== undefined && out.count !== count.n) return null;
      endRun(); out.count = count.n; out.crowd = true;
      if (count.strong && !upgrade()) pendingTotal = true;
      afterPay = false; i += count.used; continue;
    }
    const amount = amountAt(toks, i, false);
    if (amount) {
      endRun();
      let kind: Kind = pendingTotal ? 'total' : pendingEach ? 'each' : pendingCost ? 'cost' : 'plain';
      let j = i + amount.used;
      const each = phraseAt(toks, j, P_EACH);
      if (each) { kind = 'each'; out.eachSaid = true; j += each; }
      amounts.push({ minor: amount.minor, kind });
      pendingTotal = false; pendingCost = false; pendingEach = false; afterPay = false;
      i = j; continue;
    }
    if (/\d/.test(w)) return null; // a figure that is not an amount or a head count
    if ((n = phraseAt(toks, i, P_TOTAL))) { endRun(); if (!upgrade()) pendingTotal = true; pendingEach = false; afterPay = false; i += n; continue; }
    if ((n = phraseAt(toks, i, P_OWE))) { endRun(); if (out.crowd) out.ask = true; pendingEach = true; pendingCost = false; pendingTotal = false; afterPay = true; i += n; continue; }
    // ("can everyone pay me …": asked of them.)
    if ((w === 'can' || w === 'could' || w === 'will') && crowdAt(toks, i + 1)) { endRun(); modal = true; i += 1; continue; }
    const pay = payAt(toks, i);
    if (pay) { endRun(); if ((pay.asked || modal) && out.crowd) out.ask = true; if (pay.each) out.eachSaid = true; pendingEach = true; pendingCost = false; pendingTotal = false; afterPay = true; i += pay.used; continue; }
    if ((n = phraseAt(toks, i, P_COLLECT))) { endRun(); collect = true; out.made = true; afterPay = false; i += n; continue; }
    // "for …": a group ("for the lads"), nothing ("for it", "for £5"), or what the link is for ("for football").
    if (w === 'for') {
      const crowd = crowdAt(toks, i);
      if (crowd) { endRun(); out.crowd = true; crowdLabel = crowdLabel ?? crowd.label; afterPay = false; i += crowd.used; continue; }
      if ((n = phraseAt(toks, i, P_GLUE)) || (n = phraseAt(toks, i, P_FILLER))) { endRun(); i += n; continue; }
      if (amountAt(toks, i + 1, false)) { endRun(); i += 1; continue; }
      let j = i + 1;
      while (/^(?:the|our|my|a|an|some)$/.test(toks[j] ?? '')) j += 1;
      const words: string[] = [];
      // ("leaving do", "christmas do": the one place "do" is a thing.)
      const isWord = (k: number): boolean => labelWord(toks[k]) || (toks[k] === 'do' && words.length > 0 && /^(?:leaving|birthday|christmas|xmas|works|work|stag|hen|retirement)$/.test(toks[k - 1]));
      while (words.length < 4 && isWord(j) && !phraseAt(toks, j, P_LINK) && !phraseAt(toks, j, P_EACH) && !phraseAt(toks, j, P_FILLER) && !phraseAt(toks, j, P_TOTAL) && !crowdAt(toks, j)) { words.push(toks[j]); j += 1; }
      // ("for tonight": when, not what for.)
      if (words.length === 0 && phraseAt(toks, j, P_FILLER)) { endRun(); i += 1; continue; }
      if (words.length === 0) return null;
      // ("birthday dinner for jess": one name, said in two halves.)
      const joined: string[] = run ?? [];
      run = null;
      labels.push([...joined, ...(joined.length ? ['for'] : []), ...words].join(' ')); afterPay = false;
      i = j; continue;
    }
    const crowd = crowdAt(toks, i);
    if (crowd) { endRun(); out.crowd = true; crowdLabel = crowdLabel ?? crowd.label; afterPay = false; i += crowd.used; continue; }
    if ((n = phraseAt(toks, i, P_COST))) { endRun(); pendingCost = true; pendingEach = false; i += n; continue; }
    if ((n = phraseAt(toks, i, P_EACH))) { endRun(); out.eachSaid = true; const last = amounts.at(-1); if (last && last.kind !== 'each' && amounts.length === 1) last.kind = 'each'; i += n; continue; }
    if (w === 'new' || w === 'another' || w === 'fresh') { endRun(); out.fresh = true; i += 1; continue; }
    if ((n = phraseAt(toks, i, P_MAKE))) { endRun(); out.made = true; afterPay = false; i += n; continue; }
    if ((n = phraseAt(toks, i, P_FILLER))) { endRun(); i += n; continue; }
    if ((n = phraseAt(toks, i, P_GLUE))) { endRun(); i += n; continue; }
    if (!labelWord(w) || afterPay) return null;
    if (!run) run = [];
    if (run.length >= 3) return null;
    run.push(w);
    i += 1;
  }
  endRun();
  if (collect && out.crowd) out.ask = true;
  // What it is for: one thing only. The group's own word ("the football group") and the cost's ("the pitch") stand in when nothing else is said.
  const said = [...new Set(labels)];
  if (said.length > 1) return null;
  const label = said[0] ?? crowdLabel ?? costNoun;
  if (label) {
    const shown = label.replace(/§(\d+)/g, (_m, k: string) => sides[Number(k)] ?? '').replace(/\s+/g, ' ').trim();
    if (!shown || shown.length > 40) return null;
    out.label = shown;
    if (!said[0] && !crowdLabel) out.weakLabel = true;
  }
  // One amount; or what each pays beside the whole cost ("the pitch was £70 so £5 each"): each is the one a link needs.
  const of = (k: Kind) => amounts.filter((a) => a.kind === k);
  if (amounts.length > 2 || of('each').length > 1) return null;
  if (amounts.length === 2 && !(of('each').length === 1 && of('plain').length === 0)) return null;
  const each = of('each')[0];
  const one = amounts.length === 1 ? amounts[0] : undefined;
  if (each) out.eachMinor = each.minor;
  else if (one?.kind === 'total') out.totalMinor = one.minor;
  else if (one?.kind === 'cost') out.costMinor = one.minor;
  else if (one) out.amountMinor = one.minor;
  return out;
}

export type GroupRead =
  /** A link can be made: what each pays, with the sum it came from when a whole cost was shared out. */
  | { kind: 'make'; eachMinor: Pence; totalMinor?: Pence; count?: number; label?: string }
  /** No amount said. */
  | { kind: 'ask_amount'; count?: number; label?: string }
  /** A whole cost with no head count. */
  | { kind: 'ask_count'; totalMinor: Pence; label?: string };

type Sums = Pick<GroupPieces, 'eachMinor' | 'totalMinor' | 'costMinor' | 'amountMinor' | 'count' | 'label' | 'weakLabel'>;
/** The name to keep of two: a real one over the cost's own word, else the first. */
const betterLabel = (a: Pick<Sums, 'label' | 'weakLabel'>, b: Pick<Sums, 'label' | 'weakLabel'>): Pick<Sums, 'label' | 'weakLabel'> => {
  const pick = a.label && !a.weakLabel ? a : b.label && !b.weakLabel ? b : a.label ? a : b;
  return { ...(pick.label ? { label: pick.label } : {}), ...(pick.label && pick.weakLabel ? { weakLabel: true } : {}) };
};

/** What the pieces add up to. A whole cost is shared by the head count, each share rounded UP to the penny so it is all covered. */
export function groupReadOf(p: Sums): GroupRead {
  const base = { ...(p.count ? { count: p.count } : {}), ...(p.label ? { label: p.label } : {}) };
  const countOk = !!p.count && p.count >= GROUP_EXPECTED_MIN && p.count <= GROUP_EXPECTED_MAX;
  if (p.eachMinor) return { kind: 'make', eachMinor: p.eachMinor, ...base };
  if (p.totalMinor) {
    if (!p.count) return { kind: 'ask_count', totalMinor: p.totalMinor, ...(p.label ? { label: p.label } : {}) };
    return { kind: 'make', eachMinor: (countOk ? Math.ceil(p.totalMinor / p.count) : p.totalMinor) as Pence, totalMinor: p.totalMinor, ...base };
  }
  if (p.costMinor) {
    if (!p.count) return { kind: 'ask_count', totalMinor: p.costMinor, ...(p.label ? { label: p.label } : {}) };
    // "the pitch was £70, 14 of us" is £5 each; "football was £5, 14 of us" is £5 each too (a share under £1 is no one's football).
    if (countOk && p.costMinor / p.count >= 100) return { kind: 'make', eachMinor: Math.ceil(p.costMinor / p.count) as Pence, totalMinor: p.costMinor, ...base };
    return { kind: 'make', eachMinor: p.costMinor, ...base };
  }
  if (p.amountMinor) return { kind: 'make', eachMinor: p.amountMinor, ...base };
  return { kind: 'ask_amount', ...base };
}

/** A read as the one plain sentence brain/groupRequestTurn.ts takes: "group link £5 each from 14 people for football". */
export function groupSentence(r: GroupRead): string {
  const label = r.label ? ` for ${r.label}` : '';
  if (r.kind === 'ask_amount') return `group link${r.count ? ` from ${r.count} people` : ''}${label}`;
  if (r.kind === 'ask_count') return `group link ${formatExact(r.totalMinor)} total${label}`;
  if (r.totalMinor && r.count) return `group link ${formatExact(r.totalMinor)} total between ${r.count} people${label}`;
  return `group link ${formatExact(r.eachMinor)} each${r.count ? ` from ${r.count} people` : ''}${label}`;
}

const CANON = /^group link(?: £(\d{1,3}(?:,\d{3})*|\d{1,7})(\.\d{2})? (each|total))?(?: (?:from|between) (\d{1,3}) people)?(?: for (.{1,40}))?$/;

/** The plain sentence, read back: exactly what groupSentence writes (and the conversation memory's group shape), nothing looser. */
export function readGroupSentence(raw: string): { amountMinor?: Pence; of?: 'each' | 'total'; count?: number; label?: string } | null {
  const m = CANON.exec(String(raw ?? '').trim());
  if (!m) return null;
  const amountMinor = m[1] ? (Math.round(Number(m[1].replace(/,/g, '')) * 100) + (m[2] ? Number(m[2].slice(1)) : 0)) as Pence : undefined;
  // (What it is for: words only. A figure is in it only as "5 a side"; "for football, 60 quid split 12 ways" is not this sentence.)
  if (m[5] && (!/^[\p{L}\d' &-]+$/u.test(m[5]) || !/\p{L}/u.test(m[5]) || /\d/.test(m[5].replace(/\b\d{1,2} a side\b/g, '')))) return null;
  return { ...(amountMinor ? { amountMinor, of: m[3] as 'each' | 'total' } : {}), ...(m[4] ? { count: Number(m[4]) } : {}), ...(m[5] ? { label: m[5].trim() } : {}) };
}

/** How far back the pieces of a link may have been said ("the pitch was £70" … "there were 14 of us" … "make me a link"). */
export const GROUP_CONTEXT_MS = 30 * 60 * 1000;
export const GROUP_CONTEXT_MESSAGES = 6;
/** How long a live link by the same name is handed back as it is ("football link" the same evening), before a new one is made. */
export const GROUP_SAME_LINK_MS = 24 * 60 * 60 * 1000;
/** How long a link by the same name stays the one "a football link" means again. */
export const GROUP_SAME_AGAIN_MS = 60 * 24 * 60 * 60 * 1000;

const sameLabel = (a: string | undefined, b: string | undefined): boolean => !a || !b || a === b || a.includes(b) || b.includes(a);

/**
 * What was said about this link in the messages just before the ask: the cost, what each pays, how many, what for. Only the person's
 * own texts, only the last GROUP_CONTEXT_MS and GROUP_CONTEXT_MESSAGES, only since the last request or link was made (its pieces are
 * used up), and only texts this reader takes whole. A bare amount ("£12 lunch") is never taken: it must say each, total or a cost.
 * A text about something else ("for the cinema" when the ask says football) lends nothing.
 */
export function groupContext(state: Pick<UserState, 'inbox' | 'requests'>, now: Date, have: Sums): Sums {
  const made = Math.max(0, ...(state.requests ?? []).map((r) => Date.parse(r.createdAt) || 0));
  const from = Math.max(now.getTime() - GROUP_CONTEXT_MS, made);
  const out: Sums = { ...have };
  const hasAmount = (): boolean => !!(out.eachMinor || out.totalMinor || out.costMinor || out.amountMinor);
  const earlier = state.inbox.slice(0, -1).filter((m) => Date.parse(m.at) > from && m.text.trim() !== '').slice(-GROUP_CONTEXT_MESSAGES).reverse();
  for (const m of earlier) {
    if (m.text.includes('\n')) continue;
    const p = groupPieces(m.text);
    if (!p || (!p.weakLabel && !out.weakLabel && !sameLabel(p.label, out.label))) continue;
    // (Only a text that is plainly about a group's cost lends anything: "send jay £5" names no group and no game.)
    if (!(p.eachMinor || p.totalMinor || p.costMinor || p.count || (p.label && TEAM_GAME.test(p.label)))) continue;
    if (!hasAmount()) {
      if (p.eachMinor) out.eachMinor = p.eachMinor;
      else if (p.totalMinor) out.totalMinor = p.totalMinor;
      else if (p.costMinor) out.costMinor = p.costMinor;
    }
    if (!out.count && p.count) out.count = p.count;
    const name = betterLabel(out, p);
    delete out.label; delete out.weakLabel;
    Object.assign(out, name);
  }
  return out;
}

/** "never mind", "no", "cancel": the question is let go. */
const DROP = /^(?:(?:actually|oh|ah|erm|um|sorry|no|nah|ok|okay)[, ]+)*(?:no|nope|nah|no thanks|no thank you|cancel|cancel it|cancel that|never ?mind|nvm|forget it|forget that|leave it|scrap it|scrap that|stop|dont bother|don'?t bother|doesn'?t matter|doesnt matter|not now)(?:[, ]+(?:thanks|thank you|ta|cheers|mate))?$/;
/** The head count alone, answering "How many people are splitting the £70?". */
const LONE_COUNT = /^(?:(?:its|it's|it is|there (?:were|are|was|is)|theres|there's|we were|we are|about|around|just|only|like)\s+)*(\d{1,3}|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)(?:\s+(?:of us|people|players|lads|ppl|in total|altogether))?$/;
/** "each", "that's each": the amount asked about is what each person pays. */
const LONE_EACH = /^(?:(?:no|nah|its|it's|it is|thats|that's|that is)\s+)*(?:each|each person|per person|a head|per head|pp)$/;

export type LooseGroup =
  /** "football link" with a live football link made in the last day: that same link again (its token). */
  | { kind: 'resend'; token: string }
  | { kind: 'sentence'; sentence: string; via: 'answer' | 'loose' | 'context' | 'again'; /** No amount was found: the conversation memory may know it. */ open?: boolean }
  | { kind: 'dropped' };

/**
 * The text as the one plain group link sentence, or null (read as before). `asked`: the question Stash asked in its last message, so
 * "a fiver", "£5 each, 14 of us" or "14" answers it. `strict`: what brain/groupRequestTurn.ts's own reader makes of the text; what it
 * already reads is left to it, except a whole cost it would hand out as each person's share.
 */
export function looseGroup(
  raw: string, state: Pick<UserState, 'inbox' | 'requests'>, currency: CurrencyCode,
  o: { now: Date; asked?: GroupAskHeld; strict?: { kind: string; amountMinor?: Pence; problem?: string; label?: string; expected?: number } | null },
): LooseGroup | null {
  if (currency !== 'GBP' || typeof raw !== 'string' || !raw.trim() || raw.includes('\n')) return null;
  // (The plain sentence itself, from the conversation memory: taken as it is.)
  if (readGroupSentence(raw)) return { kind: 'sentence', via: 'loose', sentence: raw.trim() };
  const bare = raw.toLowerCase().replace(/[’‘`]/g, "'").replace(/[.!]+$/, '').replace(/\s+/g, ' ').trim();
  const p = groupPieces(raw);
  if (o.asked) {
    const held: Sums = { ...(o.asked.label ? { label: o.asked.label } : {}), ...(o.asked.expected ? { count: o.asked.expected } : {}), ...(o.asked.totalMinor ? { totalMinor: o.asked.totalMinor } : {}) };
    if (DROP.test(bare)) return { kind: 'dropped' };
    if (o.asked.need === 'count' && o.asked.totalMinor) {
      const lone = LONE_COUNT.exec(bare);
      if (lone) return { kind: 'sentence', via: 'answer', sentence: groupSentence(groupReadOf({ ...held, count: numAt(lone[1])! })) };
      if (LONE_EACH.test(bare)) return { kind: 'sentence', via: 'answer', sentence: groupSentence(groupReadOf({ ...(held.label ? { label: held.label } : {}), eachMinor: o.asked.totalMinor })) };
    }
    // An answer needs no word for a link: the pieces it gives join the ones already held ("£5 each, 14 of us"; "football", then "£5").
    if (p && !p.link && !p.ask && !p.made) {
      // (What it is for, alone, is an answer only as a team game or "it's for …": any other lone word is a new text.)
      const figures = !!(p.eachMinor || p.totalMinor || p.costMinor || p.amountMinor || p.count);
      // (An amount with a name of its own that is not the one asked about, "£12 lunch" after "… for football?", is no answer.)
      const other = !!p.label && !p.weakLabel && !!held.label && !sameLabel(p.label, held.label);
      const gave = !other && (figures || (!!p.label && (TEAM_GAME.test(p.label) || /^(?:it'?s |its |that'?s |thats )?for /.test(bare))));
      // (An amount answers "how much"; said with "each" it also settles a whole cost that was waiting for its head count.)
      const amount = p.eachMinor || p.totalMinor || p.costMinor || p.amountMinor ? { eachMinor: p.eachMinor, totalMinor: p.totalMinor, costMinor: p.costMinor, amountMinor: p.amountMinor } : { totalMinor: held.totalMinor };
      const read = groupReadOf({ ...amount, count: p.count ?? held.count, ...betterLabel(p, held) });
      // (Asked twice and still no amount: the question is let go and the text read as before.)
      if (gave && !(read.kind !== 'make' && o.asked.again)) return { kind: 'sentence', via: 'answer', sentence: groupSentence(read) };
    }
  }
  if (!p || !(p.link || p.ask)) return null;
  const grouped = p.crowd || p.eachSaid || p.groupWord || !!p.sharedCost || !!p.totalMinor || (!!p.label && TEAM_GAME.test(p.label));
  // ("make me a link for it": the group is in the messages just before, "5 a side on thursday", "it's £6 each".)
  const before = groupContext(state, o.now, p);
  const lent = { each: !p.eachMinor && !!before.eachMinor, count: !p.count && !!before.count, label: before.label !== p.label ? before.label : undefined };
  const groupedBefore = p.link && (lent.each || lent.count || (!!lent.label && TEAM_GAME.test(lent.label)));
  if (!grouped && !groupedBefore) return null;
  const strongTotal = !!p.totalMinor || (!!p.costMinor && !!p.count);
  let read = groupReadOf(p);
  // What the strict reader takes is its own, except: a whole cost it would hand out as each share; an ask with no amount, which the
  // messages just before may complete; and the same amount each with a name or head count it dropped ("… for jess's leaving do, 9 of us").
  if (o.strict) {
    const more = read.kind === 'make' && !read.totalMinor && read.eachMinor === o.strict.amountMinor && ((!!read.label && !o.strict.label) || (!!read.count && !o.strict.expected));
    if (!(o.strict.kind === 'create' && !o.strict.problem && (strongTotal || !o.strict.amountMinor || more))) return null;
  }
  let via: 'loose' | 'context' | 'again' = 'loose';
  if (read.kind !== 'make') {
    // The pieces said just before the ask ("the pitch was £70", "there were 14 of us").
    const withContext = groupReadOf(before);
    if (withContext.kind === 'make' || (withContext.kind === 'ask_count' && read.kind === 'ask_amount')) { read = withContext; via = 'context'; }
  }
  if (read.kind === 'ask_amount' && read.label) {
    // "a football link" with a football link made before: the same again (its amount is said back, and "make it 6" changes it).
    const last = [...(state.requests ?? [])].reverse().find((r) => r.group && r.currency === currency && !r.roster?.length
      && !!r.label && sameLabel(r.label.toLowerCase(), read.label) && o.now.getTime() - Date.parse(r.createdAt) <= GROUP_SAME_AGAIN_MS);
    // (The same day, still live: that very link, so the names on it stay together. "a new football link" makes another.)
    if (last && !p.fresh && !read.count && last.status === 'open' && !last.waitsForDetails && requestLive(last, o.now) && o.now.getTime() - Date.parse(last.createdAt) <= GROUP_SAME_LINK_MS) return { kind: 'resend', token: last.token };
    if (last) { read = { kind: 'make', eachMinor: last.amountMinor, ...(read.count ?? last.expected ? { count: read.count ?? last.expected } : {}), label: last.label }; via = 'again'; }
  }
  return { kind: 'sentence', via, sentence: groupSentence(read), ...(read.kind === 'ask_amount' ? { open: true } : {}) };
}

/**
 * The live group link a sentence would only make again: the same amount each and the same name, made in the last day, still open. For a
 * sentence the conversation memory wrote (it may lean on a link that is already made): that link goes again, not a twin. Not when they
 * said "new", "another" or "one more".
 */
export function liveGroupTwin(state: Pick<UserState, 'requests'>, sentence: string, said: string, currency: string, now: Date): NonNullable<UserState['requests']>[number] | undefined {
  const s = readGroupSentence(sentence);
  if (!s?.amountMinor || /\b(?:new|another|fresh|different|one more)\b/i.test(said)) return undefined;
  const read = groupReadOf(s.of === 'total' ? { totalMinor: s.amountMinor, count: s.count, label: s.label } : { eachMinor: s.amountMinor, count: s.count, label: s.label });
  const last = [...(state.requests ?? [])].reverse().find((r) => r.group && r.currency === currency);
  if (!last || read.kind !== 'make' || last.roster?.length || last.amountMinor !== read.eachMinor || !sameLabel(last.label?.toLowerCase(), read.label)) return undefined;
  if (read.count && last.expected && read.count !== last.expected) return undefined;
  return last.status === 'open' && !last.waitsForDetails && requestLive(last, now) && now.getTime() - Date.parse(last.createdAt) <= GROUP_SAME_LINK_MS ? last : undefined;
}

/**
 * A change to the group link just made, said in the next message: how many ("there's 14 of us", "12 people not 14"), what for ("it's for
 * football", "call it thursday football"), or the whole cost with its head count ("the pitch was 70 and there's 14 of us"). Null for
 * anything else (a new amount alone is brain/requestTurn.ts justMadeAmountFix's, as before). Pure.
 */
export function groupFixOf(raw: string): { count?: number; label?: string; eachMinor?: Pence; totalMinor?: Pence } | null {
  const bare = String(raw ?? '').toLowerCase().replace(/[’‘`]/g, "'").replace(/[.!]+$/, '').replace(/\s+/g, ' ').trim()
    .replace(/^(?:(?:actually|oh|ah|sorry|wait|no wait|also|and|btw|oops)[, ]+)+/, '');
  if (!bare || bare.length > 120 || bare.includes('?')) return null;
  const named = /^(?:(?:it's|its|it is|that's|thats|this is|that is) for|call it|name it|label it|rename it(?: to)?|put it down as)\s+(?:the |our |my )?(.+)$/.exec(bare);
  if (named) {
    const words = named[1].trim();
    const ok = words.length <= 40 && words.split(' ').length <= 4 && words.replace(/\b(?:\d{1,2}|five|six|seven|eight|nine|eleven) a side\b/g, 'side').split(' ').every((w) => labelWord(w)) && /\p{L}/u.test(words)
      && !/^(?:me|you|him|her|them|us|it|that|this|everyone|everybody)$/.test(words);
    return ok ? { label: words } : null;
  }
  // "12 people not 14": the first number is the one meant.
  const p = groupPieces(bare.replace(/\s+not\s+\d{1,3}(?:\s+(?:people|players|of us))?$/, ''));
  if (!p || p.link || p.ask || (p.label && !p.weakLabel) || !p.count) return null;
  if (p.count < GROUP_EXPECTED_MIN || p.count > GROUP_EXPECTED_MAX) return null;
  if (!(p.eachMinor || p.totalMinor || p.costMinor || p.amountMinor)) return { count: p.count };
  const read = groupReadOf(p);
  return read.kind === 'make' ? { count: p.count, eachMinor: read.eachMinor, ...(read.totalMinor ? { totalMinor: read.totalMinor } : {}) } : null;
}
