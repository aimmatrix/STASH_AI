// Gemini REST client behind the LlmClient interface (PLAN.md 7.4). No SDK: one fetch.
// Both calls return null on timeout, network error, a non-2xx reply or unusable output,
// and the router then uses a template. The API key is only ever sent as a header and
// is never logged.
import type { CategoriseItem, CategoriseResult, ChatContext, IntentResult, LlmClient } from '../types';
import { formatMoney } from '../money';
import { formatDayMonth } from '../clock';
import { BANNED_WORDS } from '../copy/format';
import { IntentSchema } from './intents';
import { z } from 'zod';

/** Same default as supabase/functions/_shared/geminiModel.ts DEFAULT_GEMINI_MODEL. */
export const DEFAULT_MODEL = 'gemini-2.5-flash';
export const DEFAULT_TIMEOUT_MS = 8000;

/** PLAN.md 7.4, with "inside WhatsApp" widened now Stash is on iMessage too. */
export const SYSTEM_PROMPT =
  'You are Stash, a friendly money assistant people text on WhatsApp or iMessage. British English, and the currency the CONTEXT figures use (£ or ₦). '
  + 'Use ONLY the figures in CONTEXT; never calculate new ones. One idea per message, under 80 words, at most one question. '
  + "Never give investment, credit or tax advice. If you're unsure what the user means, ask them.";

const money = (p: number): string => formatMoney(p);

/** The figures and facts the model may use, as words the model can repeat (never raw pence). */
export function contextForPrompt(ctx: ChatContext): Record<string, unknown> {
  const d = ctx.day;
  const w = ctx.week;
  return {
    name: ctx.profile.name,
    week: {
      from: w.weekStart,
      to: w.weekEnd,
      canSpendThisWeek: money(w.available),
      moneyInPerWeek: money(w.incomeWeekly),
      setAsideForBillsPerWeek: money(w.obligationsWeekly),
      setAsideForGoalsPerWeek: money(w.goalsWeekly),
      billsThisWeek: w.billsThisWeek.map((b) => ({ what: b.label, amount: money(b.amount), due: b.due })),
    },
    today: {
      date: d.date,
      spentToday: money(d.spentToday),
      todaysAmount: money(d.allowanceToday),
      leftThisWeek: d.remainingWeek >= 0 ? money(d.remainingWeek) : `${money(-d.remainingWeek)} over this week's amount`,
      daysLeftIncludingToday: d.daysLeftIncludingToday,
      overToday: d.overToday,
      overWeek: d.overWeek,
    },
    goals: ctx.goals.map((g) => ({
      name: g.name,
      target: money(g.target),
      saved: money(g.saved),
      perWeek: money(g.weeklyContribution),
      by: g.targetDate ? formatDayMonth(g.targetDate) : null,
      status: g.status,
    })),
    pendingQuestion: ctx.pendingQuestion
      ? { id: ctx.pendingQuestion.id, prompt: ctx.pendingQuestion.prompt, options: ctx.pendingQuestion.options.map((o) => `${o.key} ${o.label}`) }
      : null,
    allowedNumbers: ctx.allowedNumbers,
    recent: ctx.recent.slice(-8),
  };
}

/** Words the guard rejects (copy/format.ts). Saying so up front means fewer replies thrown away. */
const AVOID_WORDS = `Never use these words: ${BANNED_WORDS.join(', ')}.`;

export function buildReplySystemPrompt(ctx: ChatContext): string {
  return `${SYSTEM_PROMPT} ${AVOID_WORDS}\n\nCONTEXT:\n${JSON.stringify(contextForPrompt(ctx))}`;
}

export const CLASSIFY_PROMPT = [
  'You sort one text message sent to Stash, a money assistant, into an intent.',
  'Reply with JSON only, in the shape {"intent": {...}, "confidence": 0 to 1}.',
  'Intent types and their fields:',
  '- answer {questionId?, optionKey?, freeText?}: the user is replying to the pending question in CONTEXT',
  '- spend_today, week_status, upcoming_bills, confirm, decline, goals_list, daily_on, daily_off, pause, resume, explain, help, smalltalk, unknown (no fields)',
  '- log_spend {amount, label?, category?}: the user says they spent money. amount is whole pence, taken from the message',
  '- set_goal {name?, target?, targetDate?}: the user wants to save up. target is whole pence, targetDate is YYYY-MM-DD',
  '- goal_add_money {goalName?, amount}: the user puts money into a goal. amount is whole pence',
  'Only use figures the user wrote. If you are not sure, answer unknown with a low confidence. Never invent anything.',
].join('\n');

