// The written lines for photos (task 9.4). One or two short sentences, kind and plain, at most one question each.
import type { MediaRefusal } from './fetch';

/** A file Stash cannot read (HEIC, a video, a voice note, a PDF): what it CAN read. */
// Hardening C11 (UX-11): the line now gives a way forward (a screenshot, or the words typed).
export const MEDIA_TYPES_LINE = "I can't open that kind of file. Try a screenshot of it, or type what it says.";
/** A photo over the size cap. */
export const MEDIA_TOO_BIG_LINE = 'That photo is too big for me to open. Could you send a smaller one?';
/** A photo that could not be fetched (a host off the list, a redirect, a timeout, the provider said no). */
export const MEDIA_FAILED_LINE = "I couldn't open that photo. Could you send it again, or type what it says?";
/** No model can read images (no key, or none with image support). */
export const MEDIA_NO_MODEL_LINE = "I can't read photos just now. Could you type what it says instead?";
/** The model gave nothing usable for the photo. */
export const MEDIA_UNREAD_LINE = "I couldn't read that photo. Could you send a clearer one, or type what it says?";

/** The one line for a message whose pictures were all refused, by the most telling reason. */
export function refusedLine(reasons: readonly MediaRefusal[]): string {
  if (reasons.includes('type')) return MEDIA_TYPES_LINE;
  if (reasons.includes('too_big')) return MEDIA_TOO_BIG_LINE;
  return MEDIA_FAILED_LINE;
}
