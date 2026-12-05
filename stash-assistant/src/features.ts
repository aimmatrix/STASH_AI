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
  'BANK_REQUIRED',         // run 8, 18.1 (question 144): Stash works only with a linked bank; the grace period for a link that stops working
  'OPEN_CHAT_ENABLED',     // beta: questions the rules were not written for go to the guarded model with the engine's facts; any shopping wording reaches search (brain/openChat.ts)
  'PLAN_AUTO_ENABLED',     // run 8, 18.2 (question 165): small category plan moves made at the Sunday review without asking (needs CATEGORY_PLAN_ENABLED)
  'TYPING_ENABLED',        // the "Stash is typing…" bubble on iMessage and WhatsApp while a reply is worked out (transport/presence.ts)
  'REACTIONS_ENABLED',     // a tapback / emoji reaction on a few clear texts ("thanks", "lol", "got paid"): iMessage only, Twilio can't (brain/reaction.ts)
  'ACCOUNT_MASK_ENABLED',  // run 10 open item C1 (task 27.6, owner question 7): keep each Plaid account's last digits so a transfer to an own account number is not spending (bank/plaid.ts)
  'BALANCE_ENABLED',       // "what's my balance": each linked account's balance, kept at link and refreshed at each bank sync (bank/balances.ts, brain/balanceTurn.ts)
  'SEND_MONEY_ENABLED',    // owner question 1 (16 Nov 2026): "send £20 to Jay" from the chat, approved by the person at their own bank through Plaid Payment Initiation (brain/sendMoneyTurn.ts)
  'HOME_COUNTRY_ENABLED',  // owner request (17 Nov 2026): the country a person lives in (assumed from their bank's currency, asked once, saved) decides where Stash searches (bank/markets.ts, brain/homeTurn.ts)
  'NORTH_AMERICA_BANKS_ENABLED', // owner request (17 Nov 2026): Canadian and US banks through Plaid; Canada and the US can be picked at signup and in the chat (bank/countries.ts countryList)
  'SEND_LATER_ENABLED',    // owner request (17 Nov 2026): "send £20 to Jay tomorrow at 11am": the approval link is texted at that time (brain/sendLater.ts; needs SEND_MONEY_ENABLED)
  'REQUESTS_ENABLED',      // owner request (19 Nov 2026): "request £20" makes a pay link, "my pay QR" shows a QR code of the person's pay page (brain/requestTurn.ts; needs SPLIT_ENABLED)
  'GROUP_REQUEST_ENABLED', // owner request (23 Nov 2026): "request £5 each for football" makes ONE link many people pay and mark paid (brain/groupRequestTurn.ts; needs REQUESTS_ENABLED)
  'PAY_WITH_STASH_ENABLED', // owner request (24 Nov 2026): "Pay with Stash" on a pay page: a ready message for iMessage / WhatsApp that sets the payment up in the chat (brain/payLinkTurn.ts; needs SEND_MONEY_ENABLED)
  'CORE_THREE_ENABLED',    // owner decision (23 Nov 2026): launch with three core features: the welcome, sign-up and HELP name only send money, get paid and know where you stand (copy/linking.ts, brain/linking.ts)
  'CONVO_MEMORY_ENABLED',  // owner request (2 Dec 2026): a follow-up or an inline reply is completed from the chat into the full sentence its action reads, checked in code (brain/carryOn.ts; needs a model)
  'SEND_QUICK_ENABLED',    // owner request (2 Dec 2026): a send to a saved person skips "Reply YES": straight to the approval link, which names who it pays (brain/sendMoneyTurn.ts toSaved; needs SEND_MONEY_ENABLED)
  'STYLE_MATCH_ENABLED',   // owner request (3 Dec 2026): a model-written reply follows how the person texts (relaxed or tidy), read by rules from their own recent texts, when they have set no tone themselves (brain/styleMatch.ts)
  'SAFE_TO_SPEND_ENABLED', // owner request (3 Dec 2026): the week so far at sign-up, the Monday 09:00 week message, a kinder over-the-day note and a going-out figure from their own spending (brain/safeToSpend.ts, copy/safeToSpend.ts)
  'PEOPLE_MONEY_ENABLED',  // owner (3 Dec 2026): money from people, when it is more than the pay Stash counts, is asked about once and planned on a quiet month (engine/income.ts PEOPLE_MONEY_RULE, brain/peopleMoney.ts)
  'NOTIFY_PREFS_ENABLED',  // owner request (3 Dec 2026): the person picks which messages Stash sends by itself, and can ask for a text each time money comes in (brain/notifyTurn.ts, brain/moneyInNote.ts)
  'UK_BANKS_ONLY',         // owner request (3 Dec 2026): every new person banks in the UK, whatever country their number is from: no country question, no "reply 2 for Nigeria" (bank/countries.ts countryList)
  'GOAL_PLAN_ENABLED',     // owner request (4 Dec 2026): a saving goal is a plan inside the week: offered at sign-up and in HELP, read back with the new daily figure, named in the Monday message and the over-the-day note, and paid in on Sunday only from what the week kept (brain/goalPlan.ts, copy/goalPlan.ts; needs SAFE_TO_SPEND_ENABLED)
  'NOTICING_ENABLED',      // owner request (5 Dec 2026): Stash notices habits in a person's own payments (a rhythm, small payments that add up, a big day, the week after payday, a kind creeping up, bank charges), says one about once a week and lists them when asked (brain/noticing.ts, brain/noticingTurn.ts, copy/noticing.ts)
] as const;

