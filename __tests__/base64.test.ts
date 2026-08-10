import { base64ToUint8Array, uint8ArrayToBase64 } from '../lib/base64';

const bytesOf = (n: number): Uint8Array => {
    const u = new Uint8Array(n);
    for (let i = 0; i < n; i++) u[i] = i & 255;
    return u;
};

describe('base64', () => {
    describe('base64ToUint8Array', () => {
        it('decodes ASCII', () => {
            expect(Array.from(base64ToUint8Array('SGVsbG8='))).toEqual([72, 101, 108, 108, 111]);
        });

        it('decodes an empty string to an empty array', () => {
            expect(base64ToUint8Array('')).toHaveLength(0);
        });

        it('preserves high bytes rather than clamping to ASCII', () => {
            expect(Array.from(base64ToUint8Array('AP+A'))).toEqual([0, 255, 128]);
        });
    });

    describe('uint8ArrayToBase64', () => {
        it('encodes ASCII', () => {
            expect(uint8ArrayToBase64(new Uint8Array([72, 101, 108, 108, 111]))).toBe('SGVsbG8=');
        });

        it('encodes an empty array to an empty string', () => {
            expect(uint8ArrayToBase64(new Uint8Array(0))).toBe('');
        });

        it('pads correctly for each remainder-of-3 length', () => {
            expect(uint8ArrayToBase64(new Uint8Array([1]))).toBe('AQ==');
            expect(uint8ArrayToBase64(new Uint8Array([1, 2]))).toBe('AQI=');
            expect(uint8ArrayToBase64(new Uint8Array([1, 2, 3]))).toBe('AQID');
        });
    });

    // The encoder walks the input in 8192-byte chunks, so payloads either side
    // of a chunk boundary are where a chunking bug would surface.
    describe('round-trip across chunk boundaries', () => {
        const CHUNK = 8192;
        it.each([0, 1, 2, 3, CHUNK - 1, CHUNK, CHUNK + 1, CHUNK * 2, CHUNK * 2 + 5])(
            'round-trips %i bytes',
            (n) => {
                const src = bytesOf(n);
                expect(base64ToUint8Array(uint8ArrayToBase64(src))).toEqual(src);
            },
        );
    });
});
