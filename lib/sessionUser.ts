// lib/sessionUser.ts
//
// Who is signed in, from the locally stored session. `supabase.auth.getUser()`
// is a NETWORK call that resolves `user: null` on any fetch failure, so using it
// as an identity check made offline or weak-signal screens look signed out:
// Bills and goal contributions rendered empty and saving to a goal said
// "Please sign in again". Requests still carry the JWT and RLS still checks it;
// this only answers "whose data should this screen load".
import type { User } from '@supabase/supabase-js';
import { supabase } from './supabase';

export async function getSessionUser(): Promise<User | null> {
    const { data } = await supabase.auth.getSession();
    return data.session?.user ?? null;
}
