import { FOCUSED_HERO_TITLE, isFocusedHomeEnabled, isFocusedHomeVersion } from '../lib/homeFocused';

jest.mock('expo-application', () => ({ nativeApplicationVersion: '2.3.1' }));

describe('isFocusedHomeVersion', () => {
    it.each(['2.3.1', '2.3.2', '2.2.9', '1.9.9', '2.3'])('is false below 2.3.3 (%s)', v => {
        expect(isFocusedHomeVersion(v)).toBe(false);
    });
    it.each(['2.3.3', '2.3.10', '2.4.0', '3.0.0', '2.3.3.1', '10.0.0'])('is true from 2.3.3 (%s)', v => {
        expect(isFocusedHomeVersion(v)).toBe(true);
    });
    it.each(['', null, undefined, 'abc', '  ', 'v', '.3.3'])('is false for %p', v => {
        expect(isFocusedHomeVersion(v as string | null | undefined)).toBe(false);
    });
    it('compares numerically, not as strings', () => {
        expect(isFocusedHomeVersion('2.3.10')).toBe(true);
        expect(isFocusedHomeVersion('2.10.0')).toBe(true);
        expect(isFocusedHomeVersion('2.2.30')).toBe(false);
    });
});

describe('isFocusedHomeEnabled', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const app = require('expo-application') as { nativeApplicationVersion: string | null };
    afterEach(() => {
        app.nativeApplicationVersion = '2.3.1';
        delete process.env.EXPO_PUBLIC_FORCE_FOCUSED_HOME;
    });
    it('reads the native binary version', () => {
        expect(isFocusedHomeEnabled()).toBe(false);
        app.nativeApplicationVersion = '2.3.3';
        expect(isFocusedHomeEnabled()).toBe(true);
        app.nativeApplicationVersion = null;
        expect(isFocusedHomeEnabled()).toBe(false);
    });
    it('the dev override turns it on', () => {
        process.env.EXPO_PUBLIC_FORCE_FOCUSED_HOME = '1';
        expect(isFocusedHomeEnabled()).toBe(true);
    });
});

it('hero title is off by default (D7)', () => {
    expect(FOCUSED_HERO_TITLE).toBe(false);
});
