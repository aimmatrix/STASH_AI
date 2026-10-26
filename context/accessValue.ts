// context/accessValue.ts
//
// The seven-day access context object and hook, with no heavy imports, so any
// screen or sheet can read access without pulling in the provider's network,
// store and notification modules (the provider is context/AccessContext.tsx).

import { createContext, useContext } from 'react';
import { capabilitiesFor, type AccessCapabilities, type AccessGrant, type AccessPhase, type AccessServerState, type ExpiredAllowance } from '../lib/access/accessPolicy';
import type { StartResult, StorefrontHint } from '../lib/access/accessClient';

/**
 * 'manualExpense' is used ONLY by the Quick Expense "Expense" save (never "Add money", a split, a receipt, voice or a
 * scan): it is the 'coreWrite' door, except that an expired member with free expenses left this week may add one
 * (DECISIONS D26). Every other kind keeps its capability.
 */
export type AccessWorkKind = 'coreWrite' | 'premium' | 'manualExpense';

/** Why the membership screen was opened, when it matters to what it says first. */
export type AccessOpenReason = 'allowance_used';

export interface AccessValue {
    /** The bundle may show pilot surfaces at all. */
    enabled: boolean;
    phase: AccessPhase;
    state: AccessServerState | null;
    grant: AccessGrant | null;
    capabilities: AccessCapabilities;
    /**
     * The free weekly allowance of manual expenses for an expired member (D26) as it stands now, through the one derived
     * view (accessPolicy.derivedAllowance): the server's last answer (live or cached), rolled over to the new week when the
     * week it counted has ended, minus the free expenses still waiting in the offline queue. The gate, the quiet line and
     * the toast's count all come from it. null when the server does not say (an older server, nothing read yet): the app
     * then keeps today's strict rules. `enabled` and `applies` still decide whether to use it.
     */
    expiredAllowance: ExpiredAllowance | null;
    /** The answer came from this device's cache (offline). */
    fromCache: boolean;
    /** Estimated server time now (monotonic since the last answer). */
    serverNow: () => number;
    storefront: StorefrontHint;
    /** Re-read the server now (Home calls it once on the first arrival after onboarding). Retries on its own while the answer is "not decided yet". */
    refresh: () => Promise<void>;
    /**
     * Read the server again even if a read is already under way, because something that read could not have seen was just
     * written: an Undo or a rollback that deleted a free expense (the server gives the slot back within 10 minutes).
     */
    refreshAfterChange: () => Promise<void>;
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
    openSubscribe: (source: string, reason?: AccessOpenReason) => void;
    /**
     * The server refused new work with 402: reconcile a payer, else open the right screen. `allowanceUsed`: the refusal
     * carried the hint 'allowance_used' (this week's free expenses are gone), so the screen that opens says so.
     */
    handleServerRefusal: (trigger: string, opts?: { allowanceUsed?: boolean }) => void;
    /**
     * A manual expense that used one of this week's free expenses was saved and the server has it: the count drops here
     * at once, analytics hears it, and the server is read again. Returns the free expenses left (the same number the gate
     * and the quiet line show), or null when there is no allowance to count. An expense only kept on the phone is not
     * passed here: it is tagged `allowance_save` in the offline queue, which the count subtracts, and the flush that
     * later sends it reports it (lib/access/allowanceQueueEvents).
     */
    noteAllowanceUsed: () => number | null;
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
    expiredAllowance: null,
    fromCache: false,
    serverNow: () => Date.now(),
    storefront: { storefront: null, currency: null },
    refresh: async () => {},
    refreshAfterChange: async () => {},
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
    noteAllowanceUsed: () => null,
    requestScanAdmission: async () => null,
});


export function useAccess(): AccessValue {
    return useContext(AccessContext);
}
