import { readFileSync } from 'fs';
import { join } from 'path';

const read = (rel: string) => readFileSync(join(__dirname, '..', rel), 'utf8');

/**
 * Crash reporting fails silently: when it breaks, nothing errors — events just
 * stop arriving, and you only find out after a crash you cannot diagnose (see
 * the 2026-09-17 launch crash, which reached neither Sentry nor PostHog).
 * These are the three arrangements that have to hold for a report to land.
 */
describe('Sentry bootstrap guards', () => {
    it('initialises Sentry before any other import in the root layout', () => {
        const layout = read('app/_layout.tsx');
        const firstImport = layout
            .split('\n')
            .find((line) => line.trimStart().startsWith('import '));

        // If this moves, every module evaluated before it — i.e. the entire
        // import graph — can throw with no Sentry client to report it.
        expect(firstImport).toContain("from '../lib/sentry'");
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
});
