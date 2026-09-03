/**
 * lib/creditHealth.ts — PURE credit-health coach.
 *
 * TRUST RULES
 *  - Stash is not a credit bureau. This module NEVER invents, estimates, or
 *    interpolates a bureau score (Experian / Equifax / TransUnion / FICO).
 *  - Official checker URLs come from CODE, never from an LLM.
 *  - Copy is education, not a rating and not financial advice.
 *  - Personalisation uses only signals Stash already has: card utilisation,
 *    payment due dates, and overdue counts.
 *
 * No IO, no React, no side-effects.
 */

export type CreditFactorId =
  | 'payments'
  | 'utilization'
  | 'new_credit'
  | 'history'
  | 'mix'
  | 'electoral_roll';

export type FactorStatus = 'good' | 'watch' | 'act' | 'unknown';
export type ActionPriority = 'now' | 'this_month' | 'habit';
export type CreditScoreScale = 'uk' | 'us';
export type CreditCheckerRegion = 'uk' | 'us' | 'other';

export interface CreditCardSignal {
  id?: string;
  name?: string | null;
  balanceMinor: number;
  limitMinor: number | null;
  paymentDueDate: string | null;
  minimumPaymentMinor: number | null;
}

export interface CreditHealthInput {
  cards: CreditCardSignal[];
  region: string;
  /** Clock override for tests. */
  asOf?: Date;
}

export interface CreditChecker {
  name: string;
  what: string;
  url: string;
}

export interface CreditCheckers {
  region: CreditCheckerRegion;
  intro: string;
  resources: CreditChecker[];
}

export interface CreditFactor {
  id: CreditFactorId;
  title: string;
  typicalShare: string;
  status: FactorStatus;
  summary: string;
}

export interface CreditAction {
  id: string;
  factor: CreditFactorId;
  priority: ActionPriority;
  title: string;
  why: string;
  how: string;
}

export interface CreditHealthPlan {
  headline: string;
  body: string;
  focus: CreditFactorId | null;
  factors: CreditFactor[];
  actions: CreditAction[];
  utilizationPct: number | null;
  cardCount: number;
  overdueCount: number;
  daysUntilNextDue: number | null;
  atlasAskSeed: string;
}

export interface SelfReportedScoreBand {
  label: string;
  tone: 'good' | 'ok' | 'watch' | 'act';
}

// ── Region ────────────────────────────────────────────────────────────────────

const UK_REGION_PATTERNS = [
  'uk',
  'gb',
  'united kingdom',
  'england',
  'scotland',
  'wales',
  'northern ireland',
];

const US_REGION_PATTERNS = ['us', 'usa', 'united states', 'united states of america', 'america'];

export function isUKCreditRegion(region: string): boolean {
  const normalised = region.trim().toLowerCase();
  return UK_REGION_PATTERNS.some((p) => normalised === p || normalised.includes(p));
}

export function isUSCreditRegion(region: string): boolean {
  const normalised = region.trim().toLowerCase();
  return US_REGION_PATTERNS.some((p) => normalised === p || normalised.includes(p));
}

export function creditCheckerRegion(region: string): CreditCheckerRegion {
  if (isUKCreditRegion(region)) return 'uk';
  if (isUSCreditRegion(region)) return 'us';
  return 'other';
}

export function defaultScoreScaleForRegion(region: string): CreditScoreScale {
  return isUSCreditRegion(region) ? 'us' : 'uk';
}

export const ELECTORAL_ROLL_URL = 'https://www.gov.uk/register-to-vote';

// ── Official checkers (code-owned URLs) ───────────────────────────────────────

const UK_CHECKERS: CreditChecker[] = [
  {
    name: 'MoneyHelper',
    what: 'Free government-backed guide to getting your credit report',
    url: 'https://www.moneyhelper.org.uk/en/everyday-money/credit/getting-a-credit-report',
  },
  {
    name: 'Experian',
    what: 'One of the three UK credit reference agencies',
    url: 'https://www.experian.co.uk',
  },
  {
    name: 'Equifax',
    what: 'One of the three UK credit reference agencies',
    url: 'https://www.equifax.co.uk',
  },
  {
    name: 'TransUnion',
    what: 'One of the three UK credit reference agencies',
    url: 'https://www.transunion.co.uk',
  },
  {
    name: 'GOV.UK',
    what: 'Register on the electoral roll — free if you are eligible',
    url: ELECTORAL_ROLL_URL,
  },
];

