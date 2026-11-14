// Task 9.2: the shared price book (src/prices/book.ts) on both stores, and the SQLite schema going from version 1 to 2.
// Acceptance (BUILD-LOOP-RESUME-4 9.2): v1 -> v2 on a real-shaped file; a kill mid-migration loses nothing; a typed price is invisible
// to a second person until the second matching vote; a search-sourced add is refused; delete leaves no trace of the person; a stale
// price is never returned as current. Plus: keys lean specific, rule B, privacy of the table, the backup holds it.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { removeAllUsers, removeUser } from '../src/brain/identity';
import { addDays } from '../src/clock';
import {
  itemKeyOf, PRICE_FRESH_DAYS, tidyLabel, shareSearchPrices, shopKeyOf, shopLabel, sizeOfItemKey, TYPED_PRICE_MIN_PEOPLE,
  type PriceObservation,
} from '../src/prices/book';
import { backupDatabase } from '../src/store/backup';
import { createSqliteStore, loadSqlite, SCHEMA_VERSION, StoreError, type SqliteStore } from '../src/store/sqlite';
import { createStore, newUserState } from '../src/store/store';
import type { Store, UserState } from '../src/types';
import { bankWorld } from './support/fakeBank';

const KEY = { STORE_KEY: '8f1c2d3e4a5b60718293a4b5c6d7e8f9a0b1c2d3e4f5061728394a5b6c7d8e9f' };
const OTHER_KEY = { STORE_KEY: '11'.repeat(32) };
const SIM: Record<string, string | undefined> = { SIMULATOR: '1' };
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const TODAY = '2026-11-12';

let dir: string;
let db: string;
const open: SqliteStore[] = [];
const sqlite = (o: Parameters<typeof createSqliteStore>[0] = {}): SqliteStore => {
  const s = createSqliteStore({ file: db, env: KEY, ...o });
  open.push(s);
  return s;
};
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'stash-prices-')); db = join(dir, 'data', 'stash.sqlite'); });
afterEach(() => { for (const s of open.splice(0)) { try { s.close(); } catch { /* closed */ } } rmSync(dir, { recursive: true, force: true }); });

function user(userId: string, phone: string, name = 'Sam'): UserState {
  return newUserState({
    userId, name, phone, personaId: 'sam', tz: 'Europe/London',
    dailyReminders: false, paused: false, consentAt: '2026-11-09T09:00:00.000Z', joinedAt: '2026-11-09T09:00:00.000Z',
  }, []);
}

/** A reconciled Tesco receipt line, or a typed price, for the GB book. */
const obs = (o: Partial<PriceObservation> = {}): PriceObservation => ({
  country: 'GB', currency: 'GBP', shopKey: 'TESCO', label: 'Semi Skimmed Milk 1.13L', amountMinor: 145, seenDay: TODAY,
  source: 'receipt', reconciled: true, today: TODAY, ...o,
});
const typed = (amountMinor: number, seenDay = TODAY, o: Partial<PriceObservation> = {}) => obs({ source: 'typed', reconciled: undefined, amountMinor, seenDay, label: 'Chicken Breast 650g', ...o });
const MILK = 'semi skimmed milk 1.13l';
const CHICKEN = 'chicken breast 650g';
const q = (o: Partial<Parameters<Store['prices']['find']>[0]> = {}) => ({ country: 'GB' as const, shopKey: 'TESCO', itemKey: MILK, onOrAfterDay: addDays(TODAY, -365), today: TODAY, ...o });

/** Every byte the database keeps on disk: the file, its log and its index (not the lock). */
const diskBytes = (): Buffer => Buffer.concat(readdirSync(dirname(db)).filter((f) => f.startsWith('stash.sqlite') && !f.endsWith('.lock')).map((f) => readFileSync(join(dirname(db), f))));
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');
const raw = (file = db, readOnly = true) => new (loadSqlite().DatabaseSync)(file, { readOnly });

// =====================================================================================================================
describe('1. keys lean specific', () => {
  it('the item key keeps every word and the size, written one way', () => {
    expect(itemKeyOf('Semi-Skimmed Milk 1.13 Litre')).toBe(MILK);
    expect(itemKeyOf('SEMI SKIMMED MILK 1.13L')).toBe(MILK);
    expect(itemKeyOf('Heinz Beans 4 x 415g')).toBe('heinz beans 4x415g');
    expect(itemKeyOf("Sainsbury's Bread & Butter")).toBe('sainsburys bread and butter');
    expect(itemKeyOf('Chicken Breast 0.650 KG')).toBe('chicken breast 0.65kg');
    expect(itemKeyOf('Milk 4 Pints')).toBe('milk 4pint');
    expect(itemKeyOf('Organic Semi Skimmed Milk 1.13L')).not.toBe(MILK); // a different product keeps its own key
    expect(itemKeyOf('Semi Skimmed Milk 2.272L')).not.toBe(MILK); // a different size is a different item
    expect(itemKeyOf('12345')).toBeNull();
    expect(itemKeyOf('')).toBeNull();
    expect(sizeOfItemKey(MILK)).toBe('1.13l');
    expect(sizeOfItemKey('heinz beans 4x415g')).toBe('4x415g');
    expect(sizeOfItemKey('bread')).toBeNull();
    for (const k of [MILK, 'heinz beans 4x415g', 'milk 4pint', 'chicken breast 0.65kg']) expect(itemKeyOf(k)).toBe(k); // a key is its own key
  });

  it('the shop key is the merchant library key only when it names one shop; never a group, a person or account-like text', () => {
    expect(shopKeyOf('TESCO STORES 3317')).toBe('TESCO');
    expect(shopKeyOf('Tesco Express')).toBe('TESCO');
    expect(shopKeyOf({ description: 'CARD PAYMENT TO TESCO STORES 3317 14/03' })).toBe('TESCO');
    expect(shopKeyOf("Sainsbury's")).toBe('SAINSBURYS');
    expect(shopKeyOf('SHELL 4412')).toBe('SHELL'); // normaliseKey would say PETROL: Shell's price is not BP's
    expect(shopKeyOf('BP CONNECT 1234')).toBe('BP CONNECT');
    expect(shopKeyOf('Pizza Hut')).toBe('PIZZA HUT'); // not the group PIZZA
    expect(shopKeyOf('Tesco Mobile')).toBe('TESCO MOBILE');
    for (const notAShop of ['J SMITH', 'MUM', '12345678', 'SAVINGS POT', '', 'sam@example.com']) expect(shopKeyOf(notAShop)).toBeNull();
    expect(shopLabel('TESCO')).toBe('Tesco');
    expect(shopLabel('SAINSBURYS')).toBe("Sainsbury's");
    expect(shopLabel('JOES CAFE')).toBe('Joes Cafe');
  });
});

