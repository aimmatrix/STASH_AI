// Guardrails stream B5: how many model calls may be made, by whom, and when a provider is left alone. Every provider (Grok through
// openai.ts with the xAI endpoint, OpenAI, Claude, Gemini) and every kind of call (classify, reply, categorise, structured, vision).
//
//  - Per person per UTC day: MODEL_CALLS_PER_PERSON_DAY calls and MODEL_IMAGES_PER_PERSON_DAY photo reads, counted in
//    UserState.modelUse and SAVED BEFORE the call. The person is whoever's text is being handled (router.ts handleInbound runs the
//    turn inside asPerson), so the search pipeline's page reads for their find count too, even after the turn has ended.
//  - Per person per minute: MODEL_CALLS_PER_PERSON_MINUTE, in memory (server/rateLimit.ts createRateLimiter).
//  - The whole service per UTC day: MODEL_DAILY_CEILING provider requests (people, the scheduler and bank sync together), in store
//    meta, each taken before the request leaves; one operator line the first time a day passes 80% of it.
//  - A provider answering 401 or 402 (a bad key, no credit: the account, never one person's text) is left alone for an hour. A 403
//    or a 429 can be caused by ONE person (a text or a photo the provider refuses, or their own burst), so it only fails that
//    request; the provider is left alone for a minute only after SOFT_FAIL_STREAK such answers in a row, with no good answer
//    between, from at least SOFT_FAIL_SOURCES different senders. One person can never switch the model off for everyone. Hardening
//    round 2: a 5xx or no answer at all (a timeout, a network failure: status 0) counts toward the same run, by the same rules.
//    A paused provider is skipped, so a chain goes to the next one and a lone provider answers null.
//
//  - Spend caps (19 Nov 2026), in US dollars: MODEL_SPEND_PER_PERSON_DAY_USD per person and MODEL_DAILY_SPEND_USD for the whole
//    service per UTC day, from each answer's real token counts (gate.usage, brain/modelPrices.ts spendNanoUsd; a model with no price
//    counts at the dearest price in the table, never at zero). Checked BEFORE a call (allowed while the spend so far is under the
//    ceiling), recorded AFTER each answer: a call's cost cannot be known before it is made, so the answer that crosses the ceiling is
//    still delivered and the next call is not made. The person is the same one the call counts are kept for (asPerson), so a find
//    that runs on after the turn is charged to whoever asked; calls outside any person count for the service only. Every provider
//    is charged (finish build, 19 Nov): Gemini from usageMetadata (gemini.ts), Grok and OpenAI from the `usage` block (openai.ts),
//    Claude from the Messages API `usage` (claude.ts), each through the same onUsage seam. A model with no price (gpt-4o-mini and
//    every OpenAI model today) is charged at FALLBACK_PRICE, and an answer with no usage block at all is charged from the
//    characters sent and the most output the request allowed, at the same rate (modelPrices.ts estimateUsage): none runs free.
//
// Over any limit the call answers null without a request: the existing "the model gave nothing" path, where the rules and the
// templates reply. Nothing here logs a person's words, an id, a key or a response body: names, statuses and counts only.
//
// HOW THE COUNT SURVIVES THE ROUTER'S OWN SAVE: like search/quota.ts spendPerson, the count is written on the object store.get()
// returns. Both stores hand out THE SAME object the router holds for the turn (store/sqlite.ts: "get returns THAT object"), so the
// router's put at the end of the turn writes the count again rather than an older copy. test/modelQuotaGuard.spec.ts proves it.
//
// SAFE DIRECTION throughout: a count that cannot be read or saved counts as reached (no call). The cost is a plainer reply.
import { AsyncLocalStorage } from 'node:async_hooks';
import { modelLimits, modelSpendLimits, type ModelLimits, type ModelSpendLimits } from '../features';
import { createRateLimiter } from '../server/rateLimit';
import type { CategoriseItem, ChatContext, IsoDay, LlmCallKind, LlmClient, LlmUsage, ModelMeta, ModelUsageDay, ModelUse, UserState, VisionImage } from '../types';
import { PRICES_CHECKED, PRICES_SOURCE, estimateNanoUsd, spendNanoUsd } from './modelPrices';

type Env = Record<string, string | undefined>;
/** The provider names (llm.ts Provider), kept here as a plain union so this file needs nothing from llm.ts. */
export type ModelProvider = 'claude' | 'openai' | 'gemini' | 'xai';

