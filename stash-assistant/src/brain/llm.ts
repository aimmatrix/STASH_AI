// LLM entry points: createLlm (null without any key, so the rules-only path is the
// default) and a scripted FakeLlm for tests. Nothing here touches the network
// unless a provider client is built with a real fetch.
import { featureOn, providerAllowed, providerGuardOn } from '../features';
import { safeEcho, structuredLine } from '../log';
import type { CategoriseItem, ChatContext, IntentResult, LlmClient, LlmUsage, VisionImage } from '../types';
import { DEFAULT_CLAUDE_MODEL, createClaudeClient } from './claude';
import { breakerLlm, noteUsage } from './llmUsage';
import { DEFAULT_MODEL, createGeminiClient } from './gemini';
import { DEFAULT_OPENAI_MODEL, createOpenAiClient } from './openai';
import { gatedClient, type ProviderGate } from './modelQuota';

export type { LlmClient } from '../types';

export const XAI_URL = 'https://api.x.ai/v1/chat/completions';
export const DEFAULT_XAI_MODEL = 'grok-4.20-0309-non-reasoning';

export type Provider = 'claude' | 'openai' | 'gemini' | 'xai';
/**
 * Preference order when LLM_PROVIDERS is unset: the FIRST of these with a key is the one provider
 * used (no fallback). OpenAI is first because the owner chose gpt-4o-mini for wording and every
 * existing setup already runs on it. A lone key always selects its own provider.
 */
export const DEFAULT_PROVIDER_ORDER: Provider[] = ['openai', 'claude', 'gemini', 'xai'];
type Env = Record<string, string | undefined>;

const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const;

function build(p: Provider, env: Env, fetchImpl?: typeof fetch, gate?: ProviderGate): LlmClient | null {
  // Guardrails B5: with a gate, each adapter reports a non-2xx status (the number only) so a 401 / 402 / 403 / 429 pauses the provider.
  const f = { ...(fetchImpl ? { fetchImpl } : {}), ...(gate ? { onStatus: (status: number) => gate.status(p, status) } : {}) };
  // Each answer's token counts, from every provider (finish build, 19 Nov: not only Gemini): to the per-call log line (llmUsage.ts
  // loggedLlm) and, with a gate, to today's totals and the spend caps (modelQuota.ts).
  const onUsage = (u: LlmUsage): void => { noteUsage(u); try { gate?.usage?.(p, u); } catch { /* metering never changes an answer */ } };
  if (p === 'claude') {
    const apiKey = env.ANTHROPIC_API_KEY?.trim();
    if (!apiKey) return null;
    const e = env.ANTHROPIC_EFFORT?.trim() as (typeof EFFORTS)[number] | undefined;
    return createClaudeClient({
      apiKey,
      model: env.ANTHROPIC_MODEL?.trim() || DEFAULT_CLAUDE_MODEL,
      ...(e && EFFORTS.includes(e) ? { effort: e } : {}),
      onUsage,
      ...f,
    });
  }
  if (p === 'xai') {
    const apiKey = env.XAI_API_KEY?.trim();
    if (!apiKey) return null;
    return createOpenAiClient({ apiKey, model: env.XAI_MODEL?.trim() || DEFAULT_XAI_MODEL, endpoint: XAI_URL, onUsage, ...f });
  }
  if (p === 'openai') {
    const apiKey = env.OPENAI_API_KEY?.trim();
    if (!apiKey) return null;
    return createOpenAiClient({
      apiKey,
      model: env.OPENAI_MODEL?.trim() || DEFAULT_OPENAI_MODEL,
      ...(env.OPENAI_REASONING_EFFORT !== undefined ? { reasoningEffort: env.OPENAI_REASONING_EFFORT.trim() } : {}),
      // P1/P2 audit (PROVIDER_GUARD=1 only): the documented per-request "do not store" field. Guard off: the body is as before.
      ...(providerGuardOn(env) ? { noStore: true } : {}),
      onUsage,
      ...f,
    });
  }
  const apiKey = env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  // Every Gemini request carries `store: false` (gemini.ts), guard or no guard. GEMINI_REPLY_MODEL / GEMINI_VISION_MODEL (unset: GEMINI_MODEL)
  // pick the model for reply / vision alone; GEMINI_THINKING overrides the thinking setting chosen by the model id (gemini.ts geminiThinkingFor).
  const opt = (name: string): string | undefined => env[name]?.trim() || undefined;
  return createGeminiClient({
    apiKey,
    model: opt('GEMINI_MODEL') ?? DEFAULT_MODEL,
    ...(opt('GEMINI_REPLY_MODEL') ? { replyModel: opt('GEMINI_REPLY_MODEL') } : {}),
    ...(opt('GEMINI_VISION_MODEL') ? { visionModel: opt('GEMINI_VISION_MODEL') } : {}),
    ...(opt('GEMINI_THINKING') ? { thinking: opt('GEMINI_THINKING') } : {}),
    // The safety net's second request after a 400 passes the gate like a first one: one more from the service's day, none when paused.
    ...(gate ? { allowRetry: () => gate.allow(p) } : {}),
    // Each answer's token counts: to the per-call log line (llmUsage.ts loggedLlm) and, with a gate, to today's totals (modelQuota.ts).
    onUsage,
    ...f,
  });
}

