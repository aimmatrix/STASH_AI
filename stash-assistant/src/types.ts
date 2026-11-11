// THE contracts for the Stash Assistant prototype (PLAN.md section 1.1 lists the folders that use them).
// Only the orchestrator edits this file. Every other module imports from it.
// All money is integer pence. Days are 'YYYY-MM-DD' in the user's own time zone (London for UK users).
// Times (IsoTime) are UTC ISO strings, e.g. Date#toISOString().

import type { MemoryItem } from './brain/memory';

export type Pence = number;     // minor units: pence for GBP, kobo for NGN
export type CurrencyCode = 'GBP' | 'NGN';
export type CountryCode = 'GB' | 'NG';
/** The IANA zones a user can be in (UK: Europe/London, Nigeria: Africa/Lagos). */
export type TimeZone = 'Europe/London' | 'Africa/Lagos';
/** Who links a bank: real providers by country, or 'demo' (the test personas). */
export type BankProviderId = 'truelayer' | 'mono' | 'plaid' | 'demo';
export type IsoDay = string;   // 'YYYY-MM-DD'
export type IsoTime = string;  // full ISO timestamp

export type Category = 'Food' | 'Transport' | 'Housing' | 'Bills' | 'Shopping'
  | 'Entertainment' | 'Health' | 'Subscriptions' | 'Savings' | 'Other';

export type Cadence = 'weekly' | 'fortnightly' | 'four_weekly' | 'monthly'
  | 'quarterly' | 'termly' | 'yearly' | 'irregular';

export const OCCURRENCES_PER_YEAR: Record<Exclude<Cadence, 'irregular'>, number> = {
  weekly: 52, fortnightly: 26, four_weekly: 13, monthly: 12, quarterly: 4, termly: 3, yearly: 1,
};

export type TxnType = 'card' | 'direct_debit' | 'standing_order' | 'faster_payment'
  | 'bacs' | 'transfer_own' | 'refund' | 'atm' | 'cash_manual';

export interface Txn {
  id: string;
  date: IsoDay;
  amount: Pence;            // + money in, - money out
  description: string;      // raw bank text, e.g. 'TFL TRAVEL CH 4821'
  counterparty?: string;    // cleaned name if the bank gives one
  type: TxnType;
  /**
   * False when the bank adapter filled in 'card' as a FALLBACK because nothing in the payment said what it was (Mono: any debit
   * with no POS/WEB/CARD prefix, NIP or transfer wording; TrueLayer: a debit whose category is not PURCHASE on a non-card account).
   * Absent means the provider said card (or the type is not card). The category library reads it: an unproven 'card' is no proof the
   * payee is a merchant, so a name shaped like a person is never shared on its strength (task 2.5 round 1).
   */
  cardProven?: false;
  category?: Category;      // set by engine/categorise
  /** 'library': the category came from the category library (AI or another user's answer), so no "what is this?" question. */
  categoryFrom?: 'library';
  /** Bank sync: the payment is authorised but not booked yet. It counts as spending; the booked copy replaces it (bank/sync.ts). */
  pending?: boolean;
  /** Bank sync: the provider's own reference for the payment when it gives one, so a pending payment and its booked copy are the same payment. */
  ref?: string;
  /** Bank sync: ids of pending payments this booked payment replaced, so a provider that keeps listing them cannot bring them back. */
  supersedes?: string[];
  /** Bank sync: a cash log was merged into this payment (or the user said it is not one), so no cash log is matched or asked about it again. */
  cashMatched?: true;
  /** Bank sync: the day the bank booked it, when that is not `date` (a pending payment keeps the day it was spent when it settles). */
  bookedOn?: IsoDay;
  /** Bank sync: the provider's account (or card) this payment is on, so a move between two of the user's own accounts can be matched (engine/moves.ts). */
  account?: string;
  /** Bank sync: the payment is on a credit card account: its purchases count once, and the card's own payments are not spending or income (engine/moves.ts). */
  onCard?: true;
  /** Bank sync: on a credit card's payments, the card's name and its issuer as the bank lists them ('Platinum Cashback American Express'), so a payment to that card company waits for the card's own credit (engine/moves.ts). */
  cardName?: string;
  /** Set by the engine (engine/refunds.ts), never stored: on a refund, the id of the purchase it gives money back for. Only a matched refund lowers spending. */
  refundOf?: string;
  /** Set by the engine (engine/moves.ts), never stored: a transfer out Stash cannot place (own account or spending?) and is asking about. It counts as spending while the question waits (UNCERTAIN_MONEY_RULE, engine/uncertain.ts) and the answer corrects it. */
  unsure?: true;
}

export type ItemStatus = 'confirmed' | 'assumed' | 'needs_answer' | 'excluded';

export interface IncomeStream {
  id: string;
  key: string;              // normalised payer key
  label: string;            // 'Salary from ACME LTD'
  kind: 'salary' | 'wages' | 'allowance' | 'benefit' | 'student_loan' | 'gig' | 'person' | 'other';
  cadence: Cadence;
  pattern: 'fixed' | 'variable' | 'irregular';
  typicalAmount: Pence;     // median per payment
  weeklyEstimate: Pence;    // conservative weekly figure (section 8.1)
  dayOfMonth?: number;
  nextExpected?: IsoDay;
  txnIds: string[];
  confidence: number;
  status: ItemStatus;
  counted: boolean;         // true only when status is confirmed or assumed
  reasons: string[];
}

export interface Obligation {
  id: string;
  key: string;
  label: string;            // 'Apple Music'
  kind: 'housing' | 'bill' | 'subscription' | 'debt' | 'savings' | 'other';
  category: Category;
  cadence: Cadence;
  amount: Pence;            // per payment (positive)
  weeklyEquivalent: Pence;
  dayOfMonth?: number;
  nextDue?: IsoDay;
  txnIds: string[];
  confidence: number;
  status: ItemStatus;
  counted: boolean;         // uncertain bill-like items ARE counted (conservative)
  reasons: string[];
}