/** How long a provider is left alone after 401 / 402 / 403 (a bad key, no credit, no access). */
export const AUTH_PAUSE_MS = 60 * 60 * 1000;
/** How long a provider is left alone after a run of 403 / 429 answers. */
export const RATE_PAUSE_MS = 60 * 1000;
/** 403 / 429 answers in a row (no 2xx between) before a provider is left alone. */
export const SOFT_FAIL_STREAK = 5;
/** From at least this many different senders (a person's id, or the service itself): one person alone never pauses a provider. */
export const SOFT_FAIL_SOURCES = 2;
/**
 * Hardening round 2: the status an adapter reports for a request that got no answer at all (it timed out, or the network failed).
 * With 5xx it counts toward the same run as 403 / 429, by the same rules: SOFT_FAIL_STREAK in a row from SOFT_FAIL_SOURCES senders.
 */
export const NO_ANSWER_STATUS = 0;
/** A 403 / 429, a 5xx or no answer: one failure in a run that may pause the provider for a minute (never on one sender alone). */
const softFail = (status: number): boolean => status === 403 || status === 429 || status === NO_ANSWER_STATUS || (status >= 500 && status <= 599);
/** The share of MODEL_DAILY_CEILING (and of MODEL_DAILY_SPEND_USD) at which the one operator line goes out. */
export const CEILING_WARN_SHARE = 0.8;
/**
 * The share of MODEL_DAILY_CEILING, and of MODEL_DAILY_SPEND_USD, kept back for people who have used little today, and how many calls "little" is (about twenty
 * texts). Inside it, a person past that many calls is answered from the templates, so the accounts that used the day up cannot also
 * take its end and a person who has barely texted still gets the model.
 */
export const CEILING_RESERVE_SHARE = 0.2;
export const RESERVE_LIGHT_CALLS = 40;

/** What this module needs from the store. The real Store (types.ts) has all four. */
export interface ModelStore {
  get(userId: string): UserState | undefined;
  put(state: UserState): void;
  getMeta(): { model?: ModelMeta };
  setMeta(patch: { model: ModelMeta }): void;
}

// ---------------------------------------------------------------------------
// Whose text is being handled
// ---------------------------------------------------------------------------

const PERSON = new AsyncLocalStorage<string>();

/**
 * Run `fn` as the handling of `userId`'s text: every model call made inside it, and inside anything it starts (a find that runs on
 * after the turn), counts against that person. Calls made outside any person (the scheduler, bank sync) count for the service only.
 */
export function asPerson<T>(userId: string, fn: () => T): T {
  return PERSON.run(userId, fn);
}

/** The person whose text is being handled, if any. */
export function currentPerson(): string | undefined {
  return PERSON.getStore();
}

// ---------------------------------------------------------------------------
// Counts
// ---------------------------------------------------------------------------

/** The UTC day of a wall-clock time. */
export function utcDay(nowMs: number): IsoDay {
  return new Date(nowMs).toISOString().slice(0, 10);
}

/** A count as stored: a whole number from 0 up. Anything else reads as spent (SAFE DIRECTION), never as zero. */
const countOf = (v: unknown): number => (typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : Number.MAX_SAFE_INTEGER);

/** A person's use for `day`: a count from another day starts again at zero. A spend that does not read is spent (SAFE DIRECTION). */
export function modelUseFor(use: ModelUse | undefined, day: IsoDay): ModelUse {
  if (!use || use.day !== day) return { day, calls: 0, images: 0 };
  return { day, calls: countOf(use.calls), images: countOf(use.images), ...(use.nanoUsd !== undefined ? { nanoUsd: countOf(use.nanoUsd) } : {}) };
}

/** A person's estimated model spend for the day of `use` (from modelUseFor), in nano-dollars: 0 before their first metered answer. */
const personSpendOf = (use: ModelUse): number => use.nanoUsd ?? 0;

/** The service's estimated model spend for the day of `g` (from modelMetaFor), in nano-dollars. */
export function serviceSpendOf(g: ModelMeta): number {
  if (g.spendNanoUsd !== undefined) return g.spendNanoUsd;
  let sum = 0;
  for (const kind of USAGE_KINDS) sum += g.usage?.[kind]?.costNanoUsd ?? 0;
  return sum;
}

/** The kinds of call the daily token totals are kept for, in the order they are shown. */
export const USAGE_KINDS: readonly LlmCallKind[] = ['classify', 'reply', 'categorise', 'structured', 'vision'];

