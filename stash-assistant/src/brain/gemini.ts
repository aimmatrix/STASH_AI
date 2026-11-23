// Gemini REST client behind the LlmClient interface (PLAN.md section 1.3). No SDK: one fetch.
// Both calls return null on timeout, network error, a non-2xx reply or unusable output,
// and the router then uses a template. The API key is only ever sent as a header and
// is never logged.
import type { CategoriseItem, LlmCallKind, LlmClient, LlmUsage, VisionImage } from '../types';
import { countOp } from '../opsCounters';
import { STRUCTURED_MAX_TOKENS, VISION_MAX_TOKENS, VISION_TIMEOUT_MS, VISION_USER_TEXT, parseModelJson, sendableImages, toBase64 } from '../media/vision';
import {
  CATEGORISE_PROMPT, buildClassifySystemPrompt, buildReplySystemPrompt, parseCategorisation, parseClassification, replyUserText, userTextForModel,
} from './prompt';
import { assertModelSafe, type ModelCallKind } from './modelSafe';
import { estimateUsage } from './modelPrices';
import { noteModelFailure } from './modelOutcome';

// The prompt text lives in prompt.ts (shared by every provider); these re-exports keep the old import path working.
export {
  CATEGORISE_PROMPT, CLASSIFY_PROMPT, SYSTEM_PROMPT, buildClassifySystemPrompt, buildReplySystemPrompt, contextForPrompt,
  parseCategorisation, parseClassification,
} from './prompt';

/**
 * The model used when GEMINI_MODEL is unset. gemini-2.5-flash (the old default) is deprecated and from 1 Dec 2026 every request to it
 * is rerouted to gemini-3.5-flash-lite, which refuses the old thinkingBudget field; gemini-2.5-flash-lite is closed to new users.
 * gemini-3.1-flash-lite is the cheapest current model ($0.25 / 1M input, $1.50 / 1M output, checked 19 Nov 2026) and shuts down
 * 7 May 2027. The mobile app's own Gemini calls (supabase/functions) choose their model separately; this one does not follow them.
 */
export const DEFAULT_MODEL = 'gemini-3.1-flash-lite';
export const DEFAULT_TIMEOUT_MS = 8000;
/**
 * The safety net's extra room: a request a model refused with 400 is sent once more with no thinkingConfig and no temperature, so the
 * model thinks as its own default says, and its thought tokens count against maxOutputTokens. This much more keeps the answer whole.
 */
export const PLAIN_RETRY_EXTRA_TOKENS = 1024;
/**
 * Production readiness (review R3-8): a 429, a 5xx or no HTTP answer at all (a network failure) is sent once more after this pause, INSIDE
 * the same per-call wait (never after our own timeout), and through the provider gate like any request (allowRetry), so it is counted
 * against the service's day and skipped when the provider is paused. Only the final status is told to the gate.
 */
export const TRANSIENT_RETRY_DELAY_MS = 400;
/** The statuses worth one more try: rate limited, or the provider's own failure. */
export const isTransientStatus = (status: number): boolean => status === 429 || status >= 500;

/** The characters (text parts) and images a request sends, for an estimate when the call is cut off by our timeout (R3-16). */
function sentSize(system: string, user: string | unknown[]): { chars: number; images: number } {
  if (typeof user === 'string') return { chars: system.length + user.length, images: 0 };
  let chars = system.length;
  let images = 0;
  for (const p of user) {
    const part = p as { text?: unknown; inlineData?: unknown };
    if (part?.inlineData) images += 1;
    else if (typeof part?.text === 'string') chars += part.text.length;
  }
  return { chars, images };
}

/** GEMINI_THINKING: the levels a 3.x model takes, plus "off" (thinkingBudget 0) and "none" (no thinkingConfig sent). */
const THINKING_LEVELS = ['minimal', 'low', 'medium', 'high'] as const;
export type GeminiThinking = { thinkingBudget: 0 } | { thinkingLevel: (typeof THINKING_LEVELS)[number] } | null;

