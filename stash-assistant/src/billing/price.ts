// THE price of Stash, per country (task 5.3). Every place that shows a price or builds a checkout reads it from here:
// the chat copy (copy/linking.ts), the trial messages (brain/trial.ts), the pay page and the Stripe Checkout
// (server/linkRoutes.ts). Nothing else writes an amount.
//
//   GB  GBP 4.99 a month, fixed (the text "£4.99 a month" is the same as before this task).
//   NG  PRICE_NG_MONTHLY, in kobo (an integer: 300000 = N3,000). OWNER QUESTION: the price. With no valid value there IS no
//       Nigerian price: nothing shows a price, no pay link is sent and no checkout is made.
//
// Fail-safe direction: never show, link or charge a price that is not configured. A value that is not a plain positive integer
// within a sane range (a typo, "3000.50", "free", 0, a negative, a number so large it must be a slip) counts as NOT SET.
import type { CountryCode, CurrencyCode, Profile } from '../types';
import { countryFor } from '../bank/countries';
import { formatIn } from '../money';

export type PriceEnv = Record<string, string | undefined>;

export interface Price {
  country: CountryCode;
  currency: CurrencyCode;
  /** In the currency's minor unit (pence, kobo): what Stripe is asked to charge each month. */
  amountMinor: number;
  /** The text everything shows: '£4.99 a month', '₦3,000 a month'. */
  line: string;
}

/** The UK price, in pence. */
export const GB_MONTHLY_PENCE = 499;
/** The largest Nigerian price accepted, in kobo (N1,000,000 a month): anything above it is taken for a slip (naira typed as kobo and so on). */
export const NG_MONTHLY_MAX_KOBO = 100_000_000;

function make(country: CountryCode, currency: CurrencyCode, amountMinor: number): Price {
  return { country, currency, amountMinor, line: `${formatIn(currency, amountMinor)} a month` };
}

/** The price in a country, or null when there is none (Nigeria with PRICE_NG_MONTHLY unset or not valid). */
export function priceFor(country: CountryCode, env: PriceEnv = process.env): Price | null {
  if (country === 'GB') return make('GB', 'GBP', GB_MONTHLY_PENCE);
  const raw = env.PRICE_NG_MONTHLY?.trim();
  if (!raw || !/^[0-9]{1,12}$/.test(raw)) return null;
  const kobo = Number(raw);
  if (!Number.isSafeInteger(kobo) || kobo <= 0 || kobo > NG_MONTHLY_MAX_KOBO) return null;
  return make('NG', 'NGN', kobo);
}

/** The price this person is asked to pay (by the country their profile says), or null when their country has none yet. */
export function priceForUser(profile: Pick<Profile, 'phone'> & Partial<Pick<Profile, 'country' | 'currency'>>, env: PriceEnv = process.env): Price | null {
  return priceFor(countryFor(profile), env);
}