const US_CHECKERS: CreditChecker[] = [
  {
    name: 'AnnualCreditReport.com',
    what: 'The official free report from Equifax, Experian and TransUnion',
    url: 'https://www.annualcreditreport.com',
  },
];

export function getCreditCheckers(region: string): CreditCheckers {
  const kind = creditCheckerRegion(region);
  if (kind === 'uk') {
    return {
      region: kind,
      intro: 'Your real score lives with the credit reference agencies — not in Stash. These are the official places to look.',
      resources: UK_CHECKERS,
    };
  }
  if (kind === 'us') {
    return {
      region: kind,
      intro: 'US law gives you a free report from each bureau at AnnualCreditReport.com. That is the official source — not a score app.',
      resources: US_CHECKERS,
    };
  }
  return {
    region: kind,
    intro: 'Check your score with your country’s official credit reference agencies or financial regulator. Avoid sites that charge up-front fees to “repair” a score.',
    resources: [],
  };
}

// ── Self-reported score bands (labels for a number the user typed) ────────────

export function parseSelfReportedScore(
  raw: string,
  scale: CreditScoreScale,
): { ok: true; score: number } | { ok: false; error: string } {
  const trimmed = raw.trim().replace(/,/g, '');
  if (!trimmed) return { ok: false, error: 'Enter the number from your latest report.' };
  const score = Number(trimmed);
  if (!Number.isFinite(score) || !Number.isInteger(score)) {
    return { ok: false, error: 'Enter a whole number from your report.' };
  }
  if (scale === 'uk') {
    if (score < 0 || score > 999) return { ok: false, error: 'UK reports are usually 0–999.' };
  } else if (score < 300 || score > 850) {
    return { ok: false, error: 'US FICO-style scores are usually 300–850.' };
  }
  return { ok: true, score };
}

export function selfReportedScoreBand(score: number, scale: CreditScoreScale): SelfReportedScoreBand {
  if (scale === 'uk') {
    if (score >= 881) return { label: 'Excellent', tone: 'good' };
    if (score >= 721) return { label: 'Good', tone: 'ok' };
    if (score >= 561) return { label: 'Fair', tone: 'watch' };
    return { label: 'Needs work', tone: 'act' };
  }
  if (score >= 800) return { label: 'Exceptional', tone: 'good' };
  if (score >= 740) return { label: 'Very good', tone: 'good' };
  if (score >= 670) return { label: 'Good', tone: 'ok' };
  if (score >= 580) return { label: 'Fair', tone: 'watch' };
  return { label: 'Needs work', tone: 'act' };
}

// ── Signals ───────────────────────────────────────────────────────────────────

function startOfLocalDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function parseIsoDate(iso: string | null): Date | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function daysUntilDue(iso: string, asOf: Date): number | null {
  const due = parseIsoDate(iso);
  if (!due) return null;
  const start = startOfLocalDay(asOf).getTime();
  const end = startOfLocalDay(due).getTime();
  return Math.round((end - start) / 86_400_000);
}

export function aggregateUtilization(cards: CreditCardSignal[]): number | null {
  let used = 0;
  let limit = 0;
  for (const card of cards) {
    const lim = Number(card.limitMinor);
    if (!Number.isFinite(lim) || lim <= 0) continue;
    used += Math.max(0, Number(card.balanceMinor) || 0);
    limit += lim;
  }
  if (limit <= 0) return null;
  return Math.min(1, Math.max(0, used / limit));
}

export function countOverdue(cards: CreditCardSignal[], asOf: Date): number {
  return cards.filter((c) => {
    const days = c.paymentDueDate ? daysUntilDue(c.paymentDueDate, asOf) : null;
    return days != null && days < 0;
  }).length;
}

export function soonestDueDays(cards: CreditCardSignal[], asOf: Date): number | null {
  let best: number | null = null;
  for (const card of cards) {
    const days = card.paymentDueDate ? daysUntilDue(card.paymentDueDate, asOf) : null;
    if (days == null || days < 0) continue;
    if (best == null || days < best) best = days;
  }
  return best;
}

