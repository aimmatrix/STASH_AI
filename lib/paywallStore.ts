// lib/paywallStore.ts
//
// Shared, dependency-free (no React, no AsyncStorage, no network) store for the
// ONE Stash Pro paywall. Mirrors lib/goalInviteStore.ts's "present-card event
// channel": a place for any caller — a screen, a push-tap handler, module code
// outside React — to say "please show yourself" without holding a ref to the
// root-mounted host (components/ProPaywallHost.tsx).
//
// Why root-mounted at all, and why that is a correctness requirement rather
// than tidiness: the paywall is an OPAQUE FULL-SCREEN TAKEOVER. It paints
// `surface.screen` edge to edge and positions its close button in WINDOW space
// (`insets.top + 12`). Mounted inside a screen it sat under that screen's
// navigator header and tab bar, so once it stopped being a native `<Modal>`
// with its own window, the tab bar would paint over a blocking paywall and stay
// tappable — you could tab away from it — and `insets.top` would be counted
// twice against a box already pushed below the header. At the app root there is
// no chrome above the host, so the content box IS the window and both problems
// are gone. See the mount comment in app/_layout.tsx.
//
// A plain listener Set (the idiom clearGoalInvitesCache() already notifies
// through) rather than DeviceEventEmitter: the host needs a SNAPSHOT it can
// feed to useSyncExternalStore, not a pulse. A pulse loses a present() that
// lands between the host's render and its subscribe effect — exactly the
// cold-start `openGlobalPaywall('promo_expiry')` race the old retry ladder in
// app/_layout.tsx was hand-patching.

export interface PaywallRequest {
    /** Analytics/funnel attribution, e.g. 'atlas_limit', 'solon_gate', 'upgrade'. */
    trigger?: string;
    /** Run by ProPaywallModal after a successful purchase/restore, BEFORE onClose. */
    onSubscribe?: () => void | Promise<void>;
    /**
     * Run when the modal closes — on a user dismissal AND after a purchase
     * (ProPaywallModal does `await onSubscribe?.(); onClose();`, which is
     * today's order and what app/assistant/[id].tsx's ref-clearing relies on).
     * Deliberately NOT run by dismissPaywall() — see below.
     */
    onClose?: () => void;
}

/** A request plus the id that identifies this one presentation. */
export interface PaywallPresentation extends PaywallRequest {
    readonly id: number;
}

let active: PaywallPresentation | null = null;
let nextId = 1;
const listeners = new Set<() => void>();

function notify(): void {
    // Copy first: a listener that unsubscribes itself while we iterate (a host
    // unmounting in response to the change) must not skip its neighbour.
    for (const listener of Array.from(listeners)) listener();
}

/**
 * Ask the root-mounted ProPaywallHost to present. Returns the presentation id,
 * which the caller keeps only to prove ownership later (see dismissPaywall).
 *
 * Presenting while one is already up REPLACES it, and the replaced
 * presentation's onClose does NOT run — nobody dismissed it, it was superseded.
 * That is the solon-call gate → value-moment sequence: the gate paywall's own
 * onSubscribe presents the value-moment one.
 */
export function presentPaywall(request: PaywallRequest = {}): number {
    const id = nextId++;
    active = {
        id,
        trigger: request.trigger,
        onSubscribe: request.onSubscribe,
        onClose: request.onClose,
    };
    notify();
    return id;
}

/**
 * Tear the paywall down.
 *
 * With an `id`, a NO-OP unless that presentation is still the one on screen — a
 * screen unmounting late (or a modal closing after it was already replaced)
 * must never close a paywall that now belongs to someone else. With no `id`,
 * force-closes whatever is up (sign-out / account switch).
 *
 * Does NOT run onClose. That asymmetry is the whole point: today the paywall
 * unmounts WITH its presenting screen and onClose never fires, so a forced
 * dismissal has to stay silent or navigation side effects (router.back(),
 * navigateOut()) would fire on teardown. Only the host, when the modal itself
 * closes, runs onClose.
 */
export function dismissPaywall(id?: number): void {
    if (!active) return;
    if (id !== undefined && active.id !== id) return;
    active = null;
    notify();
}

/** True when a paywall is up; with an `id`, true only when it is THAT one. */
export function isPaywallActive(id?: number): boolean {
    if (!active) return false;
    return id === undefined || active.id === id;
}

/**
 * The presentation on screen, or null.
 *
 * Referentially stable between actual changes — useSyncExternalStore compares
 * snapshots by identity and re-renders forever if this mints a fresh object per
 * call. Never build the return value here.
 */
export function getActivePaywall(): PaywallPresentation | null {
    return active;
}

/** Subscribe to presentation changes. Returns an unsubscribe function. */
export function subscribePaywall(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}
