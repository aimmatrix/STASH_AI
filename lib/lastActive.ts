import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { supabase } from './supabase';
import { currentAppVersion } from './whatsNew';

// "User opened the app" ping. Writes profiles.last_active_at so the server-side
// lifecycle win-back cron (lifecycle-push edge fn) can tell who has gone quiet
// and send the 2d/7d/21d "don't give up on your budget" nudges.
//
// It also records WHICH BUILD the user is running (profiles.app_version /
// .platform). runtimeVersion policy is `appVersion`, so a user on an older
// version receives no OTA update at all — they are frozen until they update
// from the store. Recording the version is what makes that cohort visible;
// the in-app update banner (lib/appUpdate.ts) is what reaches them.
//
// Design constraints:
//   • CHEAP — throttled to once / 6h per user via AsyncStorage, so a normal day
//     is ~1-4 writes, never one per foreground. The throttle is bypassed when
//     the app version has changed, so an update is recorded on the first open
//     rather than up to six hours later.
//   • INVISIBLE — best-effort, never awaited on a UI path, all errors swallowed.
//   • PUSH-ONLY surface — no-op on web (no push notifications there).
// The columns carry dedicated GRANTs (last_active_at: migration 20260622000000;
// app_version/platform: migration 20260915140000) because profiles uses
// column-level grants. The entitlement guard trigger touches none of them.

const THROTTLE_MS = 6 * 60 * 60 * 1000; // 6h
const lastWriteKey = (userId: string) => `@stashai:last_active_write:${userId}`;
const lastVersionKey = (userId: string) => `@stashai:last_active_version:${userId}`;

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
        const versionKey = lastVersionKey(userId);
        const [lastRaw, recordedVersion] = await Promise.all([
            AsyncStorage.getItem(key).catch(() => null),
            AsyncStorage.getItem(versionKey).catch(() => null),
        ]);
        const last = lastRaw ? Number(lastRaw) : 0;
        const now = Date.now();
        const version = currentAppVersion();
        // A fresh install or a just-installed update is worth a write immediately:
        // it is the only signal that tells us this user is no longer stranded.
        const versionChanged = !!version && recordedVersion !== version;
        if (!versionChanged && last && Number.isFinite(last) && now - last < THROTTLE_MS) {
            return; // wrote recently — skip the round-trip
        }

        const stampedAt = new Date(now).toISOString();
        const { error } = await supabase
            .from('profiles')
            .update({
                last_active_at: stampedAt,
                ...(version ? { app_version: version } : {}),
                platform: Platform.OS,
            })
            .eq('id', userId);

        if (!error) {
            await AsyncStorage.setItem(key, String(now)).catch(() => {});
            if (version) await AsyncStorage.setItem(versionKey, version).catch(() => {});
            return;
        }

        // Fallback for the window before migration 20260915140000 is applied:
        // app_version/platform do not exist yet, so the combined write fails as
        // a whole and would silently stop last_active_at from advancing —
        // blinding the lifecycle cohort. Retry with the column we know exists.
        // Safe to delete once that migration is live everywhere.
        const { error: fallbackError } = await supabase
            .from('profiles')
            .update({ last_active_at: stampedAt })
            .eq('id', userId);
        if (!fallbackError) {
            await AsyncStorage.setItem(key, String(now)).catch(() => {});
            // Deliberately do NOT stamp the version: it was never recorded, so
            // the next open should try the full write again.
        }
    } catch {
        // Best-effort: activity tracking must never disrupt the app.
    } finally {
        inFlight = false;
    }
}
