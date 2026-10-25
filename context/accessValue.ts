// context/accessValue.ts
//
// The seven-day access context object and hook, with no heavy imports, so any
// screen or sheet can read access without pulling in the provider's network,
// store and notification modules (the provider is context/AccessContext.tsx).

import { createContext, useContext } from 'react';
import { capabilitiesFor, type AccessCapabilities, type AccessGrant, type AccessPhase, type AccessServerState } from '../lib/access/accessPolicy';
import type { StartResult, StorefrontHint } from '../lib/access/accessClient';

export type AccessWorkKind = 'coreWrite' | 'premium';

export interface AccessValue {
    /** The bundle may show pilot surfaces at all. */
    enabled: boolean;
    phase: AccessPhase;
    state: AccessServerState | null;
    grant: AccessGrant | null;
    capabilities: AccessCapabilities;
    /** The answer came from this device's cache (offline). */
    fromCache: boolean;
    /** Estimated server time now (monotonic since the last answer). */
    serverNow: () => number;
    storefront: StorefrontHint;
    /** Re-read the server now (Home calls it once on the first arrival after onboarding). Retries on its own while the answer is "not decided yet". */
    refresh: () => Promise<void>;
    /**
     * The 14-day start is expected on arrival: the account is eligible (or a
     * member who has not started), starts are on, and no attempt has failed in
     * this session. A PRE-CONDITION, not a trigger: Home opens /access/start
     * itself (once per session, only while focused and the app is active) and
     * keeps the green "Start my free Pro" card away while this is true.
     */
    autoStartArmed: boolean;
    /**
     * The answer that decides whether a start is offered is not final yet: the
     * first read is running, or a "store country not read yet / profile not
     * written yet" answer is being asked again (3 s, 10 s, 30 s, on reconnect).
     * Home holds every upsell (plan Pro card, start card) while this is true.
     */
    startPending: boolean;
    /** An automatic start attempt failed or timed out in this session: the fallback card may show. */
    startFailed: boolean;
    /** The start screen reports its own deadline (8 s) so the fallback card shows. */
    noteStartFailed: () => void;
    /** RevenueCat says a store subscription is active on this device (Manage billing only makes sense then). */
    storeSubscribed: boolean;
    /**
     * When a Pro window that is NOT a store subscription ends (a gift, a creator code), in ms; null when
     * there is none, it has no end, or it is not known. The membership screen says "You have Stash Pro
     * until {date}." from it instead of claiming the store bills it.
     */
    proUntil: number | null;
    /** Re-read notification permission and (re)schedule the free-Pro reminders now, e.g. after the OS prompt. */
    syncReminders: () => Promise<void>;
    /** The offer is on screen: join the cohort if eligible (assignment point). */
    prepareOffer: () => Promise<AccessServerState | null>;
    start: () => Promise<StartResult>;
    requireAccess: (kind: AccessWorkKind, trigger: string) => boolean;
    openStart: (source: string) => void;
    openSubscribe: (source: string) => void;
    /** The server refused new work with 402: reconcile a payer, else open the right screen. */
    handleServerRefusal: (trigger: string) => void;
    /** A scan_review admission id for a scan starting now (A19), or null. */
    requestScanAdmission: () => Promise<string | null>;
}

export const INERT_CAPS = capabilitiesFor('not_in_pilot');

export const AccessContext = createContext<AccessValue>({
    enabled: false,
    phase: 'not_in_pilot',
    state: null,
    grant: null,
    capabilities: INERT_CAPS,
    fromCache: false,
    serverNow: () => Date.now(),
    storefront: { storefront: null, currency: null },
    refresh: async () => {},
    autoStartArmed: false,
    startPending: false,
    startFailed: false,
    noteStartFailed: () => {},
    storeSubscribed: false,
    proUntil: null,
    syncReminders: async () => {},
    prepareOffer: async () => null,
    start: async () => ({ ok: false, status: 'error', state: null }),
    requireAccess: () => true,
    openStart: () => {},
    openSubscribe: () => {},
    handleServerRefusal: () => {},
    requestScanAdmission: async () => null,
});


export function useAccess(): AccessValue {
    return useContext(AccessContext);
}
