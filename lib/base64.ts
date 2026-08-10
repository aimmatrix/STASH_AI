// Shared base64 ⇄ Uint8Array helpers using the global atob/btoa shims
// (available in Hermes via the supabase-js polyfill and on web natively).
// Kept tiny to avoid a `base64-arraybuffer` dependency.

export function base64ToUint8Array(b64: string): Uint8Array {
    const binary = globalThis.atob(b64);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
}

export function uint8ArrayToBase64(bytes: Uint8Array): string {
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
        binary += String.fromCharCode(bytes[i]!);
    }
    return globalThis.btoa(binary);
}
