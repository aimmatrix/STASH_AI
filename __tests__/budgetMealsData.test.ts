// Data-integrity checks for the "what can I cook on £X" budget-meals table.
// Mirrors the import pattern used by __tests__/atlasCheckinDetect.test.ts —
// the module is pure data/types with no Deno imports, so jest can import it
// directly from supabase/functions/.

import { MEAL_COMBOS, STAPLES, type StapleItem } from '../supabase/functions/gemini-proxy/budgetMealsData';

describe('budgetMealsData', () => {
  it('has staple and combo counts within the required ranges', () => {
    expect(STAPLES.length).toBeGreaterThanOrEqual(170);
    expect(STAPLES.length).toBeLessThanOrEqual(190);
    expect(MEAL_COMBOS.length).toBeGreaterThanOrEqual(55);
    expect(MEAL_COMBOS.length).toBeLessThanOrEqual(65);
  });

  it('has unique staple ids', () => {
    const ids = STAPLES.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('has unique combo ids', () => {
    const ids = MEAL_COMBOS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('every combo item_id resolves to a STAPLES id', () => {
    const stapleIds = new Set(STAPLES.map((s) => s.id));
    for (const combo of MEAL_COMBOS) {
      for (const itemId of combo.item_ids) {
        expect(stapleIds.has(itemId)).toBe(true);
      }
    }
  });

  it('every combo optional_item_id resolves to a STAPLES id', () => {
    const stapleIds = new Set(STAPLES.map((s) => s.id));
    for (const combo of MEAL_COMBOS) {
      for (const itemId of combo.optional_item_ids ?? []) {
        expect(stapleIds.has(itemId)).toBe(true);
      }
    }
  });

  it('has discounter <= mid for every staple', () => {
    for (const s of STAPLES) {
      expect(s.price.discounter).toBeLessThanOrEqual(s.price.mid);
    }
  });

  it('has strictly positive prices for every staple', () => {
    for (const s of STAPLES) {
      expect(s.price.discounter).toBeGreaterThan(0);
      expect(s.price.mid).toBeGreaterThan(0);
    }
  });

  it('tags every vegan staple as vegetarian too', () => {
    const offenders: string[] = [];
    for (const s of STAPLES) {
      if (s.tags?.includes('vegan') && !s.tags.includes('vegetarian')) {
        offenders.push(s.id);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('never tags a staple as halal when it also carries no vegetarian/vegan/gluten_free-only-plant hint incorrectly for raw meat items', () => {
    // Sanity spot-check: items whose name implies raw supermarket meat (chicken/beef/pork/
    // lamb/turkey/bacon/gammon cuts) should not be tagged halal unless also plant/dairy/fish.
    const meatNamePattern = /\b(chicken|beef|pork|lamb|turkey|bacon|gammon|sausage)\b/i;
    const offenders: string[] = [];
    for (const s of STAPLES) {
      if (meatNamePattern.test(s.name) && s.tags?.includes('halal')) {
        offenders.push(s.id);
      }
    }
    expect(offenders).toEqual([]);
  });

  // --- review fix 2026-08-26: allergy/dietary safety -----------------------
  // `avoid` used to match staple NAMES only, so "no pork" sailed past Streaky
  // bacon and Gammon steaks, "no fish" past Tinned tuna, "no nuts" past Peanut
  // butter, and "dairy" matched literally nothing. Food-type keywords close it.

  it('gives every pig-meat staple pork + meat avoid keywords', () => {
    for (const id of ['pork_sausages_400g', 'pork_chops_500g', 'bacon_streaky_300g', 'gammon_steaks_2pack']) {
      const item = STAPLES.find((s) => s.id === id)!;
      expect(item.avoid_keywords ?? []).toEqual(expect.arrayContaining(['pork', 'meat']));
    }
  });

  it('gives every mammal/bird-meat staple a meat avoid keyword', () => {
    for (const id of [
      'chicken_thighs_1kg', 'chicken_breast_650g', 'chicken_drumsticks_1kg', 'chicken_wings_1kg',
      'beef_mince_5pct_500g', 'beef_mince_20pct_500g', 'turkey_mince_500g',
      'chicken_nuggets_frozen_400g', 'soup_chicken_tin_400g',
    ]) {
      const item = STAPLES.find((s) => s.id === id)!;
      expect(item.avoid_keywords ?? []).toContain('meat');
    }
  });

  it('gives every fish/seafood staple fish + seafood avoid keywords', () => {
    for (const id of [
      'tuna_tin_160g', 'salmon_tin_213g', 'sardines_tin_120g',
      'prawns_frozen_200g', 'fish_fingers_frozen_10pack', 'worcester_sauce_150ml',
    ]) {
      const item = STAPLES.find((s) => s.id === id)!;
      expect(item.avoid_keywords ?? []).toEqual(expect.arrayContaining(['fish', 'seafood']));
    }
  });

  it('gives peanut butter singular AND plural nut avoid keywords', () => {
    const pb = STAPLES.find((s) => s.id === 'peanut_butter_340g')!;
    expect(pb.avoid_keywords ?? []).toEqual(expect.arrayContaining(['nut', 'nuts', 'peanut', 'peanuts']));
  });

  it('gives every non-vegan dairy staple a dairy avoid keyword', () => {
    const offenders: string[] = [];
    for (const s of STAPLES) {
      if (s.category !== 'dairy') continue;
      if (s.tags?.includes('vegan')) continue; // margarine spread is not dairy at all
      if (!(s.avoid_keywords ?? []).includes('dairy')) offenders.push(s.id);
    }
    expect(offenders).toEqual([]);
    // …and the cheeses that live outside the dairy category are covered too.
    for (const id of ['halloumi_225g', 'pesto_basil_190g', 'pizza_frozen_margherita']) {
      expect(STAPLES.find((s) => s.id === id)!.avoid_keywords ?? []).toEqual(
        expect.arrayContaining(['dairy', 'cheese']),
      );
    }
  });

  it('gives every staple that is not gluten_free a gluten avoid keyword', () => {
    const offenders: string[] = [];
    for (const s of STAPLES) {
      if (s.tags?.includes('gluten_free')) continue;
      if (!(s.avoid_keywords ?? []).includes('gluten')) offenders.push(s.id);
    }
    expect(offenders).toEqual([]);
  });

  it('gives every soy staple soy + soya avoid keywords', () => {
    for (const id of ['tofu_firm_396g', 'tofu_silken_349g', 'tempeh_200g', 'soy_sauce_150ml', 'edamame_frozen_300g']) {
      expect(STAPLES.find((s) => s.id === id)!.avoid_keywords ?? []).toEqual(
        expect.arrayContaining(['soy', 'soya']),
      );
    }
  });

  it('gives every egg-bearing staple egg + eggs avoid keywords', () => {
    for (const id of ['eggs_15', 'eggs_6', 'noodles_egg_300g', 'mayo_500g']) {
      expect(STAPLES.find((s) => s.id === id)!.avoid_keywords ?? []).toEqual(
        expect.arrayContaining(['egg', 'eggs']),
      );
    }
  });

  it('keeps avoid_keywords lower-case, non-empty and duplicate-free', () => {
    for (const s of STAPLES) {
      const kws = s.avoid_keywords;
      if (kws === undefined) continue;
      expect(kws.length).toBeGreaterThan(0);
      expect(new Set(kws).size).toBe(kws.length);
      for (const k of kws) {
        expect(k).toBe(k.toLowerCase());
        expect(k.trim()).toBe(k);
        expect(k.length).toBeGreaterThan(0);
      }
    }
  });

  // --- review fix 2026-08-26: halal under-tagging --------------------------
  // Plant foods, eggs, the milk basics and fish are halal as sold own-brand.
  // Cheese (rennet) and every meat are deliberately left untagged.

  it('tags every vegan staple halal', () => {
    const offenders = STAPLES.filter((s) => s.tags?.includes('vegan') && !s.tags.includes('halal')).map((s) => s.id);
    expect(offenders).toEqual([]);
  });

  it('tags eggs, the milk basics, yogurt and butter halal', () => {
    for (const id of [
      'eggs_15', 'eggs_6',
      'milk_whole_4pt', 'milk_semi_4pt', 'milk_skimmed_4pt', 'milk_uht_1l',
      'butter_block_250g', 'yogurt_natural_500g', 'yogurt_greek_500g', 'skyr_yogurt_450g',
    ]) {
      expect(STAPLES.find((s) => s.id === id)!.tags ?? []).toContain('halal');
    }
  });

  it('tags every fish staple halal', () => {
    for (const id of ['tuna_tin_160g', 'salmon_tin_213g', 'sardines_tin_120g', 'prawns_frozen_200g', 'fish_fingers_frozen_10pack']) {
      expect(STAPLES.find((s) => s.id === id)!.tags ?? []).toContain('halal');
    }
  });

  it('never tags a cheese staple halal (rennet is ambiguous)', () => {
    const cheeses = STAPLES.filter((s) => (s.avoid_keywords ?? []).includes('cheese'));
    expect(cheeses.length).toBeGreaterThanOrEqual(5);
    for (const c of cheeses) expect(c.tags ?? []).not.toContain('halal');
  });

  it('never tags a meat staple halal', () => {
    for (const s of STAPLES) {
      if ((s.avoid_keywords ?? []).includes('meat')) expect(s.tags ?? []).not.toContain('halal');
    }
  });

  it('categories are within the allowed enum', () => {
    const allowed = new Set([
      'carb',
      'protein',
      'veg',
      'fruit',
      'dairy',
      'tinned',
      'frozen',
      'condiment',
      'bakery',
    ]);
    for (const s of STAPLES as StapleItem[]) {
      expect(allowed.has(s.category)).toBe(true);
    }
  });
});
