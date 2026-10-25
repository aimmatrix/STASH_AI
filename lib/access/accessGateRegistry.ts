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
    /** The answer that decides which Pro door applies is not final yet (the first read, or a "not decided" answer being asked again). */
    pending?: () => boolean;
    /**
     * Re-read the answer, waiting at most PAYWALL_PENDING_WAIT_MS, and say whether the pilot's own
     * screens now answer the Pro door (openAccessFor) or the legacy paywall does (false).
     */
    settle?: () => Promise<boolean>;
}

/** How long a Pro door waits for a pending free-Pro answer before it uses what is known. */
export const PAYWALL_PENDING_WAIT_MS = 4000;
/** After the re-read resolves, a beat for the provider's state to commit before the phase is read. */
export const PAYWALL_COMMIT_GRACE_MS = 50;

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

/**
 * True while the free-Pro answer that decides the Pro door is not final. A caller that would open the
 * legacy priced paywall waits (settlePaywallRedirect) so it never shows a price to someone who is about
 * to be offered free Pro. Always false with nothing registered (pilot off, tests, before mount).
 */
export function paywallAnswerPending(): boolean {
    try {
        return registry?.pending ? registry.pending() : false;
    } catch {
        return false;
    }
}

/**
 * Wait (at most PAYWALL_PENDING_WAIT_MS) for the pending answer, then: true = open the pilot's screens
 * (openAccessFor), false = the legacy paywall is right. Never throws and never hangs.
 */
export async function settlePaywallRedirect(): Promise<boolean> {
    try {
        if (!registry?.settle) return paywallRedirectsToAccess();
        return await registry.settle();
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

