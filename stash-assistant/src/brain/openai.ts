// OpenAI (ChatGPT) REST client behind the same LlmClient interface as Gemini.
// Same prompts, same rules: both calls return null on timeout, network error, a
// non-2xx reply or unusable output, and the router then uses a template. The API
// key only ever goes in the Authorization header and is never logged.
import type { CategoriseItem, LlmClient } from '../types';
import {
  CATEGORISE_PROMPT, CLASSIFY_PROMPT, DEFAULT_TIMEOUT_MS, buildReplySystemPrompt, contextForPrompt, parseCategorisation, parseClassification,
} from './gemini';

/** Same model the app's AI fallback uses. */
export const DEFAULT_OPENAI_MODEL = 'gpt-4o-mini';

interface ChatResponse { choices?: { message?: { content?: unknown } }[] }

export function createOpenAiClient(o: { apiKey: string; model: string; fetchImpl?: typeof fetch; timeoutMs?: number }): LlmClient {
  const timeoutMs = o.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  async function call(system: string, user: string, json: boolean, maxTokens = 300, waitMs = timeoutMs): Promise<string | null> {
    const fetchImpl = o.fetchImpl ?? fetch;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timedOut = new Promise<null>((resolve) => {
      timer = setTimeout(() => { controller.abort(); resolve(null); }, waitMs);
    });
    const run = (async (): Promise<string | null> => {
      const res = await fetchImpl('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${o.apiKey}` },
        body: JSON.stringify({
          model: o.model,
          messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
          temperature: 0.3,
          max_completion_tokens: maxTokens,
          ...(json ? { response_format: { type: 'json_object' } } : {}),
        }),
        signal: controller.signal,
      });
      if (!res.ok) return null;
      const body = (await res.json()) as ChatResponse;
      const text = body?.choices?.[0]?.message?.content;
      return typeof text === 'string' && text.trim() !== '' ? text : null;
    })().catch(() => null);
    try {
      return await Promise.race([run, timedOut]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  return {
    async classify(text, ctx) {
      const out = await call(`${CLASSIFY_PROMPT}\n\nCONTEXT:\n${JSON.stringify(contextForPrompt(ctx))}`, text, true);
      return out === null ? null : parseClassification(out);
    },
    async reply(text, ctx) {
      const out = await call(buildReplySystemPrompt(ctx), text, false);
      return out === null ? null : out.trim();
    },
    async categorise(items: CategoriseItem[]) {
      if (items.length === 0) return [];
      // Same prompt, token budget and 30s wait as the Gemini client: a batch runs while the user waits for the digest.
      const out = await call(CATEGORISE_PROMPT, JSON.stringify({ items }), true, 60 * items.length + 200, 30_000);
      return out === null ? null : parseCategorisation(out);
    },
  };
}
