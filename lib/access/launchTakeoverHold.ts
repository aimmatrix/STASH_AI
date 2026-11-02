// lib/access/launchTakeoverHold.ts
//
// Is a launch takeover (the legacy username form, components/UsernameGateHost)
// up, or still deciding whether to show? The form is an in-tree ScreenOverlay
// at zIndex 10000 that paints over every route, the start notice included.
// Opening /access/start STARTS the 14 days, so a notice opened beneath the form
// would start someone's clock where they cannot see it (stream I, 2 Nov 2026:
// "never start a clock silently"). Both arrival paths
// (hooks/useHomeAccessArrival) wait while this is true.
//
// A tiny module store rather than a second useUsernameGatePhase(): that hook
// reads the profile from the server, and LaunchTakeovers already owns the answer.

import { useSyncExternalStore } from 'react';

let up = false;
const listeners = new Set<() => void>();

export function setLaunchTakeoverUp(next: boolean): void {
    if (up === next) return;
    up = next;
    for (const listener of [...listeners]) listener();
}

export function isLaunchTakeoverUp(): boolean {
    return up;
}

export function subscribeLaunchTakeover(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}

export function useLaunchTakeoverUp(): boolean {
    return useSyncExternalStore(subscribeLaunchTakeover, isLaunchTakeoverUp, isLaunchTakeoverUp);
}
