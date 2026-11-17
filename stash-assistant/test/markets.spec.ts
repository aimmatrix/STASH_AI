// bank/markets.ts: the table of places someone can live, and what a person's bank says about where they live. Pure.
import { describe, expect, it } from 'vitest';
import { HOME_MARKETS, bankCountryOf, countryFromCurrency, countryNamed, homeCountryKnown, homeCountryOf, homeMarket, marketCurrency } from '../src/bank/markets';
import type { Profile, UserState } from '../src/types';

const profile = (p: Partial<Profile> = {}): Profile => ({
  userId: 'u1', name: 'Sam', phone: '+447700900123', personaId: 'bank', tz: 'Europe/London', dailyReminders: false, paused: false,
  consentAt: '2026-11-10T10:00:00.000Z', joinedAt: '2026-11-10T10:00:00.000Z', ...p,
});
const state = (p: Partial<Profile> = {}, currencies?: (string | undefined)[]): Pick<UserState, 'profile'> & Partial<Pick<UserState, 'bank'>> => ({
  profile: profile(p),
  ...(currencies ? {
    bank: { provider: 'plaid', accounts: currencies.map((currency, i) => ({ id: `a${i}`, type: 'TRANSACTION', name: 'Account', currency })), ownNames: [], status: 'ok' } as UserState['bank'],
  } : {}),
});

describe('the table', () => {
  it('has one row per code, upper-case codes, ISO-shaped currencies and plain lower-case aliases', () => {
    expect(new Set(HOME_MARKETS.map((x) => x.code)).size).toBe(HOME_MARKETS.length);
    for (const x of HOME_MARKETS) {
      expect(x.code).toMatch(/^[A-Z]{2}$/);
      expect(x.currency).toMatch(/^[A-Z]{3}$/);
      for (const a of x.aliases) expect(a).toMatch(/^[a-z0-9]+(?: [a-z0-9]+)*$/);
    }
  });
  it('no two countries share a name or an alias', () => {
    const seen = new Map<string, string>();
    for (const x of HOME_MARKETS) {
      for (const w of [x.name.toLowerCase().replace(/^the /, ''), ...x.aliases]) {
        expect(seen.get(w) ?? x.code, w).toBe(x.code);
        seen.set(w, x.code);
      }
    }
  });
  it('homeMarket reads a code in any case and nothing else', () => {
    expect(homeMarket(' ca ')?.name).toBe('Canada');
    expect(homeMarket('GB')?.adjective).toBe('UK');
    expect(homeMarket('ZZ')).toBeUndefined();
    expect(homeMarket(undefined)).toBeUndefined();
    expect(marketCurrency('ca')).toBe('CAD');
    expect(marketCurrency('ZZ')).toBeUndefined();
  });
});

describe('countryNamed: a country name on its own', () => {
  it.each([
    ['Canada', 'CA'], ['canada.', 'CA'], ['the UK', 'GB'], ['U.K.', 'GB'], ['England', 'GB'], ['United States', 'US'], ['U.S.A.', 'US'],
    ['the States', 'US'], ['America', 'US'], ['Nigeria', 'NG'], ['Türkiye', 'TR'], ['The Netherlands', 'NL'], ['Holland', 'NL'],
    ['UAE', 'AE'], ['New Zealand', 'NZ'], ['  ireland  ', 'IE'], ['US', 'US'], ['the US', 'US'],
  ])('%s -> %s', (text, code) => expect(countryNamed(text)).toBe(code));
  it.each(['in', 'no', 'it', 'be', 'at', 'ca', 'Canada goose jacket', 'I live in Canada', '', '   ', 'yes', 'Georgia'])('%j is not one', (text) => {
    expect(countryNamed(text)).toBeUndefined();
  });
});

describe('countryFromCurrency: only a currency one country uses names it', () => {
  it.each([['CAD', 'CA'], ['gbp', 'GB'], ['NGN', 'NG'], ['USD', 'US'], ['AUD', 'AU']])('%s -> %s', (c, code) => expect(countryFromCurrency(c)).toBe(code));
  it.each(['EUR', 'XXX', '', 'pounds', undefined, null])('%j names none', (c) => expect(countryFromCurrency(c)).toBeUndefined());
});

describe('bankCountryOf: the currency of the linked accounts, else the country they bank in', () => {
  it('no bank: the profile decides (country, then currency, then the phone, then GB)', () => {
    expect(bankCountryOf(state())).toBe('GB');
    expect(bankCountryOf(state({ country: 'NG', currency: 'NGN', phone: '+2348012345678' }))).toBe('NG');
    expect(bankCountryOf(state({ phone: '+15551234567' }))).toBe('GB');
  });
  it('a bank whose accounts are in Canadian dollars points to Canada', () => {
    expect(bankCountryOf(state({ country: 'GB', currency: 'GBP' }, ['CAD', 'CAD']))).toBe('CA');
  });
  it('most accounts win; a tie, a shared currency or no currency leaves it to the profile', () => {
    expect(bankCountryOf(state({ country: 'GB' }, ['GBP', 'GBP', 'USD']))).toBe('GB');
    expect(bankCountryOf(state({ country: 'GB' }, ['USD', 'USD', 'GBP']))).toBe('US');
    expect(bankCountryOf(state({ country: 'GB' }, ['USD', 'CAD']))).toBe('GB');
    expect(bankCountryOf(state({ country: 'NG', currency: 'NGN' }, ['EUR']))).toBe('NG');
    expect(bankCountryOf(state({ country: 'NG', currency: 'NGN' }, [undefined, '']))).toBe('NG');
  });
});

describe('homeCountryOf: what they said wins over what the bank says', () => {
  it('nothing said: where the bank points, and it is not "known"', () => {
    const s = state({ country: 'GB', currency: 'GBP' }, ['GBP']);
    expect(homeCountryOf(s)).toBe('GB');
    expect(homeCountryKnown(s)).toBe(false);
  });
  it('said: that country, in any case, and it is known', () => {
    const s = state({ country: 'GB', currency: 'GBP', homeCountry: 'ca' }, ['GBP']);
    expect(homeCountryOf(s)).toBe('CA');
    expect(homeCountryKnown(s)).toBe(true);
  });
  it('a stored value that is not a country in the table is ignored', () => {
    const s = state({ country: 'NG', currency: 'NGN', homeCountry: 'ZZ' });
    expect(homeCountryOf(s)).toBe('NG');
    expect(homeCountryKnown(s)).toBe(false);
  });
});