export interface CategorySpend {
  category: Category;
  weeklyAverage: Pence;
  share: number;            // 0..1 of discretionary spend
  topMerchants: { label: string; weeklyAverage: Pence }[];
}

export type QuestionKind = 'p2p_in' | 'p2p_out' | 'amount_changed' | 'maybe_refund'
  | 'variable_income' | 'few_sightings' | 'missing_payment' | 'duplicate_sub'
  | 'unknown_merchant' | 'large_one_off' | 'own_or_spend';

export type AnswerEffect =
  | { type: 'set_income_status'; streamId: string; status: ItemStatus; counted: boolean }
  | { type: 'set_income_weekly'; streamId: string; weeklyEstimate: Pence }
  | { type: 'set_obligation_status'; obligationId: string; status: ItemStatus; counted: boolean }
  | { type: 'recategorise'; key: string; category: Category }
  | { type: 'mark_one_off'; txnIds: string[] }
  | { type: 'ask_free_text' }
  | { type: 'none' };

export interface Question {
  id: string;
  kind: QuestionKind;
  subjectId: string;        // stream / obligation / merchant key
  prompt: string;           // plain words, ends with '?'
  options: { key: string; label: string; effect: AnswerEffect }[]; // keys '1'..'4'
  allowFreeText: boolean;
  impactWeekly: Pence;      // how far the answer could move the weekly budget
  status: 'queued' | 'asked' | 'answered' | 'skipped';
  askedAt?: IsoTime;
  answeredAt?: IsoTime;
  answer?: string;
}

export interface Analysis {
  asOf: IsoDay;
  historyDays: number;
  txns: Txn[];              // categorised
  incomes: IncomeStream[];
  obligations: Obligation[];
  spending: CategorySpend[]; // discretionary only, sorted desc
  questions: Question[];    // sorted by priority
  rules: AnswerRule[];      // learned from answers, re-applied on every analyse()
}

export interface AnswerRule {
  key: string;              // counterparty/merchant key
  meaning: 'income' | 'payback' | 'gift' | 'rent' | 'bill' | 'savings' | 'one_off' | 'ignore' | 'category' | 'spending' | 'own_account';
  category?: Category;
  weeklyEstimate?: Pence;
  direction?: 'in' | 'out'; // [orchestrator addition] money in or out: an answer about J SMITH's credits never touches payments TO J SMITH
  txnIds?: string[];        // [orchestrator addition] the exact txns a 'one_off' answer was about (not every purchase at that shop)
}

export interface Goal {
  id: string;
  name: string;             // 'Holiday'
  target: Pence;
  saved: Pence;
  targetDate?: IsoDay;
  weeklyContribution: Pence;
  status: 'pending_confirm' | 'active' | 'paused' | 'done';
  createdAt: IsoTime;
}

export interface WeekPlan {
  weekStart: IsoDay;        // Monday
  weekEnd: IsoDay;          // Sunday
  incomeWeekly: Pence;
  obligationsWeekly: Pence;
  goalsWeekly: Pence;
  buffer: Pence;
  budget: Pence;            // what they can spend this week (full week)
  available: Pence;         // budget, prorated if they joined mid-week
  prorated: boolean;
  countFrom: IsoDay;        // [orchestrator addition] first day whose spending counts: weekStart, or the join day when prorated
  notCounted: { label: string; amount: Pence; why: string }[];
  billsThisWeek: { label: string; amount: Pence; due: IsoDay }[];
  tight: boolean;           // budget < 60% of their usual discretionary week
  shortfall: boolean;       // obligations + goals exceed income
}

export interface DayState {
  date: IsoDay;
  spentBeforeToday: Pence;  // this week, discretionary
  spentToday: Pence;
  allowanceToday: Pence;    // set at start of day, not moved by today's spending
  remainingWeek: Pence;     // can go negative
  daysLeftIncludingToday: number;
  overToday: boolean;
  overWeek: boolean;
}

export interface Profile {
  userId: string;
  name: string;
  phone: string;            // E.164
  personaId: string;
  /** The user's own time zone: set from country, currency or phone by timeZoneFor (bank/countries.ts). */
  tz: TimeZone;
  dailyReminders: boolean;  // default false
  paused: boolean;          // "pause" (soft: texts RESUME to come back). STOP also sets it, so the scheduler stays quiet (brain/stop.ts)
  /**
   * STOP (task 5.1): the person opted out. Nothing is sent to them again, by anything, except the answer to START, HELP or DELETE
   * (transport/index.ts refuses every other kind). START clears it. Never changes paidAt or trialEndsAt (STOP is about messages, not billing).
   */
  stopped?: boolean;
  stoppedAt?: IsoTime;
  consentAt: IsoTime;
  joinedAt: IsoTime;
  /** For receipts, the account and the bank provider (Mono needs one). Required for website sign-ups. */
  email?: string;
  /** Where they bank; decides the bank provider and the currency. Undefined = GB (personas). */
  country?: CountryCode;
  currency?: CurrencyCode;
  /** Free trial: ends 7 days after joining. */
  trialEndsAt?: IsoTime;
  /**
   * Set when the first subscription payment completes. A RECORD of having paid, no longer the access switch: access follows
   * `subscription` (billing/subscription.ts accessOf). A user with only `paidAt` (paid before subscriptions were tracked) keeps access.
   */
  paidAt?: IsoTime;
  /** The Stripe subscription as the webhook last told us (task 5.2). Absent for anyone who never paid through a tracked checkout. */
  subscription?: SubscriptionRecord;
  /** Subscription ids whose `deleted` event arrived before we had stored them (a few, newest last): a later `created` / checkout for one is not granted. */
  endedSubscriptionIds?: string[];
  /** Unguessable token in their payment link (/pay/<token>). */
  payToken?: string;
  /** When payToken was made. The page refuses a token older than PAY_TOKEN_TTL_MS (brain/identity.ts); with no time it counts as expired. */
  payTokenAt?: IsoTime;
}

