// Run 9 task 24.1 (privacy policy additions, 186): the code half. Always on (privacy fixes), each with a named constant.
//   1. "forget" DELETES what it names (plans, facts, knowledge items) and "forget everything" deletes closed owe notes; nothing is
//      kept marked forgotten (apart from the no-ask and usual-basket markers, which hold an instruction, not something about the person).
//   2. Searched price rows seen more than PRICE_ROW_DAYS (30) days ago are removed.
//   3. Backups older than BACKUP_KEEP_DAYS (30) days are removed by the backup command.
//   4. Usage events older than USAGE_EVENT_MONTHS (13) months are removed.
//   5. The friend named on an owe note never reaches a model (OWE_NAMES_TO_MODEL is false).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createStore } from '../src/store/store';
import { createSqliteStore, type SqliteStore } from '../src/store/sqlite';
import { backupDatabase, pruneOldBackups } from '../src/store/backup';
import {
  BACKUP_KEEP_DAYS, PRICE_ROW_DAYS, PRUNE_EVERY_MS, USAGE_EVENT_MONTHS, pruneOldData, retentionNow, usageEventCutoff,
} from '../src/store/retention';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender, recordInbound } from '../src/transport/outbox';
import { handleInbound } from '../src/brain/router';
import { buildChatContext, namesToRedact, OWE_NAMES_TO_MODEL, refresh } from '../src/brain/context';
import { buildReplySystemPrompt, userTextForModel } from '../src/brain/prompt';
import { forgetRequest, type MemoryItem } from '../src/brain/memory';
import { dropForgotten, forgetEverythingNow } from '../src/brain/memoryTurn';
import { reopenAsk, setKnowledge, setLoyalty } from '../src/brain/knowledge';
import { signUp } from './support/signUp';
import type { Deps, NewAnalyticsEvent, OweRecord, PriceEvidence, Store, UserState } from '../src/types';
import type { SearchedPriceObservation } from '../src/prices/book';

afterEach(() => vi.unstubAllEnvs());

const KEY = { STORE_KEY: '8f1c2d3e4a5b60718293a4b5c6d7e8f9a0b1c2d3e4f5061728394a5b6c7d8e9f' };
const NOW = new Date('2026-11-15T12:00:00.000Z');
const daysAgo = (n: number): string => new Date(NOW.getTime() - n * 86_400_000).toISOString().slice(0, 10);

async function world(flags: Record<string, string> = {}) {
  for (const [k, v] of Object.entries(flags)) vi.stubEnv(k, v);
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam Taylor', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  st.flags.onboardingQuestionsAsked = 3;
  st.profile.trialEndsAt = '2027-06-01T12:00:00.000Z';
  clock.set(londonAt('2026-11-11', '12:00').toISOString());
  store.put(st);
  const s = () => store.require(userId);
  const say = async (text: string) => (await handleInbound(deps, { userId, text, channel: 'simulator' })).map((m) => m.text).join('\n');
  return { store, clock, deps, userId, s, say };
}

const owe = (id: string, name: string, status: OweRecord['status']): OweRecord => ({
  id, name, amountMinor: 2000, currency: 'GBP', createdDay: '2026-11-09', createdAt: '2026-11-09T10:00:00.000Z', status,
  ...(status !== 'open' ? { closedAt: '2026-11-10T10:00:00.000Z' } : {}),
});

// ---------------------------------------------------------------------------
// 1. "forget" deletes, it does not hide
// ---------------------------------------------------------------------------

