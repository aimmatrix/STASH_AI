import { describe, expect, it } from 'vitest';
// @ts-expect-error plain browser module, no types
import { COUNTRIES, guessCountry, toE164 } from '../web/phone-countries.js';

describe('early access phone numbers (UK only for now)', () => {
  it('covers the UK only', () => {
    expect(COUNTRIES.map((c: { iso: string }) => c.iso)).toEqual(['GB']);
  });

  it.each([
    ['GB', '07700 900123', '+447700900123'],
    ['GB', '+44 (0)7700 900123', '+447700900123'],
    ['GB', '0044 7700 900123', '+447700900123'],
    ['GB', '7700 900123', '+447700900123'],
  ])('%s %s -> %s', (iso, typed, want) => expect(toE164(iso, typed)).toEqual({ e164: want }));

  it.each([
    ['GB', ''], ['GB', '01632 960123'], ['GB', '+61 412 345 678'], ['GB', '+33 6 12 34 56 78'], ['FR', '06 12 34 56 78'],
    ['GB', '+1 201 555 0123'], ['GB', '+234 803 123 4567'], ['US', '(201) 555-0123'], ['NG', '0803 123 4567'],
  ])('rejects %s %j in plain words', (iso, typed) => {
    expect(toE164(iso, typed).error).toMatch(/^[A-Z].+\.$/);
  });

  it('starts on the UK whatever the browser language', () => {
    for (const langs of [['fr-FR'], ['en-US'], ['fr-CA', 'fr'], ['en-NG'], ['en-GB'], []]) {
      expect(guessCountry(langs)).toBe('GB');
    }
  });
});
