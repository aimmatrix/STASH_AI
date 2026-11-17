// Gemini REST client behind the LlmClient interface (PLAN.md section 1.3). No SDK: one fetch.
// Both calls return null on timeout, network error, a non-2xx reply or unusable output,
// and the router then uses a template. The API key is only ever sent as a header and
// is never logged.
import type { CategoriseItem, LlmClient, VisionImage } from '../types';
import { STRUCTURED_MAX_TOKENS, VISION_MAX_TOKENS, VISION_TIMEOUT_MS, VISION_USER_TEXT, parseModelJson, sendableImages, toBase64 } from '../media/vision';
import {
  CATEGORISE_PROMPT, buildClassifySystemPrompt, buildReplySystemPrompt, parseCategorisation, parseClassification, userTextForModel,
} from './prompt';
import { assertModelSafe, type ModelCallKind } from './modelSafe';

// The prompt text lives in prompt.ts (shared by every provider); these re-exports keep the old import path working.
export {
  CATEGORISE_PROMPT, CLASSIFY_PROMPT, SYSTEM_PROMPT, buildClassifySystemPrompt, buildReplySystemPrompt, contextForPrompt,
  parseCategorisation, parseClassification,
} from './prompt';

/** Same default as supabase/functions/_shared/geminiModel.ts DEFAULT_GEMINI_MODEL. */
export const DEFAULT_MODEL = 'gemini-2.5-flash';
export const DEFAULT_TIMEOUT_MS = 8000;

interface GeminiResponse { candidates?: { content?: { parts?: { text?: unknown }[] } }[] }

export function createGeminiClient(o: {
  apiKey: string; model: string; fetchImpl?: typeof fetch; timeoutMs?: number;
  /** The wait for an image call (task 9.4). Default VISION_TIMEOUT_MS. */
  visionTimeoutMs?: number;
  /**
   * P1/P2 audit (PROVIDER_GUARD=1 only, set by llm.ts): send `store: false`, the request-body field generateContent documents as taking
   * precedence over the project's logging setting (a paid-tier project made since 26 Oct 2026 stores requests 55 days by default).
   */
  noStore?: boolean;
  /** Guardrails B5: told the HTTP status of an answer that is not 2xx (the status only), as openai.ts onStatus. */
  onStatus?: (status: number) => void;
}): LlmClient {
  const timeoutMs = o.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(o.model)}:generateContent`;

  /** `user` is the user turn: text, or (vision, task 9.4) a list of parts with the images as inlineData base64. */
  async function call(kind: ModelCallKind, rawSystem: string, rawUser: string | unknown[], json: boolean, maxOutputTokens = 300, waitMs = timeoutMs): Promise<string | null> {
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
    const run = (async (): Promise<string | null> => {
      const res = await fetchImpl(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': o.apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: typeof user === 'string' ? [{ text: user }] : user }],
          generationConfig: {
            temperature: 0.3,
            maxOutputTokens,
            thinkingConfig: { thinkingBudget: 0 },
            ...(json ? { responseMimeType: 'application/json' } : {}),
          },
          ...(o.noStore ? { store: false } : {}),
        }),
        signal: controller.signal,
      });
      told = true;
      try { o.onStatus?.(res.status); } catch { /* a listener never changes the answer */ }
      if (!res.ok) return null;
      const body = (await res.json()) as GeminiResponse;
      const text = body?.candidates?.[0]?.content?.parts?.[0]?.text;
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
      const out = await call('chat', buildClassifySystemPrompt(ctx), userTextForModel(text, ctx), true);
      return out === null ? null : parseClassification(out);
    },
    async reply(text, ctx) {
      const out = await call('chat', buildReplySystemPrompt(ctx), userTextForModel(text, ctx), false);
      return out === null ? null : out.trim();
    },
    async categorise(items: CategoriseItem[]) {
      if (items.length === 0) return [];
      // A batch is slower than a chat reply and runs while the user waits for the digest, not mid-chat.
      const out = await call('categorise', CATEGORISE_PROMPT, JSON.stringify({ items }), true, 60 * items.length + 200, 30_000);
      return out === null ? null : parseCategorisation(out);
    },
    // Task 9.4: JSON out, the caller validates. Any failure (timeout, non-2xx, empty, not JSON) is null.
    async structured(system: string, user: string) {
      const out = await call('json', system, user, true, STRUCTURED_MAX_TOKENS);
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
      const out = await call('vision', system, parts, true, VISION_MAX_TOKENS, o.visionTimeoutMs ?? VISION_TIMEOUT_MS);
      return out === null ? null : parseModelJson(out);
    },
  };
}
