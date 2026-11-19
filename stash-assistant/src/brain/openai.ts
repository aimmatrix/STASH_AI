// OpenAI (ChatGPT) REST client behind the same LlmClient interface as Gemini and Claude.
// Same prompts (brain/prompt.ts), same rules: every call returns null on timeout, network
// error, a non-2xx reply, a refusal, a cut-off answer or unusable output, and the router
// (or the next provider in the chain) then takes over. The API key only ever goes in the
// Authorization header and is never logged.
import type { CategoriseItem, LlmCallKind, LlmClient, LlmUsage, VisionImage } from '../types';
import { estimateUsage } from './modelPrices';
import { DEFAULT_TIMEOUT_MS } from './gemini';
import { assertModelSafe, type ModelCallKind } from './modelSafe';
import { STRUCTURED_MAX_TOKENS, VISION_MAX_TOKENS, VISION_TIMEOUT_MS, VISION_USER_TEXT, parseModelJson, sendableImages, toBase64 } from '../media/vision';
import {
  CATEGORISE_PROMPT, buildClassifySystemPrompt, buildReplySystemPrompt, parseCategorisation, parseClassification, userTextForModel,
} from './prompt';

/** Same model the app's AI fallback uses. */
export const DEFAULT_OPENAI_MODEL = 'gpt-4o-mini';
export const OPENAI_URL = 'https://api.openai.com/v1/chat/completions';
/** Reasoning models (gpt-5, o-series) think before they answer, so they get a longer wait. */
export const DEFAULT_OPENAI_REASONING_TIMEOUT_MS = 12000;
/** Extra output tokens a reasoning model needs for its thinking; they count against max_completion_tokens. */
const REASONING_TOKEN_HEADROOM = 1700;

export interface OpenAiOptions {
  apiKey: string;
  model: string;
  /** Internal OpenAI-compatible provider endpoint; never read from chat input. */
  endpoint?: string;
  /**
   * Sent as reasoning_effort, for reasoning models only (a chat model such as gpt-4o-mini rejects
   * it, so it is ignored there). Only minimal, low, medium or high are sent; anything else falls
   * back to 'low'. '' leaves it out.
   */
  reasoningEffort?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  /** The wait for an image call (task 9.4). Default VISION_TIMEOUT_MS. */
  visionTimeoutMs?: number;
  /**
   * P1/P2 audit (PROVIDER_GUARD=1 only, set by llm.ts for OpenAI's own endpoint): send `store: false`, the per-request "do not store"
   * field OpenAI documents for /v1/chat/completions (its documented default is false; sent so no account default can change it). Never
   * for xAI: its chat completions endpoint documents no such field.
   */
  noStore?: boolean;
  /**
   * Guardrails B5: told the HTTP status of every answer, 2xx included (the status only: never the body, the key or the text), so the
   * model guard can leave this provider alone after a 401 / 402, or a run of 403 / 429 (brain/modelQuota.ts). Absent: nothing is told.
   */
  onStatus?: (status: number) => void;
  /**
   * Finish build (19 Nov): told each answer's token counts (the `usage` block; none: worked out from the request, modelPrices.ts
   * estimateUsage), for the per-call log line and the spend caps (llm.ts). A listener that throws is ignored.
   */
  onUsage?: (usage: LlmUsage) => void;
}

interface ChatResponse { choices?: { message?: { content?: unknown; refusal?: unknown }; finish_reason?: unknown }[]; usage?: Record<string, unknown> }

/**
 * Finish build (19 Nov): the token counts of an OpenAI-compatible answer (OpenAI and xAI): prompt_tokens (the cached part,
 * prompt_tokens_details.cached_tokens, is inside it) and completion_tokens (reasoning tokens, completion_tokens_details.reasoning_tokens,
 * are inside it and shown as thought). Null when the answer carries no usage block. A count that is missing or not a whole number reads as 0.
 */
export function openAiUsage(body: unknown): Omit<LlmUsage, 'kind' | 'model'> | null {
  const u = (body as ChatResponse | null)?.usage;
  if (!u || typeof u !== 'object') return null;
  const n = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
  const sub = (o: unknown, k: string): unknown => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined);
  const completion = n(u.completion_tokens);
  const thought = Math.min(completion, n(sub(u.completion_tokens_details, 'reasoning_tokens')));
  const input = n(u.prompt_tokens);
  return { input, cached: Math.min(input, n(sub(u.prompt_tokens_details, 'cached_tokens'))), output: completion - thought, thought };
}

/** The characters a request sends (text parts), and its images, for an estimate when the answer reports no tokens. */
function sentSize(system: string, user: string | unknown[]): { chars: number; images: number } {
  if (typeof user === 'string') return { chars: system.length + user.length, images: 0 };
  let chars = system.length;
  let images = 0;
  for (const p of user) {
    const part = p as { type?: unknown; text?: unknown };
    if (part?.type === 'image_url') images += 1;
    else if (typeof part?.text === 'string') chars += part.text.length;
  }
  return { chars, images };
}

const EFFORTS = ['minimal', 'low', 'medium', 'high'];

/** gpt-5*, o1, o3 ...: models that accept reasoning_effort and reject a custom temperature. */
const isReasoningModel = (model: string): boolean => /^(gpt-5|o\d)/i.test(model.trim());

