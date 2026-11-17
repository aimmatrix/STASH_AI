// Hardening D7 (OPS-9, OPS-13): what the model is asked, counted and logged, so a dead or slow provider shows up in the counters and the
// logs instead of only as quieter replies. Never the text, the prompt or the answer: the kind of call, how long it took, whether it
// answered, and (per turn) the masked user id. The provider clients do not return token counts through LlmClient, so none are logged.
import { countOp } from '../opsCounters';
import { maskUserId } from '../log';
import type { LlmClient } from '../types';

export type LlmCallKind = 'classify' | 'reply' | 'categorise' | 'structured' | 'vision';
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

/** One log line per call made during a person's turn: kind, time, answered or not, the masked user id. */
export function loggedLlm(llm: LlmClient, userId: string, log: ((line: string) => void) | undefined, wallNow: () => number = Date.now): LlmClient {
  if (!log) return llm;
  return wrapLlm(llm, async (kind, call) => {
    const started = wallNow();
    let answered = false;
    try {
      const out = await call();
      answered = out !== null;
      return out;
    } finally {
      log(`model call: ${kind} ${wallNow() - started} ms, ${answered ? 'answered' : 'no answer'}, for ${maskUserId(userId)}`);
    }
  });
}
