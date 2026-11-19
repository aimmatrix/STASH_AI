// What a model answer is estimated to cost, for the operator's daily totals (brain/modelQuota.ts recordUsage, the detailed health view).
// An ESTIMATE: list prices per 1M tokens, paid tier, text and image input alike, checked against https://ai.google.dev/pricing on
// 19 Nov 2026. A model not listed here (a "-latest" alias, a preview id, another provider) gets NO estimate rather than a wrong one:
// its calls are counted as unpriced. Update the table and its date when Google changes a price.
import type { IsoDay, LlmUsage } from '../types';

export const PRICES_CHECKED = '2026-11-19';
export const PRICES_SOURCE = 'https://ai.google.dev/pricing';

interface Price {
  /** US dollars per 1M input tokens (not read from the cache). */
  input: number;
  /** US dollars per 1M output tokens; thought tokens bill at this price too. */
  output: number;
  /** US dollars per 1M input tokens read from the implicit cache. Unknown: the full input price (an upper bound). */
  cachedInput?: number;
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

/** The price of `model` on `day`, or null when the model is not in the table. */
export function priceFor(model: string, day: IsoDay): Price | null {
  const list = GEMINI_PRICES[model.trim().toLowerCase().replace(/^models\//, '')];
  if (!list) return null;
  return list.find((p) => p.until === undefined || day <= p.until) ?? null;
}

/**
 * The estimated cost of one answer in billionths of a US dollar (a whole number), or null when the model has no price. $1 per 1M tokens
 * is 1000 nano-dollars per token. Cached input is inside `input`, so it is taken out and priced at the cached rate.
 */
export function estimateNanoUsd(u: Pick<LlmUsage, 'model' | 'input' | 'cached' | 'output' | 'thought'>, day: IsoDay): number | null {
  const p = priceFor(u.model, day);
  if (!p) return null;
  const cached = Math.min(u.cached, u.input);
  const usd = (u.input - cached) * p.input + cached * (p.cachedInput ?? p.input) + (u.output + u.thought) * p.output;
  return Math.round(usd * 1000);
}

/**
 * Spend caps (19 Nov 2026): the dearest price in the table, input and output each at their highest (any model, any day), cached input
 * at the full input price. A model with no price is counted toward MODEL_SPEND_PER_PERSON_DAY_USD and MODEL_DAILY_SPEND_USD at THIS
 * price, never at zero: a model id that slips past the table (a "-latest" alias, a preview) must not make the money ceilings blind.
 * The operator's estimate (estimateNanoUsd) still shows such calls as unpriced rather than guess a figure for them.
 */
export const DEAREST_PRICE: Price = (() => {
  const all = Object.values(GEMINI_PRICES).flat();
  return { input: Math.max(...all.map((p) => p.input)), output: Math.max(...all.map((p) => p.output)) };
})();

/** What one answer counts toward the spend ceilings, in nano-dollars: its estimate, or at DEAREST_PRICE when its model has none. */
export function spendNanoUsd(u: Pick<LlmUsage, 'model' | 'input' | 'cached' | 'output' | 'thought'>, day: IsoDay): number {
  const priced = estimateNanoUsd(u, day);
  if (priced !== null) return priced;
  return Math.round((u.input * DEAREST_PRICE.input + (u.output + u.thought) * DEAREST_PRICE.output) * 1000);
}
