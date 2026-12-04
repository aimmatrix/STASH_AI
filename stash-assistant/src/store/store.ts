// JSON-file store with an in-memory cache. One file (data/state.json) holds
// every user plus store meta (the virtual clock). Writes are synchronous and
// atomic (tmp file + rename): this is a single-process prototype.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { createHmac, randomBytes } from 'node:crypto';
import { dirname } from 'node:path';
import { analyticsKeyFrom, onceKey, pseudonym } from '../analytics';
import { syncTimeZone } from '../bank/countries';
import { createPriceBook, memoryPriceBackend } from '../prices/book';
import { memoryFindMemory, type FindMemory } from './finds';
import { retentionCutoffs, type PruneResult } from './retention';
import type { AnalyticsEvent, NewAnalyticsEvent, Profile, Store, StoreEvent, StoreMeta, Txn, UserState } from '../types';

interface FileShape { version: 1; meta: StoreMeta; users: Record<string, UserState> }

export interface StoreOptions {
  /** Path to the JSON file. null or undefined keeps everything in memory (tests). */
  file?: string | null;
  /** Called with a plain sentence when something unexpected happens (e.g. a corrupt file was set aside). */
  onWarn?: (message: string) => void;
  /** The key for analytics user pseudonyms. Default: ANALYTICS_KEY from the environment, else a random key for this store's life. */
  analyticsKey?: Buffer;
}

/**
 * Task 16.2: the JSON store also keeps finds answered from memory (in memory only, never in its file). Run 9 task 24.1: it can prune
 * like the SQLite store (store/retention.ts), but never does so by itself (the demo's out/ stays the same).
 */
export type JsonStore = Store & { finds: FindMemory; pruneOld(now: Date): PruneResult };

