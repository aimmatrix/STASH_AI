// LLM entry points: createLlm (null without a key, so the rules-only path is the
// default) and a scripted FakeLlm for tests. Nothing here touches the network
// unless an OpenAI or Gemini client is built with a real fetch.
import type { ChatContext, IntentResult, LlmClient } from '../types';
import { DEFAULT_MODEL, createGeminiClient } from './gemini';
import { DEFAULT_OPENAI_MODEL, createOpenAiClient } from './openai';

export type { LlmClient } from '../types';

/**
 * OpenAI (ChatGPT) when OPENAI_API_KEY is set, else Gemini when GEMINI_API_KEY is
 * set, else null (the router then uses rules and templates only).
 */
export function createLlm(env: Record<string, string | undefined>, fetchImpl?: typeof fetch): LlmClient | null {
  const openAiKey = env.OPENAI_API_KEY?.trim();
  if (openAiKey) {
    const model = env.OPENAI_MODEL?.trim() || DEFAULT_OPENAI_MODEL;
    return createOpenAiClient({ apiKey: openAiKey, model, ...(fetchImpl ? { fetchImpl } : {}) });
  }
  const apiKey = env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  const model = env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;
  return createGeminiClient({ apiKey, model, ...(fetchImpl ? { fetchImpl } : {}) });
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
