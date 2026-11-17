// Where someone LIVES, as distinct from where they bank (bank/countries.ts). HOME_COUNTRY_ENABLED=1 only (features.ts homeCountryOn).
//
// The country a person banks in (profile.country: GB or NG) decides the bank provider, the currency Stash talks in, the time zone and
// the price of Stash. None of that changes here. The country they LIVE in decides one thing: where Stash searches for things to buy.
//
//   1. With nothing said, Stash assumes they live where their bank is: the currency of the accounts they linked names the country
//      (GBP -> the UK, NGN -> Nigeria, CAD -> Canada). A currency several countries share (EUR) names none, and the country they
//      bank in stands.
//   2. Once they say where they live ("yes" to the assumption, or "I live in Canada"), profile.homeCountry holds it and wins.
//
// FAIL-SAFE: with the flag off, or anything unreadable, the answer is the country they bank in (GB when unknown), exactly as before.
// Pure: no I/O. The table is the only list of places; brain/homeTurn.ts reads replies with it and brain/findTurn.ts searches by it.
import type { UserState } from '../types';
import { countryFor } from './countries';

export interface HomeMarket {
  /** ISO 3166-1 alpha-2, upper case. */
  code: string;
  /** As it reads after "in": 'the UK', 'Canada', 'the Netherlands'. */
  name: string;
  /** As it reads before "bank" or "shops": 'UK', 'Canadian', 'Dutch'. */
  adjective: string;
  /** ISO 4217: the currency shops there price in. */
  currency: string;
  /** Other ways people write it, lower case, letters digits and spaces only (what `countryNamed` normalises to). */
  aliases: readonly string[];
}

const m = (code: string, name: string, adjective: string, currency: string, aliases: string[] = []): HomeMarket =>
  ({ code, name, adjective, currency, aliases });

/** Every place Stash can be told someone lives. Order matters only for `countryFromCurrency` ties, and there are none it resolves. */
export const HOME_MARKETS: readonly HomeMarket[] = [
  m('GB', 'the UK', 'UK', 'GBP', ['uk', 'u k', 'gb', 'great britain', 'britain', 'united kingdom', 'england', 'scotland', 'wales', 'northern ireland']),
  m('NG', 'Nigeria', 'Nigerian', 'NGN', ['naija']),
  m('US', 'the US', 'US', 'USD', ['usa', 'u s', 'u s a', 'united states', 'united states of america', 'america', 'the states', 'states']),
  m('CA', 'Canada', 'Canadian', 'CAD'),
  m('AU', 'Australia', 'Australian', 'AUD'),
  m('NZ', 'New Zealand', 'New Zealand', 'NZD'),
  m('IE', 'Ireland', 'Irish', 'EUR', ['republic of ireland', 'eire']),
  m('FR', 'France', 'French', 'EUR'),
  m('DE', 'Germany', 'German', 'EUR', ['deutschland']),
  m('ES', 'Spain', 'Spanish', 'EUR'),
  m('IT', 'Italy', 'Italian', 'EUR'),
  m('NL', 'the Netherlands', 'Dutch', 'EUR', ['netherlands', 'holland']),
  m('PT', 'Portugal', 'Portuguese', 'EUR'),
  m('BE', 'Belgium', 'Belgian', 'EUR'),
  m('AT', 'Austria', 'Austrian', 'EUR'),
  m('FI', 'Finland', 'Finnish', 'EUR'),
  m('GR', 'Greece', 'Greek', 'EUR'),
  m('CH', 'Switzerland', 'Swiss', 'CHF'),
  m('SE', 'Sweden', 'Swedish', 'SEK'),
  m('NO', 'Norway', 'Norwegian', 'NOK'),
  m('DK', 'Denmark', 'Danish', 'DKK'),
  m('PL', 'Poland', 'Polish', 'PLN'),
  m('IN', 'India', 'Indian', 'INR'),
  m('PK', 'Pakistan', 'Pakistani', 'PKR'),
  m('BD', 'Bangladesh', 'Bangladeshi', 'BDT'),
  m('AE', 'the UAE', 'UAE', 'AED', ['uae', 'u a e', 'united arab emirates', 'emirates']),
  m('SA', 'Saudi Arabia', 'Saudi', 'SAR', ['saudi', 'ksa']),
  m('QA', 'Qatar', 'Qatari', 'QAR'),
  m('KW', 'Kuwait', 'Kuwaiti', 'KWD'),
  m('ZA', 'South Africa', 'South African', 'ZAR'),
  m('GH', 'Ghana', 'Ghanaian', 'GHS'),
  m('KE', 'Kenya', 'Kenyan', 'KES'),
  m('EG', 'Egypt', 'Egyptian', 'EGP'),
  m('TR', 'Turkey', 'Turkish', 'TRY', ['turkiye']),
  m('SG', 'Singapore', 'Singapore', 'SGD'),
  m('MY', 'Malaysia', 'Malaysian', 'MYR'),
  m('HK', 'Hong Kong', 'Hong Kong', 'HKD'),
  m('JP', 'Japan', 'Japanese', 'JPY'),
  m('CN', 'China', 'Chinese', 'CNY'),
  m('PH', 'the Philippines', 'Philippine', 'PHP', ['philippines']),
  m('BR', 'Brazil', 'Brazilian', 'BRL', ['brasil']),
  m('MX', 'Mexico', 'Mexican', 'MXN'),
  m('JM', 'Jamaica', 'Jamaican', 'JMD'),
  m('GM', 'the Gambia', 'Gambian', 'GMD', ['gambia']),
];

