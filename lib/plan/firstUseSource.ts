/**
 * lib/plan/firstUseSource.ts
 *
 * "How did you hear about Stash?": nobody knows where installs come from, because the
 * install attribution (lib/installAttributionCapture.ts) only sees a link or a code, never
 * "a friend" or "TikTok" said out loud, and iOS never sees an App Store campaign link.
 *
 * Asked in two places, at most once each way:
 *   1. The account step (components/onboarding/plan/screens/SavePlanScreen.tsx): one optional
 *      chip row under the sign-in choices, with "Prefer not to say". Nothing is sent on the tap
 *      itself (the choice can still change); recordAccountStepSource() runs when a sign-up button
 *      is pressed. No account id exists yet, so it is stored per DEVICE
 *      (`acquisition_source_v1:device`), first answer wins.
 *   2. Fallback, the first-use card's done state (after the first saved expense or scan), for an
 *      account that did not answer at the account step: asked ONCE per account on this device
 *      (`acquisition_source_v1:<userId>`), answer or Skip. readAcquisitionAsked() also reads the
 *      device record, so someone who answered at sign-up is never asked again.
 *
 * An answer sends `acquisition_source_answered { source, placement }` (a closed word, never free
 * text) and the person property `self_reported_source`, and becomes an install attribution touch
 * (method 'self_reported', confidence 'low': lib/installAttribution.ts touchFromSelfReport). That
 * touch fills `acquisition_source` and profiles.acquisition_* ONLY when nothing stronger is known:
 * a link, a Play campaign or a redeemed code always wins, and the method says it was self-reported.
 * "Prefer not to say" is sent as an answer (the response-rate denominator) but sets nothing. A
 * first-use Skip is remembered and not sent.
 *
 * Best-effort like every AsyncStorage store here: an unreadable record reads as "not asked" and a
 * failed write sends nothing (asked again next time, so one answer is never counted twice).
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { setPersonProps, track } from '../analytics';
import { ACQUISITION_SOURCES, type AcquisitionPlacement, type AcquisitionSource } from '../analyticsCatalogue';

export type { AcquisitionSource };

const key = (userId: string) => `acquisition_source_v1:${userId}`;
/** The account-step answer, kept per device (there is no account id when it is given). */
export const DEVICE_SOURCE_KEY = 'acquisition_source_v1:device';

/**
 * The channel chips, in display order (both placements). English labels, translated where they
 * are drawn by translateUiString; brand names (TikTok, Instagram, YouTube, Reddit, X) render as
 * they are in every language. 'ai_assistant' stays a valid answer (earlier builds offered it) but
 * is no longer drawn.
 */
export const ACQUISITION_OPTIONS: readonly { source: AcquisitionSource; label: string; brand?: true }[] = [
    { source: 'tiktok', label: 'TikTok', brand: true },
    { source: 'instagram', label: 'Instagram', brand: true },
    { source: 'youtube', label: 'YouTube', brand: true },
    { source: 'reddit', label: 'Reddit', brand: true },
    { source: 'x', label: 'X', brand: true },
    { source: 'friend', label: 'A friend' },
    { source: 'creator_code', label: 'Creator code' },
    { source: 'app_store', label: 'App Store search' },
    { source: 'other', label: 'Other' },
];

/** The account step's extra chip (the first-use card has Skip instead). */
export const PREFER_NOT_TO_SAY_OPTION: { source: AcquisitionSource; label: string } = {
    source: 'prefer_not_to_say',
    label: 'Prefer not to say',
};

export type AcquisitionAsked = 'answered' | 'skipped';

function parseOutcome(raw: string | null): AcquisitionAsked | null {
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { outcome?: unknown } | null;
    return parsed?.outcome === 'answered' || parsed?.outcome === 'skipped' ? parsed.outcome : null;
}

/**
 * The stored outcome, or null when the question has not been asked (or the record is unreadable).
 * An account-step answer on this device counts for every account on it.
 */
export async function readAcquisitionAsked(userId: string): Promise<AcquisitionAsked | null> {
    if (!userId) return null;
    try {
        return parseOutcome(await AsyncStorage.getItem(key(userId))) ?? (await readDeviceAsked());
    } catch {
        return null;
    }
}

/** The account-step outcome on this device, or null. */
export async function readDeviceAsked(): Promise<AcquisitionAsked | null> {
    try {
        return parseOutcome(await AsyncStorage.getItem(DEVICE_SOURCE_KEY));
    } catch {
        return null;
    }
}

function isSource(source: unknown): source is AcquisitionSource {
    return typeof source === 'string' && (ACQUISITION_SOURCES as readonly string[]).includes(source);
}

/** Sends the answer: the event, the person property and the attribution touch. Never throws. */
function send(source: AcquisitionSource, placement: AcquisitionPlacement): void {
    try { track('acquisition_source_answered', { source, placement }); } catch { /* best-effort */ }
    if (source === 'prefer_not_to_say') return;
    try { setPersonProps({ self_reported_source: source }); } catch { /* best-effort */ }
    try {
        // Loaded here, not at import: it pulls in lib/supabase, and Home's first-use card imports this file.
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { recordSelfReportTouch } = require('../installAttributionCapture') as typeof import('../installAttributionCapture');
        void recordSelfReportTouch(source).catch(() => undefined);
    } catch { /* best-effort */ }
}

/** Two taps in the same tick must not both record: the first one claims the account synchronously. */
const inFlight = new Set<string>();

async function store(userId: string, outcome: AcquisitionAsked, source: AcquisitionSource | null): Promise<boolean> {
    if (!userId || inFlight.has(userId)) return false;
    inFlight.add(userId);
    try {
        if (await readAcquisitionAsked(userId)) return false;
        try {
            await AsyncStorage.setItem(key(userId), JSON.stringify({ outcome, ...(source ? { source } : {}), at: new Date().toISOString() }));
        } catch {
            return false;
        }
        return true;
    } finally {
        inFlight.delete(userId);
    }
}

/**
 * Record the first-use card's answer, once. Resolves true when THIS call recorded it (stored, then
 * sent); false when the account already answered or skipped (here or at the account step), the
 * value is not one of the chips, or the store failed (nothing is sent then).
 */
export async function recordAcquisitionSource(userId: string, source: AcquisitionSource): Promise<boolean> {
    if (!isSource(source)) return false;
    if (!(await store(userId, 'answered', source))) return false;
    send(source, 'first_use');
    return true;
}

/** "Skip": remembered so the row never comes back, and not sent anywhere. */
export async function skipAcquisitionSource(userId: string): Promise<boolean> {
    return store(userId, 'skipped', null);
}

let deviceInFlight = false;

/**
 * The account step's chip, recorded when a sign-up button is pressed (Apple, Google or Create
 * account). Once per device: a second sign-up attempt (a cancelled Apple sheet, then email) sends
 * nothing more. "Prefer not to say" is stored as skipped and sent as an answer. Resolves true when
 * THIS call recorded it.
 */
export async function recordAccountStepSource(source: AcquisitionSource | null | undefined): Promise<boolean> {
    if (!isSource(source) || deviceInFlight) return false;
    deviceInFlight = true;
    try {
        if (await readDeviceAsked()) return false;
        const outcome: AcquisitionAsked = source === 'prefer_not_to_say' ? 'skipped' : 'answered';
        try {
            await AsyncStorage.setItem(DEVICE_SOURCE_KEY, JSON.stringify({ outcome, source, at: new Date().toISOString() }));
        } catch {
            return false;
        }
        send(source, 'account_step');
        return true;
    } finally {
        deviceInFlight = false;
    }
}
