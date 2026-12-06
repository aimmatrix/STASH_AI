// THE contracts for the Stash Assistant prototype (PLAN.md section 1.1 lists the folders that use them).
// Only the orchestrator edits this file. Every other module imports from it.
// All money is integer pence. Days are 'YYYY-MM-DD' in the user's own time zone (London for UK users).
// Times (IsoTime) are UTC ISO strings, e.g. Date#toISOString().

import type { MemoryItem } from './brain/memory';
import type { ReplyStyle } from './brain/replyStyle';

export type Pence = number;     // minor units: pence for GBP, kobo for NGN
export type CurrencyCode = 'GBP' | 'NGN' | 'CAD' | 'USD';
export type CountryCode = 'GB' | 'NG' | 'CA' | 'US';
/**
 * An IANA zone name ('Europe/London', 'Africa/Lagos', 'America/Toronto'). Every zone stored on a profile comes from
 * bank/countries.ts timeZoneFor, which only returns names that Intl accepts (an unknown or unreadable one falls back to London).
 */
export type TimeZone = string;
/** Who links a bank: real providers by country, or 'demo' (the test personas). */
export type BankProviderId = 'truelayer' | 'mono' | 'plaid' | 'lunchflow' | 'fena' | 'demo';
export type IsoDay = string;   // 'YYYY-MM-DD'
export type IsoTime = string;  // full ISO timestamp

export type Category = 'Food' | 'Transport' | 'Housing' | 'Bills' | 'Shopping'
  | 'Entertainment' | 'Health' | 'Subscriptions' | 'Savings' | 'Other';

// Production readiness (R4-2): 'semi_monthly' is pay twice a month on two dates (the 1st and 15th, the 15th and the last day): 24 a year.
// Only income is ever read as it (engine/income.ts); bills keep the bands they had.
export type Cadence = 'weekly' | 'fortnightly' | 'semi_monthly' | 'four_weekly' | 'monthly'
  | 'quarterly' | 'termly' | 'yearly' | 'irregular';

export const OCCURRENCES_PER_YEAR: Record<Exclude<Cadence, 'irregular'>, number> = {
  weekly: 52, fortnightly: 26, semi_monthly: 24, four_weekly: 13, monthly: 12, quarterly: 4, termly: 3, yearly: 1,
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
  /**
   * Run 9 task 21.1 (written only with MULTI_BANK_ENABLED=1): the id of the bank record (BankSync.id) this payment came from, so each bank's
   * sync, re-link and removal touches only its own payments. Absent: the first bank (state.bank), as every payment before the switch.
   */
  bankId?: string;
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
  /** Production readiness (R4-2), 'semi_monthly' only: the two pay dates of each month, earlier first (31 = the last working day). */
  daysOfMonth?: [number, number];
  nextExpected?: IsoDay;
  txnIds: string[];
  confidence: number;
  status: ItemStatus;
  counted: boolean;         // true only when status is confirmed or assumed
  reasons: string[];
  /**
   * PEOPLE_MONEY_ENABLED=1 only (engine/income.ts PEOPLE_MONEY_RULE): money a person sends them, with no answer of its own, from
   * someone they do not pay back in turn. These streams are asked about, and planned, together.
   */
  people?: true;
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
  | 'unknown_merchant' | 'large_one_off' | 'own_or_spend'
  // Run 7 (task 9.1): declared only, no code raises them yet. basket: "You were at Tesco again, £15.20. What did you get?" (task 10.2);
  // split_paid: "£20 came in from J OKAFOR. Is that Jay's £20 for dinner?" (task 11.4).
  | 'basket' | 'split_paid'
  // Owner, 3 Dec 2026 (PEOPLE_MONEY_ENABLED=1): ONE question about all the money people send (engine/questions.ts); never raised unset.
  | 'people_in';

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
  /** Review fix 2 (brain/router.ts setupStill): when it was last offered again as "Still open: …" (at most once a day unless asked). */
  stillShownAt?: IsoTime;
  /** Review MR5a A7: set with askedAt when the question's clock is kept running while it waits quietly under a note or small talk (never re-shown then). */
  quietAt?: IsoTime;
  /** Fix round 5 (H4): when a don't-know ("dunno", "not sure") had it asked again once with a one-line help; the next one lets it go. */
  dontKnowAt?: IsoTime;
  answeredAt?: IsoTime;
  answer?: string;
  /**
   * Task 10.2, kind 'basket' only: the visit the question is about (brain/basketAsk.ts). `usual`: the usual items shown in a
   * "Same as usual (milk, bread, chicken)?" question. Absent on every other question.
   */
  basket?: { shop: string; shopKey: string; day: IsoDay; txnId: string; amountMinor: Pence; currency: CurrencyCode; usual?: string[] };
  /** Task 10.2, kind 'basket' only: what the person said they got, kept for task 10.4 to price. Never a figure Stash uses. */
  answerText?: string;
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
   * Run 10 live retest (A8): when "pause" (the text, never STOP) was handled. A photo with no words arriving within PAUSE_PHOTO_GRACE_MS of
   * it was sent before it (LoopMessage delivers typed words before a photo sent just ahead of them), so it is still read and answered once.
   * Cleared by RESUME and START.
   */
  pausedAt?: IsoTime;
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
  /**
   * HOME_COUNTRY_ENABLED=1 only (bank/markets.ts): the country they LIVE in, as they told us (ISO 3166-1 alpha-2, any country in
   * HOME_MARKETS), which may differ from `country` (where they bank). It decides where Stash searches for things to buy and, once
   * known, the time zone (bank/countries.ts timeZoneFor); never the bank provider, the currency or the price. Unset = assumed from the
   * bank (markets.ts homeCountryOf).
   */
  homeCountry?: string;
  /** When they told us where they live (a "yes" to the assumption, or a country they named). */
  homeCountryAt?: IsoTime;
  /**
   * HOME_COUNTRY_ENABLED=1 only: the zone they chose inside a country with several (an IANA name from that country's HOME_MARKETS
   * zones, e.g. 'America/Vancouver'), from "what time is it there?" or "my time zone is Pacific". Cleared when homeCountry changes.
   * Ignored unless it belongs to homeCountry (bank/markets.ts homeZoneOf).
   */
  homeTz?: string;
  /** When they chose homeTz. */
  homeTzAt?: IsoTime;
  /** HOME_COUNTRY_ENABLED=1: how many time questions had been sent before they moved to homeCountry (brain/homeTurn.ts timeAsks counts from it). */
  homeTzAskBase?: number;
  /** Free trial: ends 7 days after joining. */
  trialEndsAt?: IsoTime;
  /**
   * Owner, 5 Dec 2026: free days set BY HAND for this one person (scripts/set-trial.ts), counted from when they were set. While
   * present, linking a bank never moves trialEndsAt (brain/trial.ts startTrialAtLink) and the welcome and "how much is it" answers
   * name these days instead of TRIAL_DAYS. Absent for everyone else.
   */
  trialDays?: number;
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
  /**
   * Hardening D1 (SRV-1): the billing-portal link's own token (/billing/<token>). A new one each time a billing link is made, good for
   * BILLING_TOKEN_TTL_MS and used once (the page removes it before Stripe is asked). The pay token never opens the portal.
   */
  billingToken?: string;
  billingTokenAt?: IsoTime;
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
  /**
   * Run 9 task 22.1 (BANK_REQUIRED=1 only; never written with it unset): collection paused because the person is locked out after the
   * bank grace period (billing/bankPause.ts). `pausedAt`: the provider accepted the pause (or a founder pause with no end already held
   * it). `failedAt`: the last pause or resume try that failed; the next waits BANK_PAUSE_RETRY_MS. Cleared when the lock lifts.
   */
  bankPause?: { pausedAt?: IsoTime; failedAt?: IsoTime };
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
  /** 'payee' (owner, 21 Nov 2026): the payment-profile question right after the bank links, before the first look at their money. */
  step: 'country' | 'link' | 'reading' | 'payee' | 'goal' | 'goal_flow' | 'reminders' | 'done';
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
  /**
   * The accounts and cards whose transactions feed the budget. BALANCE_ENABLED=1 only (bank/balances.ts): `balance` is the account's
   * balance in minor units as the provider last gave it (a card's is what is owed, so negative; null = the bank did not say) and
   * `currency` its currency. Unset, neither is written.
   */
  accounts: { id: string; type: string; name: string; issuer?: string; balance?: Pence | null; currency?: string }[];
  /** The user's own account names (a move between them is not spending). */
  ownNames: string[];
  /** Open item C1 (ACCOUNT_MASK_ENABLED=1, Plaid only): the last digits of each linked account, never a full number. */
  ownMasks?: string[];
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
  /**
   * Task 11.2 (written only with SPLIT_ENABLED=1, bank/state.ts payeeOfferFrom): the person's own current account as the provider
   * gave it, for the one offer "Use your Monzo account ending 4821 for people to pay you back?". `label` and `last4` are all the
   * offer shows; the full sort code and account number (or bank and NUBAN) are kept only SEALED by the bank vault (user-bound, like
   * the credential), opened only after their yes, then moved into UserState.payee. Removed on a no, once used, and by "forget my bank
   * details". Never in a prompt or a log. NOT VERIFIED against the real providers (TrueLayer account_number, Mono account_number).
   */
  payeeOffer?: { kind: 'gb_bank' | 'ng_bank'; label: string; last4: string; sealed: string };
  /**
   * Run 8 task 18.1 (written only with BANK_REQUIRED=1, brain/bankRequired.ts noteBroken): the local day of the first failed read that
   * was the person's consent (status 'needs_relink'), which starts the grace period. A provider or bank outage never sets it (bank/sync.ts
   * leaves the status 'ok' for those). Gone with the old record when they link again (bank/state.ts makes a fresh one).
   */
  graceFrom?: IsoDay;
  /** Run 8 task 18.1 (BANK_REQUIRED=1 only): when the provider said the consent will end (bank/types.ts LinkedBank.consentExpiresAt). */
  consentExpiresAt?: IsoTime;
  /** Run 8 task 18.1 (BANK_REQUIRED=1 only): when Stash asked them to approve again before consentExpiresAt. Asked once per consent. */
  reapproveAskedAt?: IsoTime;
  /** Run 9 task 21.1 (written only with MULTI_BANK_ENABLED=1, bank/banks.ts): a short random id for this bank record (Txn.bankId points at it). */
  id?: string;
  /** Run 9 task 21.1 (MULTI_BANK_ENABLED=1 only): the bank's name as the provider gave it ('Monzo'), for "my banks" and "remove Monzo". */
  institution?: string;
  /** Run 9 task 21.1 (MULTI_BANK_ENABLED=1 only): when this connection was made. Run 9 task 21.2: also with CONSENT_WARN_ENABLED=1. */
  linkedAt?: IsoTime;
  /**
   * Run 9 task 21.2 (CONSENT_WARN_ENABLED=1 only, bank/consent.ts): consentExpiresAt is an estimate (linkedAt + CONSENT_DAYS), not the
   * provider's own date, so the re-approval ask says "around" the day. Gone once the provider gives a real date.
   */
  consentEstimated?: true;
  /**
   * Run 9 task 21.3 (STOP_BANK_ENABLED=1 only, bank/stopped.ts): the person was stopped for STOPPED_DISCONNECT_DAYS, so this bank was
   * revoked at the provider and its credential dropped (status 'needs_relink', no token until START asks them to link again).
   */
  stoppedDisconnectedAt?: IsoTime;
  /** BALANCE_ENABLED=1 only (bank/balances.ts): when the balances in `accounts` were read (at the link, then each sync that gave them). */
  balanceAt?: IsoTime;
}

/** A real messaging app Stash can text on. The simulator is always on beside it. */
export type Channel = 'whatsapp' | 'imessage';