/** A stored token total: a whole number from 0 up. Anything else reads as 0 (these numbers are shown, never used to allow a call). */
const tally = (v: unknown): number => (typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : 0);

/** Today's token totals as stored, each kind checked; a kind with nothing stored is left out. */
function usageOf(raw: unknown): ModelMeta['usage'] {
  const out: NonNullable<ModelMeta['usage']> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const kind of USAGE_KINDS) {
    const k = (raw as Record<string, Partial<ModelUsageDay> | undefined>)[kind];
    if (!k || typeof k !== 'object') continue;
    out[kind] = {
      calls: tally(k.calls), input: tally(k.input), cached: tally(k.cached), output: tally(k.output), thought: tally(k.thought),
      costNanoUsd: tally(k.costNanoUsd), unpricedCalls: tally(k.unpricedCalls),
    };
  }
  return out;
}

/** The service's use for today (UTC), keeping any pause still running, today's warning mark and today's token totals. */
export function modelMetaFor(meta: ModelMeta | undefined, nowMs: number): ModelMeta {
  const day = utcDay(nowMs);
  const paused: ModelMeta['pausedUntilMs'] = {};
  for (const [p, until] of Object.entries(meta?.pausedUntilMs ?? {})) if (typeof until === 'number' && until > nowMs) paused[p as ModelProvider] = until;
  const pause = Object.keys(paused).length > 0 ? { pausedUntilMs: paused } : {};
  if (!meta || meta.day !== day) return { day, requests: 0, ...pause };
  const usage = usageOf(meta.usage);
  return {
    day, requests: countOf(meta.requests), ...pause, ...(meta.warnedDay === day ? { warnedDay: day } : {}),
    ...(usage && Object.keys(usage).length > 0 ? { usage } : {}),
    ...(meta.spendNanoUsd !== undefined ? { spendNanoUsd: countOf(meta.spendNanoUsd) } : {}),
    ...(meta.spendWarnedDay === day ? { spendWarnedDay: day } : {}),
    ...(meta.spendReachedDay === day ? { spendReachedDay: day } : {}),
  };
}

/** Today's model use for the operator (the detailed health view): numbers only, never a person, a text or a key. */
export interface ModelUsageToday {
  day: IsoDay;
  /** Provider requests today (MODEL_DAILY_CEILING counts these; a 400 retried by gemini.ts is two). */
  requests: number;
  calls: number;
  inputTokens: number;
  cachedTokens: number;
  outputTokens: number;
  thoughtTokens: number;
  /** Estimated US dollars for the priced calls (brain/modelPrices.ts), null when no call today had a price. */
  estimatedUsd: number | null;
  unpricedCalls: number;
  pricesChecked: string;
  pricesSource: string;
  byKind: Partial<Record<LlmCallKind, { calls: number; inputTokens: number; cachedTokens: number; outputTokens: number; thoughtTokens: number; estimatedUsd: number | null; unpricedCalls: number }>>;
  /** The same, as one line. */
  summary: string;
  /**
   * Spend caps: each ceiling in force, what is used and what is left today. The service's figures only; per person, the limits in
   * force and never anyone's use. Absent when the limits are not known (modelUsageToday called without them).
   */
  ceilings?: ModelCeilingsToday;
}

export interface ModelCeilingsToday {
  /** MODEL_DAILY_SPEND_USD: the estimate the ceiling counts (a model with no price at the dearest price), so it can exceed estimatedUsd. */
  spendUsd: { limit: number; used: number; left: number; warnAt: number };
  /** MODEL_DAILY_CEILING: provider requests. */
  requests: { limit: number; used: number; left: number };
  /** The per-person limits in force (settings, not anyone's use). */
  perPerson: { spendUsd: number; calls: number; images: number; callsPerMinute: number };
  /** The same, as one line. */
  summary: string;
}

const usd = (nano: number): number => Math.round(nano / 1e3) / 1e6;
/** A ceiling in dollars for a line: two places when that is exact ("5.00", "0.10"), else as set ("0.005"). */
const capText = (nano: number): string => (nano % 10_000_000 === 0 ? (nano / 1e9).toFixed(2) : String(usd(nano)));
/** A spend so far for a line, to a hundredth of a cent. */
const spendText = (nano: number): string => (nano / 1e9).toFixed(4);