/**
 * The providers wanted, in order. LLM_PROVIDERS="claude,openai" picks and orders them (names are
 * case-insensitive, unknown names ignored). Unset, or with no valid name, it is DEFAULT_PROVIDER_ORDER.
 */
export function providerOrder(env: Env): Provider[] {
  return explicitProviders(env) ?? DEFAULT_PROVIDER_ORDER;
}

/** The valid names in LLM_PROVIDERS, or null when it is unset or names nothing valid. */
function explicitProviders(env: Env): Provider[] | null {
  const raw = env.LLM_PROVIDERS?.trim();
  if (!raw) return null;
  const picked = raw.split(',').map((s) => s.trim().toLowerCase())
    .filter((s): s is Provider => (DEFAULT_PROVIDER_ORDER as string[]).includes(s));
  return picked.length > 0 ? [...new Set(picked)] : null;
}

/**
 * Which providers will be used, in the order they are tried (for start-up logs; no secrets).
 * LLM_PROVIDERS set: every listed provider with a key (a fallback chain). Unset: exactly ONE
 * provider, the first of openai, claude, gemini, xai that has a key, as before the multi-model merge.
 */
export function configuredProviders(env: Env): Provider[] {
  // Security run S2.1 (PROVIDER_GUARD=1 only): a provider not on CONFIRMED_PROVIDERS is left out as if it had no key, for text and
  // for vision, and the fallback order skips it. Guard off: providerAllowed is always true (the base behaviour).
  // FAIL-SAFE (calling a provider): unsure = not confirmed = never built.
  const keyed = (list: Provider[]) => list.filter((p) => providerAllowed(env, p) && build(p, env) !== null);
  const explicit = explicitProviders(env);
  return explicit ? keyed(explicit) : keyed(DEFAULT_PROVIDER_ORDER).slice(0, 1);
}

/**
 * Production readiness (review R3-14): every model id the configured providers will call (Gemini's main, reply and vision models, and the
 * default of each other provider unless its *_MODEL is set), for the start-up check that each has a price row (modelPrices.ts). No key.
 */
export function configuredModels(env: Env): string[] {
  const opt = (name: string): string | undefined => env[name]?.trim() || undefined;
  const out = new Set<string>();
  for (const p of configuredProviders(env)) {
    if (p === 'gemini') {
      const main = opt('GEMINI_MODEL') ?? DEFAULT_MODEL;
      for (const m of [main, opt('GEMINI_REPLY_MODEL') ?? main, opt('GEMINI_VISION_MODEL') ?? main]) out.add(m);
    } else if (p === 'claude') out.add(opt('ANTHROPIC_MODEL') ?? DEFAULT_CLAUDE_MODEL);
    else if (p === 'openai') out.add(opt('OPENAI_MODEL') ?? DEFAULT_OPENAI_MODEL);
    else out.add(opt('XAI_MODEL') ?? DEFAULT_XAI_MODEL);
  }
  return [...out];
}