// =====================================================================================================================
// The rules run on both stores: the JSON store (tests, demo: in memory) and SQLite (in memory and on a file).
const STORES: [string, () => Store][] = [
  ['JSON store', () => createStore()],
  ['SQLite store (memory)', () => sqlite({ file: null })],
  ['SQLite store (file)', () => sqlite()],
];

describe.each(STORES)('2. the sharing rules on the %s', (_name, make) => {
  it('a line from a reconciled receipt is readable by everyone at once, regular and loyalty price apart', () => {
    const s = make();
    expect(s.prices.add(obs({ loyaltyMinor: 120, loyaltyScheme: 'clubcard' }), 'u_a')).toEqual({ ok: true, status: 'added', shared: true });
    const [hit, ...rest] = s.prices.find(q({ userId: 'u_b' }));
    expect(rest).toEqual([]);
    expect(hit).toMatchObject({
      shopKey: 'TESCO', shop: 'Tesco', itemKey: MILK, label: 'Semi Skimmed Milk 1.13L', size: '1.13l', priceMinor: 145, currency: 'GBP',
      loyaltyMinor: 120, loyaltyScheme: 'clubcard', seenDay: TODAY, source: 'receipt', people: 1, stale: false, mine: false,
    });
    expect(hit.evidence).toEqual({ amountMinor: 145, currency: 'GBP', loyaltyMinor: 120, loyaltyScheme: 'clubcard', source: 'book', seenDay: TODAY, shop: 'Tesco' });
    expect(s.prices.find(q({ userId: 'u_a' }))[0].mine).toBe(true);
    expect(s.prices.find(q({ shopKey: 'SAINSBURYS' }))).toEqual([]); // another shop is another key
    expect(s.prices.find(q({ country: 'NG' }))).toEqual([]); // another country too
    expect(s.prices.find(q({ shopKey: undefined }))).toHaveLength(1); // every shop: the "cheaper elsewhere" view
  });

  it('a receipt line from a receipt that does not reconcile is refused, and nothing is kept', () => {
    const s = make();
    expect(s.prices.add(obs({ reconciled: false }), 'u_a')).toEqual({ ok: false, reason: 'not_reconciled' });
    expect(s.prices.add(obs({ reconciled: undefined }), 'u_a')).toEqual({ ok: false, reason: 'not_reconciled' });
    expect(s.prices.size()).toBe(0);
  });

  it(`a typed price is invisible to a second person until a second person types the same amount (TYPED_PRICE_MIN_PEOPLE = ${TYPED_PRICE_MIN_PEOPLE})`, () => {
    expect(TYPED_PRICE_MIN_PEOPLE).toBe(2);
    const s = make();
    const chicken = q({ itemKey: CHICKEN, userId: 'u_b' });
    expect(s.prices.add(typed(550), 'u_a')).toEqual({ ok: true, status: 'added', shared: false });
    expect(s.prices.find(chicken)).toEqual([]);
    expect(s.prices.add(typed(550), 'u_a')).toEqual({ ok: true, status: 'already', shared: false }); // the same person again is one person
    expect(s.prices.add(typed(550, addDays(TODAY, -3)), 'u_a')).toMatchObject({ ok: true, shared: false }); // on another day, still one person
    expect(s.prices.add(typed(560), 'u_c')).toMatchObject({ ok: true, shared: false }); // a different amount is not a matching vote
    expect(s.prices.add(typed(550, TODAY, { shopKey: 'ASDA' }), 'u_d')).toMatchObject({ ok: true, shared: false }); // another shop neither
    expect(s.prices.find(chicken)).toEqual([]);
    expect(s.prices.find(q({ itemKey: CHICKEN, userId: 'u_a' }))).toEqual([]); // the book is the shared view: nothing unshared, even to its giver
    // The second matching vote: now shared, for everyone.
    expect(s.prices.add(typed(550, addDays(TODAY, -1)), 'u_b')).toEqual({ ok: true, status: 'added', shared: true });
    const hits = s.prices.find(chicken);
    expect(hits.map((h) => [h.seenDay, h.priceMinor, h.source, h.people])).toEqual([
      [TODAY, 550, 'typed', 1], [addDays(TODAY, -1), 550, 'typed', 1], [addDays(TODAY, -3), 550, 'typed', 1],
    ]);
    expect(hits.every((h) => h.priceMinor === 550)).toBe(true); // the £5.60 one person typed stays hidden
    expect(s.prices.find(q({ itemKey: CHICKEN, shopKey: 'ASDA' }))).toEqual([]);
  });

  it(`two typed votes more than PRICE_FRESH_DAYS (${PRICE_FRESH_DAYS}) apart do not agree; a third between them does`, () => {
    const s = make();
    const d0 = addDays(TODAY, -40);
    s.prices.add(typed(300, d0), 'u_a');
    s.prices.add(typed(300, addDays(d0, 31)), 'u_b');
    expect(s.prices.find(q({ itemKey: CHICKEN }))).toEqual([]);
    s.prices.add(typed(300, addDays(d0, 15)), 'u_c');
    expect(s.prices.find(q({ itemKey: CHICKEN })).map((h) => h.seenDay)).toEqual([addDays(d0, 31), addDays(d0, 15), d0]);
  });

  it('a search-sourced price is refused (rule B), and so is a price read from the book; nothing is kept', () => {
    // Run 8 (question 151): sharing searched prices is a switch now, but they never enter these rows (they have their own, task 16.1).
    expect(shareSearchPrices({})).toBe(false);
    const s = make();
    expect(s.prices.add(obs({ source: 'search' }), 'u_a')).toEqual({ ok: false, reason: 'search_not_shared' });
    expect(s.prices.add(obs({ source: 'search', reconciled: undefined }), 'u_b')).toEqual({ ok: false, reason: 'search_not_shared' });
    expect(s.prices.add(obs({ source: 'book' }), 'u_a')).toEqual({ ok: false, reason: 'source' });
    expect(s.prices.size()).toBe(0);
    expect(s.prices.find(q())).toEqual([]);
  });

  it('a stale price is never returned as current: older than PRICE_FRESH_DAYS it is marked stale, and fresh ones come first', () => {
    const s = make();
    for (let ago = 0; ago <= 60; ago += 1) s.prices.add(obs({ amountMinor: 100 + ago, seenDay: addDays(TODAY, -ago) }), 'u_a');
    s.prices.add(obs({ amountMinor: 999, seenDay: addDays(TODAY, 1) }), 'u_a'); // dated after today: not returned at all
    const hits = s.prices.find(q());
    expect(hits).toHaveLength(61);
    for (const h of hits) {
      const ago = h.priceMinor - 100;
      expect(h.stale, `${ago} days old`).toBe(ago > PRICE_FRESH_DAYS);
      expect(h.evidence.stale === true, `${ago} days old (evidence)`).toBe(ago > PRICE_FRESH_DAYS);
    }
    expect(hits.find((h) => h.priceMinor === 100 + PRICE_FRESH_DAYS)?.stale).toBe(false); // exactly 30 days: still current
    expect(hits.find((h) => h.priceMinor === 101 + PRICE_FRESH_DAYS)?.stale).toBe(true);
    const firstStale = hits.findIndex((h) => h.stale);
    expect(hits.slice(firstStale).every((h) => h.stale)).toBe(true); // nothing current after the first stale one
    expect(hits[0]).toMatchObject({ seenDay: TODAY, stale: false });
    // A caller that asks only for the fresh window gets no stale row at all.
    expect(s.prices.find(q({ onOrAfterDay: addDays(TODAY, -PRICE_FRESH_DAYS) })).some((h) => h.stale)).toBe(false);
    // The same row read later turns stale; it never comes back as current.
    const later = s.prices.find(q({ today: addDays(TODAY, PRICE_FRESH_DAYS + 1), onOrAfterDay: TODAY }));
    expect(later.map((h) => [h.seenDay, h.stale])).toEqual([[addDays(TODAY, 1), false], [TODAY, true]]);
  });

  it('refuses what is not a clean price: wrong currency, a person as the shop, free text, odd amounts or days', () => {
    const s = make();
    const refused = (o: Partial<PriceObservation>, reason: string, userId = 'u_a') => expect(s.prices.add(obs(o), userId)).toEqual({ ok: false, reason });
    refused({ currency: 'NGN' }, 'currency');
    refused({ country: 'NG' }, 'currency'); // NG prices are in naira
    refused({ country: 'XX' as never }, 'country');
    refused({ shopKey: 'J SMITH' }, 'shop');
    refused({ shopKey: 'tesco' }, 'shop'); // must already be a shop key
    refused({ label: 'Birthday cake for sam@example.com' }, 'label');
    refused({ label: 'Call me 07700 900123' }, 'label');
    refused({ label: 'see https://example.com/x' }, 'label');
    refused({ label: 'x'.repeat(61) }, 'label');
    refused({ label: '12345' }, 'item');
    refused({ itemKey: 'Not A Key' }, 'item');
    refused({ amountMinor: 0 }, 'amount');
    refused({ amountMinor: 1.5 }, 'amount');
    refused({ amountMinor: 100_001 }, 'amount');
    refused({ seenDay: '2026-02-30' }, 'day');
    refused({}, 'user', '');
    expect(s.prices.size()).toBe(0);
    // A loyalty price that is not below the regular one is dropped; the regular price is still kept.
    expect(s.prices.add(obs({ loyaltyMinor: 145, loyaltyScheme: 'clubcard' }), 'u_a')).toMatchObject({ ok: true });
    expect(s.prices.find(q())[0]).not.toHaveProperty('loyaltyMinor');
    // Naira in Nigeria is fine.
    expect(s.prices.add(obs({ country: 'NG', currency: 'NGN', shopKey: 'SHOPRITE', amountMinor: 250_000 }), 'u_ng')).toMatchObject({ ok: true, shared: true });
  });

  it('forgetUser takes the person off every row, deletes rows left with no one, and a typed price falls back below the bar', () => {
    const s = make();
    s.prices.add(obs({ label: 'Zanzibar Pickled Quince 350g' }), 'u_a'); // only u_a
    s.prices.add(obs(), 'u_a');
    s.prices.add(obs(), 'u_b'); // the same receipt price from u_b
    s.prices.add(typed(550), 'u_a');
    s.prices.add(typed(550), 'u_b');
    expect(s.prices.find(q({ itemKey: CHICKEN }))).toHaveLength(1);
    const before = s.prices.size();
    expect(s.prices.forgetUser('u_a')).toBe(3);
    expect(s.prices.size()).toBe(before - 1);
    expect(s.prices.find(q({ itemKey: 'zanzibar pickled quince 350g' }))).toEqual([]);
    expect(s.prices.find(q({ userId: 'u_a' }))).toMatchObject([{ people: 1, mine: false }]);
    expect(s.prices.find(q({ userId: 'u_b' }))).toMatchObject([{ people: 1, mine: true }]);
    expect(s.prices.find(q({ itemKey: CHICKEN }))).toEqual([]); // one typed vote left: not shared
    expect(s.prices.forgetUser('u_a')).toBe(0);
    expect(s.prices.forgetUser('u_b')).toBe(2);
    expect(s.prices.size()).toBe(0);
  });

  // Rework round 1, finding 1: a loyalty price comes only from a reconciled receipt, from someone still in the row.
  const clubcard = (loyaltyMinor: number) => ({ loyaltyMinor, loyaltyScheme: 'clubcard' as const });
  const loyaltyNow = (s: Store) => { const h = s.prices.find(q()); expect(h).toHaveLength(1); return h[0].loyaltyMinor; };
  const expectNoLoyalty = (s: Store) => {
    const [h] = s.prices.find(q());
    expect(h).not.toHaveProperty('loyaltyMinor');
    expect(h).not.toHaveProperty('loyaltyScheme');
    expect(h.evidence).not.toHaveProperty('loyaltyMinor');
  };

  it('probe h: one typed loyalty price on a shared receipt row never reaches anyone (nor two typed ones)', () => {
    const s = make();
    s.prices.add(obs(), 'u_r'); // a reconciled receipt, no loyalty price printed
    expect(s.prices.add(obs({ source: 'typed', reconciled: undefined, ...clubcard(20) }), 'u_x')).toMatchObject({ ok: true, shared: true });
    expectNoLoyalty(s);
    s.prices.add(obs({ source: 'typed', reconciled: undefined, ...clubcard(20) }), 'u_y');
    expectNoLoyalty(s);
    s.prices.forgetUser('u_x');
    expectNoLoyalty(s);
  });

  it('probe h2: a typed loyalty price given first is not shared when a receipt without one makes the row shared', () => {
    const s = make();
    expect(s.prices.add(obs({ source: 'typed', reconciled: undefined, ...clubcard(20) }), 'u_x')).toMatchObject({ ok: true, shared: false });
    expect(s.prices.add(obs(), 'u_r')).toMatchObject({ ok: true, shared: true });
    expect(s.prices.find(q())).toMatchObject([{ source: 'receipt', people: 2 }]);
    expectNoLoyalty(s);
    expect(s.prices.forgetUser('u_x')).toBe(1);
    expectNoLoyalty(s);
  });

  it('delete: a loyalty price printed only on the deleted person\'s receipt leaves with them', () => {
    const s = make();
    s.prices.add(obs(), 'u_a'); // A's receipt: no loyalty price
    s.prices.add(obs(clubcard(20)), 'u_x'); // X's receipt printed one
    expect(loyaltyNow(s)).toBe(20); // traceable to X, who is still here
    s.prices.forgetUser('u_x');
    expect(s.prices.find(q())).toMatchObject([{ people: 1 }]);
    expectNoLoyalty(s);
  });

  it('delete: two receipts, only B printed 120; after B is forgotten the row backed by A shows no loyalty price', () => {
    const s = make();
    s.prices.add(obs(), 'u_a');
    s.prices.add(obs(clubcard(120)), 'u_b');
    expect(loyaltyNow(s)).toBe(120);
    s.prices.forgetUser('u_b');
    expectNoLoyalty(s);
  });

  it('several receipts: the higher loyalty price of one scheme is kept while its giver stays, the next one when they go; schemes that disagree give none', () => {
    const s = make();
    s.prices.add(obs(clubcard(110)), 'u_a');
    s.prices.add(obs(clubcard(120)), 'u_b');
    expect(loyaltyNow(s)).toBe(120);
    s.prices.forgetUser('u_b');
    expect(loyaltyNow(s)).toBe(110);
    s.prices.add(obs({ loyaltyMinor: 100, loyaltyScheme: 'nectar' }), 'u_c');
    expectNoLoyalty(s);
    // The same person sending the receipt again counts once, and their own newer reading replaces their older one.
    const bread = { label: 'Bread 800g', amountMinor: 150 };
    s.prices.add(obs({ ...bread, ...clubcard(130) }), 'u_a');
    expect(s.prices.add(obs({ ...bread, ...clubcard(125) }), 'u_a')).toMatchObject({ ok: true, status: 'already' });
    expect(s.prices.find(q({ itemKey: 'bread 800g' }))).toMatchObject([{ people: 1, loyaltyMinor: 125 }]);
  });

  it('cheap guard (a): a seen day more than one day after the giver\'s today is refused', () => {
    const s = make();
    expect(s.prices.add(obs({ seenDay: addDays(TODAY, 2) }), 'u_a')).toEqual({ ok: false, reason: 'day' });
    expect(s.prices.add(obs({ seenDay: '2027-11-12' }), 'u_a')).toEqual({ ok: false, reason: 'day' });
    expect(s.prices.add(obs({ today: undefined as never }), 'u_a')).toEqual({ ok: false, reason: 'day' });
    expect(s.prices.size()).toBe(0);
    expect(s.prices.add(obs({ seenDay: addDays(TODAY, 1) }), 'u_a')).toMatchObject({ ok: true }); // one day ahead: a zone difference
    expect(s.prices.add(obs({ seenDay: addDays(TODAY, -400) }), 'u_a')).toMatchObject({ ok: true }); // an old receipt is fine (stale)
  });

  it('cheap guard (b): a label with a UK postcode is refused', () => {
    const s = make();
    for (const label of ['Cake for SW1A 1AA', 'deliver to m1 1ae', 'Flat 2 B338TH', 'EC1A 1BB milk', 'GIR 0AA'])
      expect(s.prices.add(obs({ label }), 'u_a'), label).toEqual({ ok: false, reason: 'label' });
    expect(s.prices.size()).toBe(0);
    for (const label of ['Coke 6x330ml', 'Coke 6 x 330 ML', 'Vitamin B12 1000mg', 'Heinz Beans 4 x 415g', 'Milk 4 Pints', 'Eggs 12pk', 'Semi Skimmed Milk 1.13L'])
      expect(tidyLabel(label), label).toBe(label);
  });

  it('removeUser and removeAllUsers forget the person in the book (the existing delete path)', () => {
    const s = make();
    s.put(user('u_a', '+447700900123'));
    s.put(user('u_b', '+447700900456'));
    s.prices.add(obs(), 'u_a');
    s.prices.add(obs({ label: 'Bread 800g' }), 'u_b');
    removeUser({ store: s }, 'u_a');
    expect(s.prices.find(q())).toEqual([]);
    expect(s.prices.size()).toBe(1);
    removeAllUsers({ store: s });
    expect(s.prices.size()).toBe(0);
  });
});