export type OutboundKind = 'welcome' | 'question' | 'answer_ack' | 'daily_reminder'
  | 'over_alert' | 'eod_rebalance' | 'weekly_review' | 'goal_confirm' | 'goal_update'
  | 'bill_heads_up' | 'income_landed' | 'reply' | 'system'
  | 'intro' | 'link' | 'bank_linked' | 'digest' | 'budget' | 'subscriptions' | 'sub_reminder' | 'trial'
  | 'billing'              // a payment that did not go through, a subscription that ended, the answer to CANCEL / BILLING (task 5.2)
  | 'event_eve'            // 18:00 the day before a plan they told Stash about (brain/memory.ts)
  | 'optout'               // the answer to STOP, START, HELP-while-stopped and DELETE: the only kind a stopped number is ever sent (brain/stop.ts)
  // Run 7 (task 9.1): declared only, nothing sends them yet. Each is window only (transport/templates.ts KIND_RULES).
  | 'basket_ask'           // the repeat-shop basket question riding a message (task 10.2)
  | 'split_nudge'          // "Has Jay paid the £20 for dinner?" riding a message (task 11.4)
  | 'plan_suggest'         // a category-plan suggestion as the Sunday review's one prompt (task 12.3)
  // Run 8 task 17.1 (URGENT_NOTES_ENABLED=1, owner question 147): their own message, at once (brain/urgent.ts).
  | 'split_paid'           // "Max paid £30 for dinner."
  | 'split_check'          // "£30 came in from A SMITH. Is this from Max? I'll mark it paid."
  | 'owe_reminder'         // "I owe Jay £20": the reminder (task 17.3)
  // Run 9 task 23.1 (LARGE_PAYMENT_ENABLED=1 only, nothing sends it with the switch unset): the big payment note (brain/largePaymentTurn.ts).
  | 'large_payment'        // "£240 went to Currys today. That leaves you £31 for today."
  // NOTIFY_PREFS_ENABLED=1 only (nothing sends it with the switch unset): a payment in, for someone who asked to be told (brain/moneyInNote.ts).
  | 'money_in'             // "£50 came in from Junaid Dikko."
  // NOTICING_ENABLED=1 only (nothing sends it with the switch unset): a habit Stash noticed in their payments (brain/noticingTurn.ts).
  | 'noticed';             // "Something I've noticed: you eat out about every 2 weeks, around £35 a time."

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
    status?: 'held' | 'sending' | 'queued' | 'unverified' | 'dropped' | 'stopped' | 'no_window' | 'no_template' | 'template_cap' | 'refused' | 'duplicate';
    /** WhatsApp outside the 24-hour window: the approved template this went (or would have gone) as, and its language. */
    template?: { name: string; lang: TemplateLang };
    /** iMessage only: it went as an inline reply to the person's text with this provider id (LoopMessage reply_to_id; transport/replyTo.ts). */
    replyToId?: string;
  };
  /**
   * Transport (duplicate replies): how many messages the person had sent when this one was recorded (threadLength inbox). The sender's
   * last check compares it: the same words again with nothing from the person in between is not sent twice (transport/index.ts).
   */
  inMark?: number;
  /**
   * Transport (inline replies, rule step): the open item this message asked about, as the router names it in state.lastAsk ('q:<id>',
   * 'flow:<type>'), and that flow's own `at` (a newer flow of the same type is a different question). Set once the turn ends.
   */
  asks?: { key: string; flowAt?: IsoTime };
  /** Transport: the person's tapbacks on this message (LoopMessage message_reaction), newest last, at most a few. Never read as an answer. */
  reactions?: { reaction: string; at: IsoTime }[];
}

/**
 * Transport: the earlier message an inbound text is an inline reply to ("reply" on a message in iMessage, a quoted reply on WhatsApp).
 * `id` is the stored message's own id when it was found; `providerId` the provider's id it came with. `inferred`: LoopMessage only names
 * the first message of a reply thread, and this one was taken to be Stash's latest message in that thread (never used by a rule).
 */
export interface MessageRef {
  from: 'stash' | 'user';
  id?: string;
  providerId?: string;
  at?: IsoTime;
  inferred?: true;
}

export interface InboundMessage {
  id: string; userId: string; text: string; at: IsoTime; channel: Channel | 'simulator';
  /**
   * Security review, 5 Dec 2026 (SECOND_APP_NOTICE_ENABLED=1 only; unset, never written): this was the number's FIRST text on this app,
   * and it had already texted on the other one, named here (transport/outbox.ts recordInbound; read by brain/secondApp.ts).
   */
  secondApp?: Channel;
  /**
   * Run 7 (task 9.1, filled by task 9.4 behind MEDIA_ENABLED): the pictures that came with the message, as the provider gave them.
   * Where they are, never the bytes: image bytes are never written to the store, the outbox or a log (BUILD-LOOP-RESUME-4 privacy lines).
   */
  media?: InboundMedia[];
  /** Transport: the provider's id for this text (LoopMessage message_id, Twilio MessageSid). Absent for the simulator. */
  providerId?: string;
  /** Transport: the earlier message this text is an inline reply to, when the provider said so and it was found. */
  replyTo?: MessageRef;
  /**
   * Transport (LoopMessage only): the reply thread this text was sent in, as the provider named it: `root` its first message's id
   * (`thread.initial_message_id`), `id` the thread's own id when given. Kept so a later text in the same thread knows it is not the first
   * to join it (transport/replyTo.ts resolveReplyTo: a thread's root names the message tapped only while nothing else has joined it).
   */
  thread?: { root: string; id?: string };
}

/** One picture (or other file) attached to an inbound message: the provider's URL and the content type it declared. */
export interface InboundMedia { url: string; contentType: string }

export type Intent =
  | { type: 'answer'; questionId?: string; optionKey?: string; freeText?: string }
  | { type: 'spend_today' } | { type: 'week_status' } | { type: 'upcoming_bills' }
  | { type: 'log_spend'; amount: Pence; label?: string; category?: Category; /** The day it was spent, when the person named one ("yesterday"); today when absent. Set by the rules only, never by a model. */ day?: IsoDay }
  | { type: 'set_goal'; name?: string; target?: Pence; targetDate?: IsoDay }
  | { type: 'confirm' } | { type: 'decline' }
  | { type: 'goals_list' } | { type: 'goal_add_money'; goalName?: string; amount: Pence }
  | { type: 'daily_on' } | { type: 'daily_off' } | { type: 'pause' } | { type: 'resume' }
  | { type: 'explain' } | { type: 'help' } | { type: 'smalltalk' } | { type: 'unknown' }
  /** Quality push (17 Nov 2026), from the classifier only: how they want replies, for wording the rules (brain/replyStyle.ts) do not read. */
  | { type: 'style_pref'; detail?: ReplyDetail; emoji?: boolean; callMe?: string; pence?: boolean; bullets?: boolean; tone?: 'casual' | 'blunt' | 'formal' | 'gentle'; simple?: boolean }
  // Run 7 (task 9.1): declared only. Neither the rules (brain/rules.ts) nor a model (brain/intents.ts IntentSchema) produce these yet;
  // the router treats one exactly as 'unknown' until the task that owns it wires it in. Every amount and day here is read by the rules
  // from the person's own words, never by a model (rule 9: no model produces a figure).
  | IntentRun7;

/** The intents run 7 adds (task 9.1). Each names the task that will produce it. */
export type IntentRun7 =
  /** 10.1: "find me running shoes under £60". `query` is the item words only; `maxMinor` only a cap the person typed. */
  | { type: 'find'; query?: string; maxMinor?: Pence }
  /** 10.4: a typed basket list ("milk, bread, 2 pizzas"), answering a basket question or on its own. */
  | { type: 'basket_items'; text?: string }
  /** 11.1: "split £60 dinner with Jay and Priya". `names` are first names as typed; the person is always one of the shares. */
  | { type: 'split_new'; totalMinor?: Pence; names?: string[]; label?: string }
  /** 11.1: "who owes me". */
  | { type: 'split_list' }
  /** 11.1: "Jay paid me" / "Jay paid 10" (a part payment). */
  | { type: 'split_paid'; name?: string; amountMinor?: Pence }
  /** 11.1: "cancel the dinner split". */
  | { type: 'split_cancel'; label?: string }
  /** 12.2: "build my budget from my spending". */
  | { type: 'plan_build' }
  /** 12.2: "how's food", "what's left for going out". */
  | { type: 'category_status'; category?: Category }
  /** 12.3: "any suggestions". */
  | { type: 'suggestions' }
  /** 13.2: "I've got £120 until the 15th". An answer only: it never replaces the week. */
  | { type: 'runway'; amountMinor?: Pence; until?: IsoDay };

export interface IntentResult {
  intent: Intent; confidence: number; source: 'rules' | 'llm';
  /**
   * Owner phone test, 17 Nov 2026 (brain/commands.ts): the classifier's "they meant this", a sentence from Stash's own catalogue
   * ("show my accounts", "cancel my Italy holiday goal"), set only with intent 'unknown'. The router checks it against the catalogue and
   * runs it through the rules once; it is never acted on by itself.
   */
  command?: string;
  /** Conversation push (17 Nov 2026, the question read only): no catalogue sentence answers it exactly; the guarded open answer does. */
  facts?: true;
  /** Conversation push (the question read only): not a question about their money; the text goes on as before. */
  other?: true;
}

export interface Clock { now(): Date; set(iso: IsoTime): void; advanceMinutes(n: number): void }
export interface Transport { send(msg: OutboundMessage, to: Profile): Promise<OutboundMessage['delivery']> }
export interface LlmClient {
  classify(text: string, ctx: ChatContext): Promise<IntentResult | null>;
  reply(text: string, ctx: ChatContext): Promise<string | null>; // free-form answers, guarded
  /** Categorises bank descriptions the rules and the library don't know. Null on any failure. */
  categorise?(items: CategoriseItem[]): Promise<CategoriseResult[] | null>;
  /**
   * Run 7 (declared in task 9.1, implemented in task 9.4): one JSON-out call with a system prompt and a user message. Returns the parsed
   * JSON (the caller validates it) or null on any failure. Never the source of a figure the engine uses.
   */
  structured?(system: string, user: string): Promise<unknown | null>;
  /**
   * Run 7 (declared in task 9.1, implemented in task 9.4): one JSON-out call over images (bytes as received, never stored). Called only when
   * MEDIA_ENABLED=1. Returns the parsed JSON (the caller validates it) or null on any failure.
   */
  vision?(images: VisionImage[], system: string): Promise<unknown | null>;
  /**
   * Guardrails (brain/modelQuota.ts, on the client the server hands out): would `calls` more model calls be let through now, for the
   * person whose text is being handled? Counts nothing. Read before something else is spent on work that needs the model (a search).
   * Absent (a bare provider client, a test fake): no limit is known, so the caller carries on.
   */
  room?(calls: number): boolean;
}

/** One image for LlmClient.vision: the bytes as received and their content type (image/jpeg, image/png or image/webp). In memory only. */
export interface VisionImage { bytes: Uint8Array; contentType: string }

export interface CategoriseItem { key: string; example: string; direction: 'in' | 'out'; country: CountryCode }
export type DescriptionKind = 'merchant' | 'person' | 'own_transfer' | 'fee' | 'cash' | 'other';
export interface CategoriseResult { key: string; category: Category; kind: DescriptionKind; confidence: number }

/** How long the person wants replies (brain/replyStyle.ts): short, normal (the default) or detailed. */
export type ReplyDetail = 'short' | 'normal' | 'detailed';