/** The limits the health view shows beside today's use. */
export interface CeilingLimits { limits: ModelLimits; spend: ModelSpendLimits }

function ceilingsOf(g: ModelMeta, l: CeilingLimits, extraNano = 0): ModelCeilingsToday {
  const spent = serviceSpendOf(g) + extraNano;
  const cap = l.spend.MODEL_DAILY_SPEND_USD;
  const reqCap = l.limits.MODEL_DAILY_CEILING;
  const spendUsd = { limit: usd(cap), used: usd(spent), left: usd(Math.max(0, cap - spent)), warnAt: usd(Math.ceil(cap * CEILING_WARN_SHARE)) };
  const requests = { limit: reqCap, used: g.requests, left: Math.max(0, reqCap - g.requests) };
  const perPerson = {
    spendUsd: usd(l.spend.MODEL_SPEND_PER_PERSON_DAY_USD), calls: l.limits.MODEL_CALLS_PER_PERSON_DAY,
    images: l.limits.MODEL_IMAGES_PER_PERSON_DAY, callsPerMinute: l.limits.MODEL_CALLS_PER_PERSON_MINUTE,
  };
  const summary = `ceilings today (UTC ${g.day}): spend about $${spendText(spent)} of $${capText(cap)} (about $${spendText(Math.max(0, cap - spent))} left), `
    + `${requests.used} of ${reqCap} provider requests (${requests.left} left); per person $${capText(l.spend.MODEL_SPEND_PER_PERSON_DAY_USD)}, `
    + `${perPerson.calls} calls, ${perPerson.images} photo reads a day and ${perPerson.callsPerMinute} calls a minute`;
  return { spendUsd, requests, perPerson, summary };
}

/** Today's totals from the stored meta (see ModelUsageToday); with `limits`, the ceilings too. */
export function modelUsageToday(meta: ModelMeta | undefined, nowMs: number, limits?: CeilingLimits, extraNano = 0): ModelUsageToday {
  const g = modelMetaFor(meta, nowMs);
  const byKind: ModelUsageToday['byKind'] = {};
  const t = { calls: 0, input: 0, cached: 0, output: 0, thought: 0, nano: 0, priced: 0, unpriced: 0 };
  for (const kind of USAGE_KINDS) {
    const k = g.usage?.[kind];
    if (!k) continue;
    const priced = k.calls - Math.min(k.unpricedCalls, k.calls);
    byKind[kind] = {
      calls: k.calls, inputTokens: k.input, cachedTokens: k.cached, outputTokens: k.output, thoughtTokens: k.thought,
      estimatedUsd: priced > 0 ? usd(k.costNanoUsd) : null, unpricedCalls: k.unpricedCalls,
    };
    t.calls += k.calls; t.input += k.input; t.cached += k.cached; t.output += k.output; t.thought += k.thought;
    t.nano += k.costNanoUsd; t.priced += priced; t.unpriced += k.unpricedCalls;
  }
  const estimatedUsd = t.priced > 0 ? usd(t.nano) : null;
  const kinds = USAGE_KINDS.filter((k) => byKind[k]).map((k) => `${k} ${byKind[k]!.calls}`).join(', ');
  const summary = `today (UTC ${g.day}): ${t.calls} calls, ${t.input} input tokens (${t.cached} cached), ${t.output} output tokens (${t.thought} thought), `
    + `${estimatedUsd === null ? 'no cost estimate' : `about $${estimatedUsd.toFixed(4)}`}${t.unpriced > 0 ? ` (${t.unpriced} calls on a model with no price)` : ''}`
    + `${kinds ? `; by kind: ${kinds}` : ''}`;
  return {
    day: g.day, requests: g.requests, calls: t.calls, inputTokens: t.input, cachedTokens: t.cached, outputTokens: t.output, thoughtTokens: t.thought,
    estimatedUsd, unpricedCalls: t.unpriced, pricesChecked: PRICES_CHECKED, pricesSource: PRICES_SOURCE, byKind, summary,
    ...(limits ? { ceilings: ceilingsOf(g, limits, extraNano) } : {}),
  };
}

/**
 * Has this person, or the whole service, reached a daily model limit (UTC day): a call count or a spend ceiling? Read only; counts nothing. The router uses it to say
 * "quick answers only for the rest of today" once (copy/turn.ts MODEL_CAP): the limits themselves are enforced by createModelGuard.
 * FAIL-SAFE: a count that cannot be read answers false (no notice; the limit itself still holds).
 */
