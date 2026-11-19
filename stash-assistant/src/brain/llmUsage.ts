// Hardening D7 (OPS-9, OPS-13): what the model is asked, counted and logged, so a dead or slow provider shows up in the counters and the
// logs instead of only as quieter replies. Never the text, the prompt or the answer: the kind of call, how long it took, whether it
// answered, and (per turn) the masked user id. Gemini move (19 Nov 2026): an adapter that reads token counts (gemini.ts onUsage) tells
// them to noteUsage, and the per-call line adds them with the model id. Finish build (19 Nov): openai.ts (OpenAI and Grok) and claude.ts
// report through the same onUsage seam.
import { AsyncLocalStorage } from 'node:async_hooks';
import { countOp } from '../opsCounters';
import { maskUserId } from '../log';
import type { LlmCallKind, LlmClient, LlmUsage } from '../types';
import { MODEL_PRICES } from './modelPrices';

export type { LlmCallKind } from '../types';

/** The answers' token counts gathered during one logged call (loggedLlm), in memory, for its one line. */
const COLLECTOR = new AsyncLocalStorage<LlmUsage[]>();

/** An adapter's token counts for the call being made, if a logged call is gathering them. Never throws. */
export function noteUsage(u: LlmUsage): void {
  try { COLLECTOR.getStore()?.push(u); } catch { /* metering never changes an answer */ }
}

/**
 * The model id as the operator may see it: a Gemini model name or a priced model id (modelPrices.ts MODEL_PRICES: Grok, Claude), else a
 * placeholder (a key pasted into GEMINI_MODEL, OPENAI_MODEL and the like is never logged).
 */
export function modelLabel(model: string): string {
  const m = model.trim().toLowerCase().replace(/^models\//, '');
  return /^(?:gemini|gpt|grok|claude)-[a-z0-9.-]{1,60}$/.test(m) || /^o\d[a-z0-9.-]{0,40}$/.test(m) || Object.prototype.hasOwnProperty.call(MODEL_PRICES, m) ? m : 'unnamed model';
}

/** ", 1234 in (0 cached), 56 out, 0 thought, gemini-3.1-flash-lite": the tokens of every answer in the call, summed. */
export function usageText(list: readonly LlmUsage[]): string {
  if (list.length === 0) return '';
  const sum = (k: 'input' | 'cached' | 'output' | 'thought') => list.reduce((t, u) => t + u[k], 0);
  const models = [...new Set(list.map((u) => modelLabel(u.model)))].join('+');
  return `, ${sum('input')} in (${sum('cached')} cached), ${sum('output')} out, ${sum('thought')} thought, ${models}`;
}
type Around = <T>(kind: LlmCallKind, call: () => Promise<T | null>) => Promise<T | null>;

/** The same client with every call passed through `around` (the optional methods only where the client has them). */
export function wrapLlm(llm: LlmClient, around: Around): LlmClient {
  const out: LlmClient = {
    classify: (text, ctx) => around('classify', () => llm.classify(text, ctx)),
    reply: (text, ctx) => around('reply', () => llm.reply(text, ctx)),
  };
  if (typeof llm.categorise === 'function') out.categorise = (items) => around('categorise', () => llm.categorise!(items));
  if (typeof llm.structured === 'function') out.structured = (system, user) => around('structured', () => llm.structured!(system, user));
  if (typeof llm.vision === 'function') out.vision = (images, system) => around('vision', () => llm.vision!(images, system));
  return out;
}

/** Counts every call (modelCalls) and every one that gave nothing or threw (modelNulls). A throw is passed on unchanged. */
export function countedLlm(llm: LlmClient): LlmClient {
  return wrapLlm(llm, async (_kind, call) => {
    countOp('modelCalls');
    try {
      const out = await call();
      if (out === null) countOp('modelNulls');
      return out;
    } catch (err) {
      countOp('modelNulls');
      throw err;
    }
  });
}

/**
 * One log line per call made during a person's turn: kind, time, answered or not, the masked user id, and (when the adapter reports
 * them) the tokens and the model id.
 */
export function loggedLlm(llm: LlmClient, userId: string, log: ((line: string) => void) | undefined, wallNow: () => number = Date.now): LlmClient {
  if (!log) return llm;
  return wrapLlm(llm, async (kind, call) => {
    const started = wallNow();
    let answered = false;
    const usage: LlmUsage[] = [];
    try {
      const out = await COLLECTOR.run(usage, call);
      answered = out !== null;
      return out;
    } finally {
      let tokens = '';
      try { tokens = usageText(usage); } catch { tokens = ''; }
      log(`model call: ${kind} ${wallNow() - started} ms, ${answered ? 'answered' : 'no answer'}, for ${maskUserId(userId)}${tokens}`);
    }
  });
}

// ---- hardening D8 (OPS-10): a breaker per model provider -----------------------------------------------------------------------------
/** After this many failures in a row (no answer, or a throw), a provider is skipped... */
export const BREAKER_FAILURES = 5;
/** ...for this long. Then one call is let through as a test: an answer closes the breaker, a failure opens it again. */
export const BREAKER_OPEN_MS = 60_000;

/**
 * Hardening D8 (OPS-10): during a provider outage every call waited the provider's full timeout (8 to 25 s) before the rules answered,
 * every time. With the breaker, after BREAKER_FAILURES failures in a row the provider is skipped at once for BREAKER_OPEN_MS (the next
 * provider in LLM_PROVIDERS answers, or the rules), then a single call tests it again. A skipped call answers null, as a failed one did,
 * and is counted (modelBreakerSkips). The provider's clients answer null for any failure, so a run of real "nothing useful" answers counts
 * too; five in a row from a healthy provider is rare, and the cost is one minute on the rules.
 */
export function breakerLlm(llm: LlmClient, o: { name?: string; failures?: number; openMs?: number; now?: () => number; log?: (line: string) => void } = {}): LlmClient {
  const limit = o.failures ?? BREAKER_FAILURES;
  const openMs = o.openMs ?? BREAKER_OPEN_MS;
  const now = o.now ?? Date.now;
  let failures = 0;
  let openUntil = 0;
  let probing = false;
  return wrapLlm(llm, async (_kind, call) => {
    const t = now();
    const open = failures >= limit;
    if (open && (t < openUntil || probing)) { countOp('modelBreakerSkips'); return null; }
    const probe = open;
    if (probe) probing = true;
    let ok = false;
    try {
      const out = await call();
      ok = out !== null;
      return out;
    } finally {
      if (probe) probing = false;
      if (ok) {
        if (failures >= limit) o.log?.(`model ${o.name ?? 'provider'}: answering again, breaker closed`);
        failures = 0;
      } else {
        failures += 1;
        if (failures >= limit) {
          if (failures === limit || probe) o.log?.(`model ${o.name ?? 'provider'}: ${limit} failures in a row, skipped for ${Math.round(openMs / 1000)} s`);
          openUntil = now() + openMs;
        }
      }
    }
  });
}