describe('1. forget deletes what it names', () => {
  it('a forgotten plan or fact is gone from the record, not kept marked forgotten', () => {
    const memories: MemoryItem[] = [
      { id: 'm1', kind: 'event', key: 'event:2026-11-13:night out', label: 'Night out', day: '2026-11-13', at: '2026-11-09T10:00:00.000Z', status: 'active' },
      { id: 'm2', kind: 'fact', key: 'fact:student', label: 'Student', at: '2026-11-09T10:00:00.000Z', status: 'active' },
    ];
    expect(forgetRequest(memories, 'forget the night out', NOW)).toBe(1);
    expect(memories.map((m) => m.id)).toEqual(['m2']);
    expect(forgetRequest(memories, 'forget everything', NOW)).toBe(1);
    expect(memories).toEqual([]);
  });

  it('"forget everything" also deletes called-off plans and items an older build left marked forgotten', () => {
    const memories: MemoryItem[] = [
      { id: 'a', kind: 'fact', key: 'fact:student', label: 'Student', at: '2026-11-09T10:00:00.000Z', status: 'active' },
      { id: 'c', kind: 'event', key: 'event:x', label: 'Party', day: '2026-11-13', at: '2026-11-09T10:00:00.000Z', status: 'cancelled' },
      { id: 'f', kind: 'fact', key: 'fact:car', label: 'Has a car', at: '2026-11-09T10:00:00.000Z', status: 'forgotten' },
    ];
    expect(forgetRequest(memories, 'forget everything', NOW)).toBe(1);
    expect(memories).toEqual([]);
  });

  it('"forget my Clubcard" deletes the knowledge item (knowledge on)', async () => {
    const w = await world({ BASKETS_ENABLED: '1' });
    await w.say("I've got a Clubcard");
    expect((w.s().knowledge ?? []).some((k) => k.kind === 'loyalty')).toBe(true);
    expect(await w.say('forget my Clubcard')).toBe('Done, forgotten.');
    expect((w.s().knowledge ?? []).filter((k) => k.kind === 'loyalty')).toEqual([]);
  });

  it('dropForgotten keeps only the instruction markers: a lifted stop, and a forgotten usual basket with its items wiped', () => {
    const s = { knowledge: [] } as unknown as UserState;
    setLoyalty(s, 'clubcard', 'has', 'said', NOW);
    setKnowledge(s, { kind: 'usual_basket', key: 'TESCO', value: 'milk, bread', source: 'said' }, NOW);
    reopenAsk(s, 'ALDI', NOW);
    for (const k of s.knowledge!) if (k.kind !== 'no_ask') k.status = 'forgotten';
    dropForgotten(s);
    expect(s.knowledge!.map((k) => [k.kind, k.key, k.value, k.status])).toEqual([
      ['usual_basket', 'TESCO', '', 'forgotten'],
      ['no_ask', 'ALDI', '', 'forgotten'],
    ]);
  });

  it('the yes to "forget everything" deletes closed owe notes (open ones stay) and empties their undo copies', () => {
    const s = { profile: {}, memories: [], knowledge: [], owes: [owe('o1', 'Jay', 'paid'), owe('o2', 'Priya', 'cancelled'), owe('o3', 'Sam', 'open')] } as unknown as UserState;
    s.undo = [{ at: '2026-11-10T10:00:00.000Z', change: { kind: 'owe', oweId: 'o2', name: 'Priya', what: 'cancel', before: owe('o2', 'Priya', 'open') } }];
    forgetEverythingNow(s, NOW);
    expect(s.owes!.map((r) => r.id)).toEqual(['o3']);
    expect(JSON.stringify(s)).not.toMatch(/Jay|Priya/);
    expect(s.undo![0]).toMatchObject({ undone: true, change: { kind: 'owe', name: '', before: null } });
  });

  it('end to end (OWE_ENABLED=1, BASKETS_ENABLED=1): a paid note is gone after "forget everything" and yes', async () => {
    const w = await world({ OWE_ENABLED: '1', BASKETS_ENABLED: '1' });
    await w.say('I owe Jay £20');
    await w.say('no rush');
    await w.say('paid Jay');
    expect(w.s().owes?.map((r) => r.status)).toEqual(['paid']);
    await w.say("I'm at uni");
    await w.say('forget everything');
    await w.say('yes');
    expect(w.s().owes ?? []).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// 2 and 4. Searched price rows and usage events
// ---------------------------------------------------------------------------

const TITLE = 'Tesco British Semi Skimmed Milk 2.272L, 4 Pints';
const searched = (day: string): PriceEvidence => ({
  amountMinor: 250, currency: 'GBP', source: 'search', seenDay: day, shop: 'Tesco', url: 'https://www.tesco.com/groceries/en-GB/products/254656543',
});
const obs = (day: string, itemKey: string): SearchedPriceObservation => ({ country: 'GB', shopKey: 'TESCO', itemKey, evidence: searched(day), today: day, title: `${TITLE} ${itemKey}` });
const event = (at: string): NewAnalyticsEvent => ({ name: 'inbound_message', at, userId: 'u1', country: 'GB', channel: 'whatsapp', props: {} });

function fill(store: Store): void {
  expect(store.prices.addSearched(obs(daysAgo(PRICE_ROW_DAYS + 1), 'semi skimmed milk'))).toEqual({ ok: true });
  expect(store.prices.addSearched(obs(daysAgo(PRICE_ROW_DAYS), 'whole milk'))).toEqual({ ok: true });
  store.recordEvent(event('2025-10-14T12:00:00.000Z')); // 13 months and a day before NOW
  store.recordEvent(event('2025-10-16T12:00:00.000Z')); // inside 13 months
}

describe('2 and 4. searched price rows older than PRICE_ROW_DAYS and usage events older than USAGE_EVENT_MONTHS go', () => {
  it('the constants are the brief\'s defaults', () => {
    expect([PRICE_ROW_DAYS, BACKUP_KEEP_DAYS, USAGE_EVENT_MONTHS, OWE_NAMES_TO_MODEL]).toEqual([30, 30, 13, false]);
  });

  it('the event cut-off is 13 calendar months back (the 31st clamps)', () => {
    expect(usageEventCutoff(NOW)).toBe('2025-10-15T12:00:00.000Z');
    expect(usageEventCutoff(new Date('2027-03-31T00:00:00.000Z'))).toBe('2026-02-28T00:00:00.000Z');
  });

  it('JSON store: pruneOldData removes only the old rows and events', () => {
    const store = createStore();
    fill(store);
    expect(pruneOldData(store, NOW)).toEqual({ searchedPrices: 1, finds: 0, events: 1 });
    expect(store.prices.searchedSize()).toBe(1);
    expect(store.listEvents().map((e) => e.at)).toEqual(['2025-10-16T12:00:00.000Z']);
  });

  it('JSON store: an unreadable time deletes nothing', () => {
    const store = createStore();
    fill(store);
    expect(pruneOldData(store, new Date('nope'))).toEqual({ searchedPrices: 0, finds: 0, events: 0 });
    expect(store.prices.searchedSize()).toBe(2);
  });

  describe('SQLite store', () => {
    let dir: string;
    const open: SqliteStore[] = [];
    beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'stash-retention-')); });
    afterEach(() => { for (const s of open.splice(0)) { try { s.close(); } catch { /* closed */ } } rmSync(dir, { recursive: true, force: true }); });
    const sqlite = (o: Parameters<typeof createSqliteStore>[0] = {}): SqliteStore => {
      const s = createSqliteStore({ file: join(dir, 'stash.sqlite'), env: KEY, autoPrune: false, ...o });
      open.push(s);
      return s;
    };

    it('pruneOld removes the old searched rows and events, in the database', () => {
      const s = sqlite();
      fill(s);
      expect(pruneOldData(s, NOW)).toEqual({ searchedPrices: 1, finds: 0, events: 1 });
      expect(s.prices.searchedSize()).toBe(1);
      expect(s.listEvents()).toHaveLength(1);
    });

    it('prunes by itself when it opens, and again after a save once PRUNE_EVERY_MS has passed', () => {
      const first = sqlite();
      fill(first);
      first.close();
      let wall = NOW;
      const s = sqlite({ autoPrune: true, wallClock: () => wall });
      expect(s.prices.searchedSize()).toBe(1);
      expect(s.listEvents()).toHaveLength(1);
      // The remaining row turns 31 days old tomorrow; a save before PRUNE_EVERY_MS keeps it, a save after removes it.
      wall = new Date(NOW.getTime() + PRUNE_EVERY_MS - 1000);
      s.setMeta({});
      expect(s.prices.searchedSize()).toBe(1);
      wall = new Date(NOW.getTime() + PRUNE_EVERY_MS + 1000);
      const state = { profile: { userId: 'u1', phone: '+447700900123', name: 'Sam', personaId: 'sam', tz: 'Europe/London' } } as unknown as UserState;
      s.put(state);
      expect(s.prices.searchedSize()).toBe(0);
    });

    it('never prunes early when the virtual clock is behind the wall clock (the earlier of the two counts)', () => {
      expect(retentionNow({ clockIso: '2026-01-01T00:00:00.000Z' }, NOW)?.toISOString()).toBe('2026-01-01T00:00:00.000Z');
      expect(retentionNow({ clockIso: '2027-01-01T00:00:00.000Z' }, NOW)?.toISOString()).toBe(NOW.toISOString());
      const first = sqlite();
      fill(first);
      first.setMeta({ clockIso: daysAgo(40) + 'T12:00:00.000Z' });
      first.close();
      const s = sqlite({ autoPrune: true, wallClock: () => NOW });
      expect(s.prices.searchedSize()).toBe(2);
    });
  });
});