export interface ChatContext {
  profile: Profile;
  week: WeekPlan;
  day: DayState;
  goals: Goal[];
  pendingQuestion?: Question;
  allowedNumbers: string[]; // every formatted figure the reply may mention
  /** The conversation, oldest first (context.ts threadForModel: up to THREAD_TURNS.open turns within a character budget). `when` is when it
   *  was said, in words ('today 14:02', 'yesterday 18:10', 'Mon 10 Nov'); the guard reads its days as days the context gave. */
  recent: { from: 'user' | 'stash'; text: string; when?: string }[];
  /** How long a model reply may be (brain/replyStyle.ts REPLY_LIMITS; the person's own "keep it short" / "more detail"). Unset: normal. */
  replyDetail?: ReplyDetail;
  memory?: string[];        // what they told Stash ('University student', 'Night out on Fri'); words only, never figures, dates as words
  /** What each allowed figure IS, as the engine said it ('£14 over', '£230 left', '£18 spent'). The guard rejects a reply that gives a figure another meaning. */
  figureMeanings?: string[];
  /** The dates, days and times a reply may use, as words ('Fri', 'Sat 15 Nov'). The guard rejects any other date, day or time. */
  allowedDates?: string[];
  /** Transport: the person's message is an inline reply to this earlier message (masked and cut to a few hundred characters for a prompt). */
  replyingTo?: { from: 'user' | 'stash'; text: string };
  /** Terra round 7 (brain/generalAsk.ts): a general money question. The guard lets the reply explain a product, give a percentage, a
   *  length of time or a number they typed (`typed`); never a money figure the engine did not give. Never in a prompt. */
  general?: { typed: number[] };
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
  topCategory?: { category: Category; spent: Pence; usual: Pence; diff: Pence; /** Task 12.2: its weekly target, only when a saved category plan gives it one of its own. */ target?: Pence }; // diff = spent - usual
  next: WeekPlan;           // next week's plan
  billsNextWeek: { label: string; amount: Pence; due: IsoDay }[];
  goalProgress: { goalId: string; name: string; saved: Pence; target: Pence }[];
  leftoverOffer?: { amount: Pence; goalId: string; goalName: string }; // only when under budget and an active goal exists
  /**
   * GOAL_PLAN_ENABLED=1 only: what each goal got at this review, the first paid first (engine/goals.ts settleGoals). A week that went
   * over pays in less than was set aside (`got` < `due`). `pace` is the goal's pace from next Monday, for a goal with a date ahead.
   */
  goalPaid?: { goalId: string; name: string; due: Pence; got: Pence; saved: Pence; target: Pence; done: boolean; by?: IsoDay; pace?: 'on' | 'behind'; behindBy?: Pence }[];
  /** Review fix 3 (finding 2): money back this week for things bought before it (spent is net of it; no kind is). */
  moneyBack?: Pence;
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
  // Run 7 (task 9.1): placeholders for kinds nothing raises yet; the tasks that raise them (10.2, 11.4) may refine the meanings.
  // basket is answered mostly by free text (a list or a receipt photo); '1' is the "same as usual" yes once a usual basket is known.
  basket:          [{ key: '1', meaning: 'same_as_usual' }, { key: '2', meaning: 'something_else' }],
  // split_paid: FAIL-SAFE, a yes marks the share paid, anything unclear leaves it open (amount alone never marks a share paid).
  split_paid:      [{ key: '1', meaning: 'repayment' }, { key: '2', meaning: 'not_repayment' }],
  // people_in: FAIL-SAFE, only a yes plans the week on money from people; a no or anything unclear leaves it uncounted.
  people_in:       [{ key: '1', meaning: 'plan_with_it' }, { key: '2', meaning: 'not_regular' }],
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
export type FlowState = (
  | { type: 'goal'; awaiting: 'name' | 'target' | 'date' | 'confirm'; draft: { name?: string; target?: Pence; targetDate?: IsoDay | null;
    /** Terra round 5 (F3): the pace it was said as ("£25 a week"); `defaulted` when no date was said and it runs PACE_DEFAULT_MONTHS. */
    pace?: { each: Pence; unit: 'week' | 'month' | 'fortnight'; defaulted?: true } }; proposal?: GoalProposal; at?: IsoTime;
    /** Terra fix (20 Nov 2026): offered again once under another text already ("Still want the Bike goal?"): never again until answered. */
    reminded?: true }
  | { type: 'clarify'; originalText: string; options: Intent[]; attempts: number; at?: IsoTime;
    /** Hardening A4 (LLM-10): one option only the model read ("Log £50 on lunch? Reply yes or no."): yes runs it, no saves nothing. */
    confirm?: true;
    /**
     * Owner phone test, 17 Nov 2026: a choice that is a catalogue sentence (brain/commands.ts), by position; '' where the choice is
     * options[i] instead. Picked, it is run through the rules once like the classifier's rewrite (router.ts runCommand).
     */
    commands?: string[] }
  | { type: 'leftover'; amount: Pence; goalId: string; at?: IsoTime; /** Merge M4 (MR2b N3): the week offered from, and its left then. */ weekStart?: IsoDay; left?: Pence }
  /** Owner test, 16 Nov 2026: "undo" with something in between asked "Do you mean the £4 on coffee?"; a yes undoes that one change (UndoRecord.at). */
  | { type: 'undo_confirm'; recAt: IsoTime; at: IsoTime; /** Polish run: the flow that was open when "undo" asked; open again once the undo question is answered. */ held?: FlowState;
      /** Polish run (live rig): the words naming the change asked about; several changes can share one time on a clock that stands still. */ recSay?: string;
      /** Fix round 1: the id of the record asked about (UndoRecord.id): a yes removes exactly that one. */ recId?: string;
      /**
       * Finish build (19 Nov): no undo record is behind this question. "undo the £12 on lunch" found nothing in the undo list, so the
       * person's own log (a cash_ entry, no bank row) with that amount and words was found instead: a yes removes exactly that one.
       */
      ownTxnId?: string }
  | { type: 'free_text_answer'; questionId: string; attempts: number; at?: IsoTime; /** Hardening round 3: "How much a week should I plan on?" was asked. */ amount?: true;
    /** Open items (19 Nov): "How much did Jay pay?" was asked (a split_paid question), not the simpler second try. */ howMuch?: true }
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
      /** Terra round 4 (H7): the ask was set aside once for a message of its own and asked again after it; a second one lets it go. */
      held?: true;
      item: { kind: 'spend'; label?: string; category?: Category; /** the day the spend was on, when it was not today */ day?: IsoDay } | { kind: 'goal_add'; goalName: string } | { kind: 'amount'; from: Pence;
        /** Merge M3 (MR1b F3): "Do you mean the £12 on lunch? Reply yes to make it £15.": that spend, and the amount a yes sets. */ txnId?: string; to?: Pence } }
  // Run 7 (task 9.1): declared only, nothing starts these flows yet (the router drops one it finds, as it does any flow it does not handle).
  /**
   * 10.2 / 10.4: a basket question is open ("What did you get?", "Same as usual?", "Do you have a Clubcard?"). 'part_of' (task 10.2):
   * a typed spend came while a basket question was waiting and Stash asked "Is that part of the £15.20 at Tesco?"; `text` is what
   * they typed (yes: it is the basket's answer; no: it is logged as a spend as usual).
   */
  | { type: 'basket'; awaiting: 'items' | 'same_as_usual' | 'loyalty' | 'part_of'; shop: string; shopKey: string; questionId?: string; basketId?: string; txnId?: string; text?: string; at: IsoTime }
  /** 11.1: a split read back and waiting for a yes ("£20 each: you, Jay and Priya. Right?"). */
  | { type: 'split'; awaiting: 'confirm'; draft: SplitDraft; at: IsoTime }
  /** 11.2: asking how the person wants to be paid, or reading their details back masked for a yes. Never sent to a model. */
  | { type: 'payee'; awaiting: 'choice' | 'use_bank' | 'details' | 'confirm'; splitId?: string; draft?: PayeeDetails; at: IsoTime;
      /** Task 11.2: details that were refused in this flow so far (it closes after PAYEE_TRIES). */
      attempts?: number;
      /**
       * Owner, 21 Nov 2026 (the sign-up payment profile, brain/linking.ts): the person's sign-up name, offered as the name on the bank's
       * own account, so a yes saves it in one step. Their own name, shown only to them; the thread keeps the offer masked.
       */
      signupName?: string }
  /**
   * Owner question 1 (SEND_MONEY_ENABLED=1 only, brain/sendMoneyTurn.ts): "send £20 to Jay". 'details' waits for Jay's sort code,
   * account number and holder name; 'holder' for the name alone; 'confirm' for a bare YES to the read-back; 'pick' for which of two or
   * more saved accounts under the name ("Which Muhammad Usman? Reply with a number"). Everything it knows (the name, amount, reason, any
   * details and the accounts offered) is in `sealed` (bank/vault.ts), never plain. Never sent to a model.
   */
  | { type: 'send_money'; awaiting: 'details' | 'holder' | 'confirm' | 'pick'; sealed: string; attempts?: number; at: IsoTime;
      /** Money talk (1 Dec 2026): questions answered about this send while it stayed open ("what's my balance", "hang on"). */
      asides?: number }
  /** 12.2: a category plan read back, waiting for "Use this?". */
  | { type: 'plan_build'; proposal: CategoryPlan; at: IsoTime }
  /** 12.3: a suggestion offered as the review's one prompt, waiting for a yes or a no. */
  | { type: 'plan_suggest'; suggestion: PlanSuggestion; at: IsoTime }
  /** Run 8, question 175: "Want a budget built from your spending?" (asked once, after "how's food" with no plan saved). */
  | { type: 'plan_offer'; at: IsoTime }
  /** 10.3: a reconciled receipt with no matching payment: "Add this £15.20 to today's spending?". Nothing is logged without the yes. */
  | { type: 'receipt_log'; basketId: string; amountMinor: Pence; currency: CurrencyCode; day: IsoDay; label: string; at: IsoTime;
      /** 10.3 rework: set while asking "Is this the £15.20 taxi you told me about?" about this cash log (yes links it; no asks to add). */
      cashId?: string;
      /** Run 8 (question 132): set while asking "Add the £2.00 as tax?". Nothing of the receipt is kept before the yes. */
      tax?: ReceiptTaxHold }
  /** 13.1: payments read from a bank-app screenshot, waiting for "Add them?". `skipped` = rows left out as already logged. Money in is never a row. */
  | { type: 'screenshot'; rows: ScreenshotRow[]; skipped: number; currency: CurrencyCode; at: IsoTime }
  /** Run 8 task 17.3 (OWE_ENABLED=1): "When does Jay need it: today, this week, or no rush?" ('when'), then "Remind you then?" ('remind'). */
  | { type: 'owe'; awaiting: 'when' | 'remind'; oweId: string; at: IsoTime }) & FlowMark;

/** Fix round 4 (H-1): marks any open flow carries. */
/** brain/shelf.ts: one question set aside unanswered, kept so a reply to it later picks it back up. */
export interface ShelvedFlow {
  /** The tag its asking message carries (OutboundMessage.asks): 'flow:<type>' and the flow's own time when asked. */
  key: string;
  flowAt: IsoTime;
  /** The flow exactly as it was when set aside (send money: still sealed, never plain). */
  flow: FlowState;
  /** When it was set aside. */
  at: IsoTime;
  /** 'replaced': another flow took over in silence; 'let_go': a text of its own let it go (with its one line). */
  how: 'replaced' | 'let_go';
}

export interface FlowMark {
  /** "I didn't catch that." was said once for this flow: a second unclear text lets the flow go and is answered as itself. */
  notCaught?: true;
}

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
  /** Hardening C13: a goal cancelled from a text ("cancel my holiday goal"): undo puts it back exactly as it was. */
  | { kind: 'goal_cancel'; goal: Goal }
  /** An answer to a question: undo takes out the rules it added, puts back the ones it replaced (and no others), and the question is open again. */
  | { kind: 'answer'; question: Question; added: AnswerRule[]; displaced: AnswerRule[]; label: string }
  // Task 11.1 (SPLIT_ENABLED=1 only; nothing writes these with the flag unset).
  /**
   * A split saved by a yes: undo removes it, and the spend the same yes logged (`txn`, absent when the split used a payment already
   * there), and puts each contact it wrote back as it was (`before` null: there was none).
   */
  | { kind: 'split_new'; splitId: string; label: string; txn?: Txn; contacts: { key: string; before: KnowledgeItem | null }[];
      /** `state.splits` / `state.knowledge` were absent before this split (undo leaves them absent again, not empty). */
      noSplitsBefore?: true; noKnowledgeBefore?: true }
  /** "Jay paid me" / "Jay paid 10": undo puts that person back exactly as they were (`before`, an exact copy). */
  | { kind: 'split_paid'; splitId: string; label: string; before: SplitPerson }
  /** "cancel the dinner split": undo puts the whole split back exactly as it was (`before`, an exact copy). */
  | { kind: 'split_cancel'; splitId: string; label: string; before: SplitBill }
  /**
   * Task 12.2 (CATEGORY_PLAN_ENABLED=1 only): a plan by category saved by a yes. Undo puts `before` back (null: there was none, so the
   * plan is removed), and only while the plan is still exactly `saved` (a change since is not wiped by it).
   */
  | { kind: 'category_plan'; before: CategoryPlan | null; saved: CategoryPlan }
  /** Task 13.1 (SCREENSHOT_ENABLED=1 only): the spends one yes added from a bank-app screenshot; undo removes them all (brain/screenshotTurn.ts). */
  | { kind: 'screenshot_batch'; txns: Txn[]; totalMinor: Pence }
  /**
   * Finish build (19 Nov): one of the person's own logs removed by a yes to "Remove the £12 on lunch from Thu 19 Nov?" (it had no undo
   * record left): undo puts that exact spend back.
   */
  | { kind: 'spend_removed'; txn: Txn; shown?: string }
  /** Fix round 3 (item 10): two spends logged from one text ("spent £12 on lunch and £5 on coffee"); undo removes both. */
  | { kind: 'spends'; txns: Txn[]; shown: string[] }
  /**
   * Run 8 task 17.3 (OWE_ENABLED=1 only): "I owe Jay £20" saved, "paid Jay", a yes to "Mark it done?", or "cancel what I owe Jay". Undo
   * puts the record back exactly as it was (`before`, an exact copy) or, for a new one (`before` null), removes it.
   */
  | { kind: 'owe'; oweId: string; name: string; what: 'new' | 'paid' | 'cancel'; before: OweRecord | null; noOwesBefore?: true };

export interface UndoRecord {
  /** Fix round 1: the record's own id (absent on older saves): the undo question names exactly this one, whatever shares its time. */
  id?: string;
  at: IsoTime;
  change: UndoChange;
  /** Set once it has been undone: "undo" never goes past it to an older change unless the person asks for "the one before". */
  undone?: true;
  /** Fix round 5 (M1): logged in the same text as the next record ("£12 lunch and £5 coffee" with a bank £12 asked about): one change. */
  withNext?: true;
}

