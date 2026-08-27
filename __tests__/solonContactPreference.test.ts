/**
 * __tests__/solonContactPreference.test.ts
 *
 * Unit tests for lib/solonContactPreference.ts — the device-local
 * "call or text Solon?" preference behind SolonMethodSheet's "Always use my
 * choice" toggle. AsyncStorage is the official jest mock via jest.setup.js
 * (same as the other AsyncStorage-backed tests); failure paths override
 * individual methods per test.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    getSolonContactPreference,
    setSolonContactPreference,
} from '../lib/solonContactPreference';

const KEY = 'stash_solon_contact_method_v1';

beforeEach(async () => {
    jest.restoreAllMocks();
    await AsyncStorage.clear();
});

describe('getSolonContactPreference', () => {
    it('returns null when nothing is stored (ask each time)', async () => {
        await expect(getSolonContactPreference()).resolves.toBeNull();
    });

    it('round-trips call and text through set/get', async () => {
        await setSolonContactPreference('call');
        await expect(getSolonContactPreference()).resolves.toBe('call');

        await setSolonContactPreference('text');
        await expect(getSolonContactPreference()).resolves.toBe('text');
    });

    it('treats an unknown stored value as null instead of trusting it', async () => {
        // e.g. a future version wrote a value this build doesn't know.
        await AsyncStorage.setItem(KEY, 'video');
        await expect(getSolonContactPreference()).resolves.toBeNull();
    });

    it('returns null when storage read throws (safe fallback = ask again)', async () => {
        jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('disk'));
        await expect(getSolonContactPreference()).resolves.toBeNull();
    });
});

describe('setSolonContactPreference', () => {
    it('null clears the stored preference back to ask-each-time', async () => {
        await setSolonContactPreference('call');
        await setSolonContactPreference(null);
        await expect(AsyncStorage.getItem(KEY)).resolves.toBeNull();
        await expect(getSolonContactPreference()).resolves.toBeNull();
    });

    it('swallows storage write failures (best-effort persistence)', async () => {
        jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('disk'));
        await expect(setSolonContactPreference('text')).resolves.toBeUndefined();

        jest.spyOn(AsyncStorage, 'removeItem').mockRejectedValueOnce(new Error('disk'));
        await expect(setSolonContactPreference(null)).resolves.toBeUndefined();
    });
});