export function modelCapReached(state: UserState, store: Pick<ModelStore, 'getMeta'>, nowMs: number, env: Env = process.env as Env): boolean {
  try {
    const limits = modelLimits(env);
    const spend = modelSpendLimits(env);
    const use = modelUseFor(state.modelUse, utcDay(nowMs));
    if (use.calls >= limits.MODEL_CALLS_PER_PERSON_DAY || personSpendOf(use) >= spend.MODEL_SPEND_PER_PERSON_DAY_USD) return true;
    const g = modelMetaFor(store.getMeta().model, nowMs);
    return g.requests >= limits.MODEL_DAILY_CEILING || serviceSpendOf(g) >= spend.MODEL_DAILY_SPEND_USD;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// The guard
// ---------------------------------------------------------------------------

/** What llm.ts asks before each provider request, and tells after a failed one. */
export interface ProviderGate {
  /** May `provider` be sent a request now? Takes one from the service's day when it may. */
  allow(provider: ModelProvider): boolean;
  /**
   * The provider answered `status` (0: no answer, a timeout or a network failure). 401 / 402 pause it; a run of 403 / 429 / 5xx / no
   * answer from several senders pauses it briefly; a 2xx ends a run.
   */
  status(provider: ModelProvider, status: number): void;
  /**
   * Gemini move (19 Nov 2026): an answer's token counts (numbers and the model id only), added to today's totals per kind of call.
   * Optional so a gate written before it still fits. Never throws; a total that cannot be saved is skipped.
   */
  usage?(provider: ModelProvider, usage: LlmUsage): void;
}

export interface ModelGuard {
  readonly limits: ModelLimits;
  /** The spend ceilings in force, in nano-dollars (features.ts modelSpendLimits). */
  readonly spend: ModelSpendLimits;
  /** For createLlm (llm.ts): every provider request passes it. */
  readonly gate: ProviderGate;
  /** The client as the router sees it: each call first passes the person's limits. Null stays null. */
  wrap(llm: LlmClient | null): LlmClient | null;
  /** One start-up line with the limits in force (numbers only). */
  startupLine(): string;
  /** Today's model calls, tokens and estimated cost, and each ceiling with what is used and left, for the detailed health view. Numbers only. */
  usageToday(): ModelUsageToday;
}

export interface ModelGuardOptions {
  store: ModelStore;
  env?: Env;
  /** Wall-clock milliseconds (tests pass a fake). Default Date.now. */
  now?: () => number;
  /** Operator lines: names, statuses and counts only. */
  log?: (line: string) => void;
}

export function createModelGuard(o: ModelGuardOptions): ModelGuard {
  const limits = modelLimits(o.env ?? (process.env as Env));
  const spend = modelSpendLimits(o.env ?? (process.env as Env));
  const now = o.now ?? Date.now;
  const log = o.log ?? (() => {});
  const perMinute = createRateLimiter({ limit: limits.MODEL_CALLS_PER_PERSON_MINUTE, windowMs: 60_000, now });
  /** The UTC day a "person reached a daily limit" line last went, per kind: at most one such line a day, never who. */
  const personLineDay: { calls?: IsoDay; images?: IsoDay; spend?: IsoDay } = {};

  const readMeta = (t: number): ModelMeta => modelMetaFor(o.store.getMeta().model, t);
  // SAFE DIRECTION for a spend that could not be saved: it is kept here and counted in every check until a later save carries it
  // (in memory: a restart loses at most the few answers whose save failed).
  let serviceUnsaved: { day: IsoDay; nano: number } | null = null;
  const personUnsaved = new Map<string, { day: IsoDay; nano: number }>();
  const unsaved = (u: { day: IsoDay; nano: number } | null | undefined, day: IsoDay): number => (u && u.day === day ? u.nano : 0);
  /** The service's spend today, the unsaved part included. */
  const serviceSpendNow = (g: ModelMeta): number => serviceSpendOf(g) + unsaved(serviceUnsaved, g.day);
  /** A person's spend today, the unsaved part included. */
  const personSpendNow = (userId: string, use: ModelUse): number => personSpendOf(use) + unsaved(personUnsaved.get(userId), use.day);
  /**
   * True when only the reserve is left today (of the requests or of the spend) and this person has already made RESERVE_LIGHT_CALLS
   * calls or more (`calls` = theirs so far).
   */
  const heldForOthers = (t: number, calls: number): boolean => {
    if (calls < RESERVE_LIGHT_CALLS) return false;
    const g = readMeta(t);
    if (limits.MODEL_DAILY_CEILING - g.requests <= Math.floor(limits.MODEL_DAILY_CEILING * CEILING_RESERVE_SHARE)) return true;
    return spend.MODEL_DAILY_SPEND_USD - serviceSpendNow(g) <= Math.floor(spend.MODEL_DAILY_SPEND_USD * CEILING_RESERVE_SHARE);
  };
  /** The run of 403 / 429 answers each provider is in (in memory: a restart starts again, which only ever means no pause). */
  const softFails = new Map<ModelProvider, { count: number; sources: Set<string> }>();

  const gate: ProviderGate = {
    allow(provider) {
      try {
        const t = now();
        const g = readMeta(t);
        if (g.pausedUntilMs?.[provider] !== undefined) return false;
        if (g.requests >= limits.MODEL_DAILY_CEILING) return false;
        if (serviceSpendNow(g) >= spend.MODEL_DAILY_SPEND_USD) return false; // checked before; the answer that crosses it was delivered
        const requests = g.requests + 1;
        const warn = g.warnedDay !== g.day && requests >= Math.ceil(limits.MODEL_DAILY_CEILING * CEILING_WARN_SHARE);
        o.store.setMeta({ model: { ...g, requests, ...(warn ? { warnedDay: g.day } : {}) } });
        if (warn) log(`[model] ${requests} of ${limits.MODEL_DAILY_CEILING} model requests used today (UTC); at the limit every reply comes from the templates until tomorrow.`);
        return true;
      } catch {
        return false; // FAIL-SAFE: a count that cannot be read or saved is a limit reached
      }
    },
    status(provider, status) {
      if (status >= 200 && status < 300) { softFails.delete(provider); return; }
      let ms = 0;
      if (status === 401 || status === 402) ms = AUTH_PAUSE_MS;
      else if (softFail(status)) {
        // Whose request it was is read only to count different senders; it is never stored past the run or logged.
        const run = softFails.get(provider) ?? { count: 0, sources: new Set<string>() };
        run.count += 1;
        run.sources.add(currentPerson() ?? '(service)');
        softFails.set(provider, run);
        if (run.count < SOFT_FAIL_STREAK || run.sources.size < SOFT_FAIL_SOURCES) return; // that request failed; nobody else is affected
        softFails.delete(provider);
        ms = RATE_PAUSE_MS;
      }
      if (!ms) return;
      try {
        const t = now();
        const g = readMeta(t);
        const until = t + ms;
        if ((g.pausedUntilMs?.[provider] ?? 0) >= until) return; // already paused at least as long: one line per pause
        o.store.setMeta({ model: { ...g, pausedUntilMs: { ...(g.pausedUntilMs ?? {}), [provider]: until } } });
        log(`[model] ${provider} ${status === NO_ANSWER_STATUS ? 'did not answer' : `answered ${status}`}: ${provider} is skipped for ${ms === AUTH_PAUSE_MS ? 'an hour' : 'a minute'}.${ms === AUTH_PAUSE_MS ? ' Check its key and account.' : ''}`);
      } catch { /* a pause that cannot be saved: the next answer tries again */ }
    },
    usage(_provider, u) {
      // SAFE DIRECTION: metering never changes an answer or throws into a turn; anything wrong here is dropped.
      try {
        if (!u || !(USAGE_KINDS as readonly string[]).includes(u.kind)) return;
        const t = now();
        const g = readMeta(t);
        const prev = g.usage?.[u.kind] ?? { calls: 0, input: 0, cached: 0, output: 0, thought: 0, costNanoUsd: 0, unpricedCalls: 0 };
        const n = { input: tally(u.input), cached: tally(u.cached), output: tally(u.output), thought: tally(u.thought),
          ...(u.cacheWrite ? { cacheWrite: tally(u.cacheWrite) } : {}), ...(u.estimated ? { estimated: true as const } : {}) };
        const cost = estimateNanoUsd({ model: String(u.model ?? ''), ...n }, g.day);
        const next: ModelUsageDay = {
          calls: prev.calls + 1, input: prev.input + n.input, cached: prev.cached + n.cached, output: prev.output + n.output,
          thought: prev.thought + n.thought, costNanoUsd: prev.costNanoUsd + (cost ?? 0), unpricedCalls: prev.unpricedCalls + (cost === null ? 1 : 0),
        };
        // Spend caps: the whole answer counts toward the ceilings, a model with no price at the dearest price (never at zero).
        const charge = spendNanoUsd({ model: String(u.model ?? ''), ...n }, g.day);
        recordPersonSpend(g.day, charge);
        const carried = unsaved(serviceUnsaved, g.day);
        const before = serviceSpendOf(g) + carried;
        const after = before + charge;
        const cap = spend.MODEL_DAILY_SPEND_USD;
        const warn = g.spendWarnedDay !== g.day && after >= Math.ceil(cap * CEILING_WARN_SHARE) && cap > 0;
        const reached = g.spendReachedDay !== g.day && after >= cap && cap > 0;
        try {
          o.store.setMeta({ model: {
            ...g, usage: { ...(g.usage ?? {}), [u.kind]: next }, spendNanoUsd: after,
            ...(warn ? { spendWarnedDay: g.day } : {}), ...(reached ? { spendReachedDay: g.day } : {}),
          } });
          serviceUnsaved = null;
        } catch {
          serviceUnsaved = { day: g.day, nano: carried + charge }; // SAFE DIRECTION: still counted until a later save carries it
          return;
        }
        if (warn) log(`[model] about $${spendText(after)} of the $${capText(cap)} daily model spend used today (UTC); at the limit every reply comes from the templates until tomorrow.`);
        if (reached) log(`[model] the $${capText(cap)} daily model spend was reached today (UTC), about $${spendText(after)}; every reply comes from the templates until tomorrow.`);
      } catch { /* a total that cannot be saved is skipped */ }
    },
  };

  /** Adds an answer's spend to the person whose text is being handled, if any. Never throws; a spend not saved is kept in memory. */
  function recordPersonSpend(day: IsoDay, charge: number): void {
    const userId = currentPerson();
    if (userId === undefined) return; // no person (the scheduler, bank sync): the service's spend only
    const carried = unsaved(personUnsaved.get(userId), day);
    let state: UserState | undefined;
    let before: ModelUse | undefined;
    try {
      state = o.store.get(userId);
      if (!state) throw new Error('no record');
      before = state.modelUse;
      const use = modelUseFor(before, day);
      state.modelUse = { ...use, nanoUsd: personSpendOf(use) + carried + charge };
      o.store.put(state);
      personUnsaved.delete(userId);
    } catch {
      // Not saved: the record goes back as it was (so the router's own save cannot write it AND this carry count it twice), and the
      // spend is kept here, counted in every check until a later save carries it. SAFE DIRECTION.
      if (state) state.modelUse = before;
      personUnsaved.set(userId, { day, nano: carried + charge });
    }
  }

  /** One call for the person whose text is being handled, saved before it is made. False = no call. */
  const takePerson = (image: boolean): boolean => {
    const userId = currentPerson();
    if (userId === undefined) return true; // no person (the scheduler, bank sync): the service ceiling still applies, per request
    try {
      if (!perMinute.peek(userId)) return false;
      const state = o.store.get(userId);
      if (!state) return false; // FAIL-SAFE: nowhere to save the count
      const t = now();
      const day = utcDay(t);
      const use = modelUseFor(state.modelUse, day);
      if (heldForOthers(t, use.calls)) return false;
      const kind: 'calls' | 'images' | 'spend' | null = use.calls >= limits.MODEL_CALLS_PER_PERSON_DAY ? 'calls'
        : personSpendNow(userId, use) >= spend.MODEL_SPEND_PER_PERSON_DAY_USD ? 'spend'
          : image && use.images >= limits.MODEL_IMAGES_PER_PERSON_DAY ? 'images' : null;
      if (kind) {
        if (personLineDay[kind] !== day) {
          personLineDay[kind] = day;
          const what = kind === 'calls' ? `${limits.MODEL_CALLS_PER_PERSON_DAY} model calls`
            : kind === 'spend' ? `$${capText(spend.MODEL_SPEND_PER_PERSON_DAY_USD)} of model spend` : `${limits.MODEL_IMAGES_PER_PERSON_DAY} photo reads`;
          log(`[model] a person reached the daily limit of ${what} (UTC day); their replies come from the templates until tomorrow.`);
        }
        return false;
      }
      state.modelUse = { ...use, calls: use.calls + 1, images: use.images + (image ? 1 : 0) };
      o.store.put(state);
      return perMinute.take(userId).ok;
    } catch {
      return false; // FAIL-SAFE: a count that cannot be saved is a limit reached
    }
  };

  function wrap(llm: LlmClient | null): LlmClient | null {
    if (!llm) return null;
    const out: LlmClient = {
      classify: async (text: string, ctx: ChatContext) => (takePerson(false) ? llm.classify(text, ctx) : null),
      reply: async (text: string, ctx: ChatContext) => (takePerson(false) ? llm.reply(text, ctx) : null),
    };
    // Only the methods the client has: "no client can read images" must stay visible (media/read.ts canReadImages).
    if (typeof llm.categorise === 'function') {
      // An empty batch makes no request (every adapter answers [] at once), so it is not counted.
      out.categorise = async (items: CategoriseItem[]) => (items.length === 0 || takePerson(false) ? llm.categorise!(items) : null);
    }
    if (typeof llm.structured === 'function') out.structured = async (system: string, user: string) => (takePerson(false) ? llm.structured!(system, user) : null);
    if (typeof llm.vision === 'function') out.vision = async (images: VisionImage[], system: string) => (takePerson(true) ? llm.vision!(images, system) : null);
    // Would `calls` more be let through now? Counts nothing. The search service asks before it spends a Parallel request on a find the
    // model could not then read. FAIL-SAFE: a count that cannot be read is no room.
    out.room = (calls: number): boolean => {
      try {
        const t = now();
        const n = Number.isSafeInteger(calls) && calls > 0 ? calls : 1;
        const g = readMeta(t);
        if (g.requests + n > limits.MODEL_DAILY_CEILING) return false;
        if (serviceSpendNow(g) >= spend.MODEL_DAILY_SPEND_USD) return false;
        const userId = currentPerson();
        if (userId === undefined) return true;
        if (!perMinute.peek(userId)) return false;
        const state = o.store.get(userId);
        if (!state) return false;
        const use = modelUseFor(state.modelUse, utcDay(t));
        if (personSpendNow(userId, use) >= spend.MODEL_SPEND_PER_PERSON_DAY_USD) return false;
        return !heldForOthers(t, use.calls) && use.calls + n <= limits.MODEL_CALLS_PER_PERSON_DAY;
      } catch {
        return false;
      }
    };
    return out;
  }

  return {
    limits,
    spend,
    gate,
    wrap,
    usageToday: () => {
      const t = now();
      return modelUsageToday(o.store.getMeta().model, t, { limits, spend }, unsaved(serviceUnsaved, utcDay(t)));
    },
    startupLine: () => `Model limits: estimated model spend $${capText(spend.MODEL_SPEND_PER_PERSON_DAY_USD)} per person per day and `
      + `$${capText(spend.MODEL_DAILY_SPEND_USD)} per day in all (0 = no model), ${limits.MODEL_CALLS_PER_PERSON_DAY} calls and ${limits.MODEL_IMAGES_PER_PERSON_DAY} photo reads per person per day, `
      + `${limits.MODEL_CALLS_PER_PERSON_MINUTE} calls per person per minute, ${limits.MODEL_DAILY_CEILING} provider requests per day in all (UTC days), `
      + `the last fifth of each day's requests and spend for people under ${RESERVE_LIGHT_CALLS} calls that day; `
      + `a provider answering 401/402 is skipped for an hour; after ${SOFT_FAIL_STREAK} answers of 403/429 in a row from ${SOFT_FAIL_SOURCES} or more senders, for a minute.`,
  };
}

/**
 * A provider's client behind the gate (llm.ts createLlm): each request first asks `gate.allow(provider)`; a paused provider or a
 * reached ceiling answers null without a request, so a chain moves on to the next provider.
 */
export function gatedClient(client: LlmClient, provider: ModelProvider, gate: ProviderGate): LlmClient {
  const out: LlmClient = {
    classify: async (text, ctx) => (gate.allow(provider) ? client.classify(text, ctx) : null),
    reply: async (text, ctx) => (gate.allow(provider) ? client.reply(text, ctx) : null),
  };
  if (typeof client.categorise === 'function') out.categorise = async (items) => (items.length === 0 || gate.allow(provider) ? client.categorise!(items) : null);
  if (typeof client.structured === 'function') out.structured = async (system, user) => (gate.allow(provider) ? client.structured!(system, user) : null);
  if (typeof client.vision === 'function') out.vision = async (images, system) => (gate.allow(provider) ? client.vision!(images, system) : null);
  return out;
}
