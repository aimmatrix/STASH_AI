// Run 8, question 128: a photo that could not be read, in a message that also has words. The words are answered as before; the
// reply carries one extra line about the photo. Never a second message. Pure functions.

/** The owner's line (question 128). */
export const PHOTO_NOT_READ_NOTE = "I couldn't read the photo. Try a clearer one?";
/** The same line without its question mark, for a reply that already asks something (one '?' a message, copy/format.ts). */
export const PHOTO_NOT_READ_NOTE_PLAIN = "I couldn't read the photo. Try a clearer one.";

/**
 * The reply to the words with the photo line added. A reply with no question gets the line after it. A reply that asks something
 * keeps its question last (so a bare answer still answers it) and gets the line, without its question mark, before it.
 */
export function withPhotoNote(text: string): string {
  return text.includes('?') ? `${PHOTO_NOT_READ_NOTE_PLAIN}\n${text}` : `${text}\n${PHOTO_NOT_READ_NOTE}`;
}
