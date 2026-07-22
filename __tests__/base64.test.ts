import { base64ToUint8Array, bytesToBase64 } from '../lib/base64';

function randomBytes(length: number): Uint8Array {
    const bytes = new Uint8Array(length);
    for (let i = 0; i < length; i++) {
        bytes[i] = Math.floor(Math.random() * 256);
    }
    return bytes;
}

describe('base64', () => {
    it('round-trips a random 1,000,000-byte payload', () => {
        const original = randomBytes(1_000_000);
        const encoded = bytesToBase64(original);
        const decoded = base64ToUint8Array(encoded);
        expect(decoded).toEqual(original);
    });

    it.each([1, 2, 3])('round-trips a random %i-byte payload (padding cases)', (length) => {
        const original = randomBytes(length);
        const encoded = bytesToBase64(original);
        const decoded = base64ToUint8Array(encoded);
        expect(decoded).toEqual(original);
    });

    it('encodes a known vector: "Hello" -> "SGVsbG8="', () => {
        const bytes = new Uint8Array([72, 101, 108, 108, 111]);
        expect(bytesToBase64(bytes)).toBe('SGVsbG8=');
    });

    it('decodes a known vector: "SGVsbG8=" -> "Hello" bytes', () => {
        const decoded = base64ToUint8Array('SGVsbG8=');
        expect(Array.from(decoded)).toEqual([72, 101, 108, 108, 111]);
    });

    it('accepts input containing newlines', () => {
        const decoded = base64ToUint8Array('SGVs\nbG8=');
        expect(Array.from(decoded)).toEqual([72, 101, 108, 108, 111]);
    });

    it('accepts input missing trailing padding', () => {
        const decoded = base64ToUint8Array('SGVsbG8');
        expect(Array.from(decoded)).toEqual([72, 101, 108, 108, 111]);
    });

    it('bytesToBase64 accepts an ArrayBuffer as well as a Uint8Array', () => {
        const bytes = new Uint8Array([72, 101, 108, 108, 111]);
        expect(bytesToBase64(bytes.buffer)).toBe('SGVsbG8=');
    });
});
