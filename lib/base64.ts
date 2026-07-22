/**
 * lib/base64.ts
 *
 * Shared base64 <-> Uint8Array helpers backed by base64-js. The manual
 * charCodeAt/fromCharCode loops this replaces blocked the JS thread for
 * seconds on MB-sized payloads (15MB journal attachments, 10MB chat
 * attachments, per-turn TTS audio) — base64-js does the conversion natively
 * without walking every byte in JS.
 */
import { fromByteArray, toByteArray } from 'base64-js';

/**
 * Decode a base64 string to a Uint8Array. Tolerant of input `atob` would
 * accept but `toByteArray` rejects: strips whitespace/newlines, and pads a
 * missing trailing `=` before decoding.
 */
export function base64ToUint8Array(b64: string): Uint8Array {
    const stripped = b64.replace(/\s/g, '');
    const paddingNeeded = (4 - (stripped.length % 4)) % 4;
    const padded = stripped + '='.repeat(paddingNeeded);
    return toByteArray(padded);
}

/** Encode raw bytes (ArrayBuffer or Uint8Array) to a base64 string. */
export function bytesToBase64(input: ArrayBuffer | Uint8Array): string {
    const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
    return fromByteArray(bytes);
}