export function createStore(opts: StoreOptions = {}): JsonStore {
  const file = opts.file ?? null;
  let meta: StoreMeta = {};
  const users = new Map<string, UserState>();
  const listeners = new Set<(e: StoreEvent) => void>();
  // Analytics events (src/analytics.ts). The JSON store is for tests and the demo, so they live in memory only (the server's SQLite
  // store keeps them in its database); a random key means a pseudonym can be followed within this store and nowhere else.
  const eventKey = opts.analyticsKey ?? analyticsKeyFrom(process.env.ANALYTICS_KEY) ?? randomBytes(32);
  const events: AnalyticsEvent[] = [];
  const onceSeen = new Set<string>();
  // The shared price book (task 9.2): the same rules as the SQLite store, in memory only (never in the JSON file). Contributors are
  // keyed with a random key for this store's life, so a hash means nothing outside it.
  const priceKey = randomBytes(32);
  const prices = createPriceBook(memoryPriceBackend(), (userId, country, shopKey, itemKey) =>
    createHmac('sha256', priceKey).update(JSON.stringify(['price', userId, country, shopKey, itemKey])).digest('hex'));
  // Finds answered from memory (task 16.2): nothing about a person, in memory only, read and written only while sharing is on.
  const finds = memoryFindMemory();

  if (file && existsSync(file)) {
    try {
      const parsed = JSON.parse(readFileSync(file, 'utf8')) as FileShape;
      meta = parsed.meta ?? {};
      for (const [id, u] of Object.entries(parsed.users ?? {})) {
        // Older records all say Europe/London: re-derive the zone (Nigerian users become Africa/Lagos).
        if (u?.profile) syncTimeZone(u.profile);
        users.set(id, u);
      }
    } catch {
      // A half-written or hand-edited file must not stop the server booting:
      // keep it beside the original for inspection and start empty.
      meta = {};
      users.clear();
      const aside = `${file}.corrupt`;
      try { renameSync(file, aside); } catch { /* best effort */ }
      opts.onWarn?.(`The saved state could not be read, so it was moved to ${aside} and Stash started empty.`);
    }
  }

  function persist() {
    if (!file) return;
    mkdirSync(dirname(file), { recursive: true });
    const body: FileShape = { version: 1, meta, users: Object.fromEntries(users) };
    const tmp = `${file}.tmp`;
    writeFileSync(tmp, JSON.stringify(body));
    renameSync(tmp, file);
  }

  function emit(e: StoreEvent) {
    for (const cb of listeners) {
      try { cb(e); } catch { /* a bad listener never breaks a write */ }
    }
  }

  return {
    get: (id) => users.get(id),
    require(id) {
      const u = users.get(id);
      if (!u) throw new Error(`Unknown user ${id}`);
      return u;
    },
    put(state) {
      users.set(state.profile.userId, state);
      persist();
      emit({ type: 'state', userId: state.profile.userId });
    },
    list: () => [...users.values()],
    findByPhone(phone) {
      const want = normalisePhone(phone);
      return [...users.values()].find((u) => normalisePhone(u.profile.phone) === want);
    },
    remove(id) {
      users.delete(id);
      persist();
      emit({ type: 'reset', userId: id });
    },
    clear() {
      users.clear();
      persist();
      emit({ type: 'reset' });
    },
    getMeta: () => ({ ...meta }),
    setMeta(patch) {
      meta = { ...meta, ...patch };
      persist();
    },
    emit,
    onChange(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    recordEvent(e: NewAnalyticsEvent) {
      if (e.once !== undefined) {
        const k = onceKey(eventKey, e.name, e.userId, e.once);
        if (onceSeen.has(k)) return false;
        onceSeen.add(k);
      }
      events.push({ name: e.name, at: e.at, user: pseudonym(eventKey, e.userId), country: e.country, channel: e.channel, props: { ...e.props } });
      return true;
    },
    listEvents: () => events.map((e) => ({ ...e, props: { ...e.props } })),
    userKey: (userId: string) => pseudonym(eventKey, userId),
    prices,
    finds,
    ping: () => true,
    pruneOld(now) {
      if (!Number.isFinite(now.getTime())) return { searchedPrices: 0, finds: 0, events: 0 };
      const cut = retentionCutoffs(now);
      const before = events.length;
      for (let i = events.length - 1; i >= 0; i -= 1) if (events[i].at < cut.eventsBefore) events.splice(i, 1);
      return { searchedPrices: prices.pruneSearched(cut.today), finds: finds.pruneBefore?.(cut.findsBefore) ?? 0, events: before - events.length };
    },
  };
}

/**
 * Hardening B10 (DAT-10): country codes whose numbers are written at home with a leading 0 that is dropped after the code ("+44 (0)7700
 * 900123" is "+447700900123"). Only these: in some countries (Italy) the 0 is part of the number and stays.
 */
const TRUNK_ZERO_DIALS = ['44', '234'];

/** '+4407700900123' -> '+447700900123' (and '+23408031234567' -> '+2348031234567'); anything else as it was. */
export function dropTrunkZero(e164: string): string {
  for (const dial of TRUNK_ZERO_DIALS) {
    if (e164.startsWith(`+${dial}0`)) return `+${dial}${e164.slice(dial.length + 2)}`;
  }
  return e164;
}

/** '+44 7700 900123' / 'whatsapp:+447700900123' / '+44 (0)7700 900123' -> '+447700900123'. */
export function normalisePhone(phone: string): string {
  const s = phone.replace(/^whatsapp:/i, '').replace(/[\s()-]/g, '');
  if (s.startsWith('00')) return dropTrunkZero(`+${s.slice(2)}`);
  if (s.startsWith('07') && s.length === 11) return `+44${s.slice(1)}`;
  return dropTrunkZero(s);
}

/** 'Sam@Example.com ' -> 'sam@example.com'; null when it isn't an email address. */
export function normaliseEmail(raw: string | undefined | null): string | null {
  const e = String(raw ?? '').trim().toLowerCase();
  if (e.length < 6 || e.length > 254) return null;
  return /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)*\.[a-z]{2,}$/.test(e) ? e : null;
}

/** A fresh user record with default flags. */
export function newUserState(profile: Profile, txns: Txn[]): UserState {
  syncTimeZone(profile);
  return {
    profile,
    txns,
    rules: [],
    questions: [],
    goals: [],
    outbox: [],
    inbox: [],
    flags: { sendToWhatsApp: false, onboardingQuestionsAsked: 0, headsUpSent: [], streak: 0 },
    guardLog: [],
  };
}
