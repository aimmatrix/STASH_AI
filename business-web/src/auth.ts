import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { LocalRepository } from './data/localRepository';
import { SupabaseRepository } from './data/supabaseRepository';
import type { BusinessRepository, Session } from './data/types';

/**
 * Sign-in behind one interface with two adapters:
 * - supabase: real accounts on a local stack or a new non-production project;
 * - browser: local mode when no Supabase is configured. Accounts and figures
 *   stay in this browser; passwords are only hashed locally. Not real security.
 */
export interface AuthAdapter {
    readonly mode: 'supabase' | 'browser';
    getSession(): Promise<Session | null>;
    onChange(cb: (s: Session | null, event?: string) => void): () => void;
    signIn(email: string, password: string): Promise<void>;
    signUp(email: string, password: string): Promise<void>;
    sendReset(email: string): Promise<void>;
    setNewPassword(password: string): Promise<void>;
    signOut(session: Session): Promise<void>;
    repoFor(session: Session): BusinessRepository;
}

/** A user-facing message for an auth failure: one thing to fix. */
export class AuthError extends Error {}

const PRODUCTION_SUPABASE_REF = 'inilmwnucqhxdnznlidt';

/** Forget this user's unsaved drafts on this device when they sign out (plan §8: shared devices). */
function clearDrafts(userId: string) {
    try {
        for (let i = localStorage.length - 1; i >= 0; i--) {
            const k = localStorage.key(i);
            if (k?.startsWith(`stash-business:draft:${userId}:`)) localStorage.removeItem(k);
        }
    } catch {
        // ignore
    }
}

function supabaseAdapter(url: string, key: string): AuthAdapter {
    const db: SupabaseClient = createClient(url, key, { auth: { persistSession: true, detectSessionInUrl: true } });
    const toSession = (s: { user: { id: string; email?: string } } | null): Session | null => (s ? { userId: s.user.id, email: s.user.email ?? '' } : null);
    const friendly = (message: string): string => {
        if (/invalid login credentials/i.test(message)) return "That email and password don't match. Check them, or reset your password.";
        if (/already registered|already been registered/i.test(message)) return 'An account with that email already exists. Sign in instead.';
        if (/password should be/i.test(message)) return 'Use a password of at least 6 characters.';
        if (/fetch|network/i.test(message)) return "Can't reach Stash. Check your connection and try again.";
        return message;
    };
    return {
        mode: 'supabase',
        async getSession() {
            const { data } = await db.auth.getSession();
            return toSession(data.session);
        },
        onChange(cb) {
            const { data } = db.auth.onAuthStateChange((event, s) => cb(toSession(s), event));
            return () => data.subscription.unsubscribe();
        },
        async signIn(email, password) {
            const { error } = await db.auth.signInWithPassword({ email, password });
            if (error) throw new AuthError(friendly(error.message));
        },
        async signUp(email, password) {
            const { data, error } = await db.auth.signUp({ email, password });
            if (error) throw new AuthError(friendly(error.message));
            if (!data.session) throw new AuthError('Check your email to confirm your account, then sign in.');
        },
        async sendReset(email) {
            const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/reset-password` });
            if (error) throw new AuthError(friendly(error.message));
        },
        async setNewPassword(password) {
            const { error } = await db.auth.updateUser({ password });
            if (error) throw new AuthError(friendly(error.message));
        },
        async signOut(session) {
            clearDrafts(session.userId);
            await db.auth.signOut();
        },
        repoFor() {
            return new SupabaseRepository(db);
        },
    };
}

interface LocalAccount {
    userId: string;
    salt: string;
    hash: string;
}
const ACCOUNTS = 'stash-business:accounts';
const SESSION = 'stash-business:session';

async function sha256(text: string): Promise<string> {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function browserAdapter(): AuthAdapter {
    const listeners = new Set<(s: Session | null) => void>();
    const accounts = (): Record<string, LocalAccount> => {
        try {
            return JSON.parse(localStorage.getItem(ACCOUNTS) ?? '{}');
        } catch {
            return {};
        }
    };
    const current = (): Session | null => {
        try {
            return JSON.parse(localStorage.getItem(SESSION) ?? 'null');
        } catch {
            return null;
        }
    };
    const set = (s: Session | null) => {
        try {
            if (s) localStorage.setItem(SESSION, JSON.stringify(s));
            else localStorage.removeItem(SESSION);
        } catch {
            // ignore
        }
        listeners.forEach((l) => l(s));
    };
    const norm = (email: string) => email.trim().toLowerCase();
    return {
        mode: 'browser',
        async getSession() {
            return current();
        },
        onChange(cb) {
            listeners.add(cb);
            return () => listeners.delete(cb);
        },
        async signIn(email, password) {
            const acct = accounts()[norm(email)];
            if (!acct || (await sha256(acct.salt + password)) !== acct.hash) throw new AuthError("That email and password don't match. Check them, or create an account.");
            set({ userId: acct.userId, email: norm(email) });
        },
        async signUp(email, password) {
            const all = accounts();
            if (all[norm(email)]) throw new AuthError('An account with that email already exists in this browser. Sign in instead.');
            if (password.length < 6) throw new AuthError('Use a password of at least 6 characters.');
            const salt = crypto.randomUUID();
            const acct = { userId: crypto.randomUUID(), salt, hash: await sha256(salt + password) };
            localStorage.setItem(ACCOUNTS, JSON.stringify({ ...all, [norm(email)]: acct }));
            set({ userId: acct.userId, email: norm(email) });
        },
        async sendReset() {
            throw new AuthError("Local mode can't send emails. Create a new account in this browser instead.");
        },
        async setNewPassword() {
            throw new AuthError("Local mode can't reset passwords.");
        },
        async signOut(session) {
            clearDrafts(session.userId);
            set(null);
        },
        repoFor(session) {
            return new LocalRepository(session.userId);
        },
    };
}

export function createAuth(): AuthAdapter {
    const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
    const key = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();
    if (url && key) {
        if (url.includes(PRODUCTION_SUPABASE_REF)) throw new Error('Stash for Business must not use the personal-app production project.');
        return supabaseAdapter(url, key);
    }
    return browserAdapter();
}
