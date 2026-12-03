// R8-4 (24 Nov 2026): the four over templates lost "No stress". An approved body cannot be edited on Twilio, so the new wording is
// submitted under <name>_v2 while the code name and the env var names stay the same.
import { describe, expect, it } from 'vitest';
import { buildPlan, contentBody, decide, sourceTemplates } from '../scripts/submit-templates';
import { submitName, templateEnvName, TEMPLATES } from '../src/transport/templates';

const OVER = ['stash_over_today', 'stash_over_week', 'stash_over_on_day', 'stash_over_yesterday'] as const;

describe('over templates, second wording', () => {
  it('no over template says "No stress"', () => {
    for (const name of OVER) expect(TEMPLATES[name].body).not.toMatch(/no stress/i);
  });

  it('a changed body is submitted as <name>_v2; an unchanged one keeps its name', () => {
    expect(submitName('stash_over_today', TEMPLATES.stash_over_today)).toBe('stash_over_today_v2');
    expect(submitName('stash_daily_morning', TEMPLATES.stash_daily_morning)).toBe('stash_daily_morning');
    expect(submitName('x', { revision: 1 })).toBe('x');
  });

  it('the env var keeps the code name', () => {
    expect(templateEnvName('stash_over_today', 'en_GB')).toBe('WA_TEMPLATE_OVER_TODAY_EN_GB');
  });

  it('the plan creates the new name even though the old one is approved, and skips it once it exists', () => {
    const { items, problems } = buildPlan(sourceTemplates(), 'https://example.test');
    expect(problems).toEqual([]);
    for (const name of OVER) {
      const mine = items.filter((i) => i.codeName === name);
      expect(mine.map((i) => i.name)).toEqual([`${name}_v2`, `${name}_v2`]);
      const item = mine[0]!;
      expect(contentBody(item).friendly_name).toBe(`${name}_v2`);
      expect(Object.keys(item.variables).length).toBe(TEMPLATES[name].vars.length);
      const old = [{ friendly_name: name, language: item.language, sid: 'HX' + '0'.repeat(32), approval_requests: { status: 'approved', name } }];
      expect(decide(item, old)).toEqual({ action: 'create' });
      const now = [...old, { friendly_name: `${name}_v2`, language: item.language, sid: 'HX' + '1'.repeat(32), approval_requests: { status: 'pending', name: `${name}_v2` } }];
      expect(decide(item, now)).toEqual({ action: 'skip', sid: 'HX' + '1'.repeat(32), status: 'pending' });
    }
    // (Owner, 3 Dec 2026: the two weekly recaps are revision 2 as well, for their "Full recap" button.)
    expect(items.filter((i) => i.codeName).length).toBe((OVER.length + 2) * 2);
  });
});
