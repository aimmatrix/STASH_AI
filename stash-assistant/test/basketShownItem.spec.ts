// Live basket check, 17 Nov 2026: "McVitie's digestives" was shown as "Mcvitie's digestives" (the basket keeps words in lower case).
import { describe, expect, it } from 'vitest';
import { shownItem } from '../src/copy/basket';

describe('shownItem', () => {
  it('a capital first, and brands with a capital inside the word spelt as the brand', () => {
    expect(shownItem("mcvitie's digestives")).toBe("McVitie's digestives");
    expect(shownItem('mcvities digestives')).toBe("McVitie's digestives");
    expect(shownItem("2 mccoy's crisps")).toBe("2 McCoy's crisps");
    expect(shownItem('m&s sandwich')).toBe('M&S sandwich');
    expect(shownItem('pg tips')).toBe('PG tips');
    expect(shownItem('kitkat chunky')).toBe('KitKat chunky');
  });
  it('everything else is the person\'s words as before', () => {
    expect(shownItem('warburtons toastie')).toBe('Warburtons toastie');
    expect(shownItem('pizzas')).toBe('Pizzas');
    expect(shownItem('pg')).toBe('Pg');
    expect(shownItem('milk?*')).toBe('Milk');
  });
});