const BY_CODE = new Map(HOME_MARKETS.map((x) => [x.code, x]));

/** Lower case, accents dropped, anything that is not a letter, digit or space turned into a space, spaces collapsed. */
function plain(text: string): string {
  return text.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
}

const BY_WORDS = new Map<string, string>();
for (const x of HOME_MARKETS) {
  for (const w of [x.name, x.name.replace(/^the /i, ''), ...x.aliases]) BY_WORDS.set(plain(w), x.code);
}

/** The table row for a code ('ca', ' CA ') or undefined. */
export function homeMarket(code: string | null | undefined): HomeMarket | undefined {
  return BY_CODE.get(String(code ?? '').trim().toUpperCase());
}

/**
 * A country NAME on its own -> its code: 'Canada' -> 'CA', 'the UK' -> 'GB', 'U.S.A.' -> 'US', 'Türkiye' -> 'TR'. The whole text must
 * be the name (a leading "the" is fine): 'Canada goose jacket' and 'in' are undefined. Bare two-letter ISO codes are not names here
 * ('in', 'no', 'it' and 'be' are English words); 'uk', 'gb', 'us', 'usa' and 'uae' are how people write those three, so they are.
 */
export function countryNamed(text: string): string | undefined {
  const t = plain(text).replace(/^the /, '');
  return t ? BY_WORDS.get(t) : undefined;
}

/**
 * The one country a currency names: 'CAD' -> 'CA', 'GBP' -> 'GB'. A currency shared by several countries in the table ('EUR') or not
 * in it names none (undefined), and the caller keeps what it had.
 */
export function countryFromCurrency(currency: string | null | undefined): string | undefined {
  const c = String(currency ?? '').trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(c)) return undefined;
  const hits = HOME_MARKETS.filter((x) => x.currency === c);
  return hits.length === 1 ? hits[0].code : undefined;
}

/** The currency shops in a country price in ('CA' -> 'CAD'), or undefined for a country not in the table. */
export function marketCurrency(country: string | null | undefined): string | undefined {
  return homeMarket(country)?.currency;
}

type BankView = Pick<UserState, 'profile'> & Partial<Pick<UserState, 'bank'>>;

/**
 * The country their BANK points to: the currency most of their linked accounts are in, when it names one country; otherwise the
 * country they bank in (bank/countries.ts countryFor: the country chosen at linking, the profile currency, the phone prefix, then GB).
 * Account currencies are kept only with BALANCE_ENABLED=1 (types.ts BankSync.accounts); without them the profile decides, which for
 * a linked bank is the same answer (an account in another currency than the profile's is refused at linking, bank/sync.ts).
 */
export function bankCountryOf(state: BankView): string {
  const counts = new Map<string, number>();
  for (const a of state.bank?.accounts ?? []) {
    const c = String(a.currency ?? '').trim().toUpperCase();
    if (/^[A-Z]{3}$/.test(c)) counts.set(c, (counts.get(c) ?? 0) + 1);
  }
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  // A tie between two currencies names nothing: the profile decides.
  const clear = top.length > 0 && (top.length === 1 || top[0][1] > top[1][1]) ? top[0][0] : undefined;
  return countryFromCurrency(clear) ?? countryFor(state.profile);
}

/**
 * Where Stash takes them to live: what they said (profile.homeCountry, when it is a country in the table), else where their bank
 * points (bankCountryOf). This is the flag-ON answer; a caller with HOME_COUNTRY_ENABLED off does not call it.
 */
export function homeCountryOf(state: BankView): string {
  return homeMarket(state.profile.homeCountry)?.code ?? bankCountryOf(state);
}

/** True once they have told us where they live (a "yes" to the assumption counts): the answer is theirs, not an assumption. */
export function homeCountryKnown(state: BankView): boolean {
  return homeMarket(state.profile.homeCountry) !== undefined;
}
