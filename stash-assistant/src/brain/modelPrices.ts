// What a model answer is estimated to cost, for the operator's daily totals (brain/modelQuota.ts recordUsage, the detailed health view)
// and for the spend caps. An ESTIMATE: list prices per 1M tokens, paid tier, text and image input alike.
//  - Gemini: checked against https://ai.google.dev/pricing on 19 Nov 2026.
//  - Grok (xAI, through openai.ts): grok-4.20-0309-non-reasoning $1.25 in, $2.50 out, as written in the finish-build brief (19 Nov 2026);
//    no cached-input price is known, so cached input is charged in full.
//  - Claude: claude-opus-5-5 $4 in, $20 out, $0.20 cached in, Anthropic's published list price (Claude API reference, cached 3 Nov 2026).
//    A cache write bills at 1.25 times the input price (the 5-minute cache; the Claude client sets no cache, so it is normally 0).
//  - OpenAI: NO price is written anywhere in this repo for gpt-4o-mini (the default) or any other OpenAI model, so none is guessed here:
//    OpenAI answers are charged toward the caps at FALLBACK_PRICE, and the operator's estimate shows them as unpriced.
// A model not listed here (a "-latest" alias, a preview id, another provider's model) gets NO estimate rather than a wrong one: its calls
// are counted as unpriced, and the spend caps charge them at FALLBACK_PRICE. Update the table and its date when a price changes.
import type { IsoDay, LlmUsage } from '../types';

export const PRICES_CHECKED = '2026-11-19';
export const PRICES_SOURCE = 'https://ai.google.dev/pricing; xAI and Anthropic list prices (src/brain/modelPrices.ts)';

interface Price {
  /** US dollars per 1M input tokens (not read from the cache). */
  input: number;
  /** US dollars per 1M output tokens; thought tokens bill at this price too. */
  output: number;
  /** US dollars per 1M input tokens read from the implicit cache. Unknown: the full input price (an upper bound). */
  cachedInput?: number;
  /** US dollars per 1M input tokens written to a prompt cache. Unknown: the full input price. */
  cacheWrite?: number;
  /** The last UTC day this price holds (inclusive). Absent: no end known. */
  until?: IsoDay;
}

/** Each model's prices, oldest first; the first whose `until` has not passed is used. Ids are exact (lower case, no "models/"). */
export const GEMINI_PRICES: Record<string, Price[]> = {
  'gemini-3.1-flash-lite': [{ input: 0.25, output: 1.5, cachedInput: 0.025 }],
  'gemini-3.5-flash-lite': [{ input: 0.3, output: 2.5 }],
  'gemini-3.6-flash': [{ input: 0.75, output: 3.75, until: '2026-12-31' }, { input: 1.5, output: 7.5 }],
  'gemini-3.8-flash': [{ input: 0.75, output: 3.75, until: '2026-12-31' }, { input: 1.5, output: 7.5 }],
};

/** Finish build (19 Nov): the default model of each other provider whose price is known (see the head of this file). */
export const OTHER_PRICES: Record<string, Price[]> = {
  'grok-4.20-0309-non-reasoning': [{ input: 1.25, output: 2.5 }],
  'claude-opus-5-5': [{ input: 4, output: 20, cachedInput: 0.2, cacheWrite: 5 }],
};

/** Every priced model, by exact id. */
export const MODEL_PRICES: Record<string, Price[]> = { ...GEMINI_PRICES, ...OTHER_PRICES };