/**
 * Security run S2.1: the providers that have a key but are not on CONFIRMED_PROVIDERS (empty with PROVIDER_GUARD off). Names only,
 * for the one start-up line; never a key.
 */
export function unconfirmedProviders(env: Env): Provider[] {
  if (!providerGuardOn(env)) return [];
  return DEFAULT_PROVIDER_ORDER.filter((p) => !providerAllowed(env, p) && build(p, env) !== null);
}

/** Tries each client in turn; the first non-null answer wins. A client that throws counts as null. */
export function chainLlm(clients: LlmClient[]): LlmClient {
  const categorisers = clients.filter((c) => typeof c.categorise === 'function');
  const structurers = clients.filter((c) => typeof c.structured === 'function');
  const readers = clients.filter((c) => typeof c.vision === 'function');
  const firstAnswer = async <T>(list: LlmClient[], ask: (c: LlmClient) => Promise<T | null>): Promise<T | null> => {
    for (const c of list) {
      try {
        const out = await ask(c);
        if (out !== null) return out;
      } catch { /* a provider that throws is a provider that gave nothing */ }
    }
    return null;
  };
  return {
    classify: (text, ctx) => firstAnswer(clients, (c) => c.classify(text, ctx)),
    reply: (text, ctx) => firstAnswer(clients, (c) => c.reply(text, ctx)),
    ...(categorisers.length > 0
      ? { categorise: (items: CategoriseItem[]) => firstAnswer(categorisers, (c) => c.categorise!(items)) }
      : {}),
    // Task 9.4: present only when at least one client has them, so "no client can read images" stays visible (media/read.ts canReadImages).
    ...(structurers.length > 0
      ? { structured: (system: string, user: string) => firstAnswer(structurers, (c) => c.structured!(system, user)) }
      : {}),
    ...(readers.length > 0
      ? { vision: (images: VisionImage[], system: string) => firstAnswer(readers, (c) => c.vision!(images, system)) }
      : {}),
  };
}

/**
 * Images reach a model only when MEDIA_ENABLED=1 (BUILD-LOOP-RESUME-4 privacy lines): without it the client has no `vision` at all,
 * a second lock behind the routes, which never fetch a picture with the flag off. FAIL-SAFE: unset or anything but '1' = no vision.
 */
export function withMediaGate(llm: LlmClient, env: Env): LlmClient {
  if (featureOn(env, 'MEDIA_ENABLED') || typeof llm.vision !== 'function') return llm;
  const { vision: _vision, ...rest } = llm;
  return rest;
}

/**
 * Unset LLM_PROVIDERS: ONE provider, OpenAI if its key is set, else Claude, else Gemini, else Grok, with no
 * fallback (exactly what the product branch did). LLM_PROVIDERS="openai,gemini" (valid names,
 * in order) turns on the fallback chain. Null when no listed provider has a key (the router then
 * uses rules and templates only). A set but unusable LLM_PROVIDERS warns once and counts as unset.
 */
