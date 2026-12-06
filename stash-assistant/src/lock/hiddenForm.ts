// Security run S4.5 (and S4.4 private mode, which reuses it): the hidden form of a proactive message. It carries no figure, no shop name,
// no bank detail and no name: only that an update is ready, so a phone in someone else's hands learns nothing from the lock screen.
//
// S4.5: while a number is dormant every proactive message the scheduler sends goes in this form (scheduler.ts send), and the person's
// reply gets the "confirm it's you" line (brain/dormantTurn.ts), never the held message.
// S4.4 (private mode): the same lines; the real message is kept sealed in the record (lock/privateMode.ts) and the person's next text
// releases it as a reply. Outside WhatsApp's 24-hour window it can go only as one of HIDDEN_TEMPLATES (transport/templates.ts): until a
// SID is set for it, it follows the no_template rule (not sent, nothing marked told, the parts stay owed).
//
// FAIL-SAFE: a kind with no line of its own gets the general line, which says nothing about money. The template form (WhatsApp outside
// the 24-hour window) is not sent until hidden-form templates are approved: the caller drops the template, so the sender records it
// as not sent (no_window), exactly as for any message with no template.
// The caller never passes the real message's template with the hidden text: its variables would carry the figures.
import type { OutboundKind, TemplateCall } from '../types';

/** The general line: any kind not listed in HIDDEN_LINES. */
export const HIDDEN_GENERAL = "You have a new update from Stash. Reply and I'll send it.";

/** One line per kind that has its own wording. None holds a figure, a shop, a bank detail or a name. */
export const HIDDEN_LINES: Partial<Record<OutboundKind, string>> = {
  daily_reminder: "Your morning update is ready. Reply and I'll send it.",
  digest: "Your morning update is ready. Reply and I'll send it.",
  eod_rebalance: "Your evening update is ready. Reply and I'll send it.",
  weekly_review: "Your weekly review is ready. Reply and I'll send it.",
};

/** The hidden form of a proactive message of this kind. */
export function hiddenFormText(kind: OutboundKind): string {
  return HIDDEN_LINES[kind] ?? HIDDEN_GENERAL;
}

/** S4.4: the approved-template names of the hidden lines (bodies word for word the lines above, no variables: nothing to fill). */
export const HIDDEN_TEMPLATES = {
  stash_hidden_morning: HIDDEN_LINES.daily_reminder as string,
  stash_hidden_evening: HIDDEN_LINES.eod_rebalance as string,
  stash_hidden_weekly: HIDDEN_LINES.weekly_review as string,
  stash_hidden_update: HIDDEN_GENERAL,
} as const;
export type HiddenTemplateName = keyof typeof HIDDEN_TEMPLATES;

/**
 * S4.4: the hidden template for each kind that may go outside the window (transport/templates.ts KIND_RULES names it for that kind).
 * A kind not listed has no template form (FAIL-SAFE: outside the window it is not sent, no_window).
 */
export const HIDDEN_TEMPLATE_FOR: Partial<Record<OutboundKind, HiddenTemplateName>> = {
  daily_reminder: 'stash_hidden_morning',
  eod_rebalance: 'stash_hidden_evening',
  weekly_review: 'stash_hidden_weekly',
  over_alert: 'stash_hidden_update',
  bill_heads_up: 'stash_hidden_update',
  income_landed: 'stash_hidden_update',
  link: 'stash_hidden_update',
  sub_reminder: 'stash_hidden_update',
  trial: 'stash_hidden_update',
  billing: 'stash_hidden_update',
  event_eve: 'stash_hidden_update',
  split_paid: 'stash_hidden_update',
  split_check: 'stash_hidden_update',
  owe_reminder: 'stash_hidden_update',
  large_payment: 'stash_hidden_update',
  money_in: 'stash_hidden_update', // owner, 3 Dec 2026: the money-in note has a template of its own, so private mode needs its hidden form
  // NOTICING_ENABLED=1: the habit update has a template of its own. Nothing about habits is sent by itself in private mode
  // (brain/noticingTurn.ts), so this is never used; it is here so that, if that ever changed, what went would be the hidden form.
  noticed: 'stash_hidden_update',
};

/** The hidden template call for a kind, or null when it has none. */
export function hiddenTemplateFor(kind: OutboundKind): TemplateCall | null {
  const name = HIDDEN_TEMPLATE_FOR[kind];
  return name ? { name, vars: [] } : null;
}