/** The statuses Stripe gives a subscription (the ones we place; any other word is left alone and logged). */
export type SubscriptionStatus = 'active' | 'trialing' | 'past_due' | 'unpaid' | 'canceled' | 'incomplete' | 'incomplete_expired';

/**
 * What Stripe last told us about one person's subscription (task 5.2, billing/stripeEvents.ts). Access is read from it by
 * billing/subscription.ts and nowhere else.
 */
export interface SubscriptionRecord {
  /** Stripe's customer id (cus_...): what the billing portal is opened for. */
  customerId?: string;
  subscriptionId: string;
  status: SubscriptionStatus;
  /** When the paid period ends. Access to a cancelled or lapsed subscription lasts until then. */
  currentPeriodEnd?: IsoTime;
  /** They (or we) cancelled, to take effect when the paid period ends: access carries on until then. */
  cancelAtPeriodEnd: boolean;
  /** `created` (Unix seconds) of the newest Stripe event applied: an older event never overwrites newer state. */
  eventAt: number;
  /** The invoice of the latest payment seen, so a refund of an older charge can be told from a refund of this one. */
  lastInvoiceId?: string;
  /**
   * The charge / payment-intent ids of the CURRENT payment (from the checkout or the latest paid invoice). A full refund ends access only when
   * the refunded charge is positively one of these (or its invoice is lastInvoiceId): Stripe's newer API versions no longer put the invoice on a charge.
   */
  paymentIds?: string[];
  /** A full refund of the current payment: access ended then (and comes back only with a newer paid invoice). */
  refundedAt?: IsoTime;
  refundedInvoice?: string;
  /** The invoice whose "your payment didn't go through" note is still to be sent (set by Stripe's events, cleared when sent). */
  pastDueKey?: string;
  /** Invoices already told about (a few, newest last): never the same one twice. */
  pastDueNotified?: string[];
  /** The one "your subscription has ended" note, once sent: `${subscriptionId}:${how it ended}`. */
  endNoticeKey?: string;
  /**
   * A FOUNDER's subscription whose collection Stash asked the payment provider to pause for the founder period (billing/founderPause.ts;
   * owner decision of 11 Nov 2026, question 82). Remembered here so it is asked once per subscription, not on every tick.
   */
  founderPause?: FounderPauseRecord;
}

/** What Stash last asked the payment provider about pausing a founder's subscription (billing/founderPause.ts). */
export interface FounderPauseRecord {
  /** When the provider accepted the pause. Absent: not paused by Stash (yet). */
  pausedAt?: IsoTime;
  /** The time collection resumes that the provider was given: the end of the founder's last free day. Null: none given (the beta, no launch date yet). */
  resumesAt?: IsoTime | null;
  /** When the provider accepted a resume (the person is no longer a founder, or the founder period ended with no resume time set). */
  resumedAt?: IsoTime;
  /** The last try that failed. The next try waits FOUNDER_PAUSE_RETRY_MS from it. Cleared by a try that works. */
  failedAt?: IsoTime;
}

/**
 * Bank linking inside the chat (users who sign up without a demo bank):
 * country -> link -> (bank approves) reading -> goal -> reminders -> done.
 */
export interface OnboardingState {
  step: 'country' | 'link' | 'reading' | 'goal' | 'goal_flow' | 'reminders' | 'done';
  country?: CountryCode;
  provider?: BankProviderId;
  /** One-time token in the link URL and the provider's state/ref. */
  linkToken: string;
  linkTokenAt: IsoTime;
  /** Whatever the provider needs between start and finish (e.g. Mono's customer id). */
  linkMeta?: Record<string, string>;
  institution?: string;
  accounts?: number;
  linkedAt?: IsoTime;
  linkAttempts: number;
}

/**
 * Live bank data for a user who linked a real bank (TrueLayer or Mono): what the daily sync needs, kept in the
 * store. The credential is ENCRYPTED (bank/vault.ts): never a clear token, never logged.
 */
export interface BankSync {
  provider: BankProviderId;
  /** The sealed refresh token (TrueLayer) or account id (Mono). Absent when no key was set to seal it: then there is no sync. */
  credential?: string;
  /** The accounts and cards whose transactions feed the budget. */
  accounts: { id: string; type: string; name: string; issuer?: string }[];
  /** The user's own account names (a move between them is not spending). */
  ownNames: string[];
  /** 'needs_relink': the bank said the consent ended. Syncing stops until they link again. */
  status: 'ok' | 'needs_relink';
  /** The local day of the last sync that worked. */
  lastSyncDay?: IsoDay;
  lastSyncAt?: IsoTime;
  /** The re-link text is still to be sent (the day's one message had gone, or it is quiet hours). Cleared when sent: it goes once. */
  relinkOwed?: boolean;
  relinkSentAt?: IsoTime;
  /** The unguessable token in the re-link URL (/link/<token>); valid until it is used or RELINK_TTL_MS passes. */
  relinkToken?: string;
  /** When relinkToken was made; with no time the token counts as expired (a new one is made when the re-link text is sent or asked for). */
  relinkTokenAt?: IsoTime;
  /** What the provider needs between start and finish of the re-link (e.g. Mono's customer id). */
  relinkMeta?: Record<string, string>;
  /** The first local day on which the bank answered "not found" (404) for every account; cleared by any good read. */
  accountsGoneSince?: IsoDay;
  /** 'upgrade': linked before live sync existed (no credential was kept), so the one re-link text asks them to link once more. */
  relinkReason?: 'upgrade';
}

/** A real messaging app Stash can text on. The simulator is always on beside it. */
export type Channel = 'whatsapp' | 'imessage';

