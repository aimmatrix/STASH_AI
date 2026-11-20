// Intent push (20 Nov 2026, owner on the demo): Stash said "I can show you what you've got to spend", the person said "Yes, please show
// me", and Stash answered "I'm not sure what you mean". A reply that OFFERS something must take a yes, however it is said.
//
// An offer is a sentence the router already understands ("where did my money go this month", "add a bank", "send £30 to Jay"), stored
// with the one message that offered it (state.offer, set by router.ts say when c.offerNext is set). The very next message, while that
// offer is still Stash's LAST message and is recent, is read here:
//  - an acceptance ("yes", "yes please show me", "go on", "sure, do it", "show me") runs the offered sentence as if they typed it;
//  - a plain no ("no thanks", "nah", "not now") lets it go in one short line.
// Anything else is read as usual, and the offer is gone (it is tied to the message, so any newer message ends it).
//
// FAIL-SAFE (a user's sentence): an offered sentence goes through exactly the same handlers as a typed one, so nothing moves money or
// saves anything without the same read-back and yes it always needs. A doubtful reply ("yes but…", "maybe", "?") accepts nothing.
import type { IsoTime, UserState } from '../types';

/** How long an offer can be taken up with a bare yes. */
export const OFFER_MS = 30 * 60_000;

/** Words a pure acceptance may be made of. */
const ACCEPT_WORDS = new Set([
  'yes', 'yeah', 'yea', 'yep', 'yup', 'ya', 'yh', 'yeh', 'yess', 'yesss', 'aye', 'sure', 'ok', 'okay', 'k', 'kk', 'okey', 'alright',
  'go', 'on', 'ahead', 'please', 'pls', 'plz', 'do', 'it', 'that', 'show', 'tell', 'send', 'give', 'me', 'the', 'link', 'them', 'then',
  'absolutely', 'definitely', 'of', 'course', 'why', 'not', 'sounds', 'good', 'great', 'perfect', 'lovely', 'cool', 'nice', 'thanks',
  'thank', 'you', 'ta', 'cheers', 'lets', 'see', 'set', 'up', 'start', 'one', 'a', 'and', 'would', 'love', 'to', 'id', 'like', 'that\'d',
  'thatd', 'be', 'yes!', 'mate', 'x', 'pretty', 'much', 'really', 'help', 'helpful', 'please!', 'can', 'could', 'u', 'what', 'ive', 'got',
  'spend', 'go!',
]);
/** At least one of these must be in it. */
const POSITIVE = /\b(?:yes|yeah|yea|yep|yup|ya|yh|yeh|yess+|aye|sure|ok|okay|k|kk|okey|alright|go on|go ahead|please|pls|plz|show me|tell me|send (?:it|me|the link)|absolutely|definitely|of course|why not|sounds good|lets see|let'?s see|do it|set it up|start it|love to|id like that|that'?d be)\b/;
/** Never an acceptance. ("why not" is, and is taken out first.) */
const NEGATIVE = /\b(?:no|nah|nope|not|don'?t|dont|later|cancel|stop|never|wait|hold on|but|maybe|unless|instead|rather)\b/;

function plain(raw: string): string {
  return String(raw ?? '').toLowerCase().replace(/[’‘`]/g, "'").replace(/[!.,…]+/g, ' ').replace(/\p{Extended_Pictographic}|️/gu, ' ')
    .replace(/\s+/g, ' ').trim();
}

/** "yes", "yes please show me", "go on then", "sure, do it", "show me": taking up what was just offered. */
export function acceptsOffer(raw: string): boolean {
  const t = plain(raw);
  if (!t || t.length > 60 || t.includes('?') || /\d/.test(t)) return false;
  const words = t.replace(/'/g, '').split(' ');
  if (!words.every((w) => ACCEPT_WORDS.has(w))) return false;
  if (NEGATIVE.test(t.replace(/\bwhy not\b/g, ' '))) return false;
  return POSITIVE.test(t);
}

/** "no", "no thanks", "nah", "not now", "maybe later": turning the offer down. */
const DECLINE = /^(?:no|nah|nope|no thanks|no thank you|nah thanks|not now|not right now|maybe later|later|no need|i'?m (?:ok|okay|good|fine)|it'?s (?:ok|okay|fine)|all good|no ta|no worries)(?: thanks| thank you| ta| cheers| mate)?$/;
export function declinesOffer(raw: string): boolean {
  return DECLINE.test(plain(raw));
}

/** The offer that the next message may take up: still Stash's last message, and recent. */
export function liveOffer(state: UserState, now: Date): NonNullable<UserState['offer']> | undefined {
  const o = state.offer;
  if (!o) return undefined;
  const last = state.outbox[state.outbox.length - 1];
  const age = now.getTime() - Date.parse(o.at);
  if (!last || last.id !== o.outId || !Number.isFinite(age) || age < 0 || age > OFFER_MS) return undefined;
  return o;
}

export function offerFor(command: string, at: IsoTime, outId: string): NonNullable<UserState['offer']> {
  return { command, at, outId };
}