function utilizationStatus(pct: number | null): FactorStatus {
  if (pct == null) return 'unknown';
  if (pct < 0.3) return 'good';
  if (pct < 0.5) return 'watch';
  return 'act';
}

function paymentsStatus(overdueCount: number, daysUntilNextDue: number | null, cardCount: number): FactorStatus {
  if (overdueCount > 0) return 'act';
  if (cardCount === 0) return 'unknown';
  if (daysUntilNextDue != null && daysUntilNextDue <= 3) return 'watch';
  return 'good';
}

function mixStatus(cardCount: number): FactorStatus {
  if (cardCount === 0) return 'unknown';
  if (cardCount === 1) return 'watch';
  return 'good';
}

function factorPriority(status: FactorStatus): number {
  if (status === 'act') return 0;
  if (status === 'watch') return 1;
  if (status === 'unknown') return 2;
  return 3;
}

function pickFocus(factors: CreditFactor[]): CreditFactorId | null {
  const ranked = [...factors].sort((a, b) => factorPriority(a.status) - factorPriority(b.status));
  const top = ranked[0];
  if (!top || top.status === 'good') return null;
  return top.id;
}

function utilizationSummary(pct: number | null): string {
  if (pct == null) return 'Add a card limit in Stash and this lever becomes personal.';
  if (pct < 0.3) return 'Under 30% of your limit — this is the usual target lenders like.';
  if (pct < 0.5) return 'Above 30% of your limit. Bringing it down is one of the few levers you can move this month.';
  return 'Over half your limit is in use. Utilisation is often the fastest lever you can pull without taking out new credit.';
}

function paymentsSummary(overdueCount: number, daysUntilNextDue: number | null, cardCount: number): string {
  if (overdueCount > 0) return 'A late payment can sit on a report for years. Catching it up is the first move.';
  if (cardCount === 0) return 'We cannot see a card payment yet. Paying every bill on time is usually the biggest factor.';
  if (daysUntilNextDue === 0) return 'A card payment is due today. On-time is what builds a score — not the size of the payment.';
  if (daysUntilNextDue != null && daysUntilNextDue <= 3) return 'A card payment is due in the next few days. Paying on time beats paying extra.';
  return 'Nothing looks overdue in Stash. Keep paying at least the minimum, on time, every time.';
}

function mixSummary(cardCount: number): string {
  if (cardCount === 0) return 'Lenders like seeing you can handle more than one type of credit over time — never take any out just for the mix.';
  if (cardCount === 1) return 'A thin file is normal at the start. Time and on-time payments thicken it — a new card just for mix rarely helps.';
  return 'You already have more than one card in Stash. Time and on-time payments matter more than opening another.';
}

