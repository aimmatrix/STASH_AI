import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearMerchantLookupCache, lookupMerchant, MERCHANT_LOOKUP_CACHE_LIMIT, merchantLookupCacheSize, MERCHANTS,
} from '../src/fixtures/merchants';
import { PERSONA_LIST } from '../src/fixtures/personas';

/** The answer with no memory at all: the first pattern in the table that matches. */
const scan = (text: string) => (text ? MERCHANTS.find((e) => e.pattern.test(text))?.info : undefined);

const MIXED = [
  'SPOTIFY P1A2B3', 'NETFLIX.COM', 'UBER *EATS 8H2K', 'UBER BV', 'ROOFOODS LTD', 'AMAZON.CO.UK*2H7', 'SHELL 4412',
  'LANDLORD LTD RENT', 'ACME LTD SALARY', 'J SMITH', 'MUM', 'A PATEL', 'a made up shop nobody has heard of', '',
  'spotify', 'Spotify', 'netflix', 'TESCO STORES 3317 LONDON', 'OCTOPUS ENERGY', 'DUOLINGO', '   ', '£££',
];

describe('lookupMerchant remembers answers without changing them', () => {
  beforeEach(() => clearMerchantLookupCache());

  it('every pattern in the table is non-sticky, so a match depends only on the text', () => {
    expect(MERCHANTS.length).toBeGreaterThan(50);
    for (const e of MERCHANTS) expect(e.pattern.flags, String(e.pattern)).not.toMatch(/[gy]/);
  });

  it('gives the same answer cold, warm and from a plain scan, for a mixed list', () => {
    const history = PERSONA_LIST.flatMap((p) => p.history('2026-11-09').map((t) => t.description));
    const list = [...MIXED, ...history];
    const cold = list.map((d) => lookupMerchant(d));
    expect(merchantLookupCacheSize()).toBeGreaterThan(0);
    const warm = list.map((d) => lookupMerchant(d));
    const reversed = [...list].reverse().map((d) => lookupMerchant(d)).reverse();
    list.forEach((d, i) => {
      expect(cold[i], d).toBe(scan(d));
      expect(warm[i], d).toBe(cold[i]);
      expect(reversed[i], d).toBe(cold[i]);
    });
    expect(cold.some((x) => x !== undefined)).toBe(true);
    expect(cold.some((x) => x === undefined)).toBe(true);
  });

  it('remembers "no match" too, and an empty text is never stored', () => {
    expect(lookupMerchant('a made up shop nobody has heard of')).toBeUndefined();
    expect(merchantLookupCacheSize()).toBe(1);
    expect(lookupMerchant('a made up shop nobody has heard of')).toBeUndefined();
    expect(merchantLookupCacheSize()).toBe(1);
    expect(lookupMerchant('')).toBeUndefined();
    expect(merchantLookupCacheSize()).toBe(1);
  });

  it('the memory never grows past its cap, and answers stay right after it is emptied', () => {
    expect(MERCHANT_LOOKUP_CACHE_LIMIT).toBe(5000);
    for (let i = 0; i < MERCHANT_LOOKUP_CACHE_LIMIT * 2 + 17; i++) {
      lookupMerchant(i % 3 === 0 ? `SPOTIFY REF ${i}` : `UNKNOWN SHOP ${i}`);
      expect(merchantLookupCacheSize()).toBeLessThanOrEqual(MERCHANT_LOOKUP_CACHE_LIMIT);
    }
    for (const d of MIXED) expect(lookupMerchant(d), d).toBe(scan(d));
    expect(merchantLookupCacheSize()).toBeLessThanOrEqual(MERCHANT_LOOKUP_CACHE_LIMIT);
  });
});
