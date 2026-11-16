// Meta's own checks on a WhatsApp template body (15 Nov 2026: three templates came back "Failed to create template" for these).
// subCode 2388299 "Variables can't be at the start or end of the template" ('{{3}}.' at the end counts);
// subCode 2388293 "too many variables for its length" (seen at 2 plain words per variable; every accepted body has more).
import { describe, expect, it } from 'vitest';
import { TEMPLATE_NAMES, TEMPLATES, WAITLIST_WELCOME_TEMPLATE } from '../src/transport/templates';

const bodies: [string, string][] = [
  ...TEMPLATE_NAMES.map((n) => [n, (TEMPLATES as Record<string, { body: string }>)[n].body] as [string, string]),
  ['waitlist_welcome', (WAITLIST_WELCOME_TEMPLATE as { body: string }).body],
];

describe("every template body passes Meta's shape checks", () => {
  it.each(bodies)('%s: no variable at the start or the end', (_n, body) => {
    const trimmed = body.trim().replace(/[\s.!?…,:;)"'🎉☀️👋]+$/u, '');
    expect(trimmed.startsWith('{{')).toBe(false);
    expect(/\{\{\d+\}\}$/.test(trimmed)).toBe(false);
  });

  it.each(bodies)('%s: more than 2 plain words per variable', (_n, body) => {
    const vars = (body.match(/\{\{\d+\}\}/g) ?? []).length;
    if (vars === 0) return;
    const words = body.replace(/\{\{\d+\}\}/g, ' ').split(/\s+/).filter((w) => /[A-Za-z]/.test(w)).length;
    expect(words / vars).toBeGreaterThan(2);
  });
});
