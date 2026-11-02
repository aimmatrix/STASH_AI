/**
 * Shared contract for the student onboarding "weekly plan" flow.
 *
 * Design source: docs/design/student-onboarding/ (Claude Design canvas
 * "Stash Student Onboarding"). Flow: welcome → money (1 of 3) → date (2 of 3)
 * → spend (3 of 3) → reveal → save. Payments and budget are optional detours.
 * Home is the existing dashboard.
 *
 * Everything here is plain data so it can live in an AsyncStorage draft before
 * there is an account, and be re-hydrated after email confirmation.
 */

export type PlanScreen =
    'welcome' | 'money' | 'date' | 'spend' | 'payments' | 'budget' | 'reveal' | 'save' | 'swipe' | 'extras' | 'currency' | 'statement';

/**
 * Canonical order: analytics `index` and the draft whitelist. payments/budget
 * are optional detours reached from reveal. 'swipe' and 'extras' (the dormant
 * swipe variant) and 'statement' (vNext's optional upload step) are APPENDED
 * so every existing index stays where it was.
 */
export const PLAN_SCREEN_ORDER: readonly PlanScreen[] =
    ['welcome', 'money', 'date', 'spend', 'reveal', 'payments', 'budget', 'save', 'swipe', 'extras', 'currency', 'statement'];

export type PlanSpendSource = 'scan' | 'typed';

export interface PlanSpend {
    /** mintTxnExternalId() ('local:<uuid>'), minted when the row enters the draft; written as transactions.external_id. */
    id: string;
    /** Trimmed, 1..120 chars, never 'Starting Balance'. Typed rows store the chip's English label, e.g. 'Food & groceries'. */
    merchant: string;
    /** > 0 and <= 10_000_000, plan currency. */
    amount: number;
    /** One of SCAN_CATEGORIES (lib/scanParsing.ts). */
    category: string;
    /** Local YYYY-MM-DD, today or yesterday. */
    dateISO: string;
    source: PlanSpendSource;
}

/** A calendar date, or a duration chosen with the slider / four-week default. */
export type DateMode = 'date' | 'target';

/**
 * What the student told us about upcoming payments.
 * - 'added'  → list is authoritative; subtract payments in period.
 * - 'none'   → student said nothing is due; subtract 0 and say so.
 * - 'later'  → unknown; subtract 0 and label the result "Before rent and bills".
 * - null     → not answered yet (cannot reach the reveal).
 */
export type PaymentsMode = 'added' | 'none' | 'later' | null;

export type PaymentKind = 'rent' | 'bill' | 'other';
export type PaymentSource = 'manual' | 'statement';

export interface PlanPayment {
    id: string;
    name: string;
    /** Positive amount in the plan currency. */
    amount: number;
    /** ISO date YYYY-MM-DD (local calendar date, never a timestamp). */
    due: string;
    kind: PaymentKind;
    source: PaymentSource;
}

/**
 * One swipe card's answer. `amount` is the whole monthly amount of a payment
 * card or the period amount of a spending card; missing on a YES = the student
 * still has to type it (non-GBP). A payment card's rows are NOT stored: they
 * are rebuilt from this and the current statement rows every time
 * (lib/plan/swipeCards.ts syncSwipePayments). `first` is a first due date the
 * student chose (the series then runs forward from it) and `name` a name they
 * gave it; both only ever come from the payment sheet.
 */
export interface SwipeAnswer {
    yes: boolean;
    amount?: number;
    first?: string;
    name?: string;
}

/** Optional context chips on the date screen. Never gate anything. */
export type PlanGoal = 'last' | 'aside' | 'control';

export type IncomeContext = 'funding' | 'work' | 'family' | 'savings';

