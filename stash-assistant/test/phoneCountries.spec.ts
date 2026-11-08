import { describe, expect, it } from 'vitest';
// @ts-expect-error plain browser module, no types
import { COUNTRIES, guessCountry, toE164 } from '../web/phone-countries.js';

describe('early access phone numbers (UK, EU, Canada, US)', () => {
  it('covers the UK, all 27 EU countries, Canada and the US', () => {
    expect(COUNTRIES).toHaveLength(30);
    expect(COUNTRIES.slice(0, 3).map((c: { iso: string }) => c.iso)).toEqual(['GB', 'US', 'CA']);
  });

  it.each([
    ['GB', '07700 900123', '+447700900123'],
    ['GB', '+44 (0)7700 900123', '+447700900123'],
    ['GB', '0044 7700 900123', '+447700900123'],
    ['US', '(201) 555-0123', '+12015550123'],
    ['US', '1 201 555 0123', '+12015550123'],
    ['CA', '416-555-0123', '+14165550123'],
    ['FR', '06 12 34 56 78', '+33612345678'],
    ['DE', '0151 23456789', '+4915123456789'],
    ['IE', '085 012 3456', '+353850123456'],
    ['IT', '312 345 6789', '+393123456789'],
    ['GB', '+33 6 12 34 56 78', '+33612345678'], // full international number wins over the picker
  ])('%s %s -> %s', (iso, typed, want) => expect(toE164(iso, typed)).toEqual({ e164: want }));

  it.each([
    ['GB', ''], ['GB', '01632 960123'], ['US', '555'], ['GB', '+61 412 345 678'], ['XX', '07700 900123'],
  ])('rejects %s %j in plain words', (iso, typed) => {
    expect(toE164(iso, typed).error).toMatch(/^[A-Z].+\.$/);
  });

  it('picks a starting country from the browser language, else the UK', () => {
    expect(guessCountry(['fr-FR'])).toBe('FR');
    expect(guessCountry(['en-US'])).toBe('US');
    expect(guessCountry(['fr-CA', 'fr'])).toBe('CA');
    expect(guessCountry(['ja-JP'])).toBe('GB');
    expect(guessCountry([])).toBe('GB');
  });
});