// ---------------------------------------------------------------------------
// 3. Backups
// ---------------------------------------------------------------------------

describe('3. backups older than BACKUP_KEEP_DAYS are removed', () => {
  let dir: string;
  beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'stash-backups-')); });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('only old Stash backups go; a new backup, the kept paths and any other file stay', () => {
    const live = join(dir, 'live', 'stash.sqlite');
    const s = createSqliteStore({ file: live, env: KEY, autoPrune: false });
    s.close();
    const old = join(dir, 'b', 'old.sqlite');
    const recent = join(dir, 'b', 'recent.sqlite');
    const keptOld = join(dir, 'b', 'kept.sqlite');
    const notes = join(dir, 'b', 'notes.txt');
    mkdirSync(join(dir, 'b'));
    for (const f of [old, recent, keptOld]) backupDatabase(live, f);
    writeFileSync(notes, 'not a backup');
    const longAgo = new Date(NOW.getTime() - (BACKUP_KEEP_DAYS + 1) * 86_400_000);
    for (const f of [old, keptOld, notes]) utimesSync(f, longAgo, longAgo);
    const recentTime = new Date(NOW.getTime() - (BACKUP_KEEP_DAYS - 1) * 86_400_000);
    utimesSync(recent, recentTime, recentTime);
    expect(pruneOldBackups(join(dir, 'b'), NOW, [keptOld])).toEqual(['old.sqlite']);
    expect([old, recent, keptOld, notes].map((f) => existsSync(f))).toEqual([false, true, true, true]);
  });

  it('an old file that only looks like a database, or a live database (a lock beside it), is never deleted', () => {
    const fake = join(dir, 'fake.sqlite');
    writeFileSync(fake, 'SQLite format 3\u0000 but not really');
    const live = join(dir, 'stash.sqlite');
    const s = createSqliteStore({ file: live, env: KEY, autoPrune: false });
    const longAgo = new Date(NOW.getTime() - 400 * 86_400_000);
    utimesSync(fake, longAgo, longAgo);
    utimesSync(live, longAgo, longAgo);
    expect(pruneOldBackups(dir, NOW)).toEqual([]);
    s.close();
    expect(existsSync(fake) && existsSync(live)).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 5. Owe names never reach a model
// ---------------------------------------------------------------------------

describe('5. the name on an owe note is kept out of model context', () => {
  it('the recent chat and the message itself go with "someone" for Jay, open or closed', async () => {
    const w = await world({ OWE_ENABLED: '1' });
    await w.say('I owe Jay £20 for dinner');
    await w.say('no rush');
    const st = w.s();
    expect(st.owes?.[0].name).toBe('Jay');
    expect(namesToRedact(st)).toContainEqual(['JAY', 'someone']);
    recordInbound(w.store, w.clock, w.userId, 'should I pay jay back this week?', 'simulator');
    const ctx = buildChatContext(w.s(), refresh(w.s(), w.clock.now()));
    const prompt = buildReplySystemPrompt(ctx);
    expect(prompt).toContain('owe');
    expect(prompt).not.toMatch(/\bjay\b/i);
    expect(userTextForModel('should I pay jay back this week?', ctx)).toBe('should I pay someone back this week?');
    // Closed notes too: the old chat still names the friend.
    st.owes![0].status = 'paid';
    expect(namesToRedact(st)).toContainEqual(['JAY', 'someone']);
  });
});
