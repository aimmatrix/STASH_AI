// Behaviour tests for the plan_budget_meals tool logic.
// Imported straight from supabase/functions/ (pure module, no Deno APIs) —
// same pattern as __tests__/budgetMealsData.test.ts.

import {
  BUDGET_MEALS_TOOL,
  COMBO_DERIVED_TAGS,
  avoidWordBlocksItem,
  budgetMealsFallbackText,
  eligibleCombos,
  executeBudgetMeals,
  isBudgetMealsRequest,
  planBudgetMeals,
  type BudgetMealsPlan,
  type BudgetMealsResult,
  type DietaryTag,
} from '../supabase/functions/gemini-proxy/budgetMeals';
import { MEAL_COMBOS, STAPLES } from '../supabase/functions/gemini-proxy/budgetMealsData';

const STAPLE_BY_ID = new Map(STAPLES.map((s) => [s.id, s]));
const COMBO_BY_NAME = new Map(MEAL_COMBOS.map((c) => [c.name, c]));

/** Guards the money-math contract: a plain 2 dp decimal, never 0.30000000004. */
const TWO_DP = /^-?\d+(\.\d{1,2})?$/;

/**
 * The dietary tags a combo actually earns. Filtering derives these from the
 * required items rather than trusting `MealCombo.tags` (review fix 2026-08-26),
 * so the tests assert against the derived set too.
 */
function derivedTags(comboName: string): readonly DietaryTag[] {
  const combo = COMBO_BY_NAME.get(comboName);
  if (!combo) throw new Error(`unknown combo name: ${comboName}`);
  return COMBO_DERIVED_TAGS.get(combo.id) ?? [];
}

const eligibleIds = (params?: { dietary?: DietaryTag[]; avoid?: string[] }): string[] =>
  eligibleCombos(params).map((c) => c.id);

function isPlan(r: BudgetMealsResult): r is BudgetMealsPlan {
  return 'basket' in r;
}

function asPlan(r: BudgetMealsResult): BudgetMealsPlan {
  if (!isPlan(r)) throw new Error(`expected a plan, got ${JSON.stringify(r).slice(0, 120)}`);
  return r;
}

/** Standalone (no-reuse) price of a meal at a tier, in pence. */
function comboPence(name: string, tier: 'discounter' | 'mid'): number {
  const combo = COMBO_BY_NAME.get(name);
  if (!combo) throw new Error(`unknown combo name: ${name}`);
  return combo.item_ids.reduce((sum, id) => {
    const item = STAPLE_BY_ID.get(id);
    if (!item) throw new Error(`unknown staple id: ${id}`);
    return sum + Math.round(item.price[tier] * 100);
  }, 0);
}

describe('BUDGET_MEALS_TOOL declaration', () => {
  it('is named plan_budget_meals with budget required', () => {
    expect(BUDGET_MEALS_TOOL.name).toBe('plan_budget_meals');
    expect(BUDGET_MEALS_TOOL.parameters.type).toBe('OBJECT');
    expect(BUDGET_MEALS_TOOL.parameters.required).toEqual(['budget']);
    expect(Object.keys(BUDGET_MEALS_TOOL.parameters.properties).sort()).toEqual([
      'avoid',
      'budget',
      'dietary',
      'store_tier',
    ]);
    expect(BUDGET_MEALS_TOOL.parameters.properties.budget.type).toBe('NUMBER');
    expect(BUDGET_MEALS_TOOL.parameters.properties.dietary.type).toBe('ARRAY');
    expect(BUDGET_MEALS_TOOL.parameters.properties.store_tier.type).toBe('STRING');
    expect(BUDGET_MEALS_TOOL.parameters.properties.avoid.type).toBe('ARRAY');
  });
});

describe('budget meal intent', () => {
  it.each(['what can I cook with £25', 'what can I make with £25', 'food shop for the week on £20', 'cheap meals until payday'])('requires the meal tool for %s', message => {
    expect(isBudgetMealsRequest(message)).toBe(true);
  });
  it.each(['Estimate prices on my food shopping list with a £30 budget', 'Estimate prices for groceries under £30', 'Get unit prices for my shopping list', 'make a £30 school shopping list', 'make a budget', 'make £100 last until payday', 'Where can I eat for £12 nearby', 'How much did I spend on groceries?'])('keeps non-meal-planning request out of the tool for %s', message => {
    expect(isBudgetMealsRequest(message)).toBe(false);
  });
});

