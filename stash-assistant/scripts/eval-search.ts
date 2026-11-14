// npm run eval:search
// Task 10.5's live check: the find half (task 10.1) and the grocery half (task 10.4). Run by the orchestrator only, once, by hand.
// The find half reads 12 fixed find sentences through the chat's own reader (brain/findTurn.ts readFindSentence); the grocery half
// looks up 20 fixed grocery items (10 with a known Clubcard offer) through the basket's Parallel rung (search/grocery.ts
// groceryPrice, every check the chat uses). Per case it prints: found or not, shop, price, loyalty price, the page date, seconds.
//
//   - No PARALLEL_API_KEY in the environment: NO call of any kind. It prints the cases and "not run", and exits 0.
//   - PARALLEL_API_KEY and a model key (OPENAI_API_KEY, ANTHROPIC_API_KEY or GEMINI_API_KEY; LLM_PROVIDERS picks as usual): each case
//     runs the real find (search/service.ts findOptions: search, page read, the model's extraction, every price check), so a price
//     printed here passed the same checks the chat uses.
//   - PARALLEL_API_KEY only: the Parallel-only half, one search and one page read per case (the first result), reported with the
//     page's host and date; the extraction is reported as "not run" (no model to read the page).
// EVAL_SEARCH_SEND_CAP=0 omits typed budget caps; unset or 1 sends them (19.2 comparison).
// Hard cap: at most EVAL_SEARCH_MAX_REQUESTS Parallel requests in all, both halves together (default 60, never above 150, the run's
// whole cap); a case that would pass it is skipped and reported. A grocery case is at most 2 requests (one search, one page read). The total used is printed at the end. Nothing is stored: the store is in memory and
// is thrown away. Never prints a key.
import { fileURLToPath } from 'node:url';
import { createLlm } from '../src/brain/llm';
import { readFindSentence } from '../src/brain/findTurn';
import { createStore, newUserState } from '../src/store/store';
import { findOptions } from '../src/search/service';
import { parallelExtract, parallelSearch, type ParallelQueryInput } from '../src/search/parallel';
import { groceryPrice, type GroceryTraceEvent } from '../src/search/grocery';
import { formatIn } from '../src/money';
import type { LlmClient, SearchMeta } from '../src/types';

type Env = Record<string, string | undefined>;

/** The 12 product finds, as a person would type them (GBP, GB). */
export const EVAL_FINDS: readonly string[] = [
  'find me running shoes under £60',
  "where's cheapest for an air fryer",
  'any good headphones up to £40',
  'find me a kettle under £30',
  'find a winter coat under £80',
  'look for wireless earbuds under £50',
  "I'm looking for a desk lamp under £25",
  'find me a yoga mat under £20',
  'find me a backpack under £40',
  'any good electric toothbrushes under £50',
  'find me a bluetooth speaker under £30',
  'find a hair dryer under £35',
];

export const DEFAULT_MAX_REQUESTS = 60;
export const HARD_MAX_REQUESTS = 150;

export type EvalMode = 'off' | 'parallel_only' | 'full';

export interface EvalRow {
  text: string;
  query: string;
  found: 'yes' | 'no' | 'not run' | 'skipped';
  shop: string;
  price: string;
  loyalty: string;
  pageDate: string;
  seconds: string;
}

/** Which half can run with the keys in `env`. No Parallel key = no call at all. */
export function evalMode(env: Env, llm: LlmClient | null): EvalMode {
  if (!env.PARALLEL_API_KEY?.trim()) return 'off';
  return llm && typeof llm.structured === 'function' ? 'full' : 'parallel_only';
}

/** The request cap for this run: EVAL_SEARCH_MAX_REQUESTS when it is a whole number from 1 to HARD_MAX_REQUESTS, else the default. */
export function maxRequests(env: Env): number {
  const raw = env.EVAL_SEARCH_MAX_REQUESTS?.trim();
  const n = raw && /^\d{1,3}$/.test(raw) ? Number(raw) : NaN;
  return Number.isInteger(n) && n >= 1 && n <= HARD_MAX_REQUESTS ? n : DEFAULT_MAX_REQUESTS;
}