export type FeatureFlag = (typeof FEATURE_FLAGS)[number];

/** True only when `env[name]` is exactly '1'. */
export function featureOn(env: Env, name: FeatureFlag): boolean {
  return env[name] === '1';
}

/**
 * BALANCE_ENABLED (bank/balances.ts): balances are kept on the bank record and "what's my balance" gets them. Off unless exactly '1':
 * unset, no balance is stored, no provider is asked for one, and the words go where they always went.
 */
export function balanceOn(env: Env = process.env): boolean {
  return featureOn(env, 'BALANCE_ENABLED');
}

/**
 * HOME_COUNTRY_ENABLED (bank/markets.ts, brain/homeTurn.ts): Stash searches in the country the person lives in, assumed from their
 * bank's currency until they say. Off unless exactly '1': unset, nothing is asked, nothing is saved and every search is where it was.
 */
export function homeCountryOn(env: Env = process.env): boolean {
  return featureOn(env, 'HOME_COUNTRY_ENABLED');
}

/**
 * NORTH_AMERICA_BANKS_ENABLED (bank/countries.ts countryList, bank/plaid.ts): Canada and the US can be picked, and their banks link
 * through Plaid in dollars. Off unless exactly '1': unset, the country question, the signup page and every Plaid request are exactly as
 * before (the UK and Nigeria only) and the server refuses CA and US.
 */
export function northAmericaBanksOn(env: Env = process.env): boolean {
  return featureOn(env, 'NORTH_AMERICA_BANKS_ENABLED');
}

/**
 * UK_BANKS_ONLY (bank/countries.ts countryList, brain/linking.ts startBankOnboarding): the UK is the only country anyone can bank in,
 * whatever their number (a +234 or +1 number links UK banks in pounds). It wins over NORTH_AMERICA_BANKS_ENABLED. Off unless exactly '1':
 * unset, the phone prefix guesses the country and the country question is exactly as before. Anyone already in keeps their country.
 */
export function ukBanksOnly(env: Env = process.env): boolean {
  return featureOn(env, 'UK_BANKS_ONLY');
}

/** SEND_MONEY_ENABLED (brain/sendMoneyTurn.ts). Off unless exactly '1'. */
export function sendMoneyOn(env: Env = process.env): boolean {
  return featureOn(env, 'SEND_MONEY_ENABLED');
}

/** REQUESTS_ENABLED (brain/requestTurn.ts, server/requestRoutes.ts): only with SPLIT_ENABLED too (it uses the payback details). */
export function requestsOn(env: Env = process.env): boolean {
  return featureOn(env, 'SPLIT_ENABLED') && featureOn(env, 'REQUESTS_ENABLED');
}

/**
 * GROUP_REQUEST_ENABLED (brain/groupRequestTurn.ts, server/requestRoutes.ts): the group link, "one link, many payers". Only with
 * requestsOn() too (it is a pay request with a name list). Off: every group wording is read exactly as before and a group request page
 * (made while it was on) is the dead-link page.
 */
export function groupRequestsOn(env: Env = process.env): boolean {
  return requestsOn(env) && featureOn(env, 'GROUP_REQUEST_ENABLED');
}

/**
 * PAY_WITH_STASH_ENABLED (owner request, 24 Nov 2026): a pay page (a request, a group link, a split) ends with "Pay with Stash": a message
 * ready to send to Stash on iMessage or WhatsApp. Stash reads the page's link in it and sets the payment up from the page's own record
 * (never from the words typed), so the payer only replies YES and approves it in their bank. Only with SEND_MONEY_ENABLED too.
 */
export function payWithStashOn(env: Env = process.env): boolean {
  return sendMoneyOn(env) && featureOn(env, 'PAY_WITH_STASH_ENABLED');
}

