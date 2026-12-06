// WhatsApp's 24-hour window and the approved templates Stash may send outside it (task 8.1).
//
// WhatsApp lets a business send free text only within 24 hours of the person's LAST message to it. Outside that window the only thing
// that may go is an approved template, sent through Twilio's Content API (a ContentSid and ContentVariables, no Body). iMessage has no
// window: nothing here applies to it.
//
// This file is the one table that decides, for every OutboundKind, what happens outside the window: which templates it may go as, or
// "only inside the window" (then it is not sent; what it carried stays owed, or waits for the person's next text). A test fails when a
// kind has no entry, and test/whatsappWindow.spec.ts keeps docs/whatsapp-templates.md in step with the names and variable counts here.
//
// FAIL-SAFE (the safe direction is silence): when it is not sure the window is open (no inbound time, a time that cannot be read, a
// time in the future, exactly 24 hours) the window is CLOSED. Outside it, a message with no template, a template with no approved id
// (SID) set, or a second template on the same day is not sent at all.
//
// Variables are engine figures only: every builder below takes amounts in minor units (Pence), days (IsoDay), counts, the person's own
// name as stored, or a label the engine read from the bank (a bill, a subscription, a payer), and writes them with the same format
// functions the free text uses. No model text ever reaches a variable (a plan's label can come from a model, so the plan templates carry
// figures only). A variable that breaks WhatsApp's rules (empty, a new line, a tab, four spaces in a row, too long) makes the whole
// template null: the message then waits for the window instead.
import type { DayState, IsoDay, OutboundKind, OutboundMessage, Pence, SendOptions, TemplateCall, TemplateLang, WeekReview } from '../types';
import { billAmount, day as dayText, displayName, dueWhen, money } from '../copy/format';
import { ceilToPound, floorToPound, threshold } from '../money';
import { normalisePhone } from '../store/store';
import { reminderWhy } from '../copy/messages';
import { WAITLIST_WELCOME } from '../copy/waitlist';
import type { ReminderReason } from '../scheduler/proactive';
import { HIDDEN_TEMPLATES } from '../lock/hiddenForm';

// ---------------------------------------------------------------------------
// The window
// ---------------------------------------------------------------------------

/** WhatsApp's customer-service window: free text only within this long of the person's last message. */
export const WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * Is the 24-hour window open at `now`, given the person's last WhatsApp message to Stash (flags.lastInboundAt)?
 * FAIL-SAFE: closed when there is no time, it cannot be read, it is in the future (a clock oddity), or it is exactly 24 hours old or more.
 */
export function windowOpen(lastInboundAt: string | undefined, now: Date): boolean {
  if (!lastInboundAt) return false;
  const at = new Date(lastInboundAt).getTime();
  const nowMs = now.getTime();
  if (!Number.isFinite(at) || !Number.isFinite(nowMs)) return false;
  const age = nowMs - at;
  return age >= 0 && age < WINDOW_MS;
}

// ---------------------------------------------------------------------------
// Owner defaults (each one named; PLAN.md 14.1 and docs/whatsapp-templates.md section 6 hold the questions)
// ---------------------------------------------------------------------------

/** OWNER QUESTION 1: outside the window, at most this many templates a day per person (the local day), whatever the kind. */
export const MAX_TEMPLATES_A_DAY = 1;
/**
 * Owner, 3 Dec 2026: the one-a-day limit is for routine updates (the morning figure, the evening, the recap, a heads-up). A template
 * the person asked for, or one about a problem with their bank link or their payment, is neither counted by it nor held back by it:
 * a payment they booked, money in they asked to be told about, an ended bank link (and "you're linked again"), a failed payment, an
 * ended subscription. Private mode's hidden form is not one of these (it goes under the daily limit, as before).
 */
export const OUTSIDE_DAILY_LIMIT: ReadonlySet<string> = new Set([
  'stash_booked_payment_due', 'stash_money_in',
  'stash_bank_link_ended', 'stash_bank_relinked',
  'stash_payment_failed', 'stash_subscription_ended', 'stash_refund_ended', 'stash_refund_ended_no_restart',
]);
/** Is this template outside the one-a-day limit? */
export const outsideDailyLimit = (name: string): boolean => OUTSIDE_DAILY_LIMIT.has(name);
/** FAIL-SAFE: even those stop at this many a day per person (each one costs money, and a fault must never text someone all day). */
export const MAX_UNCOUNTED_TEMPLATES_A_DAY = 8;
/** OWNER QUESTION 1: outside the window the day's template carries the LEAD part only; everything else stays owed (or waits) for the next message. */
export const OUTSIDE_WINDOW_CARRIES = 'lead' as const;
/** OWNER QUESTION 2: a template whose button opens the pay page is submitted as MARKETING; every other template as UTILITY. */
export const PAY_LINK_CATEGORY = 'MARKETING' as const;
export const OTHER_CATEGORY = 'UTILITY' as const;
/** OWNER QUESTION 4: one en_GB set and one en set of the same templates; Nigerian numbers get en, everyone else en_GB. */
export const TEMPLATE_LANGUAGES: readonly TemplateLang[] = ['en_GB', 'en'];
export const EN_PREFIXES: readonly string[] = ['+234'];
/** The longest a single variable may be (WhatsApp's own limit is the whole body; this keeps a variable a figure or a short label). */
export const MAX_VAR_CHARS = 120;

/** The template language for a phone number: `en` for Nigerian numbers, `en_GB` for everyone else. */
export function templateLanguage(phone: string): TemplateLang {
  const e164 = normalisePhone(phone);
  return EN_PREFIXES.some((p) => e164.startsWith(p)) ? 'en' : 'en_GB';
}

// ---------------------------------------------------------------------------
// The templates
// ---------------------------------------------------------------------------

export type TemplateCategory = typeof PAY_LINK_CATEGORY | typeof OTHER_CATEGORY;