// =====================================================================================================================
describe('3. the SQLite table: shape, privacy, restart, backup, delete', () => {
  it('a new database is version 3 (run 8, task 16.1) with the price_book columns and primary key the task names', () => {
    expect(SCHEMA_VERSION).toBe(3);
    sqlite().close();
    const r = raw();
    expect((r.prepare('PRAGMA user_version').get() as { user_version: number }).user_version).toBe(3);
    const cols = r.prepare('PRAGMA table_info(price_book)').all() as { name: string; pk: number; notnull: number }[];
    r.close();
    expect(cols.map((c) => c.name)).toEqual([
      'country', 'shop_key', 'item_key', 'label', 'size', 'price_minor', 'currency', 'loyalty_minor', 'loyalty_scheme', 'seen_day', 'source', 'contributors',
    ]);
    expect(cols.filter((c) => c.pk > 0).sort((a, b) => a.pk - b.pk).map((c) => c.name)).toEqual(['country', 'shop_key', 'item_key', 'seen_day', 'price_minor']);
  });

  it('the table holds no user id, phone or name: contributors are keyed hashes, made per item, unlike users.id_key', () => {
    const s = sqlite();
    s.put(user('u_zebediah', '+447700900321', 'Zebediah'));
    s.prices.add(obs(), 'u_zebediah');
    s.prices.add(obs({ label: 'Bread 800g' }), 'u_zebediah');
    s.close();
    const r = raw();
    const rows = r.prepare('SELECT * FROM price_book').all() as Record<string, unknown>[];
    const idKey = (r.prepare('SELECT id_key FROM users').get() as { id_key: string }).id_key;
    r.close();
    const text = JSON.stringify(rows);
    for (const w of ['u_zebediah', 'zebediah', '7700900321', 'Zebediah']) expect(text.toLowerCase().includes(w.toLowerCase()), w).toBe(false);
    const hashes = rows.map((x) => JSON.parse(String(x.contributors)) as string[]).flat();
    expect(hashes).toHaveLength(2);
    for (const h of hashes) expect(h).toMatch(/^r\.[0-9a-f]{64}$/);
    expect(hashes[0].slice(2)).not.toBe(hashes[1].slice(2)); // one person's two rows cannot be joined
    expect(hashes.map((h) => h.slice(2))).not.toContain(idKey); // nor joined to their users row
    expect(diskBytes().includes(Buffer.from('u_zebediah'))).toBe(false);
  });

  it('prices survive a restart, and a different STORE_KEY gives different contributor hashes', () => {
    const a = sqlite();
    a.prices.add(obs(), 'u_a');
    a.close();
    const b = sqlite();
    expect(b.prices.find(q({ userId: 'u_a' }))).toMatchObject([{ priceMinor: 145, mine: true }]);
    b.close();
    const other = join(dir, 'other', 'stash.sqlite');
    const c = createSqliteStore({ file: other, env: OTHER_KEY });
    c.prices.add(obs(), 'u_a');
    c.close();
    const h = (f: string) => { const r = raw(f); const v = (r.prepare('SELECT contributors FROM price_book').get() as { contributors: string }).contributors; r.close(); return v; };
    expect(h(other)).not.toBe(h(db));
  });

  it('delete leaves no trace of the person: no hash of theirs, no row only they gave, on disk after close', () => {
    const s = sqlite();
    s.put(user('u_alice', '+447700900111', 'Alice'));
    s.put(user('u_bob', '+447700900222', 'Bob'));
    s.prices.add(obs({ label: 'Zanzibar Pickled Quince 350g' }), 'u_alice'); // only Alice
    s.prices.add(obs(), 'u_alice');
    s.prices.add(typed(550), 'u_alice');
    const r = raw();
    const aliceHashes = (r.prepare('SELECT contributors FROM price_book').all() as { contributors: string }[]).flatMap((x) => JSON.parse(x.contributors) as string[]).map((c) => c.slice(2));
    r.close();
    expect(aliceHashes).toHaveLength(3);
    s.prices.add(obs(), 'u_bob');
    s.prices.add(typed(550), 'u_bob');
    removeUser({ store: s }, 'u_alice');
    const r2 = raw();
    const left = r2.prepare('SELECT label, contributors FROM price_book').all() as { label: string; contributors: string }[];
    r2.close();
    expect(left.map((x) => x.label).sort()).toEqual(['Chicken Breast 650g', 'Semi Skimmed Milk 1.13L']);
    for (const x of left) for (const h of aliceHashes) expect(x.contributors.includes(h)).toBe(false);
    expect(s.prices.find(q({ itemKey: CHICKEN }))).toEqual([]); // Bob's lone typed price is no longer shared
    s.close();
    const bytes = diskBytes();
    for (const h of aliceHashes) expect(bytes.includes(Buffer.from(h)), 'a hash of Alice is still on disk').toBe(false);
    expect(bytes.includes(Buffer.from('Zanzibar'))).toBe(false); // the row only she gave is gone, zeroed (secure_delete)
    expect(bytes.includes(Buffer.from('Semi Skimmed Milk'))).toBe(true); // control: Bob's row is still there
  });

  it('the loyalty columns on disk follow the contributors: cleared when the only receipt that printed one is forgotten', () => {
    const s = sqlite();
    s.prices.add(obs(), 'u_a');
    s.prices.add(obs({ loyaltyMinor: 120, loyaltyScheme: 'clubcard' }), 'u_b');
    s.prices.add(obs({ source: 'typed', reconciled: undefined, loyaltyMinor: 20, loyaltyScheme: 'clubcard' }), 'u_x');
    const col = () => { const r = raw(); const v = r.prepare('SELECT loyalty_minor, loyalty_scheme, contributors FROM price_book').get() as Record<string, unknown>; r.close(); return v; };
    expect(col()).toMatchObject({ loyalty_minor: 120, loyalty_scheme: 'clubcard' });
    expect(String(col().contributors)).not.toContain('.20.'); // the typed figure was never kept
    s.prices.forgetUser('u_b');
    expect(col()).toMatchObject({ loyalty_minor: null, loyalty_scheme: null });
    s.close();
    expect(sqlite().prices.find(q())[0]).not.toHaveProperty('loyaltyMinor');
  });

  it('npm run backup copies the price book with everything else', () => {
    const s = sqlite();
    s.put(user('u_a', '+447700900123'));
    s.prices.add(obs({ loyaltyMinor: 120, loyaltyScheme: 'clubcard' }), 'u_a');
    const dest = join(dir, 'backups', 'copy.sqlite');
    mkdirSync(dirname(dest), { recursive: true });
    expect(backupDatabase(db, dest)).toEqual({ users: 1 });
    const copy = createSqliteStore({ file: dest, env: KEY });
    open.push(copy);
    expect(copy.prices.find(q({ userId: 'u_a' }))).toEqual(s.prices.find(q({ userId: 'u_a' })));
    expect(copy.prices.find(q())[0]).toMatchObject({ priceMinor: 145, loyaltyMinor: 120, loyaltyScheme: 'clubcard' });
  });

  it('a simulator database opened with a key re-makes the contributor hashes, so a delete still finds them', () => {
    const a = sqlite({ env: SIM });
    a.put(user('u_a', '+447700900123'));
    a.put(user('u_b', '+447700900456'));
    a.prices.add(obs({ loyaltyMinor: 120, loyaltyScheme: 'clubcard' }), 'u_a');
    a.prices.add(obs(), 'u_b');
    a.prices.add(obs({ label: 'Bread 800g' }), 'u_a');
    a.prices.add(obs({ label: 'Gone Person Jam 340g' }), 'u_gone'); // someone removed without their prices being forgotten
    a.close();
    const b = sqlite({ onWarn: () => {} });
    expect(b.prices.find(q({ userId: 'u_a' }))).toMatchObject([{ people: 2, mine: true, loyaltyMinor: 120 }]); // the receipt's loyalty price kept its giver
    expect(b.prices.find(q({ itemKey: 'gone person jam 340g' }))).toEqual([]); // a hash that belongs to no one was dropped
    removeUser({ store: b }, 'u_a');
    expect(b.prices.find(q({ userId: 'u_b' }))).toMatchObject([{ people: 1, mine: true }]);
    expect(b.prices.find(q())[0]).not.toHaveProperty('loyaltyMinor'); // and left with them
    expect(b.prices.find(q({ itemKey: 'bread 800g' }))).toEqual([]);
    expect(b.prices.size()).toBe(1);
  });
});

