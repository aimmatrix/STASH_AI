// lib/checkinPrompt.ts
//
// Tiny dependency-free "please open the payday check-in sheet" signal.
//
// Mirrors the present/subscribe idiom in lib/goalInviteStore.ts (plain
// DeviceEventEmitter channel, no external store library — this repo has no
// zustand dependency). BiometricVault owns the actual sheet + pending-checkin
// state; anything else (the dashboard chip today, possibly other surfaces
// later) just asks it to re-check and present via requestCheckinSheet().
// The listener side re-fetches getPendingHourlyCheckin() itself rather than
// trusting whatever the caller last saw, so a stale dashboard snapshot can
// never force-open a sheet with nothing pending.

import { DeviceEventEmitter } from 'react-native';

const CHECKIN_PRESENT_EVENT = 'checkinPrompt:present';
const CHECKIN_RESOLVED_EVENT = 'checkinPrompt:resolved';

/** Ask the root-mounted check-in sheet host to re-check and present. */
export function requestCheckinSheet(): void {
    DeviceEventEmitter.emit(CHECKIN_PRESENT_EVENT);
}

/** Subscribe to present requests. Returns an unsubscribe function. */
export function onRequestCheckinSheet(listener: () => void): () => void {
    const sub = DeviceEventEmitter.addListener(CHECKIN_PRESENT_EVENT, listener);
    return () => sub.remove();
}

/** Fired by the sheet host whenever the check-in sheet closes, for ANY reason
 *  (success, skip, or plain dismiss) — surfaces (like the dashboard chip) that
 *  cached "is a check-in pending?" should re-check now rather than poll. */
export function notifyCheckinResolved(): void {
    DeviceEventEmitter.emit(CHECKIN_RESOLVED_EVENT);
}

/** Subscribe to resolution notifications. Returns an unsubscribe function. */
export function onCheckinResolved(listener: () => void): () => void {
    const sub = DeviceEventEmitter.addListener(CHECKIN_RESOLVED_EVENT, listener);
    return () => sub.remove();
}