export interface TemplateDef {
  /** The body, word for word as submitted. `{{1}}`, `{{2}}` in order. */
  body: string;
  /** What each body variable holds, in order. */
  vars: readonly string[];
  /** A URL button. Its one variable (the person's token) comes after the body's: number vars.length + 1. */
  button?: { text: string; path: 'pay' | 'billing' | 'link' };
  /**
   * A quick-reply button (owner, 3 Dec 2026: "after 24 hours"). It takes no variable. A tap arrives as a text FROM the person saying
   * exactly these words (Twilio: Body and ButtonText), so it opens the 24-hour window and Stash can answer in full, in its own words,
   * as it does on iMessage (brain/tapTurn.ts reads the words; typing them does the same). At most QUICK_REPLY_MAX_CHARS characters.
   */
  quick?: { text: string };
  /**
   * Set (2, 3, ...) when the body changed after WhatsApp approved it. An approved body cannot be edited through Twilio, so the new
   * wording is submitted under `<name>_v<revision>` (submitName below). The name in code and the env var names do not change: once Meta
   * approves the new one, put its SID in the same WA_TEMPLATE_<NAME>_<LANG> setting. Until then the old SID keeps sending the old words.
   */
  revision?: number;
}

/** The name a template is created and submitted under on Twilio and Meta: its own name, or `<name>_v<revision>` once its body changed. */
export function submitName(name: string, def: { revision?: number }): string {
  return def.revision && def.revision > 1 ? `${name}_v${def.revision}` : name;
}

/** Twilio's limit on a quick-reply button's words (twilio/quick-reply `title`, checked 3 Dec 2026). */
export const QUICK_REPLY_MAX_CHARS = 20;

// Owner, 3 Dec 2026 (WhatsApp after 24 hours): the two weekly recaps say "Tap the button" and carry a "Full recap" quick reply
// (revision 2 of each: submitted as <name>_v2; until its SID is set the approved words, "Reply to this message", keep going).
const T = <K extends string>(defs: Record<K, TemplateDef>) => defs;