export type OutboundKind = 'welcome' | 'question' | 'answer_ack' | 'daily_reminder'
  | 'over_alert' | 'eod_rebalance' | 'weekly_review' | 'goal_confirm' | 'goal_update'
  | 'bill_heads_up' | 'income_landed' | 'reply' | 'system'
  | 'intro' | 'link' | 'bank_linked' | 'digest' | 'budget' | 'subscriptions' | 'sub_reminder' | 'trial'
  | 'billing'              // a payment that did not go through, a subscription that ended, the answer to CANCEL / BILLING (task 5.2)
  | 'event_eve'            // 18:00 the day before a plan they told Stash about (brain/memory.ts)
  | 'optout';              // the answer to STOP, START, HELP-while-stopped and DELETE: the only kind a stopped number is ever sent (brain/stop.ts)

export interface OutboundMessage {
  id: string; userId: string; kind: OutboundKind; text: string;
  at: IsoTime;              // virtual clock time
  delivery?: {
    channel: Channel | 'simulator'; ok: boolean; providerId?: string; error?: string;
    /**
     * held: a sign-up message waiting for the person to text Stash first (sent the moment they do);
     * sending: a held message that a first text has claimed and is being sent (a second text cannot send it again);
     * queued: spaced out to respect the iMessage provider's limits;
     * unverified: not sent, because the number has never texted Stash on this app (proactive texts, replies and links never go to it);
     * dropped: a held sign-up message thrown away because the person texted STOP (or DELETE) before it went;
     * stopped: not sent, because the person has texted STOP (transport/index.ts).
     * no_window: not sent, WhatsApp only: their last message was 24 hours ago or more (or never) and this message has no template form (transport/templates.ts);
     * no_template: not sent, WhatsApp only: outside the window, and no approved template id (SID) is set for the template it needed;
     * template_cap: not sent, WhatsApp only: outside the window, and today's one template has already gone (MAX_TEMPLATES_A_DAY);
     * refused: the provider answered and said no (an HTTP 4xx, or LoopMessage's success: false). Not sent. A timeout or no answer is NOT this.
     */
    status?: 'held' | 'sending' | 'queued' | 'unverified' | 'dropped' | 'stopped' | 'no_window' | 'no_template' | 'template_cap' | 'refused';
    /** WhatsApp outside the 24-hour window: the approved template this went (or would have gone) as, and its language. */
    template?: { name: string; lang: TemplateLang };
  };
}

export interface InboundMessage {
  id: string; userId: string; text: string; at: IsoTime; channel: Channel | 'simulator';
}

export type Intent =
  | { type: 'answer'; questionId?: string; optionKey?: string; freeText?: string }
  | { type: 'spend_today' } | { type: 'week_status' } | { type: 'upcoming_bills' }
  | { type: 'log_spend'; amount: Pence; label?: string; category?: Category; /** The day it was spent, when the person named one ("yesterday"); today when absent. Set by the rules only, never by a model. */ day?: IsoDay }
  | { type: 'set_goal'; name?: string; target?: Pence; targetDate?: IsoDay }
  | { type: 'confirm' } | { type: 'decline' }
  | { type: 'goals_list' } | { type: 'goal_add_money'; goalName?: string; amount: Pence }
  | { type: 'daily_on' } | { type: 'daily_off' } | { type: 'pause' } | { type: 'resume' }
  | { type: 'explain' } | { type: 'help' } | { type: 'smalltalk' } | { type: 'unknown' };

export interface IntentResult { intent: Intent; confidence: number; source: 'rules' | 'llm' }

export interface Clock { now(): Date; set(iso: IsoTime): void; advanceMinutes(n: number): void }
export interface Transport { send(msg: OutboundMessage, to: Profile): Promise<OutboundMessage['delivery']> }
export interface LlmClient {
  classify(text: string, ctx: ChatContext): Promise<IntentResult | null>;
  reply(text: string, ctx: ChatContext): Promise<string | null>; // free-form answers, guarded
  /** Categorises bank descriptions the rules and the library don't know. Null on any failure. */
  categorise?(items: CategoriseItem[]): Promise<CategoriseResult[] | null>;
}

export interface CategoriseItem { key: string; example: string; direction: 'in' | 'out'; country: CountryCode }
export type DescriptionKind = 'merchant' | 'person' | 'own_transfer' | 'fee' | 'cash' | 'other';
export interface CategoriseResult { key: string; category: Category; kind: DescriptionKind; confidence: number }

export interface ChatContext {
  profile: Profile;
  week: WeekPlan;
  day: DayState;
  goals: Goal[];
  pendingQuestion?: Question;
  allowedNumbers: string[]; // every formatted figure the reply may mention
  recent: { from: 'user' | 'stash'; text: string }[]; // last 8 turns
  memory?: string[];        // what they told Stash ('University student', 'Night out on Fri'); words only, never figures, dates as words
  /** What each allowed figure IS, as the engine said it ('£14 over', '£230 left', '£18 spent'). The guard rejects a reply that gives a figure another meaning. */
  figureMeanings?: string[];
  /** The dates, days and times a reply may use, as words ('Fri', 'Sat 15 Nov'). The guard rejects any other date, day or time. */
  allowedDates?: string[];
}

// ===========================================================================
// Orchestrator additions: cross-module contracts so parallel work packages
// agree. Not in the first set of contracts above; same rule applies (orchestrator edits only).
// ===========================================================================

/** Weekly review data (engine/week.ts -> copy weeklyReview). */
export interface WeekReview {
  weekStart: IsoDay;
  weekEnd: IsoDay;
  budget: Pence;            // the week's available amount
  spent: Pence;             // discretionary spend counted this week
  left: Pence;              // budget - spent (negative when over)
  underBudget: boolean;     // spent <= budget
  streak: number;           // consecutive weeks under budget including this one (0 when over)
  topCategory?: { category: Category; spent: Pence; usual: Pence; diff: Pence }; // diff = spent - usual
  next: WeekPlan;           // next week's plan
  billsNextWeek: { label: string; amount: Pence; due: IsoDay }[];
  goalProgress: { goalId: string; name: string; saved: Pence; target: Pence }[];
  leftoverOffer?: { amount: Pence; goalId: string; goalName: string }; // only when under budget and an active goal exists
}

