/**
 * Two monitoring holes from the 9-10 Oct 2026 audit (12.2):
 *  - Release-configuration simulator builds reported as `production`, so 66 of 74 events in
 *    14 days were the developer's simulator. They now carry their own environment.
 *  - The scrubber returned null when scrubbing threw, dropping the whole event: 38 launch-crash
 *    events were lost that way. It now keeps the event as scrubbed metadata only.
 * Exercises the beforeSend hook lib/sentry.ts hands to Sentry.init, not only the helpers.
 */
const mockInit = jest.fn();

jest.mock('@sentry/react-native', () => ({
    init: (...a: unknown[]) => mockInit(...a),
}));

let beforeSend: (e: any) => any;
let beforeSendTransaction: (e: any) => any;
let mod: typeof import('../lib/sentry');

beforeAll(() => {
    process.env.EXPO_PUBLIC_SENTRY_DSN = 'https://key@o0.ingest.sentry.io/0';
    jest.isolateModules(() => {
        mod = require('../lib/sentry');
    });
    const options = mockInit.mock.calls[0][0];
    beforeSend = options.beforeSend;
    beforeSendTransaction = options.beforeSendTransaction;
});

const throwingBreadcrumb = () => Object.defineProperty({}, 'message', {
    get() { throw new Error('scrubber boom'); },
    enumerable: true,
});

const crashEvent = (over: Record<string, unknown> = {}) => ({
    event_id: 'abc123',
    level: 'fatal',
    platform: 'javascript',
    release: 'com.ammadd04.stashai@2.3.1+143',
    dist: '143',
    environment: 'production',
    message: 'sign-in failed for someone@example.com',
    tags: { screen: 'onboarding', owner: 'bearer abc' },
    user: { id: 'u1', email: 'someone@example.com' },
    request: { url: 'https://x.test/cb?access_token=SECRET' },
    extra: { raw: 'token=SECRET' },
    contexts: {
        device: { family: 'iPhone', model: 'iPhone15,2', model_id: 'D73AP', simulator: false, name: "Someone's iPhone" },
        os: { name: 'iOS', version: '18.2', kernel_version: 'Darwin 24' },
        app: { app_version: '2.3.1', app_build: '143', app_identifier: 'com.ammadd04.stashai', app_name: 'Stash' },
    },
    exception: {
        values: [{
            type: 'TypeError',
            value: 'Bearer eyJabcdefghij.abcdefghij.abcdefghij for someone@example.com',
            mechanism: { type: 'onerror', handled: false },
            stacktrace: { frames: [
                { filename: 'app:///index.bundle?token=SECRET', function: 'mintTxnExternalId', lineno: 12, colno: 3, in_app: true, vars: { password: 'hunter2' } },
            ] },
        }],
    },
    breadcrumbs: [{ category: 'ui', message: 'tapped someone@example.com' }],
    ...over,
});

describe('simulator events get their own environment', () => {
    it('re-labels an iOS simulator event that the Release build tagged production', () => {
        const out = beforeSend(crashEvent({ contexts: { device: { family: 'iPhone', model_id: 'simulator', simulator: true } } }));
        expect(out.environment).toBe('simulator');
    });

    it('leaves a real device on production', () => {
        expect(beforeSend(crashEvent()).environment).toBe('production');
    });

    it('does not overwrite a development environment, and survives a missing device context', () => {
        expect(beforeSend(crashEvent({ environment: 'development', contexts: { device: { simulator: true } } })).environment).toBe('development');
        expect(beforeSend(crashEvent({ contexts: undefined })).environment).toBe('production');
    });

    it('labels a simulator even when scrubbing then throws', () => {
        const out = beforeSend(crashEvent({
            contexts: { device: { simulator: true } },
            breadcrumbs: [throwingBreadcrumb()],
        }));
        expect(out.environment).toBe('simulator');
    });

    it('labels simulator transactions too', () => {
        const out = beforeSendTransaction({ environment: 'production', contexts: { device: { simulator: true } }, spans: [] });
        expect(out.environment).toBe('simulator');
    });

    it('keeps the SDK default production for release builds and development for dev', () => {
        expect(mod.SENTRY_ENV_PRODUCTION).toBe('production');
        expect(mockInit.mock.calls[0][0].environment).toBe(__DEV__ ? 'development' : 'production');
    });
});

describe('a scrubbing exception keeps the event as scrubbed metadata', () => {
    it('still scrubs a healthy event exactly as before', () => {
        const out = beforeSend(crashEvent());
        expect(out.message).toBe('sign-in failed for [redacted-email]');
        expect(out.exception.values[0].value).not.toMatch(/eyJ|someone@/);
        expect(out.request.url).toBe('https://x.test/cb');
        expect(out.tags.scrub_failed).toBeUndefined();
    });

    it('never returns null when the scrubber throws', () => {
        const out = beforeSend(crashEvent({ breadcrumbs: [throwingBreadcrumb()] }));
        expect(out).not.toBeNull();
        expect(out.tags.scrub_failed).toBe('true');
    });

    it('keeps what diagnoses the crash: release, level, device, exception type and stack frames', () => {
        const out = beforeSend(crashEvent({ breadcrumbs: [throwingBreadcrumb()] }));
        expect(out).toMatchObject({
            event_id: 'abc123',
            level: 'fatal',
            release: 'com.ammadd04.stashai@2.3.1+143',
            dist: '143',
            environment: 'production',
        });
        expect(out.contexts.device).toEqual({ family: 'iPhone', model: 'iPhone15,2', model_id: 'D73AP', simulator: false });
        expect(out.contexts.os).toEqual({ name: 'iOS', version: '18.2' });
        expect(out.exception.values[0].type).toBe('TypeError');
        expect(out.exception.values[0].mechanism).toEqual({ type: 'onerror', handled: false });
        expect(out.exception.values[0].stacktrace.frames[0]).toMatchObject({
            filename: 'app:///index.bundle',
            function: 'mintTxnExternalId',
            lineno: 12,
            in_app: true,
        });
    });

    it('leaves every free-text and identity field behind', () => {
        const out = beforeSend(crashEvent({ breadcrumbs: [throwingBreadcrumb()] }));
        const json = JSON.stringify(out);
        expect(json).not.toMatch(/someone@|SECRET|hunter2|eyJ|Someone's iPhone|bearer abc/i);
        expect(out.user).toBeUndefined();
        expect(out.request).toBeUndefined();
        expect(out.extra).toBeUndefined();
        expect(out.breadcrumbs).toBeUndefined();
        expect(out.exception.values[0].value).toBeUndefined();
        expect(out.exception.values[0].stacktrace.frames[0].vars).toBeUndefined();
        expect(out.message).toBe('[event content dropped: scrubber failed]');
    });

    it('survives an event whose every field throws on read', () => {
        const hostile = new Proxy({}, { get() { throw new Error('no reading'); }, ownKeys() { throw new Error('no keys'); } });
        const out = beforeSend(hostile);
        expect(out).not.toBeNull();
        expect(out.tags.scrub_failed).toBe('true');
        expect(out.message).toBe('[event content dropped: scrubber failed]');
    });

    it('does not let a hostile exception list stop the metadata that can be read', () => {
        const out = beforeSend(crashEvent({
            breadcrumbs: [throwingBreadcrumb()],
            exception: { values: [{ get type() { throw new Error('x'); }, stacktrace: { frames: 'not-an-array' } }] },
        }));
        expect(out.exception.values[0].type).toBe('Error');
        expect(out.release).toBe('com.ammadd04.stashai@2.3.1+143');
    });
});
