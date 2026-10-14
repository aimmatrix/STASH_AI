import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';
import { resolveLanguage, setUserLanguageOverride, getCachedLanguage, captureLanguageRequest, assertLanguageRequestCurrent, setLanguageAccount, withLanguageRequest } from '../lib/languageService';

jest.mock('../lib/supabase', () => ({ supabase: { auth: { getSession: jest.fn() }, from: jest.fn() } }));
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));
let account: string | null = 'fixture-a';
const profiles: Record<string, string> = { 'fixture-a': 'nl', 'fixture-b': 'de' };
const update = jest.fn();
beforeEach(async () => {
    await AsyncStorage.clear();
    account = 'fixture-a';
    (supabase.auth.getSession as jest.Mock).mockImplementation(async () => ({ data: { session: account ? { user: { id: account } } : null } }));
    (supabase.from as jest.Mock).mockImplementation(() => ({
        select: () => ({ eq: (_: string, id: string) => ({ maybeSingle: async () => ({ data: { language: profiles[id] } }) }) }),
        update: (value: unknown) => ({ eq: async (_: string, id: string) => { update(id, value); return {}; } }),
    }));
});
it('does not leak an explicit choice into another account', async () => {
    await resolveLanguage();
    await setUserLanguageOverride('fr');
    account = 'fixture-b';
    expect((await resolveLanguage()).code).toBe('de');
    account = 'fixture-a';
    expect((await resolveLanguage()).code).toBe('fr');
});
it('publishes explicit changes so mounted screens and AI share the choice', async () => {
    await resolveLanguage();
    await setUserLanguageOverride('nl');
    expect(getCachedLanguage()?.code).toBe('nl');
});

it('ignores legacy device-wide choices whose account owner is unknown', async () => {
    await AsyncStorage.setItem('@stashai:user_language_override', 'fr');
    expect((await resolveLanguage()).code).toBe('nl');
});
it('uses the account cache when the profile is offline', async () => {
    await resolveLanguage();
    (supabase.from as jest.Mock).mockImplementation(() => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ error: { code: 'offline' } }) }) }) }));
    expect((await resolveLanguage()).code).toBe('nl');
});
it('keeps the local choice and reports a failed profile save honestly', async () => {
    await resolveLanguage();
    (supabase.from as jest.Mock).mockImplementation(() => ({ update: () => ({ eq: async () => ({ error: { code: 'offline' } }) }) }));
    await expect(setUserLanguageOverride('de')).rejects.toThrow('LANGUAGE_PROFILE_SAVE_FAILED');
    expect(getCachedLanguage()?.code).toBe('de');
    expect(await AsyncStorage.getItem('@stashai:language:v2:fixture-a:choice')).toBe('de');
    expect(await AsyncStorage.getItem('@stashai:language:v2:fixture-a:pending')).toBe('de');
});
it('reports failed device storage without claiming the choice is saved', async () => {
    await resolveLanguage();
    (AsyncStorage.setItem as jest.Mock).mockRejectedValueOnce(new Error('storage full'));
    await expect(setUserLanguageOverride('fr')).rejects.toThrow('LANGUAGE_LOCAL_SAVE_FAILED');
    expect(getCachedLanguage()?.code).toBe('fr');
});
it('last selection wins on disk and server after rapid changes', async () => {
    await resolveLanguage();
    update.mockClear();
    await Promise.all([setUserLanguageOverride('fr'), setUserLanguageOverride('nl'), setUserLanguageOverride('en')]);
    expect(getCachedLanguage()?.code).toBe('en');
    expect(await AsyncStorage.getItem('@stashai:language:v2:fixture-a:choice')).toBe('en');
    expect(update.mock.calls.at(-1)).toEqual(['fixture-a', { language: 'en' }]);
});
it('does not let a slow profile read overwrite a newer selection', async () => {
    await resolveLanguage();
    let finish!: (value: unknown) => void;
    (supabase.from as jest.Mock).mockImplementation(() => ({
        select: () => ({ eq: () => ({ maybeSingle: () => new Promise(resolve => { finish = resolve; }) }) }),
        update: () => ({ eq: async () => ({}) }),
    }));
    const resolving = resolveLanguage();
    while (!finish) await Promise.resolve();
    await setUserLanguageOverride('de');
    finish({ data: { language: 'nl' } });
    await resolving;
    expect(getCachedLanguage()?.code).toBe('de');
});
it('retains Arabic for an existing profile', async () => {
    profiles['fixture-a'] = 'ar';
    expect((await resolveLanguage()).code).toBe('ar');
    profiles['fixture-a'] = 'nl';
});
it('uses the device default on first guest launch without inheriting a signed-in choice', async () => {
    await resolveLanguage();
    await setUserLanguageOverride('fr');
    account = null;
    expect((await resolveLanguage()).code).toBe('en');
});

it('invalidates a previous sign-in session even for the same account and language', async () => {
    await resolveLanguage();
    const request = await captureLanguageRequest();
    setLanguageAccount('fixture-a', true);
    expect(() => assertLanguageRequestCurrent(request)).toThrow('Language or account changed');
    expect(getCachedLanguage()?.code).toBe('nl');
});


it('times out a stalled profile save, retains the local choice, and lets a retry complete', async () => {
    await resolveLanguage();
    jest.useFakeTimers();
    try {
        (supabase.from as jest.Mock).mockImplementation(() => ({ update: () => ({ eq: () => new Promise(() => {}) }) }));
        const saving = setUserLanguageOverride('nl');
        const failure = expect(saving).rejects.toThrow('LANGUAGE_PROFILE_SAVE_FAILED');
        await jest.advanceTimersByTimeAsync(10_001);
        await failure;
        expect(await AsyncStorage.getItem('@stashai:language:v2:fixture-a:pending')).toBe('nl');
        (supabase.from as jest.Mock).mockImplementation(() => ({ update: () => ({ eq: async () => ({}) }) }));
        await setUserLanguageOverride('fr');
        expect(getCachedLanguage()?.code).toBe('fr');
        expect(await AsyncStorage.getItem('@stashai:language:v2:fixture-a:pending')).toBeNull();
    } finally { jest.useRealTimers(); }
});


it('does not install context built before a same-account reauthentication', async () => {
    await resolveLanguage();
    let finish!: () => void;
    const install = jest.fn();
    const build = withLanguageRequest(() => new Promise<{ balance: number }>(resolve => {
        finish = () => resolve({ balance: 123.45 });
    })).then(install);
    const rejected = expect(build).rejects.toMatchObject({ name: 'AbortError' });
    await Promise.resolve();
    setLanguageAccount('fixture-a', true);
    finish();
    await rejected;
    expect(install).not.toHaveBeenCalled();
});

it('installs context built wholly within the current account and language', async () => {
    await resolveLanguage();
    await expect(withLanguageRequest(async request => ({ accountId: request.accountId, code: request.code, currency: 'GBP', balance: 123.45 })))
        .resolves.toEqual({ accountId: 'fixture-a', code: 'nl', currency: 'GBP', balance: 123.45 });
});
