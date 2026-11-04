// lib/catchUpTelemetry.ts
//
// The four call points the analytics slice wires up during integration: the catch-up sheet SHOWN, a
// METHOD chosen, a catch-up COMPLETE, and an UNDO. They do nothing yet. No event is emitted from here.
//
// When wired, send only approved enums, counts and duration bands (see the brief, §8): never amounts,
// merchant names, dates, screenshots or free text. `operationId` correlates retries (count once).
// Whatever replaces these bodies must never throw and must never delay or block a save.

import type { CatchUpKind } from './catchUp';
import type { CatchUpMethod } from './catchUpSession';

export type CatchUpShownState =
    | 'first_use' | 'default' | 'after_gap' | 'draft' | 'offline' | 'restricted' | 'saving' | 'error' | 'completed' | 'partial';

/** The sheet became visible in this state. Call at most once per opening/state change. */
export function trackCatchUpShown(_info: { state: CatchUpShownState; operationId: string }): void {
    // analytics call point (not wired)
}

/** The person chose a way to add spending. */
export function trackCatchUpMethod(_info: { method: CatchUpMethod; operationId: string }): void {
    // analytics call point (not wired)
}

/** A catch-up ended with a durable result. */
export function trackCatchUpComplete(_info: {
    kind: CatchUpKind;
    savedRows: number;
    unresolvedRows: number;
    /** false = "Saved on this phone, will sync". */
    synced: boolean;
    operationId: string;
}): void {
    // analytics call point (not wired)
}

/** The person took a catch-up back. */
export function trackCatchUpUndo(_info: { operationId: string }): void {
    // analytics call point (not wired)
}
