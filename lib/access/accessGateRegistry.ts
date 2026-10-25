// lib/access/accessGateRegistry.ts
//
// The seven-day access pilot's decisions, readable from plain modules
// (lib/subscription.ts helpers, the paywall component) without React context.
// context/AccessContext.tsx registers the live resolver; with nothing
// registered (pilot off, tests, before mount) every answer is the legacy one.
//
// Kept dependency-free on purpose: lib/subscription.ts imports it.

export type AccessDoor = 'allow' | 'start' | 'subscribe' | 'wait';
export type AccessWork = 'coreWrite' | 'premium';

interface Registry {
    /** What new work of this kind should do for the signed-in account now. */
    door: (kind: AccessWork) => AccessDoor;
    /** True when a Pro door should lead to the pilot's own screens instead of the legacy paywall. */
    redirectsPaywall: () => boolean;
    /** Open the pilot screen that answers this paywall trigger. */
    openFor: (trigger: string) => void;
    /** The phase and grant start, for plain modules that note milestones (lib/access/accessMilestones). */
    status?: () => { phase: string; grantStartedAt: number | null };
}

let registry: Registry | null = null;

export function setAccessGateRegistry(next: Registry | null): void {
    registry = next;
}

/** The door for new work. 'wait' (still reading access) is treated as allow by
 *  legacy-safe helpers: the server is the authority and a legacy account must
 *  never be blocked while its state loads. */
export function accessDoor(kind: AccessWork): AccessDoor {
    try {
        return registry ? registry.door(kind) : 'allow';
    } catch {
        return 'allow';
    }
}

/** True when the pilot refuses this work outright (start or subscribe needed). */
export function accessBlocks(kind: AccessWork): boolean {
    const d = accessDoor(kind);
    return d === 'start' || d === 'subscribe';
}

export function paywallRedirectsToAccess(): boolean {
    try {
        return registry ? registry.redirectsPaywall() : false;
    } catch {
        return false;
    }
}

export function openAccessFor(trigger: string): void {
    try {
        registry?.openFor(trigger);
    } catch {
        // Navigation not ready: the banner offers the same door.
    }
}

/** The phase and grant start of the signed-in account now, or null with nothing registered (pilot off, tests). */
export function accessStatus(): { phase: string; grantStartedAt: number | null } | null {
    try {
        return registry?.status ? registry.status() : null;
    } catch {
        return null;
    }
}

/**
 * The English source of the one-line refusal for blocked new work, or null when
 * the work may go ahead. Callers translate it where they show it. Used before a
 * balance moves (debt payments, pot moves) so a balance never changes without
 * its ledger row (the database refuses the row, not the balance RPC).
 */
export function accessRefusalSource(kind: AccessWork): string | null {
    const d = accessDoor(kind);
    if (d === 'start') return 'Start your free Pro to add this. Nothing was changed.';
    if (d === 'subscribe') return 'Adding this needs Stash Pro now that your free Pro has ended. Nothing was changed.';
    return null;
}

