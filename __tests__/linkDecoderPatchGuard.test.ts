/**
 * The app's link parser (expo-router and React Navigation, through query-string 7) decodes
 * link text with decode-uri-component 0.2.2. Its fallback for malformed text took minutes on
 * a few thousand `%XX` bytes: `%C2` repeated 2,000 times froze for 125 seconds when measured
 * on 4 December 2026. patches/decode-uri-component+0.2.2.patch swaps in the single-pass
 * fallback from 0.5.1 (which cannot be installed directly: it is ESM-only).
 *
 * If this fails after a package upgrade, the patch no longer applies. Either the new version
 * already has the fix (delete the patch) or the patch needs remaking.
 */
// eslint-disable-next-line @typescript-eslint/no-require-imports
const decodeUriComponent: (input: string) => string = require('decode-uri-component');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const queryString: { parse: (query: string) => Record<string, unknown> } = require('query-string');

const elapsedMs = (run: () => void): number => {
    const start = Date.now();
    run();
    return Date.now() - start;
};

describe('link decoder patch', () => {
    it('decodes ordinary link text as before', () => {
        expect(decodeUriComponent('a%20b+c')).toBe('a b c');
        expect(decodeUriComponent('%E2%82%AC5%20off')).toBe('€5 off');
        expect(decodeUriComponent('caf%C3%A9')).toBe('café');
        expect(queryString.parse('code=ABC123&name=Sam%20Lee')).toEqual({ code: 'ABC123', name: 'Sam Lee' });
    });

    it('keeps what it can from malformed text instead of throwing', () => {
        expect(decodeUriComponent('%E2%82%AC%FF')).toBe('€%FF');
        expect(decodeUriComponent('100%')).toBe('100%');
        expect(decodeUriComponent('%ZZ%20x')).toBe('%ZZ x');
        expect(decodeUriComponent('%FE%FF')).toBe('\uFFFD\uFFFD');
    });

    it('stays fast on thousands of malformed bytes', () => {
        const hostile = '%C2'.repeat(2000);
        let decoded = '';
        const took = elapsedMs(() => {
            decoded = decodeUriComponent(hostile);
        });
        expect(decoded).toBe('\uFFFD'.repeat(2000));
        // Unpatched: minutes. Patched: a few milliseconds. One second leaves room for slow CI.
        expect(took).toBeLessThan(1000);
    });

    it('stays fast when the malformed text arrives as a link parameter', () => {
        const took = elapsedMs(() => {
            queryString.parse(`ref=${'%C2'.repeat(2000)}&code=${'%E0%A4%A'.repeat(2000)}`);
        });
        expect(took).toBeLessThan(1000);
    });
});