export const TEMPLATES = T({
  // Daily and weekly
  stash_weekly_recap: {
    body: 'Your week with Stash: {{1}} spent of {{2}}. Next week you can spend {{3}}, about {{4}} a day. Tap the button for the full recap.',
    revision: 2,
    quick: { text: 'Full recap' },
    vars: ['spent this week', "this week's amount", "next week's amount", 'about a day next week'],
  },
  stash_weekly_recap_late: {
    body: 'Last week with Stash: {{1}} spent of {{2}}. This week you can spend {{3}}, about {{4}} a day. Tap the button for the full recap.',
    revision: 2,
    quick: { text: 'Full recap' },
    vars: ['spent last week', "last week's amount", "this week's amount", 'about a day this week'],
  },
  stash_daily_morning: {
    body: "Morning {{1}} ☀️ You've got {{2}} to spend today, and {{3}} left this week.",
    vars: ['their name as stored', 'left to spend today', 'left this week'],
  },
  stash_daily_morning_why: {
    body: "Morning {{1}} ☀️ {{2}} You've got {{3}} to spend today, and {{4}} left this week.",
    vars: ['their name as stored', 'why this morning matters, one sentence (copy reminderWhy, template words)', 'left to spend today', 'left this week'],
  },
  // R8-4 (23 Nov 2026): "No stress" is gone from the four over templates (a template cannot tell a small overshoot from a big one, and
  // the owner read it as dismissive on a big one). Revision 2 of each: submitted as <name>_v2.
  stash_over_today: {
    body: "Heads up: today's {{1}} is {{2}} over your {{3}} for today. You've got {{4}} left for the week.",
    revision: 2,
    vars: ['spent today', 'over', "today's amount", 'left for the week'],
  },
  stash_over_week: {
    body: "You've gone {{1}} past this week's {{2}}. Next week starts fresh on Monday.",
    revision: 2,
    vars: ['past the week', "this week's amount"],
  },
  stash_over_on_day: {
    body: 'Heads up: on {{1}} you spent {{2}}, {{3}} over your {{4}} for that day. Your amounts already take it into account.',
    revision: 2,
    vars: ['the day it happened', 'spent that day', 'over', "that day's amount"],
  },
  stash_over_yesterday: {
    body: "Morning {{1}} ☀️ Yesterday you spent {{2}}, {{3}} over your {{4}}. Today's amount already takes it into account.",
    revision: 2,
    vars: ['their name as stored', 'spent yesterday', 'over', "yesterday's amount"],
  },
  stash_evening_new_daily: {
    body: 'Today: {{1}} spent. Your new daily amount is {{2}} {{3}}. Reply any time to see where you stand.',
    vars: ['spent today', 'the new daily amount', 'for tomorrow / for the next N days'],
  },
  stash_evening_week_left: {
    body: "Today: {{1}} spent. You've got {{2}} left of this week's amount. Next week starts fresh on Monday.",
    vars: ['spent today', 'left this week'],
  },
  stash_evening_week_over: {
    body: "Today: {{1}} spent. You're {{2}} past this week's amount. Next week starts fresh on Monday.",
    vars: ['spent today', 'past the week'],
  },
  stash_bill_heads_up: {
    body: "Heads up: {{1}} {{2}} goes out {{3}}. It's already set aside, nothing to do.",
    vars: ['the bill as the bank shows it', 'amount', 'today / tomorrow / on Mon 1 Dec'],
  },
  stash_pay_landed: {
    body: 'Good news: your {{1}} just landed in your bank account, {{2}} in total. Your spending amount for this week is now {{3}}. Reply if you want the details.',
    vars: ['the pay as the bank shows it', 'amount', "this week's amount now"],
  },
  stash_subscription_reminder: {
    body: 'Heads up, these regular payments are coming out of your account {{1}}: {{2}}. Reply here if you have any questions about them.',
    vars: ['today / tomorrow', 'one line: each subscription and its amount'],
  },
  stash_plan_tomorrow: {
    body: 'Your plan for tomorrow 🎉 Your usual day is {{1}}, and as a one-off you could go up to {{2}}. Enjoy it.',
    vars: ['a usual day', 'the most the day can take'],
  },
  stash_plan_today: {
    body: "Have a good one today 🎉 You've got {{1}} for today, and as a one-off up to {{2}}. Enjoy it.",
    vars: ['a usual day', 'the most the day can take'],
  },
  // Trial and payment
  stash_trial_ends_tomorrow: {
    body: "Your free week ends tomorrow. If Stash is helping, it's {{1}} after that and you can cancel anytime. I'll send the link tomorrow.",
    vars: ['the price line'],
  },
  stash_trial_ends_tomorrow_link_sent: {
    body: "Your free week ends tomorrow. If Stash is helping, it's {{1}} after that and you can cancel anytime. Use the link I sent on Sunday to keep it.",
    vars: ['the price line'],
  },
  stash_trial_pay_link: {
    body: 'Your free week ends {{1}}. Keep Stash for {{2}}. Cancel anytime.',
    vars: ['today / tomorrow / on Sat 14 Nov', 'the price line'],
    button: { text: 'Keep Stash', path: 'pay' },
  },
  stash_trial_ended_link: {
    body: "Your free week has ended. Keep Stash for {{1}}. Cancel anytime. Reply HELP if it isn't working.",
    vars: ['the price line'],
    button: { text: 'Keep Stash', path: 'pay' },
  },
  // A founder's free period ending (task 8.3, billing/founders.ts). Never "free week": their free period is months long.
  stash_founder_ends_tomorrow: {
    body: "Your free period as a Stash founder ends tomorrow, {{1}}. If Stash is helping, it's {{2}} after that and you can cancel anytime. I'll send the link tomorrow.",
    vars: ['their last free day', 'the price line'],
  },
  stash_founder_pay_link: {
    body: 'Your free period as a Stash founder ends today, {{1}}. Keep Stash for {{2}}. Cancel anytime.',
    vars: ['their last free day', 'the price line'],
    button: { text: 'Keep Stash', path: 'pay' },
  },
  stash_founder_ended_link: {
    body: "Your free period as a Stash founder has ended. Keep Stash for {{1}}. Cancel anytime. Reply HELP if it isn't working.",
    vars: ['the price line'],
    button: { text: 'Keep Stash', path: 'pay' },
  },
  stash_payment_check: {
    body: "Just checking: did the payment go through OK? If something went wrong, tap the button to try again. Reply HELP if it isn't working.",
    vars: [],
    button: { text: 'Try again', path: 'pay' },
  },
  stash_trial_price_pending: {
    body: 'Your free week is nearly over, and the price for Nigeria is coming soon. You can keep using Stash for now.',
    vars: [],
  },
  stash_paid_thanks: {
    body: "Thanks, you're all set. Stash is {{1}} and you can cancel anytime.",
    vars: ['the price line'],
  },
  stash_payment_failed: {
    body: "Your Stash payment didn't go through. Update it with the button below and you'll keep your updates.",
    vars: [],
    button: { text: 'Update payment', path: 'billing' },
  },
  stash_subscription_ended: {
    body: "Your Stash subscription has ended, so I've stopped your updates. To restart it ({{1}}), use the button below.",
    vars: ['the price line'],
    button: { text: 'Restart Stash', path: 'pay' },
  },
  stash_refund_ended: {
    body: "Your payment was refunded, so I've stopped your updates. To restart Stash, use the button below.",
    vars: [],
    button: { text: 'Restart Stash', path: 'pay' },
  },
  // A refund whose subscription is not yet cancelled at Stripe: no restart button (a second live subscription must never start).
  stash_refund_ended_no_restart: {
    body: "Your payment was refunded, so I've stopped your updates. To restart Stash, email support@stashai.co.uk.",
    vars: [],
  },
  // Bank link
  stash_bank_link_ended: {
    body: "Your bank link has ended, so I can't see your new spending. Linking it again takes a minute. Use the button below.",
    vars: [],
    button: { text: 'Link my bank', path: 'link' },
  },
  stash_bank_link_upgrade: {
    body: 'To keep your spending up to date every day, I need you to link your bank once more. It takes a minute. Use the button below.',
    vars: [],
    button: { text: 'Link my bank', path: 'link' },
  },
  stash_bank_relinked: {
    body: "You're linked again. I'm reading your latest spending now.",
    vars: [],
  },
  // Run 8 task 17.1 (URGENT_NOTES_ENABLED=1, owner question 147): split and owed notes that no longer wait for another message.
  // Drafts, submitted in task 19.6; until a SID is set they wait for the window. No split label, link or bank detail is a variable.
  stash_split_paid: {
    body: "Good news: {{1}} paid you {{2}} for a bill you split. I've marked it as paid.",
    vars: ["the friend's first name as the person typed it", 'the amount that came in'],
  },
  stash_split_check: {
    body: "Money in: {{1}} came in from {{2}}. Is this from {{3}}? Reply yes and I'll mark it paid, or no if it isn't.",
    vars: ['the amount that came in', 'the payer as the bank shows it', "the friend's first name as the person typed it"],
  },
  stash_owe_reminder: {
    body: "Reminder: you said you owe {{1}} {{2}}. Pay them in your own bank app, then tell me and I'll tick it off.",
    vars: ["the friend's first name as the person typed it", 'the amount owed'],
  },
  // Run 9 task 23.1 (LARGE_PAYMENT_ENABLED=1 only): the big payment note outside the window. Draft; until a SID is set it waits for the
  // window. The merchant is the bank's description cleaned as the engine cleans it (engine/normalise.ts merchantName); the rest are figures.
  stash_large_payment: {
    body: 'Big payment: {{1}} went to {{2}} {{3}}. That leaves you {{4}} for today.',
    vars: ['the amount', 'the merchant as the bank shows it, cleaned', 'today / yesterday', "today's figure (as \"what can I spend today\" says it)"],
  },
  // Owner, 3 Dec 2026 (WhatsApp after 24 hours). Each carries a quick reply: the tap is a text from the person, so the window opens and
  // the full message follows in Stash's own words (brain/tapTurn.ts).
  stash_money_in: {
    body: 'Money in: {{1}}. Tap the button to see how your week looks now.',
    quick: { text: 'How am I doing?' },
    vars: ['what came in, on one line: the amount and who from, or how many payments and their total'],
  },
  stash_booked_payment_due: {
    body: "It's time for the {{1}} to {{2}} you booked. Tap the button and I'll send the link to approve it in your bank. Nothing is sent until you approve it.",
    quick: { text: 'Send the link' },
    vars: ['the amount booked', 'who it pays, the name they saved'],
  },
  stash_question_waiting: {
    body: "I have a quick question about a payment in your account, so your figures stay right. Tap the button and I'll ask it.",
    quick: { text: 'Ask me' },
    vars: [],
  },
  // NOTICING_ENABLED=1 only (owner, 6 Dec 2026: "build out the rest of it"): the week's habit update outside the window. No variables:
  // no figure, no shop, no name. The tap is a text from the person saying "My habits", so the window opens and the update itself
  // follows in Stash's own words (brain/noticingTurn.ts). Draft; until a SID is set the update waits for the window.
  stash_habits_update: {
    body: "Your weekly update on your spending habits is ready. Tap the button and I'll send it.",
    quick: { text: 'My habits' },
    vars: [],
  },
  // Security run S4.4 (private mode, PASSKEY_ENABLED=1 and the person turned it on): the hidden form of a proactive message outside the
  // window. No variables: no figure, no shop, no bank, no name. Drafts; until a SID is set they are not sent (no_template).
  stash_hidden_morning: { body: HIDDEN_TEMPLATES.stash_hidden_morning, vars: [] },
  stash_hidden_evening: { body: HIDDEN_TEMPLATES.stash_hidden_evening, vars: [] },
  stash_hidden_weekly: { body: HIDDEN_TEMPLATES.stash_hidden_weekly, vars: [] },
  stash_hidden_update: { body: HIDDEN_TEMPLATES.stash_hidden_update, vars: [] },
});

