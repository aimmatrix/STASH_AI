// lib/homeSlotSeed.ts
//
// Focused Home's "Loan just landed?" card (the runway_setup next-step slot) used to pop in
// 5-10 s after first paint and push everything under it down. It is not slow itself: it is
// fourth in NEXT_STEP_PRIORITY (lib/homeNextStep.ts), and the slot only picks a card once every
// candidate above it is known to have nothing to show. Those resolve one after another:
//   first_money_action  waits on the plan read (useFirstUse: 'unknown' while plan.status loads),
//   scan_first          waits on the dashboard data, the dismissal read and the scan allowance,
//   income_question     only MOUNTS once those two are false, then waits on useIncomeMode, its own
//                       nudge-store read (hasSeenNudge, a network read) and SlotItem's 700 ms
//                       "nothing to show" confirmation,
// and the card's own conditions (the runway read, the per-user dismissal flag) on top.
//
// When it was this account's card last visit, it is very likely to be again, so Home remembers that
// per user in the tile cache (lib/tileCache.ts: per user, swept on sign-out) and draws the card
// as soon as ITS OWN conditions hold, while the higher candidates are still being checked. When
// the check finishes the slot behaves exactly as before: the same card stays, or a higher card
// that is now due takes the place. Eligibility is never widened: the seed only moves the card
// earlier when the card itself is eligible, and only while no other card holds the slot.
import type { NextStepId } from './homeNextStep';
import { getCachedTile, peekCachedTile, setCachedTile } from './tileCache';

export const HOME_RUNWAY_SETUP_SEED_TILE = 'home:runway-setup-slot';

type RunwaySetupSeed = { shown: boolean };

/** Memory-only, for the first render: true when the card held the slot last visit. */
export function peekRunwaySetupSeed(userId: string | null | undefined): boolean | null {
    const hit = peekCachedTile<RunwaySetupSeed>(HOME_RUNWAY_SETUP_SEED_TILE, userId);
    return hit ? hit.data?.shown === true : null;
}

/** From disk when memory is cold. Never rejects; anything unreadable is "not seeded". */
export async function readRunwaySetupSeed(userId: string): Promise<boolean> {
    try {
        const hit = await getCachedTile<RunwaySetupSeed>(HOME_RUNWAY_SETUP_SEED_TILE, userId);
        return hit?.data?.shown === true;
    } catch {
        return false;
    }
}

export function writeRunwaySetupSeed(userId: string, shown: boolean): void {
    if (!userId) return;
    try {
        setCachedTile<RunwaySetupSeed>(HOME_RUNWAY_SETUP_SEED_TILE, userId, { shown });
    } catch {
        /* best-effort: without a seed the card simply waits for the slot, as before */
    }
}

export interface SeededRunwaySetupInput {
    /** The card held the slot last visit (readRunwaySetupSeed). */
    seeded: boolean;
    /** Home's slot is in play at all (focused Home, signed in, not editing, number available). */
    slotEnabled: boolean;
    /** The slot was emptied this visit (an X, or the shown card went away). */
    slotBlocked: boolean;
    /** The slot's current pick; null while a higher candidate is still unknown. */
    slotWinner: NextStepId | null;
    /** The card's own rule (Home's runwaySetupEligible): runway read settled with none, not dismissed, student / no income mode. */
    runwaySetupEligible: boolean;
    /** Quiet days hold back non-quiet candidates; the seed must too. */
    quietDayAllowed: boolean;
}

/** Draw the setup card before the slot has finished deciding. Pure. */
export function showSeededRunwaySetup(input: SeededRunwaySetupInput): boolean {
    return input.seeded
        && input.slotEnabled
        && !input.slotBlocked
        && input.slotWinner === null
        && input.runwaySetupEligible
        && input.quietDayAllowed;
}

/**
 * What to remember once the slot has decided this visit: whether the setup card won.
 * null while it is still deciding (nothing is written then).
 */
export function runwaySetupSeedToStore(input: { slotEnabled: boolean; slotBlocked: boolean; slotDecided: boolean; slotWinner: NextStepId | null }): boolean | null {
    if (!input.slotEnabled || input.slotBlocked || !input.slotDecided) return null;
    return input.slotWinner === 'runway_setup';
}
