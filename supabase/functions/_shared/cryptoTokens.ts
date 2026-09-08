// Shared AES-GCM token encryption for bank_connections OAuth tokens.
//
// Uses Deno's WebCrypto API. The 256-bit key lives in the
// TRUELAYER_TOKEN_ENC_KEY env var (base64-encoded raw bytes). Generate with:
//   openssl rand -base64 32
//
// Storage format (base64-encoded):
//   [IV (12 bytes)] || [ciphertext + 16-byte GCM auth tag]
//
// Postgres only sees opaque base64 — plaintext exists only in edge function
// memory. Rotating keys requires a re-encrypt migration; document any rotation
// in .wolf/cerebrum.md.

const ENC_KEY_ENV = 'TRUELAYER_TOKEN_ENC_KEY';

let cachedKey: CryptoKey | null = null;

async function getKey(): Promise<CryptoKey> {
    if (cachedKey) return cachedKey;

    const b64 = Deno.env.get(ENC_KEY_ENV);
    if (!b64) {
        throw new Error(`${ENC_KEY_ENV} env var not set — cannot encrypt/decrypt bank tokens`);
    }

    const raw = base64Decode(b64);
    if (raw.length !== 32) {
        throw new Error(`${ENC_KEY_ENV} must decode to 32 bytes (got ${raw.length})`);
    }

    cachedKey = await crypto.subtle.importKey(
        'raw',
        new Uint8Array(raw),
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt'],
    );
    return cachedKey;
}

export async function encryptToken(plaintext: string): Promise<string> {
    if (!plaintext) return '';
    const key = await getKey();
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv },
        key,
        new TextEncoder().encode(plaintext),
    );
    const combined = new Uint8Array(iv.length + ct.byteLength);
    combined.set(iv, 0);
    combined.set(new Uint8Array(ct), iv.length);
    return base64Encode(combined);
}

export async function decryptToken(ciphertextB64: string): Promise<string> {
    if (!ciphertextB64) return '';
    const key = await getKey();
    const combined = base64Decode(ciphertextB64);
    if (combined.length < 13) {
        throw new Error('Ciphertext too short to contain IV + auth tag');
    }
    const iv = combined.slice(0, 12);
    const ct = combined.slice(12);
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct);
    return new TextDecoder().decode(pt);
}

function base64Encode(bytes: Uint8Array): string {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
}

function base64Decode(b64: string): Uint8Array {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
}