/**
 * CORE_THREE_ENABLED (owner decision, 23 Nov 2026): Stash launches with three core features (send money, get paid, know where you stand).
 * On: the welcome lists at most those three (copy/linking.ts introFeatures), sign-up sends one first look and ends with no goal question,
 * no subscriptions list and no third message (brain/linking.ts sendCoreFirstLook; the subscription reminder question is that message's
 * last line, owner 24 Nov 2026), and HELP leads with the same three (copy/replies.ts
 * coreHelp). Nothing is switched off: goals, budgets and the rest still answer when a person asks for them. Off unless exactly '1':
 * unset, every reply, page and stored field is exactly as before.
 */
export function coreThreeOn(env: Env = process.env): boolean {
  return featureOn(env, 'CORE_THREE_ENABLED');
}

/**
 * SAFE_TO_SPEND_ENABLED (owner request, 3 Dec 2026): the weekly amount and the daily safe-to-spend figure are said up front and kept in
 * front of the person. On:
 *   - sign-up's first look (core mode) is the week so far, the next pay, what is coming out, the week's amount and a day's, and one tip;
 *   - every Monday at 09:00 one message says the new week's amount and roughly a day's (scheduler.ts weekStart);
 *   - the over-the-day note says what changes and that they are still on track, when they are (copy/safeToSpend.ts overAlert);
 *   - "I'm going out tonight" gets a figure worked from what their days out have cost over the last three months, capped so the other
 *     days and every bill stay covered (brain/safeToSpend.ts outingPlan).
 * Every figure is the engine's. Off unless exactly '1': unset, every message, slot and stored field is exactly as before.
 */
export function safeToSpendOn(env: Env = process.env): boolean {
  return featureOn(env, 'SAFE_TO_SPEND_ENABLED');
}

/**
 * GOAL_PLAN_ENABLED (owner request, 4 Dec 2026: "the goal set up a plan to help them reach it", using the weekly and daily safe-to-spend
 * figures). Goals were never switched off (a person could always text "save £500 for a holiday"), but nothing offered one and the week's
 * own messages never named it. On, with SAFE_TO_SPEND_ENABLED:
 *   - sign-up's first look and HELP say how to start one, and a reply model may say so too (brain/prompt.ts GOAL_START_RULE);
 *   - the plan read back at set-up says the new daily figure beside the weekly one, and the "it's on" reply says when the money goes in;
 *   - the Monday message names the goal: what is saved, what goes in on Sunday, and whether it is on track for its date;
 *   - the over-the-day note says what going over does to this week's goal money (nothing, while the week still holds);
 *   - on Sunday a goal is paid only from what the week kept: going over the week comes out of that week's goal money first, and the
 *     review says what went in (engine/goals.ts settleGoals). Unset, a goal gets its weekly amount whatever was spent, as before.
 * Every figure is the engine's. Off unless exactly '1' (and SAFE_TO_SPEND_ENABLED=1): unset, every message and stored figure is as before.
 */
export function goalPlanOn(env: Env = process.env): boolean {
  return safeToSpendOn(env) && featureOn(env, 'GOAL_PLAN_ENABLED');
}

/**
 * PEOPLE_MONEY_ENABLED (owner, 3 Dec 2026: their own account, money from family at no fixed time, was planned at £0 and asked a question
 * whose "yes" changed nothing). On: when the money people send is more than the pay Stash counts, ONE question asks whether to plan the
 * week on it ("... Want me to plan your week on about £700 a month from them?"), in place of "Is there money I'm missing?" at sign-up
 * and of the question per person; a yes plans on the lowest of the last three full months of it (engine/income.ts PEOPLE_MONEY_RULE). Off unless exactly '1':
 * unset, no such question exists and an answer already given is not read.
 */
export function peopleMoneyOn(env: Env = process.env): boolean {
  return featureOn(env, 'PEOPLE_MONEY_ENABLED');
}

/**
 * NOTIFY_PREFS_ENABLED (owner request, 3 Dec 2026: "customize the notifications you want to receive"): the person chooses, in their own
 * words, which messages Stash sends by itself (brain/notifyTurn.ts):
 *   - "text me every time money comes in" turns on a new note for each payment in (brain/moneyInNote.ts), and while it is on their bank
 *     is read at 08:00, 18:00 and 20:30 as well as 13:00, so the note is hours behind at most;
 *   - "I don't want weekly updates about my safe to spend, I want daily ones" turns the Monday week message off and the morning figure on;
 *   - the Sunday recap, the over-the-day note, the big-bill heads-up and the subscription reminder can each be turned off and on;
 *   - "my notifications" lists what is on and off;
 *   - a new person is told at sign-up, in the first look (copy/notify.ts CHOOSE_AT_SIGNUP), and HELP names it.
 * A message about their bank link, a payment problem or their free period is never switched off here. Off unless exactly '1': unset,
 * every message, slot, bank read and stored field is exactly as before.
 */
export function notifyPrefsOn(env: Env = process.env): boolean {
  return featureOn(env, 'NOTIFY_PREFS_ENABLED');
}