export type TemplateName = keyof typeof TEMPLATES;
export const TEMPLATE_NAMES = Object.keys(TEMPLATES) as TemplateName[];

/** MARKETING for a template whose button opens the pay page (PAY_LINK_CATEGORY), UTILITY otherwise. */
export function categoryOf(name: TemplateName): TemplateCategory {
  return (TEMPLATES[name] as TemplateDef).button?.path === 'pay' ? PAY_LINK_CATEGORY : OTHER_CATEGORY;
}

/** How many ContentVariables a template takes: its body's, plus one for a URL button. */
export function varCount(name: TemplateName): number {
  const def: TemplateDef = TEMPLATES[name];
  return def.vars.length + (def.button ? 1 : 0);
}

// ---------------------------------------------------------------------------
// THE table: every OutboundKind, outside the window
// ---------------------------------------------------------------------------

export type KindRule =
  /** Not sent outside the window: what it carried stays owed, or waits for the person's next text. */
  | { outside: 'window_only'; why: string }
  /** Goes as one of these templates (the caller builds it from engine figures, with the builder named in `fill`). */
  | { outside: 'template'; templates: readonly TemplateName[]; fill: string };

const only = (why: string): KindRule => ({ outside: 'window_only', why });

export const KIND_RULES: Record<OutboundKind, KindRule> = {
  welcome: only('held until their first text, which opens the window'),
  // Owner, 3 Dec 2026: the question itself is still never a template. Outside the window one nudge goes ("I have a quick question",
  // with an "Ask me" button); the tap opens the window and the question is asked in full (brain/tapTurn.ts).
  question: { outside: 'template', templates: ['stash_question_waiting'], fill: 'questionWaitingTemplate (no variables); the question itself is asked inside the window, after the tap or their next text' },
  answer_ack: only('a reply to their answer'),
  daily_reminder: {
    outside: 'template', templates: ['stash_daily_morning', 'stash_daily_morning_why', 'stash_over_week', 'stash_over_today', 'stash_over_yesterday', 'stash_over_on_day', 'stash_hidden_morning'],
    fill: 'dailyMorningTemplate (DayState, and the reason when it is important: reminderImportance); with an over-alert held, the alert\'s own template (heldOverTemplate) instead; private mode (S4.4): the hidden form',
  },
  over_alert: {
    outside: 'template', templates: ['stash_over_today', 'stash_over_week', 'stash_over_yesterday', 'stash_over_on_day', 'stash_hidden_update'],
    fill: 'overAlertTemplate, overYesterdayTemplate, overOnDayTemplate (DayState, the held alert\'s figures); private mode (S4.4): the hidden form',
  },
  eod_rebalance: { outside: 'template', templates: ['stash_evening_new_daily', 'stash_evening_week_left', 'stash_evening_week_over', 'stash_hidden_evening'], fill: 'eveningTemplate (DayState, tomorrowDaily); private mode (S4.4): the hidden form' },
  weekly_review: { outside: 'template', templates: ['stash_weekly_recap', 'stash_weekly_recap_late', 'stash_hidden_weekly'], fill: 'weeklyRecapTemplate (WeekReview); private mode (S4.4): the hidden form' },
  goal_confirm: only('answers their own goal text'),
  goal_update: only('answers their own text'),
  bill_heads_up: { outside: 'template', templates: ['stash_bill_heads_up', 'stash_hidden_update'], fill: 'billHeadsUpTemplate (obligation label, amount, due day); private mode (S4.4): the hidden form' },
  income_landed: { outside: 'template', templates: ['stash_pay_landed', 'stash_hidden_update'], fill: 'payLandedTemplate (income label, amount, week now); private mode (S4.4): the hidden form' },
  reply: {
    outside: 'template', templates: ['stash_bank_relinked', 'stash_booked_payment_due'],
    fill: 'bankRelinkedTemplate (the one text after the bank page); bookedPaymentTemplate (a booked payment at its time: amount and the saved name; the link follows the tap); every other reply is window only',
  },
  system: only('paused notices answer a text'),
  intro: only('held until their first text'),
  link: { outside: 'template', templates: ['stash_bank_link_ended', 'stash_bank_link_upgrade', 'stash_hidden_update'], fill: 'relinkTemplate (relink reason, relink token); the sign-up link is window only; private mode (S4.4): the hidden form' },
  bank_linked: only('the bank page opens from a link sent in reply to their text'),
  digest: only('part of the linking chat'),
  budget: only('part of the linking chat'),
  subscriptions: only('part of the linking chat'),
  sub_reminder: { outside: 'template', templates: ['stash_subscription_reminder', 'stash_hidden_update'], fill: 'subReminderTemplate (subscription labels and amounts); private mode (S4.4): the hidden form' },
  trial: {
    outside: 'template',
    templates: [
      'stash_trial_ends_tomorrow', 'stash_trial_ends_tomorrow_link_sent', 'stash_trial_pay_link', 'stash_trial_ended_link', 'stash_payment_check',
      'stash_trial_price_pending', 'stash_paid_thanks', 'stash_founder_ends_tomorrow', 'stash_founder_pay_link', 'stash_founder_ended_link',
      'stash_hidden_update',
    ],
    fill: 'trialTemplate (trial step, founder or not, end day, price line, pay token), paidThanksTemplate, founderEndsTomorrowTemplate, founderPayLinkTemplate, founderEndedLinkTemplate; private mode (S4.4): the hidden form',
  },
  billing: {
    outside: 'template', templates: ['stash_payment_failed', 'stash_subscription_ended', 'stash_refund_ended', 'stash_refund_ended_no_restart', 'stash_hidden_update'],
    fill: 'billingTemplate (note kind, restart allowed, price line, pay token), paymentFailedTemplate, subscriptionEndedTemplate, refundEndedTemplate; CANCEL / BILLING answers are window only; private mode (S4.4): the hidden form',
  },
  event_eve: { outside: 'template', templates: ['stash_plan_tomorrow', 'stash_plan_today', 'stash_hidden_update'], fill: 'planTemplate (EventRoom figures only, never the label); private mode (S4.4): the hidden form' },
  optout: only('every one answers a STOP, START, HELP or DELETE text'),
  // Run 7 (task 9.1): declared, nothing sends these yet. Window only until a template is approved (task 14.1 writes the texts, unsubmitted).
  basket_ask: only('the basket question rides a reply or that day\'s message; never its own template'),
  split_nudge: only('a "has Jay paid?" nudge rides a message under the daily rules; never its own template'),
  plan_suggest: only('a plan suggestion is the Sunday review\'s one prompt; it waits for the window with the full review'),
  // Run 8 task 17.1 (URGENT_NOTES_ENABLED=1): their own message (brain/urgent.ts); outside the window only as their template.
  split_paid: { outside: 'template', templates: ['stash_split_paid', 'stash_hidden_update'], fill: 'splitPaidTemplate (friend first name, amount); private mode (S4.4): the hidden form' },
  split_check: { outside: 'template', templates: ['stash_split_check', 'stash_hidden_update'], fill: 'splitCheckTemplate (amount, payer as the bank shows it, friend first name); private mode (S4.4): the hidden form' },
  owe_reminder: { outside: 'template', templates: ['stash_owe_reminder', 'stash_hidden_update'], fill: 'oweReminderTemplate (friend first name, amount owed; task 17.3); private mode (S4.4): the hidden form' },
  // Run 9 task 23.1 (LARGE_PAYMENT_ENABLED=1): the day's one message, or (URGENT_NOTES_ENABLED=1) its own message at once (brain/urgent.ts).
  large_payment: { outside: 'template', templates: ['stash_large_payment', 'stash_hidden_update'], fill: 'largePaymentTemplate (amount, merchant cleaned, today / yesterday, today\'s figure); private mode (S4.4): the hidden form' },
  // NOTICING_ENABLED=1 (brain/noticingTurn.ts): the week's habit update. Outside the window one nudge goes ("your update is ready",
  // with a "My habits" button) when the day's one template is still free; the tap opens the window and the update follows in full.
  // Never in private mode (nothing about habits is sent by itself there); the hidden form is listed so that could never leak one.
  noticed: { outside: 'template', templates: ['stash_habits_update', 'stash_hidden_update'], fill: 'habitsUpdateTemplate (no variables); the update itself is said inside the window, after the tap or their next "my habits"; private mode (S4.4): never sent, the hidden form is the fail-safe' },
  // NOTIFY_PREFS_ENABLED=1 (brain/moneyInNote.ts). Owner, 3 Dec 2026: outside the window it goes as its template.
  money_in: { outside: 'template', templates: ['stash_money_in', 'stash_hidden_update'], fill: 'moneyInTemplate (the bank\'s own amounts to the penny and the payer as the bank shows it); private mode (S4.4): the hidden form' },
};

