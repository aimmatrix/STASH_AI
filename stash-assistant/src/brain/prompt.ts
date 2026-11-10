// Prompts, context and output parsing shared by every LLM provider (PLAN.md 7.4).
// ONE copy of the text: the Gemini, OpenAI and Claude clients all build their system
// prompts here, so a wording change reaches every provider at once. Never fork it.
import type { CategoriseResult, ChatContext, IntentResult } from '../types';
import { formatMoney } from '../money';
import { formatDayMonth } from '../clock';
import { BANNED_WORDS } from '../copy/format';
import { IntentSchema } from './intents';
import { z } from 'zod';

/** PLAN.md 7.4, with "inside WhatsApp" widened now Stash is on iMessage too. */
export const SYSTEM_PROMPT =
  'You are Stash, a friendly money assistant people text on WhatsApp or iMessage. British English, and the currency the CONTEXT figures use (£ or ₦). '
  + 'Use ONLY the figures in CONTEXT; never calculate new ones. Answer first in 1-2 short sentences, under 35 words, '
  + 'like a text from a mate: no lists, no recap, no sign-off, at most one question. '
  + 'knownAboutUser is what they told you before: use it only when it helps, in a few words, never "I remember". '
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
    figureMeanings: ctx.figureMeanings ?? [],
    allowedDates: ctx.allowedDates ?? [],
    recent: ctx.recent.slice(-8),
    knownAboutUser: ctx.memory ?? [],
  };
}

/** Words the guard rejects (copy/format.ts). Saying so up front means fewer replies thrown away. */
const AVOID_WORDS = `Never use these words: ${BANNED_WORDS.join(', ')}.`;

/** What the number guard (brain/guard.ts) also checks, said up front: a figure keeps its meaning, and a date or time must be one in CONTEXT. */
const GUARD_RULES = 'A figure keeps the meaning in figureMeanings (left, over, spent, saved). Use only the days and times in allowedDates, and keep to three sentences.';

export function buildReplySystemPrompt(ctx: ChatContext): string {
  return `${SYSTEM_PROMPT} ${GUARD_RULES} ${AVOID_WORDS}\n\nCONTEXT:\n${JSON.stringify(contextForPrompt(ctx))}`;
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

export function buildClassifySystemPrompt(ctx: ChatContext): string {
  return `${CLASSIFY_PROMPT}\n\nCONTEXT:\n${JSON.stringify(contextForPrompt(ctx))}`;
}
