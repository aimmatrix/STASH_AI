// supabase/functions/gemini-proxy/budgetMeals.ts
//
// "What can I cook with £25?" — the budget-meals Gemini tool.
//
// Pure logic over the price/combo tables in ./budgetMealsData.ts. No fetch, no
// Deno APIs, no imports beyond the sibling data module, so this file runs
// identically inside the edge function (Deno) and inside jest (Node).
//
// PRICE CAVEAT: every number here derives from the estimate BANDS in
// budgetMealsData.ts — typical UK own-brand prices, not live shelf prices. The
// payload always carries `prices_are_estimates: true` so the model hedges
// ("roughly", "around") instead of quoting a figure as fact.
//
// MONEY MATH: all arithmetic runs in integer pence and only converts back to
// pounds at the boundary (`toMoney`). Nothing accumulates in floating point, so
// a total can never come out as 12.300000000000004.

import { MEAL_COMBOS, STAPLES, type MealCombo, type StapleItem } from './budgetMealsData.ts';

export type StoreTier = 'discounter' | 'mid';
export type DietaryTag = 'vegetarian' | 'vegan' | 'halal' | 'gluten_free';

const DIETARY_TAGS: DietaryTag[] = ['vegetarian', 'vegan', 'halal', 'gluten_free'];

/** Defensive ceilings on model-supplied lists — a tool call is untrusted input. */
const MAX_AVOID_WORDS = 20;
const MAX_AVOID_WORD_LEN = 40;
const MAX_DIETARY = DIETARY_TAGS.length;

export interface BudgetMealsParams {
  budget: number;
  dietary?: DietaryTag[];
  store_tier?: StoreTier;
  avoid?: string[];
}

export interface BasketLine {
  name: string;
  price: number;
}

export interface CheapestOption {
  name: string;
  total_cost: number;
}

/** Budget could not buy even the cheapest matching combo. */
export interface BudgetMealsTooSmall {
  too_small: true;
  cheapest_options: CheapestOption[];
  prices_are_estimates: true;
}

/** Dietary/avoid filters left nothing to cook, at any budget. */
export interface BudgetMealsNoMatches {
  no_matches: true;
  prices_are_estimates: true;
}

export interface BudgetMealsPlan {
  basket: BasketLine[];
  basket_total: number;
  budget: number;
  budget_remaining: number;
  store_tier: StoreTier;
  meals: string[];
  meal_count: number;
  /** The very same basket priced at the OTHER tier — the "shop at Aldi instead" line. */
  other_tier_total: number;
  prices_are_estimates: true;
}

export type BudgetMealsResult = BudgetMealsPlan | BudgetMealsTooSmall | BudgetMealsNoMatches;

// Gemini function declaration. Plain object (not a SchemaType import) to match
// NEARBY_FOOD_TOOL — the SDK accepts the OBJECT/STRING/NUMBER string forms.
export const BUDGET_MEALS_TOOL = {
  name: 'plan_budget_meals',
  description:
    'Work out what meals the user can actually cook from a UK supermarket shop on a given food budget. ' +
    'Use when they ask what they can eat/cook/make for an amount ("what can I cook with £25", ' +
    '"I have £15 for food this week", "cheap meals until payday"), or when a tight week means they need ' +
    'a food shop plan rather than a restaurant. Returns a shopping basket, a per-item price estimate and ' +
    'the list of meals that basket covers. Prices are ESTIMATES — always present them as approximate.',
  parameters: {
    type: 'OBJECT',
    properties: {
      budget: {
        type: 'NUMBER',
        description:
          'The food budget as the user stated it, e.g. 25 for "£25". Treated on a GBP scale against ' +
          'typical UK supermarket prices. Just the number — no currency symbol.',
      },
      dietary: {
        type: 'ARRAY',
        items: { type: 'STRING' },
        description:
          'Dietary requirements the user stated. Any of: "vegetarian", "vegan", "halal", "gluten_free". ' +
          'Only include what they actually said — never assume.',
      },
      store_tier: {
        type: 'STRING',
        description:
          'Which supermarket tier to price the shop at: "discounter" for Aldi/Lidl (the default, and the ' +
          'right choice unless they named a shop), or "mid" for Tesco/Sainsbury\'s/Asda/Morrisons.',
      },
      avoid: {
        type: 'ARRAY',
        items: { type: 'STRING' },
        description:
          'Ingredient words the user dislikes or cannot eat, e.g. ["mushrooms", "fish"]. Matched against ' +
          'both ingredient names AND food-type keywords, so a broad word works: "meat", "pork", "fish", ' +
          '"seafood", "dairy", "milk", "cheese", "nuts", "gluten", "wheat", "soy", "egg" all catch the ' +
          'right items even when the word is nowhere in the product name. Use plain single words.',
      },
    },
    required: ['budget'],
  },
} as const;

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

