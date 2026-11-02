/**
 * Reads where this install came from, keeps ONE record of it on the device,
 * and sends it to PostHog (an `attribution_recorded` event + person
 * properties) and, once there is a real account, to profiles.acquisition_*
 * through record_acquisition(). The rules (what counts, what beats what, what
 * may leave the device) are in lib/installAttribution.ts; read its header for
 * what iOS can and cannot tell us.
 *
 * Sources, all best effort, none may throw into a caller:
 *   - Android Play Install Referrer (initInstallAttribution, once per install)
 *   - a deep link's utm (app/_layout.tsx)
 *   - a redeemed creator / referral code, an opened web money-check hand-off
 *   - the person's own "How did you hear about Stash?" answer (lib/plan/firstUseSource.ts),
 *     the weakest evidence: it only fills a record that has nothing better
 *
 * OTA-able: everything here is JS. The Play referrer is read through
 * expo-application, a native module already linked into the shipped binaries
 * (lib/gemini_v2.ts and lib/notificationSounds.ts require it the same way). If a
 * binary lacks it the read fails quietly and the record stays 'unknown'.
 *
 * Writes are serialised: two touches arriving together (a cold-start deep link
 * and a code redemption) must not overwrite each other.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { Analytics, setPersonProps } from './analytics';
import {
    captureLagDays,
    mergeTouch,
    parseStoredAttribution,
    touchFromCode,
    touchFromDeepLink,
    touchFromInstallReferrer,
    touchFromSelfReport,
    UNKNOWN_TOUCH,
    withinAcquisitionWindow,
    type AttributionTouch,
    type StoredAttribution,
} from './installAttribution';
import { supabase } from './supabase';

export const ATTRIBUTION_STORAGE_KEY = 'attribution:v1';
/** The Play referrer has been read (even if empty) for this install. */
export const REFERRER_READ_KEY = 'attribution:referrer_read_v1';
/** `<user id>|<method>|<confidence>|<source>|<medium>|<campaign>` last accepted by record_acquisition(). */
export const ATTRIBUTION_SYNCED_KEY = 'attribution:synced_v1';

const REFERRER_TIMEOUT_MS = 5000;

let queue: Promise<unknown> = Promise.resolve();

/** Run `job` after every earlier job, whatever happened to them. Never rejects. */
function serialise<T>(job: () => Promise<T>): Promise<T | undefined> {
    const run = queue.then(job, job).catch(() => undefined) as Promise<T | undefined>;
    queue = run;
    return run;
}

type ApplicationModule = {
    getInstallReferrerAsync?: () => Promise<string>;
    getInstallationTimeAsync?: () => Promise<Date>;
};

function loadApplication(): ApplicationModule | null {
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        return require('expo-application') as ApplicationModule;
    } catch {
        return null;
    }
}

let installedAtCache: Date | null | undefined;

/** When this app was installed, or null when the binary cannot say. */
async function readInstalledAt(): Promise<Date | null> {
    if (installedAtCache !== undefined) return installedAtCache;
    try {
        const at = await loadApplication()?.getInstallationTimeAsync?.();
        installedAtCache = at instanceof Date && !Number.isNaN(at.getTime()) ? at : null;
    } catch {
        installedAtCache = null;
    }
    return installedAtCache;
}

async function readStored(): Promise<StoredAttribution | null> {
    try {
        return parseStoredAttribution(await AsyncStorage.getItem(ATTRIBUTION_STORAGE_KEY));
    } catch {
        return null;
    }
}

async function isAnonymousSession(): Promise<boolean> {
    try {
        const { data } = await supabase.auth.getSession();
        const user = data?.session?.user;
        return !user || user.is_anonymous === true;
    } catch {
        return true;
    }
}

/** Stores, then tells PostHog. A failed store sends nothing: the next launch retries. */
async function commit(
    current: StoredAttribution | null,
    incoming: AttributionTouch,
    now: Date,
): Promise<StoredAttribution | null> {
    const { next, changed } = mergeTouch(current, incoming, now);
    if (!changed) return current;
    try {
        await AsyncStorage.setItem(ATTRIBUTION_STORAGE_KEY, JSON.stringify(next));
    } catch {
        return current;
    }
    try {
        const lag = captureLagDays(await readInstalledAt(), now);
        const anonymous = await isAnonymousSession();
        Analytics.attributionRecorded({
            source: next.source,
            medium: next.medium,
            campaign: next.campaign,
            method: next.method,
            confidence: next.confidence,
            replaced_method: current?.method ?? null,
            capture_lag_days: lag,
            anonymous,
        });
        setPersonProps({
            acquisition_source: next.source,
            acquisition_medium: next.medium,
            acquisition_campaign: next.campaign,
            acquisition_method: next.method,
            acquisition_confidence: next.confidence,
            // Older dashboards read acquisition_ref for a creator code.
            ...(next.method === 'creator_code' ? { acquisition_ref: next.campaign } : {}),
        });
    } catch {
        // Analytics must never crash the app.
    }
    void syncAttributionToProfile();
    return next;
}

