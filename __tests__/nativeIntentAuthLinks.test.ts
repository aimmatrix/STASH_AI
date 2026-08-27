import { redirectSystemPath } from '../app/+native-intent';

// The rewrite exists because Expo Router glues an https link's #fragment onto
// the last path segment, so the route stops matching. Both auth-link screens
// (reset-password, confirm-email) depend on the strip; the token itself is
// re-read from the raw URL by the root deep-link handler.
describe('redirectSystemPath auth links', () => {
    it('strips the fragment from https reset-password links', () => {
        expect(redirectSystemPath({
            path: 'https://stashai.co.uk/reset-password#access_token=a&type=recovery',
            initial: true,
        })).toBe('https://stashai.co.uk/reset-password');
    });

    it('strips the fragment from https confirm-email links', () => {
        expect(redirectSystemPath({
            path: 'https://stashai.co.uk/confirm-email#access_token=a&type=signup',
            initial: false,
        })).toBe('https://stashai.co.uk/confirm-email');
    });

    it('keeps the PKCE query intact', () => {
        expect(redirectSystemPath({
            path: 'https://stashai.co.uk/confirm-email?code=xyz#frag',
            initial: true,
        })).toBe('https://stashai.co.uk/confirm-email?code=xyz');
    });

    it('leaves custom-scheme and unrelated links untouched', () => {
        const scheme = 'stashai://confirm-email#access_token=a';
        expect(redirectSystemPath({ path: scheme, initial: true })).toBe(scheme);
        const join = 'https://stashai.co.uk/join/ABC#x';
        expect(redirectSystemPath({ path: join, initial: true })).toBe(join);
    });
});