/** The table, one line per case, columns padded. */
export function formatTable(rows: readonly EvalRow[]): string {
  const head: EvalRow = { text: 'case', query: 'query', found: 'found' as EvalRow['found'], shop: 'shop', price: 'price', loyalty: 'loyalty', pageDate: 'page date', seconds: 'secs' };
  const cols: (keyof EvalRow)[] = ['query', 'found', 'shop', 'price', 'loyalty', 'pageDate', 'seconds'];
  const all = [head, ...rows];
  const width = (k: keyof EvalRow) => Math.min(40, Math.max(...all.map((r) => String(r[k]).length)));
  const cell = (r: EvalRow, k: keyof EvalRow) => String(r[k]).slice(0, 40).padEnd(width(k));
  return all.map((r, i) => `${String(i === 0 ? '#' : i).padStart(2)}  ${cols.map((k) => cell(r, k)).join('  ')}`).join('\n');
}

const hostOf = (url: string): string => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return '?'; } };

export interface EvalOptions {
  env: Env;
  llm: LlmClient | null;
  fetchImpl?: typeof fetch;
  print: (line: string) => void;
}

/** Runs the find half. Returns the rows and the Parallel requests used. With no Parallel key, no fetch is made. */
export async function runEvalSearch(o: EvalOptions): Promise<{ mode: EvalMode; rows: EvalRow[]; requests: number }> {
  const mode = evalMode(o.env, o.llm);
  const cap = maxRequests(o.env);
  const rows: EvalRow[] = [];
  let requests = 0;
  const base: typeof fetch = o.fetchImpl ?? ((input, init) => fetch(input, init));
  // Counts every Parallel request this script makes, whichever half runs.
  const counted = (async (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
    requests += 1;
    return base(input, init);
  }) as typeof fetch;

  const store = createStore();
  const state = newUserState({ userId: 'eval', name: 'Eval', phone: '+447700900000', personaId: 'eval', tz: 'Europe/London', dailyReminders: false, paused: false, consentAt: '', joinedAt: '' }, []);
  store.put(state);
  const today = new Date().toISOString().slice(0, 10);

  for (const text of EVAL_FINDS) {
    const reading = readFindSentence(text, { names: [], currency: 'GBP', country: 'GB' });
    const blank: EvalRow = { text, query: '-', found: 'not run', shop: '-', price: '-', loyalty: '-', pageDate: '-', seconds: '-' };
    if (!reading || reading.kind !== 'search') { rows.push({ ...blank, query: reading ? `(${reading.kind})` : '(not a find)', found: 'no' }); continue; }
    const request = reading.request;
    const row: EvalRow = { ...blank, query: request.query };
    if (mode === 'off') { rows.push(row); continue; }
    const t0 = Date.now();
    if (mode === 'full') {
      // findOptions makes at most a search per scope and up to MAX_EXTRACT_URLS reads: give it room under the cap or skip.
      if (requests + 8 > cap) { rows.push({ ...row, found: 'skipped' }); continue; }
      const env: Env = { ...o.env, SEARCH_ENABLED: '1', SEARCH_PER_PERSON_DAY: '1000', PARALLEL_DAILY_CEILING: String(cap - requests) };
      store.setMeta({ search: { day: today, requests: 0 } as SearchMeta });
      try {
        const r = await findOptions('eval', request, today, { env, store, llm: o.llm, fetchImpl: counted, log: () => {} }, { typedCap: request.budgetSource === 'stated', sendCap: o.env.EVAL_SEARCH_SEND_CAP !== '0' });
        const best = [...r.offers, ...r.unconfirmedDelivery][0];
        rows.push({
          ...row,
          found: best ? 'yes' : 'no',
          shop: best ? `${best.merchant} (${hostOf(best.url)})` : `(${r.status})`,
          price: best ? formatIn('GBP', best.itemPriceMinor) : '-',
          loyalty: '-', // product finds carry no loyalty price (the grocery half does)
          pageDate: best ? (best.evidence.copyDay ?? best.evidence.retrievedAt.slice(0, 10)) : '-',
          seconds: ((Date.now() - t0) / 1000).toFixed(1),
        });
      } catch (e) {
        rows.push({ ...row, found: 'no', shop: `(failed: ${e instanceof Error ? e.name : 'error'})`, seconds: ((Date.now() - t0) / 1000).toFixed(1) });
      }
      continue;
    }
    // Parallel only: one search, then one page read of the first result. The extraction needs a model: "not run".
    if (requests + 2 > cap) { rows.push({ ...row, found: 'skipped' }); continue; }
    const key = o.env.PARALLEL_API_KEY!.trim();
    const input: ParallelQueryInput = {
      query: request.query, mustHaves: request.mustHaves, condition: request.condition,
      priceMin: o.env.EVAL_SEARCH_SEND_CAP !== '0' && request.budgetSource === 'stated' ? request.priceMin : null,
      priceMax: o.env.EVAL_SEARCH_SEND_CAP !== '0' && request.budgetSource === 'stated' ? request.priceMax : null,
      currency: request.currency, country: request.country,
    };
    try {
      const pages = await parallelSearch({ apiKey: key, fetchImpl: counted }, input, { timeoutMs: 8000 });
      const first = pages[0];
      if (!first) { rows.push({ ...row, found: 'no', shop: '(no results)', seconds: ((Date.now() - t0) / 1000).toFixed(1) }); continue; }
      const read = await parallelExtract({ apiKey: key, fetchImpl: counted }, [first.url], input, { timeoutMs: 10000 });
      const page = read.pages[0];
      rows.push({
        ...row,
        found: page ? 'yes' : 'no',
        shop: `${hostOf(first.url)}${page ? '' : ' (page not read)'}`,
        price: 'not run',
        loyalty: 'not run',
        pageDate: page?.acquiredDay ?? '-',
        seconds: ((Date.now() - t0) / 1000).toFixed(1),
      });
    } catch (e) {
      rows.push({ ...row, found: 'no', shop: `(failed: ${e instanceof Error ? e.name : 'error'})`, seconds: ((Date.now() - t0) / 1000).toFixed(1) });
    }
  }

  o.print(`Find half: ${mode === 'off' ? 'not run (no PARALLEL_API_KEY: no call made)' : mode === 'full' ? 'full (search, page read, model extraction, price checks)' : 'Parallel only (search and page read; extraction not run, no model key)'}`);
  o.print(formatTable(rows));
  if (mode !== 'off') {
    const found = rows.filter((r) => r.found === 'yes').length;
    o.print(`Found ${found} of ${rows.length}. Parallel requests used: ${requests} (cap ${cap}).`);
  }
  return { mode, rows, requests };
}