describe('planBudgetMeals — normal run', () => {
  const plan = asPlan(planBudgetMeals({ budget: 25 }));

  it('defaults to the discounter tier and spends within budget', () => {
    expect(plan.store_tier).toBe('discounter');
    expect(plan.budget).toBe(25);
    expect(plan.basket_total).toBeLessThanOrEqual(25);
    expect(plan.basket.length).toBeGreaterThan(0);
    expect(plan.prices_are_estimates).toBe(true);
  });

  it('returns a meaningful number of cookable meals', () => {
    expect(plan.meal_count).toBeGreaterThanOrEqual(5);
    expect(plan.meals.length).toBe(plan.meal_count);
    expect(new Set(plan.meals).size).toBe(plan.meals.length);
    for (const name of plan.meals) expect(COMBO_BY_NAME.has(name)).toBe(true);
  });

  it('every meal is genuinely cookable from the basket', () => {
    const owned = new Set(plan.basket.map((b) => b.name));
    for (const name of plan.meals) {
      const combo = COMBO_BY_NAME.get(name)!;
      for (const id of combo.item_ids) {
        expect(owned.has(STAPLE_BY_ID.get(id)!.name)).toBe(true);
      }
    }
  });

  it('budget_remaining is exactly budget minus basket_total', () => {
    expect(Math.round(plan.basket_total * 100) + Math.round(plan.budget_remaining * 100)).toBe(2500);
    expect(plan.budget_remaining).toBeGreaterThanOrEqual(0);
  });
});

describe('planBudgetMeals — shared-ingredient reuse', () => {
  it('buys meals for far less than their standalone prices add up to', () => {
    const plan = asPlan(planBudgetMeals({ budget: 25 }));
    const naiveTotal = plan.meals.reduce((sum, name) => sum + comboPence(name, 'discounter'), 0);
    // Reuse is the whole point: the basket must cost strictly less than paying
    // for every meal's ingredients separately, and by a wide margin at £25.
    expect(naiveTotal).toBeGreaterThan(Math.round(plan.basket_total * 100));
    expect(naiveTotal).toBeGreaterThan(Math.round(plan.basket_total * 100) * 1.5);
  });

  it('beats a no-reuse shopper who pays each meal’s full price', () => {
    // Baseline: buy the cheapest standalone meals one after another, re-paying
    // for every ingredient each time. Reuse must beat that on meal count.
    const priced = MEAL_COMBOS.map((c) => comboPence(c.name, 'discounter')).sort((a, b) => a - b);
    let spent = 0;
    let naiveMeals = 0;
    for (const p of priced) {
      if (spent + p > 2500) break;
      spent += p;
      naiveMeals += 1;
    }
    const plan = asPlan(planBudgetMeals({ budget: 25 }));
    expect(plan.meal_count).toBeGreaterThan(naiveMeals);
  });

  it('a bigger budget buys strictly more meals', () => {
    const small = asPlan(planBudgetMeals({ budget: 10 }));
    const big = asPlan(planBudgetMeals({ budget: 25 }));
    expect(big.meal_count).toBeGreaterThan(small.meal_count);
    expect(big.basket_total).toBeGreaterThan(small.basket_total);
  });

  it('a second meal sharing items costs less than its standalone price', () => {
    const plan = asPlan(planBudgetMeals({ budget: 25 }));
    // At least one cooked meal must share an ingredient with an earlier one,
    // i.e. its incremental cost was below its full price.
    const seen = new Set<string>();
    let sharedFound = false;
    for (const name of plan.meals) {
      const combo = COMBO_BY_NAME.get(name)!;
      if (combo.item_ids.some((id) => seen.has(id))) sharedFound = true;
      for (const id of combo.item_ids) seen.add(id);
    }
    expect(sharedFound).toBe(true);
  });
});

