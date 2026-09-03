// supabase/functions/_shared/nearbyIntent.ts
//
// Pure query-intent helpers for Atlas nearby food search. Lives here (not in
// gemini-proxy/nearby.ts) so jest can import them without pulling Deno-only
// nearbyFx. Keep in lockstep with how executeNearbyFoodSearch ranks venues.

/** Cheap / student-budget language — rank inexpensive spots first even if they didn't type a number. */
export function queryImpliesCheap(rawQuery: string): boolean {
    return /\b(cheap|cheaper|cheapest|budget|affordable|skint|broke|student|inexpensive|bargain|value|under\s+\d+|meal\s?deal)\b/i.test(rawQuery);
}

/** Treat / special-occasion language — don't bury nicer spots behind price. */
export function queryImpliesTreat(rawQuery: string): boolean {
    return /\b(best|nice|date\b|special|fancy|fine\s?dining|tasting|celebrat|anniversary|treat)\b/i.test(rawQuery);
}
