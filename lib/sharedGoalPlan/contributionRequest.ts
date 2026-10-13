/**
 * lib/sharedGoalPlan/contributionRequest.ts
 *
 * The idempotency key for a shared-goal contribution. record_shared_goal_contribution
 * replays by (contributor, request id) alone, so a key kept after an uncertain
 * attempt (timeout: it may have landed) may only ever be reused for the SAME
 * contribution. Retrying the same amount, currency, note and sub-goal replays
 * safely; changing any of them is a different contribution and gets a new key,
 * otherwise the server would return the old row as a duplicate and the new
 * amount would silently never be recorded.
 */
export interface ContributionRequest {
    id: string | null;
    fingerprint: string | null;
}

export function contributionFingerprint(parts: {
    goalId: string;
    goalAmount: number;
    sourceAmount: number;
    sourceCurrency: string;
    note: string | null;
    subGoalId: string | null;
}): string {
    return [parts.goalId, parts.goalAmount, parts.sourceAmount, parts.sourceCurrency, parts.note ?? '', parts.subGoalId ?? ''].join('|');
}

/** The request to send now: the kept one for an identical retry, otherwise a fresh one. */
export function requestFor(kept: ContributionRequest, fingerprint: string, mint: () => string): ContributionRequest {
    if (kept.id && kept.fingerprint === fingerprint) return kept;
    return { id: mint(), fingerprint };
}