describe('planBudgetMeals — dietary filter', () => {
  // Review fix 2026-08-26: these assert on DERIVED tags, not the hand-declared
  // `MealCombo.tags`. Declared tags were stale (e.g. bean_fajita_wraps has an
  // all-vegan required list but was never declared vegan), and the derived set
  // is what the filter now uses.
  it('vegan request returns only combos whose required items are all vegan', () => {
    const plan = asPlan(planBudgetMeals({ budget: 25, dietary: ['vegan'] }));
    expect(plan.meal_count).toBeGreaterThan(0);
    for (const name of plan.meals) {
      expect(derivedTags(name)).toContain('vegan');
      for (const id of COMBO_BY_NAME.get(name)!.item_ids) {
        expect(STAPLE_BY_ID.get(id)!.tags ?? []).toContain('vegan');
      }
    }
  });

  it('multiple dietary tags require ALL of them', () => {
    const plan = planBudgetMeals({ budget: 25, dietary: ['vegan', 'gluten_free'] });
    if (isPlan(plan)) {
      for (const name of plan.meals) {
        expect(derivedTags(name)).toContain('vegan');
        expect(derivedTags(name)).toContain('gluten_free');
      }
    }
  });

  it('vegan run is a strict subset of the unfiltered run’s candidate pool', () => {
    const open = asPlan(planBudgetMeals({ budget: 25 }));
    const vegan = asPlan(planBudgetMeals({ budget: 25, dietary: ['vegan'] }));
    const nonVeganInOpen = open.meals.some((n) => !derivedTags(n).includes('vegan'));
    expect(nonVeganInOpen).toBe(true); // proves the filter is actually doing work
    expect(vegan.meals.every((n) => derivedTags(n).includes('vegan'))).toBe(true);
  });
});