function buildActions(args: {
  region: string;
  overdueCount: number;
  daysUntilNextDue: number | null;
  utilizationPct: number | null;
  cardCount: number;
}): CreditAction[] {
  const actions: CreditAction[] = [];
  const uk = isUKCreditRegion(args.region);

  if (args.overdueCount > 0) {
    actions.push({
      id: 'pay_overdue',
      factor: 'payments',
      priority: 'now',
      title: 'Catch up any overdue card payment',
      why: 'Payment history is usually the biggest factor. A late mark can linger for years.',
      how: 'Pay at least the minimum today. If you cannot, use Free money support — do not ignore it.',
    });
  }

  if (
    args.overdueCount === 0
    && args.daysUntilNextDue != null
    && args.daysUntilNextDue <= 7
  ) {
    actions.push({
      id: 'pay_due_soon',
      factor: 'payments',
      priority: 'now',
      title: 'Pay the card that is due this week',
      why: 'On-time beats overpaying. A missed minimum hurts more than a small extra payment helps.',
      how: 'Pay at least the minimum before the due date. Set a reminder the day before if you need to.',
    });
  }

  if (args.utilizationPct != null && args.utilizationPct >= 0.3) {
    actions.push({
      id: 'lower_utilization',
      factor: 'utilization',
      priority: 'this_month',
      title: 'Bring card use under 30% of the limit',
      why: 'Utilisation is one of the few levers you can move without applying for anything new.',
      how: 'Pay down the fullest card first, or ask the issuer for a limit increase you will not spend.',
    });
  }

  if (args.cardCount === 0) {
    actions.push({
      id: 'add_card_data',
      factor: 'utilization',
      priority: 'this_month',
      title: 'Add a card so this plan can use your numbers',
      why: 'Without a limit and balance, Stash can only teach the rules — not point at your actual lever.',
      how: 'Link a bank or add a card in Connected Accounts. You can still check your real score below.',
    });
  }

  actions.push({
    id: 'check_report',
    factor: 'new_credit',
    priority: 'this_month',
    title: 'Read your real report for errors',
    why: 'Wrong addresses, accounts that are not yours, or a late payment you already cleared are worth challenging.',
    how: 'Use the official checkers below. A “soft” check you do yourself does not leave a footprint.',
  });

  if (uk) {
    actions.push({
      id: 'electoral_roll',
      factor: 'electoral_roll',
      priority: 'this_month',
      title: 'Register on the electoral roll at this address',
      why: 'UK lenders use the roll to confirm you live where you say. Being missing can make a thin file look riskier.',
      how: 'Register at gov.uk — it is free. You can register if you are eligible, even if you do not want to vote.',
    });
  }

  actions.push({
    id: 'keep_old_accounts',
    factor: 'history',
    priority: 'habit',
    title: 'Do not close your oldest card to “tidy up”',
    why: 'Average account age is a real factor. Closing the old one can make the file look younger overnight.',
    how: 'If fees bother you, ask to product-switch or stop using it — leaving it open and paid is usually kinder to a score.',
  });

  actions.push({
    id: 'pause_applications',
    factor: 'new_credit',
    priority: 'habit',
    title: 'Pause new credit applications for a bit',
    why: 'Each hard search is a small ding, and a cluster looks like you need money in a hurry.',
    how: 'If you must apply, space it out. Checking your own report through the official sites is a soft search.',
  });

  const priorityRank: Record<ActionPriority, number> = { now: 0, this_month: 1, habit: 2 };
  return actions.sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority]);
}

function headlineFor(focus: CreditFactorId | null, overdueCount: number, utilizationPct: number | null): { headline: string; body: string } {
  if (overdueCount > 0) {
    return {
      headline: 'Pay what’s overdue first',
      body: 'That is the fastest way to stop more damage. Everything else on this page can wait a day.',
    };
  }
  if (focus === 'utilization' || (utilizationPct != null && utilizationPct >= 0.3)) {
    return {
      headline: 'Bring a card under 30% of its limit',
      body: 'Utilisation is the lever you can usually move this month without applying for anything new.',
    };
  }
  if (focus === 'payments') {
    return {
      headline: 'A payment is due soon',
      body: 'Paying on time is the habit that builds a score — the amount above the minimum matters less than the date.',
    };
  }
  if (focus == null) {
    return {
      headline: 'Keep it boring — that is the winning version',
      body: 'On-time payments, low utilisation, and leaving old accounts open. No hacks, no paid “repair” firms.',
    };
  }
  return {
    headline: 'Here is how credit scores actually work',
    body: 'Lenders look at a handful of habits. Stash can coach those habits. Your official score still lives with the bureaus.',
  };
}

function atlasAskSeed(planFocus: CreditFactorId | null, overdueCount: number, utilizationPct: number | null): string {
  if (overdueCount > 0) {
    return 'I have an overdue credit-card payment. Help me make a calm plan to catch it up without ignoring the rest of my budget. Do not pick which debt to repay first versus my other debts — just walk me through paying at least the minimum on time and where to get free debt advice if I cannot.';
  }
  if (utilizationPct != null && utilizationPct >= 0.3) {
    const pct = Math.round(utilizationPct * 100);
    return `My credit-card utilisation is about ${pct}%. Explain how utilisation affects a credit score in plain language, and help me plan bringing it under 30% using the money I actually have this month. Do not tell me which specific debt to repay first.`;
  }
  if (planFocus === 'electoral_roll') {
    return 'Explain why the UK electoral roll matters for a credit file, and what I should know before I register.';
  }
  return 'Explain the main things that move a credit score in plain language, using my Stash numbers where you have them. No fake score. No paid repair firms. Give me one thing to do this week.';
}

/**
 * Build a personalised credit-health plan from Stash card signals.
 * Never returns a numeric bureau score.
 */