// ---------------------------------------------------------------------------
// Twilio settings: one approved template id (Content SID) per template and language
// ---------------------------------------------------------------------------

type Env = Record<string, string | undefined>;

/** The env var holding a template's SID: WA_TEMPLATE_<NAME without stash_>_<LANG>, e.g. WA_TEMPLATE_WEEKLY_RECAP_EN_GB. */
export function templateEnvName(name: TemplateName, lang: TemplateLang): string {
  return `WA_TEMPLATE_${name.replace(/^stash_/, '').toUpperCase()}_${lang.toUpperCase()}`;
}

/** A Twilio Content SID: HX and 32 hex characters. */
const SID = /^HX[0-9a-f]{32}$/i;

/** The approved Content SID for this template in this language, or null (missing or not a SID: FAIL-SAFE, then nothing is sent). */
export function templateSid(env: Env, name: string, lang: TemplateLang): string | null {
  if (!(name in TEMPLATES)) return null;
  const v = env[templateEnvName(name as TemplateName, lang)]?.trim();
  return v && SID.test(v) ? v : null;
}

/**
 * Task 8.9: the one welcome to paid-waitlist buyers before the beta opens (scripts/waitlist-welcome.ts). Stash texts first, so on WhatsApp
 * it can only go as this approved template: UTILITY, no variables, an en_GB and an en copy, the body WAITLIST_WELCOME word for word.
 * It is not in TEMPLATES because no OutboundKind sends it: it goes to buyers who have no account, never through the sender.
 * Env: WA_TEMPLATE_WAITLIST_WELCOME_EN_GB / _EN. FAIL-SAFE: no SID (or a value that is not one) means it is not sent (no_template).
 */
