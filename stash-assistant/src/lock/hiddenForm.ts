// Security run S4.5 (and S4.4 private mode, which reuses it): the hidden form of a proactive message. It carries no figure, no shop name,
// no bank detail and no name: only that an update is ready, so a phone in someone else's hands learns nothing from the lock screen.
//
// S4.5: while a number is dormant every proactive message the scheduler sends goes in this form (scheduler.ts send), and the person's
// reply gets the "confirm it's you" line (brain/dormantTurn.ts), never the held message. S4.4 will release the held message on a reply.
//
// FAIL-SAFE: a kind with no line of its own gets the general line, which says nothing about money. The template form (WhatsApp outside
// the 24-hour window) is not sent until hidden-form templates are approved: the caller drops the template, so the sender records it
// as not sent (no_window), exactly as for any message with no template.
// The caller never passes the real message's template with the hidden text: its variables would carry the figures.
import type { OutboundKind } from '../types';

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