describe('dietary tags are DERIVED from required items (review fix)', () => {
  const TAGS: DietaryTag[] = ['vegetarian', 'vegan', 'halal', 'gluten_free'];

  it('a halal request now reaches at least 35 combos, not 15', () => {
    const halal = eligibleCombos({ dietary: ['halal'] });
    expect(halal.length).toBeGreaterThanOrEqual(35);
    // The hand-declared data still carries far fewer — proof that the win comes
    // from deriving + the halal re-tagging, not from relabelling combos.
    const declaredHalal = MEAL_COMBOS.filter((c) => (c.tags ?? []).includes('halal')).length;
    expect(declaredHalal).toBeLessThan(halal.length);
  });

  it('no derived-halal combo contains a non-halal required item', () => {
    const offenders: string[] = [];
    for (const combo of eligibleCombos({ dietary: ['halal'] })) {
      for (const id of combo.item_ids) {
        if (!(STAPLE_BY_ID.get(id)!.tags ?? []).includes('halal')) offenders.push(`${combo.id}/${id}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('holds the same required-items invariant for all four tags', () => {
    const offenders: string[] = [];
    for (const tag of TAGS) {
      for (const combo of eligibleCombos({ dietary: [tag] })) {
        for (const id of combo.item_ids) {
          if (!(STAPLE_BY_ID.get(id)!.tags ?? []).includes(tag)) offenders.push(`${combo.id}/${id}/${tag}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it('derives a tag for every combo whose required items all carry it', () => {
    // The converse direction: derivation must not under-report either.
    for (const combo of MEAL_COMBOS) {
      const derived = COMBO_DERIVED_TAGS.get(combo.id) ?? [];
      for (const tag of TAGS) {
        const allCarry = combo.item_ids.every((id) => (STAPLE_BY_ID.get(id)!.tags ?? []).includes(tag));
        expect(derived.includes(tag)).toBe(allCarry);
      }
    }
  });

  it('an optional item never degrades the combo’s derived dietary promise', () => {
    // FINDING C: beans_on_toast used to offer a vegan optional cheddar, and
    // peanut_butter_banana_toast offered a vegan honey. Optionals must satisfy
    // every tag the combo derives, or the moment they surface the promise breaks.
    const offenders: string[] = [];
    for (const combo of MEAL_COMBOS) {
      const derived = COMBO_DERIVED_TAGS.get(combo.id) ?? [];
      for (const optionalId of combo.optional_item_ids ?? []) {
        const item = STAPLE_BY_ID.get(optionalId)!;
        for (const tag of derived) {
          if (!(item.tags ?? []).includes(tag)) offenders.push(`${combo.id}/${optionalId}/${tag}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});

describe('planBudgetMeals — avoid matches food TYPE, not just the name (review fix)', () => {
  it('the tool tells the model that food-type words work', () => {
    const d = BUDGET_MEALS_TOOL.parameters.properties.avoid.description;
    for (const word of ['meat', 'fish', 'dairy', 'nuts', 'gluten', 'soy', 'egg']) {
      expect(d).toContain(word);
    }
  });

  it('avoid "pork" drops bacon and gammon, whose names never say pork', () => {
    expect(STAPLE_BY_ID.get('bacon_streaky_300g')!.name.toLowerCase()).not.toContain('pork');
    expect(STAPLE_BY_ID.get('gammon_steaks_2pack')!.name.toLowerCase()).not.toContain('pork');
    const open = eligibleIds();
    const safe = eligibleIds({ avoid: ['pork'] });
    for (const id of ['bacon_sandwich', 'gammon_egg_chips', 'bangers_mash', 'sausage_casserole', 'sausage_pasta_bake']) {
      expect(open).toContain(id);
      expect(safe).not.toContain(id);
    }
    expect(safe.length).toBeGreaterThan(0);
  });

  it('avoid "fish" drops tuna, salmon, sardine, prawn and fish-finger combos', () => {
    expect(STAPLE_BY_ID.get('tuna_tin_160g')!.name.toLowerCase()).not.toContain('fish');
    const safe = eligibleIds({ avoid: ['fish'] });
    for (const id of [
      'tuna_pasta_bake', 'kedgeree_style_tuna_rice', 'tuna_mayo_sandwich', 'jacket_potato_tuna_mayo',
      'tuna_sweetcorn_salad', 'sardines_on_toast', 'prawn_noodle_stirfry', 'chip_shop_style_fish_fingers',
    ]) {
      expect(safe).not.toContain(id);
    }
    for (const combo of eligibleCombos({ avoid: ['fish'] })) {
      for (const id of combo.item_ids) {
        expect(STAPLE_BY_ID.get(id)!.avoid_keywords ?? []).not.toContain('fish');
      }
    }
  });

  it('avoid "nuts" drops the peanut butter combos', () => {
    expect(STAPLE_BY_ID.get('peanut_butter_340g')!.name.toLowerCase()).not.toContain('nuts');
    const safe = eligibleIds({ avoid: ['nuts'] });
    expect(eligibleIds()).toContain('peanut_butter_banana_toast');
    expect(safe).not.toContain('peanut_butter_banana_toast');
    // the singular works too
    expect(eligibleIds({ avoid: ['nut'] })).not.toContain('peanut_butter_banana_toast');
  });

  it('avoid "dairy" drops every cheese/milk combo — the word matches no product name', () => {
    expect(STAPLES.every((s) => !s.name.toLowerCase().includes('dairy'))).toBe(true);
    const safe = eligibleIds({ avoid: ['dairy'] });
    for (const id of [
      'macaroni_cheese', 'cheese_ploughmans_sandwich', 'jacket_potato_beans_cheese', 'tomato_soup_toastie',
      'bagel_cream_cheese', 'porridge_banana', 'cornflakes_milk', 'greek_yogurt_berries', 'halloumi_wrap',
      'crumpets_butter', 'homemade_style_pizza',
    ]) {
      expect(safe).not.toContain(id);
    }
    expect(safe.length).toBeGreaterThan(0);
    for (const combo of eligibleCombos({ avoid: ['dairy'] })) {
      for (const id of combo.item_ids) {
        expect(STAPLE_BY_ID.get(id)!.avoid_keywords ?? []).not.toContain('dairy');
      }
    }
  });

  it('avoid "meat" leaves nothing carnivorous in the pool', () => {
    for (const combo of eligibleCombos({ avoid: ['meat'] })) {
      for (const id of combo.item_ids) {
        expect(STAPLE_BY_ID.get(id)!.avoid_keywords ?? []).not.toContain('meat');
      }
    }
  });

  it('avoid "gluten" and "soy" reach items no name search would', () => {
    const noGluten = eligibleCombos({ avoid: ['gluten'] });
    for (const combo of noGluten) {
      for (const id of combo.item_ids) {
        expect(STAPLE_BY_ID.get(id)!.tags ?? []).toContain('gluten_free');
      }
    }
    // soy sauce says "soy", but tofu/tempeh/edamame do not.
    const noSoy = eligibleIds({ avoid: ['soy'] });
    for (const id of ['tofu_stir_fry', 'veg_stir_fry_noodles']) expect(noSoy).not.toContain(id);
  });

  it('avoidWordBlocksItem matches names and keywords, case-insensitively', () => {
    const bacon = STAPLE_BY_ID.get('bacon_streaky_300g')!;
    expect(avoidWordBlocksItem(bacon, 'PORK')).toBe(true);
    expect(avoidWordBlocksItem(bacon, 'bacon')).toBe(true);
    expect(avoidWordBlocksItem(bacon, 'fish')).toBe(false);
    expect(avoidWordBlocksItem(bacon, '')).toBe(false);
    const rice = STAPLE_BY_ID.get('rice_white_1kg')!;
    expect(avoidWordBlocksItem(rice, 'dairy')).toBe(false);
    expect(avoidWordBlocksItem(rice, 'rice')).toBe(true);
  });

  it('normalises natural allergy phrases instead of silently ignoring them', () => {
    expect(eligibleIds({ avoid: ['no tree nuts'] })).not.toContain('peanut_butter_banana_toast');
    for (const combo of eligibleCombos({ avoid: ['coeliac'] })) {
      for (const id of combo.item_ids) expect(STAPLE_BY_ID.get(id)!.tags ?? []).toContain('gluten_free');
    }
    expect(eligibleIds({ avoid: ['shellfish'] })).not.toContain('prawn_noodle_stirfry');
  });
});

describe('planBudgetMeals — avoid filter', () => {
  it('drops every combo whose required items match an avoided word', () => {
    const avoided = asPlan(planBudgetMeals({ budget: 25, avoid: ['egg'] }));
    for (const name of avoided.meals) {
      const combo = COMBO_BY_NAME.get(name)!;
      for (const id of combo.item_ids) {
        expect(STAPLE_BY_ID.get(id)!.name.toLowerCase()).not.toContain('egg');
      }
    }
  });

  it('matches case-insensitively', () => {
    const upper = planBudgetMeals({ budget: 25, avoid: ['EGG'] });
    const lower = planBudgetMeals({ budget: 25, avoid: ['egg'] });
    expect(upper).toEqual(lower);
  });

  it('avoiding an ingredient actually removes meals that would otherwise appear', () => {
    const open = asPlan(planBudgetMeals({ budget: 25 }));
    const hadEggMeal = open.meals.some((name) =>
      COMBO_BY_NAME.get(name)!.item_ids.some((id) => STAPLE_BY_ID.get(id)!.name.toLowerCase().includes('egg')),
    );
    expect(hadEggMeal).toBe(true);
    const avoided = asPlan(planBudgetMeals({ budget: 25, avoid: ['egg'] }));
    expect(avoided.meals).not.toEqual(open.meals);
  });
});

describe('planBudgetMeals — budget too small', () => {
  const result = planBudgetMeals({ budget: 0.2 });

  it('returns the too_small shape with three cheapest options', () => {
    expect('too_small' in result && result.too_small).toBe(true);
    if (!('too_small' in result)) throw new Error('expected too_small');
    expect(result.cheapest_options).toHaveLength(3);
    expect(result.prices_are_estimates).toBe(true);
    for (const opt of result.cheapest_options) {
      expect(typeof opt.name).toBe('string');
      expect(opt.total_cost).toBeGreaterThan(0.2);
      expect(String(opt.total_cost)).toMatch(TWO_DP);
    }
  });

  it('lists the options cheapest-first', () => {
    if (!('too_small' in result)) throw new Error('expected too_small');
    const costs = result.cheapest_options.map((o) => o.total_cost);
    expect([...costs].sort((a, b) => a - b)).toEqual(costs);
  });

  it('a budget that clears the cheapest combo is NOT too small', () => {
    if (!('too_small' in result)) throw new Error('expected too_small');
    const plan = planBudgetMeals({ budget: result.cheapest_options[0].total_cost });
    expect(isPlan(plan)).toBe(true);
    expect(asPlan(plan).meal_count).toBeGreaterThanOrEqual(1);
  });
});

describe('planBudgetMeals — money math is integer pence', () => {
  const budgets = [7, 12.5, 25, 33.33, 60];

  it('never emits a floating-point artefact', () => {
    for (const budget of budgets) {
      for (const tier of ['discounter', 'mid'] as const) {
        const r = planBudgetMeals({ budget, store_tier: tier });
        if (!isPlan(r)) continue;
        expect(String(r.basket_total)).toMatch(TWO_DP);
        expect(String(r.budget_remaining)).toMatch(TWO_DP);
        expect(String(r.other_tier_total)).toMatch(TWO_DP);
        expect(String(r.budget)).toMatch(TWO_DP);
        for (const line of r.basket) expect(String(line.price)).toMatch(TWO_DP);
      }
    }
  });

  it('basket_total equals the sum of the basket lines, to the penny', () => {
    for (const budget of budgets) {
      const r = planBudgetMeals({ budget });
      if (!isPlan(r)) continue;
      const sum = r.basket.reduce((acc, l) => acc + Math.round(l.price * 100), 0);
      expect(sum).toBe(Math.round(r.basket_total * 100));
      expect(sum).toBeLessThanOrEqual(Math.round(budget * 100));
    }
  });

  it('a basket of known items totals its exact 2 dp value', () => {
    // 0.41 + 0.41 + 0.41 style sums are exactly where naive floats drift.
    const r = asPlan(planBudgetMeals({ budget: 25 }));
    const exact = r.basket.reduce((acc, l) => acc + Math.round(l.price * 100), 0) / 100;
    expect(r.basket_total).toBe(exact);
    expect(r.basket_total).toBe(Number(r.basket_total.toFixed(2)));
  });
});

describe('planBudgetMeals — store tiers', () => {
  it('the discounter basket costs more at the mid tier', () => {
    const r = asPlan(planBudgetMeals({ budget: 25, store_tier: 'discounter' }));
    expect(r.store_tier).toBe('discounter');
    expect(r.other_tier_total).toBeGreaterThan(r.basket_total);
  });

  it('the mid basket costs less at the discounter tier', () => {
    const r = asPlan(planBudgetMeals({ budget: 25, store_tier: 'mid' }));
    expect(r.store_tier).toBe('mid');
    expect(r.other_tier_total).toBeLessThan(r.basket_total);
  });

  it('the same budget buys more meals at the discounter tier', () => {
    const cheap = asPlan(planBudgetMeals({ budget: 25, store_tier: 'discounter' }));
    const mid = asPlan(planBudgetMeals({ budget: 25, store_tier: 'mid' }));
    expect(cheap.meal_count).toBeGreaterThan(mid.meal_count);
  });

  it('other_tier_total reprices exactly the basket that was bought', () => {
    const r = asPlan(planBudgetMeals({ budget: 25, store_tier: 'discounter' }));
    const expected =
      r.basket.reduce((acc, line) => {
        const item = STAPLES.find((s) => s.name === line.name)!;
        return acc + Math.round(item.price.mid * 100);
      }, 0) / 100;
    expect(r.other_tier_total).toBe(expected);
  });
});

describe('planBudgetMeals — determinism', () => {
  it('produces byte-identical output across repeated runs', () => {
    const a = planBudgetMeals({ budget: 25, dietary: ['vegetarian'], avoid: ['mushroom'] });
    const b = planBudgetMeals({ budget: 25, dietary: ['vegetarian'], avoid: ['mushroom'] });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it('is stable across every budget in a sweep', () => {
    for (const budget of [5, 15, 25, 40]) {
      const a = JSON.stringify(planBudgetMeals({ budget }));
      const b = JSON.stringify(planBudgetMeals({ budget }));
      expect(a).toBe(b);
    }
  });
});

describe('executeBudgetMeals — defensive arg handling', () => {
  it('plans normally for well-formed args', () => {
    const { model_payload } = executeBudgetMeals({ budget: 25, store_tier: 'discounter' });
    expect(model_payload.error).toBeUndefined();
    expect(model_payload.meal_count).toBeGreaterThan(0);
    expect(model_payload.prices_are_estimates).toBe(true);
  });

  it.each([
    [undefined],
    [{}],
    [null],
    ['nonsense'],
    [{ budget: 0 }],
    [{ budget: -5 }],
    [{ budget: 'lots' }],
    [{ budget: Number.NaN }],
    [{ budget: Number.POSITIVE_INFINITY }],
    [{ budget: null }],
    [{ budget: { amount: 25 } }],
  ])('returns a relayable error for %p', (args) => {
    const { model_payload } = executeBudgetMeals(args);
    expect(model_payload.error).toBe('invalid_budget');
    expect(typeof model_payload.message).toBe('string');
  });

  it('coerces a currency-formatted budget string', () => {
    const { model_payload } = executeBudgetMeals({ budget: '£25' });
    expect(model_payload.error).toBeUndefined();
    expect(model_payload.budget).toBe(25);
  });

  it('normalises store_tier casing and falls back to discounter', () => {
    expect(executeBudgetMeals({ budget: 25, store_tier: 'MID' }).model_payload.store_tier).toBe('mid');
    expect(executeBudgetMeals({ budget: 25, store_tier: 'Waitrose' }).model_payload.store_tier).toBe('discounter');
    expect(executeBudgetMeals({ budget: 25, store_tier: 7 }).model_payload.store_tier).toBe('discounter');
  });

  it('ignores junk dietary and avoid entries', () => {
    const clean = executeBudgetMeals({ budget: 25, dietary: ['vegan'] }).model_payload;
    const noisy = executeBudgetMeals({
      budget: 25,
      dietary: ['Vegan', 'vegan', 'gluten free', 42, null, 'paleo'],
      avoid: [null, '', '   ', 7],
    }).model_payload;
    // 'gluten free' normalises to gluten_free, so the noisy run is the stricter
    // vegan+gluten_free plan — but it must still be a valid plan, not an error.
    expect(noisy.error).toBeUndefined();
    expect(clean.error).toBeUndefined();
    expect(executeBudgetMeals({ budget: 25, dietary: 'vegan' }).model_payload.error).toBeUndefined();
  });

  it('server-enforces a stored halal preference when the model omits it', () => {
    const payload = executeBudgetMeals({ budget: 25 }, { requiredDietary: ['halal'] }).model_payload;
    expect(payload.applied_constraints).toMatchObject({ dietary: ['halal'] });
    for (const name of payload.meals as string[]) expect(derivedTags(name)).toContain('halal');
  });

  it('keeps the payload compact enough for the model context', () => {
    const { model_payload } = executeBudgetMeals({ budget: 60 });
    expect(JSON.stringify(model_payload).length).toBeLessThan(6000);
  });
});

describe('budgetMealsFallbackText', () => {
  it('returns grounded useful details when post-tool model JSON is malformed', () => {
    const payload = executeBudgetMeals({ budget: 12, dietary: ['vegetarian'] }).model_payload;
    const text = budgetMealsFallbackText(payload);
    expect(text).toContain('rough own-brand basket');
    expect(text).toContain('£12.00 budget');
    expect(text).toContain((payload.meals as string[])[0]);
    expect(text).toContain('not live shelf prices');
  });

  it('handles no-match and too-small results without an empty promise', () => {
    expect(budgetMealsFallbackText({ no_matches: true })).toContain('no matching meal plan');
    const tiny = planBudgetMeals({ budget: 0.2 }) as unknown as Record<string, unknown>;
    expect(budgetMealsFallbackText(tiny)).toContain('cheapest matching basket');
  });
});
