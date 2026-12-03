// Chat copy for linking a real bank in the chat, the first look at their money,
// subscription reminders and the free trial. Same rules as messages.ts: plain
// words, one '?' at most, every figure from the engine, money via format.ts
// (so it reads £ or ₦ for the user being served).
import type { Analysis, CountryCode, Goal, IsoDay, Obligation, Pence, WeekPlan } from '../types';
import { OCCURRENCES_PER_YEAR } from '../types';
import { COUNTRIES, countryList, ukLinksCanPay } from '../bank/countries';
import { addDays, diffDays, weekdayName } from '../clock';
import { bold, billAmount, CATEGORY_EMOJI, day, displayName, exampleAmount, exampleMoney, listBlock, money, plural } from './format';
import { sym } from '../money';
import { balanceOn, coreThreeOn, groupRequestsOn, requestsOn, sendLaterOn, sendMoneyOn } from '../features';
import { SHORTFALL_ASK, type CoreHelpFeatures } from './replies';
import { isRefundCredit } from '../engine/filters';

export const TRIAL_DAYS = 7;

/**
 * The free days a new person gets: TRIAL_DAYS on the server (a whole number, 1 to 90), else 7. Owner, 3 Dec 2026: a month (30) on the
 * demo while the team tests. The clock runs from the bank link (brain/trial.ts startTrialAtLink), so it reaches anyone who links after
 * the switch is set. FAIL-SAFE: anything else (unset, 0, 365, "a month") is the usual 7.
 */
export function trialDays(env: Record<string, string | undefined> = process.env): number {
  const raw = env.TRIAL_DAYS?.trim();
  const n = raw ? Number(raw) : NaN;
  return Number.isInteger(n) && n >= 1 && n <= 90 ? n : TRIAL_DAYS;
}

/**
 * What the sign-up page tells a new person (owner question: the exact words). Stash sends nothing to a number until that number
 * has texted it first, on the app they picked (task 3.2).
 */
export const TEXT_FIRST_LINE = 'Text Stash "Hi Stash" first: I can only reply once you have messaged me.';

/** Someone signs up again with a number that already has a Stash (the one line they get, once the number is trusted). */
export function alreadySetUp(): string {
  return "You're already set up. Just text me anytime.";
}

/**
 * The first text of the launch flow: two sentences (the onboarding rule, test/onboardingTrim.spec.ts). The first says what Stash is for
 * and carries what the older "settled in" text said (a Sunday recap, and that they can text any time), so that text is not a third message.
 *
 * A FOUNDER (a paid-waitlist buyer, billing/founders.ts) is free for months, not 7 days, so their second sentence is their own
 * (owner decision, 11 Nov 2026): `founder.until` null = the beta, where no end date is named; otherwise their last free day, written
 * out ("15 April 2027"). The caller decides who is a founder (billing/founders.ts founderIntro); everyone else gets the free-week line.
 */
export function intro(
  name: string, founder?: { until: string | null },
  o: { country?: CountryCode | null; env?: Record<string, string | undefined> } = {},
): string {
  return [
    `Hey ${displayName(name) || 'there'} 👋 Thank you for joining Stash, I'm so glad you're here.`,
    "Here's what I can do when you text me:",
    ...introFeatures(o.country ?? null, o.env ?? process.env).map((f) => `• ${f}`),
    // Production readiness (R7-12): the first message says how to stop, inside its last sentence (the intro stays two sentences).
    withStopLine(founder ? introFounderLine(founder.until) : `You get ${trialDays(o.env ?? process.env)} days free, no card needed.`),
  ].join('\n');
}

/**
 * Owner, 21 Nov 2026: what the welcome lists. Only what this person can really use: sending money and booking payments need a UK bank
 * and their switches (SEND_MONEY_ENABLED, SEND_LATER_ENABLED); the payment link and requests need REQUESTS_ENABLED and a UK or Nigerian
 * bank. The budget, the insights and goals are always there. Bullets are not counted as sentences (test/onboardingTrim.spec.ts).
 */
export function introFeatures(country: CountryCode | null, env: Record<string, string | undefined> = process.env): string[] {
  if (coreThreeOn(env)) return coreIntroFeatures(country, env);
  const uk = country === 'GB';
  const out: string[] = [];
  if (uk && sendMoneyOn(env) && ukLinksCanPay(env)) out.push(`Send money: just text "send ${sym()}20 to Jay"`);
  out.push(uk && sendLaterOn(env) ? 'Manage your money and schedule payments for later' : 'Manage your money and keep track of what you spend');
  out.push('Weekly budgets, with daily insights and a weekly recap every Sunday');
  out.push('Save up for goals');
  if (requestsOn(env) && (country === 'GB' || country === 'NG')) out.push('A payment link to send people, or a request for an amount, so they can pay you by transfer');
  return out;
}

