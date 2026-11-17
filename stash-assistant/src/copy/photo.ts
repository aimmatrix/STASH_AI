// Run 8, question 128: a photo that could not be read, in a message that also has words. The words are answered as before; the
// reply carries one extra line about the photo. Never a second message. Pure functions.
import { MEDIA_NO_MODEL_LINE } from '../media/lines';
import { FORGET_ALL_ASK_END } from './knowledge';

/** The owner's line (question 128). */
export const PHOTO_NOT_READ_NOTE = "I couldn't read the photo. Try a clearer one?";
/** The same line without its question mark, for a reply that already asks something (one '?' a message, copy/format.ts). */
export const PHOTO_NOT_READ_NOTE_PLAIN = "I couldn't read the photo. Try a clearer one.";
/**
 * Run 8 review (finding 4): no model that reads images is set up (MEDIA_ENABLED=1 without one). A clearer photo would not help, so the
 * line is the start of the photo-only reply's own (media/lines.ts MEDIA_NO_MODEL_LINE); it asks nothing, so it fits any reply.
 */
export const PHOTO_NO_MODEL_NOTE = "I can't read photos just now.";

/** Why the photo beside the words was not read: no usable answer from the reader ('unread'), or no reader at all ('no_model'). */
export type PhotoNote = 'unread' | 'no_model';

/** The line on its own, when the words got no reply of their own (the photo-only reply's wording). */
export function photoNoteAlone(why: PhotoNote): string {
  return why === 'no_model' ? MEDIA_NO_MODEL_LINE : PHOTO_NOT_READ_NOTE;
}

/**
 * The reply to the words with the photo line added. A reply with no question gets the line after it. A reply that asks something
 * keeps its question last (so a bare answer still answers it) and gets the line, without its question mark, before it. Run 8 review
 * (finding 3): "Reply yes to forget all of it." asks too, without a question mark: it stays last, so its yes is still read.
 */
export function withPhotoNote(text: string, why: PhotoNote = 'unread'): string {
  const asks = text.includes('?') || text.trimEnd().endsWith(FORGET_ALL_ASK_END);
  if (why === 'no_model') return asks ? `${PHOTO_NO_MODEL_NOTE}\n${text}` : `${text}\n${PHOTO_NO_MODEL_NOTE}`;
  return asks ? `${PHOTO_NOT_READ_NOTE_PLAIN}\n${text}` : `${text}\n${PHOTO_NOT_READ_NOTE}`;
}

/** Hardening round 5 (rig R4-T5 EDGE-10): a waiting split read-back of an older receipt or payment is replaced by the photo just sent. */
export const PHOTO_INSTEAD = 'Using the photo you just sent instead.';