const STAPLE_BY_ID: Map<string, StapleItem> = new Map(STAPLES.map((s) => [s.id, s]));

/** Integer pence for one staple at one tier. Round at the source, never later. */
function pence(item: StapleItem, tier: StoreTier): number {
  return Math.round(item.price[tier] * 100);
}

/** Pence -> pounds, exactly 2 dp, at the boundary only. */
function toMoney(p: number): number {
  return Math.round(p) / 100;
}

function otherTier(tier: StoreTier): StoreTier {
  return tier === 'discounter' ? 'mid' : 'discounter';
}

/** Required staples of a combo, or null when the combo references an unknown id. */
function requiredItems(combo: MealCombo): StapleItem[] | null {
  const out: StapleItem[] = [];
  for (const id of combo.item_ids) {
    const item = STAPLE_BY_ID.get(id);
    if (!item) return null; // data bug — drop the combo rather than mis-price it
    out.push(item);
  }
  return out;
}

/**
 * The dietary tags a combo actually EARNS, computed from its required items:
 * a combo is vegan only if every required staple is vegan, and so on.
 *
 * Hand-declared `MealCombo.tags` are kept in the data for reference but are NOT
 * trusted for filtering — a review found ~26 plant staples missing the `halal`
 * tag, which quietly shrank a halal request to a handful of combos, and a
 * hand-maintained list of four tags across 65 combos is a standing correctness
 * risk. Deriving is the fix at the root: the combo's promise can never drift
 * from what is actually in it.
 */
function deriveTags(combo: MealCombo): DietaryTag[] {
  const items = requiredItems(combo);
  if (!items) return [];
  return DIETARY_TAGS.filter((t) => items.every((it) => (it.tags ?? []).includes(t)));
}

/** comboId -> derived dietary tags. Built once at module init. */
export const COMBO_DERIVED_TAGS: ReadonlyMap<string, readonly DietaryTag[]> = new Map(
  MEAL_COMBOS.map((c) => [c.id, Object.freeze(deriveTags(c))] as [string, readonly DietaryTag[]]),
);

/**
 * Does one avoid word block one staple?
 *
 * Name substrings alone are not a safe filter — "pork" is nowhere in "Streaky
 * bacon", "fish" is nowhere in "Tinned tuna", "nuts" is nowhere in "Peanut
 * butter", and "dairy" is nowhere in ANY product name. So the word is matched
 * against the shopper-facing name OR any of the item's food-type
 * `avoid_keywords`. Over-blocking is the safe direction for an allergy or a
 * dietary restriction; under-blocking is not.
 */
export function avoidWordBlocksItem(item: StapleItem, word: string): boolean {
  const w = word.toLowerCase();
  if (w.length === 0) return false;
  if (item.name.toLowerCase().includes(w)) return true;
  return (item.avoid_keywords ?? []).some((k) => k.toLowerCase().includes(w));
}