/**
 * CORE_THREE_ENABLED=1 (owner decision, 23 Nov 2026): what this person can use of the three core features, with the welcome's gating
 * (sending money and booking payments need a UK bank; the payment link and requests need REQUESTS_ENABLED and a UK or Nigerian bank).
 * Knowing where you stand is always there. The help reply (copy/replies.ts coreHelp) reads the same set.
 */
export function coreFeatureSet(country: CountryCode | null, env: Record<string, string | undefined> = process.env): CoreHelpFeatures {
  // 3 Dec 2026: not while UK links only read (BANK_PROVIDER_GB=fena): the welcome never offers what their bank cannot do.
  const send = country === 'GB' && sendMoneyOn(env) && ukLinksCanPay(env);
  const paid = requestsOn(env) && (country === 'GB' || country === 'NG');
  return { send, later: send && sendLaterOn(env), paid, group: paid && groupRequestsOn(env), balance: balanceOn(env) };
}

/**
 * CORE_THREE_ENABLED=1: the welcome's list, at most three bullets, each only when this person can really use it. Amounts are in the
 * account's own currency (exampleAmount: word for word on a pound account). The third bullet carries the Sunday recap the intro always
 * named (test/onboardingTrim.spec.ts "nothing the intro used to say is lost").
 */
function coreIntroFeatures(country: CountryCode | null, env: Record<string, string | undefined>): string[] {
  const f = coreFeatureSet(country, env);
  const out: string[] = [];
  const send = `just text "send ${exampleAmount(2_000, 'lunch')} to Jay"`;
  if (f.send) out.push(f.later ? `Send money, now or on a day you pick: ${send}` : `Send money: ${send}`);
  // Owner, 3 Dec 2026: while UK links only read (Fena), say so up front, so nobody tries a transfer and hits a wall.
  else if (sendBeta(country, env)) out.push(SEND_BETA_BULLET);
  if (f.paid) {
    out.push(f.group
      ? `Get paid: one link for a friend or a whole group, like "request ${exampleAmount(500, 'haircut')} each for football"`
      : 'Get paid: a payment link or a request for an amount, so people can pay you by transfer');
  }
  // (Owner, 24 Nov 2026: the subscription reminder sits under this third feature; no bullet of its own.)
  out.push('Know where you stand: ask "can I afford it?" any time, with a recap every Sunday and a heads-up before each subscription');
  return out;
}

/** The welcome's line when sending money is switched on but UK bank links can only read (the beta, BANK_PROVIDER_GB=fena). */
export const SEND_BETA_BULLET = "Bank transfers aren't ready yet: Stash is in beta, so sending money is coming soon";

function sendBeta(country: CountryCode | null, env: Record<string, string | undefined>): boolean {
  return country === 'GB' && sendMoneyOn(env) && !ukLinksCanPay(env);
}

/** A founder's own second sentence of the intro: free until their last free day, or (the beta, no date yet) until three months after launch. */
export function introFounderLine(until: string | null): string {
  return until
    ? `You have early access, so Stash is free until ${until}, no card needed.`
    : 'You have early access, so Stash is free until three months after launch, no card needed.';
}

/** The options NORTH_AMERICA_BANKS_ENABLED allows: off, exactly the UK and Nigeria as before; on, Canada (3) and the US (4) too. */
export function askCountry(env: Record<string, string | undefined> = process.env): string {
  return `Which country do you bank in?\n${countryList(env).map((c) => `${c.replyKey} ${c.name.replace(/^the /, 'The ')}`).join('\n')}`;
}

/**
 * The link, plus the one-tap way out when the phone number guessed the wrong country. Two sentences at most. UK_BANKS_ONLY=1: there is
 * no other country to offer, so no way-out line.
 */
export function linkAsk(country: CountryCode, url: string, guessed: boolean, env: Record<string, string | undefined> = process.env): string {
  const c = COUNTRIES[country];
  const other = countryList(env).find((x) => x.code !== country);
  const lines = [
    "Let's link your bank (read-only: no money ever moves without your OK in your bank):",
    url,
  ];
  if (guessed && other) {
    lines.push('', `I'll use ${c.banks}, or reply ${other.replyKey} if you bank in ${other.name}.`);
  }
  return lines.join('\n');
}

