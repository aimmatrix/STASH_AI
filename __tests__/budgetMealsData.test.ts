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
