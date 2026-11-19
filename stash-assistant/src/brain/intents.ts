// Intent helpers shared by the rules parser, the LLM client and the router:
// a zod schema for the Intent union (LLM JSON is validated against it), a category
// guesser for logged cash, and the plain-words labels used by "Did you mean...".
import { z } from 'zod';
import type { Category, Intent } from '../types';
import { money } from '../copy/format';
import { currentCurrency, formatExact, threshold } from '../money';
import { featureOn } from '../features';

const CATEGORIES = [
  'Food', 'Transport', 'Housing', 'Bills', 'Shopping', 'Entertainment', 'Health', 'Subscriptions', 'Savings', 'Other',
] as const;

/** Optional text field that tolerates null from a model and drops it. */
const optText = z.string().nullish().transform((v) => v ?? undefined);
// The largest amount a user can type: per currency (THRESHOLDS.amount_cap), read when the model's JSON is checked, inside the user's currency.
const pence = z.number().int().positive().refine((n) => n <= threshold('amount_cap', currentCurrency()), 'too large');
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

// The run 7 intents (types.ts IntentRun7: find, basket_items, split_*, plan_build, category_status, suggestions, runway) are deliberately
// NOT listed here: a model answer naming one fails parseIntent and counts as "the model gave nothing", the same as 'unknown' today.
// The task that wires each intent adds it here, with its own checks.
export const IntentSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('answer'), questionId: optText, optionKey: optText, freeText: optText }),
  z.object({ type: z.literal('spend_today') }),
  z.object({ type: z.literal('week_status') }),
  z.object({ type: z.literal('upcoming_bills') }),
  z.object({
    type: z.literal('log_spend'),
    amount: pence,
    label: optText,
    category: z.enum(CATEGORIES).nullish().transform((v) => v ?? undefined),
  }),
  z.object({
    type: z.literal('set_goal'),
    name: optText,
    target: pence.nullish().transform((v) => v ?? undefined),
    targetDate: day.nullish().transform((v) => v ?? undefined),
  }),
  z.object({ type: z.literal('confirm') }),
  z.object({ type: z.literal('decline') }),
  z.object({ type: z.literal('goals_list') }),
  z.object({ type: z.literal('goal_add_money'), goalName: optText, amount: pence }),
  z.object({ type: z.literal('daily_on') }),
  z.object({ type: z.literal('daily_off') }),
  z.object({ type: z.literal('pause') }),
  z.object({ type: z.literal('resume') }),
  z.object({ type: z.literal('explain') }),
  z.object({ type: z.literal('help') }),
  z.object({ type: z.literal('smalltalk') }),
  z.object({ type: z.literal('unknown') }),
  // Quality push (17 Nov 2026, the memory/voice builder): how they want replies, for wording the rules do not read. Review fix 1
  // (finding 3): ONLY the fixed fields and values (brain/replyStyle.ts ReplyStyle); a value outside them fails the schema (the text is
  // then an ordinary message) and an unknown key (an old "note") is dropped. Nothing free-text: callMe passes callMeName (one word).
  z.object({
    type: z.literal('style_pref'),
    detail: z.enum(['short', 'normal', 'detailed']).nullish().transform((v) => v ?? undefined),
    emoji: z.boolean().nullish().transform((v) => v ?? undefined),
    callMe: z.string().max(40).nullish().transform((v) => v ?? undefined),
    pence: z.boolean().nullish().transform((v) => v ?? undefined),
    bullets: z.boolean().nullish().transform((v) => v ?? undefined),
    tone: z.enum(['casual', 'blunt', 'formal', 'gentle']).nullish().transform((v) => v ?? undefined),
    simple: z.boolean().nullish().transform((v) => v ?? undefined),
  }),
]);

/** Validate untrusted JSON as an Intent. Anything else is null: never act on a guess. */
export function parseIntent(value: unknown): Intent | null {
  const r = IntentSchema.safeParse(value);
  return r.success ? (r.data as Intent) : null;
}

export const INTENT_TYPES: Intent['type'][] = IntentSchema.options.map((o) => o.shape.type.value);

// ---------------------------------------------------------------------------
// Category guess for cash the user logs by text
// ---------------------------------------------------------------------------

const CATEGORY_WORDS: [Category, RegExp][] = [
  ['Transport', /\b(taxi|uber|bolt|cab|bus|train|tube|tram|fuel|petrol|diesel|parking|ticket|fare|oyster|travel|flight|ferry|toll)\b/],
  ['Food', /\b(lunch|dinner|breakfast|brunch|coffee|latte|tea|food|snack|snacks|pub|drink|drinks|beer|wine|pizza|takeaway|meal|groceries|grocery|sandwich|cafe|café|restaurant|burger|kebab|chippy|chips|ice cream|bakery|shop|shopping)\b/],
  ['Health', /\b(haircut|hair|barber|salon|nails|gym|pharmacy|chemist|medicine|prescription|doctor|dentist|dental|optician|massage|physio)\b/],
  ['Entertainment', /\b(cinema|film|movie|movies|concert|gig|game|games|ticket|tickets|bowling|club|theatre|museum|festival)\b/],
  ['Shopping', /\b(clothes|shoes|trainers|jacket|coat|shirt|dress|jeans|gift|present|book|books|amazon|ebay|toy|toys|makeup|perfume|bag|watch|phone case)\b/],
  ['Bills', /\b(bill|electric|electricity|gas|water|broadband|internet|insurance)\b/],
];

