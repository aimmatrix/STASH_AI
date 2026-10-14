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

import { formatPlainAmount } from './atlasHandoffSeeds';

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
  /** English seed question (already filled in). Translate it at navigation time. */
  askSeed?: string;
  /**
   * Generic-fallback seeds only: the English template + its values, so the
   * template can be translated and THEN filled with the user-language title.
   */
  askTemplate?: string;
  askVars?: Record<string, string>;
  /**
   * Stable analytics id for the Atlas question this action sends (never
   * translated, never derived from user text). Only set by cards that build a
   * bespoke seed; the generic category seeds have none.
   */
  intentId?: string;
}

/** Stable ids for the bespoke Atlas questions the cards send (analytics + routing by id, never by text). */
export const SUBSCRIPTION_AUDIT_INTENT_IDS = {
  cut: 'insight.sub_audit.cut',
  renegotiate: 'insight.sub_audit.renegotiate',
  keep: 'insight.sub_audit.keep',
} as const;
export const MERCHANT_NUDGE_INTENT_ID = 'insight.merchant_nudge' as const;

/** English sources of the Subscription-audit seed (translations: constants/i18n/atlasStarterStrings.ts). Values fill AFTER translation. */
export const SUB_AUDIT_SEED_SOURCES = {
  paysKnown: 'I pay {amount}/mo for {merchant}.',
  paysUnknown: 'I pay for {merchant}, but I am not sure how much per month.',
  category: 'Category: {category}.',
  reason: 'The audit reason was: "{reason}".',
  duplicate: 'I may be paying for overlapping or duplicate access too.',
  options: 'Start with these options and confirm current prices: {options}.',
  nextStep: 'Suggested next step: {nextStep}',
  fallbackMerchant: 'this subscription',
  cut: "Help me cancel it cleanly, check whether I'm owed a refund, tell me what evidence to keep, and suggest a cheaper substitute only if I still need the same benefit.",
  renegotiate: 'Help me lower this cost. Compare downgrade, annual, student, bundle, family, ad-supported, and competitor options. Tell me the likely monthly savings, trade-offs, and the exact next step I should take.',
  keep: "Sanity-check whether it's worth keeping, then suggest any meaningfully cheaper alternatives, bundles, or plan changes with estimated monthly savings and the biggest trade-offs.",
} as const;

/** English source of the Smart Swap seed. {summary} (already in the user's language) fills AFTER translation. */
export const MERCHANT_NUDGE_SEED_TEMPLATE =
  'Help me assess this Smart Swap: {summary} Explain how the estimate was calculated, whether different basket sizes could explain it, and suggest a realistic one-week experiment with an estimated saving. Do not assume these are like-for-like prices.';

/**
 * Atlas question for a Subscription-audit verdict. Every sentence is an English
 * source translated by `translate` first; merchant, amount, reason and the rest
 * are filled in afterwards (one pass, so user/server text is never translated
 * or re-expanded as a placeholder). Default `translate` is identity = English.
 */
