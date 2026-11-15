// Run 8, task 16.2 (owner question 151, rule B as changed): finds answered from memory. A find's checked options are kept under a key
// made from the product words, the cap and the scope (search/service.ts findReuseKey), and the same key within FIND_REUSE_HOURS is
// answered from here, for anyone, with no Parallel request and nothing spent. Read and written only while shareSearchPrices(env) is on.
//
// What a row holds, and nothing else: the key (cleaned product words, must-haves, cap, condition, quantity, shop lists, country and
// currency), the time the prices were checked, and per option the page title, the shop, the price, the page address (https, host and
// path: never a query string), the day the page was read, and the delivery and total when the page confirmed them. No user key, no
// name, no phone, no sentence the person typed, no figure from anyone's plan. Both stores keep it: the SQLite store in its version-3
// table `searched_finds`, the JSON store in memory only (never in its file).
import { searchedUrl } from '../prices/book';

/** At most this many options are kept for one find (the reply shows 3; a few spares in case one cannot be shown). */
export const FIND_OPTIONS_KEPT = 6;
/** The longest key kept (characters): a longer one is not stored (the find simply searches). */
export const FIND_KEY_MAX = 400;
/** The longest title / shop name kept (characters, before the reply's own tidying). */
const TEXT_MAX = 200;

/** One checked option, as kept. Every price here passed rule A (findTurn checkedOffer) when it was stored. */
export interface KeptFindOption {
  title: string;
  shop: string;
  /** The item price the page text showed, in minor units of the key's currency. */
  priceMinor: number;
  /** https, host and path only. */
  url: string;
  /** The day the page was read (YYYY-MM-DD). */
  seenDay: string;
  /** 0 = free, > 0 = extra, null = not confirmed. */
  deliveryMinor: number | null;
  /** Item + delivery + fees when every part was confirmed, else null. */
  totalMinor: number | null;
}

/** One kept find. */
export interface KeptFind {
  key: string;
  /** When the prices were checked (ISO, from the server clock). */
  checkedAt: string;
  options: KeptFindOption[];
}

export interface FindMemory {
  get(key: string): KeptFind | undefined;
  /** Insert, or replace the row with the same key; every row checked before `dropBefore` (ISO) is deleted in the same write. */
  put(row: KeptFind, dropBefore: string): void;
  size(): number;
  /** Every row kept (audits and tests). */
  all(): KeptFind[];
  /** Run 9 task 24.1: deletes every row checked before `before` (ISO), with no write (store/retention.ts). Returns how many went. */
  pruneBefore?(before: string): number;
}

const ISO_AT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const minor = (n: unknown): n is number => Number.isSafeInteger(n) && (n as number) > 0;
const text = (s: unknown): s is string => typeof s === 'string' && s.trim().length > 0 && s.length <= TEXT_MAX;

/** FAIL-SAFE: a row that is not exactly this shape is never written, and one read back that is not is never used. */
export function keptFindOk(row: unknown): row is KeptFind {
  const r = row as KeptFind;
  if (!r || typeof r.key !== 'string' || !r.key || r.key.length > FIND_KEY_MAX) return false;
  if (typeof r.checkedAt !== 'string' || !ISO_AT.test(r.checkedAt)) return false;
  if (!Array.isArray(r.options) || r.options.length === 0 || r.options.length > FIND_OPTIONS_KEPT) return false;
  return r.options.every((o) => !!o && text(o.title) && text(o.shop) && minor(o.priceMinor)
    && typeof o.url === 'string' && searchedUrl(o.url) === o.url
    && typeof o.seenDay === 'string' && DAY.test(o.seenDay)
    && (o.deliveryMinor === null || (Number.isSafeInteger(o.deliveryMinor) && o.deliveryMinor >= 0))
    && (o.totalMinor === null || minor(o.totalMinor)));
}

/** Only the fields above, copied (nothing else a caller put on the object is ever kept). */
export function copyKeptFind(r: KeptFind): KeptFind {
  return {
    key: r.key,
    checkedAt: r.checkedAt,
    options: r.options.map((o) => ({
      title: o.title, shop: o.shop, priceMinor: o.priceMinor, url: o.url, seenDay: o.seenDay, deliveryMinor: o.deliveryMinor, totalMinor: o.totalMinor,
    })),
  };
}

/** The JSON store's find memory: in memory only, the same rules as the SQLite table. */
export function memoryFindMemory(): FindMemory {
  const rows = new Map<string, KeptFind>();
  return {
    get: (key) => { const r = rows.get(key); return r ? copyKeptFind(r) : undefined; },
    put(row, dropBefore) {
      if (!keptFindOk(row)) return;
      for (const [k, r] of rows) if (r.checkedAt < dropBefore) rows.delete(k);
      rows.set(row.key, copyKeptFind(row));
    },
    size: () => rows.size,
    all: () => [...rows.values()].map(copyKeptFind),
    pruneBefore(before) {
      let n = 0;
      for (const [k, r] of rows) if (r.checkedAt < before) { rows.delete(k); n += 1; }
      return n;
    },
  };
}
