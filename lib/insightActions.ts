/**
 * lib/insightActions.ts
 *
 * PURE utility — no router, no IO, no React imports.
 * Resolves every AI insight to a tappable in-app action.
 *
 * Added 2026-06-23 (Feature F: Aggregation-to-Action).
 */

// ── Types ─────────────────────────────────────────────────────────────────────

export type InsightActionType =
  | 'ask_atlas'
  | 'draft_complaint'
  | 'open_auto_save'
  | 'open_subscriptions'
  | 'open_goals'
  | 'open_audit'
  | 'open_spending';

export interface InsightActionInput {
  title?: string | null;
  summary?: string | null;
  action?: string | null;
  category?: string | null;
}

export interface InsightAction {
  type: InsightActionType;
  label: string;
  askSeed?: string;
}

// ── Default labels (English — translateUiString applied at render) ─────────────

export const DEFAULT_ACTION_LABEL: Record<InsightActionType, string> = {
  ask_atlas: 'Ask Atlas about this',
  draft_complaint: 'Draft a complaint',
  open_subscriptions: 'Review subscriptions',
  open_auto_save: 'Set up auto-save',
  open_goals: 'Open goals',
  open_spending: 'See spending',
  open_audit: 'Open audit',
};

// ── Keyword patterns (checked in priority order) ──────────────────────────────

const COMPLAINT_RE =
  /refund|charged|charge twice|double charge|complain|dispute|unfair fee|unauthor|cancel.*(sub|charge)/i;
const SUBSCRIPTION_RE = /subscription|recurring|streaming|downgrade/i;
const AUTO_SAVE_RE = /round[- ]?up|auto[- ]?save|pay ?day|pot\b/i;
const GOALS_RE = /goal|saving|save up|sinking fund/i;
const SPENDING_RE = /overspend|spending|budget|category|merchant|swap/i;

// ── Core resolver ─────────────────────────────────────────────────────────────

/**
 * Deterministically resolves an insight to an in-app action.
 * Pure function — side-effect free.
 */
export function resolveInsightAction(input: InsightActionInput): InsightAction {
  const haystack = [input.action, input.title, input.summary, input.category]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  let type: InsightActionType;

  if (COMPLAINT_RE.test(haystack)) {
    type = 'draft_complaint';
  } else if (SUBSCRIPTION_RE.test(haystack)) {
    type = 'open_subscriptions';
  } else if (AUTO_SAVE_RE.test(haystack)) {
    type = 'open_auto_save';
  } else if (GOALS_RE.test(haystack)) {
    type = 'open_goals';
  } else if (SPENDING_RE.test(haystack)) {
    type = 'open_spending';
  } else {
    type = 'ask_atlas';
  }

  // Use the insight's own action text as label when available; fall back to default.
  const label =
    input.action && input.action.trim().length > 0
      ? input.action.trim()
      : DEFAULT_ACTION_LABEL[type];

  // askSeed: a one-line question from title/summary, capped at ~200 chars.
  const rawSeed = `About this insight: ${input.title ?? ''} — ${input.summary ?? ''}. What should I do?`
    .replace(/\s+/g, ' ')
    .trim();
  const askSeed = rawSeed.length > 200 ? rawSeed.slice(0, 197) + '...' : rawSeed;

  return { type, label, askSeed };
}