export interface PlanDraft {
    version: 1;
    /** Screen to resume on. */
    screen: PlanScreen;
    currencyCode: string; // 'GBP'
    currencySymbol: string; // '£'
    languageCode: string; // 'en'
    /** Raw text as typed, so back navigation restores it exactly. '' = not answered. */
    balanceText: string;
    /** Missing on legacy drafts: use the full balance. Otherwise includes bills. */
    budgetText?: string;
    /** Guided creation needs no pre-existing budget. */
    buildBudget?: boolean;
    /** User-approved amounts for everyday spending across the whole plan period. */
    categoryBudget?: import('../../../lib/plan/planBudgetBuilder').StarterAmounts;
    goal?: PlanGoal;
    /** ISO YYYY-MM-DD. Always set once the date screen has been visited. */
    endDate: string;
    dateMode: DateMode;
    incomeContext: IncomeContext[];
    payments: PlanPayment[];
    paymentsMode: PaymentsMode;
    /** Set when a statement scan completed and its rows were added. */
    statement: { fileName: string; fileCount?: number; addedCount: number } | null;
    /**
     * 'swipe' = the dormant swipe variant (lib/plan/swipeCards.ts): money →
     * date → five swipe cards → "Anything else?" → reveal. Absent = the live
     * flow. Set once at flow start so a resumed draft stays on its variant.
     *
     * 'vnext' = the candidate flow (lib/plan/planBills.ts): welcome → money →
     * date → bills ('payments') → reveal → save → Home. Development/test
     * selection only (lib/plan/onboardingFlow.ts). It uses only screen names
     * every reader already knows, and keeps `payments`/`paymentsMode` synced
     * from its bills, so an older bundle that does not know the variant reads
     * the draft as the Questions flow with the same balance, date and bills.
     */
    variant?: 'swipe' | 'vnext';
    /** vNext: the flow version recorded once when the draft was created. */
    vnextVersion?: 1;
    /** vNext: money kept outside the plan, raw text as typed. '' / absent = none. */
    reserveText?: string;
    /** vNext: what needs paying before the end date (lib/plan/planBills.ts). */
    bills?: import('../../../lib/plan/planBills').PlanBill[];
    /**
     * vNext: the person picked a date or chose a planning period. The draft's
     * end date is pre-seeded, so this is what tells "not answered" apart from
     * "a 4-week period they chose".
     */
    dateAnswered?: boolean;
    /** vNext: the bills question's answer; null/absent = not answered yet. */
    billsAnswer?: import('../../../lib/plan/planBills').BillsAnswer | null;
    /**
     * vNext: when the balance was stated (ISO). Set on every balance edit, or
     * to a statement's closing date when its closing balance is used. The
     * first-use scan explains history against this moment, not the save.
     */
    balanceAt?: string;
    /** v3 keeps the port's existing draft format, without reinterpreting old anchored drafts. */
    swipeVersion?: 3;
    swipeStartDate?: string;
    currencyConfirmed?: boolean;
    /** Swipe variant: card id → answer. Absent card = not answered yet. */
    swipeAnswers?: Record<string, SwipeAnswer>;
    /** Swipe variant: the end date and currency the answers were made for; a change clears them. */
    swipeFor?: { endDate: string; currencyCode: string };
    /** Email sign-up left the app waiting for the confirmation link. */
    signupAwaitingConfirm: boolean;
    /** Address the confirmation link was sent to, so a kill/resume can resend. '' = none. */
    signupEmail: string;
    /** Optional creator offer, kept through signup/email confirmation. */
    creatorCode?: string;
    /**
     * Optional "What should we call you?" typed on the save screen. Held with
     * the plan so it survives back/forward, an app kill and email confirmation,
     * and written to profiles.nickname (set_nickname RPC) only after a NEW
     * account's plan has saved. Never prefilled.
     */
    preferredName?: string;
    /**
     * botOnboarding: the Stash Bot chosen on the first screen, its name as typed and its
     * free shell colour (lib/stashBot/botIdentity.ts). Missing = not chosen yet (Bix, Mint).
     * Held with the plan so it survives back/forward and an app kill; the account gets it
     * after the plan saves (persistBotIdentity).
     */
    botName?: string;
    botColour?: string;
    /** Reviewed or typed expenses from the spend step. Missing = []. Never holds images. */
    spends?: PlanSpend[];
    /** True once the server has consumed (or refused) this draft's onboarding scan; hides the scan button for good. */
    spendScanUsed?: boolean;
    /**
     * Rows the onboarding scan returned that are still under review (no image
     * data). The scan is spent once they exist, so they are kept until Add or
     * close, and a resumed draft on the spend step reopens the review.
     */
    pendingSpendRows?: import('../../../lib/scanParsing').ScannedTransaction[];
    /** Every spend id ever handed to savePlan; lets a retry delete rows the student has since removed. */
    spendIdsSent?: string[];
    /** Set by handleBeforeAuth; the save screen auto-saves when a real session lands, even after a navigator remount. */
    autoSaveOnSignIn?: boolean;
    updatedAt: string; // ISO timestamp
}

