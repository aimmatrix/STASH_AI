// lib/access/accessNotes.ts
//
// Milestone notes for plain modules with no React context (a save path, a hook, a
// card): the phase and the grant start come from the live access state through the
// gate registry (lib/access/accessGateRegistry), and the frozen definitions live in
// lib/access/accessMilestones. Fire-and-forget.
//
// Kept apart on purpose: this file imports nothing heavy. accessMilestones reaches
// storage and analytics, so it is loaded only when the pilot is on and an action is
// really noted — a module that merely imports this (a plan hook, the bill code)
// pulls none of that into its own tests or bundle path.

import { accessStatus } from './accessGateRegistry';
import type { AccessPhase } from './accessPolicy';
import type { FirstValuePath, ReturnAction } from './accessMilestones';

function milestones(): typeof import('./accessMilestones') {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('./accessMilestones') as typeof import('./accessMilestones');
}

/**
 * New work was really saved (an expense, a scanned row): the first one is first
 * value, and from the next local day a save is also a meaningful return. The first
 * call is always first value, never also a return.
 */
export function noteSavedWork(userId: string | null | undefined, args: { path: FirstValuePath; action: ReturnAction }): void {
    try {
        const status = accessStatus();
        if (!userId || !status) return;
        const phase = status.phase as AccessPhase;
        const { noteFirstValue, noteMeaningfulAction } = milestones();
        void (async () => {
            await noteFirstValue(userId, { path: args.path, phase, grantStartedAt: status.grantStartedAt });
            await noteMeaningfulAction(userId, { action: args.action, phase, grantStartedAt: status.grantStartedAt });
        })().catch(() => {});
    } catch {
        // Analytics never breaks or delays the save that called it.
    }
}

/** A meaningful return that is not new saved data (a bill reviewed, a plan updated, an action approved). */
export function noteReturnAction(userId: string | null | undefined, action: ReturnAction): void {
    try {
        const status = accessStatus();
        if (!userId || !status) return;
        void milestones().noteMeaningfulAction(userId, { action, phase: status.phase as AccessPhase, grantStartedAt: status.grantStartedAt }).catch(() => {});
    } catch {
        // Analytics never breaks or delays the save that called it.
    }
}
