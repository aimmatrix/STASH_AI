// Where someone LIVES, as distinct from where they bank (bank/countries.ts). HOME_COUNTRY_ENABLED=1 only (features.ts homeCountryOn).
//
// The country a person banks in (profile.country) decides the bank provider, the currency Stash talks in and the price of Stash. None
// of that changes here. The country they LIVE in decides where Stash searches for things to buy and, once they have said it, their time
// zone (the country's only zone, or the one they picked in a country with several: homeZoneOf, read by bank/countries.ts timeZoneFor).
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
  /**
   * Its time zones (IANA), the main one first. One zone: the time zone simply follows the country once it is known. Several: Stash asks
   * the time there once (brain/homeTurn.ts) and keeps the one they are in (profile.homeTz). Outlying islands with another zone (the
   * Canaries, the Azores, the Chathams) are left out: the main zone stands for the country. Order also breaks ties (zoneAtTime).
   */
  zones: readonly string[];
  /** Other ways people write it, lower case, letters digits and spaces only (what `countryNamed` normalises to). */
  aliases: readonly string[];
}

const m = (code: string, name: string, adjective: string, currency: string, zones: string[], aliases: string[] = []): HomeMarket =>
  ({ code, name, adjective, currency, zones, aliases });

/** Every place Stash can be told someone lives. Order matters only for `countryFromCurrency` ties, and there are none it resolves. */
export const HOME_MARKETS: readonly HomeMarket[] = [
  m('GB', 'the UK', 'UK', 'GBP', ['Europe/London'], ['uk', 'u k', 'gb', 'great britain', 'britain', 'united kingdom', 'england', 'scotland', 'wales', 'northern ireland']),
  m('NG', 'Nigeria', 'Nigerian', 'NGN', ['Africa/Lagos'], ['naija']),
  m('US', 'the US', 'US', 'USD', ['America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'America/Phoenix', 'America/Anchorage', 'Pacific/Honolulu'], ['usa', 'u s', 'u s a', 'united states', 'united states of america', 'america', 'the states', 'states']),
  m('CA', 'Canada', 'Canadian', 'CAD', ['America/Toronto', 'America/Winnipeg', 'America/Edmonton', 'America/Vancouver', 'America/Halifax', 'America/St_Johns', 'America/Regina']),
  m('AU', 'Australia', 'Australian', 'AUD', ['Australia/Sydney', 'Australia/Melbourne', 'Australia/Brisbane', 'Australia/Adelaide', 'Australia/Darwin', 'Australia/Perth']),
  m('NZ', 'New Zealand', 'New Zealand', 'NZD', ['Pacific/Auckland']),
  m('IE', 'Ireland', 'Irish', 'EUR', ['Europe/Dublin'], ['republic of ireland', 'eire']),
  m('FR', 'France', 'French', 'EUR', ['Europe/Paris']),
  m('DE', 'Germany', 'German', 'EUR', ['Europe/Berlin'], ['deutschland']),
  m('ES', 'Spain', 'Spanish', 'EUR', ['Europe/Madrid']),
  m('IT', 'Italy', 'Italian', 'EUR', ['Europe/Rome']),
  m('NL', 'the Netherlands', 'Dutch', 'EUR', ['Europe/Amsterdam'], ['netherlands', 'holland']),
  m('PT', 'Portugal', 'Portuguese', 'EUR', ['Europe/Lisbon']),
  m('BE', 'Belgium', 'Belgian', 'EUR', ['Europe/Brussels']),
  m('AT', 'Austria', 'Austrian', 'EUR', ['Europe/Vienna']),
  m('FI', 'Finland', 'Finnish', 'EUR', ['Europe/Helsinki']),
  m('GR', 'Greece', 'Greek', 'EUR', ['Europe/Athens']),
  m('CH', 'Switzerland', 'Swiss', 'CHF', ['Europe/Zurich']),
  m('SE', 'Sweden', 'Swedish', 'SEK', ['Europe/Stockholm']),
  m('NO', 'Norway', 'Norwegian', 'NOK', ['Europe/Oslo']),
  m('DK', 'Denmark', 'Danish', 'DKK', ['Europe/Copenhagen']),
  m('PL', 'Poland', 'Polish', 'PLN', ['Europe/Warsaw']),
  m('IN', 'India', 'Indian', 'INR', ['Asia/Kolkata']),
  m('PK', 'Pakistan', 'Pakistani', 'PKR', ['Asia/Karachi']),
  m('BD', 'Bangladesh', 'Bangladeshi', 'BDT', ['Asia/Dhaka']),
  m('AE', 'the UAE', 'UAE', 'AED', ['Asia/Dubai'], ['uae', 'u a e', 'united arab emirates', 'emirates']),
  m('SA', 'Saudi Arabia', 'Saudi', 'SAR', ['Asia/Riyadh'], ['saudi', 'ksa']),
  m('QA', 'Qatar', 'Qatari', 'QAR', ['Asia/Qatar']),
  m('KW', 'Kuwait', 'Kuwaiti', 'KWD', ['Asia/Kuwait']),
  m('ZA', 'South Africa', 'South African', 'ZAR', ['Africa/Johannesburg']),
  m('GH', 'Ghana', 'Ghanaian', 'GHS', ['Africa/Accra']),
  m('KE', 'Kenya', 'Kenyan', 'KES', ['Africa/Nairobi']),
  m('EG', 'Egypt', 'Egyptian', 'EGP', ['Africa/Cairo']),
  m('TR', 'Turkey', 'Turkish', 'TRY', ['Europe/Istanbul'], ['turkiye']),
  m('SG', 'Singapore', 'Singapore', 'SGD', ['Asia/Singapore']),
  m('MY', 'Malaysia', 'Malaysian', 'MYR', ['Asia/Kuala_Lumpur']),
  m('HK', 'Hong Kong', 'Hong Kong', 'HKD', ['Asia/Hong_Kong']),
  m('JP', 'Japan', 'Japanese', 'JPY', ['Asia/Tokyo']),
  m('CN', 'China', 'Chinese', 'CNY', ['Asia/Shanghai']),
  m('PH', 'the Philippines', 'Philippine', 'PHP', ['Asia/Manila'], ['philippines']),
  m('BR', 'Brazil', 'Brazilian', 'BRL', ['America/Sao_Paulo', 'America/Manaus', 'America/Rio_Branco', 'America/Noronha'], ['brasil']),
  m('MX', 'Mexico', 'Mexican', 'MXN', ['America/Mexico_City', 'America/Cancun', 'America/Mazatlan', 'America/Tijuana']),
  m('JM', 'Jamaica', 'Jamaican', 'JMD', ['America/Jamaica']),
  m('GM', 'the Gambia', 'Gambian', 'GMD', ['Africa/Banjul'], ['gambia']),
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

// ---------------------------------------------------------------------------
// Time zones of where they live (HOME_COUNTRY_ENABLED=1: bank/countries.ts timeZoneFor reads homeZoneOf)
// ---------------------------------------------------------------------------

/**
 * The zone where they live decides, or undefined (the bank decides, as before): only once the country is KNOWN (they said it), then the
 * zone they chose inside it (homeTz, only if it is one of that country's zones), else the country's one zone. A country with several
 * zones and none chosen yet gives undefined. Flag-agnostic: timeZoneFor only calls it with HOME_COUNTRY_ENABLED=1.
 */
export function homeZoneOf(p: { homeCountry?: string; homeTz?: string }): string | undefined {
  const m = homeMarket(p.homeCountry);
  if (!m) return undefined;
  if (p.homeTz && m.zones.includes(p.homeTz)) return p.homeTz;
  return m.zones.length === 1 ? m.zones[0] : undefined;
}

/** More than one zone: Stash asks which (brain/homeTurn.ts). */
export const hasSeveralZones = (m: HomeMarket): boolean => m.zones.length > 1;

const CITY_NAMES: Record<string, string> = { 'America/St_Johns': "St John's", 'America/Sao_Paulo': 'São Paulo' };

/** The city a zone is named after, as it reads: 'America/Los_Angeles' -> 'Los Angeles', 'America/St_Johns' -> "St John's". */
export function zoneCity(tz: string): string {
  return CITY_NAMES[tz] ?? (tz.split('/').pop() ?? tz).replace(/_/g, ' ');
}

/** How Stash names a zone in a sentence, before "time": 'Vancouver' in a country with several zones, 'UK' or 'German' for a country's only one. */
export function zoneWord(tz: string): string {
  const m = HOME_MARKETS.find((x) => x.zones.includes(tz));
  return m && !hasSeveralZones(m) ? m.adjective : zoneCity(tz);
}

/**
 * Words people use for a zone or its big cities, per country with several zones, lower case and plain (letters, digits, spaces). A small
 * fixed list on purpose: no geocoding. The zone's own city name (zoneCity) is accepted as well.
 */
const ZONE_WORDS: Record<string, Record<string, string>> = {
  US: {
    'eastern': 'America/New_York', 'east coast': 'America/New_York', 'est': 'America/New_York', 'edt': 'America/New_York', 'et': 'America/New_York',
    'nyc': 'America/New_York', 'ny': 'America/New_York', 'boston': 'America/New_York', 'miami': 'America/New_York', 'atlanta': 'America/New_York',
    'washington dc': 'America/New_York', 'dc': 'America/New_York', 'florida': 'America/New_York',
    'central': 'America/Chicago', 'cst': 'America/Chicago', 'cdt': 'America/Chicago', 'ct': 'America/Chicago', 'texas': 'America/Chicago',
    'dallas': 'America/Chicago', 'houston': 'America/Chicago', 'austin': 'America/Chicago',
    'mountain': 'America/Denver', 'mst': 'America/Denver', 'mdt': 'America/Denver', 'mt': 'America/Denver', 'colorado': 'America/Denver', 'utah': 'America/Denver',
    'arizona': 'America/Phoenix',
    'pacific': 'America/Los_Angeles', 'west coast': 'America/Los_Angeles', 'pst': 'America/Los_Angeles', 'pdt': 'America/Los_Angeles', 'pt': 'America/Los_Angeles',
    'la': 'America/Los_Angeles', 'california': 'America/Los_Angeles', 'san francisco': 'America/Los_Angeles', 'sf': 'America/Los_Angeles',
    'seattle': 'America/Los_Angeles', 'las vegas': 'America/Los_Angeles', 'portland': 'America/Los_Angeles',
    'alaska': 'America/Anchorage', 'hawaii': 'Pacific/Honolulu',
  },
  CA: {
    'eastern': 'America/Toronto', 'est': 'America/Toronto', 'edt': 'America/Toronto', 'ottawa': 'America/Toronto', 'montreal': 'America/Toronto',
    'ontario': 'America/Toronto', 'quebec': 'America/Toronto',
    'central': 'America/Winnipeg', 'manitoba': 'America/Winnipeg',
    'mountain': 'America/Edmonton', 'mst': 'America/Edmonton', 'mdt': 'America/Edmonton', 'calgary': 'America/Edmonton', 'alberta': 'America/Edmonton',
    'pacific': 'America/Vancouver', 'pst': 'America/Vancouver', 'pdt': 'America/Vancouver', 'bc': 'America/Vancouver', 'british columbia': 'America/Vancouver',
    'victoria': 'America/Vancouver',
    'atlantic': 'America/Halifax', 'ast': 'America/Halifax', 'adt': 'America/Halifax', 'nova scotia': 'America/Halifax', 'new brunswick': 'America/Halifax',
    'newfoundland': 'America/St_Johns', 'st johns': 'America/St_Johns', 'saint johns': 'America/St_Johns',
    'saskatchewan': 'America/Regina', 'saskatoon': 'America/Regina',
  },
  AU: {
    'eastern': 'Australia/Sydney', 'aest': 'Australia/Sydney', 'aedt': 'Australia/Sydney', 'canberra': 'Australia/Sydney', 'nsw': 'Australia/Sydney',
    'new south wales': 'Australia/Sydney', 'victoria': 'Australia/Melbourne', 'queensland': 'Australia/Brisbane', 'gold coast': 'Australia/Brisbane',
    'central': 'Australia/Adelaide', 'south australia': 'Australia/Adelaide', 'northern territory': 'Australia/Darwin',
    'western': 'Australia/Perth', 'awst': 'Australia/Perth', 'wa': 'Australia/Perth', 'western australia': 'Australia/Perth',
  },
  BR: { 'brasilia': 'America/Sao_Paulo', 'rio': 'America/Sao_Paulo', 'rio de janeiro': 'America/Sao_Paulo', 'amazon': 'America/Manaus', 'acre': 'America/Rio_Branco' },
  MX: { 'cdmx': 'America/Mexico_City', 'central': 'America/Mexico_City', 'guadalajara': 'America/Mexico_City', 'monterrey': 'America/Mexico_City',
    'quintana roo': 'America/Cancun', 'mountain': 'America/Mazatlan', 'sinaloa': 'America/Mazatlan', 'pacific': 'America/Tijuana', 'baja': 'America/Tijuana', 'baja california': 'America/Tijuana' },
};

/**
 * A zone or big-city word inside one country -> that country's zone: ('CA', 'Pacific') -> 'America/Vancouver', ('US', 'LA') ->
 * 'America/Los_Angeles', ('AU', 'Perth') -> 'Australia/Perth'. The whole text must be the word (a trailing "time" / "time zone" and a
 * leading "the" are fine). Undefined for anything else, and for a country with one zone.
 */
export function zoneNamed(country: string | null | undefined, text: string): string | undefined {
  const m = homeMarket(country);
  if (!m || !hasSeveralZones(m)) return undefined;
  const t = plain(text).replace(/^the /, '').replace(/ (?:standard |daylight )?(?:time ?zone|timezone|time)$/, '').replace(/ (?:standard|daylight)$/, '').trim();
  if (!t) return undefined;
  const hit = ZONE_WORDS[m.code]?.[t];
  if (hit) return hit;
  return m.zones.find((z) => plain(zoneCity(z)) === t);
}

/** Minutes past midnight at `now` in a zone (DST-correct: Intl decides). */
function minutesIn(tz: string, now: Date): number {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? NaN);
  return get('hour') * 60 + get('minute');
}

/** How far apart two times of day are, in minutes, around the clock (23:50 and 00:05 are 15 apart). */
const apart = (a: number, b: number): number => { const d = Math.abs(a - b) % 1440; return Math.min(d, 1440 - d); };

/** How close a stated time must be to a zone's clock now to pick it (people round: "3pm" at 3:12). */
export const ZONE_TIME_SLACK_MINUTES = 20;

/**
 * The zone of a country whose clock NOW reads one of `candidates` (minutes past midnight: "3" is both 03:00 and 15:00) within
 * ZONE_TIME_SLACK_MINUTES, or undefined. DST-correct (Intl). Several zones showing the same time now (Denver and Phoenix in winter):
 * the first in the table's order.
 */
export function zoneAtTime(country: string | null | undefined, candidates: readonly number[], now: Date): string | undefined {
  const m = homeMarket(country);
  if (!m) return undefined;
  return m.zones.find((z) => { const here = minutesIn(z, now); return candidates.some((c) => apart(c, here) <= ZONE_TIME_SLACK_MINUTES); });
}
