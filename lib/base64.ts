// Shared base64 ⇄ Uint8Array helpers.
//
// Both directions use Hermes's native atob/btoa rather than a pure-JS codec
// such as base64-js. Hermes has no JIT, so a per-byte JS loop costs far more
// than the native call. Measured in Hermes -O on a 10MB payload:
//   decode  native atob 430ms  vs  base64-js 886ms
//   encode  chunked btoa 135ms vs  base64-js 1141ms  vs  per-byte concat 1319ms
// atob is also more forgiving than base64-js, which throws on unpadded input
// and on embedded whitespace.

// String.fromCharCode is applied to a whole chunk at once — a per-byte string
// concat is ~10x slower. Keep the chunk small enough that the argument list
// stays well inside the call-stack limit.
const ENCODE_CHUNK = 8192;

export function base64ToUint8Array(b64: string): Uint8Array {
    const binary = globalThis.atob(b64);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
}

export function uint8ArrayToBase64(bytes: Uint8Array): string {
    const parts: string[] = [];
    for (let i = 0; i < bytes.length; i += ENCODE_CHUNK) {
        const chunk = bytes.subarray(i, i + ENCODE_CHUNK) as unknown as number[];
        parts.push(String.fromCharCode.apply(null, chunk));
    }
    return globalThis.btoa(parts.join(''));
}