export const WAITLIST_WELCOME_TEMPLATE = {
  name: 'waitlist_welcome',
  body: WAITLIST_WELCOME,
  vars: [] as readonly string[],
  category: OTHER_CATEGORY,
  envName: (lang: TemplateLang): string => `WA_TEMPLATE_WAITLIST_WELCOME_${lang.toUpperCase()}`,
  sid: (env: Env, lang: TemplateLang): string | null => {
    const v = env[`WA_TEMPLATE_WAITLIST_WELCOME_${lang.toUpperCase()}`]?.trim();
    return v && SID.test(v) ? v : null;
  },
} as const;

/**
 * Is this template call one Stash may send as `kind`? The name must be one the table allows for the kind, and the variables must be
 * exactly as many as the template takes, each a short single line (WhatsApp refuses a new line, a tab or four spaces in a row).
 */
export function validCall(kind: OutboundKind, call: TemplateCall | undefined): call is TemplateCall {
  if (!call) return false;
  const rule = KIND_RULES[kind];
  if (rule.outside !== 'template' || !(rule.templates as readonly string[]).includes(call.name)) return false;
  if (call.vars.length !== varCount(call.name as TemplateName)) return false;
  return call.vars.every(validVar);
}

function validVar(v: string): boolean {
  return typeof v === 'string' && v.trim().length > 0 && v.length <= MAX_VAR_CHARS && !/[\n\r\t]/.test(v) && !/ {4}/.test(v);
}

/** Twilio's ContentVariables: {"1": "...", "2": "..."}. */
export function contentVariables(vars: readonly string[]): string {
  return JSON.stringify(Object.fromEntries(vars.map((v, i) => [String(i + 1), v])));
}

// ---------------------------------------------------------------------------
// Builders: engine figures in, a template call out (null when the figures do not fit a template: the message waits for the window)
// ---------------------------------------------------------------------------

function call(name: TemplateName, vars: string[]): TemplateCall | null {
  const out = { name, vars };
  return vars.length === varCount(name) && vars.every(validVar) ? out : null;
}

/** A label from the bank, on one line. */
const label = (s: string): string => s.replace(/\s+/g, ' ').trim();

/** The weekly review's headline and next week's amount (the rest of the review follows a reply). Same rounding as copy weeklyReview. */
export function weeklyRecapTemplate(r: WeekReview, late = false): TemplateCall | null {
  if (r.budget <= 0) return null;
  const perDay = floorToPound(Math.floor(r.next.budget / 7));
  if (r.next.budget <= 0 || perDay <= 0) return null;
  const spentShown = r.underBudget && r.left > 0 && r.spent >= threshold('whole_figure_from') ? ceilToPound(r.spent) : r.spent;
  return call(late ? 'stash_weekly_recap_late' : 'stash_weekly_recap', [money(spentShown), money(r.budget), money(r.next.budget), money(perDay)]);
}

/**
 * 08:30: today's amount and the week (the over-week form when the week is already over). With an important reason (task 8.5) the
 * template says why first (stash_daily_morning_why), in the template words of copy reminderWhy (engine figures and bank labels, never a
 * plan's label). 'week_over' needs no extra sentence: the over-week form, or "You've got £0 to spend today", already says it.
 */
export function dailyMorningTemplate(name: string, d: DayState, why?: { reason: ReminderReason; today: IsoDay } | null): TemplateCall | null {
  if (d.overWeek || d.remainingWeek < 0) return overWeekTemplate(d);
  const who = displayName(name) || 'there';
  const today = money(Math.max(0, d.allowanceToday - d.spentToday));
  const week = money(Math.max(0, d.remainingWeek));
  const sentence = why ? reminderWhy(why.reason, why.today, { template: true }) : null;
  if (sentence) return call('stash_daily_morning_why', [who, label(sentence), today, week]);
  return call('stash_daily_morning', [who, today, week]);
}

function overWeekTemplate(d: DayState): TemplateCall | null {
  const budget = d.spentBeforeToday + d.spentToday + d.remainingWeek;
  return call('stash_over_week', [money(-d.remainingWeek), money(budget)]);
}

/** An over-budget alert from today's figures. */
export function overAlertTemplate(d: DayState): TemplateCall | null {
  if (d.overWeek) return overWeekTemplate(d);
  const over = Math.max(0, d.spentToday - d.allowanceToday);
  return call('stash_over_today', [money(d.spentToday), money(over), money(d.allowanceToday), money(Math.max(0, d.remainingWeek))]);
}

/** The over-alert held back overnight (quiet hours), told at 08:00. */
export function overYesterdayTemplate(name: string, spent: Pence, allowance: Pence): TemplateCall | null {
  if (spent <= allowance) return null;
  return call('stash_over_yesterday', [displayName(name) || 'there', money(spent), money(spent - allowance), money(allowance)]);
}

/** A held over-alert told two or more days after it happened (it could not go before): the day is named. */
export function overOnDayTemplate(day: IsoDay, spent: Pence, allowance: Pence): TemplateCall | null {
  if (spent <= allowance) return null;
  return call('stash_over_on_day', [dayText(day), money(spent), money(spent - allowance), money(allowance)]);
}

