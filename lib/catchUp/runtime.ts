// lib/catchUp/runtime.ts
//
// The real dependencies (supabase client, session, clock, AsyncStorage). Kept in
// its own file so the logic modules stay free of the supabase import and jest can
// drive them with stand-ins.

import { supabase } from '../supabase';
import type { CatchUpDeps } from './controller';

export const runtimeDeps: CatchUpDeps = {
    client: supabase,
    // getSession reads the stored session: identity without a network call
    // (auth.getUser() returns user:null on any fetch failure).
    getSessionUserId: async () => {
        try {
            const { data } = await supabase.auth.getSession();
            return data.session?.user?.id ?? null;
        } catch {
            return null;
        }
    },
    now: () => new Date(),
};
