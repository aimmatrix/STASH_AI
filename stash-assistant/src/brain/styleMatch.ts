// STYLE_MATCH_ENABLED=1 (owner request, 3 Dec 2026): "adapt to the person's style". How someone texts is read from their own recent
// messages and, when they have not said how they want replies, a model-written reply follows it: relaxed for someone who texts in
// lower case and text-speak, tidy for someone who writes full sentences.
//
// SAFETY (the same line as brain/replyStyle.ts): the result is one of two fixed values of the existing closed set (tone: casual |
// formal), worked out by rules. Nothing a person typed is kept or reaches a model as an instruction, no model reads their texts for
// this, and nothing is stored: it is read fresh from the inbox each time. It never changes a figure, a fact, a rule or any message
// written by code. What they ask for always wins ("be more formal"), and asking for the normal tone turns matching off for them.
import type { InboundMessage, UserState } from '../types';
import type { ReplyTone } from './replyStyle';

/** How many of their latest texts are read. */
export const STYLE_MATCH_WINDOW = 12;
/** Fewer texts worth reading than this: too early to say how they text. */
export const STYLE_MATCH_MIN_TEXTS = 5;
/** The share of those texts that must lean one way. */
export const STYLE_MATCH_SHARE = 0.6;

const TEXT_SPEAK = /\b(?:u|ur|r|pls|plz|thx|ty|tysm|gonna|wanna|gotta|gimme|lemme|lol|lmao|haha+|bro|bruv|fam|mate|innit|cuz|cos|tbh|idk|rn|nah|yeah|yep|yup|ya|omg|tho|dunno|aint|whats|hows|im|dont|cant|wont|ive|quid)\b/;
const EMOJI = /\p{Extended_Pictographic}/u;
const POLITE = /\b(?:please|thank you|thanks|could you|would you|kindly|may i)\b/i;

/** A text worth reading for style: a few words of their own (not "yes", "2", a pasted link or bank details). */
function readable(text: string): boolean {
  const t = text.trim();
  if (t.length < 8 || t.length > 400 || /https?:\/\//i.test(t)) return false;
  if ((t.match(/\d/g) ?? []).length > t.length / 3) return false;
  return t.split(/\s+/).length >= 3;
}

/** One text: relaxed, tidy, or neither. */
export function leanOf(text: string): 'casual' | 'formal' | null {
  const t = text.trim();
  const first = t.match(/\p{L}/u)?.[0] ?? '';
  const lowerStart = first !== '' && first === first.toLowerCase() && first !== first.toUpperCase();
  const ended = /[.?!]$/.test(t);
  if (EMOJI.test(t) || TEXT_SPEAK.test(t.toLowerCase()) || (lowerStart && !ended)) return 'casual';
  // A phone capitalises the first letter by itself, so a capital alone says nothing: a full stop or a "please" is the sign.
  if (!lowerStart && (ended || POLITE.test(t)) && !/\bi\b/.test(t)) return 'formal';
  return null;
}

/** How they text, from their own texts (newest last): 'casual', 'formal', or null when it is too early or mixed. */
export function matchedTone(texts: readonly string[]): Extract<ReplyTone, 'casual' | 'formal'> | null {
  const read = texts.filter(readable).slice(-STYLE_MATCH_WINDOW);
  if (read.length < STYLE_MATCH_MIN_TEXTS) return null;
  const leans = read.map(leanOf);
  const share = (k: 'casual' | 'formal') => leans.filter((l) => l === k).length / read.length;
  if (share('casual') >= STYLE_MATCH_SHARE) return 'casual';
  if (share('formal') >= STYLE_MATCH_SHARE) return 'formal';
  return null;
}

/** The tone to follow for this person when they have set none themselves (null: none, or they turned matching off). */
export function matchedToneFor(state: Pick<UserState, 'inbox' | 'flags'>): Extract<ReplyTone, 'casual' | 'formal'> | null {
  if (state.flags.styleMatchOff) return null;
  return matchedTone((state.inbox as readonly InboundMessage[]).map((m) => m.text ?? ''));
}

/**
 * Live, 3 Dec 2026: with only the word "casual" in CONTEXT, a relaxed text ("ngl weekends r killing my budget lol") still got "It is
 * common to find spending rises on weekends.". What each tone means, in fixed words written here (never a person's own), sent beside
 * the tone as CONTEXT replyStyle.toneMeans. In CONTEXT, not the fixed prompt: only a reply for someone with a tone carries it.
 */
export const TONE_MEANS: Record<ReplyTone, string> = {
  casual: 'Relaxed, the way a friend texts back: contractions ("it\'s", "you\'ve"), short everyday words, and a plain "Yeah" or "Nah" to open when it fits. '
    + 'Never stiff ("It is common to", "I do not have"). No slang or text-speak of your own.',
  formal: 'Tidy, complete sentences in a polite, measured voice. No slang.',
  blunt: 'Straight to the point. No cushioning and no reassurance.',
  gentle: 'Kind and reassuring. Never a telling-off.',
};
