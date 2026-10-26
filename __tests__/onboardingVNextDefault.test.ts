/* eslint-disable @typescript-eslint/no-require-imports -- modules load fresh per config inside jest.isolateModules */
/**
 * Decision D18: the vNext onboarding is the default for fresh installs.
 * Everything else in the vNext suites mocks the flag, so this is the one place
 * the REAL default is pinned: the flag, the build-time rollback and the flow a
 * fresh draft actually starts on.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: {} } } }));

function setExtra(extra: Record<string, unknown> | undefined) {
    const Constants = require('expo-constants').default as { expoConfig: { extra?: unknown } };
    Constants.expoConfig = { extra };
}

function loadFlags(extra: Record<string, unknown> | undefined) {
    setExtra(extra);
    let flags: typeof import('../lib/featureFlags') | undefined;
    jest.isolateModules(() => { flags = require('../lib/featureFlags'); });
    return flags!;
}

function loadFlow(extra: Record<string, unknown> | undefined) {
    setExtra(extra);
    let flow: typeof import('../lib/plan/onboardingFlow') | undefined;
    jest.isolateModules(() => { flow = require('../lib/plan/onboardingFlow'); });
    return flow!;
}

describe('onboardingVNext flag', () => {
    it('defaults ON with no config, empty config and junk values', () => {
        expect(loadFlags(undefined).isOnboardingVNextEnabled()).toBe(true);
        expect(loadFlags({}).isOnboardingVNextEnabled()).toBe(true);
        expect(loadFlags({ featureFlags: { onboardingVNext: 'no' } }).isOnboardingVNextEnabled()).toBe(true);
    });

    it('follows the baked value, and is NOT forced on or off by __DEV__', () => {
        expect((globalThis as { __DEV__?: boolean }).__DEV__).toBe(true);
        expect(loadFlags({ featureFlags: { onboardingVNext: false } }).isOnboardingVNextEnabled()).toBe(false);
        expect(loadFlags({ featureFlags: { onboardingVNext: true } }).getAllFlags().onboardingVNext).toBe(true);
    });
});

describe('the flow a fresh draft starts on', () => {
    it('is vNext with the production defaults', () => {
        expect(loadFlow(undefined).flagFlow()).toBe('vnext');
        expect(loadFlow({}).flagFlow()).toBe('vnext');
    });

    it('is swipe again when a build bakes the rollback, and Questions when swipe is off too', () => {
        expect(loadFlow({ featureFlags: { onboardingVNext: false } }).flagFlow()).toBe('swipe');
        expect(loadFlow({ featureFlags: { onboardingVNext: false, swipeOnboarding: false } }).flagFlow()).toBe('questions');
    });

    it('a store build (not __DEV__) starts vNext with no override file', async () => {
        const flow = loadFlow(undefined);
        await expect(flow.chooseFreshFlow(false)).resolves.toBe('vnext');
    });
});

describe('app.config.js wiring', () => {
    const readConfig = (env: string | undefined) => {
        const before = process.env.STASH_ONBOARDING_VNEXT;
        if (env === undefined) delete process.env.STASH_ONBOARDING_VNEXT; else process.env.STASH_ONBOARDING_VNEXT = env;
        try {
            let flags: Record<string, unknown> = {};
            jest.isolateModules(() => {
                flags = (require('../app.config.js') as { extra: { featureFlags: Record<string, unknown> } }).extra.featureFlags;
            });
            return flags;
        } finally {
            if (before === undefined) delete process.env.STASH_ONBOARDING_VNEXT; else process.env.STASH_ONBOARDING_VNEXT = before;
        }
    };

    it('ships it on, with an explicit zero for a build-time rollback', () => {
        expect(readConfig(undefined).onboardingVNext).toBe(true);
        expect(readConfig('').onboardingVNext).toBe(true);
        expect(readConfig('1').onboardingVNext).toBe(true);
        expect(readConfig('0').onboardingVNext).toBe(false);
    });

    it('is read in a way scripts/check-env.js does not count as a required variable', () => {
        const config = readFileSync(join(__dirname, '../app.config.js'), 'utf8');
        const code = config.replace(/\/\/.*$/gm, '');
        expect(code).not.toMatch(/process\.env\.STASH_ONBOARDING_VNEXT/);
        expect(code).toContain("process.env['STASH_ONBOARDING_VNEXT']");
    });
});