/** A goal worked out but not yet confirmed (engine/goals.ts -> copy goalConfirm). */
export interface GoalProposal {
  name: string;
  target: Pence;
  saved: Pence;
  targetDate?: IsoDay;
  weeklyContribution: Pence;
  weeks: number;            // weeks until the target date, or until done at the suggested rate
  suggested: boolean;       // true when no date was given and we suggested 10% of the budget
  budgetBefore: Pence;      // this week's full budget now
  budgetAfter: Pence;       // full budget with this goal added
  tooTight: boolean;        // budgetAfter < 50% of the usual discretionary week
  laterDate?: IsoDay;       // when tooTight: a date that keeps budgetAfter >= 50% of usual
  laterWeekly?: Pence;      // weekly amount for laterDate
}

/** Canonical numbered options per question kind (engine/questions.ts must use these keys). */
export const QUESTION_OPTION_KEYS: Record<QuestionKind, { key: string; meaning: string }[]> = {
  p2p_in:          [{ key: '1', meaning: 'income' }, { key: '2', meaning: 'payback' }, { key: '3', meaning: 'something_else' }],
  p2p_out:         [{ key: '1', meaning: 'rent_or_bills' }, { key: '2', meaning: 'payback' }, { key: '3', meaning: 'savings' }, { key: '4', meaning: 'something_else' }],
  amount_changed:  [{ key: '1', meaning: 'price_went_up' }, { key: '2', meaning: 'something_else' }],
  maybe_refund:    [{ key: '1', meaning: 'refund' }, { key: '2', meaning: 'income' }],
  variable_income: [{ key: '1', meaning: 'accept_estimate' }, { key: '2', meaning: 'different_amount' }],
  few_sightings:   [{ key: '1', meaning: 'regular' }, { key: '2', meaning: 'one_off' }],
  missing_payment: [{ key: '1', meaning: 'cancelled' }, { key: '2', meaning: 'still_going' }],
  duplicate_sub:   [{ key: '1', meaning: 'keep_both' }, { key: '2', meaning: 'cancelling_one' }],
  unknown_merchant:[{ key: '1', meaning: 'Food' }, { key: '2', meaning: 'Shopping' }, { key: '3', meaning: 'Bills' }, { key: '4', meaning: 'Other' }],
  large_one_off:   [{ key: '1', meaning: 'one_off' }, { key: '2', meaning: 'regular' }],
  own_or_spend:    [{ key: '1', meaning: 'own' }, { key: '2', meaning: 'spending' }],
};

export type PersonaId = 'sam' | 'priya' | 'jay' | 'alex';

/** What the analysis of a persona must find (fixtures -> tests, scenarios). */
export interface PersonaExpected {
  incomes: { keyIncludes: string; cadence: Cadence; pattern: IncomeStream['pattern']; kind: IncomeStream['kind']; counted: boolean }[];
  obligations: { keyIncludes: string; cadence: Cadence; kind: Obligation['kind']; amount: Pence }[];
  questionKinds: QuestionKind[];          // the exact set of kinds analyse() must raise
  answers: { kind: QuestionKind; subjectIncludes: string; optionKey: string; note: string }[]; // "Answer questions for me"
  welcome?: { incomeWeekly: Pence; obligationsWeekly: Pence; budget: Pence }; // when fixed by the demo welcome (PLAN.md section 5.2, Sam)
}

export interface Persona {
  id: PersonaId;
  name: string;              // first name, e.g. 'Sam'
  age: number;
  blurb: string;             // one line for the persona picker, e.g. 'Salaried, pays rent'
  seed: number;
  /** 12 months of history: every txn dated from endDay minus 365 days up to and including endDay - 1. Deterministic. */
  history(endDay: IsoDay): Txn[];
  /** Typical everyday card spends for scenarios (Normal day, Go over today). Amount is negative pence. */
  everyday: { description: string; category: Category; amount: Pence }[];
  expected: PersonaExpected;
}

/** Multi-turn conversation state kept per user (brain). */
/**
 * Every flow carries `at`: when its latest question was put to the person. A flow older than OPEN_QUESTION_MS cannot take a bare "1" or
 * "yes", and a flow older than the latest question Stash asked is dropped (the newest question wins). A flow with no `at` (a save from
 * before it existed) is judged by the time of Stash's last message instead.
 */
export type FlowState =
  | { type: 'goal'; awaiting: 'name' | 'target' | 'date' | 'confirm'; draft: { name?: string; target?: Pence; targetDate?: IsoDay | null }; proposal?: GoalProposal; at?: IsoTime }
  | { type: 'clarify'; originalText: string; options: Intent[]; attempts: number; at?: IsoTime }
  | { type: 'leftover'; amount: Pence; goalId: string; at?: IsoTime }
  | { type: 'free_text_answer'; questionId: string; attempts: number; at?: IsoTime }
  /** "Is that the £12 Pret from the bank?" asked after a cash log that looks like a payment already synced (yes: keep one, no: keep both). */
  | { type: 'same_payment'; cashId: string; bankId: string; at: IsoTime; day: IsoDay }
  /** "Your bills come to more than I can see coming in. Is there money I'm missing? 1 Yes 2 No" asked once at sign-up when bills and goals come to more than the money Stash can see (PLAN.md section 2, "The week"). */
  | { type: 'shortfall'; at: IsoTime }
  /**
   * After "that's wrong" took a change back and asked "What should it be?" (task 4.2): the next bare amount re-applies to the same item
   * (a spend is logged again, money goes into the goal again, a payment's amount is set again). `left` is the one line said when the
   * reply is not an answer or comes too late: the item stays as it is now.
   */
  | { type: 'redo'; at: IsoTime; left: string; /** The amount that was taken back: "it was £15 not £12" names it. */ was: Pence;
      item: { kind: 'spend'; label?: string; category?: Category; /** the day the spend was on, when it was not today */ day?: IsoDay } | { kind: 'goal_add'; goalName: string } | { kind: 'amount'; from: Pence } };