export function linkSwitched(country: CountryCode, url: string): string {
  return `Got it, ${COUNTRIES[country].banks} then. Here's your link:\n${url}`;
}

export function linkNudge(): string {
  return 'Tap the link above to connect your bank. If it has stopped working, reply LINK and I\'ll send a new one.';
}

// ---------------------------------------------------------------------------
// The link step answers what was asked (3 Dec 2026: WhatsApp testers who had not linked yet got the same nudge to every text, "hi",
// "why do you need my bank" and "check my subscriptions" alike). Fixed words picked by rule (brain/linking.ts linkStepAnswer); each
// is followed by LINK_TAIL_ABOVE, or by the link itself once it is no longer the last thing above (linkTailAgain).
// ---------------------------------------------------------------------------
export const LINK_TAIL_ABOVE = 'Tap the link above to connect your bank, or reply LINK for a new one.';
export function linkTailAgain(url: string): string {
  return `Here's your link again:\n${url}`;
}
export function linkHello(name: string): string {
  return `Hi ${name} 👋 One step to go, then I can show you where you stand.`;
}
export const LINK_WHY = 'I read your payments so I can tell you what you can spend, list your subscriptions and answer "can I afford it?". It\'s read-only: I can\'t move your money.';
export const LINK_BANKS = 'Most UK banks work. The link has a search box to find yours.';
export const LINK_NO_RUSH = "No rush. Every answer I give comes from your payments, so I can only help once a bank is linked. It's read-only, and you can text STOP any time to leave.";
export const LINK_QUESTION = 'I can help with that as soon as your bank is linked. It takes about a minute.';
export const LINK_HOW = 'Tap the link, pick your bank and approve it in your banking app. Your bank then sends you back here. It takes about a minute.';
export const LINK_NOT_SEEN = "I can't see your bank yet. It's done when your bank sends you back to this chat, and I'll text you the moment it lands.";
export function linkTrouble(url: string): string {
  return `Sorry about that. Here's a fresh link to try:\n${url}`;
}

/** Hardening C9 (UX-2): "help" at the link step. One line, the next step in it. */
export const LINK_HELP = 'Stash reads your bank payments to work out what you can spend each day. Tap the link above to connect your bank, or reply STOP to leave.';

/** Hardening C9 (UX-2): "is this safe?" at the link step. Only what is true of the link: the person approves it at their bank, and can leave. */
export const LINK_SAFE = "You approve the link in your own bank. Stash reads your payments, and no money moves without your approval at your bank. Text STOP any time to leave.";

/** Hardening C9 (UX-2): reading the bank is taking longer than READING_SLOW_MS. */
export const READING_SLOW = "This is taking longer than usual. I'll text you as soon as it's done.";

/** Hardening C9 (UX-3): the sign-up goal question, offered again after a text that was not a goal. */
export const GOAL_STILL = 'Still want to set a goal? Reply with something like "£400 for a holiday", or SKIP.';
/** Production readiness (R8-5): GOAL_STILL with the example in the person's own currency (router.ts should call this; see build log B). */
export function goalStill(): string {
  return `Still want to set a goal? Reply with something like "${exampleMoney('goal')} for a holiday", or SKIP.`;
}

/** Production readiness (R7-12): how to stop, as the end of the first message's last sentence. */
export const STOP_ANY_TIME = 'and you can text STOP any time to stop.';
const withStopLine = (line: string): string => `${line.replace(/\.$/, '')}, ${STOP_ANY_TIME}`;

/**
 * Production readiness (R7-10): an answer to the country question that is none of the choices (another country), said once: Stash only
 * works with banks in these countries for now, and how to answer or leave.
 */
export function countryNotYet(env: Record<string, string | undefined> = process.env): string {
  const list = countryList(env);
  const names = list.map((c) => c.name);
  const all = names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} or ${names.at(-1)}`;
  // UK_BANKS_ONLY=1: one country, so "reply 1 if you bank there", not "one of them".
  if (list.length === 1) return `Stash only works with banks in ${all} for now. If you bank there, reply ${list[0].replyKey}. If not, text STOP and I won't message you again.`;
  return `Stash only works with banks in ${all} for now. If you bank in one of them, reply with its number (${list.map((c) => c.replyKey).join(', ')}). If not, text STOP and I won't message you again.`;
}