export function buildCreditHealthPlan(input: CreditHealthInput): CreditHealthPlan {
  const asOf = input.asOf ?? new Date();
  const cards = input.cards ?? [];
  const utilizationPct = aggregateUtilization(cards);
  const overdueCount = countOverdue(cards, asOf);
  const daysUntilNextDue = soonestDueDays(cards, asOf);
  const cardCount = cards.length;
  const uk = isUKCreditRegion(input.region);

  const factors: CreditFactor[] = [
    {
      id: 'payments',
      title: 'Paying on time',
      typicalShare: 'Usually the biggest factor',
      status: paymentsStatus(overdueCount, daysUntilNextDue, cardCount),
      summary: paymentsSummary(overdueCount, daysUntilNextDue, cardCount),
    },
    {
      id: 'utilization',
      title: 'How much of your limit you use',
      typicalShare: 'Usually the next-biggest',
      status: utilizationStatus(utilizationPct),
      summary: utilizationSummary(utilizationPct),
    },
    {
      id: 'history',
      title: 'How long accounts have been open',
      typicalShare: 'Builds slowly',
      status: 'unknown',
      summary: 'Stash cannot see the day each account was opened. Time in good standing is the point — closing the oldest card resets the clock.',
    },
    {
      id: 'new_credit',
      title: 'New applications',
      typicalShare: 'A cluster looks risky',
      status: 'unknown',
      summary: 'We cannot see searches from other lenders. Checking your own report via the official sites is a soft search.',
    },
    {
      id: 'mix',
      title: 'Mix of credit',
      typicalShare: 'Smallest usual factor',
      status: mixStatus(cardCount),
      summary: mixSummary(cardCount),
    },
  ];

  if (uk) {
    factors.push({
      id: 'electoral_roll',
      title: 'Electoral roll',
      typicalShare: 'UK-specific',
      status: 'unknown',
      summary: 'UK lenders use the roll to confirm your address. Registering is free if you are eligible.',
    });
  }

  const focus = pickFocus(factors);
  const { headline, body } = headlineFor(focus, overdueCount, utilizationPct);
  const actions = buildActions({
    region: input.region,
    overdueCount,
    daysUntilNextDue,
    utilizationPct,
    cardCount,
  });

  return {
    headline,
    body,
    focus,
    factors,
    actions,
    utilizationPct,
    cardCount,
    overdueCount,
    daysUntilNextDue,
    atlasAskSeed: atlasAskSeed(focus, overdueCount, utilizationPct),
  };
}