/**
 * One thing Stash changed because of the user's own message, kept so "undo" and "that's wrong" can put it back (task 4.2). Only
 * the user's own most recent changes are ever kept (a few, brain/router.ts UNDO_KEEP); a bank payment is never removed, its figures
 * are the bank's. `before` / `question` / `rules` are exact copies of what was there, so an undo restores them, it never recomputes them.
 */
export type UndoChange =
  /** A spend logged from a text ("spent £12 on lunch"): undo removes it. */
  | { kind: 'spend'; txn: Txn; /** How the person said it ('a haircut'), for the reply. */ shown?: string }
  /** A change to one payment (its amount, category, day, or "this is not spending"): undo puts `before` back. */
  | { kind: 'txn_edit'; what: 'amount' | 'category' | 'kind' | 'day'; before: Txn; after: Txn }
  /** Money put into a goal from a text: undo takes the same amount back out. */
  | { kind: 'goal_add'; goalId: string; goalName: string; amount: Pence; wasStatus: Goal['status'] }
  /** A goal started from a text: undo removes it. */
  | { kind: 'goal_new'; goalId: string; goalName: string }
  /** An answer to a question: undo takes out the rules it added, puts back the ones it replaced (and no others), and the question is open again. */
  | { kind: 'answer'; question: Question; added: AnswerRule[]; displaced: AnswerRule[]; label: string };

export interface UndoRecord {
  at: IsoTime;
  change: UndoChange;
  /** Set once it has been undone: "undo" never goes past it to an older change unless the person asks for "the one before". */
  undone?: true;
}

export interface UserFlags {
  sendToWhatsApp: boolean;        // control panel toggle; WhatsApp still needs the allow-list
  lastInboundAt?: IsoTime;        // for the 24h WhatsApp session window
  channel?: Channel;              // the app they text Stash on (last one used wins); undefined = WhatsApp
  sendToIMessage?: boolean;       // control panel toggle; iMessage still needs the allow-list
  lastIMessageAt?: IsoTime;       // their last iMessage to us; undefined = they haven't texted yet
  onboardingQuestionsAsked: number; // up to 3 sent during onboarding, one per answer
  overAlertDay?: IsoDay;          // day an over_alert was sent (once per day)
  overWeekAlertWeek?: IsoDay;     // weekStart for which the over-the-week alert was sent
  heldOverAlert?: boolean;        // over_alert raised in quiet hours, merged into the 08:00 message
  /** The held over-alert's own figures, kept from its first try until it is told (task 8.1: one that cannot go is not dropped). */
  heldOverInfo?: { day: IsoDay; spent: Pence; allowance: Pence; overWeek: boolean; weekStart: IsoDay };
  lastProactiveDay?: IsoDay;      // day a proactive message (not over_alert) was sent (a send refused or not attempted does not set it)
  lastTemplateDay?: IsoDay;       // local day a WhatsApp template went outside the 24-hour window (at most one a day: transport/templates.ts)
  lastQueuedQuestionDay?: IsoDay; // day a queued question piggybacked
  eodSentDay?: IsoDay;
  reminderSentDay?: IsoDay;
  /**
   * Task 8.5: the local day a morning reminder with nothing important in it went and was the day's one message. While it is today, one
   * message carrying a promised part may still go as the day's second (scheduler.ts promisedAfterPlainReminder); sending it clears this.
   */
  plainReminderDay?: IsoDay;
  reviewSentWeek?: IsoDay;        // weekStart of the reviewed week
  headsUpSent: string[];          // `${obligationId}:${due}`
  streak: number;                 // weeks in a row under budget
  pausedNoticeSent?: boolean;     // "I'm paused" sent once while paused
  /** "Delete my data" was asked and Stash is waiting for DELETE; when it was asked (brain/stop.ts DELETE_CONFIRM_WINDOW_MS). */
  deleteAskedAt?: IsoTime;
  subReminders?: boolean;         // a reminder the day before each subscription (asked after linking)
  subRemindersSent?: string[];    // `${obligationId}:${due}`
  trialNoticeSent?: boolean;      // "your trial ends tomorrow"
  trialLinkSent?: boolean;        // the payment link on the last day
  trialFollowUpSent?: boolean;    // the day-after follow-up when it isn't paid
  trialUnpriced?: boolean;        // the trial has been seen with no price in the person's country (billing/price.ts): the end restarts when one is set (brain/trial.ts)
  /** Real-clock ticker: `${userId}|${kind}|${local day}` for every slot handled (sent or dropped); undefined = never seen by the ticker. */
  slotsFired?: string[];
  /**
   * Pay-landed texts held back because a promised message (trial, review, event, subscription reminder) goes out later
   * that day: they ride on it, or on the next message that can carry them (two days at most). The figures are
   * kept, not the text: the wording and the week's amount are made again, by the engine, when it is sent.
   */
  heldPay?: { day: IsoDay; weekStart: IsoDay; label: string; amount: Pence; estimate: Pence; before: Pence }[];
  /** Subscription reminders that could not go the day before (the day was used, or no room): they go at the next allowed time, worded for the day they come out. */
  subRemindersOwed?: { key: string; label: string; amount: Pence; day: IsoDay }[];
  /** A Sunday review that could not go that day (the day's one message had gone): the text is kept and goes at the next allowed time. */
  heldReview?: {
    day: IsoDay; review: WeekReview; flow?: { amount: Pence; goalId: string };
    /** Its headline already went as the WhatsApp weekly template: the full text waits for the 24-hour window (it is never a second template). */
    templated?: true;
  };
}