export function createOpenAiClient(o: OpenAiOptions): LlmClient {
  const reasoning = isReasoningModel(o.model);
  const timeoutMs = o.timeoutMs ?? (reasoning ? DEFAULT_OPENAI_REASONING_TIMEOUT_MS : DEFAULT_TIMEOUT_MS);
  const asked = o.reasoningEffort?.trim().toLowerCase();
  const effort = !reasoning || asked === '' ? '' : asked !== undefined && EFFORTS.includes(asked) ? asked : 'low';

  /** `user` is the user turn: text, or (vision, task 9.4) a list of content parts with the images as base64 data URLs. */
  async function call(meter: LlmCallKind, kind: ModelCallKind, rawSystem: string, rawUser: string | unknown[], json: boolean, maxTokens = 300, waitMs = timeoutMs): Promise<string | null> {
    // Security run S2.2: the one choke point (modelSafe.ts). In strict mode (tests) an unsafe payload throws: no request, null.
    let system: string; let user: string | unknown[];
    try { ({ system, user } = assertModelSafe({ kind, system: rawSystem, user: rawUser })); } catch { return null; }
    const fetchImpl = o.fetchImpl ?? fetch;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Hardening round 2: a request that never answered (our timeout, or a network failure) is told to the gate as status 0
    // (modelQuota.ts NO_ANSWER_STATUS), once, so a provider that is down is paused like one answering 5xx.
    let told = false;
    const noAnswer = (): void => { if (told) return; told = true; try { o.onStatus?.(0); } catch { /* a listener never changes the answer */ } };
    const timedOut = new Promise<null>((resolve) => {
      timer = setTimeout(() => { noAnswer(); controller.abort(); resolve(null); }, waitMs);
    });
    const maxOut = reasoning ? maxTokens + REASONING_TOKEN_HEADROOM : maxTokens;
    // Finish build (19 Nov): every 2xx answer is metered, its usage block or (none) an upper-bound estimate, before it is judged:
    // tokens are billed whatever the finish_reason.
    const meterAnswer = (body: unknown): void => {
      if (!o.onUsage) return;
      try {
        const u = openAiUsage(body);
        o.onUsage(u ? { kind: meter, model: o.model, ...u } : estimateUsage({ kind: meter, model: o.model, ...sentSize(system, user), maxOutput: maxOut }));
      } catch { /* metering never changes an answer */ }
    };
    const run = (async (): Promise<string | null> => {
      const res = await fetchImpl(o.endpoint ?? OPENAI_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${o.apiKey}` },
        body: JSON.stringify({
          model: o.model,
          messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
          ...(reasoning ? {} : { temperature: 0.3 }),
          max_completion_tokens: maxOut,
          ...(effort ? { reasoning_effort: effort } : {}),
          ...(json ? { response_format: { type: 'json_object' } } : {}),
          ...(o.noStore ? { store: false } : {}),
        }),
        signal: controller.signal,
      });
      told = true;
      try { o.onStatus?.(res.status); } catch { /* a listener never changes the answer */ }
      if (!res.ok) return null;
      let body: ChatResponse;
      try { body = (await res.json()) as ChatResponse; } catch (e) { meterAnswer(null); throw e; }
      meterAnswer(body);
      const choice = body?.choices?.[0];
      if (!choice || choice.message?.refusal || choice.finish_reason === 'length') return null;
      const text = choice.message?.content;
      return typeof text === 'string' && text.trim() !== '' ? text : null;
    })().catch(() => { if (!controller.signal.aborted) noAnswer(); return null; });
    try {
      return await Promise.race([run, timedOut]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  return {
    async classify(text, ctx) {
      const out = await call('classify', 'chat', buildClassifySystemPrompt(ctx), userTextForModel(text, ctx), true);
      return out === null ? null : parseClassification(out);
    },
    async reply(text, ctx) {
      const out = await call('reply', 'chat', buildReplySystemPrompt(ctx), userTextForModel(text, ctx), false);
      return out === null ? null : out.trim();
    },
    async categorise(items: CategoriseItem[]) {
      if (items.length === 0) return [];
      // Same prompt, token budget and 30s wait as the Gemini client: a batch runs while the user waits for the digest.
      const out = await call('categorise', 'categorise', CATEGORISE_PROMPT, JSON.stringify({ items }), true, 60 * items.length + 200, 30_000);
      return out === null ? null : parseCategorisation(out);
    },
    // Task 9.4: JSON out, the caller validates. Any failure (timeout, non-2xx, refusal, cut off, not JSON) is null.
    async structured(system: string, user: string) {
      const out = await call('structured', 'json', system, user, true, STRUCTURED_MAX_TOKENS);
      return out === null ? null : parseModelJson(out);
    },
    // Task 9.4: the images go as base64 data URLs inside this one request, in memory; nothing else is kept.
    async vision(images: VisionImage[], system: string) {
      const usable = sendableImages(images);
      if (usable.length === 0) return null;
      const parts = [
        ...usable.map((i) => ({ type: 'image_url', image_url: { url: `data:${i.contentType};base64,${toBase64(i.bytes)}` } })),
        { type: 'text', text: VISION_USER_TEXT },
      ];
      const out = await call('vision', 'vision', system, parts, true, VISION_MAX_TOKENS, o.visionTimeoutMs ?? VISION_TIMEOUT_MS);
      return out === null ? null : parseModelJson(out);
    },
  };
}