/** Every static English string this feature renders through translateUiString. */
export const CREDIT_HEALTH_UI_STRINGS: readonly string[] = [
  'Credit health',
  'A plain plan for the score lenders actually look at',
  'Stash is not a credit bureau. We never invent a score. This is education, not a rating and not financial advice.',
  'Go back',
  'Your cards',
  'used of',
  'No cards on file yet',
  'Add a credit card in Connected Accounts so we can personalise utilisation. You can still learn the rules and check your real score.',
  'Open connected accounts',
  'What lenders look at',
  'Your plan',
  'Now',
  'This month',
  'Habit',
  'Mark as done',
  'Done — tap to undo',
  'Check your real score',
  'Log a score you already have',
  'Optional. Paste the number from your latest report so we can remember it here. It does not change anything at the bureaus.',
  'UK scale (0–999)',
  'US scale (300–850)',
  'Save this number',
  'You entered this from your report',
  'Enter the number from your latest report.',
  'Enter a whole number from your report.',
  'UK reports are usually 0–999.',
  'US FICO-style scores are usually 300–850.',
  'Ask Atlas how to tackle this',
  'Free money support',
  'Not financial advice. These are free, independent services.',
  'Official free reports — these are the ones that count.',
  'Pay what’s overdue first',
  'That is the fastest way to stop more damage. Everything else on this page can wait a day.',
  'Bring a card under 30% of its limit',
  'Utilisation is the lever you can usually move this month without applying for anything new.',
  'A payment is due soon',
  'Paying on time is the habit that builds a score — the amount above the minimum matters less than the date.',
  'Keep it boring — that is the winning version',
  'On-time payments, low utilisation, and leaving old accounts open. No hacks, no paid “repair” firms.',
  'Here is how credit scores actually work',
  'Lenders look at a handful of habits. Stash can coach those habits. Your official score still lives with the bureaus.',
  'Paying on time',
  'Usually the biggest factor',
  'How much of your limit you use',
  'Usually the next-biggest',
  'How long accounts have been open',
  'Builds slowly',
  'New applications',
  'A cluster looks risky',
  'Mix of credit',
  'Smallest usual factor',
  'Electoral roll',
  'UK-specific',
  'Excellent',
  'Good',
  'Fair',
  'Needs work',
  'Very good',
  'Exceptional',
  'Catch up any overdue card payment',
  'Payment history is usually the biggest factor. A late mark can linger for years.',
  'Pay at least the minimum today. If you cannot, use Free money support — do not ignore it.',
  'Pay the card that is due this week',
  'On-time beats overpaying. A missed minimum hurts more than a small extra payment helps.',
  'Pay at least the minimum before the due date. Set a reminder the day before if you need to.',
  'Bring card use under 30% of the limit',
  'Utilisation is one of the few levers you can move without applying for anything new.',
  'Pay down the fullest card first, or ask the issuer for a limit increase you will not spend.',
  'Add a card so this plan can use your numbers',
  'Without a limit and balance, Stash can only teach the rules — not point at your actual lever.',
  'Link a bank or add a card in Connected Accounts. You can still check your real score below.',
  'Read your real report for errors',
  'Wrong addresses, accounts that are not yours, or a late payment you already cleared are worth challenging.',
  'Use the official checkers below. A “soft” check you do yourself does not leave a footprint.',
  'Register on the electoral roll at this address',
  'UK lenders use the roll to confirm you live where you say. Being missing can make a thin file look riskier.',
  'Register at gov.uk — it is free. You can register if you are eligible, even if you do not want to vote.',
  'Do not close your oldest card to “tidy up”',
  'Average account age is a real factor. Closing the old one can make the file look younger overnight.',
  'If fees bother you, ask to product-switch or stop using it — leaving it open and paid is usually kinder to a score.',
  'Pause new credit applications for a bit',
  'Each hard search is a small ding, and a cluster looks like you need money in a hurry.',
  'If you must apply, space it out. Checking your own report through the official sites is a soft search.',
  'A late payment can sit on a report for years. Catching it up is the first move.',
  'We cannot see a card payment yet. Paying every bill on time is usually the biggest factor.',
  'A card payment is due today. On-time is what builds a score — not the size of the payment.',
  'A card payment is due in the next few days. Paying on time beats paying extra.',
  'Nothing looks overdue in Stash. Keep paying at least the minimum, on time, every time.',
  'Add a card limit in Stash and this lever becomes personal.',
  'Under 30% of your limit — this is the usual target lenders like.',
  'Above 30% of your limit. Bringing it down is one of the few levers you can move this month.',
  'Over half your limit is in use. Utilisation is often the fastest lever you can pull without taking out new credit.',
  'Stash cannot see the day each account was opened. Time in good standing is the point — closing the oldest card resets the clock.',
  'We cannot see searches from other lenders. Checking your own report via the official sites is a soft search.',
  'Lenders like seeing you can handle more than one type of credit over time — never take any out just for the mix.',
  'A thin file is normal at the start. Time and on-time payments thicken it — a new card just for mix rarely helps.',
  'You already have more than one card in Stash. Time and on-time payments matter more than opening another.',
  'UK lenders use the roll to confirm your address. Registering is free if you are eligible.',
  'Your real score lives with the credit reference agencies — not in Stash. These are the official places to look.',
  'US law gives you a free report from each bureau at AnnualCreditReport.com. That is the official source — not a score app.',
  'Check your score with your country’s official credit reference agencies or financial regulator. Avoid sites that charge up-front fees to “repair” a score.',
  'Free government-backed guide to getting your credit report',
  'One of the three UK credit reference agencies',
  'The official free report from Equifax, Experian and TransUnion',
  'Register on the electoral roll — free if you are eligible',
  'GOV.UK',
  'Looks alright',
  'Keep an eye on this',
  'Act on this',
  'We cannot see this yet',
  'Look after the file',
  'A plain plan for your credit score',
  'Stash never invents a score. It uses your cards to show what to do first — pay on time, keep utilisation down — and sends you to the official checkers for the real number.',
  'See my plan',
  'Banks · credit · split bills · tax',
  'Credit health — how to look after your credit score',
];
