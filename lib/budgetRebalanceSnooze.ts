// lib/budgetRebalanceSnooze.ts
//
// Durable "I dealt with this" memory for the Budget Rebalance card.
//
// The card's `dismissed` flag was local React state, so it reset on every
// dashboard re-mount — log a purchase, come back to Home, and the "Rebalance
// your budget" card was back; applying it didn't stick either. That read as
// "it nags after every purchase / keeps coming back even though I accepted it".
//
// This persists a per-user snooze timestamp. Dismissing or reviewing-&-applying
// a proposal snoozes the card for a cooldown so it stops re-appearing. If the
// user's spending genuinely keeps drifting, the engine will surface a fresh
// proposal AFTER the cooldown — a calm, spaced-out cadence rather than a
// per-visit interruption.
//
// Pure `isRebalanceSnoozed` is exported separately so it's unit-testable
// without AsyncStorage.

import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY_PREFIX = '@stashai:budget_rebalance_snooze_v1';

/** Cooldown after a plain dismiss ("Not now"). */
export const DISMISS_SNOOZE_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
/** Cooldown after the user reviews & applies — they've acted, give it a long rest. */
export const APPLY_SNOOZE_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

function keyFor(userId: string): string {
  return `${KEY_PREFIX}:${userId}`;
}

/** Epoch ms until which the card is snoozed (0 = not snoozed / unknown). */
export async function getRebalanceSnoozeUntil(userId: string): Promise<number> {
  try {
    const raw = await AsyncStorage.getItem(keyFor(userId));
    const n = raw ? Number(raw) : 0;
    return Number.isFinite(n) ? n : 0;
  } catch {
    // Fail-open on READ: worst case the card shows once more and the user
    // dismisses it again (which persists). Never block the dashboard.
    return 0;
  }
}

/**
 * Snooze the card for `ms` from now. Never SHORTENS an existing longer snooze
 * (so a fresh dismiss can't undercut a previous apply's longer rest).
 */
export async function snoozeRebalance(userId: string, ms: number): Promise<void> {
  try {
    const until = Date.now() + Math.max(0, ms);
    const existing = await getRebalanceSnoozeUntil(userId);
    await AsyncStorage.setItem(keyFor(userId), String(Math.max(existing, until)));
  } catch {
    // Best-effort; the card's in-session `dismissed` flag still hides it now.
  }
}

/** True when the card is still within its snooze window. Pure. */
export function isRebalanceSnoozed(snoozeUntil: number, now: number): boolean {
  return Number.isFinite(snoozeUntil) && snoozeUntil > now;
}