/** 20:30: the rebalance. Same branches as copy eodRebalance. */
export function eveningTemplate(i: { spentToday: Pence; tomorrow: { amount: Pence; days: number } | null; remainingWeek: Pence; overWeek: boolean }): TemplateCall | null {
  if (i.overWeek || i.remainingWeek < 0) return call('stash_evening_week_over', [money(i.spentToday), money(-i.remainingWeek)]);
  if (i.remainingWeek === 0 || !i.tomorrow || i.tomorrow.days <= 0) return call('stash_evening_week_left', [money(i.spentToday), money(i.remainingWeek)]);
  const span = i.tomorrow.days === 1 ? 'for tomorrow' : `for the next ${i.tomorrow.days} days`;
  return call('stash_evening_new_daily', [money(i.spentToday), money(i.tomorrow.amount), span]);
}

/** A bill going out soon (the lead bill only: one template carries one bill). */
export function billHeadsUpTemplate(i: { label: string; amount: Pence; due: IsoDay; today: IsoDay }): TemplateCall | null {
  return call('stash_bill_heads_up', [label(i.label), billAmount(i.amount), dueWhen(i.due, i.today)]);
}

/** Pay that landed, and the week's amount as the engine has it now. */
export function payLandedTemplate(i: { label: string; amount: Pence; after: Pence }): TemplateCall | null {
  const clean = label(i.label).replace(/^(salary|wages|pay|income|allowance|benefit|student loan)\s+from\s+/i, '');
  const what = /\bpay\b/i.test(clean) ? clean : `${clean} pay`;
  return call('stash_pay_landed', [what, money(i.amount), money(i.after)]);
}

/** Subscriptions coming out on one day, as one line. */
export function subReminderTemplate(items: readonly { label: string; amount: Pence }[], when: 'today' | 'tomorrow'): TemplateCall | null {
  if (items.length === 0) return null;
  return call('stash_subscription_reminder', [when, items.map((i) => `${label(i.label)} ${billAmount(i.amount)}`).join(', ')]);
}

/** A plan the person told Stash about: figures only (the label can come from a model, so it never goes in a variable). */
export function planTemplate(room: { usual: Pence; stretch: Pence } | null, lead: 'today' | 'tomorrow'): TemplateCall | null {
  if (!room || room.usual <= 0) return null;
  return call(lead === 'today' ? 'stash_plan_today' : 'stash_plan_tomorrow', [money(room.usual), money(Math.max(room.usual, room.stretch))]);
}

/** The trial message for a step of brain/trial.ts trialDue. `price` is the price line (null: no price in their country yet). */
export function trialTemplate(i: {
  step: 'notice' | 'link' | 'follow_up' | 'link_late'; price: string | null; linkSent: boolean; endDay: IsoDay | null; today: IsoDay; payToken: string | undefined;
  /** On the founder clock (brain/trial.ts founderClock gives an end): founder words, never "free week". */
  founder?: boolean;
}): TemplateCall | null {
  if (!i.price) return call('stash_trial_price_pending', []);
  if (i.founder) {
    switch (i.step) {
      case 'notice': return i.endDay ? founderEndsTomorrowTemplate({ endDay: i.endDay, price: i.price }) : null;
      case 'link': return i.endDay ? founderPayLinkTemplate({ endDay: i.endDay, price: i.price, payToken: i.payToken }) : null;
      case 'follow_up': return paymentCheckTemplate(i.payToken);
      case 'link_late': return founderEndedLinkTemplate({ price: i.price, payToken: i.payToken });
    }
  }
  switch (i.step) {
    case 'notice': return call(i.linkSent ? 'stash_trial_ends_tomorrow_link_sent' : 'stash_trial_ends_tomorrow', [i.price]);
    case 'link': {
      if (!i.endDay || !i.payToken) return null;
      const when = i.endDay <= i.today ? 'today' : dueWhen(i.endDay, i.today);
      return call('stash_trial_pay_link', [when, i.price, i.payToken]);
    }
    case 'follow_up': return i.payToken ? call('stash_payment_check', [i.payToken]) : null;
    case 'link_late': return i.payToken ? call('stash_trial_ended_link', [i.price, i.payToken]) : null;
  }
}

/** The thanks after a payment made on the web page (brain/trial.ts markPaid). `price` = priceForUser(profile)?.line ?? null. */
export function paidThanksTemplate(price: string | null): TemplateCall | null {
  return price ? call('stash_paid_thanks', [price]) : null;
}

/** "Did the payment go through?" with the pay button (the day after the last free day). */
export function paymentCheckTemplate(payToken: string | undefined): TemplateCall | null {
  return payToken ? call('stash_payment_check', [payToken]) : null;
}

/** A founder's notice the day before their last free day. `endDay` = that last free day (local), written 'Sat 14 Nov'. */
export function founderEndsTomorrowTemplate(i: { endDay: IsoDay; price: string }): TemplateCall | null {
  return call('stash_founder_ends_tomorrow', [dayText(i.endDay), i.price]);
}

/** A founder's pay link, on their last free day. */
export function founderPayLinkTemplate(i: { endDay: IsoDay; price: string; payToken: string | undefined }): TemplateCall | null {
  return i.payToken ? call('stash_founder_pay_link', [dayText(i.endDay), i.price, i.payToken]) : null;
}

/** A founder's first link after the free period ended (the last day's link never went out). */
export function founderEndedLinkTemplate(i: { price: string; payToken: string | undefined }): TemplateCall | null {
  return i.payToken ? call('stash_founder_ended_link', [i.price, i.payToken]) : null;
}

/** A payment that did not go through (the button opens the billing portal). */
export function paymentFailedTemplate(payToken: string | undefined): TemplateCall | null {
  return payToken ? call('stash_payment_failed', [payToken]) : null;
}

/** A subscription that ended (not by refund), with the restart button. */
export function subscriptionEndedTemplate(i: { price: string | null; payToken: string | undefined }): TemplateCall | null {
  return i.price && i.payToken ? call('stash_subscription_ended', [i.price, i.payToken]) : null;
}

