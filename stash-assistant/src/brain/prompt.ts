// Prompts, context and output parsing shared by every LLM provider (PLAN.md 7.4).
import type { ChatContext, IntentResult } from '../types';
import { formatMoney } from '../money';
import { formatDayMonth } from '../clock';
import { IntentSchema } from './intents';
import { z } from 'zod';

/** PLAN.md 7.4, word for word. */
export const SYSTEM_PROMPT =
  'You are Stash, a friendly money assistant inside WhatsApp. British English, £. '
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

export function buildReplySystemPrompt(ctx: ChatContext): string {
  return `${SYSTEM_PROMPT}\n\nCONTEXT:\n${JSON.stringify(contextForPrompt(ctx))}`;
}

export const CLASSIFY_PROMPT = [
  'You sort one WhatsApp message sent to Stash, a money assistant, into an intent.',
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

export function buildClassifySystemPrompt(ctx: ChatContext): string {
  return `${CLASSIFY_PROMPT}\n\nCONTEXT:\n${JSON.stringify(contextForPrompt(ctx))}`;
}