const ClassifySchema = z.object({
  intent: IntentSchema,
  confidence: z.number().min(0).max(1).nullish().transform((v) => v ?? undefined),
});

/** Parse the model's JSON (tolerating code fences, or a bare intent). Null when it is not a valid intent. */
export function parseClassification(raw: string): IntentResult | null {
  let text = raw.trim();
  const fenced = text.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced) text = fenced[1];
  let json: unknown;
  try { json = JSON.parse(text); } catch { return null; }
  const wrapped = ClassifySchema.safeParse(json);
  if (wrapped.success) {
    return { intent: wrapped.data.intent, confidence: wrapped.data.confidence ?? 0.7, source: 'llm' };
  }
  const bare = IntentSchema.safeParse(json);
  if (bare.success) return { intent: bare.data, confidence: 0.7, source: 'llm' };
  return null;
}

export const CATEGORISE_PROMPT = [
  'You label bank transaction descriptions for a budgeting app. Each item has a key (cleaned wording), an example',
  '(raw bank text), whether money went out or in, and the country (GB or NG).',
  'For each item reply with {"key", "category", "kind", "confidence"}:',
  '- category: one of Food, Transport, Housing, Bills, Shopping, Entertainment, Health, Subscriptions, Savings, Other',
  '  (Food = groceries, restaurants, takeaway; Bills = utilities, phone, airtime, data, internet, insurance, tax;',
  '  Subscriptions = recurring digital services like Netflix, Spotify, DSTV/Showmax; Housing = rent, mortgage)',
  '- kind: merchant (a business), person (a named individual), own_transfer (to their own account, savings or wallet),',
  '  fee (a bank charge, levy or stamp duty), cash (ATM or cash), other',
  '- confidence: 0 to 1. Use below 0.6 when you are guessing. Never guess a business from a person\'s name.',
  'Reply with JSON only: {"items": [...]}, one entry per key, keys copied exactly.',
].join('\n');

const CategoriseSchema = z.object({
  items: z.array(z.object({
    key: z.string(),
    category: z.enum(['Food', 'Transport', 'Housing', 'Bills', 'Shopping', 'Entertainment', 'Health', 'Subscriptions', 'Savings', 'Other']),
    kind: z.enum(['merchant', 'person', 'own_transfer', 'fee', 'cash', 'other']).catch('other'),
    confidence: z.number().min(0).max(1).catch(0),
  }).catch(null as never)).transform((xs) => xs.filter(Boolean)),
});

/** The model's categorise JSON, tolerating code fences. Null when unusable. */
export function parseCategorisation(raw: string): CategoriseResult[] | null {
  let text = raw.trim();
  const fenced = text.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced) text = fenced[1];
  let json: unknown;
  try { json = JSON.parse(text); } catch { return null; }
  const parsed = CategoriseSchema.safeParse(Array.isArray(json) ? { items: json } : json);
  return parsed.success ? parsed.data.items : null;
}

interface GeminiResponse { candidates?: { content?: { parts?: { text?: unknown }[] } }[] }

export function createGeminiClient(o: { apiKey: string; model: string; fetchImpl?: typeof fetch; timeoutMs?: number }): LlmClient {
  const timeoutMs = o.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(o.model)}:generateContent`;

  async function call(system: string, user: string, json: boolean, maxOutputTokens = 300, waitMs = timeoutMs): Promise<string | null> {
    const fetchImpl = o.fetchImpl ?? fetch;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timedOut = new Promise<null>((resolve) => {
      timer = setTimeout(() => { controller.abort(); resolve(null); }, waitMs);
    });
    const run = (async (): Promise<string | null> => {
      const res = await fetchImpl(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': o.apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: [{ text: user }] }],
          generationConfig: {
            temperature: 0.3,
            maxOutputTokens,
            thinkingConfig: { thinkingBudget: 0 },
            ...(json ? { responseMimeType: 'application/json' } : {}),
          },
        }),
        signal: controller.signal,
      });
      if (!res.ok) return null;
      const body = (await res.json()) as GeminiResponse;
      const text = body?.candidates?.[0]?.content?.parts?.[0]?.text;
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
      // A batch is slower than a chat reply and runs while the user waits for the digest, not mid-chat.
      const out = await call(CATEGORISE_PROMPT, JSON.stringify({ items }), true, 60 * items.length + 200, 30_000);
      return out === null ? null : parseCategorisation(out);
    },
  };
}
