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

/** High-confidence venue asks get a required tool call; other phrasing still uses AUTO. */
export function isNearbyFoodRequest(message: string): boolean {
    const text = message.replace(/^.{1,100} asked:\s*/i, '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '').replace(/\bcna\b/g, 'can');
    const food = /\b(eats?|eating|food|hungry|starving|bite|breakfast|brunch|lunch|dinner|supper|restaurant\w*|restau?rant\w*|cafe\w*|café\w*|coffee|tea|pizza|burger\w*|sushi|ramen|noodles?|italian|chinese|indian|mexican|thai|lebanese|korean|kebab\w*|takeaway\w*|takeout|dessert\w*|bakery|bakeries|sandwich\w*|meal\w*|drink\w*|pub\w*|bar\w*|pasta|curry|curries|biryani|tikka|tandoori|katsu|pho|dumplings?|bao|tacos?|burritos?|nachos|wraps?|salads?|soup|steak|chicken|wings|fries|chips|fish\s?(?:and|&|n)\s?chips|doner|shawarma|falafel|gyros?|bagels?|do(?:ugh)?nuts?|ice\s?cream|gelato|waffles?|pancakes?|pastr(?:y|ies)|croissants?|cake|bubble\s?tea|boba|smoothies?|milkshakes?|juice|snacks?|greek|turkish|japanese|vietnamese|spanish|french|portuguese|caribbean|african|pakistani|bangladeshi|halal|vegan|vegetarian|veggie|allerg\w*|nut[-\s]?free|dairy[-\s]?free|gluten[-\s]?free|coeliac|celiac|brunch)\b/.test(text);
    if (!food) return false;
    const venueAsk = /\b(where|somewhere|anywhere|places?|spots?|nearby|near me|around here|restaurants?|cafes?|cafés?|takeaways?|takeout|pubs?|bars?)\b/.test(text);
    const homeOrHistory = /\b(cook\w*|recipes?|grocer\w*|supermarket\w*|food shop|meal prep|at home|spent|spending|transactions?|last month|last week|last night|yesterday|did i|did we|calories|nutrition)\b/.test(text);
    if (homeOrHistory && !/\b(eat out|eating out|restaurants?|cafes?|cafés?|takeaways?)\b/.test(text)) return false;
    if (/\b(dont|do not|stop|no need to)\s+(search|find|recommend|look)\b/.test(text)) return false;
    if (/\b(spent|spending|transactions?|last month|last week|last night|yesterday|did i|did we)\b/.test(text) && !/\b(find|recommend|suggest|where can|where should)\b/.test(text)) return false;
    return venueAsk
        || /\b(hungry|starving|craving|fancy|grab|get|find|recommend(?:ations?)?|suggest(?:ions?)?|want|need|cheap|affordable|eat out|eating out)\b/.test(text)
        || text.trim().split(/\s+/).length <= 4;
}

export const NEARBY_LOCATION_RULES = `The location pin is already on and coordinates are available. Use them by default: the user does not need to repeat "near me", name a location, choose a cuisine, or state a budget. Casual requests such as "places where I can go and eat", "I'm hungry", "grab a bite", "any lunch ideas", or just "coffee" should search immediately. Keep cooking, grocery plans and past spending questions separate. For a named destination use destination. After a search, report opening status only from the tool result; unknown hours must never be described as open.`;
