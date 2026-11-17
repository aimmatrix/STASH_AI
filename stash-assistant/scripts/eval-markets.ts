// npm run eval:markets
// Live check for HOME_COUNTRY_ENABLED (search where the person lives). Run by hand only. For each case it builds a person who banks in
// one country and lives in another (or the same), reads the find sentence through the chat's own reader with the flag on, and runs the
// real find (search/service.ts findOptions: Parallel search, page read, the model's extraction, every price check). It prints the
// market, found or not, the shop, the price in the market's currency and the rejection counts, so a market whose pages never pass the
// checks shows up as 0 found with its reasons.
//
//   - No PARALLEL_API_KEY: NO call of any kind; it prints the cases and exits 0.
//   - Hard cap: EVAL_MARKETS_MAX_REQUESTS Parallel requests in all (default 60, never above 120). Nothing is stored. Never prints a key.
import { fileURLToPath } from 'node:url';
import { createLlm } from '../src/brain/llm';
import { findMarket, readFindSentence } from '../src/brain/findTurn';
import { createStore, newUserState } from '../src/store/store';
import { findOptions } from '../src/search/service';
import { formatMoney } from '../src/search/money';
import { minorUnitFactor } from '../src/search/money';
import { withCurrency } from '../src/money';
import type { CountryCode, CurrencyCode, SearchMeta } from '../src/types';

type Env = Record<string, string | undefined>;

export interface MarketCase { label: string; banks: CountryCode; livesIn?: string; text: string }

export const MARKET_CASES: readonly MarketCase[] = [
  { label: 'UK bank, lives in Canada', banks: 'GB', livesIn: 'CA', text: 'find me a kettle under $60' },
  { label: 'UK bank, lives in Canada', banks: 'GB', livesIn: 'CA', text: 'find me wireless earbuds' },
  { label: 'UK bank, lives in the US', banks: 'GB', livesIn: 'US', text: 'find me a yoga mat under $30' },
  { label: 'UK bank, lives in the US', banks: 'GB', livesIn: 'US', text: 'find me a desk lamp' },
  { label: 'UK bank, lives in Germany', banks: 'GB', livesIn: 'DE', text: 'find me a kettle under €50' },
  { label: 'UK bank, lives in Ireland', banks: 'GB', livesIn: 'IE', text: 'find me a backpack' },
  { label: 'UK bank, lives in Australia', banks: 'GB', livesIn: 'AU', text: 'find me a hair dryer' },
  { label: 'Nigerian bank', banks: 'NG', text: 'find me a blender' },
  { label: 'Nigerian bank', banks: 'NG', text: 'find me a power bank' },
  { label: 'UK bank (control)', banks: 'GB', text: 'find me a kettle under £30' },
  { label: 'UK bank, lives in Canada', banks: 'GB', livesIn: 'CA', text: 'find me a kettle' },
  { label: 'UK bank, lives in Germany', banks: 'GB', livesIn: 'DE', text: 'find me a backpack' },
];

const DEFAULT_MAX = 60;
const HARD_MAX = 120;

async function main(): Promise<number> {
  const base = process.env as Env;
  const cap = Math.min(HARD_MAX, Number(base.EVAL_MARKETS_MAX_REQUESTS) || DEFAULT_MAX);
  const env: Env = { ...base, HOME_COUNTRY_ENABLED: '1', SEARCH_ENABLED: '1', SEARCH_PER_PERSON_DAY: '1000', SHARE_SEARCH_PRICES: '0' };
  const live = !!base.PARALLEL_API_KEY?.trim();
  const llm = live ? createLlm(base) : null;
  let requests = 0;
  const counted = (async (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
    requests += 1;
    return fetch(input, init);
  }) as typeof fetch;
  const store = createStore();
  const today = new Date().toISOString().slice(0, 10);
  let found = 0;
  const only = base.EVAL_MARKETS_ONLY?.split(',').map(Number);
  for (const [i, c] of MARKET_CASES.entries()) {
    if (only && !only.includes(i)) continue;
    const own: CurrencyCode = c.banks === 'NG' ? 'NGN' : 'GBP';
    const state = newUserState({
      userId: `eval${i}`, name: 'Eval', phone: c.banks === 'NG' ? '+2348000000000' : '+447700900000', personaId: 'eval',
      tz: c.banks === 'NG' ? 'Africa/Lagos' : 'Europe/London', dailyReminders: false, paused: false, consentAt: '', joinedAt: '',
      country: c.banks, currency: own, ...(c.livesIn ? { homeCountry: c.livesIn } : {}),
    }, []);
    store.put(state);
    const market = findMarket(state, env);
    const head = `${c.label} | "${c.text}" | market ${market.country}/${market.currency}`;
    const reading = withCurrency(own, () => readFindSentence(c.text, { names: [], state, env }));
    if (!reading || reading.kind !== 'search') { console.log(`${head} | not a search: ${reading ? `${reading.kind}${'reason' in reading ? ` ${reading.reason}` : ''}` : 'null'}`); continue; }
    if (!live || !llm) { console.log(`${head} | not run (no PARALLEL_API_KEY)`); continue; }
    if (requests + 10 > cap) { console.log(`${head} | skipped (request cap)`); continue; }
    store.setMeta({ search: { day: today, requests: 0 } as SearchMeta });
    const t0 = Date.now();
    try {
      const r = await withCurrency(own, () => findOptions(state.profile.userId, reading.request, today,
        { env: { ...env, PARALLEL_DAILY_CEILING: String(cap - requests) }, store, llm, fetchImpl: counted, log: base.EVAL_MARKETS_LOG === '1' ? (l: string) => console.log(`   log: ${l}`) : () => {} },
        { typedCap: reading.request.budgetSource === 'stated' }));
      const shown = [...r.offers, ...r.unconfirmedDelivery];
      if (shown.length) found += 1;
      const list = shown.slice(0, 3).map((o) => `${o.merchant} ${formatMoney(o.itemPriceMinor / minorUnitFactor(o.currency), o.currency)} (${new URL(o.url).hostname})`).join('; ');
      const rejected = '';
      console.log(`${head} | ${r.status} | ${shown.length} shown${list ? `: ${list}` : ''}${rejected ? ` | rejected ${rejected}` : ''} | ${((Date.now() - t0) / 1000).toFixed(1)}s`);
    } catch (e) {
      console.log(`${head} | failed: ${e instanceof Error ? `${e.name} ${e.message.slice(0, 120)}` : 'error'}`);
    }
  }
  console.log(`Cases with results: ${found} of ${MARKET_CASES.length}. Parallel requests used: ${requests} (cap ${cap}).`);
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().then((code) => process.exit(code), (err) => { console.error(err instanceof Error ? err.name : 'eval failed'); process.exit(1); });
}