export interface UserFlags {
  sendToWhatsApp: boolean;        // control panel toggle; WhatsApp still needs the allow-list
  lastInboundAt?: IsoTime;        // for the 24h WhatsApp session window
  /** Hardening D3 (OPS-2): the inbound text the start-up recovery already answered with the fixed line (never twice for one text). */
  recoveredInboundId?: string;
  channel?: Channel;              // the app they text Stash on (last one used wins); undefined = WhatsApp
  /** Security review, 5 Dec 2026 (SECOND_APP_NOTICE_ENABLED=1 only): the second app the person was told about, and when (brain/secondApp.ts). Once per app. */
  secondAppNotice?: { app: Channel; at: IsoTime };
  sendToIMessage?: boolean;       // control panel toggle; iMessage still needs the allow-list
  /** Production readiness R7-1: an app's send switch the operator turned OFF by hand on the control panel; a text on that app never turns it back on. */
  sendSwitchOffByHand?: { whatsapp?: true; imessage?: true };
  lastIMessageAt?: IsoTime;       // their last iMessage to us; undefined = they haven't texted yet
  onboardingQuestionsAsked: number; // up to 3 sent during onboarding, one per answer
  overAlertDay?: IsoDay;          // day an over_alert was sent (once per day)
  overWeekAlertWeek?: IsoDay;     // weekStart for which the over-the-week alert was sent
  heldOverAlert?: boolean;        // over_alert raised in quiet hours, merged into the 08:00 message
  /** The held over-alert's own figures, kept from its first try until it is told (task 8.1: one that cannot go is not dropped). */
  heldOverInfo?: { day: IsoDay; spent: Pence; allowance: Pence; overWeek: boolean; weekStart: IsoDay };
  lastProactiveDay?: IsoDay;      // day a proactive message (not over_alert) was sent (a send refused or not attempted does not set it)
  lastTemplateDay?: IsoDay;       // local day a WhatsApp template went outside the 24-hour window (at most one a day: transport/templates.ts)
  /** Owner, 3 Dec 2026: templates outside the one-a-day limit (transport/templates.ts OUTSIDE_DAILY_LIMIT) sent on `day`, for their own ceiling. */
  uncountedTemplates?: { day: IsoDay; count: number };
  /** Owner, 3 Dec 2026: when the "I have a quick question" template went (brain/tapTurn.ts answers its "Ask me" tap for a few days). */
  questionNudgeAt?: IsoTime;
  /** Run 9 task 23.2 (AFFILIATE_ENABLED=1): the person's local day the affiliate disclosure line went (once a day: brain/findTurn.ts). */
  affiliateNoteDay?: IsoDay;
  lastQueuedQuestionDay?: IsoDay; // day a queued question piggybacked
  /** Run 8 task 17.1 (URGENT_NOTES_ENABLED=1): the local day and how many urgent split notes went that day (brain/urgent.ts, at most 3). */
  urgentDay?: IsoDay;
  urgentCount?: number;
  /** An urgent note the sender certainly did not send: the next try waits until this time (brain/urgent.ts URGENT_RETRY_MS). */
  urgentWaitUntil?: IsoTime;
  eodSentDay?: IsoDay;
  reminderSentDay?: IsoDay;
  /** SAFE_TO_SPEND_ENABLED=1: what today's spending stood at when the over-the-day note went (the 20:30 message is not sent on top of it unless more was spent). */
  overAlertSpent?: Pence;
  /** STYLE_MATCH_ENABLED: they asked for the normal tone, so replies no longer follow how they text (brain/styleMatch.ts). */
  styleMatchOff?: true;
  /** SAFE_TO_SPEND_ENABLED=1: the week (its Monday) whose 09:00 week message has gone (scheduler.ts weekStart). */
  weekStartSentWeek?: IsoDay;
  /** SAFE_TO_SPEND_ENABLED=1: how many Monday week messages have gone; the first few carry the "tell me early" line. */
  weekStartsTold?: number;
  /**
   * Task 8.5: the local day a morning reminder with nothing important in it went and was the day's one message. While it is today, one
   * message carrying a promised part may still go as the day's second (scheduler.ts promisedAfterPlainReminder); sending it clears this.
   */
  plainReminderDay?: IsoDay;
  reviewSentWeek?: IsoDay;        // weekStart of the reviewed week
  headsUpSent: string[];          // `${obligationId}:${due}`
  streak: number;                 // weeks in a row under budget
  pausedNoticeSent?: boolean;     // "I'm paused" sent once while paused
  /** Production readiness (R7-15): the person had paused before STOP (their pausedAt); START gives the pause back (brain/stop.ts). */
  pausedBeforeStop?: IsoTime;
  /** Hardening C10 (UX-14): when the "I'm paused" line last went (it goes again after a day). */
  pausedNoticeAt?: IsoTime;
  /** "Delete my data" was asked and Stash is waiting for DELETE; when it was asked (brain/stop.ts DELETE_CONFIRM_WINDOW_MS). */
  deleteAskedAt?: IsoTime;
  /** Hardening C7 (UX-15): when the last "delete my data" ask was made, kept after it ends so a late bare DELETE is told it timed out (cleared by a no, or after that line). */
  deleteLastAskedAt?: IsoTime;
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
    day: IsoDay; review: WeekReview; flow?: { amount: Pence; goalId: string; weekStart?: IsoDay; left?: Pence };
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
  /**
   * Hardening D10 (OPS-5): how many of the oldest messages have been dropped from each list (transport/outbox.ts THREAD_KEEP). The
   * conversation's length is this plus the list's length, so a mark made before a trim (undo, the typing bubble) still compares right.
   */
  threadTrimmed?: { inbox: number; outbox: number };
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
  /**
   * Rehearsal fix 2 (19 Nov): how long the conversation was at the end of the last turn in which an undo ACTED (a change was put back).
   * A plain "undo" while the conversation is exactly that long again (plus the message being read) goes one further back, as "undo the
   * one before" does (router.ts undoLast). Absent on older saves: a second "undo" then says it is already undone.
   */
  undoneTurn?: { inbox: number; outbox: number };
  /**
   * Polish run (17 Nov 2026): what the person's own data looked like (brain/lastThing.ts changeMark) at the end of that turn. A bare "undo"
   * within UNDO_DIRECT_MS acts directly while it is still the same: only read-only messages came in between. Absent on older saves.
   */
  undoChange?: string;
  /**
   * Fix round 1 (review finding 2): every text from the person since that turn was a read-only question or small talk (router.ts
   * READ_ONLY: the show and status answers and the code-built answers), and every reply to them changed nothing. Anything else clears it.
   * A bare "undo" acts at once only while it is set (with the change under UNDO_DIRECT_MS old and nothing open). Absent on older saves.
   */
  undoQuiet?: true;
  /**
   * Fix round 2 (N3): when the open flow last asked its question: its type and own time, and how many messages Stash had sent by the end
   * of that turn (the thread's outbox length, trimmed ones counted). Any message Stash sends after it (a reminder, a nudge, an urgent
   * note, a reply to another text) means a bare answer is no longer an answer to it (router.ts otherSentSinceAsked). Absent on older saves
   * and for a flow set outside a turn (the scheduler's leftover offer): the flow's own time is used then.
   */
  flowAsk?: { type: FlowState['type']; flowAt?: IsoTime; out: number };
  /**
   * Owner test, 21 Nov 2026 (brain/shelf.ts): questions set aside by a text of their own (a transfer typed while "Put it on your split
   * pages?" waited), kept SHELF_KEEP_MS so an inline reply to that question, or "where were we", picks it back up. Newest last.
   */
  shelf?: ShelvedFlow[];
  /** Fix round 2: the outbox length at the end of the person's last turn: anything above it was sent by Stash on its own since. */
  turnOut?: number;
  /**
   * Fix round 2 (N1): a menu or yes/no question let go when Stash asked something newer over it (router.ts routeParked), and the outbox
   * length then. A bare number or yes that the newer question does not take gets one line saying that menu closed. Read once.
   */
  menuClosed?: { at: IsoTime; out: number; /** a numbered "did you mean" menu (else a yes/no question) */ menu: boolean };
  /** Fix round 2: the newest change the person made was a note or a reply-style change (which undo does not cover), or an undoable one. */
  newestChange?: 'note' | 'style' | 'undoable';
  /**
   * Hardening round 4 (item 1): what Stash's most recent question in a reply was for: the open item it (re)asked (`q:<id>` a set-up
   * question, `flow:<type>` a flow), or 'other' (anything else that asked something: "How much did Bill pay you?"). A bare yes, no or
   * number answers an open item only when its question is that most recent one (brain/router.ts route). Absent on older saves.
   */
  lastAsk?: {
    by: string;
    /** The thread's length after that turn, and the set-up questions then asked: anything sent or asked since (the scheduler) voids it. */
    mark: { inbox: number; outbox: number };
    asked: string[];
  };
  /**
   * Transport (duplicate texts, server/dedupe.ts): the last text that came in from the person, as a fingerprint (a hash of its normalised
   * words, attachments, inline-reply target and app; never the words), when it came in, its claim token, Stash's last outbox message id
   * then (`mark`), and `kept` once its turn kept its changes without telling them to try again. Kept on the record so a restart still knows it; a failed turn's rollback keeps it (router
   * BACKGROUND_KEYS).
   */
  textSeen?: { fp: string; at: IsoTime; token: string; mark?: string; kept?: true };
  /** What Stash noticed in their texts: plans with a day, lasting facts (brain/memory.ts). Absent on older saves. */
  memories?: MemoryItem[];
  /** How they asked Stash to reply ("more detail", "no emojis", "call me Sam"): brain/replyStyle.ts. Absent = every default. */
  replyStyle?: ReplyStyle;
  /** Present once a real bank is linked: the encrypted credential and the sync state (bank/sync.ts). Absent for demo personas. */
  bank?: BankSync;
  /**
   * Run 9 task 21.1 (MULTI_BANK_ENABLED=1 only; never written with it unset): the banks linked after the first one (state.bank stays the
   * first). bank/banks.ts banksOf returns them all; at most MAX_BANKS in all.
   */
  moreBanks?: BankSync[];
  /** Run 9 task 21.1 (MULTI_BANK_ENABLED=1 only): the "add a bank" link page (/link/<token>), valid for LINK_TTL_MS and used once. */
  addBank?: { token: string; at: IsoTime; meta?: Record<string, string>; provider?: BankProviderId };
  /** Run 9 task 21.1 (MULTI_BANK_ENABLED=1 only): "remove Monzo" asked "Reply REMOVE": which record, and when (BANK_REMOVE_CONFIRM_MS). */
  bankRemoveAsk?: { id: string; at: IsoTime };
  /**
   * Run 9 task 21.1 (MULTI_BANK_ENABLED=1 only): banks the person removed, so linking the same bank again later lands its history once
   * (its stored payments are matched, never counted twice). No credential, no account names: the provider, the bank's name, account ids.
   */
  removedBanks?: { id: string; provider: BankProviderId; institution?: string; accountIds: string[] }[];
  /** Run 9 task 21.1 (MULTI_BANK_ENABLED=1 only): the last bank was removed (no bank until they link one; with BANK_REQUIRED=1 Stash waits for one). */
  bankRemovedAt?: IsoTime;
  // Run 7 (task 9.1): declared only. Each is absent on every save until the task that owns it writes it; delete removes them all.
  /** Task 9.3: loyalty cards, usual shops and baskets, contacts, "stop asking about", household. */
  knowledge?: KnowledgeItem[];
  /** Task 9.3: the ask-once ledger. Every new question in run 7 goes through it. */
  asked?: AskedEntry[];
  /** Task 10.3 / 10.4: reconciled receipts and typed lists, newest last (MAX_BASKETS_KEPT). Searched prices live only here (rule B). */
  baskets?: Basket[];
  /** Task 11.1: bills the person split. */
  splits?: SplitBill[];
  /** Task 11.2: how the person wants to be paid. Never sent to a model, never logged. */
  payee?: PayeeDetails;
  /** Owner, 15 Nov 2026: pay links kept beside bank details (one per app: Monzo, PayPal…), so a split page shows the bank details to copy
   *  AND a button for each app. Confirmed ones only. `payee` stays the main one (bank details when both were given). */
  payLinks?: Extract<PayeeDetails, { kind: 'link' }>[];
  /** Task 12.2: the per-category plan the person said yes to. */
  categoryPlan?: CategoryPlan;
  /** Task 9.5: today's search and price-lookup counts (quota.ts). */
  searchUse?: SearchUse;
  /** The UTC day the "quick answers only" line (copy/turn.ts MODEL_CAP) was said, once a model limit in brain/modelQuota.ts was reached. */
  modelCapNoticed?: IsoDay;
  /** Run 8 task 17.3 (OWE_ENABLED=1 only): money the person says they owe someone ("I owe Jay £20"). Absent until the first one. */
  owes?: OweRecord[];
  /** Owner request, 19 Nov 2026 (REQUESTS_ENABLED=1 only): "request £20": a link anyone can be sent to pay the person (request/token.ts). */
  requests?: PayRequest[];
  /** Owner request, 19 Nov 2026 (REQUESTS_ENABLED=1 only): the person's pay profile page and its QR code (/p/<token>). Made on first ask. */
  payProfile?: PayProfile;
}

// ===========================================================================
// Run 7 contracts (task 9.1). Declared only: nothing in the service reads or writes them until the task named on each.
// Money is integer minor units (pence / kobo) with its currency beside it; days are 'YYYY-MM-DD' in the person's own zone.
// ===========================================================================

/** The loyalty schemes Stash knows (task 9.3). */
export type LoyaltyScheme = 'clubcard' | 'nectar' | 'more' | 'lidl_plus' | 'asda_rewards';

export type KnowledgeKind = 'loyalty' | 'usual_shop' | 'usual_basket' | 'contact' | 'no_ask' | 'household' | 'payer_alias';

/**
 * One thing Stash knows about the person (task 9.3), from rules only. Examples by kind:
 * loyalty: key 'clubcard', value 'has' | 'has_not'; usual_shop: key shop key, value the shop's name; usual_basket: key shop key, value the
 * items comma separated; contact: key a first name lower-cased, value the id of the last split with them; no_ask: key a shop key or topic,
 * value ''; household: key 'household', value 'just_me' | 'two' | 'family' and the like. Nothing about health, religion, diet or relationships.
 */
export interface KnowledgeItem {
  id: string;
  kind: KnowledgeKind;
  key: string;
  value: string;
  source: 'said' | 'answer' | 'receipt' | 'bank';
  at: IsoTime;
  /** As MemoryItem: 'forgotten' after "forget my Clubcard"; a forgotten item is never shown or used. */
  status: 'active' | 'forgotten';
  /** payer_alias only (run 8 task 17.1): the key of the question whose yes saved it, so only an undo of that answer forgets it. */
  from?: string;
}

