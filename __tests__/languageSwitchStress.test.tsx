import * as translationStore from '../lib/i18n/translationStore';
import React from 'react';
import { act, render } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Text } from '../components/Text';
import { Pressable } from '../components/Pressable';
import { supabase } from '../lib/supabase';
import { captureLanguageRequest, assertLanguageRequestCurrent, onLanguageChange, withLanguageRequest, resolveLanguage, setLanguageAccount, setUserLanguageOverride } from '../lib/languageService';
import { getActiveTranslationLanguage, setActiveTranslationLanguage, translateUiString } from '../lib/i18n/translationStore';
import { invokeAuthedFunction } from '../lib/functionAuth';

jest.mock('../lib/supabase', () => ({ supabase: { auth: { getSession: jest.fn(), refreshSession: jest.fn() }, from: jest.fn(), functions: { invoke: jest.fn() } } }));
const account = { id: 'fixture-a' };
let pending: ((response: unknown) => void) | null;


beforeEach(async () => {
    await AsyncStorage.clear();
    setLanguageAccount(null);
    (supabase.auth.getSession as jest.Mock).mockImplementation(async () => ({ data: { session: { user: { id: account.id }, access_token: 'synthetic-token', expires_at: 9999999999 } } }));
    (supabase.from as jest.Mock).mockImplementation(() => ({
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { language: 'en' } }) }) }),
        update: () => ({ eq: async () => ({}) }),
    }));
    (supabase.functions.invoke as jest.Mock).mockImplementation(() => new Promise(resolve => { pending = resolve; }));
    await resolveLanguage();
});

it('runs 24 deterministic switch/navigation/background/account cycles with pending replies and context creation', async () => {
    const subscriptions = new Set<() => void>();
    const subscribe = translationStore.subscribeActiveLanguage;
    const subscriptionSpy = jest.spyOn(translationStore, 'subscribeActiveLanguage').mockImplementation(listener => {
        subscriptions.add(listener);
        const remove = subscribe(listener);
        return () => { subscriptions.delete(listener); remove(); };
    });
    const remove = onLanguageChange(language => setActiveTranslationLanguage(language.code));
    const financial = Object.freeze({ GBP: 123.45, EUR: 98.76, merchant: 'Save', name: 'Later' });
    const initial = JSON.stringify(financial);
    const accepted: { cycle: number; code: string; session: string }[] = [];
    const ui = render(<><Text>Goal deadline</Text><Text translate={false}>{financial.merchant}</Text><Pressable accessibilityLabel="Save" accessibilityHint="Cancel"><Text>Save</Text></Pressable></>);
    const mountedSubscriptions = subscriptions.size;
    expect(mountedSubscriptions).toBeGreaterThan(0);
    try {
        for (let cycle = 0; cycle < 24; cycle++) {
            const language = cycle % 2 ? 'en' : 'nl';
            await act(async () => { await setUserLanguageOverride(language); });
            expect(ui.queryByText(language === 'nl' ? 'Einddatum spaardoel' : 'Goal deadline')).toBeTruthy();
            expect(ui.queryAllByText('Save').length).toBeGreaterThan(0); // merchant is unchanged, even on dictionary collision
            expect(ui.getByLabelText(language === 'nl' ? 'Opslaan' : 'Save')).toBeTruthy();
            let finishContext!: () => void;
            const contextBuild = withLanguageRequest(request => new Promise(resolve => {
                finishContext = () => resolve({ request, balance: financial.GBP, currency: 'GBP' });
            }));
            const contextRejected = expect(contextBuild).rejects.toMatchObject({ name: 'AbortError' });
            const request = invokeAuthedFunction('gemini-proxy', { body: { action: cycle % 2 ? 'atlas_chat' : 'simulate', payload: { amount: financial.GBP, currency_code: 'GBP' } } });
            const rejection = expect(request).rejects.toMatchObject({ name: 'AbortError' });
            // Let the real auth/request boundary capture this session/language.
            await act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });
            const last = (supabase.functions.invoke as jest.Mock).mock.calls.at(-1)![1].body;
            expect(last.payload).toMatchObject({ language, amount: 123.45, currency_code: 'GBP' });
            await act(async () => {
                if (cycle % 3 === 0) {
                    account.id = account.id === 'fixture-a' ? 'fixture-b' : 'fixture-a';
                    setLanguageAccount(account.id); // synchronous auth invalidation before pending reads resolve
                    await resolveLanguage();
                } else {
                    await setUserLanguageOverride(language === 'nl' ? 'en' : 'nl');
                }
            });
            finishContext();
            await contextRejected;
            pending!({ data: { result: 'late response' }, error: null });
            await rejection;
            // Simulated navigation away/back and foreground re-resolution: same choice must settle.
            ui.rerender(<></>); // navigation/background unmount, then mounted copy settles on return
            expect(subscriptions.size).toBe(0);
            ui.rerender(<><Text>Goal deadline</Text><Text translate={false}>{financial.merchant}</Text><Pressable accessibilityLabel="Save" accessibilityHint="Cancel"><Text>Save</Text></Pressable></>);
            expect(subscriptions.size).toBe(mountedSubscriptions);
            const settled = await resolveLanguage();
            expect(getActiveTranslationLanguage()).toBe(settled.code);
            expect(ui.queryByText(translateUiString('Goal deadline'))).toBeTruthy();
            const valid = await captureLanguageRequest();
            assertLanguageRequestCurrent(valid);
            const expectedReply = { code: valid.code, session: valid.accountId, text: `fixture-${cycle}` };
            (supabase.functions.invoke as jest.Mock).mockResolvedValueOnce({ data: { result: expectedReply }, error: null });
            const acceptedReply = await invokeAuthedFunction('gemini-proxy', { body: { action: 'atlas_chat', payload: {} } });
            expect(acceptedReply.data.result).toEqual(expectedReply);
            assertLanguageRequestCurrent(valid);
            accepted.push({ cycle, code: valid.code, session: valid.accountId! });
            expect(JSON.stringify(financial)).toBe(initial);
        }
        expect(accepted).toHaveLength(24);
        expect(supabase.functions.invoke).toHaveBeenCalledTimes(48);
    } finally {
        ui.unmount(); remove();
        expect(subscriptions.size).toBe(0);
        subscriptionSpy.mockRestore();
        setActiveTranslationLanguage('en');
    }
});