export function readingNudge(): string {
  return "I'm still reading your transactions. It won't be long.";
}

/** The bank-linking approval notification. */
export function bankLinked(i: { institution: string; accounts: number }): string {
  return `✅ ${i.institution} approved the link, and I can see ${plural(i.accounts, 'account', 'accounts')}.\nReading your last few months now, give me a moment.`;
}

export function linkFailed(reason: string, url: string): string {
  return `That didn't link: ${reason}\nHere's a fresh link when you're ready:\n${url}`;
}

/**
 * Production readiness (R6-2, second lock): the bank said yes but its key could not be kept safely on Stash's side, so the link was ended
 * at the bank and nothing was kept. LINK_NOT_KEPT is the link page's reason (re-link and add a bank); linkNotKept the text after a first link.
 */
export const LINK_NOT_KEPT = "That bank link didn't finish on my side.";
export function linkNotKept(url: string): string {
  return `${LINK_NOT_KEPT} Tap the link to try again:\n${url}`;
}

/** The bank ended the link (the consent ran out or was withdrawn): said once, with a link to renew it. */
export function relinkAsk(url: string): string {
  return `Your bank link has ended, so I can't see your new spending. Linking it again takes a minute:\n${url}`;
}

/** Linked before Stash kept reading the bank every day: said once, with a link to link it once more. */
export function relinkUpgrade(url: string): string {
  return `To keep your spending up to date every day, I need you to link your bank once more. It takes a minute:\n${url}`;
}

// ---------------------------------------------------------------------------
// Run 8 task 18.1 (BANK_REQUIRED=1 only, brain/bankRequired.ts): Stash works only with a linked bank. Unset, none of these is used.
// ---------------------------------------------------------------------------

/** HELP before a bank is linked: what Stash needs, and the two ways out. */
export function bankRequiredHelp(): string {
  return 'Once your bank is linked I can tell you what you can spend, list your subscriptions and answer "can I afford it?". Tap the link I sent, or reply LINK for a new one.\nReply STOP to stop messages, or "delete my data" to remove everything.';
}

/**
 * "as of Tuesday": the day of the last figures the bank gave. The day itself within the last 6 days (today, yesterday, a weekday name),
 * else the short date ("Tue 3 Nov"), so a weekday never means last week.
 */
export function asOfDay(last: IsoDay, today: IsoDay): string {
  const gap = diffDays(last, today);
  if (gap <= 0) return 'today';
  if (gap === 1) return 'yesterday';
  if (gap < 7) return weekdayName(last);
  return day(last);
}

/** The line a reply with a figure carries during the grace period (once a turn). */
export function asOfLine(when: string): string {
  return `(My figures are as of ${when}, when your bank last updated.)`;
}

/** The one line a day during the grace period, with the link. `daysLeft` counts today (1 = today is the last day). */
export function relinkGraceAsk(url: string, i: { asOf: string | null; daysLeft: number }): string {
  const figures = i.asOf ? `, so my figures are as of ${i.asOf}` : '';
  const left = i.daysLeft <= 1 ? 'Today is the last day before I pause' : `${plural(i.daysLeft, 'day', 'days')} left before I pause`;
  return `Your bank link stopped working${figures}. ${left}. Link again here:\n${url}`;
}

/** After the grace period: every message gets this, with the link. A paying person is told their subscription is still on. */
export function relinkLocked(url: string, i: { asOf: string | null; paying: boolean; paused?: boolean }): string {
  const figures = i.asOf ? ` Your figures are as of ${i.asOf}.` : '';
  // Run 9 task 22.1: `paused` only when the payment provider accepted the pause (billing/bankPause.ts); never claimed otherwise.
  const pay = i.paused ? `\n${PAYMENTS_PAUSED_LINE}` : i.paying ? '\nYour subscription is still on. Reply BILLING to manage it.' : '';
  return `Stash is paused until you link your bank again.${figures} It takes a minute:\n${url}${pay}`;
}

/** HELP after the grace period. */
export function relinkLockedHelp(): string {
  return 'Stash is paused until your bank is linked again. Reply LINK for the link.\nReply STOP to stop messages, or "delete my data" to remove everything.';
}

