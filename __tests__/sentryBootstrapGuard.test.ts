/* eslint-disable @typescript-eslint/no-require-imports */
import { readFileSync } from 'fs';
import { join } from 'path';

const read = (rel: string) => readFileSync(join(__dirname, '..', rel), 'utf8');

/**
 * Crash reporting fails silently: when it breaks, nothing errors — events just
 * stop arriving, and you only find out after a crash you cannot diagnose (see
 * the 2026-09-17 launch crash, which reached neither Sentry nor PostHog).
 * These are the arrangements that have to hold for a report to land.
 */
describe('Sentry bootstrap guards', () => {
    it('initialises Sentry before a route can throw, even with inlineRequires', () => {
        const { transformSync } = require('@babel/core');
        const { importExportPlugin, inlineRequiresPlugin } = require('metro-transform-plugins');
        const { runInNewContext } = require('vm');
        const entry = JSON.parse(read('package.json')).main;
        const commonjs = transformSync(read(entry), {
            configFile: false, babelrc: false,
            plugins: [[importExportPlugin, { importDefault: '_importDefault', importAll: '_importAll' }]],
        }).code;
        const compiled = transformSync(commonjs, {
            configFile: false, babelrc: false, plugins: [inlineRequiresPlugin],
        }).code;
        const evaluated: string[] = [];
        expect(() => runInNewContext(compiled, {
            require(name: string) {
                evaluated.push(name);
                if (name === 'expo-router/entry') throw new Error('route import failed');
                return {};
            },
        })).toThrow('route import failed');
        // The uuid random-values polyfill must be installed at the entry, before any
        // route can call uuidv4() (Sentry REACT-NATIVE-GA-J).
        expect(evaluated).toEqual([
            '@expo/metro-runtime',
            './lib/sentry',
            'react-native-get-random-values',
            'expo-router/entry',
        ]);
    });

    it('flushes the envelope when the root ErrorBoundary catches', () => {
        const boundary = read('components/ErrorBoundary.tsx');

        // captureException alone only queues the event; a crash on launch kills
        // the process before the queue drains. captureFatal awaits the flush.
        expect(boundary).toContain('captureFatal(');
        expect(boundary).not.toContain('Sentry.captureException(');
    });

    it('leaves source map upload enabled on production builds', () => {
        const eas = JSON.parse(read('eas.json'));
        const productionEnv = eas.build.production.env ?? {};

        // Disabling upload makes every production stack trace minified Hermes
        // frames with no file or line. SENTRY_ALLOW_FAILURE keeps a bad token
        // from failing the build without also throwing away the source maps.
        expect(productionEnv.SENTRY_DISABLE_AUTO_UPLOAD).toBeUndefined();
        expect(productionEnv.SENTRY_ALLOW_FAILURE).toBe('true');
    });

    it('keeps an error event when scrubbing throws, and gives simulators their own environment', () => {
        const sentry = read('lib/sentry.ts');
        const errorHook = sentry.slice(sentry.indexOf('export function sentryBeforeSend'), sentry.indexOf('if (SENTRY_DSN)'));

        // A scrubber that returns null on a throw drops the crash report at the moment it is
        // needed (38 launch-crash events, 16-20 Sep 2026). Fall back to scrubbed metadata.
        expect(errorHook).toContain('sentryMetadataOnlyEvent(');
        expect(errorHook).not.toMatch(/return null/);
        expect(sentry).toMatch(/beforeSend: sentryBeforeSend/);

        // Release-configuration simulator builds used to report as production.
        expect(sentry).toContain('tagSimulatorEnvironment(event)');
        expect(sentry).toContain("SENTRY_ENV_SIMULATOR = 'simulator'");
    });
});
