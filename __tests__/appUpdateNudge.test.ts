/**
 * Server-side "update available" nudge planning. Comparison rules must stay
 * identical to lib/appUpdate.compareVersions so a TestFlight build ahead of
 * the store is never pushed, and garbage versions fail closed.
 */
import { compareVersions as clientCompare } from '../lib/appUpdate';
import {
    compareVersions,
    isInstallBehindStore,
    planAppUpdateNudges,
    renderAppUpdatePush,
} from '../supabase/functions/_shared/appVersion';

jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(async () => null),
        setItem: jest.fn(async () => {}),
        removeItem: jest.fn(async () => {}),
    },
}));
jest.mock('expo-localization', () => ({ getLocales: () => [{ regionCode: 'GB' }] }));
jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
jest.mock('../lib/whatsNew', () => ({ currentAppVersion: () => '2.2.5' }));

describe('compareVersions matches the in-app banner', () => {
    it.each([
        ['2.2.5', '2.2.5'],
        ['2.2.4', '2.2.5'],
        ['2.3.0', '2.2.9'],
        ['2.2', '2.2.5'],
        ['v2.2.5', '2.2.6'],
        ['', '2.2.5'],
        ['abc', '2.2.5'],
        ['2.02.5', '2.2.5'],
    ])('%s vs %s', (a, b) => {
        expect(compareVersions(a, b)).toBe(clientCompare(a, b));
    });
});

describe('isInstallBehindStore', () => {
    it('is true only when installed is strictly older', () => {
        expect(isInstallBehindStore('2.2.4', '2.2.5')).toBe(true);
        expect(isInstallBehindStore('2.2.5', '2.2.5')).toBe(false);
        expect(isInstallBehindStore('2.3.0', '2.2.5')).toBe(false);
        expect(isInstallBehindStore('', '2.2.5')).toBe(false);
        expect(isInstallBehindStore('2.2.4', '')).toBe(false);
    });
});

describe('planAppUpdateNudges', () => {
    const storeVersion = '2.2.6';
    const iosBehind = { userId: 'u1', version: '2.2.5', platform: 'ios' };

    it('nudges an iOS install behind the store that has a token and has not been nudged', () => {
        expect(planAppUpdateNudges({
            profiles: [iosBehind],
            storeVersion,
            alreadyNudged: new Set(),
            optedOut: new Set(),
            tokenUserIds: new Set(['u1']),
        })).toEqual(['u1']);
    });

    it('skips Android, missing version, equal version, opted-out, already nudged, and no token', () => {
        const base = {
            storeVersion,
            alreadyNudged: new Set<string>(),
            optedOut: new Set<string>(),
            tokenUserIds: new Set(['u1', 'u2', 'u3', 'u4']),
        };
        expect(planAppUpdateNudges({
            ...base,
            profiles: [{ userId: 'u1', version: '2.2.5', platform: 'android' }],
        })).toEqual([]);
        expect(planAppUpdateNudges({
            ...base,
            profiles: [{ userId: 'u1', version: null, platform: 'ios' }],
        })).toEqual([]);
        expect(planAppUpdateNudges({
            ...base,
            profiles: [{ userId: 'u1', version: '2.2.6', platform: 'ios' }],
        })).toEqual([]);
        expect(planAppUpdateNudges({
            ...base,
            profiles: [iosBehind],
            optedOut: new Set(['u1']),
        })).toEqual([]);
        expect(planAppUpdateNudges({
            ...base,
            profiles: [iosBehind],
            alreadyNudged: new Set(['u1']),
        })).toEqual([]);
        expect(planAppUpdateNudges({
            ...base,
            profiles: [iosBehind],
            tokenUserIds: new Set(),
        })).toEqual([]);
    });
});

describe('renderAppUpdatePush', () => {
    it('never leaves a brace and falls back to English', () => {
        const en = renderAppUpdatePush('en');
        expect(en.title).toBe('Update available');
        expect(en.body).not.toContain('{');
        expect(renderAppUpdatePush('xx').title).toBe(en.title);
        expect(renderAppUpdatePush('ar').title).not.toBe(en.title);
    });
});