export function createLlm(
  env: Env, fetchImpl?: typeof fetch, warn: (line: string) => void = (line) => console.warn(structuredLine(line, new Date().toISOString(), { level: 'warn', area: 'llm' })),
  /** Guardrails B5 (brain/modelQuota.ts): every provider request first passes the gate (service ceiling, provider pause). Absent: as before. */
  gate?: ProviderGate,
): LlmClient | null {
  const raw = env.LLM_PROVIDERS?.trim();
  const explicit = raw ? explicitProviders(env) : null;
  if (raw && explicit === null) {
    // The value is echoed only as plain names (src/log.ts safeEcho): a key pasted into this variable by mistake must never reach a log.
    warn(`LLM_PROVIDERS="${safeEcho(raw)}" has no valid provider name (use claude, openai, gemini, xai, comma separated); using the default: one provider, OpenAI first.`);
  }
  // Hardening D8 (OPS-10): each provider has its own breaker (brain/llmUsage.ts breakerLlm), so an outage costs one minute on the next
  // provider or the rules instead of a full timeout on every message.
  const clients = configuredProviders(env)
    .map((p) => {
      const c = build(p, env, fetchImpl, gate);
      if (!c) return null;
      // With a gate (the live server), guardrails B5 owns pausing a provider: it reads the status (401/402 an hour; 403/429 a minute,
      // only from two senders), so one person's refused texts never switch a provider off for everyone. Hardening D8's breaker counts
      // every empty answer whoever caused it, so it is used only where there is no gate. (Hardening round 2: the gate now also counts 5xx and no answer.)
      return gate ? gatedClient(c, p, gate) : breakerLlm(c, { name: p, log: warn });
    })
    .filter((c): c is LlmClient => c !== null);
  const unconfirmed = unconfirmedProviders(env);
  if (unconfirmed.length > 0) {
    // One line, names only (safeEcho): a key is never echoed. With no confirmed provider left, rules and templates answer everything.
    warn(`Model provider ${safeEcho(unconfirmed.join(', '))}: not confirmed, not used (PROVIDER_GUARD=1, CONFIRMED_PROVIDERS).${clients.length === 0 ? ' No model is used (rules and templates only).' : ''}`);
  }
  if (explicit && clients.length === 0 && !explicit.some((p) => unconfirmed.includes(p))) {
    // A valid list whose providers have no key: the model is off, and the rules and templates answer everything.
    warn(`LLM_PROVIDERS lists only ${explicit.join(', ')}, and no key is set for ${explicit.length === 1 ? 'it' : 'them'}, so no model is used (rules and templates only). Set the key, or change LLM_PROVIDERS.`);
  }
  if (clients.length === 0) return null;
  return withMediaGate(clients.length === 1 ? clients[0] : chainLlm(clients), env);
}

export interface FakeLlmScript {
  /** A fixed result, or a function of the text. null = "the model gave nothing useful". */
  classify?: IntentResult | null | ((text: string, ctx: ChatContext) => IntentResult | null);
  reply?: string | null | ((text: string, ctx: ChatContext) => string | null);
  /** Task 9.4. Set = the fake HAS `structured` (a fixed JSON value, or a function); unset = it has none, like a client without it. */
  structured?: unknown | ((system: string, user: string) => unknown);
  /** Task 9.4. Set = the fake HAS `vision` (a fixed JSON value, or a function); unset = it cannot read images (like no key). */
  vision?: unknown | ((images: VisionImage[], system: string) => unknown);
}

/** Scripted stand-in for tests. Records every call so a test can assert what was (not) asked. */
export class FakeLlm implements LlmClient {
  classifyCalls: { text: string; ctx: ChatContext }[] = [];
  replyCalls: { text: string; ctx: ChatContext }[] = [];
  structuredCalls: { system: string; user: string }[] = [];
  visionCalls: { images: VisionImage[]; system: string }[] = [];
  structured?: (system: string, user: string) => Promise<unknown | null>;
  vision?: (images: VisionImage[], system: string) => Promise<unknown | null>;

  constructor(public script: FakeLlmScript = {}) {
    // Only a script that names them gives the fake these methods, so an existing FakeLlm stays a client that cannot read images.
    if ('structured' in script) {
      this.structured = async (system, user) => {
        this.structuredCalls.push({ system, user });
        const s = this.script.structured;
        const out = typeof s === 'function' ? (s as (a: string, b: string) => unknown)(system, user) : s;
        return out === undefined ? null : out;
      };
    }
    if ('vision' in script) {
      this.vision = async (images, system) => {
        this.visionCalls.push({ images, system });
        const s = this.script.vision;
        const out = typeof s === 'function' ? (s as (a: VisionImage[], b: string) => unknown)(images, system) : s;
        return out === undefined ? null : out;
      };
    }
  }

  async classify(text: string, ctx: ChatContext): Promise<IntentResult | null> {
    this.classifyCalls.push({ text, ctx });
    const s = this.script.classify;
    if (s === undefined) return null;
    return typeof s === 'function' ? s(text, ctx) : s;
  }

  async reply(text: string, ctx: ChatContext): Promise<string | null> {
    this.replyCalls.push({ text, ctx });
    const s = this.script.reply;
    if (s === undefined) return null;
    return typeof s === 'function' ? s(text, ctx) : s;
  }
}