// =====================================================================================================================
// A version-1 file exactly as the code at ed0e0ec5 (and d52e688c, now on Railway) made it: its schema, verbatim, and real sealed rows.
const ED0E0EC5_SCHEMA = `
CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL) STRICT;
CREATE TABLE IF NOT EXISTS users (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  id_key TEXT NOT NULL UNIQUE,
  phone_hash TEXT NOT NULL,
  body TEXT NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS users_phone ON users (phone_hash);
CREATE TABLE IF NOT EXISTS events (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  dedupe TEXT UNIQUE,
  name TEXT NOT NULL,
  at TEXT NOT NULL,
  user_key TEXT NOT NULL,
  country TEXT NOT NULL,
  channel TEXT NOT NULL,
  props TEXT NOT NULL
) STRICT;
`;

interface V1File { users: Record<string, UserState>; meta: ReturnType<Store['getMeta']>; events: ReturnType<Store['listEvents']>; schema: unknown[] }

/** Makes `file` a version-1 database: real-shaped people (a linked fake bank, goals, memories, an old phone-derived id), meta and events. */
async function makeV1File(file: string): Promise<V1File> {
  const w = await bankWorld({ clock: 'virtual', start: '2026-11-09T09:00:00Z' });
  const a = w.store.require(w.userId);
  expect(a.bank?.credential).toMatch(/^v1\./);
  a.goals.push({ id: 'g1', name: 'Holiday', target: 150000, saved: 20000, targetDate: '2027-06-01', weeklyContribution: 2500, status: 'active', createdAt: '2026-11-09T10:00:00.000Z' });
  a.memories = [{ id: 'mem1', text: 'Sister visits in March', kind: 'plan', at: '2026-11-09T10:00:00.000Z', promised: true } as unknown as NonNullable<UserState['memories']>[number]];
  a.flags.slotsFired = ['u|held|2026-11-09'];
  const legacy = user('u_447700900999', '+447700900999', 'Legacy Lou');
  legacy.txns.push({ id: 'lt1', date: '2026-11-01', amount: -1250, description: 'GREGGS', type: 'card' });
  // The rows are sealed by the store (the sealing has not changed since ed0e0ec5), then copied into a file made with the v1 schema.
  const staging = join(dir, 'staging', 'stash.sqlite');
  const s = createSqliteStore({ file: staging, env: KEY });
  s.put(a);
  s.put(legacy);
  s.setMeta({ clockIso: '2026-11-09T09:00:00.000Z', seenWebhookIds: { 'twilio:SM1': 1_760_000_000_000 } });
  s.recordEvent({ name: 'signed_up', at: '2026-11-09T09:00:00.000Z', userId: a.profile.userId, country: 'GB', channel: 'whatsapp', props: { source: 'web' }, once: 'signup' });
  s.recordEvent({ name: 'inbound_message', at: '2026-11-09T09:05:00.000Z', userId: legacy.profile.userId, country: 'GB', channel: 'whatsapp', props: {} });
  const expected = { users: { [a.profile.userId]: JSON.parse(JSON.stringify(a)), [legacy.profile.userId]: JSON.parse(JSON.stringify(legacy)) }, meta: s.getMeta(), events: s.listEvents() };
  s.close();
  const src = raw(staging);
  const kv = src.prepare('SELECT k, v FROM kv').all() as { k: string; v: string }[];
  const users = src.prepare('SELECT seq, id_key, phone_hash, body FROM users ORDER BY seq').all() as { seq: number; id_key: string; phone_hash: string; body: string }[];
  const events = src.prepare('SELECT * FROM events ORDER BY seq').all() as Record<string, string | number | null>[];
  src.close();
  mkdirSync(dirname(file), { recursive: true });
  const out = raw(file, false);
  out.exec('PRAGMA journal_mode = WAL');
  out.exec('PRAGMA synchronous = FULL');
  out.exec(ED0E0EC5_SCHEMA);
  out.exec('PRAGMA user_version = 1');
  for (const r of kv) out.prepare('INSERT INTO kv (k, v) VALUES (?, ?)').run(r.k, r.v);
  for (const r of users) out.prepare('INSERT INTO users (seq, id_key, phone_hash, body) VALUES (?, ?, ?, ?)').run(r.seq, r.id_key, r.phone_hash, r.body);
  for (const e of events) out.prepare('INSERT INTO events (seq, dedupe, name, at, user_key, country, channel, props) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(e.seq, e.dedupe, e.name, e.at, e.user_key, e.country, e.channel, e.props);
  out.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  const schema = out.prepare("SELECT type, name, tbl_name, sql FROM sqlite_master ORDER BY name").all();
  out.close();
  return { ...expected, schema };
}

/** Everything a version-1 file holds, read raw (no key needed): to prove nothing was lost or changed. */
function v1Contents(file: string): unknown {
  const r = raw(file);
  try {
    return {
      version: (r.prepare('PRAGMA user_version').get() as { user_version: number }).user_version,
      integrity: r.prepare('PRAGMA integrity_check').all(),
      tables: r.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all(),
      kv: r.prepare('SELECT * FROM kv ORDER BY k').all(),
      users: r.prepare('SELECT * FROM users ORDER BY seq').all(),
      events: r.prepare('SELECT * FROM events ORDER BY seq').all(),
    };
  } finally { r.close(); }
}

const expectSameStore = (s: SqliteStore, v1: V1File) => {
  expect(s.list().map((u) => u.profile.userId)).toEqual(Object.keys(v1.users));
  for (const [id, u] of Object.entries(v1.users)) expect(s.require(id)).toEqual(u);
  expect(s.getMeta()).toEqual(v1.meta);
  expect(s.listEvents()).toEqual(v1.events);
  expect(s.findByPhone('+447700900999')?.profile.name).toBe('Legacy Lou');
};

describe('4. version 1 -> 2', () => {
  it('the v1 test file has the ed0e0ec5 schema, and that schema is still the first part of version 2', async () => {
    const v1 = await makeV1File(db);
    sqlite({ file: join(dir, 'fresh', 'stash.sqlite') }).close();
    const r = raw(join(dir, 'fresh', 'stash.sqlite'));
    const fresh = r.prepare("SELECT type, name, tbl_name, sql FROM sqlite_master WHERE name NOT LIKE 'price_book%' AND name NOT LIKE 'sqlite_autoindex_price%' AND name NOT LIKE 'searched_prices%' AND name NOT LIKE 'searched_finds%' AND name NOT LIKE 'sqlite_autoindex_searched%' ORDER BY name").all();
    r.close();
    expect(fresh).toEqual(v1.schema);
  });

  it('opens a real-shaped version-1 file: adds the price book, sets version 2, keeps every person, the meta and the events', async () => {
    const v1 = await makeV1File(db);
    const s = sqlite();
    expectSameStore(s, v1);
    expect(s.prices.size()).toBe(0);
    expect(s.prices.add(obs(), Object.keys(v1.users)[0])).toMatchObject({ ok: true, shared: true });
    s.close();
    const after = v1Contents(db) as { version: number; integrity: unknown; tables: { name: string }[] };
    expect(after.version).toBe(3); // run 8: 1 -> 2 -> 3 (task 16.1 adds searched_prices)
    expect(after.integrity).toEqual([{ integrity_check: 'ok' }]);
    expect(after.tables.map((t) => t.name)).toContain('price_book');
    expect(after.tables.map((t) => t.name)).toContain('searched_prices');
    const again = sqlite(); // a version-3 file opens as it is
    expectSameStore(again, v1);
    expect(again.prices.find(q())).toHaveLength(1);
  });

  it('a version-1 file opened with the wrong key is refused and left exactly as it was (still version 1)', async () => {
    await makeV1File(db);
    const before = sha(readFileSync(db));
    const contents = v1Contents(db);
    expect(() => createSqliteStore({ file: db, env: OTHER_KEY })).toThrow(/could not be opened with this STORE_KEY/);
    expect(sha(readFileSync(db))).toBe(before);
    expect(v1Contents(db)).toEqual(contents);
    expect((contents as { version: number }).version).toBe(1);
  });

  it('a newer database is still refused and left as it was; a version-2 file without its price book is refused too', async () => {
    sqlite().close();
    const w = raw(db, false);
    w.exec('PRAGMA user_version = 4'); // run 8: 3 is this version now
    w.close();
    const before = sha(diskBytes());
    expect(() => createSqliteStore({ file: db, env: KEY })).toThrow(/made by a newer Stash/);
    expect(sha(diskBytes())).toBe(before);
    const w2 = raw(db, false);
    w2.exec('PRAGMA user_version = 2');
    w2.exec('DROP TABLE price_book');
    w2.close();
    expect(() => createSqliteStore({ file: db, env: KEY })).toThrow(StoreError);
    expect(() => createSqliteStore({ file: db, env: KEY })).toThrow(/no price book/);
  });

  /** Opens `file` in a child process that SIGKILLs itself at `at` inside the upgrade. Returns what it printed. */
  function upgradeAndKill(file: string, at: string): Promise<{ out: string; signal: NodeJS.Signals | null }> {
    return new Promise((resolve, reject) => {
      const child = spawn(process.execPath, ['--import', 'tsx', join(ROOT, 'test', 'support', 'priceBookUpgrader.ts'), file, at], {
        cwd: ROOT, env: { PATH: process.env.PATH, ...KEY }, stdio: ['ignore', 'pipe', 'inherit'],
      });
      let out = '';
      const timer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error('the upgrader did not finish in time')); }, 20_000);
      child.stdout.on('data', (d: Buffer) => { out += d.toString(); });
      child.on('close', (_code, signal) => { clearTimeout(timer); resolve({ out, signal }); });
      child.on('error', reject);
    });
  }

  it('a kill at any point inside the upgrade loses nothing: the file is still version 1 with every row, and the next open upgrades it', async () => {
    const v1 = await makeV1File(db);
    const contents = v1Contents(db);
    for (const at of ['create', 'version', 'commit']) {
      const r = await upgradeAndKill(db, at);
      expect(r.signal, at).toBe('SIGKILL');
      expect(r.out, at).toBe('dying\n'); // it died inside the upgrade, before the store opened
      expect(v1Contents(db), `after a kill at "${at}"`).toEqual(contents); // version 1, integrity ok, every row byte-for-byte
    }
    const s = sqlite();
    expectSameStore(s, v1);
    s.close();
    expect((v1Contents(db) as { version: number }).version).toBe(3); // run 8: 1 -> 2 -> 3
  }, 60_000);

  it('a kill just after the upgrade commits leaves a whole version-2 file', async () => {
    const v1 = await makeV1File(db);
    const r = await upgradeAndKill(db, 'after-commit');
    expect(r.signal).toBe('SIGKILL');
    const after = v1Contents(db) as { version: number; integrity: unknown; tables: { name: string }[] };
    expect(after.version).toBe(2);
    expect(after.integrity).toEqual([{ integrity_check: 'ok' }]);
    expect(after.tables.map((t) => t.name)).toContain('price_book');
    expectSameStore(sqlite(), v1);
  }, 30_000);

  it('control: the upgrader with no kill opens and closes the store (the kill points really are inside the upgrade)', async () => {
    await makeV1File(db);
    const r = await upgradeAndKill(db, 'none');
    expect(r).toEqual({ out: 'opened\n', signal: null });
    expect((v1Contents(db) as { version: number }).version).toBe(3); // run 8: 1 -> 2 -> 3
  }, 30_000);
});
