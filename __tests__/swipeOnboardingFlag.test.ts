/* eslint-disable @typescript-eslint/no-require-imports -- modules load fresh per config inside jest.isolateModules */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: {} } } }));

function load(extra: Record<string, unknown> | undefined) {
    const Constants = require('expo-constants').default as { expoConfig: { extra?: unknown } };
    Constants.expoConfig = { extra };
    let flags: typeof import('../lib/featureFlags') | undefined;
    jest.isolateModules(() => { flags = require('../lib/featureFlags'); });
    return flags!;
}

describe('swipeOnboarding flag', () => {
    it('defaults on with no config, empty config and junk values', () => {
        expect(load(undefined).isSwipeOnboardingEnabled()).toBe(true);
        expect(load({}).isSwipeOnboardingEnabled()).toBe(true);
        expect(load({ featureFlags: { swipeOnboarding: 'yes' } }).isSwipeOnboardingEnabled()).toBe(true);
    });

    it('follows the baked value, and is NOT forced on in __DEV__', () => {
        expect((globalThis as { __DEV__?: boolean }).__DEV__).toBe(true);
        expect(load({ featureFlags: { swipeOnboarding: false } }).isSwipeOnboardingEnabled()).toBe(false);
        expect(load({ featureFlags: { swipeOnboarding: true } }).isSwipeOnboardingEnabled()).toBe(true);
        expect(load({ featureFlags: { swipeOnboarding: true } }).getAllFlags().swipeOnboarding).toBe(true);
    });
});

describe('app.config.js', () => {
    const readConfig = (env: string | undefined) => {
        const before = process.env.STASH_SWIPE_ONBOARDING;
        if (env === undefined) delete process.env.STASH_SWIPE_ONBOARDING; else process.env.STASH_SWIPE_ONBOARDING = env;
        try {
            let flags: Record<string, unknown> = {};
            jest.isolateModules(() => {
                flags = (require('../app.config.js') as { extra: { featureFlags: Record<string, unknown> } }).extra.featureFlags;
            });
            return flags;
        } finally {
            if (before === undefined) delete process.env.STASH_SWIPE_ONBOARDING; else process.env.STASH_SWIPE_ONBOARDING = before;
        }
    };

    it('ships it on, with an explicit zero for rollback', () => {
        expect(readConfig(undefined).swipeOnboarding).toBe(true);
        expect(readConfig('').swipeOnboarding).toBe(true);
        expect(readConfig('0').swipeOnboarding).toBe(false);
    });

    it('STASH_SWIPE_ONBOARDING=1 turns it on for that bundle', () => {
        expect(readConfig('1').swipeOnboarding).toBe(true);
    });

    it('is read in a way scripts/check-env.js does not count as a required variable', () => {
        const config = readFileSync(join(__dirname, '../app.config.js'), 'utf8');
        const code = config.replace(/\/\/.*$/gm, '');
        expect(code).not.toMatch(/process\.env\.STASH_SWIPE_ONBOARDING/);
        expect(code).toContain("process.env['STASH_SWIPE_ONBOARDING']");
    });
});