/** The price of `model` on `day`, or null when the model is not in the table. */
export function priceFor(model: string, day: IsoDay): Price | null {
  const list = MODEL_PRICES[model.trim().toLowerCase().replace(/^models\//, '')];
  if (!list) return null;
  return list.find((p) => p.until === undefined || day <= p.until) ?? null;
}

/**
 * Production readiness (review R3-14): the models in `models` with no price on `day`. Each of their calls counts toward the spend caps at
 * FALLBACK_PRICE (today Claude Opus's $4 in, $20 out), so a cheap model missing here trips the caps after a few texts: the server warns at start.
 */
export function unpricedModels(models: readonly string[], day: IsoDay): string[] {
  return models.filter((m) => priceFor(m, day) === null);
}

type Counts = Pick<LlmUsage, 'model' | 'input' | 'cached' | 'output' | 'thought' | 'cacheWrite' | 'estimated'>;

/** Nano-dollars for these counts at this price: input less cached and cache writes, each at its own rate; output and thought at output. */
function priced(u: Counts, p: Price): number {
  const cached = Math.min(u.cached, u.input);
  const written = Math.min(u.cacheWrite ?? 0, u.input - cached);
  const usd = (u.input - cached - written) * p.input + cached * (p.cachedInput ?? p.input) + written * (p.cacheWrite ?? p.input) + (u.output + u.thought) * p.output;
  return Math.round(usd * 1000);
}

/**
 * The estimated cost of one answer in billionths of a US dollar (a whole number), or null when the model has no price (or the counts
 * were worked out from the request, not reported). $1 per 1M tokens is 1000 nano-dollars per token. Cached input is inside `input`, so
 * it is taken out and priced at the cached rate.
 */
export function estimateNanoUsd(u: Counts, day: IsoDay): number | null {
  if (u.estimated) return null;
  const p = priceFor(u.model, day);
  return p ? priced(u, p) : null;
}

/**
 * Spend caps (19 Nov 2026): the dearest row in the table, input and output each at their highest (any model, any day), cached input
 * and cache writes at the full input price. Today that is claude-opus-5-5's $4 in, $20 out. A model with no price (gpt-4o-mini and every
 * OpenAI model, a "-latest" alias, a preview) and an answer that reported no tokens are counted toward MODEL_SPEND_PER_PERSON_DAY_USD and
 * MODEL_DAILY_SPEND_USD at THIS price, never at zero: nothing that slips past the table can make the money ceilings blind. The
 * operator's estimate (estimateNanoUsd) still shows such calls as unpriced rather than guess a figure for them.
 */
export const FALLBACK_PRICE: Price = (() => {
  const all = Object.values(MODEL_PRICES).flat();
  return { input: Math.max(...all.map((p) => p.input)), output: Math.max(...all.map((p) => p.output)) };
})();
/** The same rate, by its older name. */
export const DEAREST_PRICE = FALLBACK_PRICE;

/** What one answer counts toward the spend ceilings, in nano-dollars: its estimate, or at FALLBACK_PRICE when it has none. */
export function spendNanoUsd(u: Counts, day: IsoDay): number {
  const est = estimateNanoUsd(u, day);
  return est !== null ? est : priced({ ...u, cached: 0, cacheWrite: 0 }, FALLBACK_PRICE);
}

/** Characters per token when an answer reports none: 3, fewer than any provider's usual 4, so the count errs high. */
export const CHARS_PER_TOKEN_ESTIMATE = 3;
/** Tokens per image when an answer reports none: above what the providers charge for one photo at the sizes media/vision.ts sends. */
export const IMAGE_TOKENS_ESTIMATE = 3000;

/**
 * Finish build (19 Nov): the counts for an answer that came back with no usage block (a provider or proxy that reports nothing must never
 * run free under the caps). Input from the characters sent (images at IMAGE_TOKENS_ESTIMATE each), output at the most the request
 * allowed (`maxOutput`, thinking room included): both upper bounds, and charged at FALLBACK_PRICE (estimated: true).
 */
export function estimateUsage(o: { kind: LlmUsage['kind']; model: string; chars: number; images?: number; maxOutput: number }): LlmUsage {
  const input = Math.ceil(Math.max(0, o.chars) / CHARS_PER_TOKEN_ESTIMATE) + Math.max(0, o.images ?? 0) * IMAGE_TOKENS_ESTIMATE;
  return { kind: o.kind, model: o.model, input, cached: 0, output: Math.max(0, Math.ceil(o.maxOutput)), thought: 0, estimated: true };
}