export function buildSubscriptionAlternativeAskSeed(opts: {
  merchant: string;
  amount?: number | null;
  currencySymbol?: string | null;
  currencyCode?: string | null;
  category?: string | null;
  verdict: 'keep' | 'cut' | 'renegotiate';
  reason?: string | null;
  hasDuplicate?: boolean;
  alternatives?: { name: string; typicalMonthly?: number | null; saving?: number | null }[] | null;
  nextStep?: string | null;
  translate?: (en: string) => string;
}): string {
  const tr = (en: string) => {
    const out = opts.translate ? opts.translate(en) : en;
    return typeof out === 'string' && out.trim() ? out : en;
  };
  const merchant = opts.merchant.trim() || tr(SUB_AUDIT_SEED_SOURCES.fallbackMerchant);
  const hasAmount = Number.isFinite(Number(opts.amount)) && Number(opts.amount) > 0;
  const parts: string[] = [
    hasAmount
      ? fillInsightTemplate(tr(SUB_AUDIT_SEED_SOURCES.paysKnown), {
          amount: formatPlainAmount(Number(opts.amount), { symbol: opts.currencySymbol, code: opts.currencyCode }),
          merchant,
        })
      : fillInsightTemplate(tr(SUB_AUDIT_SEED_SOURCES.paysUnknown), { merchant }),
  ];
  const category = opts.category?.trim();
  if (category) parts.push(fillInsightTemplate(tr(SUB_AUDIT_SEED_SOURCES.category), { category: tr(category) }));
  const reason = opts.reason?.trim();
  if (reason) parts.push(fillInsightTemplate(tr(SUB_AUDIT_SEED_SOURCES.reason), { reason }));
  if (opts.hasDuplicate) parts.push(tr(SUB_AUDIT_SEED_SOURCES.duplicate));
  const named = (opts.alternatives ?? [])
    .map((a) => a.name?.trim())
    .filter(Boolean)
    .slice(0, 3);
  if (named.length > 0) {
    parts.push(fillInsightTemplate(tr(SUB_AUDIT_SEED_SOURCES.options), { options: named.join(', ') }));
  }
  parts.push(tr(SUB_AUDIT_SEED_SOURCES[opts.verdict === 'cut' ? 'cut' : opts.verdict === 'renegotiate' ? 'renegotiate' : 'keep']));
  const next = opts.nextStep?.trim();
  if (next) parts.push(fillInsightTemplate(tr(SUB_AUDIT_SEED_SOURCES.nextStep), { nextStep: next }));
  return parts.join(' ');
}

/** Atlas question for a Smart Swap nudge. `summary` is the card's own (already localized) sentence. */
export function buildMerchantNudgeAskSeed(summary: string, translate: (en: string) => string = (s) => s): string {
  const out = translate(MERCHANT_NUDGE_SEED_TEMPLATE);
  return fillInsightTemplate(typeof out === 'string' && out.trim() ? out : MERCHANT_NUDGE_SEED_TEMPLATE, { summary });
}

// ── Default labels (English — translateUiString applied at render) ─────────────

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

/** English sources of the five category seeds (each has a translation in constants/i18n/atlasStarterStrings.ts). */
export const ATLAS_INSIGHT_SEEDS = {
  food: 'Analyse my food and dining spending over the last 3 months. Where am I overspending and what are 2-3 concrete cuts?',
  goals: "Review my savings goals — am I on track given what's coming in and going out? Suggest monthly contribution adjustments.",
  budget: 'Break down my last 30 days by category, find the biggest leak, and tell me exactly how to fix it.',
  subscriptions: 'Audit my subscriptions — which cost more than I realise and which to cancel or renegotiate?',
  wealth: "What's my financial health and the single highest-leverage move to improve it this month?",
} as const;

/** Generic fallback template. {title} is filled AFTER translation. */
export const ATLAS_INSIGHT_GENERIC_TEMPLATE = '{title}. Give me a specific, actionable plan.';

export const ATLAS_INSIGHT_TITLE_MAX = 120;

/** Trim to <= max chars at a word boundary (never mid-word unless the title is one huge word). */
export function truncateInsightTitle(title: string, max: number = ATLAS_INSIGHT_TITLE_MAX): string {
  const clean = (title ?? '').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const head = clean.slice(0, max - 1);
  // Cut at the last space when the next char would start a new word mid-way.
  const nextIsBoundary = clean[max - 1] === ' ';
  const lastSpace = head.lastIndexOf(' ');
  const cut = nextIsBoundary || lastSpace <= 0 ? head : head.slice(0, lastSpace);
  return `${cut.replace(/[\s,;:.\-–—]+$/u, '')}…`;
}

function fillInsightTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? vars[k] : m));
}

type SeedParts = { seed: string; template?: string; vars?: Record<string, string> };

