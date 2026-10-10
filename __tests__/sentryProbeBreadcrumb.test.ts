/**
 * NetworkContext's foreground connectivity probe (HEAD <supabase>/rest/v1/, 401
 * accepted as "reachable") must not leave breadcrumbs, but real Supabase calls
 * must keep theirs. Exercises the beforeBreadcrumb hook lib/sentry.ts hands to
 * Sentry.init, not just the helper.
 */
const mockInit = jest.fn();

jest.mock('@sentry/react-native', () => ({
    init: (...a: unknown[]) => mockInit(...a),
}));

const ROOT = 'https://inilmwnucqhxdnznlidt.supabase.co/rest/v1/';

let beforeBreadcrumb: (b: any) => any;
let isProbe: (b: any) => boolean;

beforeAll(() => {
    process.env.EXPO_PUBLIC_SENTRY_DSN = 'https://key@o0.ingest.sentry.io/0';
    jest.isolateModules(() => {
        const mod = require('../lib/sentry');
        isProbe = mod.isConnectivityProbeBreadcrumb;
    });
    beforeBreadcrumb = mockInit.mock.calls[0][0].beforeBreadcrumb;
});

const crumb = (url: string, method?: string, category = 'xhr') => ({
    category,
    type: 'http',
    level: 'warning',
    data: { url, ...(method ? { method } : {}), status_code: 401 },
});

describe('connectivity probe breadcrumbs', () => {
    it('registers the hook with Sentry.init', () => {
        expect(typeof beforeBreadcrumb).toBe('function');
    });

    it.each([
        ['xhr HEAD', crumb(ROOT, 'HEAD')],
        ['fetch HEAD', crumb(ROOT, 'HEAD', 'fetch')],
        ['native http, no method', crumb(ROOT, undefined, 'http')],
        ['lowercase method', crumb(ROOT, 'head')],
        ['no trailing slash', crumb('https://inilmwnucqhxdnznlidt.supabase.co/rest/v1', 'HEAD')],
        ['query string on the root', crumb(`${ROOT}?x=1`, 'HEAD')],
    ])('drops %s', (_name, b) => {
        expect(isProbe(b)).toBe(true);
        expect(beforeBreadcrumb(b)).toBeNull();
    });

    it.each([
        ['a table request', crumb(`${ROOT}profiles?select=id`, 'GET')],
        ['an rpc call', crumb(`${ROOT}rpc/get_summary`, 'POST')],
        ['a HEAD on a table (count queries)', crumb(`${ROOT}transactions?select=id`, 'HEAD')],
        ['a non-HEAD on the root', crumb(ROOT, 'GET')],
        ['an edge function', crumb('https://inilmwnucqhxdnznlidt.supabase.co/functions/v1/gemini-proxy', 'POST')],
        ['an auth call', crumb('https://inilmwnucqhxdnznlidt.supabase.co/auth/v1/token', 'POST')],
        ['a breadcrumb with no data', { category: 'navigation', message: 'home' }],
        ['a non-string url', { category: 'xhr', data: { url: 42, method: 'HEAD' } }],
    ])('keeps %s', (_name, b) => {
        expect(isProbe(b)).toBe(false);
        expect(beforeBreadcrumb(b)).not.toBeNull();
    });

    it('still drops console breadcrumbs and still strips query strings', () => {
        expect(beforeBreadcrumb({ category: 'console', message: 'x' })).toBeNull();
        const kept = beforeBreadcrumb(crumb(`${ROOT}profiles?select=email&token=abc`, 'GET'));
        expect(kept.data.url).toBe(`${ROOT}profiles`);
    });

    it('does not throw on a null breadcrumb', () => {
        expect(() => beforeBreadcrumb(null)).not.toThrow();
        expect(isProbe(null)).toBe(false);
    });
});
