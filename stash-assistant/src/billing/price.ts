// THE price of Stash, per country (task 5.3; Nigeria's default task 8.3). Every place that shows a price or builds a checkout reads it
// from here: the chat copy (copy/linking.ts), the trial messages (brain/trial.ts), the pay page and the Stripe Checkout
// (server/linkRoutes.ts). Nothing else writes an amount.
//
//   GB  GBP 4.99 a month, fixed (the text "£4.99 a month" is the same as before).
//   CA  CAD 8.99 a month and US  USD 6.99 a month, fixed (NORTH_AMERICA_BANKS_ENABLED=1 only; no one else banks there).
//   NG  NGN 6,000 a month by default (NG_MONTHLY_DEFAULT_KOBO, OWNER ASSUMPTION A), through Stripe. PRICE_NG_MONTHLY (in kobo, an
//       integer: 600000 = ₦6,000) overrides it. A malformed override falls back to the DEFAULT, never to "no price".
//
// "No price at all" (DEFAULT_MONTHLY_MINOR[country] null) is kept for a country added before its price is decided: such a country gets
// the "price coming soon" path (no price shown, no pay link, no checkout, no trial end). No country is unpriced by default any more.
//
// Fail-safe direction: never show, link or charge a price that is not configured. A PRICE_NG_MONTHLY that is not a plain positive
// integer within a sane range (a typo, "3000.50", "free", 0, a negative, a number so large it must be a slip) is ignored and the
// default is used: the person still has a payable price, and it is the one the owner set as the default.
import type { CountryCode, CurrencyCode, Profile } from '../types';
import { countryFor } from '../bank/countries';
import { formatIn } from '../money';

export type PriceEnv = Record<string, string | undefined>;

export interface Price {
  country: CountryCode;
  currency: CurrencyCode;
  /** In the currency's minor unit (pence, kobo): what Stripe is asked to charge each month. */
  amountMinor: number;
  /** The text everything shows: '£4.99 a month', '₦6,000 a month'. */
  line: string;
}

/** The UK price, in pence. */
export const GB_MONTHLY_PENCE = 499;
/** OWNER ASSUMPTION A: the Nigerian price when PRICE_NG_MONTHLY is not set (or not valid): ₦6,000 a month, in kobo. */
export const NG_MONTHLY_DEFAULT_KOBO = 600_000;
/** The largest Nigerian price accepted, in kobo (N1,000,000 a month): anything above it is taken for a slip (naira typed as kobo and so on). */
export const NG_MONTHLY_MAX_KOBO = 100_000_000;

const CURRENCY: Record<CountryCode, CurrencyCode> = { GB: 'GBP', NG: 'NGN', CA: 'CAD', US: 'USD' };

/**
 * Each country's monthly price in minor units when nothing overrides it. null = that country has no price at all (the "price coming
 * soon" path). Mutable only so a test can stand in for a future unpriced country; production code never writes it.
 */
// CA and US (NORTH_AMERICA_BANKS_ENABLED): $8.99 CAD and $6.99 USD a month, the UK's £4.99 scaled like the money thresholds (money.ts:
// x about 1.75 for CAD, x about 1.25 for USD) and rounded up to a .99 price.
export const CA_MONTHLY_CENTS = 899;
export const US_MONTHLY_CENTS = 699;
export const DEFAULT_MONTHLY_MINOR: Record<CountryCode, number | null> = { GB: GB_MONTHLY_PENCE, NG: NG_MONTHLY_DEFAULT_KOBO, CA: CA_MONTHLY_CENTS, US: US_MONTHLY_CENTS };

function make(country: CountryCode, currency: CurrencyCode, amountMinor: number): Price {
  return { country, currency, amountMinor, line: `${formatIn(currency, amountMinor)} a month` };
}

/** PRICE_NG_MONTHLY as kobo, or undefined when it is unset or not a sane whole number (then the default applies). */
export function ngOverride(env: PriceEnv): number | undefined {
  const raw = env.PRICE_NG_MONTHLY?.trim();
  if (!raw || !/^[0-9]{1,12}$/.test(raw)) return undefined;
  const kobo = Number(raw);
  if (!Number.isSafeInteger(kobo) || kobo <= 0 || kobo > NG_MONTHLY_MAX_KOBO) return undefined;
  return kobo;
}

/** The price in a country, or null when that country has no price at all (none by default; see DEFAULT_MONTHLY_MINOR). */
export function priceFor(country: CountryCode, env: PriceEnv = process.env): Price | null {
  if (country === 'GB') return make('GB', 'GBP', GB_MONTHLY_PENCE);
  const amount = (country === 'NG' ? ngOverride(env) : undefined) ?? DEFAULT_MONTHLY_MINOR[country];
  return amount ? make(country, CURRENCY[country], amount) : null;
}

/** The price this person is asked to pay (by the country their profile says), or null when their country has none. */
export function priceForUser(profile: Pick<Profile, 'phone'> & Partial<Pick<Profile, 'country' | 'currency'>>, env: PriceEnv = process.env): Price | null {
  return priceFor(countryFor(profile), env);
}
