// Copy for "how to answer me" (brain/replyStyle.ts) and for notes ("remember that …", brain/memory.ts captureNote). Short on purpose:
// one line that says what changed and, the first time, how to change it back. No emoji (they may just have asked for none).
import type { StyleChange, StyleRefusal } from '../brain/replyStyle';
import type { NoteRefusal } from '../brain/memory';
import { protect, TERMS, type TermId, type TheirWord, type WordRefusal } from '../brain/theirWords';

const BACK_TO_NORMAL = 'Say "normal replies" any time to change it back.';
const UNDO_ALL = 'Say "forget how I like replies" any time to undo it.';

/** What one change says. */
export function styleSaved(change: StyleChange): string {
  if (change.resetAll) return `Done, I've forgotten how you like replies. Back to my usual way.`;
  const lines: string[] = [];
  const s = change.set;
  if (s.detail === 'detailed') lines.push(`I'll go into more detail from now on.`);
  if (s.detail === 'short') lines.push(`Short answers from now on.`);
  if (change.clear.includes('detail')) lines.push(`Back to normal replies.`);
  if (s.emoji === false) lines.push(`No more emojis.`);
  if (change.clear.includes('emoji')) lines.push(`Emojis are back.`);
  if (s.callMe) lines.push(`Sure, I'll call you ${s.callMe}.`);
  if (change.clear.includes('callMe')) lines.push(`OK, I'll use your own name again.`);
  if (s.pence) lines.push(`I'll show the pence where I have them.`);
  if (change.clear.includes('pence')) lines.push(`Round figures again.`);
  if (s.bullets) lines.push(`I'll put lists as bullet points.`);
  if (change.clear.includes('bullets')) lines.push(`No more bullet points.`);
  if (s.tone === 'casual') lines.push(`Sure, I'll keep it casual, like a mate.`);
  if (s.tone === 'blunt') lines.push(`Got it, straight to it, no sugar-coating.`);
  if (s.tone === 'formal') lines.push(`Of course, I'll keep things more formal.`);
  if (s.tone === 'gentle') lines.push(`Sure, I'll go gently.`);
  if (change.clear.includes('tone')) lines.push(`Back to my usual tone.`);
  if (s.simple) lines.push(`I'll keep things simple and plain.`);
  // How to undo it: only after something was set (a "back to normal" needs no way back).
  const tail = s.detail ? BACK_TO_NORMAL : Object.keys(s).length > 0 ? UNDO_ALL : '';
  return [lines.join(' '), tail].filter(Boolean).join(' ');
}

/** The one line after a detailed (or shorter) re-answer of their last question: it stays this way, and how to change it. */
export function styleKept(detail: 'short' | 'detailed'): string {
  return detail === 'detailed'
    ? `I'll keep going into detail like this. Say "shorter replies" to change it back.`
    : `I'll keep it short like this. Say "normal replies" to change it back.`;
}

/** Review fix 1 (finding 3): what Stash CAN change, said when a wish is outside the fixed set ("always reply in French"). */
// (Polish run, rig B rows 16-17: one short line, not the whole list.)
export const STYLE_CAN = "I can't keep that one. I can do shorter or longer replies, no emojis, or a different tone.";

export function styleRefused(why: StyleRefusal): string {
  if (why === 'name_unusable') return `I can't use that as a name, sorry. Try just a first name, like "call me Sam".`;
  return STYLE_CAN;
}

/**
 * "remember that …" kept. A note holding an amount is not quoted back: Stash's own recent figures may be said again by a model
 * (router.ts openAnswer), and an amount the person typed is never one the engine gave.
 */
export function noteSaved(label: string): string {
  if (/[£₦$€]\s?\d|\d\s?(?:p|pence|pounds?|quid|naira|k|grand)\b|\d{3,}/i.test(label)) return `Got it, I'll remember that. Say "what do you remember" to see everything I keep.`;
  return `Got it, I'll remember: "${label}". Say "what do you remember" to see everything I keep.`;
}

/**
 * Review fix 2 (finding 2): one kind line per reason, each saying the true reason (a note is a pinned message of theirs; only these four
 * kinds are declined).
 */
export function noteRefused(why: NoteRefusal): string {
  if (why === 'secret') return `I won't keep passwords, PINs, codes or account and card numbers in a note, to keep them safe.`;
  if (why === 'contact') return `I won't keep phone numbers, emails, addresses or handles in a note, to keep them private.`;
  if (why === 'special') return `I'd rather not keep notes about health, religion, politics or other private things like that.`;
  if (why === 'instruction') return `Notes are for things about you and your money, so I can't keep one that tells me what to do or say.`;
  if (why === 'too_long') return `That's a bit long for me to keep. Can you say it in a few words?`;
  return `I'm keeping 10 notes already. Say forget and one of them to make room.`;
}

// ---------------------------------------------------------------------------
// Their words for Stash's things (brain/theirWords.ts)
// ---------------------------------------------------------------------------

const said = (id: TermId, w: TheirWord) => (TERMS[id].one === TERMS[id].many ? w.one : w.many);

/** "call goals pots" kept. Says the word as it will be used, and how to undo it. */
export function wordSaved(id: TermId, w: TheirWord): string {
  const t = TERMS[id];
  return `Done, I'll call ${protect(t.label)} "${said(id, w)}" from now on, and I'll know what you mean when you say it. Say "use your normal words" any time to change it back.`;
}

/** "call goals goals again". */
export function wordCleared(id: TermId): string {
  const t = TERMS[id];
  return `OK, back to "${protect(t.one === t.many ? t.one : t.many)}".`;
}

export const WORDS_CLEARED = `OK, I'm back to my usual words for everything.`;

/** The thing as they call it now: their word when they gave one ("contacts", "your details"), else Stash's ("payees"). */
function labelNow(id: TermId, now?: TheirWord): string {
  const t = TERMS[id];
  if (!now) return t.label;
  return `${t.label.startsWith('your ') ? 'your ' : ''}${said(id, now)}`;
}

/** "stop saying payees": the one question, answered by the next text. (Live test W13: it named payees after they had become contacts.) */
export function wordAsk(id: TermId, now?: TheirWord): string {
  return `Sure. What would you like me to call ${protect(labelNow(id, now))} instead?`;
}

export const WORD_ASK_DROPPED = `No problem, I'll leave it as it is.`;

export function wordRefused(why: WordRefusal, takenBy?: TermId): string {
  if (why === 'taken' && takenBy) return `I already use that word for ${protect(TERMS[takenBy].label)}, so it would get confusing. Pick another one?`;
  if (why === 'own_name') return `That's the name of one of your goals or accounts, so it would get confusing. Pick another one?`;
  if (why === 'reserved') return `I need that word for something else, sorry. Pick another one?`;
  return `I can't use that one, sorry. Pick a word or two, like "pots" or "my details".`;
}