/** Inputs to the pure maths. `today` is injected so tests and the sim are deterministic. */
export interface PlanMathInput {
    today: string; // YYYY-MM-DD
    balance: number | null; // null = not answered
    /** Money deliberately kept outside this plan. */
    protectedAmount?: number;
    /**
     * Home only: when the money left after counted bills can't hold all of
     * `protectedAmount`, keep only what fits and read £0, instead of a shortfall
     * (BUILD-PLAN.md step 2, decided 2 Nov 2026). Bills never shrink. Onboarding
     * leaves it off, so its "Change money kept aside" step still catches it.
     */
    shrinkProtected?: boolean;
    endDate: string; // YYYY-MM-DD
    dateMode: DateMode;
    payments: PlanPayment[];
    paymentsMode: PaymentsMode;
    /**
     * ISO code of the plan currency. Amounts are then rounded in its own
     * minor unit (OMR keeps 3 decimals). Absent = pennies, the old behaviour.
     */
    currencyCode?: string;
}

export type PlanResultKind = 'estimate' | 'shortfall' | 'missing';

export interface PlanResult {
    kind: PlanResultKind;
    days: number;
    /** days / 7, unrounded. */
    weeks: number;
    /** Unpaid payments due by endDate, including overdue entries, sorted by due. */
    paymentsInPeriod: PlanPayment[];
    /** Sum of paymentsInPeriod (informational, even when not counted). */
    dueInPeriod: number;
    /** What was actually subtracted (0 for 'none' / 'later'). */
    dueCounted: number;
    /** true when paymentsMode is 'later' — result must say "Before rent and bills". */
    beforeBills: boolean;
    /** balance - protectedAmount - dueCounted; null when balance is missing. */
    left: number | null;
    /** The part of protectedAmount actually taken off (less than it only when
     *  `shrinkProtected` shrank it to fit). Absent when balance is missing. */
    protectedCovered?: number;
    /** Whole units for min(7, days) remaining days; null for shortfall/missing. */
    weekly: number | null;
    /** Amount by which bills exceed the available plan money, else 0. */
    shortBy: number;
    /** Next unpaid counted payment, for the home card. */
    nextPayment: PlanPayment | null;
    /** floor(left / days) to the penny; null unless kind === 'estimate'. */
    daily?: number | null;
}

/** A payment the statement scan proposes; the student reviews before it is added. */
export interface FoundPayment {
    id: string;
    name: string;
    merchant: string;
    amount: number;
    /** Next due date YYYY-MM-DD, or null when the scan could not infer one. */
    due: string | null;
    kind: PaymentKind;
    /** Pre-ticked when due falls inside the period. */
    selected: boolean;
}

export interface StatementScanResult {
    fileName: string;
    bankName: string | null;
    found: FoundPayment[];
    /** Closing balance from the statement, if present, offered (never applied) as money today. */
    closingBalance: { amount: number; date: string | null } | null;
}

export type StatementScanErrorCode =
    | 'unreadable' // file could not be parsed
    | 'empty' // parsed, nothing recurring found (result still returned with found: [])
    | 'pro_required' // free allowance used up
    | 'busy' // 429 / transient
    | 'auth' // could not establish a session
    | 'unknown';

export class StatementScanError extends Error {
    code: StatementScanErrorCode;
    constructor(code: StatementScanErrorCode, message: string) {
        super(message);
        this.code = code;
    }
}

export const PLAN_TARGET_DAYS = 28;
export const PLAN_DRAFT_KEY = 'plan_draft_v1';
