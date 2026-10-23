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
    refresh: () => Promise<void>;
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