/** The provider said the consent ends soon: one ask for the re-approval before it does. */
/** 3 Dec 2026 (Fena): the 90-day renewal asked with a reply. RENEW_ASK_MARK finds it again as Stash's last message (brain/fenaRenew.ts). */
export const RENEW_ASK_MARK = 'link with Stash ends on';
export function renewAsk(bank: string, endDay: IsoDay): string {
  return `Your ${bank} ${RENEW_ASK_MARK} ${day(endDay)}. Reply YES to keep it going for another 90 days. You won't need to go to your bank.`;
}
export function renewDone(banks: string, endDay: IsoDay): string {
  return `Done. ${banks} stays linked until ${day(endDay)}.`;
}
export function renewFailed(bank: string, url: string): string {
  return `I couldn't renew ${bank} from here. Approve it at your bank instead, it takes a minute:\n${url}`;
}

export function reapproveAsk(url: string, endDay: IsoDay): string {
  return `Your bank needs you to approve Stash again by ${day(endDay)}, or I'll stop seeing your spending. It takes a minute:\n${url}`;
}

/** After a cash log that looks like a payment the bank already showed: one yes/no question, no assumptions. */
export function samePaymentAsk(i: { amount: string; what: string }): string {
  return `Is that the ${i.amount} ${i.what} from your bank?`;
}

/** Hardening C3 (MON-3): the bank's payment is close to the typed amount but not the same: "Is the £4.20 Pret payment your £4 coffee?" */
export function samePaymentNearAsk(i: { bankAmount: string; what: string; typed: string; label?: string }): string {
  return `Is the ${i.bankAmount} ${i.what} payment your ${i.typed}${i.label ? ` ${i.label}` : ' spend'}?`;
}

export function samePaymentYes(): string {
  return "Got it, I'll count it once.";
}

export function samePaymentNo(): string {
  return "OK, I've kept both.";
}

/** They linked again. Run 9 task 22.1: `payments` = the one line about a bank-lock pause ending (paymentsBackLine), if any. */
export function relinkDone(payments?: string | null): string {
  const base = "You're linked again. I'm reading your latest spending now.";
  return payments ? `${base}\n${payments}` : base;
}

/** Run 9 task 22.1: the lock message's line when collection is paused (the provider accepted it). */
export const PAYMENTS_PAUSED_LINE = 'Your subscription payments are paused until then.';

/**
 * Run 9 task 22.1: the one line when the lock lifts and a bank-lock pause was in place. 'resumed': the provider accepted the resume.
 * 'resume_failed': it is being retried (billing/bankPause.ts), so it says it is under way, not done. Anything else (no pause, or a founder
 * period that still covers now): no line.
 */
export function paymentsBackLine(outcome: string | null | undefined): string | null {
  if (outcome === 'resumed') return 'Your subscription payments are back on.';
  if (outcome === 'resume_failed') return "I'm switching your subscription payments back on.";
  return null;
}

export function linkUnavailable(country: CountryCode): string {
  return `Linking ${COUNTRIES[country].banks} isn't switched on yet. I'll text you as soon as it is.`;
}

/** Subscriptions still going, with a monthly figure. */
export function activeSubscriptions(a: Analysis): Obligation[] {
  return a.obligations.filter((o) => o.kind === 'subscription' && o.status !== 'excluded');
}

export function monthlyOf(o: Obligation): Pence {
  if (o.cadence === 'irregular') return o.amount;
  return Math.round((o.amount * OCCURRENCES_PER_YEAR[o.cadence]) / 12);
}

export interface DigestFigures {
  /** Hardening C9: the week's figure, shown before the goal question. Absent or 0: no line. */
  weekly?: Pence;
  out: Pence;
  in: Pence;
  top: { category: string; amount: Pence }[];
  subs: number;
  subsMonthly: Pence;
}

