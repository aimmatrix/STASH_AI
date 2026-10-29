// lib/signOutEpoch.ts
//
// A counter that context/AuthContext moves, synchronously, at the very start of every
// SIGNED_OUT, before it wipes the per-account stores (the widget, the offline Home
// cache, the bills markers). Work that reads one account's data across awaits takes
// the epoch BEFORE its first read, and writes none of it to a store the sign-out
// wipes once the epoch has moved: the wipe has already run, so a late write would put
// the previous account's money back on a shared device.
//
// hooks/useDashboardData needs it because a pass reads the session once, at its
// start: a pass that was already reading when the user signed out still sees only
// that user, and Home stays mounted for a moment after the wipe. Its next pass reads
// the new session and takes the new epoch, so the same account signing back in gets
// its writes again. Kept dependency-free so AuthContext and the hook can both import
// it without pulling either store in, and no test that mocks those stores breaks.

let epoch = 0;

/** The current sign-out epoch: compare a value taken earlier with this to tell whether a sign-out happened since. */
export function signOutEpoch(): number {
    return epoch;
}

/** AuthContext SIGNED_OUT only: every read already in flight now belongs to a signed-out session. */
export function noteSignedOut(): void {
    epoch += 1;
}