/**
 * NOTICING_ENABLED (owner request, 5 Dec 2026: "a brain for the Stash assistant… picking up little habits, little things they wouldn't
 * notice about their finances… like a personal accountant"). On:
 *   - Stash works out, by rules, what stands out in the person's own payments (brain/noticing.ts): a kind of spending on a rhythm
 *     ("you eat out about every 2 weeks, around £35 a time"), small payments at one place that add up, the weekday or weekend that
 *     costs most, the week after payday, a kind of spending up (or down) three months running, and what their bank took in fees;
 *   - about once a week, Wednesday to Saturday, ONE of them not said before goes in the day's one message (scheduler.ts noticedPart),
 *     with what it comes to in a month and a year; a person can turn these off ("stop the habit texts", brain/notifyPrefs.ts 'noticed');
 *   - "what have you noticed", "my habits" list them (brain/noticingTurn.ts);
 *   - a reply model is given the same notices as facts, so "how do I spend less" is answered from their own habits (brain/openChat.ts).
 * Every figure is a sum, a count or a middle value of their own payments; no model call is added. Off unless exactly '1': unset,
 * every message, reply, slot and stored field is exactly as before.
 */
export function noticingOn(env: Env = process.env): boolean {
  return featureOn(env, 'NOTICING_ENABLED');
}

/** STYLE_MATCH_ENABLED (brain/styleMatch.ts): replies follow how the person texts. Off unless exactly '1'. */
export function styleMatchOn(env: Env = process.env): boolean {
  return featureOn(env, 'STYLE_MATCH_ENABLED');
}

/** SEND_LATER_ENABLED (brain/sendLater.ts): only with SEND_MONEY_ENABLED too. Off unless exactly '1'. */
export function sendLaterOn(env: Env = process.env): boolean {
  return sendMoneyOn(env) && featureOn(env, 'SEND_LATER_ENABLED');
}

/**
 * SEND_QUICK_ENABLED (owner request, 2 Dec 2026; brain/sendMoneyTurn.ts toSaved): a send to a SAVED person skips the "Reply YES"
 * read-back. "send Juju £20" (or the account picked from "Which Juju?") goes straight to the approval link, which names the person on the
 * account, their bank and the last four digits, so a wrong pick is seen before anything is approved. Someone new, a name matched only by
 * a typo, and "Pay with Stash" keep their read-back. Only with SEND_MONEY_ENABLED too. Off unless exactly '1'.
 */
export function sendQuickOn(env: Env = process.env): boolean {
  return sendMoneyOn(env) && featureOn(env, 'SEND_QUICK_ENABLED');
}

/** The most one payment from the chat may be, in pounds, when no valid SEND_MONEY_MAX is set. */
export const SEND_MONEY_MAX_DEFAULT_POUNDS = 250;
/** The highest SEND_MONEY_MAX the environment may set, in pounds; above it the default applies. */
export const SEND_MONEY_MAX_CEILING_POUNDS = 10_000;

/**
 * SEND_MONEY_MAX: the most one payment from the chat may be, in whole pounds, 1 to SEND_MONEY_MAX_CEILING_POUNDS. FAIL-SAFE: anything
 * else (unset, '', '0', '250.50', '-1', 'lots', too large) keeps the default; a typo never lifts the cap. Returned in pence.
 */
export function sendMoneyMaxMinor(env: Env = process.env): number {
  const raw = env.SEND_MONEY_MAX?.trim();
  const n = raw && /^\d{1,5}$/.test(raw) ? Number(raw) : NaN;
  const pounds = n >= 1 && n <= SEND_MONEY_MAX_CEILING_POUNDS ? n : SEND_MONEY_MAX_DEFAULT_POUNDS;
  return pounds * 100;
}

/** The most payments one person may set up from the chat in a rolling 24 hours (hardening B4) when no valid SEND_MONEY_PER_DAY is set. */
export const SEND_MONEY_PER_DAY_DEFAULT = 3;
/** The highest SEND_MONEY_PER_DAY the environment may set; above it the default applies. */
export const SEND_MONEY_PER_DAY_CEILING = 20;

/**
 * SEND_MONEY_PER_DAY: the day's limit of payments set up from the chat, a whole number 1 to SEND_MONEY_PER_DAY_CEILING, for testing on
 * the demo account (like SPLITS_PER_DAY). FAIL-SAFE: anything else (unset, '', '0', '3.5', 'lots', too large) keeps the default.
 */
export function sendMoneyPerDay(env: Env = process.env): number {
  const raw = env.SEND_MONEY_PER_DAY?.trim();
  const n = raw && /^\d{1,2}$/.test(raw) ? Number(raw) : NaN;
  return n >= 1 && n <= SEND_MONEY_PER_DAY_CEILING ? n : SEND_MONEY_PER_DAY_DEFAULT;
}

