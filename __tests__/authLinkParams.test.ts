import { extractAuthParams } from '../lib/authLinkParams';

describe('extractAuthParams', () => {
    it('reads implicit-flow tokens from the hash', () => {
        const p = extractAuthParams('stashai://confirm-email#access_token=abc&refresh_token=def&type=signup');
        expect(p.access_token).toBe('abc');
        expect(p.refresh_token).toBe('def');
        expect(p.type).toBe('signup');
    });

    it('reads a PKCE code from the query', () => {
        const p = extractAuthParams('stashai://confirm-email?code=xyz123');
        expect(p.code).toBe('xyz123');
    });

    it('merges query and hash, hash winning on collisions', () => {
        const p = extractAuthParams('https://stashai.co.uk/confirm-email?type=query#type=hash&access_token=t');
        expect(p.type).toBe('hash');
        expect(p.access_token).toBe('t');
    });

    it('decodes percent-encoded values and survives malformed encoding', () => {
        const p = extractAuthParams('stashai://confirm-email#error_description=Email%20link%20is%20invalid&bad=%E0%A4%A');
        expect(p.error_description).toBe('Email link is invalid');
        expect(p.bad).toBe('%E0%A4%A'); // kept raw rather than throwing
    });

    it('returns empty for a bare URL', () => {
        expect(extractAuthParams('stashai://confirm-email')).toEqual({});
    });
});