/** The 20 grocery items (GB): 10 Tesco products with a known Clubcard offer when this list was made (12 Nov 2026), 10 without. */
export const EVAL_GROCERIES: readonly { item: string; shop: string; clubcard: boolean }[] = [
  { item: 'Warburtons medium sliced white bread 800g', shop: 'Tesco', clubcard: true },
  { item: 'Heinz baked beans 4 x 415g', shop: 'Tesco', clubcard: true },
  { item: 'Lurpak spreadable slightly salted 500g', shop: 'Tesco', clubcard: true },
  { item: 'Coca-Cola zero sugar 8 x 330ml', shop: 'Tesco', clubcard: true },
  { item: 'Cathedral City mature cheddar 350g', shop: 'Tesco', clubcard: true },
  { item: 'Yeo Valley natural yogurt 950g', shop: 'Tesco', clubcard: true },
  { item: "McVitie's digestives 400g", shop: 'Tesco', clubcard: true },
  { item: 'Pringles original 185g', shop: 'Tesco', clubcard: true },
  { item: 'PG Tips 160 tea bags', shop: 'Tesco', clubcard: true },
  { item: 'Kenco smooth instant coffee 100g', shop: 'Tesco', clubcard: true },
  { item: 'semi skimmed milk 2.272l', shop: 'Tesco', clubcard: false },
  { item: 'free range eggs 12 pack', shop: 'Tesco', clubcard: false },
  { item: 'bananas loose', shop: 'Tesco', clubcard: false },
  { item: 'semi skimmed milk 2.272l', shop: "Sainsbury's", clubcard: false },
  { item: 'Hovis soft white medium bread 800g', shop: "Sainsbury's", clubcard: false },
  { item: 'chicken breast fillets 650g', shop: 'Asda', clubcard: false },
  { item: 'mature cheddar 400g', shop: 'Morrisons', clubcard: false },
  { item: 'whole milk 2 pints', shop: 'Aldi', clubcard: false },
  { item: 'free range eggs 6 pack', shop: 'Lidl', clubcard: false },
  { item: 'sourdough loaf', shop: 'Waitrose', clubcard: false },
];

/**
 * Runs the grocery half. `used`: Parallel requests the find half already used (the cap is for both halves together). With no
 * Parallel key, no fetch is made. Full (a model key too): groceryPrice with every check, as the basket's Parallel rung runs it.
 * Parallel only: the same search and page read, with the extraction "not run" (no model to read the page).
 */
