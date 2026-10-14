/**
 * lib/insightActions.ts
 *
 * PURE utility — no router, no IO, no React imports.
 * Resolves every AI insight to a tappable in-app action.
 *
 * Added 2026-06-23 (Feature F: Aggregation-to-Action).
 * Updated 2026-06-23: category-specific Atlas seeds, open_audit_subscriptions action,
 *   goal routing narrowed to additive intents only.
 * Updated 2026-06-24: spending (Pots) + goals navigation REMOVED from auto-classification.
 *   The AI audit carousel must never deep-link into the Pots (/spending) or Goals screens;
 *   spending/budget/category and goal insights now hand off to Atlas (ask_atlas) with a
 *   category-specific seed so Atlas can analyse them in context. The open_spending/open_goals
 *   action types still exist for explicit dispatch but no free-text insight resolves to them.
 */

// ── Types ─────────────────────────────────────────────────────────────────────

export type InsightActionType =
  | 'ask_atlas'
  | 'draft_complaint'
  | 'open_auto_save'
  | 'open_subscriptions'
  | 'open_audit_subscriptions'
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

export function buildSubscriptionAlternativeAskSeed(opts: {
  merchant: string;
  amount?: number | null;
  currencySymbol?: string | null;
  category?: string | null;
  verdict: 'keep' | 'cut' | 'renegotiate';
  reason?: string | null;
  hasDuplicate?: boolean;
  alternatives?: { name: string; typicalMonthly?: number | null; saving?: number | null }[] | null;
  nextStep?: string | null;
}): string {
  const merchant = opts.merchant.trim() || 'this subscription';
  const amount =
    Number.isFinite(Number(opts.amount)) && Number(opts.amount) > 0
      ? `${opts.currencySymbol ?? ''}${Number(opts.amount).toFixed(2)}/mo`
      : 'an unknown monthly amount';
  const category = opts.category?.trim() ? ` in ${opts.category.trim()}` : '';
  const reason = opts.reason?.trim() ? ` The audit reason was: "${opts.reason.trim()}".` : '';
  const duplicate = opts.hasDuplicate ? ' I may be paying for overlapping or duplicate access too.' : '';
  const named = (opts.alternatives ?? [])
    .map((a) => a.name?.trim())
    .filter(Boolean)
    .slice(0, 3);
  const optionLine = named.length > 0
    ? ` Start with these options and confirm current prices: ${named.join(', ')}.`
    : '';
  const next = opts.nextStep?.trim() ? ` Suggested next step: ${opts.nextStep.trim()}` : '';

  if (opts.verdict === 'cut') {
    return `I pay ${amount} for ${merchant}${category}.${reason}${duplicate}${optionLine} Help me cancel it cleanly, check whether I'm owed a refund, tell me what evidence to keep, and suggest a cheaper substitute only if I still need the same benefit.${next}`;
  }

  if (opts.verdict === 'renegotiate') {
    return `I pay ${amount} for ${merchant}${category}.${reason}${duplicate}${optionLine} Help me lower this cost. Compare downgrade, annual, student, bundle, family, ad-supported, and competitor options. Tell me the likely monthly savings, trade-offs, and the exact next step I should take.${next}`;
  }

  return `I pay ${amount} for ${merchant}${category}.${reason}${duplicate}${optionLine} Sanity-check whether it's worth keeping, then suggest any meaningfully cheaper alternatives, bundles, or plan changes with estimated monthly savings and the biggest trade-offs.${next}`;
}

// ── Default labels (English — translateUiString applied at render) ─────────────

/** Stable id for the Smart Swap Atlas question (analytics by id, never by text; same value as main). */
export const MERCHANT_NUDGE_INTENT_ID = 'insight.merchant_nudge' as const;

export const DEFAULT_ACTION_LABEL: Record<InsightActionType, string> = {
  ask_atlas: 'Ask Atlas about this',
  draft_complaint: 'Draft a complaint',
  open_subscriptions: 'Review subscriptions',
  open_audit_subscriptions: 'See subscription audit',
  open_auto_save: 'Set up auto-save',
  open_goals: 'Open goals',
  open_spending: 'See spending',
  open_audit: 'Open audit',
};

// ── Atlas seed builder ────────────────────────────────────────────────────────

/**
 * Picks a category-specific seed question for Atlas based on keywords in the
 * insight title/summary.  Falls back to a generic question capped at 220 chars.
 */