// Hardening B4 (DAT-4): a total in pounds over a rolling 24 hours, and a lower cap for a payee saved under 24 hours ago. The same style
// as SEND_MONEY_MAX: whole pounds, 1 to the ceiling; FAIL-SAFE: anything else keeps the default, so a typo never lifts a cap.
/** The most the chat may send in total in a rolling 24 hours, in pounds, when no valid SEND_MONEY_DAY_MAX is set. */
export const SEND_MONEY_DAY_MAX_DEFAULT_POUNDS = 500;
/** The most a payee saved under 24 hours ago may be sent in total in that time, in pounds, when no valid SEND_MONEY_NEW_PAYEE_MAX is set. */
export const SEND_MONEY_NEW_PAYEE_MAX_DEFAULT_POUNDS = 100;
/** The highest SEND_MONEY_DAY_MAX / SEND_MONEY_NEW_PAYEE_MAX the environment may set, in pounds; above it the default applies. */
export const SEND_MONEY_LIMIT_CEILING_POUNDS = 10_000;

function wholePoundsMinor(raw: string | undefined, fallback: number): number {
  const v = raw?.trim();
  const n = v && /^\d{1,5}$/.test(v) ? Number(v) : NaN;
  return (n >= 1 && n <= SEND_MONEY_LIMIT_CEILING_POUNDS ? n : fallback) * 100;
}

/** SEND_MONEY_DAY_MAX in pence (rolling 24 hours, every payment set up that did not fail counts). */
export function sendMoneyDayMaxMinor(env: Env = process.env): number {
  return wholePoundsMinor(env.SEND_MONEY_DAY_MAX, SEND_MONEY_DAY_MAX_DEFAULT_POUNDS);
}

/** SEND_MONEY_NEW_PAYEE_MAX in pence: the total to a payee saved under 24 hours ago (their first payment included). */
export function sendMoneyNewPayeeMaxMinor(env: Env = process.env): number {
  return wholePoundsMinor(env.SEND_MONEY_NEW_PAYEE_MAX, SEND_MONEY_NEW_PAYEE_MAX_DEFAULT_POUNDS);
}

/**
 * Hardening B4 (DAT-4): one start-up line naming every send-money limit whose value in force is not the default (names and the value
 * in force only; a setting that does not read keeps its default and so is not named). Null when every one is the default.
 */
export function sendMoneyLimitNote(env: Env = process.env): string | null {
  const odd: string[] = [];
  if (sendMoneyMaxMinor(env) !== SEND_MONEY_MAX_DEFAULT_POUNDS * 100) odd.push(`SEND_MONEY_MAX=${sendMoneyMaxMinor(env) / 100}`);
  if (sendMoneyPerDay(env) !== SEND_MONEY_PER_DAY_DEFAULT) odd.push(`SEND_MONEY_PER_DAY=${sendMoneyPerDay(env)}`);
  if (sendMoneyDayMaxMinor(env) !== SEND_MONEY_DAY_MAX_DEFAULT_POUNDS * 100) odd.push(`SEND_MONEY_DAY_MAX=${sendMoneyDayMaxMinor(env) / 100}`);
  if (sendMoneyNewPayeeMaxMinor(env) !== SEND_MONEY_NEW_PAYEE_MAX_DEFAULT_POUNDS * 100) odd.push(`SEND_MONEY_NEW_PAYEE_MAX=${sendMoneyNewPayeeMaxMinor(env) / 100}`);
  return odd.length ? `Send money limits not at their defaults: ${odd.join(', ')}` : null;
}

/** Run 8 task 17.1: URGENT_NOTES_ENABLED (brain/urgent.ts). Off unless exactly '1'. */
export function urgentNotesOn(env: Env = process.env): boolean {
  return featureOn(env, 'URGENT_NOTES_ENABLED');
}

/** Run 8 task 17.3: OWE_ENABLED (brain/oweTurn.ts). Off unless exactly '1'. */
export function oweOn(env: Env = process.env): boolean {
  return featureOn(env, 'OWE_ENABLED');
}

/** Run 8 task 18.1: BANK_REQUIRED (brain/bankRequired.ts). Off unless exactly '1'. */
export function bankRequiredOn(env: Env = process.env): boolean {
  return featureOn(env, 'BANK_REQUIRED');
}

/** Run 8 task 18.1: the grace period's length in days when no valid RELINK_GRACE_DAYS is set. */
export const RELINK_GRACE_DAYS_DEFAULT = 7;

/**
 * RELINK_GRACE_DAYS: a plain whole number from 1 to 90 (the most a UK consent lasts before the bank asks again); anything else (unset,
 * '', '0', '7.5', '-1', 'week', too large) keeps the default. FAIL-SAFE: never 0 (no grace at all) by a typo.
 */