/**
 * Every combo that survives the dietary + avoid filters, ignoring price.
 * Exported so tests can assert on the eligible POOL, not just on whichever
 * combos a particular budget happened to reach.
 */
export function eligibleCombos(params: { dietary?: DietaryTag[]; avoid?: string[] } = {}): MealCombo[] {
  const dietary = params.dietary ?? [];
  const avoid = (params.avoid ?? []).map((w) => w.toLowerCase()).filter((w) => w.length > 0);
  const out: MealCombo[] = [];
  for (const combo of MEAL_COMBOS) {
    const items = requiredItems(combo);
    if (!items) continue; // data bug — drop the combo rather than mis-price it
    if (dietary.length > 0) {
      const derived = COMBO_DERIVED_TAGS.get(combo.id) ?? [];
      if (!dietary.every((t) => derived.includes(t))) continue;
    }
    if (avoid.length > 0 && items.some((it) => avoid.some((w) => avoidWordBlocksItem(it, w)))) continue;
    out.push(combo);
  }
  return out;
}

// ---------------------------------------------------------------------------
// planner
// ---------------------------------------------------------------------------

interface Candidate {
  combo: MealCombo;
  items: StapleItem[];
  /** Full price of the combo's required items at the chosen tier, in pence. */
  fullPence: number;
}

/**
 * Greedy "most distinct meals per pound" basket build.
 *
 * Each round we price every remaining combo by its INCREMENTAL cost — only the
 * required items not already in the basket; anything bought already costs 0 more
 * — and take the cheapest affordable one. That is what makes shared ingredients
 * pay off: once rice and soy sauce are in the basket, every other rice dish is
 * nearly free, so meal count climbs far faster than the sum of standalone combo
 * prices.
 *
 * Tie-break, strictly in this order, so the same input always yields the same
 * basket:
 *   1. lower incremental cost
 *   2. more overlap with the basket (more required items already bought — it
 *      leans the basket into ingredients that keep paying off)
 *   3. lower combo id (lexicographic, the final deterministic backstop)
 */
export function planBudgetMeals(params: BudgetMealsParams): BudgetMealsResult {
  const tier: StoreTier = params.store_tier === 'mid' ? 'mid' : 'discounter';
  const budgetPence = Math.round(params.budget * 100);

  // a. eligible combos ------------------------------------------------------
  const candidates: Candidate[] = [];
  for (const combo of eligibleCombos({ dietary: params.dietary, avoid: params.avoid })) {
    const items = requiredItems(combo);
    if (!items) continue;
    let fullPence = 0;
    for (const it of items) fullPence += pence(it, tier);
    candidates.push({ combo, items, fullPence });
  }

  if (candidates.length === 0) {
    return { no_matches: true, prices_are_estimates: true };
  }

  // b/c. greedy build -------------------------------------------------------
  const basketIds = new Set<string>();
  const basketOrder: StapleItem[] = []; // insertion order = deterministic output order
  let spent = 0;
  const cooked = new Set<string>();
  const mealNames: string[] = [];
  let remaining = candidates.slice();

  for (;;) {
    let best: Candidate | null = null;
    let bestInc = 0;
    let bestOverlap = -1;

    for (const c of remaining) {
      let inc = 0;
      let overlap = 0;
      for (const it of c.items) {
        if (basketIds.has(it.id)) overlap += 1;
        else inc += pence(it, tier);
      }
      if (spent + inc > budgetPence) continue; // unaffordable this round
      if (
        best === null ||
        inc < bestInc ||
        (inc === bestInc && overlap > bestOverlap) ||
        (inc === bestInc && overlap === bestOverlap && c.combo.id < best.combo.id)
      ) {
        best = c;
        bestInc = inc;
        bestOverlap = overlap;
      }
    }

    if (!best) break;

    for (const it of best.items) {
      if (!basketIds.has(it.id)) {
        basketIds.add(it.id);
        basketOrder.push(it);
      }
    }
    spent += bestInc;
    cooked.add(best.combo.id);
    mealNames.push(best.combo.name);
    remaining = remaining.filter((c) => c.combo.id !== best!.combo.id);
  }

  if (cooked.size === 0) {
    // Budget did not stretch to even the cheapest matching combo.
    const cheapest = candidates
      .slice()
      .sort((a, b) => (a.fullPence - b.fullPence) || (a.combo.id < b.combo.id ? -1 : 1))
      .slice(0, 3)
      .map((c) => ({ name: c.combo.name, total_cost: toMoney(c.fullPence) }));
    return { too_small: true, cheapest_options: cheapest, prices_are_estimates: true };
  }

  // Sweep: anything the finished basket happens to cover in full is cookable
  // too, even though we never "bought" it. (The greedy loop picks zero-cost
  // combos already, so this is a belt-and-braces pass over what's left.)
  for (const c of remaining) {
    if (c.items.every((it) => basketIds.has(it.id))) {
      cooked.add(c.combo.id);
      mealNames.push(c.combo.name);
    }
  }

  const other = otherTier(tier);
  let otherPence = 0;
  for (const it of basketOrder) otherPence += pence(it, other);

  return {
    basket: basketOrder.map((it) => ({ name: it.name, price: toMoney(pence(it, tier)) })),
    basket_total: toMoney(spent),
    budget: toMoney(budgetPence),
    budget_remaining: toMoney(budgetPence - spent),
    store_tier: tier,
    meals: mealNames,
    meal_count: mealNames.length,
    other_tier_total: toMoney(otherPence),
    prices_are_estimates: true,
  };
}

