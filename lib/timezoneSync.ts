// lib/timezoneSync.ts
//
// Writes the device's IANA timezone to profiles.timezone on app start.
//
// WHY: the client computes day boundaries in the user's local calendar (see
// lib/runway.ts, lib/challenges.ts), but the server used to compute them in UTC
// because it had no idea where the user was. That gap made a runway push or a
// challenge verdict roll over up to a day early or late for anyone far from UTC,
// and is why notify-runway-daily and challenge-daily-eval ship unscheduled.
//
// Silent by design. There is no setting for this: the device already knows the
// answer, and a "what timezone are you in?" question is a worse answer than
// reading it. Nothing user-visible depends on the write succeeding — a failure
// (offline, missing column, revoked grant) just leaves the server on UTC, which
// is what it did before.

import { supabase } from './supabase';

/** The device's IANA zone name, or null when the runtime cannot say. */
export function getDeviceTimezone(): string | null {
    try {
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
        // Length guard mirrors the CHECK in 20260728170000_profile_timezone.sql,
        // so a bizarre runtime value fails here rather than as a 23514 on write.
        if (typeof tz !== 'string' || !tz.trim() || tz.length >= 64) return null;
        return tz.trim();
    } catch {
        return null;
    }
}

/**
 * Sync `profiles.timezone` for `userId` if the device disagrees with what is
 * stored. Best effort and never throws — callers can fire and forget.
 *
 * Returns the value now believed to be stored, or null if nothing was written.
 */
export async function syncProfileTimezone(userId: string): Promise<string | null> {
    const tz = getDeviceTimezone();
    if (!userId || !tz) return null;

    try {
        const { data, error } = await supabase
            .from('profiles')
            .select('timezone')
            .eq('id', userId)
            .single();
        // Includes the pre-migration case (column missing → 42703): leave the
        // server on UTC rather than retrying a write that cannot land.
        if (error) return null;
        if (data?.timezone === tz) return tz;

        const { error: updateError } = await supabase
            .from('profiles')
            .update({ timezone: tz })
            .eq('id', userId);
        if (updateError) {
            console.warn('[timezoneSync] update failed:', updateError.message);
            return null;
        }
        return tz;
    } catch {
        return null;
    }
}