/** The last 30 days, leaving out moves between their own accounts. */
export function digestFigures(a: Analysis, today: IsoDay): DigestFigures {
  const from = addDays(today, -30);
  const recent = a.txns.filter((t) => t.date > from && t.date <= today && t.type !== 'transfer_own');
  // Refunds matched to a purchase take off what they were bought under (REFUND_RULE: an unmatched one is left alone, as the
  // week leaves it); a card payment or a move between accounts is already left out.
  const refunds = recent.filter(isRefundCredit);
  const refunded = refunds.reduce((s, t) => s + t.amount, 0);
  const out = Math.max(0, recent.filter((t) => t.amount < 0 && t.category !== 'Savings').reduce((s, t) => s - t.amount, 0) - refunded);
  const inn = recent.filter((t) => t.amount > 0 && t.type !== 'refund').reduce((s, t) => s + t.amount, 0);
  const byCat = new Map<string, Pence>();
  // (Review fix 4, H5, one rule everywhere (engine/filters.ts everydaySplit): a refund only takes off a kind when what it gives back was
  // bought in the same days; money back for something bought before them is in the net total, never taken off a kind.)
  const recentIds = new Set(recent.map((t) => t.id));
  for (const t of recent) {
    if (t.category === 'Savings' || (t.amount >= 0 && !(refunds.includes(t) && recentIds.has(t.refundOf as string)))) continue;
    const c = t.category ?? 'Other';
    byCat.set(c, (byCat.get(c) ?? 0) - t.amount);
  }
  for (const [c, amount] of byCat) if (amount <= 0) byCat.delete(c);
  const top = [...byCat.entries()]
    .filter(([c]) => c !== 'Other')
    .sort((x, y) => y[1] - x[1])
    .slice(0, 3)
    .map(([category, amount]) => ({ category, amount }));
  const subs = activeSubscriptions(a);
  return { out, in: inn, top, subs: subs.length, subsMonthly: subs.reduce((s, o) => s + monthlyOf(o), 0) };
}

