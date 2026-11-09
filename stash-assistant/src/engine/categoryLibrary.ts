// The category library: bank wording -> category, learned once and reused.
//
// Banks word the same shop many ways, and Mono (Nigeria) sends no categories at
// all. The first time Stash sees a description it can't place with its own rules,
// it asks the AI once and keeps the answer here, keyed by the cleaned wording
// (normaliseKey), so the next user with the same shop gets it from the library
// with no AI call. A user's own answer ("that's food") replaces the AI's guess.
//
// Privacy: only merchant-like wording is kept. Anything the AI says is a person
// or an own-account transfer is never stored (it is someone's name), and those
// stay for the clarifying questions instead.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Category, CategoriseItem, CountryCode, DescriptionKind, IsoTime, LlmClient, Txn } from '../types';
import { categorise } from './categorise';
import { normaliseKey } from './normalise';

export interface LibraryEntry {
  category: Category;
  kind: DescriptionKind;
  source: 'ai' | 'user';
  confidence: number;
  /** How many times a lookup used it. */
  hits: number;
  /** A raw description it was learned from (merchant wording only). */
  example: string;
  country?: CountryCode;
  updatedAt: IsoTime;
}

export interface CategoryLibrary {
  get(key: string): LibraryEntry | undefined;
  /** Saves an entry. An AI result never overwrites a user's answer. */
  set(key: string, entry: Omit<LibraryEntry, 'hits'> & { hits?: number }): void;
  /** Counts a use (in memory; saved with the next write). */
  touch(key: string): void;
  size(): number;
  entries(): [string, LibraryEntry][];
}

export const CATEGORIES: Category[] = [
  'Food', 'Transport', 'Housing', 'Bills', 'Shopping', 'Entertainment', 'Health', 'Subscriptions', 'Savings', 'Other',
];

/** AI answers below this are not trusted: the item stays uncategorised and becomes a question. */
export const MIN_AI_CONFIDENCE = 0.6;
/** The rules' confidence at or above which the library and AI are not consulted: an answer rule (1) or the merchant table (0.95). Keyword guesses (0.7) still go to the library. */
const RULES_GOOD_ENOUGH = 0.9;
/** Descriptions sent per AI call. */
const BATCH = 40;

/** A library kept in a JSON file (null file = memory only, for tests). */
export function createCategoryLibrary(o: { file?: string | null } = {}): CategoryLibrary {
  const file = o.file ?? null;
  const map = new Map<string, LibraryEntry>();
  if (file && existsSync(file)) {
    try {
      const parsed = JSON.parse(readFileSync(file, 'utf8')) as { entries?: Record<string, LibraryEntry> };
      for (const [k, v] of Object.entries(parsed.entries ?? {})) map.set(k, v);
    } catch {
      try { renameSync(file, `${file}.corrupt`); } catch { /* best effort */ }
    }
  }
  const persist = () => {
    if (!file) return;
    mkdirSync(dirname(file), { recursive: true });
    const tmp = `${file}.tmp`;
    writeFileSync(tmp, JSON.stringify({ version: 1, entries: Object.fromEntries(map) }, null, 1));
    renameSync(tmp, file);
  };
  return {
    get: (key) => map.get(key),
    set(key, entry) {
      if (!key) return;
      const prior = map.get(key);
      if (prior?.source === 'user' && entry.source === 'ai') return;
      map.set(key, { ...entry, hits: entry.hits ?? prior?.hits ?? 0 });
      persist();
    },
    touch(key) {
      const e = map.get(key);
      if (e) e.hits += 1;
    },
    size: () => map.size,
    entries: () => [...map.entries()],
  };
}

/** Kinds that are someone's name or their own money moving: never kept in the shared library. */
function isPrivate(kind: DescriptionKind): boolean {
  return kind === 'person' || kind === 'own_transfer';
}

export interface LibraryStats { fromRules: number; fromLibrary: number; fromAi: number; unresolved: number; aiCalls: number }

/**
 * Sets `.category` on spending the rules can't place confidently: from the library
 * when it knows the wording, otherwise from one batched AI call whose confident,
 * non-personal answers are saved for next time. Money in, own transfers, cash and
 * anything still unknown are left alone (the engine and its questions handle them).
 */
export async function categoriseWithLibrary(
  txns: Txn[],
  o: { library: CategoryLibrary; llm: LlmClient | null; country: CountryCode; now: Date },
): Promise<{ txns: Txn[]; stats: LibraryStats }> {
  const stats: LibraryStats = { fromRules: 0, fromLibrary: 0, fromAi: 0, unresolved: 0, aiCalls: 0 };
  const needs = new Map<string, { example: string }>();
  const keyOf = new Map<string, string>();

  for (const t of txns) {
    if (t.category || t.amount >= 0 || t.type === 'transfer_own' || t.type === 'atm' || t.type === 'cash_manual') continue;
    if (categorise(t).confidence >= RULES_GOOD_ENOUGH) { stats.fromRules += 1; continue; }
    const key = normaliseKey(t);
    if (!key) continue;
    keyOf.set(t.id, key);
    if (!o.library.get(key) && !needs.has(key)) needs.set(key, { example: t.description });
  }

  // Ask the AI about wording the library hasn't seen, in batches.
  const learned = new Map<string, Category>();
  if (o.llm?.categorise && needs.size > 0) {
    const items: CategoriseItem[] = [...needs.entries()].map(([key, v]) => ({ key, example: v.example, direction: 'out', country: o.country }));
    for (let i = 0; i < items.length; i += BATCH) {
      const batch = items.slice(i, i + BATCH);
      stats.aiCalls += 1;
      const results = await o.llm.categorise(batch).catch(() => null);
      if (!results) continue;
      const asked = new Set(batch.map((b) => b.key));
      for (const r of results) {
        if (!asked.has(r.key) || !CATEGORIES.includes(r.category)) continue;
        if (r.confidence < MIN_AI_CONFIDENCE || isPrivate(r.kind)) continue;
        learned.set(r.key, r.category);
        o.library.set(r.key, {
          category: r.category, kind: r.kind, source: 'ai', confidence: r.confidence,
          example: needs.get(r.key)?.example ?? r.key, country: o.country, updatedAt: o.now.toISOString(),
        });
      }
    }
  }

  const out = txns.map((t) => {
    const key = keyOf.get(t.id);
    if (!key) return t;
    const entry = o.library.get(key);
    if (entry && !isPrivate(entry.kind)) {
      if (learned.has(key)) stats.fromAi += 1;
      else { stats.fromLibrary += 1; o.library.touch(key); }
      return { ...t, category: entry.category, categoryFrom: 'library' as const };
    }
    stats.unresolved += 1;
    return t;
  });
  return { txns: out, stats };
}

/** A user's category answer ("that's food") goes into the library for everyone, over any AI guess. */
export function learnFromUser(library: CategoryLibrary, key: string, category: Category, now: Date, example = key): void {
  if (!key || !CATEGORIES.includes(category)) return;
  library.set(key, { category, kind: 'merchant', source: 'user', confidence: 1, example, updatedAt: now.toISOString() });
}
