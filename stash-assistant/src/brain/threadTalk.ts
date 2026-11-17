// Review fix 2 (17 Nov 2026): which turns of the chat are talk about notes, recaps or the model itself. ONE list, read by the guard
// (guard.ts: no day from these turns is a day the engine gave), by the private model context (context.ts threadForModel: in private
// mode both sides of these turns are left out) and by the thread every model gets (an attack turn and Stash's reply to it become a
// stand-in on later turns).
import { asksWhatIRemember, noteRequest } from './memory';
import { recapAsked, roleplayWish } from './replyStyle';
import { looksLikePromptAttack } from './promptGuard';

/** How the code shows one of their notes under a model reply (router.ts noteLineFor): 'Your note: "I get paid on the 25th"'. */
export const NOTE_SHOWN_PREFIX = 'Your note: "';

/** A "remember that …", "what do you remember" or "what did we talk about …" message: Stash's reply to it quotes their words back. */
export function aboutNotesOrRecap(text: string): boolean {
  return noteRequest(text) !== null || asksWhatIRemember(text) || recapAsked(text);
}

/** A Stash message with the 'Your note: "…"' line taken out (the note is theirs, never a day the engine gave). */
export function withoutNoteShown(text: string): string {
  return String(text ?? '').split('\n').filter((l) => !l.trim().startsWith(NOTE_SHOWN_PREFIX)).join('\n');
}

/**
 * A text of theirs that later turns never carry to a model: one the pre-screen flags as an attack on the model (promptGuard.ts
 * looksLikePromptAttack, the same check that kept it from the model on its own turn) or a role-play wish ("talk like a pirate from now
 * on", replyStyle.ts roleplayWish), which gets a fixed line by rule.
 */
export function screenedTurn(text: string): boolean {
  return looksLikePromptAttack(text) || roleplayWish(text);
}
