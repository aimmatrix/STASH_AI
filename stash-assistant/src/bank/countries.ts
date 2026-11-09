// Which country someone banks in, and so which provider links their bank and
// which currency Stash talks in. The phone number decides by default; the user
// can correct it in the chat ("Banking in Nigeria instead? Reply 2").
import type { BankProviderId, CountryCode, CurrencyCode } from '../types';

export interface CountryInfo {
  code: CountryCode;
  /** As it reads in a sentence: 'the UK', 'Nigeria'. */
  name: string;
  /** 'UK banks', 'Nigerian banks'. */
  banks: string;
  currency: CurrencyCode;
  dial: string;
  /** The provider used unless BANK_PROVIDER_<CODE> overrides it (e.g. BANK_PROVIDER_GB=plaid). */
  defaultProvider: BankProviderId;
  /** The number the user replies to pick it. */
  replyKey: string;
}

export const COUNTRIES: Record<CountryCode, CountryInfo> = {
  GB: { code: 'GB', name: 'the UK', banks: 'UK banks', currency: 'GBP', dial: '44', defaultProvider: 'truelayer', replyKey: '1' },
  NG: { code: 'NG', name: 'Nigeria', banks: 'Nigerian banks', currency: 'NGN', dial: '234', defaultProvider: 'mono', replyKey: '2' },
};

export const COUNTRY_LIST: CountryInfo[] = [COUNTRIES.GB, COUNTRIES.NG];

/** '+447700900123' -> 'GB', '+2348012345678' -> 'NG', anything else -> undefined (Stash asks). */
export function countryFromPhone(phone: string): CountryCode | undefined {
  const digits = phone.replace(/\D/g, '');
  return COUNTRY_LIST.find((c) => digits.startsWith(c.dial))?.code;
}

const WORDS: Record<CountryCode, RegExp> = {
  GB: /^(?:1|uk|u\.k\.?|gb|great britain|britain|united kingdom|england|scotland|wales|northern ireland|london|the uk)$/,
  NG: /^(?:2|ng|nigeria|naija|lagos|abuja|nigerian)$/,
};

/** A reply that names a country: '2', 'Nigeria', 'uk', "I'm in Nigeria". */
export function parseCountryReply(text: string): CountryCode | undefined {
  const t = text.toLowerCase().replace(/[^a-z0-9. ]/g, ' ').replace(/\s+/g, ' ').trim()
    .replace(/^(?:i m |im |i am |in |i bank in |banking in |my bank is in |it s |its )+/, '')
    .replace(/^(?:in |the )/, '')
    .trim();
  for (const c of COUNTRY_LIST) if (WORDS[c.code].test(t)) return c.code;
  return undefined;
}

export function providerFor(country: CountryCode, env: Record<string, string | undefined>): BankProviderId {
  const override = env[`BANK_PROVIDER_${country}`]?.trim().toLowerCase();
  if (override === 'truelayer' || override === 'mono' || override === 'plaid' || override === 'demo') return override;
  return COUNTRIES[country].defaultProvider;
}
