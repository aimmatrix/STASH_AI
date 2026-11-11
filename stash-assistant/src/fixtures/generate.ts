// Deterministic transaction generator for the synthetic personas (PLAN.md section 1.1).
// Pure: no I/O, no Date.now(), no Math.random. Every day is built from a PRNG seeded by
// (persona.seed, date, salt), so history(a) and history(b) agree on every day both cover.
//
// ANCHORING. A few story beats are defined relative to the history's endDay (Jay's Klarna
// plan, K AHMED, the ASOS refund; Alex's AA, Currys and Disney+ stopping point; the point at
// which Sam's Netflix price rises). They depend on the `anchor` argument of generateDay().
// history(endDay) passes anchor = endDay. Calling generateDay(persona, day) with no anchor uses
// anchor = day + 1 ("day is the latest day of history"): one-off beats then emit nothing, and
// recurring items use their latest terms. To continue a persona past history(endDay) (the
// scenario clock moving on), call generateDay(persona, day, endDay) with the SAME endDay so the
// Klarna plan still has its last two payments after endDay.
// Anchored txns get the highest ids of their day, so every other txn keeps the same id and
// amount whichever endDay is used; ANCHORED_DESCRIPTIONS lists the only descriptions allowed
// to differ between two histories.
import type { Category, IsoDay, Pence, Persona, PersonaId, Txn, TxnType } from '../types';
import { addDays, diffDays, daysInMonth, weekdayOf } from '../clock';

// ---------------------------------------------------------------------------
// PRNG
// ---------------------------------------------------------------------------

/** FNV-1a then a murmur-style finaliser: a well-mixed 32-bit hash of a string. */
export function hash32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

export type Rng = () => number;