export async function runEvalGrocery(o: EvalOptions & { used?: number }): Promise<{ mode: EvalMode; rows: EvalRow[]; requests: number }> {
  const mode = evalMode(o.env, o.llm);
  const cap = Math.max(0, maxRequests(o.env) - (o.used ?? 0));
  const rows: EvalRow[] = [];
  let requests = 0;
  const base: typeof fetch = o.fetchImpl ?? ((input, init) => fetch(input, init));
  const counted = (async (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
    requests += 1;
    return base(input, init);
  }) as typeof fetch;
  const today = new Date().toISOString().slice(0, 10);
  // Parallel only: a "model" that reads nothing, so the search and the page read run and the extraction is reported as not run.
  const noModel = { structured: async () => ({}) };

  for (const g of EVAL_GROCERIES) {
    const row: EvalRow = { text: `${g.item} @ ${g.shop}`, query: `${g.item} (${g.shop})${g.clubcard ? ' [CC]' : ''}`, found: 'not run', shop: '-', price: '-', loyalty: '-', pageDate: '-', seconds: '-' };
    if (mode === 'off') { rows.push(row); continue; }
    if (requests + 2 > cap) { rows.push({ ...row, found: 'skipped' }); continue; }
    const t0 = Date.now();
    const events: GroceryTraceEvent[] = [];
    try {
      const e = await groceryPrice({ item: g.item, shop: g.shop, country: 'GB', today }, {
        parallelKey: o.env.PARALLEL_API_KEY!.trim(), llm: mode === 'full' && o.llm ? o.llm : noModel,
        fetchImpl: counted, trace: (ev) => events.push(ev),
      });
      rows.push({
        ...row,
        found: e ? 'yes' : 'no',
        shop: e ? `${e.shop}${e.url ? ` (${hostOf(e.url)})` : ''}` : '-',
        price: e ? formatIn('GBP', e.amountMinor) : '-',
        loyalty: e?.loyaltyMinor !== undefined ? `${formatIn('GBP', e.loyaltyMinor)} ${e.loyaltyScheme}` : '-',
        pageDate: e?.seenDay ?? '-',
        seconds: ((Date.now() - t0) / 1000).toFixed(1),
      });
    } catch (err) {
      const pages = events.find((ev) => ev.stage === 'extract' && ev.ok);
      const modelNotRun = mode === 'parallel_only' && err instanceof Error && /model/.test(err.message);
      rows.push({
        ...row,
        found: modelNotRun ? (pages && pages.stage === 'extract' && (pages.pages ?? 0) > 0 ? 'yes' : 'no') : 'no',
        shop: modelNotRun ? `(pages read: ${pages && pages.stage === 'extract' ? pages.pages ?? 0 : 0})` : `(failed: ${err instanceof Error ? err.name : 'error'})`,
        price: modelNotRun ? 'not run' : '-',
        loyalty: modelNotRun ? 'not run' : '-',
        seconds: ((Date.now() - t0) / 1000).toFixed(1),
      });
    }
  }

  o.print(`Grocery half: ${mode === 'off' ? 'not run (no PARALLEL_API_KEY: no call made)' : mode === 'full' ? 'full (search, page read, model extraction, price checks)' : 'Parallel only (search and page read; extraction not run, no model key)'}`);
  o.print(formatTable(rows));
  if (mode !== 'off') {
    const found = rows.filter((r) => r.found === 'yes').length;
    const withCard = rows.filter((r, i) => EVAL_GROCERIES[i].clubcard && r.loyalty !== '-' && r.loyalty !== 'not run').length;
    o.print(`Found ${found} of ${rows.length}; Clubcard price shown for ${withCard} of ${EVAL_GROCERIES.filter((g) => g.clubcard).length} known offers. Parallel requests used: ${requests} (cap left ${cap}).`);
  }
  return { mode, rows, requests };
}

async function main(): Promise<number> {
  const env = process.env as Env;
  // A model only when there is a Parallel key too: with no Parallel key nothing at all is called.
  const llm = env.PARALLEL_API_KEY?.trim() ? createLlm(env) : null;
  const finds = await runEvalSearch({ env, llm, print: (l) => console.log(l) });
  const groceries = await runEvalGrocery({ env, llm, print: (l) => console.log(l), used: finds.requests });
  if (finds.mode !== 'off') console.log(`Parallel requests used in all: ${finds.requests + groceries.requests} (cap ${maxRequests(env)}).`);
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().then((code) => process.exit(code), (err) => { console.error(err instanceof Error ? err.name : 'eval failed'); process.exit(1); });
}
