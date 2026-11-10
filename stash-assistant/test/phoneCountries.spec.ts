import { describe, expect, it } from 'vitest';
// @ts-expect-error plain browser module, no types
import { COUNTRIES, guessCountry, toE164 } from '../web/phone-countries.js';

describe('early access phone numbers (UK, Canada, US, Nigeria; not the EU yet)', () => {
  it('covers the UK, the US, Canada and Nigeria only', () => {
    expect(COUNTRIES.map((c: { iso: string }) => c.iso)).toEqual(['GB', 'US', 'CA', 'NG']);
  });

  it.each([
    ['GB', '07700 900123', '+447700900123'],
    ['GB', '+44 (0)7700 900123', '+447700900123'],
    ['GB', '0044 7700 900123', '+447700900123'],
    ['US', '(201) 555-0123', '+12015550123'],
    ['US', '1 201 555 0123', '+12015550123'],
    ['CA', '416-555-0123', '+14165550123'],
    ['NG', '0803 123 4567', '+2348031234567'],
    ['NG', '0906 123 4567', '+2349061234567'],
    ['NG', '+234 (0)803 123 4567', '+2348031234567'],
    ['GB', '+234 803 123 4567', '+2348031234567'],
    ['GB', '+1 201 555 0123', '+12015550123'], // a full international number wins over the picker
  ])('%s %s -> %s', (iso, typed, want) => expect(toE164(iso, typed)).toEqual({ e164: want }));

  it.each([
    ['GB', ''], ['GB', '01632 960123'], ['US', '555'], ['GB', '+61 412 345 678'], ['GB', '+33 6 12 34 56 78'], ['FR', '06 12 34 56 78'], ['NG', '01 234 5678'], ['NG', '0803 123 456'],
  ])('rejects %s %j in plain words', (iso, typed) => {
    expect(toE164(iso, typed).error).toMatch(/^[A-Z].+\.$/);
  });

  it('picks a starting country from the browser language, else the UK', () => {
    expect(guessCountry(['fr-FR'])).toBe('GB');
    expect(guessCountry(['en-US'])).toBe('US');
    expect(guessCountry(['fr-CA', 'fr'])).toBe('CA');
    expect(guessCountry(['en-NG'])).toBe('NG');
    expect(guessCountry(['ja-JP'])).toBe('GB');
    expect(guessCountry([])).toBe('GB');
  });
});
