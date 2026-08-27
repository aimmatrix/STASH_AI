/**
 * __tests__/walletName.test.ts
 *
 * Unit tests for lib/walletName.ts — the custom display name for the manual
 * money balance ("Wallet" by default). Guards the graceful-degradation
 * contract while the wallet_display_name migration is unapplied:
 *   • reads prefer profiles.wallet_display_name, fall back to AsyncStorage
 *   • writes always land locally and ATTEMPT the profile update; a profile
 *     failure (missing column/grant, offline) must not lose the name
 *   • the one-time prompt fires only when never seen AND no name saved
 *
 * AsyncStorage is the official jest mock (jest.setup.js). Supabase is mocked
 * per-case with a tiny chainable stub.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

// lib/walletName imports lib/supabase — mock it with swappable per-test fns.
const mockMaybeSingle = jest.fn();
const mockUpdateEq = jest.fn();
const mockUpdate = jest.fn((_payload: unknown) => ({ eq: mockUpdateEq }));

jest.mock('../lib/supabase', () => ({
    supabase: {
        from: jest.fn(() => ({
            select: jest.fn(() => ({
                eq: jest.fn(() => ({ maybeSingle: mockMaybeSingle })),
            })),
            update: mockUpdate,
        })),
    },
}));

import {
    __resetWalletNameCacheForTests,
    getWalletDisplayName,
    hasSeenWalletNamePrompt,
    loadWalletName,
    markWalletNamePromptSeen,
    normalizeWalletName,
    saveWalletName,
    shouldPromptForWalletName,
    WALLET_NAME_MAX_LENGTH,
} from '../lib/walletName';

const USER = 'user-1';
const NAME_KEY = `wallet_display_name_${USER}`;
const SEEN_KEY = `wallet_name_prompt_seen_${USER}`;

beforeEach(async () => {
    await AsyncStorage.clear();
    __resetWalletNameCacheForTests();
    mockMaybeSingle.mockReset();
    mockUpdate.mockClear();
    mockUpdateEq.mockReset();
    // Defaults: empty profile, successful update.
    mockMaybeSingle.mockResolvedValue({ data: { wallet_display_name: null }, error: null });
    mockUpdateEq.mockResolvedValue({ error: null });
});

// ─── normalizeWalletName ─────────────────────────────────────────────────────

describe('normalizeWalletName', () => {
    it('trims and passes through a real name', () => {
        expect(normalizeWalletName('  Monzo  ')).toBe('Monzo');
    });

    it('returns null for empty / whitespace-only / non-string input', () => {
        expect(normalizeWalletName('')).toBeNull();
        expect(normalizeWalletName('   ')).toBeNull();
        expect(normalizeWalletName(null)).toBeNull();
        expect(normalizeWalletName(undefined)).toBeNull();
    });

    it('caps at WALLET_NAME_MAX_LENGTH characters', () => {
        const long = 'A'.repeat(WALLET_NAME_MAX_LENGTH + 25);
        expect(normalizeWalletName(long)).toHaveLength(WALLET_NAME_MAX_LENGTH);
    });
});

// ─── getWalletDisplayName ────────────────────────────────────────────────────

describe('getWalletDisplayName', () => {
    it('returns the custom name from a profile row', () => {
        expect(getWalletDisplayName({ wallet_display_name: 'GTBank' })).toBe('GTBank');
    });

    it('returns the custom name from a bare string', () => {
        expect(getWalletDisplayName('Revolut')).toBe('Revolut');
    });

    it('falls back to "Wallet" when no name is set', () => {
        // Default language is English, so translateUiString passes through.
        expect(getWalletDisplayName(null)).toBe('Wallet');
        expect(getWalletDisplayName({ wallet_display_name: null })).toBe('Wallet');
        expect(getWalletDisplayName({ wallet_display_name: '   ' })).toBe('Wallet');
    });
});

// ─── loadWalletName ──────────────────────────────────────────────────────────

describe('loadWalletName', () => {
    it('prefers the profile value when both profile and local exist', async () => {
        mockMaybeSingle.mockResolvedValue({ data: { wallet_display_name: 'Monzo' }, error: null });
        await AsyncStorage.setItem(NAME_KEY, 'Old local name');
        expect(await loadWalletName(USER)).toBe('Monzo');
    });

    it('falls back to AsyncStorage when the profile has no name', async () => {
        mockMaybeSingle.mockResolvedValue({ data: { wallet_display_name: null }, error: null });
        await AsyncStorage.setItem(NAME_KEY, 'Starling');
        expect(await loadWalletName(USER)).toBe('Starling');
    });

    it('falls back to AsyncStorage when the profile read errors (migration unapplied)', async () => {
        // 42703 undefined_column — the staged migration has not been applied.
        mockMaybeSingle.mockResolvedValue({ data: null, error: { code: '42703', message: 'column profiles.wallet_display_name does not exist' } });
        await AsyncStorage.setItem(NAME_KEY, 'Lloyds');
        expect(await loadWalletName(USER)).toBe('Lloyds');
    });

    it('falls back to AsyncStorage when the profile read throws (offline)', async () => {
        mockMaybeSingle.mockRejectedValue(new Error('network request failed'));
        await AsyncStorage.setItem(NAME_KEY, 'Barclays');
        expect(await loadWalletName(USER)).toBe('Barclays');
    });

    it('returns null when nothing is saved anywhere', async () => {
        expect(await loadWalletName(USER)).toBeNull();
    });
});

// ─── saveWalletName ──────────────────────────────────────────────────────────

describe('saveWalletName', () => {
    it('writes both AsyncStorage and the profile on the happy path', async () => {
        const result = await saveWalletName(USER, '  Monzo ');
        expect(result).toEqual({ savedToProfile: true, name: 'Monzo' });
        expect(await AsyncStorage.getItem(NAME_KEY)).toBe('Monzo');
        expect(mockUpdate).toHaveBeenCalledWith({ wallet_display_name: 'Monzo' });
    });

    it('keeps the name locally when the profile write fails (migration unapplied)', async () => {
        mockUpdateEq.mockResolvedValue({ error: { code: '42703', message: 'no such column' } });
        const result = await saveWalletName(USER, 'GTBank');
        expect(result.savedToProfile).toBe(false);
        expect(result.name).toBe('GTBank');
        expect(await AsyncStorage.getItem(NAME_KEY)).toBe('GTBank');
        // And the saved name is readable back via the local fallback.
        mockMaybeSingle.mockResolvedValue({ data: null, error: { code: '42703', message: 'no such column' } });
        expect(await loadWalletName(USER)).toBe('GTBank');
    });

    it('keeps the name locally when the profile write throws (offline)', async () => {
        mockUpdateEq.mockRejectedValue(new Error('network request failed'));
        const result = await saveWalletName(USER, 'Revolut');
        expect(result.savedToProfile).toBe(false);
        expect(await AsyncStorage.getItem(NAME_KEY)).toBe('Revolut');
    });

    it('clears the local copy when saving an empty name', async () => {
        await AsyncStorage.setItem(NAME_KEY, 'Monzo');
        const result = await saveWalletName(USER, '   ');
        expect(result.name).toBeNull();
        expect(await AsyncStorage.getItem(NAME_KEY)).toBeNull();
        expect(mockUpdate).toHaveBeenCalledWith({ wallet_display_name: null });
    });
});

// ─── One-time prompt flag ────────────────────────────────────────────────────

describe('wallet name prompt flag', () => {
    it('is unseen by default and sticky once marked', async () => {
        expect(await hasSeenWalletNamePrompt(USER)).toBe(false);
        await markWalletNamePromptSeen(USER);
        expect(await hasSeenWalletNamePrompt(USER)).toBe(true);
        expect(await AsyncStorage.getItem(SEEN_KEY)).toBe('1');
    });

    it('shouldPromptForWalletName: true only when unseen AND unnamed', async () => {
        expect(await shouldPromptForWalletName(USER)).toBe(true);

        // Named (profile) → never prompt, even though unseen.
        mockMaybeSingle.mockResolvedValue({ data: { wallet_display_name: 'Monzo' }, error: null });
        expect(await shouldPromptForWalletName(USER)).toBe(false);

        // Unnamed but already seen → never prompt again.
        mockMaybeSingle.mockResolvedValue({ data: { wallet_display_name: null }, error: null });
        await markWalletNamePromptSeen(USER);
        expect(await shouldPromptForWalletName(USER)).toBe(false);
    });

    it('shouldPromptForWalletName: locally saved name suppresses the prompt pre-migration', async () => {
        mockMaybeSingle.mockResolvedValue({ data: null, error: { code: '42703', message: 'no such column' } });
        await AsyncStorage.setItem(NAME_KEY, 'Starling');
        expect(await shouldPromptForWalletName(USER)).toBe(false);
    });
});
