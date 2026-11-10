// LLM entry points: createLlm (null without any key, so the rules-only path is the
// default) and a scripted FakeLlm for tests. Nothing here touches the network
// unless a provider client is built with a real fetch.
import type { CategoriseItem, ChatContext, IntentResult, LlmClient } from '../types';
import { DEFAULT_CLAUDE_MODEL, createClaudeClient } from './claude';
import { DEFAULT_MODEL, createGeminiClient } from './gemini';
import { DEFAULT_OPENAI_MODEL, createOpenAiClient } from './openai';

export type { LlmClient } from '../types';

export type Provider = 'claude' | 'openai' | 'gemini';
/**
 * Default order when LLM_PROVIDERS is unset. OpenAI stays first because the owner chose
 * gpt-4o-mini for wording and every existing setup already runs on it; Claude and Gemini
 * are the fall-throughs. A lone key always selects its own provider. LLM_PROVIDERS overrides.
 */
export const DEFAULT_PROVIDER_ORDER: Provider[] = ['openai', 'claude', 'gemini'];
type Env = Record<string, string | undefined>;

const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const;

function build(p: Provider, env: Env, fetchImpl?: typeof fetch): LlmClient | null {
  const f = fetchImpl ? { fetchImpl } : {};
  if (p === 'claude') {
    const apiKey = env.ANTHROPIC_API_KEY?.trim();
    if (!apiKey) return null;
    const e = env.ANTHROPIC_EFFORT?.trim() as (typeof EFFORTS)[number] | undefined;
    return createClaudeClient({
      apiKey,
      model: env.ANTHROPIC_MODEL?.trim() || DEFAULT_CLAUDE_MODEL,
      ...(e && EFFORTS.includes(e) ? { effort: e } : {}),
      ...f,
    });
  }
  if (p === 'openai') {
    const apiKey = env.OPENAI_API_KEY?.trim();
    if (!apiKey) return null;
    return createOpenAiClient({
      apiKey,
      model: env.OPENAI_MODEL?.trim() || DEFAULT_OPENAI_MODEL,
      ...(env.OPENAI_REASONING_EFFORT !== undefined ? { reasoningEffort: env.OPENAI_REASONING_EFFORT.trim() } : {}),
      ...f,
    });
  }
  const apiKey = env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return createGeminiClient({ apiKey, model: env.GEMINI_MODEL?.trim() || DEFAULT_MODEL, ...f });
}

/** LLM_PROVIDERS="claude,openai" picks and orders providers; unknown names are ignored. */
export function providerOrder(env: Env): Provider[] {
  const raw = env.LLM_PROVIDERS?.trim();
  if (!raw) return DEFAULT_PROVIDER_ORDER;
  const picked = raw.split(',').map((s) => s.trim().toLowerCase())
    .filter((s): s is Provider => (DEFAULT_PROVIDER_ORDER as string[]).includes(s));
  return [...new Set(picked)];
}

/** Which providers have a key, in the order they are tried (for start-up logs; no secrets). */
export function configuredProviders(env: Env): Provider[] {
  return providerOrder(env).filter((p) => build(p, env) !== null);
}

/** Tries each client in turn; the first non-null answer wins. categorise is offered only when a client has it. */
export function chainLlm(clients: LlmClient[]): LlmClient {
  const categorisers = clients.filter((c) => typeof c.categorise === 'function');
  return {
    async classify(text, ctx) {
      for (const c of clients) {
        const out = await c.classify(text, ctx);
        if (out !== null) return out;
      }
      return null;
    },
    async reply(text, ctx) {
      for (const c of clients) {
        const out = await c.reply(text, ctx);
        if (out !== null) return out;
      }
      return null;
    },
    ...(categorisers.length > 0
      ? {
        async categorise(items: CategoriseItem[]) {
          for (const c of categorisers) {
            const out = await c.categorise!(items);
            if (out !== null) return out;
          }
          return null;
        },
      }
      : {}),
  };
}

/**
 * Every provider with a key, chained in LLM_PROVIDERS order (default OpenAI, then
 * Claude, then Gemini), or null when none has a key (the router then uses rules and
 * templates only). With one key that provider is used directly, as before.
 */
export function createLlm(env: Env, fetchImpl?: typeof fetch): LlmClient | null {
  const clients = providerOrder(env)
    .map((p) => build(p, env, fetchImpl))
    .filter((c): c is LlmClient => c !== null);
  if (clients.length === 0) return null;
  return clients.length === 1 ? clients[0] : chainLlm(clients);
}

export interface FakeLlmScript {
  /** A fixed result, or a function of the text. null = "the model gave nothing useful". */
  classify?: IntentResult | null | ((text: string, ctx: ChatContext) => IntentResult | null);
  reply?: string | null | ((text: string, ctx: ChatContext) => string | null);
}

/** Scripted stand-in for tests. Records every call so a test can assert what was (not) asked. */
export class FakeLlm implements LlmClient {
  classifyCalls: { text: string; ctx: ChatContext }[] = [];
  replyCalls: { text: string; ctx: ChatContext }[] = [];

  constructor(public script: FakeLlmScript = {}) {}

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