/**
 * A refund ended their updates. `restartAllowed` = billing/subscription.ts restartAllowed(sub): false (the subscription is not yet cancelled at
 * Stripe) gives the template with NO pay button (support only). FAIL-SAFE: a restart button never goes when it is not allowed.
 */
export function refundEndedTemplate(i: { restartAllowed: boolean; payToken: string | undefined }): TemplateCall | null {
  if (!i.restartAllowed) return call('stash_refund_ended_no_restart', []);
  return i.payToken ? call('stash_refund_ended', [i.payToken]) : null;
}

/** A billing note (billing/notes.ts billingDue): a failed payment, or a subscription that ended (refunded or not). */
export function billingTemplate(i: {
  kind: 'past_due' | 'ended'; refunded: boolean; restartAllowed: boolean; price: string | null; payToken: string | undefined;
}): TemplateCall | null {
  if (i.kind === 'past_due') return paymentFailedTemplate(i.payToken);
  if (i.refunded) return refundEndedTemplate({ restartAllowed: i.restartAllowed, payToken: i.payToken });
  return subscriptionEndedTemplate({ price: i.price, payToken: i.payToken });
}

/** The one re-link text (the bank ended the link, or a link from before live sync). */
export function relinkTemplate(reason: 'upgrade' | undefined, relinkToken: string | undefined): TemplateCall | null {
  if (!relinkToken) return null;
  return call(reason === 'upgrade' ? 'stash_bank_link_upgrade' : 'stash_bank_link_ended', [relinkToken]);
}

/** The text after the person finished the bank page again. */
export function bankRelinkedTemplate(): TemplateCall | null {
  return call('stash_bank_relinked', []);
}

/** Run 8 task 17.1: "Max paid you £30 for a bill you split." (amount already written in the split's currency, to the penny). */
export function splitPaidTemplate(i: { name: string; amount: string }): TemplateCall | null {
  return call('stash_split_paid', [label(i.name), i.amount]);
}

/** Run 8 task 17.1: "£30 came in from A SMITH. Is this from Max? ..." */
export function splitCheckTemplate(i: { amount: string; payer: string; name: string }): TemplateCall | null {
  return call('stash_split_check', [i.amount, label(i.payer), label(i.name)]);
}

/** Run 8 tasks 17.1 / 17.3: "Reminder: you said you owe Jay £20. ..." */
export function oweReminderTemplate(i: { name: string; amount: string }): TemplateCall | null {
  return call('stash_owe_reminder', [label(i.name), i.amount]);
}

/** Run 9 task 23.1: "Big payment: £240 went to Currys today. That leaves you £31 for today." (every figure already written by the copy). */
export function largePaymentTemplate(i: { amount: string; merchant: string; when: 'today' | 'yesterday'; left: string }): TemplateCall | null {
  return call('stash_large_payment', [i.amount, label(i.merchant), i.when, i.left]);
}

/**
 * Owner, 3 Dec 2026: the money-in note outside the window. One payment: "£50 from Junaid Dikko" ("£22.75 refund from Trainline");
 * several: "3 payments, £412.50 in all". `amount` and `total` arrive already written to the penny (copy/moneyInNote.ts).
 */
export function moneyInTemplate(items: readonly { amount: string; from?: string; refund: boolean }[], total: string): TemplateCall | null {
  if (items.length === 0) return null;
  if (items.length > 1) return call('stash_money_in', [`${items.length} payments, ${total} in all`]);
  const i = items[0];
  const from = i.from ? label(i.from) : '';
  return call('stash_money_in', [`${i.amount}${i.refund ? ' refund' : ''}${from ? ` from ${from}` : ''}`]);
}

/** Owner, 3 Dec 2026: a booked payment at its time, outside the window. The link follows their tap (brain/sendLater.ts). */
export function bookedPaymentTemplate(i: { amount: string; name: string }): TemplateCall | null {
  return call('stash_booked_payment_due', [i.amount, label(i.name)]);
}

/** Owner, 3 Dec 2026: "I have a quick question" outside the window. The question follows their tap (brain/tapTurn.ts). */
export function questionWaitingTemplate(): TemplateCall | null {
  return call('stash_question_waiting', []);
}

/** NOTICING_ENABLED=1: "your weekly update is ready" outside the window. The update follows their tap (brain/noticingTurn.ts). */
export function habitsUpdateTemplate(): TemplateCall | null {
  return call('stash_habits_update', []);
}

/** Send options for a template call (none when there is no template: then the message only goes inside the WhatsApp window). */
export function templateOpts(template: TemplateCall | null | undefined): SendOptions | undefined {
  return template ? { template } : undefined;
}

/**
 * Did this message certainly NOT go? The sender refused it (stopped, a number that has not texted first), did not try (WhatsApp outside
 * the window with no template, no SID, today's template used), or the provider said no. Such a send must not use up the day or mark
 * anything told that can stay owed. A timeout or no answer is NOT this (it may have gone). A held sign-up message is not either (it goes
 * when they text).
 */
export const NOT_SENT_STATUSES: ReadonlySet<string> = new Set(['stopped', 'unverified', 'no_window', 'no_template', 'template_cap', 'refused']);
export function deliveryNotSent(m: Pick<OutboundMessage, 'delivery'>): boolean {
  const st = m.delivery?.status;
  return st !== undefined && NOT_SENT_STATUSES.has(st);
}

/** The template as the person reads it (the body with its variables in, and the button's words): what the thread records. */
export function renderTemplate(c: TemplateCall): string {
  const def: TemplateDef | undefined = (TEMPLATES as Record<string, TemplateDef>)[c.name];
  if (!def) return '';
  const body = def.body.replace(/\{\{(\d+)\}\}/g, (_m, n: string) => c.vars[Number(n) - 1] ?? '');
  const tap = def.button?.text ?? def.quick?.text;
  return tap ? `${body}\n[${tap}]` : body;
}
