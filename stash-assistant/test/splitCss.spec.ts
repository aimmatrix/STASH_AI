// web/split.css (task 11.3 rework): a `font:` shorthand with `inherit` as its family is invalid CSS, so the browser drops the whole
// declaration and the buttons fall back to the default (about 13px, regular): the page then fails at large text. Only a bare
// `font: inherit` is valid.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('../web/split.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

describe('web/split.css', () => {
  it('no font shorthand uses inherit as the family', () => {
    const fonts = [...css.matchAll(/(?:^|[;{\s])font\s*:\s*([^;}]+)/g)].map((m) => m[1].trim());
    expect(fonts.length).toBeGreaterThan(0);
    for (const value of fonts) {
      if (/\binherit\b/i.test(value)) expect(value, value).toBe('inherit');
    }
  });

  it('the buttons set their own size and weight in rem', () => {
    for (const sel of ['.copy, .btn-outline', '.btn']) {
      const rule = css.match(new RegExp(`(?:^|\\n)${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`))?.[1] ?? '';
      expect(rule, sel).toMatch(/font-size:\s*[\d.]+rem/);
      expect(rule, sel).toMatch(/font-weight:\s*600/);
    }
  });
});