/** Run 8, question 170: drinks out. With CATEGORY_PLAN_ENABLED=1, "how's drinks" is Entertainment, so cash drinks are filed there too. */
const DRINKS_OUT = /\b(pub|drink|drinks)\b/;
/** The Food words other than the drinks-out ones (and beer and wine, which go with them): "lunch and drinks" is still Food. */
const FOOD_NOT_DRINKS = new RegExp(CATEGORY_WORDS.find(([c]) => c === 'Food')![1].source.replace('pub|drink|drinks|beer|wine|', ''));

/**
 * Drinks out: "pub", "drink" or "drinks", with no other Food word, no "soft drink(s)", and no word of another category but Entertainment
 * ("gym drinks" stays where it was: Food; "cinema drinks" is Entertainment). Review round 2.
 */
function drinksOut(text: string): boolean {
  if (!DRINKS_OUT.test(text) || FOOD_NOT_DRINKS.test(text) || /\bsoft\s+drinks?\b/.test(text)) return false;
  return !CATEGORY_WORDS.some(([c, re]) => c !== 'Food' && c !== 'Entertainment' && re.test(text));
}

/**
 * Best guess at a spending category from a short label. Never confident, so only used to file cash.
 * Run 8, question 170: with CATEGORY_PLAN_ENABLED=1 only, a label read as Food only because of "pub", "drink" or "drinks" is filed as
 * Entertainment (where "how's drinks" looks). Unset, every label is filed exactly as before.
 */
export function guessCategory(label: string | undefined, env: Record<string, string | undefined> = process.env): Category {
  if (!label) return 'Other';
  const text = label.toLowerCase();
  // Fix round 4 (item 11): a lottery ticket, a raffle, a scratchcard is a bit of fun, never Transport (for its "ticket").
  // (Fix round 5, L7: a cinema, football, gig or Euromillions ticket too.)
  if (/\btickets?\b/.test(text) && /\b(?:lottery|lotto|raffle|scratch ?cards?|bingo|tombola|euromillions|cinema|film|movie|football|match|gig|concert|theatre|theater|festival|comedy|show)\b/.test(text)) return 'Entertainment';
  // 'ticket' is in two lists; transport words win only when travel-ish context exists.
  for (const [category, re] of CATEGORY_WORDS) {
    if (!re.test(text)) continue;
    if (category === 'Food' && featureOn(env, 'CATEGORY_PLAN_ENABLED') && drinksOut(text)) return 'Entertainment';
    return category;
  }
  return 'Other';
}

// ---------------------------------------------------------------------------
// Plain-words label for each intent (used by "Did you mean..." options)
// ---------------------------------------------------------------------------

export function intentLabel(intent: Intent): string {
  switch (intent.type) {
    case 'spend_today': return 'What you can spend today';
    case 'week_status': return 'How your week is going';
    case 'upcoming_bills': return "What's coming out this week";
    // The exact figure that would be logged ('£12.49', never '£12' for it): a menu offers what it will save (rework round 1 of 8.6).
    case 'log_spend': return `${intent.label
      ? `Log ${formatExact(intent.amount)} on ${intent.label}`
      : `Log ${formatExact(intent.amount)} you spent`}${intent.day ? ' yesterday' : ''}`; // (the rules set a day only for yesterday)
    case 'set_goal': return 'Start a savings goal';
    case 'goals_list': return 'See your goals';
    case 'goal_add_money': return intent.goalName
      ? `Add ${money(intent.amount)} to ${intent.goalName}`
      : `Add ${money(intent.amount)} to a goal`;
    case 'daily_on': return 'Turn on morning texts';
    case 'daily_off': return 'Turn off morning texts';
    case 'pause': return 'Pause my messages';
    case 'resume': return 'Start my messages again';
    case 'explain': return 'How I worked your week out';
    case 'help': return 'What I can do';
    case 'confirm': return 'Yes';
    case 'decline': return 'No';
    case 'smalltalk': return 'Just saying hi';
    case 'answer': return 'Answer my last question';
    case 'unknown': return 'Something else';
    case 'style_pref': return 'Change how I reply';
    // Run 7 (task 9.1): declared, never produced yet (not in IntentSchema, not read by the rules). Labelled as 'unknown' until the task
    // that produces one gives it its own words.
    case 'find': case 'basket_items': case 'split_new': case 'split_list': case 'split_paid': case 'split_cancel':
    case 'plan_build': case 'category_status': case 'suggestions': case 'runway':
      return 'Something else';
  }
}

/** Stable key for de-duplicating alternatives. */
export function intentKey(intent: Intent): string {
  switch (intent.type) {
    case 'log_spend': return `log_spend:${intent.amount}`;
    case 'goal_add_money': return `goal_add_money:${intent.goalName ?? ''}:${intent.amount}`;
    default: return intent.type;
  }
}
