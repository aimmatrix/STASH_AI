// Which country someone banks in, and so which provider links their bank and
// which currency Stash talks in. The phone number decides by default; the user
// can correct it in the chat ("Banking in Nigeria instead? Reply 2").
import type { BankProviderId, CountryCode, CurrencyCode, Profile, TimeZone } from '../types';

export interface CountryInfo {
  code: CountryCode;
  /** As it reads in a sentence: 'the UK', 'Nigeria'. */
  name: string;
  /** 'UK banks', 'Nigerian banks'. */
  banks: string;
  currency: CurrencyCode;
  dial: string;
  /** Where its people live on the clock: quiet hours, "today" and every scheduled time. */
  tz: TimeZone;
  /** The provider used unless BANK_PROVIDER_<CODE> overrides it (e.g. BANK_PROVIDER_GB=plaid). */
  defaultProvider: BankProviderId;
  /** The number the user replies to pick it. */
  replyKey: string;
}

export const COUNTRIES: Record<CountryCode, CountryInfo> = {
  GB: { code: 'GB', name: 'the UK', banks: 'UK banks', currency: 'GBP', dial: '44', tz: 'Europe/London', defaultProvider: 'truelayer', replyKey: '1' },
  NG: { code: 'NG', name: 'Nigeria', banks: 'Nigerian banks', currency: 'NGN', dial: '234', tz: 'Africa/Lagos', defaultProvider: 'mono', replyKey: '2' },
};

export const COUNTRY_LIST: CountryInfo[] = [COUNTRIES.GB, COUNTRIES.NG];

/** '+447700900123' -> 'GB', '+2348012345678' -> 'NG', anything else -> undefined (Stash asks). */
export function countryFromPhone(phone: string): CountryCode | undefined {
  const digits = phone.replace(/\D/g, '');
  return COUNTRY_LIST.find((c) => digits.startsWith(c.dial))?.code;
}

/**
 * The one place that decides a user's time zone. What the profile knows, strongest first:
 * the country they bank in, the currency (a linked or chosen account), the phone prefix, a
 * zone already stored. Anything unclear is London.
 */
export function timeZoneFor(p: Pick<Profile, 'phone'> & Partial<Pick<Profile, 'country' | 'currency' | 'tz'>>): TimeZone {
  const country = p.country
    ?? COUNTRY_LIST.find((c) => c.currency === p.currency)?.code
    ?? countryFromPhone(p.phone ?? '');
  if (country) return COUNTRIES[country].tz;
  return COUNTRY_LIST.find((c) => c.tz === p.tz)?.tz ?? 'Europe/London';
}

/**
 * The country a profile belongs to, by the same order as timeZoneFor: the country they bank in, the currency, the phone prefix.
 * Anything unclear is the UK (GB), as it is for the time zone.
 */
export function countryFor(p: Pick<Profile, 'phone'> & Partial<Pick<Profile, 'country' | 'currency'>>): CountryCode {
  return p.country
    ?? COUNTRY_LIST.find((c) => c.currency === p.currency)?.code
    ?? countryFromPhone(p.phone ?? '')
    ?? 'GB';
}

/** Re-derives profile.tz from what the profile now knows (call after the country or currency changes). */
export function syncTimeZone(profile: Profile): void {
  profile.tz = timeZoneFor(profile);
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
