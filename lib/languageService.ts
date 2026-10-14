import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Localization from 'expo-localization';
import { DEFAULT_LANGUAGE, isSupportedLanguage, type LanguageCode } from '../constants/i18n/languages';
import { supabase } from './supabase';
import { setActiveTranslationLanguage } from './i18n/translationStore';

export type LanguageSource = 'user_override' | 'server_profile' | 'local_cache' | 'device_locale' | 'default';
export interface ResolvedLanguage { code: LanguageCode; source: LanguageSource }
export interface LanguageRequest { code: LanguageCode; accountId: string | null; revision: number }

const KEY = '@stashai:language:v2:';
let accountId: string | null | undefined;
let revision = 0;
let resolution = 0;
let cachedLanguage: ResolvedLanguage | null = null;
const listeners = new Set<(language: ResolvedLanguage) => void>();
// Serialize writes: rapid choices must leave the LAST choice on disk/server.
let writes: Promise<unknown> = Promise.resolve();

export function normalizeLanguageCode(code: unknown): LanguageCode | null {
    if (typeof code !== 'string') return null;
    const primary = code.trim().toLowerCase().split(/[-_]/)[0];
    return isSupportedLanguage(primary) ? primary : null;
}
function deviceLanguage(): ResolvedLanguage {
    try {
        for (const locale of Localization.getLocales()) {
            const code = normalizeLanguageCode(locale.languageCode ?? locale.languageTag);
            if (code) return { code, source: 'device_locale' };
        }
    } catch { /* device API unavailable */ }
    return { code: DEFAULT_LANGUAGE, source: 'default' };
}
function publish(language: ResolvedLanguage, force = false): void {
    const changed = cachedLanguage?.code !== language.code;
    if (changed) revision++;
    if (!changed && !force) { cachedLanguage = language; return; }
    cachedLanguage = language;
    setActiveTranslationLanguage(language.code);
    listeners.forEach(cb => { try { cb(language); } catch { /* isolated listener */ } });
}
/** Call synchronously from auth events; never await a Supabase call in the callback. */
export function setLanguageAccount(next: string | null, newSession = false): void {
    if (next === accountId) {
        if (newSession) {
            revision++;
            resolution++;
            publish(cachedLanguage ?? deviceLanguage(), true);
        }
        return;
    }
    accountId = next;
    revision++;
    resolution++;
    publish(deviceLanguage(), true);
}
function storageKey(id: string | null, kind: 'choice' | 'profile' | 'pending'): string {
    return `${KEY}${id ?? 'guest'}:${kind}`;
}
async function readCode(key: string): Promise<LanguageCode | null> {
    try { return normalizeLanguageCode(await AsyncStorage.getItem(key)); } catch { return null; }
}
// Bound network work so a stalled profile cannot keep onboarding/settings waiting.
const LANGUAGE_NETWORK_TIMEOUT_MS = 10_000;
async function boundedNetwork<T>(request: PromiseLike<T> & { abortSignal?: (signal: AbortSignal) => PromiseLike<T> }): Promise<T> {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        const work = request.abortSignal ? request.abortSignal(controller.signal) : request;
        return await Promise.race([
            Promise.resolve(work),
            new Promise<never>((_, reject) => {
                timer = setTimeout(() => {
                    controller.abort();
                    reject(new Error('LANGUAGE_NETWORK_TIMEOUT'));
                }, LANGUAGE_NETWORK_TIMEOUT_MS);
            }),
        ]);
    } finally { clearTimeout(timer); }
}
async function sessionAccount(): Promise<string | null> {
    const { data: { session } } = await boundedNetwork(supabase.auth.getSession());
    return session?.user?.id ?? null;
}
function enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const result = writes.then(operation);
    writes = result.catch(() => {});
    return result;
}
async function syncChoice(id: string, code: LanguageCode): Promise<void> {
    try {
        const { error } = await boundedNetwork(supabase.from('profiles').update({ language: code }).eq('id', id));
        if (error) throw error;
    } catch { throw new Error('LANGUAGE_PROFILE_SAVE_FAILED'); }
    await AsyncStorage.removeItem(storageKey(id, 'pending'));
}

