// Which country someone banks in, and so which provider links their bank and
// which currency Stash talks in. The phone number decides by default; the user
// can correct it in the chat ("Banking in Nigeria instead? Reply 2").
import type { BankProviderId, CountryCode, CurrencyCode, Profile, TimeZone } from '../types';
import { homeCountryOn, northAmericaBanksOn, ukBanksOnly } from '../features';
import { homeZoneOf } from './markets';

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
  // NORTH_AMERICA_BANKS_ENABLED=1 only (countryList): Canadian and US banks through Plaid. Both dial +1, so a +1 number says neither:
  // they are never in COUNTRY_LIST, so countryFromPhone returns undefined for +1 and the person is asked.
  CA: { code: 'CA', name: 'Canada', banks: 'Canadian banks', currency: 'CAD', dial: '1', tz: 'America/Toronto', defaultProvider: 'plaid', replyKey: '3' },
  US: { code: 'US', name: 'the US', banks: 'US banks', currency: 'USD', dial: '1', tz: 'America/New_York', defaultProvider: 'plaid', replyKey: '4' },
};

/** The countries a phone prefix can decide (and the switch-off list): the UK and Nigeria. */
export const COUNTRY_LIST: CountryInfo[] = [COUNTRIES.GB, COUNTRIES.NG];

/**
 * The countries someone can pick to bank in: the UK and Nigeria, and Canada and the US with NORTH_AMERICA_BANKS_ENABLED=1.
 * UK_BANKS_ONLY=1: the UK alone (it wins over NORTH_AMERICA_BANKS_ENABLED).
 */
export function countryList(env: Record<string, string | undefined> = process.env): CountryInfo[] {
  if (ukBanksOnly(env)) return [COUNTRIES.GB];
  return northAmericaBanksOn(env) ? [...COUNTRY_LIST, COUNTRIES.CA, COUNTRIES.US] : COUNTRY_LIST;
}

/** Can someone bank in this country now? GB and NG always; CA and US only with NORTH_AMERICA_BANKS_ENABLED=1. */
export function countryOpen(country: CountryCode, env: Record<string, string | undefined> = process.env): boolean {
  return countryList(env).some((c) => c.code === country);
}

/**
 * Who can JOIN now (owner decision of 24 Nov 2026): UK mobile numbers only, at the public sign-up and the waitlist checkout, matching
 * stashai.co.uk. This only gates new people coming in: anyone already in keeps their country and bank exactly as before.
 */
export const JOIN_UK_ONLY_LINE = 'Stash is UK only for now. Enter a UK mobile number, like 07700 900123.';
/** A UK mobile as E.164: +447 and nine more digits. */
export function isUkMobile(phone: string): boolean {
  return /^\+447\d{9}$/.test(phone);
}

/**
 * The country a NEW person banks in, from their number: UK_BANKS_ONLY=1 makes it the UK for every number; otherwise the prefix guesses
 * (countryFromPhone) and undefined means Stash asks.
 */
export function signupCountry(phone: string, env: Record<string, string | undefined> = process.env): CountryCode | undefined {
  return ukBanksOnly(env) ? 'GB' : countryFromPhone(phone);
}

/** '+447700900123' -> 'GB', '+2348012345678' -> 'NG', anything else -> undefined (Stash asks). */
export function countryFromPhone(phone: string): CountryCode | undefined {
  const digits = phone.replace(/\D/g, '');
  return COUNTRY_LIST.find((c) => digits.startsWith(c.dial))?.code;
}

/**
 * The one place that decides a user's time zone. What the profile knows, strongest first:
 * the country they bank in, the currency (a linked or chosen account), the phone prefix, a
 * zone already stored. Anything unclear is London.
 *
 * HOME_COUNTRY_ENABLED=1 (bank/markets.ts homeZoneOf): once they have SAID where they live, that country decides first: the zone
 * they chose in it (homeTz), else its only zone. A country with several zones and none chosen yet keeps the order above. Flag off
 * or not said: exactly the order above. `env` is for tests; callers pass nothing.
 */
export function timeZoneFor(
  p: Pick<Profile, 'phone'> & Partial<Pick<Profile, 'country' | 'currency' | 'tz' | 'homeCountry' | 'homeTz'>>,
  env: Record<string, string | undefined> = process.env,
): TimeZone {
  const home = homeCountryOn(env) ? homeZoneOf(p) : undefined;
  if (home) return home;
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
  // Every country's currency (CAD -> CA, USD -> US too), so a dollar profile is never priced or counted as the UK.
  return p.country
    ?? Object.values(COUNTRIES).find((c) => c.currency === p.currency)?.code
    ?? countryFromPhone(p.phone ?? '')
    ?? 'GB';
}

/** Re-derives profile.tz from what the profile now knows (call after the country, currency, homeCountry or homeTz changes). */
export function syncTimeZone(profile: Profile, env: Record<string, string | undefined> = process.env): void {
  profile.tz = timeZoneFor(profile, env);
}

const WORDS: Record<CountryCode, RegExp> = {
  GB: /^(?:1|uk|u\.k\.?|gb|great britain|britain|united kingdom|england|scotland|wales|northern ireland|london|the uk)$/,
  NG: /^(?:2|ng|nigeria|naija|lagos|abuja|nigerian)$/,
  CA: /^(?:3|ca|canada|canadian|toronto|montreal|vancouver|calgary|ottawa)$/,
  US: /^(?:4|us|u\.s\.?|usa|u\.s\.a\.?|america|united states|united states of america|the us|the usa|the states|states|american|new york|california|texas)$/,
};

/** A reply that names a country: '2', 'Nigeria', 'uk', "I'm in Nigeria". */
export function parseCountryReply(text: string, env: Record<string, string | undefined> = process.env): CountryCode | undefined {
  const t = text.toLowerCase().replace(/[^a-z0-9. ]/g, ' ').replace(/\s+/g, ' ').trim()
    .replace(/^(?:i m |im |i am |in |i bank in |banking in |my bank is in |it s |its )+/, '')
    .replace(/^(?:in |the )/, '')
    .trim();
  for (const c of countryList(env)) if (WORDS[c.code].test(t)) return c.code;
  return undefined;
}

export function providerFor(country: CountryCode, env: Record<string, string | undefined>): BankProviderId {
  const override = env[`BANK_PROVIDER_${country}`]?.trim().toLowerCase();
  if (override === 'truelayer' || override === 'mono' || override === 'plaid' || override === 'lunchflow' || override === 'fena' || override === 'demo') return override;
  return COUNTRIES[country].defaultProvider;
}

/** Providers that only READ a bank (Fena's AIS Data API, Lunch Flow): a bank linked through them can never pay (sendMoneyTurn canSend). */
const READ_ONLY_PROVIDERS: ReadonlySet<BankProviderId> = new Set<BankProviderId>(['fena', 'lunchflow']);

/** Whether a new UK link can be a bank that pays: false while the UK is pointed at a read-only provider (BANK_PROVIDER_GB=fena). */
export function ukLinksCanPay(env: Record<string, string | undefined>): boolean {
  return !READ_ONLY_PROVIDERS.has(providerFor('GB', env));
}