/** Everything the store keeps for one user. */
export interface UserState {
  profile: Profile;
  txns: Txn[];                    // bank feed (persona history + injected) and cash logs
  rules: AnswerRule[];
  questions: Question[];          // persisted question state, merged into each analyse()
  goals: Goal[];
  plan?: WeekPlan;                // this week's plan, fixed at the start of the week
  analysis?: Analysis;            // last analyse() result (cache for the panel)
  outbox: OutboundMessage[];
  inbox: InboundMessage[];
  flow?: FlowState;
  /** Present for users linking a real bank in the chat; absent for demo personas. */
  onboarding?: OnboardingState;
  flags: UserFlags;
  guardLog: { at: IsoTime; reply: string; reason: string }[];
  /** What Stash last changed from their texts, oldest first (brain/router.ts: UNDO_KEEP of them, UNDO_WINDOW_MS old at most). Absent on older saves. */
  undo?: UndoRecord[];
  /**
   * How long the conversation was (messages in, messages out) at the end of the last turn that added to or used `undo`. "undo" and a bare
   * correction act directly only while the conversation is exactly that long again (plus the message being read): the change is then the last
   * thing that happened. Anything since (a text from them, a message from Stash of any kind) and Stash asks which one first.
   */
  undoTurn?: { inbox: number; outbox: number };
  /** What Stash noticed in their texts: plans with a day, lasting facts (brain/memory.ts). Absent on older saves. */
  memories?: MemoryItem[];
  /** Present once a real bank is linked: the encrypted credential and the sync state (bank/sync.ts). Absent for demo personas. */
  bank?: BankSync;
}

export interface StoreMeta {
  clockIso?: IsoTime;
  /** Webhook / provider message ids already handled ("twilio:SM..."), with the wall-clock ms they were first seen (server/replayGuard.ts). */
  seenWebhookIds?: Record<string, number>;
  /** Waitlist holding mode (task 8.9, waitlist/holding.ts): one entry per number, keyed by a hash of the E.164 number (never the number). */
  waitlist?: Record<string, import('./waitlist/holding').WaitlistEntry>;
}

export type StoreEvent =
  | { type: 'message'; userId: string; message: OutboundMessage }
  | { type: 'inbound'; userId: string; message: InboundMessage }
  | { type: 'state'; userId: string }
  | { type: 'clock'; at: IsoTime }
  | { type: 'reset'; userId?: string };

/** The analytics events (src/analytics.ts has what each means and which properties it may carry). */
export type AnalyticsEventName =
  | 'signed_up' | 'bank_linked' | 'first_budget_sent' | 'question_answered' | 'inbound_message' | 'review_sent'
  | 'trial_ended' | 'paid' | 'cancelled' | 'stopped' | 'started' | 'deleted';

/** One stored event: no message text, amount, name, phone, email, token or provider id. `user` is a keyed hash, never the user id. */
export interface AnalyticsEvent {
  name: AnalyticsEventName;
  at: IsoTime;
  /** A pseudonymous user key (HMAC of the user id; the store makes it). */
  user: string;
  country: CountryCode;
  channel: Channel;
  props: Record<string, string | number | boolean>;
}

/** What a caller hands the store: the user id (which the store turns into the pseudonym and never keeps) and, optionally, a key that makes the event once-only. */
export interface NewAnalyticsEvent extends Omit<AnalyticsEvent, 'user'> {
  userId: string;
  /** Once-only key, scoped to this user and event name: a second event with the same key is ignored. Hashed before it is kept. */
  once?: string;
}

export interface Store {
  get(userId: string): UserState | undefined;
  require(userId: string): UserState;           // throws when missing
  put(state: UserState): void;                  // saves and emits { type: 'state' }
  list(): UserState[];
  findByPhone(phone: string): UserState | undefined;
  remove(userId: string): void;
  clear(): void;
  getMeta(): StoreMeta;
  setMeta(patch: Partial<StoreMeta>): void;
  emit(event: StoreEvent): void;
  onChange(cb: (event: StoreEvent) => void): () => void; // returns unsubscribe
  /** Saves one analytics event. True when it was new; false when its once-only key had already been used. */
  recordEvent(event: NewAnalyticsEvent): boolean;
  /** Every saved event, oldest first. */
  listEvents(): AnalyticsEvent[];
  /** A cheap check that the store can be read (the health route). Absent = nothing to check. */
  ping?(): boolean;
}

/** A WhatsApp template language. One set of templates in each (transport/templates.ts templateLanguage). */
export type TemplateLang = 'en_GB' | 'en';

/** An approved WhatsApp template to send instead of free text outside the 24-hour window: its name and its variables, in order. */
export interface TemplateCall { name: string; vars: string[] }

export interface SendOptions {
  /** What goes when the person is on WhatsApp and their 24-hour window has closed. Built from engine figures only (transport/templates.ts). */
  template?: TemplateCall;
}

/**
 * How a message to this person would go right now, asked before anything is sent (transport/templates.ts whatsappRoute):
 * free text (the simulator only, iMessage, or WhatsApp inside the 24-hour window), or only an approved template.
 */
export type SendRoute =
  | { via: 'free' }
  | { via: 'template'; lang: TemplateLang; usedToday: boolean; ready(name: string): boolean };

/** Sends one message: stamps it with the virtual time, appends to the outbox, mirrors to the simulator, and to WhatsApp when allowed. */
export type SendFn = ((userId: string, kind: OutboundKind, text: string, opts?: SendOptions) => Promise<OutboundMessage>) & {
  /** The pre-flight above. Absent (the recording sender, tests): always free text. */
  route?: (userId: string) => SendRoute;
};

