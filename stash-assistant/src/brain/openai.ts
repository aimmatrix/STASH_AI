// OpenAI Chat Completions behind the LlmClient interface. No SDK: one fetch, like gemini.ts.
// Both calls return null on timeout, network error, a non-2xx reply, a refusal or
// unusable output. The key is only sent as a header and never logged.
import type { LlmClient } from '../types';
import { buildClassifySystemPrompt, buildReplySystemPrompt, parseClassification } from './prompt';

export const DEFAULT_OPENAI_MODEL = 'gpt-5-mini';
export const DEFAULT_OPENAI_TIMEOUT_MS = 12000;
export const OPENAI_URL = 'https://api.openai.com/v1/chat/completions';

export interface OpenAiOptions {
  apiKey: string;
  model: string;
  /** Sent as reasoning_effort when set (e.g. 'minimal' or 'low'); '' leaves it out. */
  reasoningEffort?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

interface ChatResponse { choices?: { message?: { content?: unknown; refusal?: unknown }; finish_reason?: unknown }[] }

export function createOpenAiClient(o: OpenAiOptions): LlmClient {
  const timeoutMs = o.timeoutMs ?? DEFAULT_OPENAI_TIMEOUT_MS;
  const effort = o.reasoningEffort ?? 'low';

  async function call(system: string, user: string, json: boolean): Promise<string | null> {
    const fetchImpl = o.fetchImpl ?? fetch;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchImpl(OPENAI_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${o.apiKey}` },
        body: JSON.stringify({
          model: o.model,
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
          max_completion_tokens: 2000, // reasoning tokens count here too
          ...(effort ? { reasoning_effort: effort } : {}),
          ...(json ? { response_format: { type: 'json_object' } } : {}),
        }),
        signal: controller.signal,
      });
      if (!res.ok) return null;
      const body = (await res.json()) as ChatResponse;
      const choice = body?.choices?.[0];
      if (!choice || choice.message?.refusal || choice.finish_reason === 'length') return null;
      const text = choice.message?.content;
      return typeof text === 'string' && text.trim() !== '' ? text.trim() : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    async classify(text, ctx) {
      const out = await call(buildClassifySystemPrompt(ctx), text, true);
      return out === null ? null : parseClassification(out);
    },
    async reply(text, ctx) {
      return call(buildReplySystemPrompt(ctx), text, false);
    },
  };
}
