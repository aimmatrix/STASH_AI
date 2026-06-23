import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { supabase } from './supabase';

// "User opened the app" ping. Writes profiles.last_active_at so the server-side
// lifecycle win-back cron (lifecycle-push edge fn) can tell who has gone quiet
// and send the 2d/7d/21d "don't give up on your budget" nudges.
//
// Design constraints:
//   • CHEAP — throttled to once / 6h per user via AsyncStorage, so a normal day
//     is ~1-4 writes, never one per foreground.
//   • INVISIBLE — best-effort, never awaited on a UI path, all errors swallowed.
//   • PUSH-ONLY surface — no-op on web (no push notifications there).
// The column carries a dedicated GRANT UPDATE (last_active_at) (see migration
// 20260622000000); the entitlement guard trigger does not touch this column.

const THROTTLE_MS = 6 * 60 * 60 * 1000; // 6h
const lastWriteKey = (userId: string) => `@stashai:last_active_write:${userId}`;

// Module-level latch so a cold-launch call and an AppState "active" call that
// land together don't both write.
let inFlight = false;

export async function touchLastActive(userId: string | null | undefined): Promise<void> {
    if (!userId) return;
    if (Platform.OS === 'web') return;
    if (inFlight) return;
    inFlight = true;
    try {
        const key = lastWriteKey(userId);
        const lastRaw = await AsyncStorage.getItem(key).catch(() => null);
        const last = lastRaw ? Number(lastRaw) : 0;
        const now = Date.now();
        if (last && Number.isFinite(last) && now - last < THROTTLE_MS) {
            return; // wrote recently — skip the round-trip
        }
        const { error } = await supabase
            .from('profiles')
            .update({ last_active_at: new Date(now).toISOString() })
            .eq('id', userId);
        if (!error) {
            await AsyncStorage.setItem(key, String(now)).catch(() => {});
        }
    } catch {
        // Best-effort: activity tracking must never disrupt the app.
    } finally {
        inFlight = false;
    }
}