/** mulberry32: a small seeded PRNG returning floats in [0, 1). */
export function mulberry32(seed: number): Rng {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A PRNG for (seed, key), e.g. rngFor(1101, '2026-11-09|everyday'). */
export function rngFor(seed: number, key: string): Rng {
  return mulberry32(hash32(`${seed}|${key}`));
}

/** Integer in [min, max] inclusive. */
export function randInt(rng: Rng, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

const ALNUM = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
export function alnum(rng: Rng, n: number): string {
  let s = '';
  for (let i = 0; i < n; i++) s += ALNUM[Math.floor(rng() * ALNUM.length)];
  return s;
}
export function digits(rng: Rng, n: number): string {
  let s = '';
  for (let i = 0; i < n; i++) s += String(Math.floor(rng() * 10));
  return s;
}

// ---------------------------------------------------------------------------
// Calendar helpers (all on IsoDay strings; build on ../clock)
// ---------------------------------------------------------------------------

export function ymd(day: IsoDay): { y: number; m: number; d: number } {
  return { y: Number(day.slice(0, 4)), m: Number(day.slice(5, 7)), d: Number(day.slice(8, 10)) };
}
export function monthIndex(day: IsoDay): number {
  const { y, m } = ymd(day);
  return y * 12 + (m - 1);
}
/** True on the given day of the month (clamped to the month's length). */
export function onDayOfMonth(day: IsoDay, dom: number): boolean {
  const { y, m, d } = ymd(day);
  return d === Math.min(dom, daysInMonth(y, m));
}
/** True when the day is the given calendar month and day, e.g. mdIs(day, 9, 23). */
export function mdIs(day: IsoDay, month: number, dom: number): boolean {
  const p = ymd(day);
  return p.m === month && p.d === dom;
}
/** weekday: 1 = Monday ... 7 = Sunday. */
export function onWeekday(day: IsoDay, weekday: number): boolean {
  return weekdayOf(day) === weekday;
}
/** True every n days counted from anchorDay (before or after it). */
export function everyNDays(day: IsoDay, anchorDay: IsoDay, n: number): boolean {
  const diff = diffDays(anchorDay, day);
  return ((diff % n) + n) % n === 0;
}
/** Latest `dom`-th of a month on or before limit (dom must be <= 28). */
export function latestMonthlyOnOrBefore(dom: number, limit: IsoDay): IsoDay {
  const { y, m, d } = ymd(limit);
  if (d >= dom) return `${y}-${String(m).padStart(2, '0')}-${String(dom).padStart(2, '0')}`;
  const py = m === 1 ? y - 1 : y;
  const pm = m === 1 ? 12 : m - 1;
  return `${py}-${String(pm).padStart(2, '0')}-${String(dom).padStart(2, '0')}`;
}

// ---------------------------------------------------------------------------
// Model
// ---------------------------------------------------------------------------

/** A txn before it gets its id and date. */
export interface Draft {
  amount: Pence;
  description: string;
  type: TxnType;
  counterparty?: string;
}

export interface DayCtx {
  personaId: PersonaId;
  seed: number;
  day: IsoDay;
  /** The history's endDay (see the header). */
  anchor: IsoDay;
  y: number;
  m: number;
  d: number;
  /** 1 = Monday ... 7 = Sunday. */
  dow: number;
  /** A PRNG for this persona + day + salt. */
  rng(salt: string): Rng;
}

export interface EverydayItem {
  description: (rng: Rng) => string;
  /** Relative share of this category's txns. */
  weight: number;
  min: Pence;
  max: Pence;
  /** Round amounts to a multiple of this many pence (default 1; cash uses 1000). */
  roundTo?: number;
  type?: TxnType;
}

export interface EverydayCategory {
  category: Category;
  /** Target average spend per week, in pence. The txn rate is derived from it. */
  weekly: Pence;
  items: EverydayItem[];
}

export interface PersonaSpec {
  /** Scheduled txns that do not depend on endDay (ids first). Netflix-style price steps may read ctx.anchor. */
  recurring(ctx: DayCtx): Draft[];
  /** Story beats defined relative to ctx.anchor (ids last). */
  anchored(ctx: DayCtx): Draft[];
  categories: EverydayCategory[];
  /** The only descriptions whose txns may differ between history(a) and history(b). */
  anchoredDescriptions: string[];
}

// ---------------------------------------------------------------------------
// Everyday spending
// ---------------------------------------------------------------------------

/** Descriptions for everyday spends: the exact set the categoriser recognises. */
export const lit = (s: string) => (): string => s;
export const eats = () => (rng: Rng): string => `UBER *EATS ${alnum(rng, 4)}`;
export const uberTrip = () => (rng: Rng): string => `UBER *TRIP ${alnum(rng, 4)}`;
export const shell = () => (rng: Rng): string => `SHELL ${digits(rng, 4)}`;
export const amazon = () => (rng: Rng): string => `AMAZON.CO.UK*${alnum(rng, 3)}`;

export const EVERYDAY_DESCRIPTION_PATTERNS: RegExp[] = [
  /^TESCO STORES 3317$/, /^SAINSBURYS S\/MKTS$/, /^LIDL GB LONDON$/, /^PRET A MANGER$/, /^GREGGS PLC$/,
  /^COSTA COFFEE$/, /^NANDOS$/, /^MCDONALDS$/, /^UBER \*EATS [A-Z0-9]{4}$/,
  /^TFL TRAVEL CH$/, /^TRAINLINE\.COM$/, /^SHELL \d{4}$/, /^UBER \*TRIP [A-Z0-9]{4}$/,
  /^AMAZON\.CO\.UK\*[A-Z0-9]{3}$/, /^PRIMARK$/, /^ARGOS$/, /^ASOS\.COM$/,
  /^ODEON CINEMAS$/, /^STEAM GAMES$/, /^WETHERSPOON$/,
  /^BOOTS$/, /^SUPERDRUG$/, /^CASH WITHDRAWAL$/,
];

export function isEverydayDescription(description: string): boolean {
  return EVERYDAY_DESCRIPTION_PATTERNS.some((re) => re.test(description));
}

/** Mon..Sun: weekends busier. */
const DAY_FACTOR = [0.8, 0.8, 0.9, 1.0, 1.2, 1.5, 1.3];
const DAY_FACTOR_SUM = DAY_FACTOR.reduce((a, b) => a + b, 0);
export const MAX_EVERYDAY_PER_DAY = 4;

function meanAmount(cat: EverydayCategory): number {
  const total = cat.items.reduce((s, i) => s + i.weight, 0);
  return cat.items.reduce((s, i) => s + (i.weight / total) * ((i.min + i.max) / 2), 0);
}

function pickItem(cat: EverydayCategory, rng: Rng): EverydayItem {
  const total = cat.items.reduce((s, i) => s + i.weight, 0);
  let r = rng() * total;
  for (const item of cat.items) {
    r -= item.weight;
    if (r < 0) return item;
  }
  return cat.items[cat.items.length - 1];
}

function everydayDrafts(categories: EverydayCategory[], ctx: DayCtx): Draft[] {
  const rng = ctx.rng('everyday');
  const share = DAY_FACTOR[ctx.dow - 1] / DAY_FACTOR_SUM;
  let out: Draft[] = [];
  for (const cat of categories) {
    const rate = (cat.weekly / meanAmount(cat)) * share; // expected txns today
    let n = Math.floor(rate);
    if (rng() < rate - n) n++;
    for (let k = 0; k < n; k++) {
      const item = pickItem(cat, rng);
      const step = item.roundTo ?? 1;
      const raw = randInt(rng, item.min, item.max);
      const amount = Math.max(step, Math.round(raw / step) * step);
      out.push({ amount: -amount, description: item.description(rng), type: item.type ?? 'card' });
    }
  }
  if (out.length > MAX_EVERYDAY_PER_DAY) {
    // Fisher-Yates with the day's PRNG, then keep four.
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    out = out.slice(0, MAX_EVERYDAY_PER_DAY);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Registry + generateDay
// ---------------------------------------------------------------------------

const SPECS = new Map<PersonaId, PersonaSpec>();

/** Build a Persona from its public fields and a spec; registers the spec for generateDay(). */
export function definePersona(base: Omit<Persona, 'history'>, spec: PersonaSpec): Persona {
  SPECS.set(base.id, spec);
  const persona: Persona = {
    ...base,
    history(endDay: IsoDay): Txn[] {
      const out: Txn[] = [];
      for (let i = 365; i >= 1; i--) out.push(...generateDay(persona, addDays(endDay, -i), endDay));
      return out;
    },
  };
  return persona;
}

/** Descriptions allowed to differ between two histories (see the header). */
export function getAnchoredDescriptions(id: PersonaId): string[] {
  return SPECS.get(id)?.anchoredDescriptions ?? [];
}

/**
 * All txns (recurring + everyday + anchored) for one day, ids `${personaId}-${date}-${n}`.
 * `anchor` is the history endDay (see the header); defaults to day + 1.
 */
export function generateDay(persona: Persona, day: IsoDay, anchor?: IsoDay): Txn[] {
  const spec = SPECS.get(persona.id);
  if (!spec) throw new Error(`Persona ${persona.id} was not built with definePersona()`);
  const { y, m, d } = ymd(day);
  const ctx: DayCtx = {
    personaId: persona.id,
    seed: persona.seed,
    day,
    anchor: anchor ?? addDays(day, 1),
    y, m, d,
    dow: weekdayOf(day),
    rng: (salt) => rngFor(persona.seed, `${day}|${salt}`),
  };
  const drafts = [...spec.recurring(ctx), ...everydayDrafts(spec.categories, ctx), ...spec.anchored(ctx)];
  return drafts.map((dr, i): Txn => {
    const t: Txn = {
      id: `${persona.id}-${day}-${i + 1}`,
      date: day,
      amount: dr.amount,
      description: dr.description,
      type: dr.type,
    };
    if (dr.counterparty !== undefined) t.counterparty = dr.counterparty;
    return t;
  });
}