/**
 * Record one touch. A touch replaces the stored one only when it is stronger
 * (installAttribution.mergeTouch). `acquisitionOnly` touches (a deep link) are ignored once the install is older than the
 * acquisition window: they are then re-engagement, not how the install began.
 */
export function recordAttributionTouch(
    touch: AttributionTouch,
    options: { acquisitionOnly?: boolean; now?: Date } = {},
): Promise<StoredAttribution | null | undefined> {
    return serialise(async () => {
        const now = options.now ?? new Date();
        if (options.acquisitionOnly && !withinAcquisitionWindow(await readInstalledAt(), now)) {
            return readStored();
        }
        return commit(await readStored(), touch, now);
    });
}

export function recordCodeTouch(kind: 'creator' | 'referral' | 'web_handoff', creatorCode?: string | null): void {
    void recordAttributionTouch(touchFromCode(kind, creatorCode));
}

export function recordDeepLinkTouch(link: {
    utm_source: string | null;
    utm_medium: string | null;
    utm_campaign: string | null;
}): void {
    const touch = touchFromDeepLink(link);
    if (touch) void recordAttributionTouch(touch, { acquisitionOnly: true });
}

/**
 * A "How did you hear about Stash?" chip. Low confidence: it replaces only 'unknown' or a
 * store-organic Play signal, never a link or a code. Not acquisition-window bound: the question
 * itself is asked at sign-up or on first use. "Prefer not to say" records nothing.
 */
export function recordSelfReportTouch(answer: string): Promise<StoredAttribution | null | undefined> {
    const touch = touchFromSelfReport(answer);
    return touch ? recordAttributionTouch(touch) : Promise.resolve(undefined);
}

async function readPlayReferrer(): Promise<string | null> {
    if (Platform.OS !== 'android') return null;
    try {
        if (await AsyncStorage.getItem(REFERRER_READ_KEY)) return null;
        const read = loadApplication()?.getInstallReferrerAsync;
        if (typeof read !== 'function') return null;
        const raw = await Promise.race<string | null>([
            read(),
            new Promise<null>((resolve) => setTimeout(() => resolve(null), REFERRER_TIMEOUT_MS)),
        ]);
        // Empty is an answer; a timeout is not, so the next launch tries again.
        if (raw === null) return null;
        await AsyncStorage.setItem(REFERRER_READ_KEY, '1');
        return raw;
    } catch {
        return null;
    }
}

/**
 * Once per launch, after the splash. First run on a device: reads the Play
 * referrer (Android) and writes the baseline record, 'unknown' unless a touch
 * is already known, so every install has a record and a later touch can
 * upgrade it. Later runs only retry what is missing. Never throws.
 */
export function initInstallAttribution(): Promise<void> {
    return (async () => {
        try {
            const referrer = await readPlayReferrer();
            const touch = referrer === null ? null : touchFromInstallReferrer(referrer);
            await serialise(async () => {
                const current = await readStored();
                if (touch) await commit(current, touch, new Date());
                else if (current === null) await commit(null, UNKNOWN_TOUCH, new Date());
            });
            await syncAttributionToProfile();
        } catch {
            // Attribution must never crash the app.
        }
    })();
}

/**
 * Send the stored record to profiles.acquisition_* for the signed-in REAL
 * account (never an anonymous session: its id is left behind at sign-up). Once
 * per account and record; a failure (offline, migration not applied yet) leaves
 * it for the next launch. The server decides whether it beats what it holds.
 */
export function syncAttributionToProfile(): Promise<void> {
    return serialise(async () => {
        const stored = await readStored();
        if (!stored) return;
        const { data } = await supabase.auth.getSession();
        const user = data?.session?.user;
        if (!user || user.is_anonymous === true) return;

        // Keyed on the record's content, not its timestamp: two touches in one millisecond are still two records.
        const syncedKey = [user.id, stored.method, stored.confidence, stored.source, stored.medium ?? '', stored.campaign ?? ''].join('|');
        if ((await AsyncStorage.getItem(ATTRIBUTION_SYNCED_KEY)) === syncedKey) return;

        const { data: result, error } = await supabase.rpc('record_acquisition', {
            p_source: stored.source,
            p_medium: stored.medium,
            p_campaign: stored.campaign,
            p_method: stored.method,
            p_confidence: stored.confidence,
            p_captured_at: stored.captured_at,
        });
        if (error) return;
        const reason = (result as { reason?: string } | null)?.reason;
        // The sign-up trigger may not have made the profile row yet: retry next launch.
        if (reason === 'no_profile') return;
        // The client only sends values from its own lists, so 'invalid' means the server is behind
        // the app (a method such as 'self_reported' before its migration is applied): retry later.
        if (reason === 'invalid') return;
        await AsyncStorage.setItem(ATTRIBUTION_SYNCED_KEY, syncedKey);
    }).then(() => undefined);
}

/** Test seam. */
export function __resetInstallAttributionForTests(): void {
    queue = Promise.resolve();
    installedAtCache = undefined;
}