/** Explicit account choice → saved profile → account cache → device → English.
 * The legacy device-wide override has no provable owner and is never imported.
 */
export async function resolveLanguage(): Promise<ResolvedLanguage> {
    const ticket = ++resolution;
    let id: string | null;
    try { id = await sessionAccount(); } catch { return cachedLanguage ?? deviceLanguage(); }
    if (ticket !== resolution) return cachedLanguage ?? deviceLanguage();
    setLanguageAccount(id);
    const activeTicket = ++resolution;
    const isCurrent = () => activeTicket === resolution && id === accountId;
    const choice = await readCode(storageKey(id, 'choice'));
    if (!isCurrent()) return cachedLanguage ?? deviceLanguage();
    if (choice) {
        publish({ code: choice, source: 'user_override' });
        // Reconnect/auth refresh retries an offline profile save. No cross-account writes.
        if (id) void enqueue(async () => {
            if (id !== accountId || cachedLanguage?.code !== choice) return;
            if (await readCode(storageKey(id, 'pending')) === choice) await syncChoice(id, choice);
        }).catch(() => {});
        return cachedLanguage!;
    }
    let profile: LanguageCode | null = null;
    if (id) {
        try {
            const { data, error } = await boundedNetwork(supabase.from('profiles').select('language').eq('id', id).maybeSingle());
            if (!error) profile = normalizeLanguageCode(data?.language);
        } catch { /* offline: use this account's profile cache */ }
    }
    if (!isCurrent()) return cachedLanguage ?? deviceLanguage();
    const cached = profile ? null : await readCode(storageKey(id, 'profile'));
    if (!isCurrent()) return cachedLanguage ?? deviceLanguage();
    const result: ResolvedLanguage = profile ? { code: profile, source: 'server_profile' }
        : cached ? { code: cached, source: 'local_cache' } : deviceLanguage();
    publish(result);
    if (profile) void enqueue(() => AsyncStorage.setItem(storageKey(id, 'profile'), profile!)).catch(() => {});
    return result;
}

/** Optimistic display; rejects if persistence fails so callers can explain recovery. */
export async function setUserLanguageOverride(code: LanguageCode | null): Promise<void> {
    if (accountId === undefined) await resolveLanguage();
    if (code !== null && !isSupportedLanguage(code)) throw new Error('INVALID_LANGUAGE');
    const id = accountId ?? null;
    resolution++; // invalidate pending profile reads even when code did not change
    revision++;
    if (code) publish({ code, source: 'user_override' }, true);
    await enqueue(async () => {
        if (code) {
            try {
                await AsyncStorage.setItem(storageKey(id, 'choice'), code);
                if (id) await AsyncStorage.setItem(storageKey(id, 'pending'), code);
            }
            catch { throw new Error('LANGUAGE_LOCAL_SAVE_FAILED'); }
            if (id) await syncChoice(id, code);
        } else {
            await AsyncStorage.removeItem(storageKey(id, 'choice'));
        }
    });
    if (!code && id === accountId) await resolveLanguage();
}
export function getCachedLanguage(): ResolvedLanguage | null { return cachedLanguage; }
export function onLanguageChange(cb: (language: ResolvedLanguage) => void): () => void {
    listeners.add(cb);
    return () => { listeners.delete(cb); };
}
export async function captureLanguageRequest(): Promise<LanguageRequest> {
    if (accountId === undefined || !cachedLanguage) await resolveLanguage();
    return { code: cachedLanguage?.code ?? DEFAULT_LANGUAGE, accountId: accountId ?? null, revision };
}
export function assertLanguageRequestCurrent(request: LanguageRequest): void {
    if (request.revision !== revision || request.accountId !== (accountId ?? null)) {
        const error = new Error('Language or account changed');
        error.name = 'AbortError';
        throw error;
    }
}

export function getLanguageAccount(): string | null { return accountId ?? null; }

/** Protect asynchronous context construction before any result is installed on a screen. */
export async function withLanguageRequest<T>(work: (request: LanguageRequest) => Promise<T>): Promise<T> {
    const request = await captureLanguageRequest();
    const result = await work(request);
    assertLanguageRequestCurrent(request);
    return result;
}
