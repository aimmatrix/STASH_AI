// What the three model clients share for task 9.4 (BUILD-LOOP-RESUME-4): the image call's wait, token budgets, the JSON reader and
// the base64 step. No network, no log, no state. Image bytes go to a model only as base64 inside one request body, in memory; they
// are never written anywhere (privacy line: image bytes never reach the disk, the database or a log).
import type { VisionImage } from '../types';

/** The longest one image call may take (any provider). Longer = null, and the caller sends its one line. */
export const VISION_TIMEOUT_MS = 20_000;
/** Output room for a vision call: a long receipt is many lines of JSON. */
export const VISION_MAX_TOKENS = 4000;
/** Output room for a structured (JSON-out, text-in) call. */
export const STRUCTURED_MAX_TOKENS = 1200;
/** The user turn sent beside the images: the instructions live in the system prompt. */
export const VISION_USER_TEXT = 'Read the image(s) and reply with the JSON object only.';

/** The image types a model is ever sent (fetch.ts checks the bytes before anything reaches here). */
export const VISION_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type VisionType = (typeof VISION_TYPES)[number];

/** True for the three types the clients may send; anything else is never sent. */
export function isVisionType(t: string): t is VisionType {
  return (VISION_TYPES as readonly string[]).includes(t);
}

/** The images a client may send: the three types only, at least one byte each. FAIL-SAFE: an odd one is left out, never sent. */
export function sendableImages(images: readonly VisionImage[]): VisionImage[] {
  return images.filter((i) => i && i.bytes instanceof Uint8Array && i.bytes.byteLength > 0 && isVisionType(i.contentType));
}

/** Base64 of the bytes, for a request body only. */
export function toBase64(bytes: Uint8Array): string {
  return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');
}

/**
 * A model's JSON answer, tolerating a code fence or words around one object. Null when no JSON object or array can be read
 * (the caller validates the shape; this only parses).
 */
export function parseModelJson(raw: string | null | undefined): unknown | null {
  if (typeof raw !== 'string') return null;
  let text = raw.trim();
  if (!text) return null;
  const fenced = text.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced) text = fenced[1];
  try { return JSON.parse(text); } catch { /* try the outermost object below */ }
  const first = text.indexOf('{');
  const last = text.lastIndexOf('}');
  if (first === -1 || last <= first) return null;
  try { return JSON.parse(text.slice(first, last + 1)); } catch { return null; }
}