/** Everything brain/scheduler/server code needs, injected (tests use fakes). */
export interface Deps {
  store: Store;
  clock: Clock;
  llm: LlmClient | null;
  send: SendFn;
  log?: (line: string) => void;  // e.g. appends to out/guard.log
  /**
   * A model reply the guard rejected, with its text. When set, the router sends it here INSTEAD of putting the reply in `log`
   * (src/log.ts createLogSinks: a live server writes the text nowhere; with SIMULATOR=1 it goes to out/guard.log).
   * When unset, `log` gets the full line `<at> <userId> <reason> :: <reply>` (the demo's guard.log and the tests rely on it).
   */
  guardLog?: (entry: { at: string; userId: string; reason: string; reply: string }) => void;
  /** The shared description -> category library (AI results cached, user answers win). */
  library?: import('./engine/categoryLibrary').CategoryLibrary;
  /** Where links in messages point, e.g. http://localhost:4400 or the public tunnel. */
  baseUrl?: string;
  /** Stripe's billing portal for the CANCEL / BILLING texts (billing/portal.ts). Absent = no Stripe: those texts say so. */
  billing?: {
    portalUrl(customerId: string): Promise<string>;
    /** The invoice a payment intent paid, or null when Stripe has none (a refund of a charge that carries no invoice is placed with it). */
    invoiceOfPayment(paymentIntentId: string): Promise<string | null>;
  };
  /** Live bank data: the providers and the vault for their credentials. Absent = no sync (demo personas only). */
  bank?: { providers: import('./bank').Providers; vault: import('./bank/vault').Vault };
}

/** Current numbers for a user at a moment (brain/context.ts snapshot()). */
export interface Snapshot {
  today: IsoDay;
  analysis: Analysis;
  plan: WeekPlan;
  day: DayState;
  usualWeek: Pence;               // usual discretionary spend per week
}

/** Control-panel scenarios (PLAN.md section 1.1, `src/scheduler/`). scheduler/scenarios.ts implements each id. */
export const SCENARIOS = [
  { id: 'welcome', label: 'Welcome', hint: 'Fresh onboarding: analyse, welcome, first question' },
  { id: 'answer_for_me', label: 'Answer questions for me', hint: 'Sends the expected answer to the pending question' },
  { id: 'normal_day', label: 'Normal day', hint: '2-3 typical spends under today\'s amount, then 20:30' },
  { id: 'go_over_today', label: 'Go over today', hint: 'A spend that takes today over' },
  { id: 'blow_the_week', label: 'Blow the week', hint: 'Spends past the weekly budget' },
  { id: 'end_of_day', label: 'End of day', hint: 'Jump to 20:30 today' },
  { id: 'morning', label: 'Morning', hint: 'Jump to 08:30 tomorrow' },
  { id: 'daily_on', label: 'Daily reminders on', hint: 'Texts "daily on"' },
  { id: 'daily_off', label: 'Daily reminders off', hint: 'Texts "daily off"' },
  { id: 'under_budget_week', label: 'Under-budget week', hint: 'Light spending, then Sunday 18:00' },
  { id: 'over_budget_week', label: 'Over-budget week', hint: 'Heavy spending, then Sunday 18:00' },
  { id: 'end_of_week', label: 'End of week', hint: 'Jump to Sunday 18:00' },
  { id: 'payday', label: 'Payday', hint: 'The next expected pay lands' },
  { id: 'pay_lower', label: 'Pay lower than usual', hint: 'Variable pay lands 40% low' },
  { id: 'bill_coming_up', label: 'Bill coming up', hint: 'Two days before the biggest bill' },
  { id: 'new_subscription', label: 'New subscription', hint: 'A new recurring charge (2nd sighting)' },
  { id: 'price_rise', label: 'Price rise', hint: 'A subscription goes up 20%' },
  { id: 'mystery_money', label: 'Mystery money', hint: 'An unknown payment from a person' },
  { id: 'set_goal', label: 'Set a goal', hint: 'Texts "I want to save £400 for a holiday by March"' },
  { id: 'log_cash', label: 'Log cash', hint: 'Texts "spent £8 cash on a haircut"' },
  { id: 'ask_question', label: 'Ask a question', hint: 'Texts "can I afford a £60 jacket this week?"' },
  { id: 'pause', label: 'Pause', hint: 'Texts STOP' },
  { id: 'resume', label: 'Resume', hint: 'Texts RESUME' },
  { id: 'plus_day', label: '+1 day', hint: 'Advance the clock a day, firing what is due' },
  { id: 'plus_week', label: '+1 week', hint: 'Advance the clock a week, firing what is due' },
  { id: 'reset', label: 'Reset', hint: 'Wipe this user' },
] as const;
export type ScenarioId = (typeof SCENARIOS)[number]['id'];

/** What the control panel's "Under the hood" column shows (GET /api/users/:id/state). */
export interface UserView {
  profile: Profile;
  flags: UserFlags;
  now: IsoTime;
  today: IsoDay;
  plan: WeekPlan;
  day: DayState;
  tomorrow: { amount: Pence; days: number } | null;
  usualWeek: Pence;
  incomes: IncomeStream[];
  obligations: Obligation[];
  spending: CategorySpend[];
  questions: Question[];
  goals: Goal[];
  rules: AnswerRule[];
  guardLog: UserState['guardLog'];
  flow?: FlowState;
  whatsapp: { configured: boolean; allowed: boolean; enabled: boolean; sessionOpen: boolean; lastInboundAt?: IsoTime };
  imessage: { configured: boolean; allowed: boolean; enabled: boolean; started: boolean; lastInboundAt?: IsoTime };
  channel: Channel;
}

/** One line of the chat thread (GET /api/users/:id/thread and SSE). */
export interface ThreadItem {
  id: string; from: 'user' | 'stash'; text: string; at: IsoTime;
  kind?: OutboundKind; channel?: InboundMessage['channel']; delivery?: OutboundMessage['delivery'];
}