/** One entry in the ask-once ledger (task 9.3): a question key ('basket:tesco', 'loyalty:clubcard', 'find:air fryer') and how it went. */
export interface AskedEntry {
  key: string;
  at: IsoTime;
  /** Absent while the question is still waiting. Answered or declined: never asked again. Ignored IGNORES_TO_STOP times: stops. */
  outcome?: 'answered' | 'declined' | 'ignored';
  /**
   * Polish run, fix round 1: "Reply yes to forget all of it." was kept open across ONE question about what Stash remembers (router.ts
   * forgetAllReply): the conversation's length when that question came in. It stays open only while nothing else came in and every
   * message Stash sent since is a plain reply that asks nothing.
   */
  keptMark?: { inbox: number; outbox: number };
}

/** Where a shown price came from (rule A). Only 'receipt' and 'typed' may enter the shared price book; 'search' stays with the person. */
export type PriceSource = 'receipt' | 'typed' | 'book' | 'search';

/** One price Stash can show for one item at one shop (rule A: evidence, never a plan figure). */
export interface PriceEvidence {
  /** The regular price, for one unit, in minor units of `currency`. */
  amountMinor: Pence;
  currency: CurrencyCode;
  /** The loyalty price ("£2.00 Clubcard Price"), apart from the regular one. Absent when none was shown. */
  loyaltyMinor?: Pence;
  loyaltyScheme?: LoyaltyScheme;
  source: PriceSource;
  /** The day the price was seen (the receipt's day, the day it was typed, the page's date). */
  seenDay: IsoDay;
  /** The shop's name as shown ('Tesco'). */
  shop: string;
  /** Search only: the page it was read from. */
  url?: string;
  /** Book only: older than PRICE_FRESH_DAYS, shown only as "last seen". */
  stale?: true;
}

/**
 * Run 8 (question 132): a receipt whose lines fall short of its total by a tax-shaped gap, held in the flow while "Add the £2.00 as tax?"
 * waits. The person's own state only. `basket` has no tax yet; `lines` are the product lines as receipts/receipt.ts productLines made
 * them (for the price book on a yes); `scheme` is the loyalty scheme the receipt named for its shop, or null.
 */
export interface ReceiptTaxHold {
  gapMinor: Pence;
  itemsMinor: Pence;
  basket: Basket;
  lines: { label: string; itemKey: string; qty: number; lineMinor: Pence; loyaltySavingMinor: Pence; unitMinor: Pence | null; loyaltyUnitMinor: Pence | null }[];
  scheme: LoyaltyScheme | null;
  /** The shop as the receipt's replies name it ('Tesco Express', the receipt's own tidied name), or null. */
  shop: string | null;
}

/** One line of a basket: an item the person bought. */
export interface BasketItem {
  /** As the receipt or the person wrote it, tidied ('Semi skimmed milk 1.13L'). */
  name: string;
  /** The price-book key (task 9.2: lower-cased words with the size kept). Absent until worked out. */
  itemKey?: string;
  quantity: number;
  /** What this line cost in total (the receipt's line, or a price the person typed), in minor units of the basket's currency. */
  lineMinor?: Pence;
  /** The receipt's loyalty saving on this line, as a positive amount. */
  loyaltySavingMinor?: Pence;
  /** The price shown for it when it was not on a receipt (task 10.4). Absent = unknown, never estimated. */
  evidence?: PriceEvidence;
}

/** One shop's basket (task 10.3 / 10.4): a reconciled receipt or a typed list. Kept in the person's own state only. */
export interface Basket {
  id: string;
  shop: string;
  shopKey: string;
  day: IsoDay;
  currency: CurrencyCode;
  source: 'receipt' | 'typed';
  /** The receipt's printed total, when there is a receipt. The bank's amount stays the truth for what was spent. */
  totalMinor?: Pence;
  items: BasketItem[];
  /** Run 8 (question 132): the receipt's one tax line, which the person said yes to. Never an item, never in the price book. */
  taxMinor?: Pence;
  /** The bank payment or cash log it belongs to, once linked. */
  txnId?: string;
  /** The basket question it answered. */
  questionId?: string;
  /** Open item A5: when the person said no to splitting this receipt; "split this" just after means another bill (DECLINED_SKIP_MS). */
  splitDeclinedAt?: IsoTime;
  at: IsoTime;
}

export type SplitStatus = 'open' | 'claimed' | 'paid' | 'cancelled';

/** One person who owes a share of a split (task 11.1). First name only, as typed. */
export interface SplitPerson {
  name: string;
  owedMinor: Pence;
  /** Part payments seen so far ("Jay paid 10"). */
  paidMinor?: Pence;
  status: SplitStatus;
  /** Their payment reference ('STASH-XXXX'), unique within the person's splits. */
  ref: string;
  claimedAt?: IsoTime;
  paidAt?: IsoTime;
  /** The credit that paid it, when matched from the bank (task 11.4). */
  paidTxnId?: string;
  /** How many "Has Jay paid?" nudges have gone (at most 3) and when the last went. */
  nudges?: number;
  lastNudgeAt?: IsoTime;
}

/**
 * Run 8 task 17.3 (OWE_ENABLED=1): money the person owes someone. A NOTE only (rule C: Stash never pays anyone or holds money): it is
 * never a spend and never logged as one. The payment counts as money out once, when the bank shows it (the engine reads the bank
 * payment like any other); closing a record never logs anything. The name is the first name as typed (a surname is never kept).
 */
export interface OweRecord {
  id: string;
  name: string;
  amountMinor: Pence;
  /** Paid so far ("paid Jay 10"): the record closes when it reaches amountMinor. The sum of `payments`. */
  paidMinor?: Pence;
  /**
   * Review round 1 (finding 1): each payment recorded, by text ("I paid Jay £10") or by a yes to a bank payment. A text part is linked to
   * the bank payment it was once that shows (engine/owe.ts textPartLinks), so the same money is never asked about or counted twice.
   */
  payments?: { minor: Pence; day: IsoDay; at: IsoTime; via: 'text' | 'bank'; txnId?: string }[];
  currency: CurrencyCode;
  label?: string;
  createdDay: IsoDay;
  createdAt: IsoTime;
  status: 'open' | 'paid' | 'cancelled';
  closedAt?: IsoTime;
  /** The answer to "When does Jay need it?". */
  need?: 'today' | 'week' | 'no_rush' | 'day';
  /** The day Stash said is best (engine/owe.ts bestPayDay). */
  payOn?: IsoDay;
  /** A reminder goes on this day (one, brain/urgent.ts); set by a yes to "Remind you then?". */
  remindOn?: IsoDay;
  remindedAt?: IsoTime;
  /** A bank payment out that looks like this one: "Looks like you paid Jay £20. Mark it done?" (asked once; never done without a yes). */
  check?: { txnId: string; amountMinor: Pence; askedAt?: IsoTime; msgId?: string };
  /** Bank payments the person said were NOT this one (never asked about again). */
  notTxnIds?: string[];
  /** The bank payment a yes said was this one. */
  paidTxnId?: string;
}

/** One bill the person split (task 11.1). The person's own share is their spending; the bank payment stays counted until money comes back. */
export interface SplitBill {
  id: string;
  /** What it was for, as typed ('dinner'). */
  label: string;
  currency: CurrencyCode;
  totalMinor: Pence;
  /** The person's own share (it keeps the odd penny). */
  ownShareMinor: Pence;
  people: SplitPerson[];
  /** The request page token (/s/<token>, task 11.3): 128-bit, unguessable. */
  token: string;
  tokenAt: IsoTime;
  createdDay: IsoDay;
  createdAt: IsoTime;
  /** The spend it belongs to, when known (a logged spend or a bank payment). */
  spendTxnId?: string;
  cancelledAt?: IsoTime;
}

/**
 * Owner request, 19 Nov 2026 (REQUESTS_ENABLED=1): money the person asked for with a link ("request £20 from Jay for tickets"). The page
 * (/r/<token>) shows the person's confirmed payback details (split/payback.ts currentPayback, read live), the amount and the reference.
 * Rule C: Stash never moves or holds money; "I've paid" on the page is only what the payer says.
 */
export interface PayRequest {
  id: string;
  amountMinor: Pence;
  currency: CurrencyCode;
  /** What it is for, as typed ('tickets'). */
  label?: string;
  /** Who it is from, first name as typed ('Jay'), when said. The link can still be forwarded to anyone. */
  fromName?: string;
  /** 'STASH-XXXX', unique within the person's splits and requests. */
  ref: string;
  /** 128-bit page token (/r/<token>). */
  token: string;
  tokenAt: IsoTime;
  status: 'open' | 'claimed' | 'paid' | 'cancelled';
  createdAt: IsoTime;
  claimedAt?: IsoTime;
  closedAt?: IsoTime;
  /** Made before any pay-back details were confirmed: its link is sent once they are (brain/payeeTurn.ts save). */
  waitsForDetails?: true;
  /**
   * Owner request, 23 Nov 2026 (GROUP_REQUEST_ENABLED=1): a group link, "£5 each for football". One link, many payers: each adds a first
   * name and taps "I've paid". `status` stays 'open' while it collects (a tap never makes it 'claimed').
   */
  group?: true;
  /** Group only: how many people the person said it is for (2 to 50), when they said. Never asked for. */
  expected?: number;
  /** Group only: the whole cost this link shares out between `expected` people ("£70 between 14"), when it was made from one. */
  sharedMinor?: Pence;
  /**
   * Group only: who said on the page they've paid, in order, first names as typed (cleaned: letters, space, hyphen, apostrophe). Other
   * people's names: shown only on the page and to the person; the thread a model may read keeps each line without them (threadMask).
   */
  payers?: { name: string; at: IsoTime }[];
  /**
   * Group only (owner request, 24 Nov 2026): the names from a pasted list ("1. Husam 2. Saqib ..."), the person left off. The page lists
   * them, each payer taps their own name, sees what they owe and taps "I've paid". Same privacy as `payers`.
   */
  roster?: string[];
}

/** Owner request, 19 Nov 2026 (REQUESTS_ENABLED=1): the pay profile page (/p/<token>) and its QR code. Ended for good by STOP. */
export interface PayProfile {
  token: string;
  tokenAt: IsoTime;
  /** STOP ended it: the page is the dead-link page, and the next ask makes a new token. */
  endedAt?: IsoTime;
  /** Asked for before any pay-back details were confirmed: its link is sent once they are (brain/payeeTurn.ts save). */
  waitsForDetails?: true;
}

/** A split being read back for a yes (FlowState 'split'). */
export interface SplitDraft {
  label?: string;
  currency: CurrencyCode;
  totalMinor: Pence;
  ownShareMinor: Pence;
  people: { name: string; owedMinor: Pence }[];
  spendTxnId?: string;
  /**
   * Task 11.1: no payment for this bill is in Stash yet, so the yes logs `totalMinor` as a new spend (through the usual log path) and
   * the split belongs to it. Absent: nothing is logged (the split uses `spendTxnId`, or has no spend, as for "Jay owes me 25").
   */
  logOnYes?: true;
  /**
   * Task 11.1: a payment with this amount is already in Stash, but it is not certain it is this bill, so the read-back asked "Is this
   * the £60 at Dishoom already in your spending?". Yes: the split belongs to it (nothing logged). No: it is a new spend (logged).
   */
  askTxnId?: string;
  /** Owner, 15 Nov 2026: the person said this bill is NOT that payment; the new spend's same-payment check skips it. */
  notSameAs?: string;
  /** Owner test, 16 Nov 2026: the receipt this split came from (a photo with "split this with Jay"); the spend its yes logs is linked to it. */
  basketId?: string;
  /** "Jay owes me £20" (money owed, not a bill split): only the wording of a "no" differs. */
  owed?: true;
  /**
   * Run 10 task 26 (PHOTO_SPLIT_ENABLED=1 only): the day the bill was paid when it is not today (yesterday's receipt or screenshot row):
   * a spend the yes logs goes on that day, never today. Absent: today, as before.
   */
  day?: IsoDay;
}

/**
 * How the person wants to be paid back (task 11.2). Captured by rules only; never in a prompt, a log line, an analytics event or the guard log.
 * Shown back only masked to the last four. Used only once `confirmedAt` is set (after their yes).
 */
export type PayeeDetails =
  | { kind: 'gb_bank'; accountName: string; sortCode: string; accountNumber: string; source: 'typed' | 'bank'; savedAt: IsoTime; confirmedAt?: IsoTime }
  | { kind: 'ng_bank'; accountName: string; bankName: string; nuban: string; source: 'typed' | 'bank'; savedAt: IsoTime; confirmedAt?: IsoTime }
  | { kind: 'link'; url: string; savedAt: IsoTime; confirmedAt?: IsoTime };

/** A category in a category plan: one of the engine's categories, or the catch-all for thin ones (task 12.1). */
export type PlanCategory = Category | 'Everything else';

export type CategoryPlanStatus = 'no_history' | 'need_more_history' | 'ready' | 'over';

/** One category's weekly target in a category plan. */
export interface CategoryTarget {
  category: PlanCategory;
  /** The target for one week, in minor units. Targets always sum to the plan's weeklyFigure exactly. */
  weeklyMinor: Pence;
  /** The weekly baseline it was built from (median of recent weeks). */
  baselineMinor?: Pence;
  method?: 'level' | 'long' | 'trend' | 'seasonal';
}

