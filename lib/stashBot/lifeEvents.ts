// What Stash Bot's life hears from the rest of the app (the adapter between domain state and his
// behaviour). Only confirmed outcomes come through: a goal contribution after its RPC succeeded
// (hooks/useGoals.tsx), an expense after its row and balance committed (lib/expenseLoggedEvents.ts).
//
// The Stash screen may not be open when they happen, so the last few are kept for ten minutes in
// memory (never stored): opening Stash Bot soon after reaching a goal still gets the celebration;
// later, it has passed. Kept per account. The director's inbox de-duplicates by id, so reading the
// same event from here and from the live emitter counts once.

import { DeviceEventEmitter } from 'react-native';
import { EXPENSE_LOGGED_EVENT, type ExpenseLoggedEvent } from '../expenseLoggedEvents';
import type { CompanionEvent } from './life/types';

export const LIFE_APP_EVENT = 'stashbot:life-event';
const KEEP_MS = 10 * 60_000;
const MAX = 12;

interface Noted { owner: string; e: CompanionEvent }
const recent: Noted[] = [];

export function noteLifeEvent(owner: string, e: CompanionEvent): void {
    recent.push({ owner, e });
    if (recent.length > MAX) recent.splice(0, recent.length - MAX);
    DeviceEventEmitter.emit(LIFE_APP_EVENT, { owner, e });
}

/** What happened for this account in the last ten minutes. */
export function recentLifeEvents(owner: string, now: number): CompanionEvent[] {
    return recent.filter((r) => r.owner === owner && now - r.e.at < KEEP_MS).map((r) => r.e);
}

/**
 * Money went into a goal and the server confirmed the new total. Fractions come from the app's
 * own goal amounts (before) and the server's total (after); a goal without a target is skipped.
 */
export function noteGoalProgress(p: { userId: string; goalId: string; before: number; after: number; target: number; at?: number }): void {
    if (!(p.target > 0) || !Number.isFinite(p.before) || !Number.isFinite(p.after) || p.after <= p.before) return;
    const at = p.at ?? Date.now();
    noteLifeEvent(p.userId, { kind: 'goal_progress', id: `goal:${p.goalId}:${Math.round(p.after * 100)}`, at, goalId: p.goalId, before: p.before / p.target, after: p.after / p.target });
}

/** Clears what is kept (tests; signing out). */
export function forgetLifeEvents(): void { recent.length = 0; }

// A committed expense, from anywhere in the app.
DeviceEventEmitter.addListener(EXPENSE_LOGGED_EVENT, (e: ExpenseLoggedEvent) => {
    if (!e || !e.userId || !e.id) return;
    noteLifeEvent(e.userId, { kind: 'expense_saved', id: `expense:${e.id}`, at: Date.now(), source: 'live' });
});
