// Which reaction (an iMessage tapback) Stash puts on a person's text, if any (REACTIONS_ENABLED=1).
//
// A reaction is a small human touch, not a reply: the brain still answers as normal. So it is picked by plain rules here, with no model
// call. FAIL-SAFE: a reaction only when the WHOLE message is one of a few clear, positive shapes ("thanks", "lol", "got paid!", "ok").
// Anything more ("I cannot pay my rent lol", "thanks for nothing lol", "I wish I got paid", "lol what's my balance") gets none: listing
// every way to say bad news is impossible, so the rule lists the good shapes instead. A laugh on someone's bad day stings; a missing
// tapback costs nothing. Never on any text with a "?" in it, and never on STOP / START / HELP / DELETE (the route checks those too).
import { plain } from './stop';

/** The iMessage tapbacks LoopMessage can send. The emoji is what a log line shows. */
export type Reaction = 'love' | 'like' | 'laugh' | 'emphasize';

export const REACTION_EMOJI: Record<Reaction, string> = { love: '❤️', like: '👍', laugh: '😂', emphasize: '‼️' };

/** Longest text a reaction is considered for: a long message is a story or a question, and wants words back. */
const MAX_CHARS = 80;

// Belt and braces: even a whole-message match is dropped if one of these is in it.
const NEGATIVE = /\b(?:not|no|never|didnt|did not|dont|cant|cannot|wasnt|isnt|aint|wish|but|nothing|sick|ill|broke|skint|lost|robbed|stolen|scam|scammed|frozen|declined|overdrawn|died|dead|funeral|hospital|sad|crying|stressed|worried|another|abeg|wahala)\b/;

// "lol", "hahaha", "lmao fair", "😂😂". Laugh tokens, with only these few words beside them.
const LAUGH_TOKEN = '(?:lo+l+|lmf?ao+|rofl|(?:ha){2,}h?|(?:he){2,})';
const LAUGH = new RegExp(`^${LAUGH_TOKEN}(?: ${LAUGH_TOKEN})*(?: (?:fair|true|so true|fair enough|thats funny|too funny|love it))?$`);
const LAUGH_EMOJI_ONLY = /^(?:[😂🤣]\s*)+$/u;

// "thanks", "thank you so much", "cheers mate", "you're a legend", "❤️".
const LOVE = /^(?:(?:thanks|thank you|thankyou|thx|ty|tysm|cheers|ta)(?: so much| very much| a lot| loads| again| mate| stash| x+)*|(?:youre|you are|ur) (?:the best|a legend|amazing|a star)|legend|love (?:it|this|that)|appreciate (?:it|you|that)(?: thanks)?|lifesaver|life saver)$/;
const LOVE_EMOJI_ONLY = /^(?:[❤️🥰😍💕💖🙏]\s*)+$/u;

// Good news, as the whole message: "got paid!", "I just got paid today", "finally debt free", "saved £50 this week".
const GOOD = /^(?:(?:yay|omg|woo+|finally|guess what) )*(?:i )?(?:just |finally )?(?:got paid(?: today)?|its payday|payday|pay day|got the job|got a (?:pay )?rise|got a raise|got promoted|paid off (?:my |the )?(?:card|credit card|overdraft|loan|debt)|cleared (?:my |the )?(?:card|credit card|overdraft|loan|debt)|im debt free|debt free|hit my (?:savings )?goal|reached my (?:savings )?goal|saved \d+(?: \d+)?(?: this week| this month| today)?)$/;

// "ok", "sounds good", "will do", "perfect thanks", "👍".
const LIKE = /^(?:ok|okay|okey|k|kk|sure|cool|nice|great|perfect|sounds good|will do|on it|done|got it|gotcha|noted|alright|aight|yep|yes|yeah|yup|deal|bet|fair enough|makes sense|all good|no worries)(?: thanks| thank you| ty| cheers| mate| stash)*$/;
const LIKE_EMOJI_ONLY = /^(?:[👍👌🙌✅💯]\s*)+$/u;

/** The reaction for one inbound text, or null for none. */
export function pickReaction(raw: string): Reaction | null {
  const text = String(raw ?? '').trim();
  if (!text || text.length > MAX_CHARS || text.includes('?')) return null;
  const p = plain(text);
  if (p === '') {
    // Emoji only.
    const bare = text.replace(/️/g, '');
    if (LAUGH_EMOJI_ONLY.test(bare)) return 'laugh';
    if (LOVE_EMOJI_ONLY.test(bare) || /^(?:❤\s*)+$/u.test(bare)) return 'love';
    if (LIKE_EMOJI_ONLY.test(bare)) return 'like';
    return null;
  }
  // "no worries" is an answer, not bad news: the only phrase allowed past the negative-word check.
  if (NEGATIVE.test(p) && p !== 'no worries') return null;
  if (LAUGH.test(p)) return 'laugh';
  if (GOOD.test(p)) return 'emphasize';
  if (LOVE.test(p)) return 'love';
  if (LIKE.test(p)) return 'like';
  return null;
}