/** A budget per category built from real spending (task 12.1), saved after a yes (task 12.2). It never changes the weekly figure. */
export interface CategoryPlan {
  status: CategoryPlanStatus;
  currency: CurrencyCode;
  /** The engine's weekly figure the targets were fitted to. */
  weeklyFigure: Pence;
  targets: CategoryTarget[];
  /** What is left unassigned under the weekly figure (named, not hidden). */
  spareMinor?: Pence;
  builtDay: IsoDay;
  /** The weeks it was built from. */
  basis: { weeks: number; fromDay: IsoDay; toDay: IsoDay };
  /** Task 12.3: no suggestion is offered before this day (a no snoozes 14 days, a yes 28). */
  suggestSnoozedUntil?: IsoDay;
  /** Task 12.3: the Monday of the week the last suggestion was offered (one a week at most). */
  lastSuggestWeek?: IsoDay;
  /**
   * Run 8, question 177: the weekly income and bills (WeekPlan.incomeWeekly, obligationsWeekly) when the plan was saved, so the rebuild
   * reason compares like with like (a new goal alone never triggers it). Absent on a plan saved before run 8.
   */
  incomeWeeklyMinor?: Pence;
  billsWeeklyMinor?: Pence;
  /**
   * Run 8, question 179: the local day the last suggestion was offered, while it waits for a yes or a no (cleared by either). Still set
   * on the next Sunday: it was ignored.
   */
  suggestOfferedDay?: IsoDay;
  /** Run 8, question 179: suggestions ignored in a row (an answer sets it back to 0). The first snoozes 14 days, the second on 28. */
  suggestIgnores?: number;
}

/** One automatic change offered to the category plan (task 12.3). Stash never applies it without a yes. */
export interface PlanSuggestion {
  id: string;
  reason: 'over_target' | 'under_target' | 'income_or_bills_changed' | 'repeat_shop';
  category?: PlanCategory;
  /** A raise: the category that has run under and pays for it (absent: it comes out of everything else). */
  fromCategory?: PlanCategory;
  /** A lowered target: the goal the spare is offered to. */
  goalId?: string;
  /** Task 12.3, reason 'repeat_shop' only: how the shop reads in a message ('Tesco'). */
  shop?: string;
  oldTargetMinor?: Pence;
  newTargetMinor?: Pence;
  /** The size of the change, positive. */
  changeMinor: Pence;
  currency: CurrencyCode;
  weekStart: IsoDay;
  at: IsoTime;
}

/** One payment read from a bank-app screenshot (task 13.1). Money out only, as a positive amount. */
export interface ScreenshotRow { day: IsoDay; amountMinor: Pence; label: string }

/** Today's search use for one person (task 9.5 quota.ts). Counts reset when `day` is not today. */
export interface SearchUse {
  day: IsoDay;
  /** Product finds today (SEARCH_PER_PERSON_DAY). */
  finds: number;
  /** Grocery price lookups today (PRICE_LOOKUPS_PER_PERSON_DAY). */
  priceLookups: number;
}

/** Task 9.5: the whole service's Parallel use, kept in store meta so it holds across a restart (src/search/quota.ts). */
export interface SearchMeta {
  /** The UTC day `requests` counts. */
  day: IsoDay;
  /** Parallel requests made that day, every search and extract call (PARALLEL_DAILY_CEILING). */
  requests: number;
  /** Set when Parallel answered 401, 402 or 403: search is off until this wall-clock time (ms). */
  pausedUntilMs?: number;
  /** Security run A4: the UTC day the "80% of the ceiling" operator line went out (once a day). */
  warnedDay?: IsoDay;
  /**
   * Security run A4: failed searches given back today (UTC day `day`), per person, under a one-way hash of the person's id (never the
   * id, a phone or a name). Absent until the first refund that day. Cleared with the day.
   */
  refunds?: Record<string, { finds?: number; priceLookups?: number }>;
  /**
   * Guardrails: Parallel requests each person's searches made today (UTC day `day`), under a one-way hash of the person's id (never
   * the id, a phone or a name), for PARALLEL_PER_PERSON_DAY. Absent until the first request that day. Cleared with the day.
   */
  people?: Record<string, number>;
}

export interface StoreMeta {
  clockIso?: IsoTime;
  /** Webhook / provider message ids already handled ("twilio:SM..."), with the wall-clock ms they were first seen (server/replayGuard.ts). */
  seenWebhookIds?: Record<string, number>;
  /** Waitlist holding mode (task 8.9, waitlist/holding.ts): one entry per number, keyed by a hash of the E.164 number (never the number). */
  waitlist?: Record<string, import('./waitlist/holding').WaitlistEntry>;
  /** Task 9.5: Parallel requests today and the auth/payment pause (src/search/quota.ts). */
  search?: SearchMeta;
  /**
   * Hardening B9 (DAT-6): bank consents of people already deleted whose revoke failed, tried again once a day (brain/stop.ts
   * pendingRevokeTick). The credential only, re-sealed under a fixed label (never the person's id), and its provider: nothing of the person.
   */
  pendingRevokes?: PendingRevoke[];
}

/** Hardening B9: one bank consent still to end at its provider. `since`: the day of the delete; `triedOn`: the last day it was tried. */
export interface PendingRevoke { id: string; provider: BankProviderId; sealed: string; since: IsoDay; triedOn: IsoDay; tries: number;
  /**
   * Hardening R6 (DAT-6): 'plaid_user' = not a bank consent but the Plaid user send money made for the person, still to remove at Plaid
   * (`sealed` then holds the client_user_id, bank/plaid.ts plaidUserRef: a hash, nothing of the person). Absent = a bank consent.
   */
  kind?: 'plaid_user' }

export type StoreEvent =
  | { type: 'message'; userId: string; message: OutboundMessage }
  | { type: 'inbound'; userId: string; message: InboundMessage }
  | { type: 'state'; userId: string }
  | { type: 'clock'; at: IsoTime }
  | { type: 'reset'; userId?: string };

/** The analytics events (src/analytics.ts has what each means and which properties it may carry). */
export type AnalyticsEventName =
  | 'signed_up' | 'bank_linked' | 'first_budget_sent' | 'question_answered' | 'inbound_message' | 'review_sent'
  | 'trial_ended' | 'paid' | 'cancelled' | 'stopped' | 'started' | 'deleted'
  /** One per text a person sends (src/activity.ts): what it was about and how it ended. Never the text. */
  | 'turn';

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
  /** A person's analytics pseudonym, as their events carry it (the activity page puts events beside records). Absent: not offered. */
  userKey?(userId: string): string;
  /** Task 9.2: the shared price book (receipts and typed prices only, rule B). Delete goes through brain/identity.ts removeUser. */
  prices: import('./prices/book').PriceBook;
  /** A cheap check that the store can be read (the health route). Absent = nothing to check. */
  ping?(): boolean;
  /**
   * Hardening D10 (OPS-12): records a provider's webhook / message id once, in its own table (one small INSERT OR IGNORE, never a rewrite
   * of every id). True the first time `key` is seen within `ttlMs` of `at` (it is recorded), false for a repeat. Absent (the in-memory
   * store): server/replayGuard.ts keeps the ids in the store's meta, as before.
   */
  seenOnce?(key: string, at: number, ttlMs: number): boolean;
}

/** A WhatsApp template language. One set of templates in each (transport/templates.ts templateLanguage). */
export type TemplateLang = 'en_GB' | 'en';

/** An approved WhatsApp template to send instead of free text outside the 24-hour window: its name and its variables, in order. */
export interface TemplateCall { name: string; vars: string[] }

export interface SendOptions {
  /** What goes when the person is on WhatsApp and their 24-hour window has closed. Built from engine figures only (transport/templates.ts). */
  template?: TemplateCall;
  /** Words sent but never kept in the thread (transport/outbox.ts recordOutbound): travels with THIS message only. */
  threadMask?: ThreadMask;
  /**
   * Security review, 5 Dec 2026: send on THIS app, not the one they last texted on (brain/secondApp.ts tells the person on their first
   * app). Every rule of that app still applies (its allow-list, its toggle, texted-first, the WhatsApp 24-hour window).
   */
  channel?: Channel;
  /**
   * Transport: iMessage only, an answer within an inbound turn: send it as an inline reply to the person's text with this provider id
   * (LoopMessage reply_to_id). Set only by server/inbound.ts when the text answered is no longer the person's newest; never proactive.
   */
  replyToId?: string;
}

/**
 * Hardening round 6 X item 8 (review DAT-11): the person gets `full`; the thread (outbox, disk, a model's context) keeps `kept` in its
 * place. Carried by the one message it belongs to, never held per person, so two sends in flight cannot clear each other's mask.
 */
export interface ThreadMask { full: string; kept: string }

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
  /**
   * Owner, 3 Dec 2026: would this template go to this person on WhatsApp once the window is closed (they are really reached there and
   * its approved id is set)? Asked while the window is still open, e.g. when a payment is booked for after it closes. Absent: no.
   */
  templateReady?: (userId: string, name: string) => boolean;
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
  /**
   * SEND_MONEY_ENABLED=1 (brain/sendMoneyTurn.ts): how Plaid's payment calls are made and the background status checks wait. Absent:
   * the global fetch and a real 15-second wait. Tests pass a fake fetch, a fast sleep and collect the background work.
   */
  payments?: { fetch?: typeof fetch; sleep?: (ms: number) => Promise<void>; onBackground?: (p: Promise<void>) => void };
  /**
   * Run 10 task 26.3 (PHOTO_WAIT_ENABLED=1): the timers the photo wait uses (server/inbound.ts). Absent: the real setTimeout,
   * clearTimeout and Date.now. Tests pass fake ones and never sleep.
   */
  timers?: WaitTimers;
  /**
   * Owner request, 4 Dec 2026 (brain/reportTurn.ts): texts one line to the owner's own phone (REPORT_TEXT_TO, else ALERT_TEXT_TO, by
   * iMessage). Answers null when sent, else a short reason (never the number). Absent: a report is not sent and the person is told to
   * email support.
   */
  ownerText?: (line: string) => Promise<string | null>;
}