export function buildAtlasSeed(title: string, summary?: string): string {
  const text = `${title} ${summary ?? ''}`.toLowerCase();

  if (/food|dining|restaurant|takeaway|eat/i.test(text)) {
    return 'Analyse my food and dining spending over the last 3 months. Where am I overspending and what are 2-3 concrete cuts?';
  }
  if (/goal|saving|fund|save up/i.test(text)) {
    return "Review my savings goals — am I on track given what's coming in and going out? Suggest monthly contribution adjustments.";
  }
  if (/budget|overspend|category|spending/i.test(text)) {
    return 'Break down my last 30 days by category, find the biggest leak, and tell me exactly how to fix it.';
  }
  if (/subscription|recurring|streaming/i.test(text)) {
    return 'Audit my subscriptions — which cost more than I realise and which to cancel or renegotiate?';
  }
  if (/invest|wealth|net worth/i.test(text)) {
    return "What's my financial health and the single highest-leverage move to improve it this month?";
  }

  // Generic fallback
  const raw = `${title}${summary ? ` — ${summary}` : ''}. Give me a specific, actionable plan.`
    .replace(/\s+/g, ' ')
    .trim();
  return raw.length > 220 ? raw.slice(0, 217) + '...' : raw;
}

// ── Keyword patterns (checked in priority order) ──────────────────────────────

const COMPLAINT_RE =
  /refund|charged|charge twice|double charge|complain|dispute|unfair fee|unauthor|cancel.*(sub|charge)/i;
// Subscription audit (more specific) — must come BEFORE the broad SUBSCRIPTION_RE.
// Matches explicit audit-of-subscriptions phrasing only. "review.*sub" is intentionally
// excluded because "Review your streaming subscriptions" should route to open_subscriptions.
const SUB_AUDIT_RE = /audit.*sub|sub.*audit|subscription audit/i;
const SUBSCRIPTION_RE = /subscription|recurring|streaming|downgrade/i;
// Word boundaries on BOTH sides: a bare `pot\b` matched "spot" and "hotspot"
// ("Spot the pattern" opened Auto-save). Plural "pots" is the Pots feature.
const AUTO_SAVE_RE = /\bround[- ]?ups?\b|\bauto[- ]?sav\w*|\bpay ?days?\b|\bpots?\b/i;
// NOTE (2026-06-24): Spending (→ Pots /spending) and Goals navigation are intentionally
// NOT classified here. Product decision: an audit-carousel insight must never deep-link the
// user into the raw Pots or Goals screen. Spending/budget/category and goal insights instead
// fall through to ask_atlas (the final fallback in resolveInsightAction), where buildAtlasSeed
// hands Atlas a category-specific question so it can analyse the spend/goal in context.

// ── Core resolver ─────────────────────────────────────────────────────────────

/** Match routing keywords against one piece of text (priority order). */
function classify(text: string): InsightActionType | null {
  if (!text) return null;
  if (COMPLAINT_RE.test(text)) return 'draft_complaint';
  if (SUB_AUDIT_RE.test(text)) return 'open_audit_subscriptions';
  if (SUBSCRIPTION_RE.test(text)) return 'open_subscriptions';
  if (AUTO_SAVE_RE.test(text)) return 'open_auto_save';
  // Goals & spending insights deliberately fall through to ask_atlas (see note above) so the
  // carousel never navigates to the Goals or Pots (/spending) screen.
  return null;
}

/**
 * Deterministically resolves an insight to an in-app action.
 * Pure function — side-effect free.
 */
export function resolveInsightAction(input: InsightActionInput): InsightAction {
  const haystack = [input.action, input.title, input.summary, input.category]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  // The action text is the explicit CTA the user reads and taps, so let it drive
  // routing first; only fall back to the broader insight text when the action has
  // no routing keyword. Prevents an incidental summary keyword from hijacking a
  // clearly-labelled action (e.g. "Review goal funding strategy" -> ask_atlas, not
  // open_goals — it's analytical, not additive).
  const type: InsightActionType =
    classify((input.action ?? '').toLowerCase()) ?? classify(haystack) ?? 'ask_atlas';

  // Use the insight's own action text as label when available; fall back to default.
  const label =
    input.action && input.action.trim().length > 0
      ? input.action.trim()
      : DEFAULT_ACTION_LABEL[type];

  // askSeed: category-specific question for Atlas, capped at 200 chars.
  const rawSeed = buildAtlasSeed(input.title ?? '', input.summary ?? undefined);
  const askSeed = rawSeed.length > 200 ? rawSeed.slice(0, 197) + '...' : rawSeed;

  return { type, label, askSeed };
}

export function buildInsightDiscussion(item: InsightActionInput, seed: string): string {
  const detail = [item.title, item.summary, item.action].filter(Boolean).join(' — ').slice(0, 1600);
  return `${seed}

I opened this spending-review recommendation: ${detail}
Explain this specific recommendation using my actual transactions. For a spending breakdown, give each category's amount and share, inspect the merchants within Other rather than only telling me to recategorise, identify a realistic saving opportunity, and suggest a concrete next step with an estimated weekly saving. Distinguish estimates from facts and tell me what data is missing. Do not change my budget without asking.`;
}