/** The id without a "models/" prefix, lower case, so "models/Gemini-2.5-flash" is read as gemini-2.5-flash. */
const bareModel = (model: string): string => model.trim().toLowerCase().replace(/^models\//, '');
/** gemini-2.5, gemini-2.5-flash, gemini-2.5-flash-lite-preview-..., but not gemini-2.50. */
const family = (model: string, version: string): boolean => {
  const m = bareModel(model);
  return m === `gemini-${version}` || m.startsWith(`gemini-${version}-`);
};

/**
 * The thinkingConfig to send for `model`, or null to send none. Measured against the live API on 19 Nov 2026:
 *  - gemini-2.5.x refuses thinkingLevel (400) and takes thinkingBudget 0 (no thinking at all).
 *  - gemini-3.5-flash-lite refuses thinkingBudget 0 (400); 3.1-flash-lite takes either. Both spend no thought tokens on "minimal".
 *  - gemini-3.8's lowest level is "low".
 * Every other id ("-latest" aliases, ids we have not seen) gets "minimal": thought tokens bill as output and share maxOutputTokens, so
 * the least thinking a model allows is the cheapest and the least likely to cut the answer off. Never both fields at once.
 * `override` is GEMINI_THINKING: minimal / low / medium / high, "off" (thinkingBudget 0) or "none" (no field); anything else is ignored.
 */
export function geminiThinkingFor(model: string, override?: string): GeminiThinking {
  const o = override?.trim().toLowerCase();
  if (o === 'none') return null;
  if (o === 'off') return { thinkingBudget: 0 };
  if (o && (THINKING_LEVELS as readonly string[]).includes(o)) return { thinkingLevel: o as (typeof THINKING_LEVELS)[number] };
  if (family(model, '2.5')) return { thinkingBudget: 0 };
  if (family(model, '3.8')) return { thinkingLevel: 'low' };
  return { thinkingLevel: 'minimal' };
}

/**
 * The temperature to send for `model`, or undefined for none. Google documents temperature as ignored on 3.5-flash-lite and 3.6 and
 * to be refused by future generations, so it goes only to the two families known to use it.
 */
export function geminiTemperatureFor(model: string): number | undefined {
  return family(model, '2.5') || family(model, '3.1') ? 0.3 : undefined;
}

interface GeminiPart { text?: unknown; thought?: unknown }
interface GeminiResponse {
  candidates?: { content?: { parts?: GeminiPart[] }; finishReason?: unknown }[];
  promptFeedback?: { blockReason?: unknown };
  usageMetadata?: Record<string, unknown>;
}

/**
 * The token counts of an answer (usageMetadata), or null when it carries none. promptTokenCount already includes the cached part;
 * thoughtsTokenCount bills as output. A count that is missing or not a whole number reads as 0.
 */
export function geminiUsage(body: unknown): Omit<LlmUsage, 'kind' | 'model'> | null {
  const u = (body as GeminiResponse | null)?.usageMetadata;
  if (!u || typeof u !== 'object') return null;
  const n = (v: unknown): number => (typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : 0);
  return { input: n(u.promptTokenCount), cached: n(u.cachedContentTokenCount), output: n(u.candidatesTokenCount), thought: n(u.thoughtsTokenCount) };
}

/**
 * The answer's text, or null when it must not be used. Every part that has text and is not a thought, joined (a model may split an
 * answer across parts). A blocked prompt, no candidate, or a finishReason other than STOP (MAX_TOKENS, SAFETY, RECITATION, ...) is
 * null for every kind of call: a cut-off sentence must never reach a person and cut-off JSON must never be parsed leniently. Each is
 * counted (opsCounters), numbers only. A candidate with no finishReason at all is read as finished (the API sets one on every
 * non-streamed answer; refusing on its absence would silence a model that leaves it out without saying why).
 */
export function geminiAnswerText(body: unknown): string | null {
  const b = (body ?? {}) as GeminiResponse;
  if (b.promptFeedback?.blockReason !== undefined && b.promptFeedback?.blockReason !== null) { countOp('modelBlocked'); return null; }
  const c = Array.isArray(b.candidates) ? b.candidates[0] : undefined;
  if (!c) { countOp('modelBlocked'); return null; }
  if (c.finishReason !== undefined && c.finishReason !== 'STOP') {
    countOp(c.finishReason === 'MAX_TOKENS' ? 'modelCutOff' : 'modelStopped');
    return null;
  }
  const parts = Array.isArray(c.content?.parts) ? c.content!.parts! : [];
  const text = parts.filter((p) => p && p.thought !== true && typeof p.text === 'string').map((p) => p.text as string).join('');
  return text.trim() !== '' ? text : null;
}

export function createGeminiClient(o: {
  apiKey: string; model: string; fetchImpl?: typeof fetch; timeoutMs?: number;
  /** The wait for an image call (task 9.4). Default VISION_TIMEOUT_MS. */
  visionTimeoutMs?: number;
  /** GEMINI_REPLY_MODEL: the model for `reply` only. Unset: `model`. */
  replyModel?: string;
  /** GEMINI_VISION_MODEL: the model for `vision` only. Unset: `model`. */
  visionModel?: string;
  /** GEMINI_THINKING (geminiThinkingFor). Unset: chosen by the model id. */
  thinking?: string;
  /** Guardrails B5: told the HTTP status of an answer that is not 2xx (the status only), as openai.ts onStatus. */
  onStatus?: (status: number) => void;
  /**
   * Asked before the safety net's second request (llm.ts passes the provider gate's allow), so it is counted against the service's
   * day like any provider request and is skipped when the provider is paused or the day is used up. Absent: always allowed.
   */
  allowRetry?: () => boolean;
  /**
   * Told the token counts of every answer that carries them (numbers and the model id; never text), for the operator's per-call line
   * and daily totals (llm.ts). A listener that throws is ignored: metering never changes an answer.
   */
  onUsage?: (usage: LlmUsage) => void;
  /** The pause before the one retry after a 429 / 5xx / no answer. Default TRANSIENT_RETRY_DELAY_MS; tests pass 0. */
  retryDelayMs?: number;
}): LlmClient {
  const timeoutMs = o.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const retryDelayMs = Math.max(0, o.retryDelayMs ?? TRANSIENT_RETRY_DELAY_MS);
  const urlFor = (model: string) => `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  /** Models that refused our thinking or temperature settings with 400 and then answered without them: this client sends them none. */
  const plainModels = new Set<string>();

  /** `user` is the user turn: text, or (vision, task 9.4) a list of parts with the images as inlineData base64. */
  async function call(meter: LlmCallKind, kind: ModelCallKind, model: string, rawSystem: string, rawUser: string | unknown[], json: boolean, maxOutputTokens = 300, waitMs = timeoutMs): Promise<string | null> {
    // Security run S2.2: the one choke point (modelSafe.ts). In strict mode (tests) an unsafe payload throws: no request, null.
    let system: string; let user: string | unknown[];
    try { ({ system, user } = assertModelSafe({ kind, system: rawSystem, user: rawUser })); } catch { return null; }
    const fetchImpl = o.fetchImpl ?? fetch;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Hardening round 2: a request that never answered (our timeout, or a network failure) is told to the gate as status 0
    // (modelQuota.ts NO_ANSWER_STATUS), once, so a provider that is down is paused like one answering 5xx. Only the FINAL status of a
    // call is told: a 400 the safety net then answers is not, so the gate sees one outcome per call.
    let told = false;
    const tell = (status: number): void => { if (told) return; told = true; try { o.onStatus?.(status); } catch { /* a listener never changes the answer */ } };
    const noAnswer = (): void => tell(0);
    // R3-16: a request still out when our timeout fires may be billed by the provider, yet no usage block ever reaches us. It is charged
    // once at the estimate (characters sent, the most output allowed), like an answer that reports no tokens (modelPrices.ts estimateUsage).
    let inFlightMax: number | null = null;
    const chargeAbandoned = (): void => {
      if (inFlightMax === null || !o.onUsage) return;
      try { o.onUsage(estimateUsage({ kind: meter, model, ...sentSize(system, user), maxOutput: inFlightMax })); } catch { /* metering never changes an answer */ }
    };
    const timedOut = new Promise<null>((resolve) => {
      timer = setTimeout(() => { noAnswer(); noteModelFailure(); chargeAbandoned(); controller.abort(); resolve(null); }, waitMs);
    });
    const send = (plain: boolean): Promise<Response> => {
      const thinking = plain ? null : geminiThinkingFor(model, o.thinking);
      const temperature = plain ? undefined : geminiTemperatureFor(model);
      return fetchImpl(urlFor(model), {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': o.apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: typeof user === 'string' ? [{ text: user }] : user }],
          generationConfig: {
            ...(temperature !== undefined ? { temperature } : {}),
            maxOutputTokens: plain ? maxOutputTokens + PLAIN_RETRY_EXTRA_TOKENS : maxOutputTokens,
            ...(thinking ? { thinkingConfig: thinking } : {}),
            ...(json ? { responseMimeType: 'application/json' } : {}),
          },
          // Every request, every kind: personal money data and receipt photos. `store: false` is generateContent's documented request
          // field that takes precedence over the project's logging setting (a project made on or after 26 Oct 2026 logs requests for
          // 55 days by default), so this request is opted out of Google's request logging. That is all it promises.
          store: false,
        }),
        signal: controller.signal,
      });
    };
    /** One request. null: no HTTP answer (a network failure). Our own abort is thrown on, to the catch below. */
    const attempt = async (plain: boolean): Promise<Response | null> => {
      inFlightMax = plain ? maxOutputTokens + PLAIN_RETRY_EXTRA_TOKENS : maxOutputTokens;
      try {
        return await send(plain);
      } catch (err) {
        if (controller.signal.aborted) throw err;
        return null;
      } finally {
        inFlightMax = null;
      }
    };
    const run = (async (): Promise<string | null> => {
      let plain = plainModels.has(model);
      let res = await attempt(plain);
      if (res && res.status === 400 && !plain) {
        // The safety net for the next model change: a model that refuses a generationConfig field (3.5-flash-lite and thinkingBudget,
        // 2.5 and thinkingLevel) answers 400 to every request. One more try without those fields, inside the same timeout, and through
        // the provider gate like any request; when it answers, this model is sent plain from now on (no failed first request each time).
        countOp('modelRetries');
        if (o.allowRetry && !o.allowRetry()) { tell(res.status); noteModelFailure(); return null; }
        plain = true;
        res = await attempt(true);
        if (res?.ok) plainModels.add(model);
      }
      if ((res === null || isTransientStatus(res.status)) && !controller.signal.aborted) {
        // R3-8: one more try after a 429, a 5xx or no answer, inside the same wait and through the gate. Never after our timeout (the
        // race below has then already answered null and the request was aborted).
        if (o.allowRetry && !o.allowRetry()) { if (res) tell(res.status); else noAnswer(); noteModelFailure(); return null; }
        countOp('modelRetriesTransient');
        if (retryDelayMs > 0) await new Promise((r) => setTimeout(r, retryDelayMs));
        if (controller.signal.aborted) return null;
        res = await attempt(plain);
      }
      if (res === null) { noAnswer(); noteModelFailure(); return null; }
      tell(res.status);
      if (!res.ok) { noteModelFailure(); return null; }
      const body: unknown = await res.json();
      // Tokens are billed for an answer whatever its finishReason, so they are told before the answer is judged.
      if (o.onUsage) {
        try {
          const u = geminiUsage(body);
          if (u) o.onUsage({ kind: meter, model, ...u });
        } catch { /* metering never changes an answer */ }
      }
      return geminiAnswerText(body);
    })().catch(() => { if (!controller.signal.aborted) noAnswer(); return null; });
    try {
      return await Promise.race([run, timedOut]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  const replyModel = o.replyModel?.trim() || o.model;
  const visionModel = o.visionModel?.trim() || o.model;
  return {
    async classify(text, ctx) {
      const out = await call('classify', 'chat', o.model, buildClassifySystemPrompt(ctx), userTextForModel(text, ctx), true);
      return out === null ? null : parseClassification(out);
    },
    async reply(text, ctx) {
      const out = await call('reply', 'chat', replyModel, buildReplySystemPrompt(ctx), replyUserText(text, ctx), false);
      return out === null ? null : out.trim();
    },
    async categorise(items: CategoriseItem[]) {
      if (items.length === 0) return [];
      // A batch is slower than a chat reply and runs while the user waits for the digest, not mid-chat.
      const out = await call('categorise', 'categorise', o.model, CATEGORISE_PROMPT, JSON.stringify({ items }), true, 60 * items.length + 200, 30_000);
      return out === null ? null : parseCategorisation(out);
    },
    // Task 9.4: JSON out, the caller validates. Any failure (timeout, non-2xx, empty, not JSON) is null.
    async structured(system: string, user: string) {
      const out = await call('structured', 'json', o.model, system, user, true, STRUCTURED_MAX_TOKENS);
      return out === null ? null : parseModelJson(out);
    },
    // Task 9.4: the images go as inlineData base64 inside this one request, in memory; nothing else is kept.
    async vision(images: VisionImage[], system: string) {
      const usable = sendableImages(images);
      if (usable.length === 0) return null;
      const parts = [
        ...usable.map((i) => ({ inlineData: { mimeType: i.contentType, data: toBase64(i.bytes) } })),
        { text: VISION_USER_TEXT },
      ];
      const out = await call('vision', 'vision', visionModel, system, parts, true, VISION_MAX_TOKENS, o.visionTimeoutMs ?? VISION_TIMEOUT_MS);
      return out === null ? null : parseModelJson(out);
    },
  };
}