/** Timers for a wait (Deps.timers): start one, cancel one, and the time now in ms. */
export interface WaitTimers {
  set(fn: () => void, ms: number): unknown;
  clear(handle: unknown): void;
  now(): number;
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
  { id: 'two_banks_goals', label: 'Two banks and goals', hint: 'Links Chase and Royal Bank of Plaid (4 accounts, one a card) and adds the goals Italy holiday and Holiday' },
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

// ===========================================================================
// Run 8 task 18.2 (PLAN_AUTO_ENABLED=1 only): small category plan changes made at the Sunday review without asking
// (brain/planTurn.ts reviewAutoChange, planAutoTurn). Absent on every save until the first change or the first "stop changing my budget".
// ===========================================================================

/** One automatic change: the plan exactly as it was before and as it was saved, so "undo" puts it back exactly (within 7 days). */
export interface PlanAutoChange {
  /** When the review carrying the change was sent. */
  at: IsoTime;
  /** The person's own day of the change (the Sunday). */
  day: IsoDay;
  /** The suggestion that was applied (PlanSuggestion.id). */
  suggestionId: string;
  /** The two categories the money moved between: from, then to. */
  categories: PlanCategory[];
  changeMinor: Pence;
  before: CategoryPlan;
  after: CategoryPlan;
  /**
   * Run 9 task 20.1: how long the conversation was once the review carrying the change was sent (brain/lastThing.ts). A bare "undo"
   * reaches the change only while it is still the last thing that happened. Absent on older saves (a bare "undo" is then the router's).
   */
  turn?: { inbox: number; outbox: number };
  /** Set once "undo" put it back. */
  undone?: boolean;
}

export interface PlanAutoState {
  /** "stop changing my budget": no automatic change for this person, for good, until "you can change my budget". */
  off?: boolean;
  /** The latest automatic change. */
  last?: PlanAutoChange;
  /** After an undo: no automatic change (and no Sunday suggestion) touching the category before this day. */
  blockedUntil?: Partial<Record<PlanCategory, IsoDay>>;
}

// (declaration merging: the one field 18.2 adds to UserState, kept in this block)
export interface UserState {
  /**
   * A split Stash could not finish and just asked about ("Who is it with?", "How much was it?"): what it already knows, so a short
   * answer ("Jay and Sam", "£60") finishes it. Read only within SPLIT_ASK_MINUTES; any other reply clears it (SPLIT_ENABLED=1 only).
   */
  /**
   * Hardening round 5 (rig R4-T1 GOAL-10): Stash just answered a wish to buy something with "Want to save for it? Say "save £600 for a
   * phone"." The very next message only: a plain yes, or just an amount, starts that goal (the goal flow then asks what it still needs).
   */
  wishAsk?: { item: string; amount?: Pence; at: IsoTime };
  /**
   * Intent push (20 Nov 2026, brain/offer.ts): Stash's last message offered to do something ("Want to see where your money went this
   * month?"). `command` is the sentence the router runs when the very next message takes it up ("yes please"); `outId` is the message that
   * offered it, so any newer message ends it.
   */
  offer?: { command: string; at: IsoTime; outId: string };
  /** Intent push (20 Nov 2026): a send asked for before any bank could pay ("send £20 to Jay"), offered again once one is linked. */
  sendWaiting?: { text: string; at: IsoTime; /** "Pay with Stash": the words shown in the offer instead of the message with its link. */ shown?: string };
  /**
   * Say it how you like (20 Nov 2026, brain/actionWords.ts): Stash just asked "How much do you want to send Jay?" for "send money to Jay".
   * The very next message only: just an amount ("20", "£20", "a tenner") is read as "send £20 to Jay" (its read-back and YES as always).
   */
  /** `held`: the person's bank details typed with their name and no amount, sealed (brain/sendMoneyTurn.ts holdSendDetails), for the answer. */
  sendAsk?: { name: string; at: IsoTime; amountMinor?: Pence; held?: string; again?: true };
  /**
   * A group link however you say it (2 Dec 2026, brain/groupLoose.ts): Stash just asked "How much should each person pay?" (or "How many
   * people are splitting the £70?") for a group link. The very next message only: "a fiver", "£5 each, 14 of us" or "14" answers it,
   * joined to what was already said (what it is for, the head count, the whole cost).
   */
  groupAsk?: import('./brain/groupLoose').GroupAskHeld;
  /** Their words (21 Nov 2026, brain/theirWords.ts): Stash just asked "What would you like me to call payees instead?". Next text only. */
  wordsAsk?: { term: import('./brain/theirWords').TermId; at: IsoTime };
  /**
   * Owner phone test, 17 Nov 2026 (brain/goalResolve.ts): Stash just asked which goal ("Which goal should I cancel? 1 Italy holiday
   * 2 Holiday", kind 'pick') or for a yes before a change only a model or a loose name read ("Cancel your Italy holiday goal? Reply yes
   * or no.", kind 'confirm'). The very next message only, and only while that ask is still Stash's last message (`mark`, the outbox
   * length just after it): any other reply drops it and is read as itself, so it can never loop. `goalIds` in the order offered.
   */
  goalAsk?: { kind: 'pick' | 'confirm'; action: 'cancel' | 'add'; goalIds: string[]; amount?: Pence; at: IsoTime; mark: number };
  /**
   * Live test, 17 Nov 2026: the last find's item words (names and amounts taken out), so "my limit is £80" or "under £50" right after
   * it searches that item again with the new limit. `askedLimit`: Stash asked for the limit ("I couldn't read that limit"), so a bare
   * "£80" is the answer too. Read for FIND_FOLLOW_MS only (brain/findTurn.ts).
   */
  /** Live findings L5: `gift` when Stash asked what a gift's person likes (brain/findTurn.ts giftQuestion), with the limit they typed. */
  findFollow?: { phrase: string; at: IsoTime; askedLimit?: boolean; gift?: { limit?: string };
    /** Terra test (20 Nov 2026): the cheapest price the last result showed (minor units, the search's currency), for "any cheaper?". */
    cheapest?: number; currency?: string;
    /** Terra round 2 (R4): the limit the search was given, as the search read it ("£30"): "any cheaper?" never searches past it. */
    limit?: string };
  /**
   * Terra round 3 (S5): cash they said they took out ("took out 100 cash for the week"), and what they said they spent from it ("spent 20
   * of the cash on lunch"). The withdrawal is counted as spending when it leaves the bank, so spends from it are never counted again: they
   * are only kept here, for "how much of the cash is left". Replaced by the next withdrawal said.
   */
  cashOut?: { amountMinor: Pence; at: IsoTime; spends: { amountMinor: Pence; label?: string; at: IsoTime }[] };
  splitAsk?: { totalMinor?: Pence; names?: string[]; label?: string; ref?: 'that'; /** "three ways": how many people with the person */ ways?: number; at: IsoTime;
    /**
     * Run 10 task 26.2 (PHOTO_SPLIT_ENABLED=1 only): the payments of a bank screenshot Stash asked about ("Which one do you want to split
     * with Jay: Nando's £42.00 or Uber £12.40?"), newest first. The short answer ("£42", "Nando's", "the first one") picks one.
     */
    options?: { amountMinor: Pence; label: string; day: IsoDay }[] };
  /** Run 8 task 18.2: automatic plan changes (PLAN_AUTO_ENABLED=1 only). */
  planAuto?: PlanAutoState;
}

// (declaration merging: run 9 task 23.1, LARGE_PAYMENT_ENABLED=1 only; never written with the switch unset)
export interface UserFlags {
  /** Payments out that arrived in a bank sync (not the history read at link or re-link) and may get the big payment note: their ids. */
  largePaymentFresh?: string[];
  /** When each waiting payment landed (an over-budget alert sent at or after it covers that payment: no note as well). */
  largePaymentLandedAt?: Record<string, IsoTime>;
  /** Payments the note already named (never noted twice): id, amount, merchant key and day, kept a few days. */
  largePaymentNoted?: { id: string; amount: Pence; key: string; day: IsoDay }[];
  /** "tell me about payments over £250": the person's own amount (minor units of their currency); absent = LARGE_PAYMENT_DEFAULT. */
  largePaymentMinor?: Pence;
  /** "stop telling me about big payments": no note until "tell me about big payments again". */
  largePaymentOff?: boolean;
}

// (declaration merging: NOTIFY_PREFS_ENABLED=1 only; never written with the switch unset)
export interface UserFlags {
  /**
   * The messages the person turned off or on in their own words (brain/notifyPrefs.ts). Absent, or a kind absent: its default (every
   * message on, except the note for money in, which is off until asked for). The morning figure and the subscription reminder keep
   * their own older fields (profile.dailyReminders, flags.subReminders).
   */
  notify?: { week?: boolean; recap?: boolean; over?: boolean; bills?: boolean; ask?: boolean; moneyIn?: boolean; noticed?: boolean };
  /** Payments in that arrived in a bank sync while the money-in note was on and are still to be told: their ids (brain/moneyInNote.ts). */
  moneyInFresh?: string[];
  /** Payments in already told (never told twice): id, the bank's own reference when it gives one, and the day, kept a few days. */
  moneyInTold?: { id: string; ref?: string; day: IsoDay }[];
  /** The local day and how many money-in notes went that day (at most MONEY_IN_PER_DAY; the rest are said together in the next one). */
  moneyInDay?: IsoDay;
  moneyInCount?: number;
  /** A money-in note the sender certainly did not send: the next try waits until this time. */
  moneyInWaitUntil?: IsoTime;
}

// (declaration merging: NOTICING_ENABLED=1 only; never written with the switch unset)
export interface UserFlags {
  /** The habits already told (brain/noticing.ts notice keys, 'rhythm:meal_out') and the day each was, so none is repeated for weeks. */
  noticedTold?: { key: string; day: IsoDay }[];
  /** The Monday of the week whose one notice has gone by itself (at most one a week). */
  noticedWeek?: IsoDay;
  /** How many notices have gone by themselves (the first ones end with how to see the rest and how to stop them). */
  noticedSent?: number;
  /**
   * What they said about a notice ("Is that a regular thing for you?" yes or no, or "that's not right" after one was said): a 'no' is
   * never said or asked again; a 'yes' to one Stash was not sure about makes it a habit it may say.
   */
  noticedAnswers?: { key: string; answer: 'yes' | 'no'; day: IsoDay }[];
  /** The notice last said by itself or asked about, and when: a yes, a no or "that's not right" soon after is about it (`asked`: it was a question). */
  noticedAsk?: { key: string; at: IsoTime; asked: boolean };
  /**
   * The habits they told Stash they want to change ("I want fewer takeaways"): the kind of spending, less or none, the day they said
   * it, and what it was costing a week over the eight weeks before (with how many payments), which each week is set against.
   */
  noticedAims?: {
    /** A kind of spending, or 'shop:<key>' for one shop (then `shop` is its name). */
    topic: string; shop?: string; mode: 'less' | 'stop'; since: IsoDay; usualWeek: Pence; usualTimes: number;
    /** A weekly limit they gave ("one takeaway a week", "£20 a week on coffee"). */
    target?: { times?: number; amount?: Pence };
  }[];
  /**
   * "Which spending would you like to change?" was asked at this time: a kind of spending named next is the answer. With `topic`:
   * "Shall I keep count of that?" was asked about that kind (a habit they want to start), and a yes sets it.
   */
  noticedAimAsk?: { at: IsoTime; mode: 'less' | 'stop'; topic?: string };
  /** Subjects they asked not to be told about ("stop telling me about coffee"): a kind of spending, 'shop:<key>', or a notice's kind. */
  noticedMuted?: string[];
  /**
   * WhatsApp outside the 24-hour window: the week's habit update went as its template ("…is ready. Tap the button"), at this time.
   * Their tap ("My habits") or their next "my habits" gets the update itself. While one is waiting no second template goes.
   */
  noticedOwed?: { at: IsoTime };
  /** The Monday of the last week whose week message said a habit usually comes round in it (never two Mondays running). */
  noticedDueWeek?: IsoDay;
}

// (declaration merging: run 10 task 28.1, CONVO_TOPIC_ENABLED=1 only; never written with the switch unset)
export interface UserState {
  /**
   * The subject the person is weighing up ("I want to go to Dubai"), opened by rules only (brain/topicTurn.ts), so a short reply ("in
   * March", "about £1000") is read against it. Live for TOPIC_LIVE_MS after it was last touched, picked up by name for TOPIC_KEEP_MS,
   * then deleted. Cleared by "never mind", a new subject, STOP, "forget everything" and "delete my data". Never a figure from a model.
   */
  topic?: {
    id: string;
    kind: 'trip' | 'purchase' | 'plan';
    /** 'Dubai trip', 'new phone'. */
    label: string;
    /** The person's own opening sentence (masked like the thread whenever it goes to a model). */
    opening: string;
    at: IsoTime;
    /** When the subject was last touched by a message either way (a reply read against it, or Stash's answer about it). */
    lastAt: IsoTime;
    when?: { text: string; day?: IsoDay; weeks?: number };
    /** The cost the person gave (minor units of their currency); `per` when it is a regular cost. */
    costMinor?: Pence;
    per?: 'week' | 'month' | 'year';
    /** What Stash last asked about it ('goal': "Want me to make it a savings goal?"). */
    asked?: 'when' | 'cost' | 'goal';
    /** The goal offer was made (once per subject). */
    goalOffered?: boolean;
    /** The id of Stash's last message about the subject: a bare reply joins it only straight after that message, or after one that asks nothing. */
    outId?: string;
  };
}

// (declaration merging: owner question 1, SEND_MONEY_ENABLED=1 only; never written with the switch unset)
export interface UserState {
  /**
   * People this person has sent money to from the chat: each one SEALED (bank/vault.ts) as one JSON value holding the name they use,
   * the holder's name, sort code, account number and Plaid's recipient_id. Nothing about a payee is kept plain. Saved only after a YES.
   * `at` (security audit 16 Nov, PASSKEY_ENABLED=1 only): when a new payee was saved, so NOT ME can remove one saved in the last
   * PASSKEY_TRUST_MS (lock/notMe.ts). An entry without it (or with one that does not read) is treated as old.
   */
  sendPayees?: { id: string; sealed: string; at?: IsoTime }[];
  /** Payments set up from the chat (newest last, a few kept): the day limit and the background status check read them. */
  sends?: SendRecord[];
  /**
   * SEND_LATER_ENABLED=1 (brain/sendLater.ts): payments the person asked for at a later time ("send £20 to Jay tomorrow at 11am"). Nothing
   * is set up at Plaid until the time comes; then the approval link is texted. The payee and amount live only in `sealed`.
   */
  scheduledSends?: ScheduledSend[];
}

/** One payment booked for later (brain/sendLater.ts). The draft (payee, amount, reason, reference) is sealed; the rest is plain. */
export interface ScheduledSend {
  id: string;
  /** When the approval link goes (already 15 minutes early for "by 11am"). */
  dueAt: IsoTime;
  /** The time the person named, when it differs from dueAt ("by 11am": 11:00). */
  targetAt?: IsoTime;
  amountMinor: Pence;
  /** The sealed send draft (brain/sendMoneyTurn.ts Draft), opened only at the due time or to list/cancel it. */
  sealed: string;
  at: IsoTime;
  /**
   * waiting: not yet due; firing: saved BEFORE anything is asked of Plaid (at most once, like a scheduler slot); done: the link step ran
   * (whatever came of it); cancelled: the person cancelled it; missed: it could not go (stopped, paused, WhatsApp window closed);
   * asked: see askedAt.
   */
  status: 'waiting' | 'firing' | 'done' | 'cancelled' | 'missed' | 'asked';
  firedAt?: IsoTime;
  /**
   * Owner, 3 Dec 2026 ('asked'): on WhatsApp with the 24-hour window closed at its time, the "It's time for the £20 to Jay you booked"
   * template went with a "Send the link" button, at this moment. Nothing is set up at the bank until they tap it (or say it); the tap
   * fires it exactly as its time would have. Not tapped within brain/sendLater.ts ASK_MAX_MS: 'missed', nothing sent.
   */
  askedAt?: IsoTime;
  /** A tap that came after ASK_MAX_MS was answered once ("that one has timed out"). */
  askGoneTold?: boolean;
  /**
   * Production readiness (R2-3): a 'missed' booking whose one "couldn't text you the link" line could not go at the time (paused, or the
   * WhatsApp window closed). brain/sendLater.ts sends it once the person can be told; STOP clears it (nothing is ever sent after STOP).
   */
  missedOwed?: boolean;
}

/** One payment set up from the chat. No name and no bank details: the status message's words live only in the running check. */
export interface SendRecord {
  id: string;
  /** Plaid's payment_id (not a bank detail). */
  paymentId: string;
  amountMinor: Pence;
  /** The person's local day it was set up on (the day limit counts these). */
  day: IsoDay;
  at: IsoTime;
  /**
   * pending: waiting for the bank; sent / not_sent: Plaid said so; unknown: the check ended (or stopped) with no answer either way.
   * Hardening B7: creating: recorded BEFORE Plaid was asked to create it (no payment id yet); initiated: the bank accepted it and is
   * sending it (Plaid's INITIATED, which is not yet "sent").
   */
  status: 'pending' | 'sent' | 'not_sent' | 'unknown' | 'creating' | 'initiated';
  /** Hardening B7 (OPS-11): the request's own reference (also the payment reference given to Plaid): one payment per request. */
  requestRef?: string;
  /** Hardening B4: the saved payee it went to (an id, no detail), for the new-payee cap. Absent on records made before. */
  payeeId?: string;
  /** "Pay with Stash" (24 Nov 2026): the pay page this payment is for; marked paid there once the bank sends it (request/payLinkPaid.ts). */
  payFor?: PayLinkTarget;
}

/**
 * "Pay with Stash" (owner request, 24 Nov 2026; brain/payLinkTurn.ts): the pay page a payment from the chat is for. `name`: the name the
 * page lists them under (a roster name, or the payer's own first name on a group link).
 */
export type PayLinkTarget =
  | { kind: 'request'; token: string; name?: string }
  | { kind: 'split'; token: string; ref: string };

// (declaration merging: security run S4.1, PASSKEY_ENABLED=1 only; never written with the switch unset)
/** One passkey a person added (lock/passkey.ts). Only a public key: Stash never sees a face or a fingerprint. Never logged, never sent to a model. */
export interface PasskeyCredential {
  /** The credential id, base64url. */
  id: string;
  /** The public key in SPKI DER form, base64url. */
  publicKey: string;
  /** COSE algorithm: -7 (ES256) or -257 (RS256). */
  alg: number;
  /** The authenticator's signature counter as last seen (0 = the authenticator does not count). */
  signCount: number;
  addedAt: IsoTime;
  /** Final-review rework (lock/strength.ts): where it was added. Absent (added before): judged by its age only. */
  origin?: 'bank_link' | 'chat' | 'risky_link';
}

/** A /verify/<token> link (lock/verifyLink.ts): single use, VERIFY_LINK_TTL_MS, bound to this person and one pending action. */
export interface VerifyLinkRecord {
  token: string;
  /** One of lock/risky.ts VERIFY_ACTIONS. */
  action: string;
  at: IsoTime;
  /** What the action needs once the check passes (the later phase that made the link reads it). Never logged, never sent to a model. */
  payload?: Record<string, string>;
  /** Failed checks on this link; at VERIFY_MAX_FAILS it is dead. */
  fails?: number;
}

export interface UserState {
  /** Security run S4.1 (PASSKEY_ENABLED=1 only): the person's passkeys and the one ceremony in progress. */
  passkey?: {
    /** The WebAuthn user handle: 16 random bytes made for this person, base64url. Never the user id or the phone. */
    userHandle: string;
    creds: PasskeyCredential[];
    /** The one challenge issued (32 random bytes, base64url), single use, PASSKEY_CHALLENGE_TTL_MS. Bound to the verify link it was made for. */
    challenge?: { value: string; ceremony: 'create' | 'get'; at: IsoTime; token: string };
  };
  /** Security run S4.1 (PASSKEY_ENABLED=1 only): the live /verify/<token> links, newest last (VERIFY_LINKS_MAX at most). */
  verifyLinks?: VerifyLinkRecord[];
  /**
   * Hardening R6 (DATA_VIEW_ENABLED=1 with PASSKEY_ENABLED unset only): the live /export/<token> links for "export my data", newest last
   * (lock/exportLink.ts). 10 minutes, single use, dead after VERIFY_MAX_FAILS failed taps. Never logged, never sent to a model.
   */
  exportLinks?: { token: string; at: IsoTime; fails?: number }[];
}

// (declaration merging: security run S4.2, S4.3 and S4.5; written only with PASSKEY_ENABLED=1 or DORMANT_GUARD=1, never with both unset)
/**
 * New payback details waiting to apply (security run S4.3, lock/payeeChange.ts). Replacing CONFIRMED details or a pay link applies at once
 * only after a Face ID check; with no Face ID, after PAYEE_CHANGE_HOLD_MS (`until`). Until then every split page shows the OLD details
 * (split/payback.ts currentPayback). Never logged, never sent to a model.
 */
export interface PayeeChangePending {
  /** A short random id, carried by the verify link's payload. */
  id: string;
  /** The whole set of details once applied: the main one and the extra pay links (absent = none). */
  payee?: PayeeDetails;
  payLinks?: Extract<PayeeDetails, { kind: 'link' }>[];
  at: IsoTime;
  /** No Face ID: the time the new details switch over by themselves. Absent: they wait for the Face ID check only. */
  until?: IsoTime;
  /** A hash of the details in force when it was made: if they changed since (forgotten, replaced), this is dropped, never applied. */
  base: string;
}

/** Security run S4.2 / S4.3 / S4.5: the person's own proof times and the open security steps. */
export interface LockState {
  /** The last passed Face ID check (a passkey used, not one added). */
  provedAt?: IsoTime;
  /** The last bank link or re-link that succeeded (server/linkRoutes.ts), with DORMANT_GUARD=1. */
  bankProvedAt?: IsoTime;
  /** S4.5: the number went quiet and has not proved itself since. Set by the first text after the quiet; cleared by a passed check. */
  dormantSince?: IsoTime;
  /** S4.5: the fresh-start offer went (no Face ID and no bank); a YES within DORMANT_FRESH_START_MS removes the old record. */
  freshStartAskedAt?: IsoTime;
  /** S4.3: confirmed payback details existed while PASSKEY_ENABLED=1 (forgetting them and adding new ones is still a change). */
  payeeSetAt?: IsoTime;
  /** S4.4 (PASSKEY_ENABLED=1 only): private mode is on, since this time (set only after a Face ID check, lock/privateMode.ts). */
  privateSince?: IsoTime;
  /**
   * S4.4: proactive messages that went in the hidden form while private mode was on, kept (inside the sealed record only) until the
   * person's next text releases them as a reply, or HIDDEN_REPLY_WINDOW_MS passes. Never logged, never sent to a model, never in the outbox.
   */
  privateHeld?: PrivateHeld[];
}

/** S4.4: one hidden-form message, as it would have gone. `open` is said in chat on release; `locked` only on the verify page. */
export interface PrivateHeld {
  at: IsoTime;
  kind: OutboundKind;
  /** The parts that are not a locked topic (absent: none). */
  open?: string;
  /** The parts that are a locked topic (lock/privateMode.ts LOCKED_KINDS / LOCKED_PARTS): released only as a verify link line. */
  locked?: string;
  /** A question Stash asked about one of their payments (it names the payer or shop and the amount): released only as a link line. */
  question?: string;
}

export interface UserState {
  /** Security run S4.3 (PASSKEY_ENABLED=1 only): new payback details waiting for a check or the hold. */
  payeeChange?: PayeeChangePending;
  /** Security run S4.2 / S4.3 / S4.5 (PASSKEY_ENABLED=1 or DORMANT_GUARD=1 only). */
  lock?: LockState;
}

// (declaration merging: security run S6.1 / S6.3; written only with DATA_VIEW_ENABLED=1 / SCAM_GUARD_ENABLED=1, never with them unset)
export interface LockState {
  /** S6.1: when each export was handed over (lock/export.ts), newest last; only the last 24 hours are kept (EXPORTS_PER_DAY). */
  exportsAt?: IsoTime[];
  /** P4 audit (PASSKEY_ENABLED=1 only): when NOT ME was read (lock/notMe.ts), newest last, at most NOT_ME_REPLIES_PER_DAY kept. */
  notMeAt?: IsoTime[];
}

export interface UserFlags {
  /** S6.3: the person's local day the scam warning line went, and how many went that day (brain/scamGuard.ts, SCAM_LINE_PER_DAY). */
  scamLine?: { day: IsoDay; count: number };
  /**
   * Security review, 4 Dec 2026 (second pass; SCAM_GUARD_ENABLED=1): when the person's last scam-shaped message came in. For
   * SCAM_HOLD_MS after it no payment to someone new is set up (brain/scamGuard.ts scamHoldActive). A time only, never the words.
   */
  scamHold?: { at: IsoTime };
  /**
   * Owner request, 4 Dec 2026 (brain/reportTurn.ts): Stash asked what went wrong ("report a problem" with no details) at this time; the
   * next text within REPORT_WAIT_MS is the report. Cleared when it comes, on "never mind", or when the wait has passed.
   */
  reportWait?: { at: IsoTime; kind: 'problem' | 'feedback'; /** A vague complaint Stash offered to send ("it's not working"): sent on YES. */ words?: string };
  /** When this person's reports were sent to the owner in the last 24 hours (REPORTS_PER_DAY). Times only, never the words. */
  reportsAt?: IsoTime[];
}

// ---------------------------------------------------------------------------
// Guardrails stream B (src/brain/modelQuota.ts): model calls counted per person and for the whole service. Counts only, never text.
// ---------------------------------------------------------------------------

/** One person's model use for one UTC day (MODEL_CALLS_PER_PERSON_DAY, MODEL_IMAGES_PER_PERSON_DAY). Counts start again on a new day. */
export interface ModelUse {
  day: IsoDay;
  /** Model calls this person's texts caused that day (every kind, photos included). */
  calls: number;
  /** Photo reads that day. */
  images: number;
  /**
   * Spend caps (19 Nov 2026): the estimated model cost of this person's texts that day, in billionths of a US dollar
   * (MODEL_SPEND_PER_PERSON_DAY_USD; brain/modelPrices.ts spendNanoUsd). Absent until the first answer that reports its tokens.
   */
  nanoUsd?: number;
}

/** The whole service's model use, kept in store meta so it holds across a restart (MODEL_DAILY_CEILING). */
export interface ModelMeta {
  /** The UTC day `requests` counts. */
  day: IsoDay;
  /** Provider requests that day, every provider and every kind. */
  requests: number;
  /** A provider that answered 401 / 402 / 403 (an hour) or 429 (a minute) is skipped until this wall-clock time (ms). */
  pausedUntilMs?: Partial<Record<'claude' | 'openai' | 'gemini' | 'xai', number>>;
  /** The UTC day the "80% of the ceiling" operator line went out (once a day). */
  warnedDay?: IsoDay;
  /** Tokens and estimated cost for `day`, per kind of call (brain/modelQuota.ts recordUsage). Numbers only. */
  usage?: Partial<Record<LlmCallKind, ModelUsageDay>>;
  /**
   * Spend caps (19 Nov 2026): the whole service's estimated model cost that day in nano-dollars (MODEL_DAILY_SPEND_USD), unpriced
   * models counted at the dearest price (brain/modelPrices.ts spendNanoUsd). Absent: the sum of `usage` costNanoUsd.
   */
  spendNanoUsd?: number;
  /** The UTC day the "80% of the daily model spend" operator line went out (once a day). */
  spendWarnedDay?: IsoDay;
  /** The UTC day the "daily model spend reached" operator line went out (once a day). */
  spendReachedDay?: IsoDay;
}

/** The kinds of model call (brain/llmUsage.ts wrapLlm). */
export type LlmCallKind = 'classify' | 'reply' | 'categorise' | 'structured' | 'vision';

/**
 * What one provider answer cost in tokens (Gemini usageMetadata, the OpenAI-compatible and Anthropic `usage` block), told by an adapter that reads it. `input` is the whole prompt,
 * `cached` the part of it read from the cache (already inside `input`), `thought` the thinking tokens (billed as output). The model id
 * is the configured one; it is shown to the operator only when it reads as a model name (llmUsage.ts modelLabel).
 */
export interface LlmUsage {
  kind: LlmCallKind;
  model: string;
  input: number;
  cached: number;
  output: number;
  thought: number;
  /**
   * Finish build (19 Nov): input tokens WRITTEN to a prompt cache (Anthropic cache_creation_input_tokens), already inside `input`, billed
   * above the input price. Absent: none.
   */
  cacheWrite?: number;
  /**
   * Finish build (19 Nov): the answer carried no usage block, so these counts are worked out from the request (brain/modelPrices.ts
   * estimateUsage): the spend caps charge them at the fallback rate, and the operator's estimate shows the call as unpriced.
   */
  estimated?: true;
}

/** One kind's running totals for a UTC day. The cost is in billionths of a US dollar, only for calls whose model has a price. */
export interface ModelUsageDay {
  calls: number;
  input: number;
  cached: number;
  output: number;
  thought: number;
  costNanoUsd: number;
  /** Calls on a model with no entry in brain/modelPrices.ts: counted, never guessed at. */
  unpricedCalls: number;
}

export interface UserState {
  /** Guardrails stream B: today's model use (src/brain/modelQuota.ts). Saved before each call. */
  modelUse?: ModelUse;
}

export interface StoreMeta {
  /** Guardrails stream B: the service's model requests today and any provider pause (src/brain/modelQuota.ts). */
  model?: ModelMeta;
}
