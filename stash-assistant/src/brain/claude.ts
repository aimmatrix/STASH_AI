// Claude (Anthropic Messages API) behind the LlmClient interface, via the official SDK.
// Every call returns null on timeout, an API error, a refusal or unusable output, and
// the caller then tries the next provider or a template. The key is never logged.
// Same prompts as every other provider (brain/prompt.ts).
import Anthropic from '@anthropic-ai/sdk';
import type { CategoriseItem, LlmClient } from '../types';
import {
  CATEGORISE_PROMPT, buildClassifySystemPrompt, buildReplySystemPrompt, parseCategorisation, parseClassification, userTextForModel,
} from './prompt';

export const DEFAULT_CLAUDE_MODEL = 'claude-opus-5-5';
export const DEFAULT_CLAUDE_TIMEOUT_MS = 15000;
type Effort = 'low' | 'medium' | 'high' | 'xhigh' | 'max';

export interface ClaudeOptions {
  apiKey: string;
  model: string;
  /** Thinking depth. Short WhatsApp replies need little; 'low' keeps them quick and cheap. */
  effort?: Effort;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export function createClaudeClient(o: ClaudeOptions): LlmClient {
  const client = new Anthropic({
    apiKey: o.apiKey,
    // Explicit, so a shell's ANTHROPIC_BASE_URL (e.g. a Claude Code proxy) is never used.
    baseURL: 'https://api.anthropic.com',
    maxRetries: 0,
    timeout: o.timeoutMs ?? DEFAULT_CLAUDE_TIMEOUT_MS,
    ...(o.fetchImpl ? { fetch: o.fetchImpl } : {}),
  });

  async function call(system: string, user: string, extraTokens = 0, timeout?: number): Promise<string | null> {
    try {
      const res = await client.beta.messages.create({
        model: o.model,
        max_tokens: 2000 + extraTokens, // room for adaptive thinking plus a reply under 80 words
        output_config: { effort: o.effort ?? 'low' },
        // On a policy decline the API retries on a fallback model inside the same call.
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        system,
        messages: [{ role: 'user', content: user }],
      }, timeout ? { timeout } : undefined);
      if (res.stop_reason === 'refusal' || res.stop_reason === 'max_tokens') return null;
      const text = res.content
        .flatMap((b) => (b.type === 'text' ? [b.text] : []))
        .join('')
        .trim();
      return text === '' ? null : text;
    } catch {
      return null;
    }
  }

  return {
    async classify(text, ctx) {
      const out = await call(buildClassifySystemPrompt(ctx), userTextForModel(text, ctx));
      return out === null ? null : parseClassification(out);
    },
    async reply(text, ctx) {
      return call(buildReplySystemPrompt(ctx), userTextForModel(text, ctx));
    },
    async categorise(items: CategoriseItem[]) {
      if (items.length === 0) return [];
      // Same prompt and 30s wait as the other clients. Tokens are 2000 (adaptive thinking) plus 60 per item, more than their 60n + 200 because Claude may think first. A batch runs while the user waits for the digest.
      const out = await call(CATEGORISE_PROMPT, JSON.stringify({ items }), 60 * items.length, 30_000);
      return out === null ? null : parseCategorisation(out);
    },
  };
}