function joinList(parts: string[]): string {
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/** First look at their money, ending with the goal question. */
export function digest(f: DigestFigures): string {
  const lines = digestLines(f);
  // Hardening C9 (UX-4): the first figure they want comes with the digest, before the goal question (never behind it).
  if (f.weekly !== undefined && f.weekly > 0) lines.push(`• You can spend about ${bold(money(f.weekly))} this week`);
  lines.push('', `Is there something you're saving for? Tell me like "${sym()}${sym() === '₦' ? '200,000' : '400'} for a holiday by March", or reply skip.`);
  return lines.join('\n');
}

/**
 * CORE_THREE_ENABLED=1 (owner decision, 23 Nov 2026): the whole first look in ONE message: the last month (no week bullet, no goal
 * question) and then the budget (`budgetText`, budget() below), so the turn the bank comes back in stays at two messages (bank_linked and
 * this, or the payment profile's answer and this). Its prose is the budget's two sentences at most (the label and bullets are not counted).
 */
export function firstLook(f: DigestFigures, budgetText: string): string {
  return [...digestLines(f), '', budgetText].join('\n');
}

/** The digest's heading and bullets: the last 30 days out, in and the subscriptions. */
function digestLines(f: DigestFigures): string[] {
  const lines = ["Here's your last 30 days:"];
  if (f.out > 0) {
    const where = f.top.length
      ? `. Biggest: ${joinList(f.top.map((t) => `${CATEGORY_EMOJI[t.category as keyof typeof CATEGORY_EMOJI] ?? ''} ${t.category} (${money(t.amount)})`.trim()))}`
      : '';
    lines.push(`• ${money(f.out)} went out${where}`);
  } else {
    lines.push('• Nothing went out that I could see');
  }
  if (f.in > 0) lines.push(`• ${money(f.in)} came in`);
  lines.push(f.subs > 0
    ? `• ${plural(f.subs, 'subscription', 'subscriptions')}, about ${money(f.subsMonthly)} a month`
    : "• No subscriptions that I can see");
  return lines;
}

/**
 * The weekly budget, with roughly-a-day. Two sentences at most: the headline, then what is already set aside (and for a goal).
 * `goalDropped`: a goal was started in the chat and then called off, so this message carries the one short acknowledgement
 * ("No goal for now"). A goal that was set is always named, even when it takes the week to nothing (never "your bills come to more
 * than I can see" on its own while a goal is part of why).
 */
export function budget(i: { plan: WeekPlan; allowanceToday: Pence; goals: Goal[]; goalDropped?: boolean; ask?: boolean; remind?: boolean; /** PEOPLE_MONEY_ENABLED=1: the question about the money people send, with its options, in place of the shortfall question. */ askText?: string }): string {
  const { plan } = i;
  const active = i.goals.filter((g) => g.status === 'active' && g.weeklyContribution > 0);
  const goalName = active.length === 1 ? `your ${active[0].name.toLowerCase()} goal` : 'your goals';
  if (plan.shortfall || plan.budget <= 0) {
    const bills = active.length > 0 ? `Your bills and ${goalName}` : 'Your bills';
    const lead = i.goalDropped ? `No goal for now, and ${bills.charAt(0).toLowerCase()}${bills.slice(1)}` : bills;
    // CORE_THREE_ENABLED=1 (`ask`): the shortfall question itself ends the message (its 1 / 2 answer the 'shortfall' flow), so it is the
    // one question of the sign-up turn and never a third message.
    const end = i.askText ?? (i.ask ? SHORTFALL_ASK : "Text me if I've missed some money coming in.");
    // New-user review (3 Dec 2026): with no REGULAR money in (irregular pay, a new account) the line under "£917 came in" said the
    // bills "come to more than I can see coming in". The real reason is said instead: nothing regular to plan a week on yet.
    if (plan.incomeWeekly <= 0 && active.length === 0) {
      return `${i.goalDropped ? "No goal for now, and I" : 'I'} can't see regular money coming in yet, so I've set your week at ${bold(money(0))} for now. ${end}`;
    }
    return `${lead} come to more than I can see coming in, so I've set your week at ${bold(money(0))} for now. ${end}`;
  }
  if (i.remind) {
    // CORE_THREE_ENABLED=1 (owner, 24 Nov 2026: the subscription reminder stays, under "know where you stand"): the week and what is set
    // aside in ONE sentence, so the reminder question fits as the second (two sentences at most, one question).
    const parts = [
      ...(plan.obligationsWeekly > 0 ? [`${money(plan.obligationsWeekly)} a week for rent, bills and subscriptions`] : []),
      ...(active.length > 0 ? [`${money(plan.goalsWeekly)} a week for ${goalName}`] : []),
    ];
    const after = parts.length ? `, after ${parts.join(' and ')}` : '';
    return `You can spend about ${bold(money(plan.available))} this week, roughly ${bold(money(i.allowanceToday))} a day${after}.\n${REMINDER_ASK}`;
  }
  const spend = `you can spend about ${bold(money(plan.available))} this week, roughly ${bold(money(i.allowanceToday))} a day.`;
  const lines = [i.goalDropped ? `No goal for now, so ${spend}` : `${spend.charAt(0).toUpperCase()}${spend.slice(1)}`];
  const aside = plan.obligationsWeekly > 0 ? `I've already set aside ${money(plan.obligationsWeekly)} a week for rent, bills and subscriptions` : '';
  const goal = active.length > 0 ? `${money(plan.goalsWeekly)} a week goes to ${goalName}` : '';
  if (aside && goal) lines.push(`${aside}, and ${goal}.`);
  else if (aside || goal) lines.push(`${aside || goal}.`);
  return lines.join('\n');
}

const MAX_SUB_LINES = 8;

/**
 * CORE_THREE_ENABLED=1: the reminder question, as the last line of the first look (budget() `remind`). One sentence, so the message stays
 * at two. Its answer is read by brain/linking.ts coreReminderAnswer, only while this line is the last thing Stash said.
 */
export const REMINDER_ASK = 'Want a reminder the day before each subscription comes out, yes or no?';

/** Subscriptions still going that have a next date from today on: the ones a day-before reminder can be sent for. */
export function upcomingSubscriptions(a: Analysis, today: IsoDay): Obligation[] {
  return activeSubscriptions(a).filter((o) => o.nextDue && diffDays(today, o.nextDue) >= 0);
}

/** Subscriptions with their next date, ending with the reminder question. Null when there are none. */
export function subscriptions(a: Analysis, today: IsoDay): string | null {
  const subs = upcomingSubscriptions(a, today)
    .sort((x, y) => (x.nextDue ?? '').localeCompare(y.nextDue ?? '') || y.amount - x.amount);
  if (subs.length === 0) return null;
  const lines = subs.slice(0, MAX_SUB_LINES).map((o) => `${o.label} ${billAmount(o.amount)}, ${day(o.nextDue as IsoDay)}`);
  if (subs.length > MAX_SUB_LINES) lines.push(`and ${subs.length - MAX_SUB_LINES} more`);
  return listBlock('Your subscriptions and when they next come out:', lines, 'Want a reminder the day before each one? Reply yes or no.');
}

export function remindersOn(): string {
  return "Done, I'll text you the day before each one comes out. Reply \"reminders off\" anytime to stop.";
}

export function remindersOff(): string {
  return 'No problem. Reply "reminders on" anytime if you change your mind.';
}

export function remindersAgain(): string {
  return 'Just reply yes or no: want a reminder the day before each subscription?';
}

/** The day-before reminder. */
export function subReminder(items: { label: string; amount: Pence }[], when: 'tomorrow' | 'today' = 'tomorrow'): string {
  if (items.length === 1) return `Heads up: ${items[0].label} ${billAmount(items[0].amount)} comes out ${when}.`;
  return listBlock(`Heads up, coming out ${when}:`, items.map((i) => `${i.label} ${billAmount(i.amount)}`));
}

// ---------------------------------------------------------------------------
// Free trial
// ---------------------------------------------------------------------------

/**
 * `price` is the text from billing/price.ts ('£4.99 a month'): every trial text takes it from the caller and none has a
 * default, so a text can never show another country's price. A country with no price at all (none by default since task 8.3;
 * billing/price.ts) uses trialPricePending and never gets a pay link.
 */
export function trialEndsTomorrow(price: string): string {
  return `Your free week ends tomorrow. If Stash is helping, it's ${price} after that and you can cancel anytime. I'll send the link tomorrow.`;
}

/** The day-before notice when the pay link already went (with the first Sunday review): no promise of a link tomorrow. */
export function trialEndsTomorrowLinkSent(price: string): string {
  return `Your free week ends tomorrow. If Stash is helping, it's ${price} after that and you can cancel anytime. Use the link I sent on Sunday to keep it.`;
}

/** The one line for a country with no price at all: no figure, no link, and Stash keeps working. */
export function trialPricePending(): string {
  return 'Your free week is nearly over, and the price for Nigeria is coming soon. You can keep using Stash for now.';
}

export function trialEndsToday(url: string, price: string): string {
  return `Your free week ends today. Keep Stash for ${price}:\n${url}\nCancel anytime.`;
}

/**
 * The pay link, sent with the first Sunday review when that falls before the last trial day. `daysLeft` is how many days
 * are left (1 = the trial ends tomorrow); `ends` is the last day, as 'Sat 14 Nov'. On the last day itself use trialEndsToday.
 */
export function trialPayLinkEarly(url: string, price: string, daysLeft: number, ends: string): string {
  const when = daysLeft === 1 ? 'tomorrow' : `on ${ends}`;
  return `Your free week ends ${when}. Keep Stash for ${price}:\n${url}\nCancel anytime.`;
}

export function trialFollowUp(url: string): string {
  return `Just checking: did the payment go through OK? If something went wrong, here's the link again:\n${url}\nReply HELP if it isn't working.`;
}

/** The follow-up with no question in it, for when it rides on a message that already asks one. */
export function trialFollowUpPlain(url: string): string {
  return `If the payment didn't go through, here's the link again:\n${url}\nReply HELP if it isn't working.`;
}

/** The day-after follow-up when the last-day link never went out (so it cannot say "again"). */
export function trialLinkLate(url: string, price: string): string {
  return `Your free week has ended. Keep Stash for ${price}:\n${url}\nCancel anytime. Reply HELP if it isn't working.`;
}

export function trialEnded(url: string, price: string): string {
  return `Your free week has ended, so I've stopped your updates. Keep Stash for ${price}:\n${url}`;
}

export function trialHelp(url: string): string {
  return `Sorry it's not working. Try the link again:\n${url}\nIf it still won't go through, email support@stashai.co.uk and we'll sort it.`;
}

/** `price` null (a country with no price set): no figure is mentioned. */
export function paid(price: string | null): string {
  return price ? `Thanks, you're all set. Stash is ${price} and you can cancel anytime.` : "Thanks, you're all set.";
}

// ---------------------------------------------------------------------------
// Founders: the end of the free months (task 8.3; billing/founders.ts)
// ---------------------------------------------------------------------------
// The same steps as the free week (the notice the day before, the link on the last day, the follow-up the day after: trialFollowUp),
// in founder words. `price` is always the caller's (billing/price.ts), the normal price for their country.

export function founderEndsTomorrow(price: string): string {
  return `Your free founder months end tomorrow. If Stash is helping, it's ${price} after that and you can cancel anytime. I'll send the link tomorrow.`;
}

export function founderEndsToday(url: string, price: string): string {
  return `Your free founder months end today. Keep Stash for ${price}:\n${url}\nCancel anytime.`;
}

/** The day-after message when the last day's link never went out (so it cannot say "again"). */
export function founderLinkLate(url: string, price: string): string {
  return `Your free founder months have ended. Keep Stash for ${price}:\n${url}\nCancel anytime. Reply HELP if it isn't working.`;
}

export function founderEnded(url: string, price: string): string {
  return `Your free founder months have ended, so I've stopped your updates. Keep Stash for ${price}:\n${url}`;
}