export function relinkGraceDays(env: Env = process.env): number {
  const raw = env.RELINK_GRACE_DAYS?.trim();
  if (!raw || !/^\d{1,2}$/.test(raw)) return RELINK_GRACE_DAYS_DEFAULT;
  const n = Number(raw);
  return n >= 1 && n <= 90 ? n : RELINK_GRACE_DAYS_DEFAULT;
}

/**
 * Task 9.5 defaults: product finds per person per day, grocery price lookups per person per day, Parallel requests per day in all.
 * Spend caps (19 Nov 2026): SEARCH_PER_PERSON_DAY 4 (was 5). A heavy ordinary day is two finds; four leaves two spare, and at up to
 * about $0.0125 of model reading each (four = $0.05) a day of them still fits under MODEL_SPEND_PER_PERSON_DAY_USD with chat on top.
 */
export const SEARCH_LIMIT_DEFAULTS = {
  SEARCH_PER_PERSON_DAY: 4,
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

/**
 * Security run A4 defaults, each set so an ordinary search never meets it:
 *  - PARALLEL_PER_FIND_MAX: Parallel requests one find may make. 28 = the most the find pipeline makes today
 *    (search/pipeline.ts FIND_MAX_PARALLEL_REQUESTS; a test keeps the two equal).
 *  - PARALLEL_PER_LOOKUP_MAX: Parallel requests one grocery lookup may make (it makes one search and one extract).
 *  - PARALLEL_PER_MINUTE: Parallel requests a minute for the whole service (Parallel's own limit is 600).
 *  - FINDS_IN_FLIGHT_PER_PERSON: finds one person may have running at once (a find takes up to 40 s).
 *  - FIND_REFUNDS_PER_PERSON_DAY / LOOKUP_REFUNDS_PER_PERSON_DAY: failed searches given back per person per UTC day; after that a
 *    failed search stays spent. 6 lookups = one whole basket (prices/lookup.ts BASKET_SEARCH_MAX).
 *  - PARALLEL_PER_PERSON_DAY: Parallel requests one person's searches may make in a UTC day, never given back (a refund gives the
 *    search back, not the requests it spent). 150 = five heavy finds (24 requests each) and thirty lookup requests: more than a full
 *    ordinary day, and less than a third of PARALLEL_DAILY_CEILING, so no one person can use the service's day up.
 *  - PARALLEL_PER_NEW_PERSON_DAY: the same, for an account in its first 24 hours (search/quota.ts NEW_ACCOUNT_HOURS). 90 = the 5
 *    finds a day anyone had when it was set (SEARCH_PER_PERSON_DAY is 4 since 19 Nov 2026) at what a find really uses (11 to 15
 *    requests each, measured live: run 8's 100 for 9 finds and the 17 Nov 2026 check's 58 for 4) with a basket of
 *    lookups on top, so a new person never meets it; a batch of accounts made to use the service's day up still gets far less out
 *    of each one. (60, the first value, would have cut a new person's fifth find.)
 */
export const SEARCH_GUARD_DEFAULTS = {
  PARALLEL_PER_FIND_MAX: 28,
  PARALLEL_PER_LOOKUP_MAX: 2,
  PARALLEL_PER_MINUTE: 120,
  FINDS_IN_FLIGHT_PER_PERSON: 2,
  FIND_REFUNDS_PER_PERSON_DAY: 3,
  LOOKUP_REFUNDS_PER_PERSON_DAY: 6,
  PARALLEL_PER_PERSON_DAY: 150,
  PARALLEL_PER_NEW_PERSON_DAY: 90,
} as const;

export type SearchGuardName = keyof typeof SEARCH_GUARD_DEFAULTS;
export type SearchGuardLimits = Record<SearchGuardName, number>;

/**
 * The security run's search limits, read exactly as searchLimits reads its own: a plain whole number from 0 to SEARCH_LIMIT_MAX
 * overrides ('0' turns that kind off). FAIL-SAFE: anything else keeps the default; it is never read as "no limit".
 */
export function searchGuardLimits(env: Env): SearchGuardLimits {
  const out = {} as SearchGuardLimits;
  for (const name of Object.keys(SEARCH_GUARD_DEFAULTS) as SearchGuardName[]) {
    const raw = env[name]?.trim();
    const n = raw && /^\d{1,6}$/.test(raw) ? Number(raw) : NaN;
    out[name] = Number.isSafeInteger(n) && n <= SEARCH_LIMIT_MAX ? n : SEARCH_GUARD_DEFAULTS[name];
  }
  return out;
}

// ---------------------------------------------------------------------------
// Security run S2.1: only confirmed providers are ever called (PROVIDER_GUARD=1)
// ---------------------------------------------------------------------------

/** The outside providers CONFIRMED_PROVIDERS can name: the model providers (LLM_PROVIDERS names) and Parallel search. */
export const GUARDED_PROVIDERS = ['claude', 'openai', 'gemini', 'xai', 'parallel'] as const;
export type GuardedProvider = (typeof GUARDED_PROVIDERS)[number];

/** PROVIDER_GUARD: on only when exactly '1'. Off, every provider with a key is used exactly as before the security run. */
export function providerGuardOn(env: Env = process.env): boolean {
  return env.PROVIDER_GUARD === '1';
}

/**
 * CONFIRMED_PROVIDERS: the comma list of providers the owner has checked the terms of ('xai', 'xai,parallel'). Names are trimmed and
 * read in any case; anything that is not a GUARDED_PROVIDERS name is ignored.
 * FAIL-SAFE (calling a provider): unset, empty or unreadable means NO provider is confirmed.
 */
export function confirmedProviders(env: Env = process.env): Set<GuardedProvider> {
  const raw = typeof env.CONFIRMED_PROVIDERS === 'string' ? env.CONFIRMED_PROVIDERS : '';
  const names = raw.split(',').map((s) => s.trim().toLowerCase());
  return new Set(names.filter((s): s is GuardedProvider => (GUARDED_PROVIDERS as readonly string[]).includes(s)));
}

/**
 * May this provider be called? Always with PROVIDER_GUARD off (the base behaviour); with it on, only when CONFIRMED_PROVIDERS names it.
 * FAIL-SAFE (calling a provider): with the guard on, a doubt is "not confirmed", and the caller answers as if it had no key.
 */
export function providerAllowed(env: Env, provider: GuardedProvider): boolean {
  return !providerGuardOn(env) || confirmedProviders(env).has(provider);
}

/**
 * SECRET_GUARD_ENABLED (security run S2.2): a card number, PIN, password or one-time code typed in chat is replaced in the inbox by a
 * placeholder and answered with one fixed line (brain/secretTurn.ts). Hardening C23 (rig T5 SEC-1, SEC-3, SEC-4): ON by default; only
 * exactly '0' turns it off. The masking of such text in every model payload (brain/modelSafe.ts) is always on.
 */
export function secretGuardOn(env: Env = process.env): boolean {
  return env['SECRET_GUARD_ENABLED']?.trim() !== '0';
}

// ---------------------------------------------------------------------------
// Guardrails stream B: limits on model calls (src/brain/modelQuota.ts). Every model provider (Grok, OpenAI, Claude, Gemini).
// ---------------------------------------------------------------------------

/**
 * Spend caps (19 Nov 2026): the request counts below are a backstop; the money ceilings further down are the real brake. Measured
 * on gemini-3.1-flash-lite ($0.25 per 1M input tokens, $1.50 per 1M output): an open reply about $0.0013 to $0.0025 (5,000 to
 * 10,000 input tokens), a classify about $0.0004 (1,400), one product find up to about $0.0125 (up to 21 calls, about 50,000 tokens
 * in all), a photo read about $0.001 to $0.0015 (2,000 to 4,000).
 *
 * A heavy ordinary day for one person: about 30 texts, a third reaching the model (10 x (classify + reply) = about 25 calls), two
 * finds (42 calls), three photos (3 calls) and a basket of grocery lookups (about 20 calls): about 90 calls.
 *  - MODEL_CALLS_PER_PERSON_DAY 150: that heavy day (about 90) with room, and a day of SEARCH_PER_PERSON_DAY finds (4 x 21 = 84)
 *    with 25 chat calls and a basket on top (about 130) still fits. Was 400.
 *  - MODEL_IMAGES_PER_PERSON_DAY 10: three photos is a heavy day; ten leaves room for a few receipts and screenshots. Was 20.
 *  - MODEL_CALLS_PER_PERSON_MINUTE 50: one find makes up to 21 calls (one search reading and up to 20 page reads) in about 40
 *    seconds and two finds may run at once (42), so 50 leaves room for those and a basket price or a text in the same minute. Was 60.
 *  - MODEL_DAILY_CEILING 10000: provider requests for the whole service in a UTC day (people, the scheduler and bank sync together).
 *    MODEL_DAILY_SPEND_USD's $5 is about 80 heavy days at about 90 calls each (7,200) plus the scheduler and bank sync, so 10,000
 *    stops the service only when the calls are unusually cheap ones; the money ceiling is what stops it first. Was 20000.
 */
export const MODEL_LIMIT_DEFAULTS = {
  MODEL_CALLS_PER_PERSON_DAY: 150,
  MODEL_IMAGES_PER_PERSON_DAY: 10,
  MODEL_CALLS_PER_PERSON_MINUTE: 50,
  MODEL_DAILY_CEILING: 10_000,
} as const;

export type ModelLimitName = keyof typeof MODEL_LIMIT_DEFAULTS;
export type ModelLimits = Record<ModelLimitName, number>;

/** The largest value any model limit takes from the environment; above it the default applies. */
export const MODEL_LIMIT_MAX = 1_000_000;

/**
 * The model limits: each env value that is a plain whole number from 0 to MODEL_LIMIT_MAX overrides its default ('0' allows none of
 * that kind). FAIL-SAFE: anything else (unset, '', '5.5', '-1', '1e3', 'lots', too large) keeps the default; never "no limit".
 */
export function modelLimits(env: Env): ModelLimits {
  const out = {} as ModelLimits;
  for (const name of Object.keys(MODEL_LIMIT_DEFAULTS) as ModelLimitName[]) {
    const raw = env[name]?.trim();
    const n = raw && /^\d{1,7}$/.test(raw) ? Number(raw) : NaN;
    out[name] = Number.isSafeInteger(n) && n <= MODEL_LIMIT_MAX ? n : MODEL_LIMIT_DEFAULTS[name];
  }
  return out;
}

// ---------------------------------------------------------------------------
// Spend caps (19 Nov 2026): the model's estimated cost, in US dollars, per person and for the whole service per UTC day
// (src/brain/modelQuota.ts). Estimated from each answer's real token counts (brain/modelPrices.ts).
// ---------------------------------------------------------------------------

/**
 * Defaults, in US dollars a UTC day (figures as in MODEL_LIMIT_DEFAULTS above):
 *  - MODEL_SPEND_PER_PERSON_DAY_USD 0.10. A heavy ordinary day: 10 texts reaching the model at about $0.003 each (classify $0.0004 +
 *    reply up to $0.0025) = $0.03, two finds at up to $0.0125 = $0.025, three photos at up to $0.0015 = $0.0045: about $0.06, so
 *    $0.10 leaves two thirds again of room (a day of four finds is about $0.085 and still fits). The ceiling is checked before each
 *    call and the answer that crosses it is still delivered, so the most one person can cost is $0.10 plus the calls already in
 *    flight when it is crossed: at most two finds' page reads (about $0.025) and a reply, about $0.13 in all, under $0.15.
 *  - MODEL_DAILY_SPEND_USD 5. The owner's emergency brake, not a growth limit: about 80 people having a heavy day ($5 / $0.06), or
 *    about 40 people each hammering it to their own ceiling, with the scheduler and bank sync on top (a few cents a day). The one
 *    operator line at 80% goes at $4: time to raise it, or to look at who is using the day up, before the model stops for everyone.
 *    The last fifth ($1) is kept for people who have made under RESERVE_LIGHT_CALLS calls that day (brain/modelQuota.ts).
 * '0' turns the model off for that scope (a kill switch): for every person with MODEL_SPEND_PER_PERSON_DAY_USD=0, for the whole
 * service with MODEL_DAILY_SPEND_USD=0. The rules and the templates still answer.
 */
export const MODEL_SPEND_DEFAULTS = {
  MODEL_SPEND_PER_PERSON_DAY_USD: 0.1,
  MODEL_DAILY_SPEND_USD: 5,
} as const;

export type ModelSpendName = keyof typeof MODEL_SPEND_DEFAULTS;
/** The spend ceilings in billionths of a US dollar (nano-dollars, the unit brain/modelPrices.ts estimates in). */
export type ModelSpendLimits = Record<ModelSpendName, number>;

/** The largest value a spend ceiling takes from the environment, in US dollars; above it the default applies. */
export const MODEL_SPEND_MAX_USD = 100_000;

/**
 * The spend ceilings, in nano-dollars. Each env value that is a plain decimal number of dollars ('0.05', '2', '12.5'; at most six
 * decimal places) from 0 to MODEL_SPEND_MAX_USD overrides its default; '0' allows no model at all for that scope. FAIL-SAFE: anything
 * else (unset, '', '-1', '1e3', '$5', '.5', '5,00', 'lots', too large) keeps the default; it is never read as "no limit".
 */
export function modelSpendLimits(env: Env): ModelSpendLimits {
  const out = {} as ModelSpendLimits;
  for (const name of Object.keys(MODEL_SPEND_DEFAULTS) as ModelSpendName[]) {
    const raw = env[name]?.trim();
    const n = raw && /^\d{1,6}(\.\d{1,6})?$/.test(raw) ? Number(raw) : NaN;
    const usd = Number.isFinite(n) && n >= 0 && n <= MODEL_SPEND_MAX_USD ? n : MODEL_SPEND_DEFAULTS[name];
    out[name] = Math.round(usd * 1e9);
  }
  return out;
}
