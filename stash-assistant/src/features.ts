// Run 7 feature switches (BUILD-LOOP-RESUME-4 rule 3.4, task 9.1). Every new feature of the run sits behind one of these, and each is
// OFF unless its value is exactly '1' (the SIMULATOR=1 convention, server/adminAuth.ts simulatorOn). FAIL-SAFE: unset, '0', 'true',
// 'yes', '' or ' 1' all leave the feature off, so with nothing set the service behaves exactly as before run 7.
// Also here: the search limits of task 9.5, read from the environment with fixed defaults (src/search/quota.ts uses them).

type Env = Record<string, string | undefined>;

export const FEATURE_FLAGS = [
  'SEARCH_ENABLED',        // 9.5 / 10.1 / 10.4: Parallel search (also needs PARALLEL_API_KEY)
  'MEDIA_ENABLED',         // 9.4: photos in, and images to a model
  'BASKETS_ENABLED',       // 10.2 / 10.3 / 10.4: the repeat-shop basket question, receipts, basket pricing
  'SPLIT_ENABLED',         // 11.x: split a bill, payee details, the request page
  'CATEGORY_PLAN_ENABLED', // 12.x: the category plan and its suggestions
  'SCREENSHOT_ENABLED',    // 13.1: bank-app screenshots for people with no linked bank
  'RUNWAY_ENABLED',        // run 8, 15.3 (question 167): "this has to last until..." on its own (CATEGORY_PLAN_ENABLED no longer turns it on)
  'URGENT_NOTES_ENABLED',  // run 8, 17.1 (question 147): "Max paid", "Is this from Max?" and an owed reminder go as their own message, at once
  'OWE_ENABLED',           // run 8, 17.3 (question 145): "I owe Jay £20", the best day to pay, a reminder, "paid Jay"
] as const;

export type FeatureFlag = (typeof FEATURE_FLAGS)[number];

/** True only when `env[name]` is exactly '1'. */
export function featureOn(env: Env, name: FeatureFlag): boolean {
  return env[name] === '1';
}

/** Run 8 task 17.1: URGENT_NOTES_ENABLED (brain/urgent.ts). Off unless exactly '1'. */
export function urgentNotesOn(env: Env = process.env): boolean {
  return featureOn(env, 'URGENT_NOTES_ENABLED');
}

/** Run 8 task 17.3: OWE_ENABLED (brain/oweTurn.ts). Off unless exactly '1'. */
export function oweOn(env: Env = process.env): boolean {
  return featureOn(env, 'OWE_ENABLED');
}

/** Task 9.5 defaults: product finds per person per day, grocery price lookups per person per day, Parallel requests per day in all. */
export const SEARCH_LIMIT_DEFAULTS = {
  SEARCH_PER_PERSON_DAY: 5,
  PRICE_LOOKUPS_PER_PERSON_DAY: 20,
  PARALLEL_DAILY_CEILING: 500,
} as const;

export type SearchLimitName = keyof typeof SEARCH_LIMIT_DEFAULTS;
export type SearchLimits = Record<SearchLimitName, number>;

/** The largest value any search limit takes from the environment; above it the default applies. */
export const SEARCH_LIMIT_MAX = 100_000;

/**
 * The search limits: each env value that is a plain whole number from 0 to SEARCH_LIMIT_MAX overrides its default ('0' turns that kind
 * of search off). FAIL-SAFE: anything else (unset, '', '5.5', '-1', '1e3', 'lots', too large) keeps the default; it is never read as
 * "no limit".
 */
export function searchLimits(env: Env): SearchLimits {
  const read = (name: SearchLimitName): number => {
    const raw = env[name]?.trim();
    if (!raw || !/^\d{1,6}$/.test(raw)) return SEARCH_LIMIT_DEFAULTS[name];
    const n = Number(raw);
    return n <= SEARCH_LIMIT_MAX ? n : SEARCH_LIMIT_DEFAULTS[name];
  };
  return {
    SEARCH_PER_PERSON_DAY: read('SEARCH_PER_PERSON_DAY'),
    PRICE_LOOKUPS_PER_PERSON_DAY: read('PRICE_LOOKUPS_PER_PERSON_DAY'),
    PARALLEL_DAILY_CEILING: read('PARALLEL_DAILY_CEILING'),
  };
}