function pickAtlasSeed(title: string, summary: string | undefined, translate: (en: string) => string): SeedParts {
  const text = `${title} ${summary ?? ''}`.toLowerCase();
  const t = (en: string) => translate(en) || en;

  if (/food|dining|restaurant|takeaway|eat/i.test(text)) return { seed: t(ATLAS_INSIGHT_SEEDS.food) };
  if (/goal|saving|fund|save up/i.test(text)) return { seed: t(ATLAS_INSIGHT_SEEDS.goals) };
  if (/budget|overspend|category|spending/i.test(text)) return { seed: t(ATLAS_INSIGHT_SEEDS.budget) };
  if (/subscription|recurring|streaming/i.test(text)) return { seed: t(ATLAS_INSIGHT_SEEDS.subscriptions) };
  if (/invest|wealth|net worth/i.test(text)) return { seed: t(ATLAS_INSIGHT_SEEDS.wealth) };

  // Generic fallback: only the (word-boundary truncated) title is shown, never the summary.
  const vars = { title: truncateInsightTitle(title) };
  const template = ATLAS_INSIGHT_GENERIC_TEMPLATE;
  return { seed: fillInsightTemplate(t(template), vars), template, vars };
}

/**
 * Picks a category-specific seed question for Atlas based on keywords in the
 * insight title/summary. `translate` (default: identity = English) is applied to
 * the template/sources; the user-language title is filled in afterwards.
 */
export function buildAtlasSeed(title: string, summary?: string, translate: (en: string) => string = (s) => s): string {
  return pickAtlasSeed(title, summary, translate).seed;
}

/** Re-render an action's seed through `translate` (navigation time). Falls back to English. */
export function renderInsightAskSeed(
  action: Pick<InsightAction, 'askSeed' | 'askTemplate' | 'askVars' | 'label'>,
  translate: (en: string) => string,
): string {
  if (action.askTemplate && action.askVars) {
    return fillInsightTemplate(translate(action.askTemplate) || action.askTemplate, action.askVars);
  }
  const seed = action.askSeed ?? action.label;
  return translate(seed) || seed;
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

  // askSeed: category-specific question for Atlas (English; translated at navigation time).
  const parts = pickAtlasSeed(input.title ?? '', input.summary ?? undefined, (s) => s);

  return parts.template
    ? { type, label, askSeed: parts.seed, askTemplate: parts.template, askVars: parts.vars }
    : { type, label, askSeed: parts.seed };
}

/** Discussion wrapper sources (translated in constants/i18n/atlasStarterStrings.ts). Placeholders fill AFTER translation. */
export const INSIGHT_DISCUSSION_TEMPLATE =
  '{seed}\n\nI opened this spending-review recommendation: {detail}\n{instructions}';
export const INSIGHT_DISCUSSION_INSTRUCTIONS =
  "Explain this specific recommendation using my actual transactions. For a spending breakdown, give each category's amount and share, inspect the merchants within Other rather than only telling me to recategorise, identify a realistic saving opportunity, and suggest a concrete next step with an estimated weekly saving. Distinguish estimates from facts and tell me what data is missing. Do not change my budget without asking.";
export const INSIGHT_DETAIL_MAX = 1600;

/** Cut at a word boundary within `max` chars (hard cut only for one giant word). */
function capAtWord(text: string, max: number): string {
  if (text.length <= max) return text;
  const head = text.slice(0, max);
  const nextIsSpace = /\s/.test(text[max] ?? '');
  const lastSpace = head.search(/\s\S*$/);
  const cut = nextIsSpace || lastSpace <= 0 ? head : head.slice(0, lastSpace);
  return `${cut.trimEnd()}…`;
}

/**
 * Seed + the recommendation the user opened. `seed` should already be localized
 * (renderInsightAskSeed); `translate` localizes the wrapper. `detail` is
 * server-written text and passes through untouched; all placeholders are filled
 * in one pass after translation so detail text is never re-expanded.
 */
export function buildInsightDiscussion(
  item: InsightActionInput,
  seed: string,
  translate: (en: string) => string = (s) => s,
): string {
  const t = (en: string) => translate(en) || en;
  const detail = capAtWord([item.title, item.summary, item.action].filter(Boolean).join(' — '), INSIGHT_DETAIL_MAX);
  const vars: Record<string, string> = {
    seed,
    detail,
    instructions: t(INSIGHT_DISCUSSION_INSTRUCTIONS),
  };
  return fillInsightTemplate(t(INSIGHT_DISCUSSION_TEMPLATE), vars);
}