// ---------------------------------------------------------------------------
// tool entry point
// ---------------------------------------------------------------------------

function coerceBudget(raw: unknown): number | null {
  const n = typeof raw === 'string' ? Number(raw.replace(/[£$€,\s]/g, '')) : raw;
  if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0) return null;
  return n;
}

function coerceDietary(raw: unknown): DietaryTag[] {
  if (!Array.isArray(raw)) return [];
  const out: DietaryTag[] = [];
  for (const v of raw) {
    if (typeof v !== 'string') continue;
    const norm = v.trim().toLowerCase().replace(/[\s-]+/g, '_');
    const hit = DIETARY_TAGS.find((t) => t === norm);
    if (hit && !out.includes(hit)) out.push(hit);
    if (out.length >= MAX_DIETARY) break;
  }
  return out;
}

function coerceAvoid(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const v of raw) {
    if (typeof v !== 'string') continue;
    const w = v.trim().toLowerCase().slice(0, MAX_AVOID_WORD_LEN);
    if (w.length > 0 && !out.includes(w)) out.push(w);
    if (out.length >= MAX_AVOID_WORDS) break;
  }
  return out;
}

/**
 * Tool-call entry point. Raw model args are untrusted: coerce what is
 * recoverable, and hand back an `error` string the model can relay in plain
 * language rather than throwing into the chat turn.
 */
export function executeBudgetMeals(args: unknown): { model_payload: Record<string, unknown> } {
  const a = (args && typeof args === 'object' ? args : {}) as Record<string, unknown>;

  const budget = coerceBudget(a.budget);
  if (budget === null) {
    return {
      model_payload: {
        error: 'invalid_budget',
        message: 'A food budget above zero is required. Ask the user how much they have to spend.',
      },
    };
  }

  const tierRaw = typeof a.store_tier === 'string' ? a.store_tier.trim().toLowerCase() : '';
  const store_tier: StoreTier = tierRaw === 'mid' ? 'mid' : 'discounter';

  const result = planBudgetMeals({
    budget,
    dietary: coerceDietary(a.dietary),
    store_tier,
    avoid: coerceAvoid(a.avoid),
  });

  return { model_payload: result as unknown as Record<string, unknown> };
}
