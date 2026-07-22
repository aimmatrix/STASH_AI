// lib/nearbyIntent.ts
//
// Client-side detectors for Atlas Nearby. Mirrors detectPlannerIntent in the
// chat screen: a tight regex so we only pull GPS / enable the Places tool when
// the user is actually asking for nearby food, not when they ask Atlas to
// analyse food spending.

/**
 * True when the user message is asking for nearby food / drink venues
 * (or a budgeted place to eat). Intentionally tighter than spending-analysis
 * food keywords — "analyse my food spending" must NOT match.
 */
export function detectNearbyFoodIntent(text: string): boolean {
    const lower = text.toLowerCase();
    return (
        /\bwhere can i (eat|get|grab|find)\b/.test(lower) ||
        /\bwhere (to|should i) eat\b/.test(lower) ||
        /\b(places|somewhere|something|spot|spots) to eat\b/.test(lower) ||
        /\b(food|eat|lunch|dinner|breakfast|brunch|coffee|restaurant|caf[eé]|takeaway|takeout|pizza|burger|sushi)\s+(near(by)?(\s+me)?|around (here|me))\b/.test(lower) ||
        /\bnear(by)?\s+(food|eat|lunch|dinner|breakfast|brunch|coffee|restaurant|caf[eé]|takeaway|takeout|me)\b/.test(lower) ||
        /\b(good|cheap|best|affordable)\s+(coffee|lunch|dinner|breakfast|brunch|food|restaurant|caf[eé]|takeaway|eat)\b/.test(lower) ||
        /\b(find|recommend|suggest|show me)\s+.{0,40}\b(restaurant|caf[eé]|coffee|lunch|dinner|food|place to eat|places to eat)\b/.test(lower) ||
        /\b(under|for under|within)\s*[£$€]?\s*\d+.{0,40}\b(eat|food|lunch|dinner|coffee|restaurant|meal)\b/.test(lower) ||
        /\b(eat|food|lunch|dinner|coffee|restaurant|meal).{0,40}\b(under|for under|within)\s*[£$€]?\s*\d+/.test(lower) ||
        /\bnearby (picks|spots|places|recommendations)\b/.test(lower)
    );
}

/**
 * Short refinements after Atlas already showed a PlacesCard — "cheaper",
 * "italian", "what about pizza", etc. Keep the length cap tight so unrelated
 * short messages don't keep the Places tool armed.
 */
export function detectNearbyFollowUp(text: string): boolean {
    const lower = text.trim().toLowerCase().replace(/[!.,?]+$/g, '');
    if (!lower || lower.length > 80) return false;
    return /\b(cheaper|closer|nearer|other options|more options|different|instead|what about|how about|any (other|more)|show (me )?(more|others)|italian|chinese|indian|thai|mexican|vegan|vegetarian|pizza|burger|sushi|ramen|tapas|pub|caf[eé]|coffee)\b/.test(lower);
}
