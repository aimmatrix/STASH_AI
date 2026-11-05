/* eslint-disable @typescript-eslint/no-require-imports -- modules load fresh per config inside jest.isolateModules */
/** The catch-up pilot flag: parsed like the others, off by default, never forced on. */
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: {} } } }));

function loadFlags(extra: Record<string, unknown> | undefined) {
    const Constants = require('expo-constants').default as { expoConfig: { extra?: unknown } };
    Constants.expoConfig = { extra };
    let flags: typeof import('../lib/featureFlags') | undefined;
    jest.isolateModules(() => { flags = require('../lib/featureFlags'); });
    return flags!;
}

describe('catchUpPilot flag', () => {
    it('defaults OFF with no config, empty config and junk values', () => {
        expect(loadFlags(undefined).isCatchUpPilotEnabled()).toBe(false);
        expect(loadFlags({}).isCatchUpPilotEnabled()).toBe(false);
        expect(loadFlags({ featureFlags: {} }).isCatchUpPilotEnabled()).toBe(false);
        expect(loadFlags({ featureFlags: { catchUpPilot: 'yes' } }).isCatchUpPilotEnabled()).toBe(false);
        expect(loadFlags({ featureFlags: { catchUpPilot: 1 } }).isCatchUpPilotEnabled()).toBe(false);
        expect(loadFlags({ featureFlags: { catchUpPilot: null } }).isCatchUpPilotEnabled()).toBe(false);
    });

    it('follows a baked boolean, and is not forced on by __DEV__', () => {
        expect((globalThis as { __DEV__?: boolean }).__DEV__).toBe(true);
        expect(loadFlags({ featureFlags: { catchUpPilot: true } }).isCatchUpPilotEnabled()).toBe(true);
        expect(loadFlags({ featureFlags: { catchUpPilot: false } }).isCatchUpPilotEnabled()).toBe(false);
    });

    it('is part of getAllFlags and does not change any other flag’s default', () => {
        const on = loadFlags({ featureFlags: { catchUpPilot: true } });
        const off = loadFlags({});
        expect(on.getAllFlags().catchUpPilot).toBe(true);
        const strip = (f: object) => { const { catchUpPilot: _c, ...rest } = f as Record<string, unknown>; void _c; return rest; };
        expect(strip(on.getAllFlags())).toEqual(strip(off.getAllFlags()));
    });
});
