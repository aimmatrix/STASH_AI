// Claude (Anthropic Messages API) behind the LlmClient interface, via the official SDK.
// Every call returns null on timeout, an API error, a refusal or unusable output, and
// the caller then tries the next provider or a template. The key is never logged.
// Same prompts as every other provider (brain/prompt.ts).
import Anthropic from '@anthropic-ai/sdk';
import type { CategoriseItem, LlmClient, VisionImage } from '../types';
import { STRUCTURED_MAX_TOKENS, VISION_MAX_TOKENS, VISION_TIMEOUT_MS, VISION_USER_TEXT, parseModelJson, sendableImages, toBase64 } from '../media/vision';
import {
  CATEGORISE_PROMPT, buildClassifySystemPrompt, buildReplySystemPrompt, parseCategorisation, parseClassification, userTextForModel,
} from './prompt';
import { assertModelSafe, type ModelCallKind } from './modelSafe';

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
  /** The wait for an image call (task 9.4). Default VISION_TIMEOUT_MS. */
  visionTimeoutMs?: number;
  /** Guardrails B5: told the HTTP status of an API error (the status only, from the SDK's error), as openai.ts onStatus. */
  onStatus?: (status: number) => void;
}

/** The image types the Messages API takes; fetch.ts only ever lets these three through. */
type ClaudeImageType = 'image/jpeg' | 'image/png' | 'image/webp';
/** A user turn: text, or (vision, task 9.4) image blocks then a text block. */
type UserTurn = string | (
  | { type: 'image'; source: { type: 'base64'; media_type: ClaudeImageType; data: string } }
  | { type: 'text'; text: string }
)[];

export function createClaudeClient(o: ClaudeOptions): LlmClient {
  const client = new Anthropic({
    apiKey: o.apiKey,
    // Explicit, so a shell's ANTHROPIC_BASE_URL (e.g. a Claude Code proxy) is never used.
    baseURL: 'https://api.anthropic.com',
    maxRetries: 0,
    timeout: o.timeoutMs ?? DEFAULT_CLAUDE_TIMEOUT_MS,
    ...(o.fetchImpl ? { fetch: o.fetchImpl } : {}),
  });

  async function call(kind: ModelCallKind, rawSystem: string, rawUser: UserTurn, extraTokens = 0, timeout?: number): Promise<string | null> {
    try {
      // Security run S2.2: the one choke point (modelSafe.ts). In strict mode (tests) an unsafe payload throws: no request, null.
      const { system, user } = assertModelSafe({ kind, system: rawSystem, user: rawUser });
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
      try { o.onStatus?.(200); } catch { /* a listener never changes the answer */ } // an answer came back: a run of failures ends
      if (res.stop_reason === 'refusal' || res.stop_reason === 'max_tokens') return null;
      const text = res.content
        .flatMap((b) => (b.type === 'text' ? [b.text] : []))
        .join('')
        .trim();
      return text === '' ? null : text;
    } catch (e) {
      // Guardrails B5: the SDK's API errors carry the HTTP status; only that number is passed on (never the message or the body).
      const status = (e as { status?: unknown } | null)?.status;
      if (typeof status === 'number') { try { o.onStatus?.(status); } catch { /* a listener never changes the answer */ } }
      // Hardening round 2: the SDK's timeout and connection errors carry no status; they are told as 0 (no answer), as openai.ts does.
      else if (e instanceof Anthropic.APIConnectionError) { try { o.onStatus?.(0); } catch { /* a listener never changes the answer */ } }
      return null;
    }
  }

  return {
    async classify(text, ctx) {
      const out = await call('chat', buildClassifySystemPrompt(ctx), userTextForModel(text, ctx));
      return out === null ? null : parseClassification(out);
    },
    async reply(text, ctx) {
      return call('chat', buildReplySystemPrompt(ctx), userTextForModel(text, ctx));
    },
    async categorise(items: CategoriseItem[]) {
      if (items.length === 0) return [];
      // Same prompt and 30s wait as the other clients. Tokens are 2000 (adaptive thinking) plus 60 per item, more than their 60n + 200 because Claude may think first. A batch runs while the user waits for the digest.
      const out = await call('categorise', CATEGORISE_PROMPT, JSON.stringify({ items }), 60 * items.length, 30_000);
      return out === null ? null : parseCategorisation(out);
    },
    // Task 9.4: JSON out (the prompt asks for JSON only; fences and words around it are tolerated), the caller validates. Null on failure.
    async structured(system: string, user: string) {
      const out = await call('json', system, user, STRUCTURED_MAX_TOKENS);
      return out === null ? null : parseModelJson(out);
    },
    // Task 9.4: the images go as base64 image blocks inside this one request, in memory; nothing else is kept.
    async vision(images: VisionImage[], system: string) {
      const usable = sendableImages(images);
      if (usable.length === 0) return null;
      const content: UserTurn = [
        ...usable.map((i) => ({ type: 'image' as const, source: { type: 'base64' as const, media_type: i.contentType as ClaudeImageType, data: toBase64(i.bytes) } })),
        { type: 'text' as const, text: VISION_USER_TEXT },
      ];
      const out = await call('vision', system, content, VISION_MAX_TOKENS, o.visionTimeoutMs ?? VISION_TIMEOUT_MS);
      return out === null ? null : parseModelJson(out);
    },
  };
}
