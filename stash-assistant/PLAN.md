# Stash Assistant: WhatsApp prototype build plan

Written 8 Nov 2026 for an overnight build. An Opus session orchestrates; Sonnet
agents build the work packages (WPs); Opus reviews at the end. The paste-ready
prompt for that session is in `ORCHESTRATOR_PROMPT.md`.

---

## 1. What we are building and why

Stash stops being "an app you open" and becomes **an assistant you text**. The
whole relationship lives in one chat thread: welcome, budget, questions, daily
nudges, weekly review, goals.

The prototype proves the experience end to end on **real WhatsApp** (Twilio
sandbox), driven by **synthetic bank data** (bank linking isn't live yet), with a
**control panel** of buttons that simulate any moment in the user's week
(over budget, under budget, end of week, payday, and so on).

### The user flow

1. **Sign up (web page).** Name ("what should I call you?"), phone number,
   WhatsApp consent tick, then **Link your bank**. In the prototype, "link bank"
   opens a demo bank picker that loads one of the test personas (section 6).
2. **Stash reads the history (background, seconds).**
   - **Money in:** each income stream, how often (weekly, fortnightly,
     4-weekly, monthly, termly, irregular), whether it's fixed, varies, or is
     irregular, and when it usually lands.
   - **Money already spoken for:** bills, rent, subscriptions, debts, each with
     its own cycle (rent every 3 months, Apple Music monthly, a weekly
     subscription) and next due date.
   - **How they spend:** their categories, weekly average per category, top
     merchants.
   - **What it isn't sure about:** every uncertain item becomes a question,
     never a silent guess (section 4).
3. **Welcome message on WhatsApp.** Their weekly budget, about-a-day figure, the
   bills already taken care of, top spending categories, and one line on what
   Stash does. Then the first clarifying question.
4. **Clarifying questions,** one per message, numbered replies. Each answer
   updates the numbers and Stash says what changed.
5. **The ongoing rhythm (deliberately light):**
   - **Weekly review** (Sunday 18:00): how the week went, what they can spend
     next week, one insight.
   - **Over-budget alert** (as it happens, at most once a day): "you went over
     today's amount", plus the new daily figure.
   - **End-of-day rebalance** (20:30, only on days they went over, or for daily
     reminder users): the new per-day amount for the rest of the week.
   - **Daily morning reminder** (08:30): **opt-in only**, off by default, turned
     on and off by texting ("daily on", "daily off").
   - **Goals in chat:** "save £400 for a holiday by March" → Stash works out
     the weekly amount, shows what it does to the budget, asks to confirm.
   - **Ask anything:** "what can I spend today?", "I spent £12 on lunch"
     (cash), "how am I doing?", "what's coming out this week?".

### Non-negotiable product rules

1. **Never assume when unsure. Ask.** Low-confidence items are not counted
   silently; they're disclosed and asked about (section 4).
2. **The LLM never invents a number.** Every figure comes from the deterministic
   engine. A guard rejects any reply containing a number that isn't in the
   context it was given, and falls back to a template (section 7.3).
3. **Simple and not too much.** At most one question per message; at most one
   proactive message a day besides the over-budget alert; quiet hours 21:30 to
   08:00; nothing daily unless they opted in.
4. **The design bar applies to chat too** (`docs/design/PRINCIPLES.md`): say one
   thing, in their words, only when it helps. No jargon ("bills already taken
   care of", not "committed obligations"). Every message ends with the one thing
   they can do next, if anything.
5. **Kind tone.** No shame words. "You went £14 over today" not "you overspent".

---

## 2. Scope of tonight's prototype

**In scope**
- Standalone Node + TypeScript service in this folder.
- Analysis engine (income, recurring, categories, spending, questions).
- Budget engine (weekly budget, daily allowance, over-budget, rebalance,
  weekly review, goals).
- Conversation brain (intent parsing, state, replies, LLM with number guard,
  rule-based fallback so it works with no API key).
- WhatsApp transport via Twilio sandbox + a local WhatsApp-style simulator that
  shows the same thread (works with no Twilio credentials).
- Web onboarding page, chat simulator, control panel with scenario buttons,
  "under the hood" panel showing what Stash believes about the user.
- Virtual clock + scheduler so time-based messages can be triggered on demand.
- Unit tests, golden transcript tests, a scripted end-to-end demo run.

**Out of scope tonight**
- Real bank linking, real user data, the production Supabase project, the
  Expo app, edge functions, OTA, App Store, RevenueCat, PostHog.
- SMS/iMessage (planned in section 12; the transport interface allows it).
- WhatsApp Business API templates/approval (needed for production only).

---

## 3. Architecture

```
web/onboard.html ──POST /api/onboard──┐
web/chat.html (simulator + panel) ────┤        ┌──────────────┐
Twilio webhook /webhooks/twilio ──────┼──────▶ │ brain/router │──▶ copy/ (templates)
                                      │        └──────┬───────┘        │
scheduler (virtual clock ticks) ──────┘               │                ▼
                                                      ▼         transport/ (twilio | simulator)
                                              engine/ (pure, deterministic)       │
                                                      ▲                            ▼
                                              store/ (JSON file)        outbox → SSE → chat.html
```

- **engine/** is pure functions over plain data, no I/O, no clock reads (time is
  passed in). This is the part that later ports into the app/Supabase.
- **brain/** decides what to say. Numbers come from engine; words from copy
  templates or the LLM (guarded).
- **transport/** sends. Every outbound message is also written to the outbox and
  pushed to the simulator over SSE, so the simulator always mirrors WhatsApp.
- **scheduler/** runs on the virtual clock. Advancing the clock fires whatever
  would have fired in that window (morning reminder, end-of-day, weekly review).

### Stack (pin exact versions, `npm install --save-exact`, only inside this folder)
- Node 22 (installed: v22.23.1), TypeScript 5.9, ESM.
- `fastify` (HTTP) + `@fastify/static` + `@fastify/formbody`.
- `vitest` for tests, `tsx` to run.
- `zod` for validating LLM JSON and API bodies.
- No Twilio SDK: call the REST API with `fetch` + basic auth, and verify webhook
  signatures ourselves (HMAC-SHA1 of full URL + sorted POST params, base64,
  keyed with the auth token). Verify the details against Twilio's docs.
- Web pages: plain HTML/CSS/JS, no build step, no framework.
- LLM: Gemini REST (`GEMINI_API_KEY`; take the model id from
  `supabase/functions/_shared/geminiModel.ts` `DEFAULT_GEMINI_MODEL`). Behind an
  `LlmClient` interface with a rule-based fallback used when no key is set and
  in all tests.

### Folder layout

```
stash-assistant/
  PLAN.md  ORCHESTRATOR_PROMPT.md  README.md  REPORT.md (written at the end)
  package.json  tsconfig.json  vitest.config.ts  .env.example  .gitignore
  src/
    types.ts                 # THE contracts (section 5). WP0 writes it; others import it.
    money.ts                 # pence helpers, formatting (£1,234 / £4.50)
    clock.ts                 # virtual clock (Europe/London)
    fixtures/  personas.ts  generate.ts  merchants.ts
    engine/    normalise.ts  categorise.ts  cadence.ts  income.ts  recurring.ts
               spending.ts  questions.ts  answers.ts  budget.ts  day.ts
               week.ts  goals.ts  analyse.ts (entry: history -> Analysis)
    copy/      format.ts  messages.ts  (one function per OutboundKind)
    brain/     intents.ts  rules.ts  llm.ts  gemini.ts  guard.ts  router.ts  context.ts
    transport/ twilio.ts  simulator.ts  outbox.ts  index.ts
    scheduler/ scheduler.ts  scenarios.ts
    store/     store.ts      # JSON file in data/, in-memory cache
    server/    index.ts  routes.ts  sse.ts
  web/  onboard.html  chat.html  app.js  styles.css
  test/ *.spec.ts  golden/*.md      # NOT named __tests__ (root jest would pick it up)
  data/                     # gitignored runtime state
  out/                      # gitignored demo transcripts/screenshots
```

### Keeping it out of the app build (only allowed root edits)
- Root `tsconfig.json`: add `"stash-assistant/**"` to `exclude`.
- Root `eslint.config.js`: add `"stash-assistant/**"` to the first `ignores`.
- Tests live in `stash-assistant/test/*.spec.ts`, so root jest's
  `**/__tests__/**` never matches them. Verify with
  `npx jest --listTests | grep stash-assistant` (must print nothing).
- No other file outside `stash-assistant/` changes. The final review checks
  `git diff --stat origin/main -- . ':!stash-assistant'` shows only those two.

### Don't import app code
App modules pull in React Native and the Supabase client. Port the pure bits by
copying, with a header comment `// Ported from <path> @ <origin/main sha>`.
Worth porting: `moveToPreviousWorkingDay` (utils/payCycle.ts),
`weeklyFromMonthly`/`budgetPace` (lib/budgetPeriod.ts), merchant patterns
(supabase/functions/_shared/merchantCategoryRules.ts), the 10 categories
(constants/Categories.ts). Note the app's `SubscriptionCycle` has no quarterly
or termly cycle; ours does.

---

## 4. "Ask, don't assume": the uncertainty system

Every detected item (income stream, obligation, category assignment) carries a
`confidence` in 0..1 and `reasons: string[]`.

| Confidence | Treatment | How it reads to the user |
|---|---|---|
| ≥ 0.80 | Counted. Stated as fact, correctable. | "Salary from ACME: £2,140 monthly, around the 28th" |
| 0.50–0.79 | **Not counted yet.** Ask a yes/no with our best guess. | "Is the £650 to J SMITH each month your rent? 1 Yes 2 No" |
| < 0.50 | **Not counted.** Ask an open, numbered question. | "What's the £45 from PAYPAL each month? 1 Income 2 Paying me back 3 Something else" |

"Not counted" is conservative in both directions: uncertain **income is left
out** of the budget, uncertain **outgoings are set aside** if they look like
bills. The welcome message says so plainly: "I haven't counted the £200 from
J SMITH yet. Question below." Questions never block the budget; it's provisional
until answered, and each answer recomputes and tells them the change ("Got it.
Your week is now £214, up £46.").

### What always raises a question
1. Person-to-person money **in** (could be income, someone paying back, a gift).
2. Person-to-person money **out** on a cycle (rent? paying someone back? savings?).
3. A recurring charge whose amount changed > 15% (price rise, or two things?).
4. A credit that could be a refund (from a merchant they paid in the last 60 days).
5. Irregular or variable income: "Your Deliveroo pay changes a lot. I'll plan
   on £180 a week, your quieter weeks. OK? 1 Yes 2 Use a different amount".
6. Only 2 sightings of a possible cycle (e.g. a possible quarterly bill).
7. An expected recurring payment that didn't show up (cancelled?).
8. Likely duplicate subscriptions (two music services).
9. A merchant we can't categorise that's ≥ 5% of their spending.
10. A large one-off (> 25% of monthly income): "Was the £900 to CURRYS a one-off?"

### Asking rhythm
- Rank by **budget impact** (£/week the answer could move the budget).
- Onboarding: up to 3, one per message; the next is sent only after an answer.
- Remaining questions are queued; at most one a day, attached to a message we
  were already sending (never a standalone ping), never in quiet hours.
- Every question has numbered options **and** accepts free text; free text goes
  through the intent parser, and if still unclear Stash asks once more in
  simpler words, then offers "skip".
- Answers are stored as rules ("J SMITH credits = paying back") so the same
  thing is never asked twice.

---

## 5. Contracts (`src/types.ts`)

WP0 writes this file exactly; every other WP imports from it and does not
change it without the orchestrator's say-so. All money is **integer pence**.
All dates are ISO strings; days are `YYYY-MM-DD` in Europe/London.

```ts
export type Pence = number;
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
  category?: Category;      // set by engine/categorise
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
  | 'unknown_merchant' | 'large_one_off';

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
  meaning: 'income' | 'payback' | 'gift' | 'rent' | 'bill' | 'savings' | 'one_off' | 'ignore' | 'category';
  category?: Category;
  weeklyEstimate?: Pence;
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
  tz: 'Europe/London';
  dailyReminders: boolean;  // default false
  paused: boolean;          // STOP/PAUSE
  consentAt: IsoTime;
  joinedAt: IsoTime;
}

export type OutboundKind = 'welcome' | 'question' | 'answer_ack' | 'daily_reminder'
  | 'over_alert' | 'eod_rebalance' | 'weekly_review' | 'goal_confirm' | 'goal_update'
  | 'bill_heads_up' | 'income_landed' | 'reply' | 'system';

export interface OutboundMessage {
  id: string; userId: string; kind: OutboundKind; text: string;
  at: IsoTime;              // virtual clock time
  delivery?: { channel: 'whatsapp' | 'simulator'; ok: boolean; providerId?: string; error?: string };
}

export interface InboundMessage {
  id: string; userId: string; text: string; at: IsoTime; channel: 'whatsapp' | 'simulator';
}

export type Intent =
  | { type: 'answer'; questionId?: string; optionKey?: string; freeText?: string }
  | { type: 'spend_today' } | { type: 'week_status' } | { type: 'upcoming_bills' }
  | { type: 'log_spend'; amount: Pence; label?: string; category?: Category }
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
}

export interface ChatContext {
  profile: Profile;
  week: WeekPlan;
  day: DayState;
  goals: Goal[];
  pendingQuestion?: Question;
  allowedNumbers: string[]; // every formatted figure the reply may mention
  recent: { from: 'user' | 'stash'; text: string }[]; // last 8 turns
}
```

---

## 6. Test data: personas (`src/fixtures/`)

Deterministic generator (`generate.ts`, seeded PRNG, no `Math.random`), 12 months
of history ending on the virtual "today". UK merchants, realistic descriptions
(`TESCO STORES 3317`, `TFL TRAVEL CH`, `APPLE.COM/BILL`, `UBER *EATS`), weekends
busier, card spend 0–4 a day. Each persona file lists its **expected** analysis
(streams, cycles, questions) so tests assert against it.

| Persona | Money in | Spoken for | Built-in ambiguity (must produce questions) |
|---|---|---|---|
| **Sam, 26, salaried** | ACME LTD £2,140 monthly, last working day | Rent £850 monthly (to LANDLORD LTD), Three £18, Apple Music £10.99, PureGym £24.99, Council tax £118 monthly, Netflix | £200 from J SMITH most months (p2p_in). Netflix rose £10.99→£12.99 (amount_changed). |
| **Priya, 20, student** | Student loan (SLC) 3× a year (Sep/Jan/Apr); parents £50 weekly (standing order, "MUM"); café job fortnightly, £140–£260 | Rent £1,650 **quarterly**; Spotify Student £5.99; Apple Music Student £5.99; a **weekly** £2.99 app subscription; phone £10 | Café pay varies (variable_income). Two music services (duplicate_sub). |
| **Jay, 31, gig worker** | Deliveroo + Uber payouts weekly, £90–£520, some weeks none | Car insurance £68 monthly, phone £25, Klarna £33 fortnightly ×6 (debt, ends) | Irregular income (variable_income). £300 from K AHMED twice (few_sightings / p2p_in). A refund from ASOS (maybe_refund). |
| **Alex, 34, mixed** | Salary £3,050 four-weekly (13×/yr, not monthly!) | Mortgage £1,120 monthly, energy, broadband £32, yearly AA £159 (one sighting) | £650 out to R JONES monthly (p2p_out: rent share? savings?). £900 CURRYS one-off (large_one_off). Disney+ stopped two months ago (missing_payment). |

Persona selector on the onboarding page: "Demo bank (test data)" then pick one.
The owner's real number receives messages, but the bank data is always a persona.

---

## 7. The conversation brain (`src/brain/`)

### 7.1 Routing an inbound message
1. Load profile + state. If `paused` and text isn't "resume"/"start", reply once
   "I'm paused. Text RESUME to start again." then stay quiet.
2. **Rules parser first** (`rules.ts`, deterministic, covers 90% of demo
   traffic): numbered replies (`1`, `2`, "yes", "no") to the pending question;
   "daily on/off"; "stop/pause/resume"; "what can i spend (today)"; "how am i
   doing"; "bills/what's coming out"; money amounts ("spent £12 on lunch",
   "£4.50 coffee"); goal phrases ("save £400 for a holiday by march");
   "help"; "why/how did you work that out".
3. If rules confidence < 0.7 and an LLM key is set → `llm.classify` (JSON output,
   validated with zod against `Intent`). Still < 0.6 → ask a short "Did you
   mean…?" with 2 numbered options, never act on a guess. This is the "don't
   assume" rule applied to chat.
4. Execute intent → engine → `copy/` template → transport.
5. For open questions ("can I afford a £60 jacket?") use `llm.reply` with the
   `ChatContext`, then the guard.

### 7.2 Multi-turn flows (state in the store)
- **Pending question:** at most one `asked` question at a time.
- **Goal creation:** missing pieces are asked one at a time (name → amount →
  date, date optional: "No rush? Reply SKIP"). Then `goal_confirm`: "£400 by
  14 Mar is £21 a week. Your week goes from £230 to £209. 1 Yes, start it
  2 Make it smaller 3 Cancel". Only `confirm` activates.
- **Under-budget leftover:** weekly review offers "Move the £32 you didn't
  spend into Holiday? 1 Yes 2 Keep it" (only if a goal exists).

### 7.3 The number guard (`guard.ts`), must have tests
Extract every number/money token from an LLM reply (`£12`, `12.50`, `12%`,
`3 days`). Each must appear in `ctx.allowedNumbers` (formatted figures from the
engine) or be a small count ≤ 7. Any miss → discard the reply and use the
template for that intent, or "Good question. Here's what I know: <week_status
template>". Also reject replies > 600 characters, containing more than one
`?`, or mentioning investing, crypto, loans, credit cards or tax advice
(reply: "I can't advise on that, but I can show you what you've got to spend.").
Log every rejection to `out/guard.log` for the review.

### 7.4 LLM system prompt (in `prompt.ts`, shared by the OpenAI, Claude and Gemini clients, kept short)
"You are Stash, a friendly money assistant people text on WhatsApp or iMessage.
British English, and the currency the CONTEXT figures use (£ or ₦).
Use ONLY the figures in CONTEXT; never calculate new ones. Answer first in 1-2
short sentences, under 35 words, like a text from a mate: no lists, no recap, no
sign-off, at most one question. knownAboutUser is what they told you before: use
it only when it helps, in a few words, never "I remember". Never give investment,
credit or tax advice. If you're unsure what the user means, ask them."
Temperature 0.3. (Shortened 9 Nov 2026: the owner wants very short texts. The
guard also keeps whole sentences up to 40 words and drops the rest.)

### 7.5 Memory (added 9 Nov 2026, `brain/memory.ts`)
Every text is read, with no model call, for two things only:
- **Plans with a day** that will cost money ("going out Friday", "drinks tmrw",
  "gig this weekend"). Stash says when it will be back ("I'll text you Thu
  evening"), then at 18:00 the day before sends the usual amount for that day
  and a one-off stretch paid for by the other days (each keeps at least 60% of
  a normal day; bills and goals are never touched). A plan for today, or for
  tomorrow after 18:00, gets the figures straight away. A Monday plan rides on
  the Sunday review. "Not going anymore" takes it off.
- **Lasting facts** from a short whitelist (student, works shifts, has a job,
  drives, has a pet, lives at home / rents). "Just got back from uni" saves
  "University student", not the trip. Nothing sensitive can be stored: there
  is no pattern for it. Other people's plans, questions, habits and past
  spending are skipped.
"what do you remember?" lists it; "forget that" / "forget the party" /
"forget everything" removes it. The LLM sees the list as `knownAboutUser`.
Timeouts 8s; on timeout use the template. Tests never call the network.

---

## 8. The money engine (`src/engine/`)

### 8.1 Detection
- **Normalise keys:** uppercase, strip card numbers/refs/dates/trailing digits,
  `UBER *EATS 8H2K` → `UBER EATS`; alias table in `fixtures/merchants.ts`.
- **Exclude** own-account transfers (`transfer_own`) and refunds from income.
- **Cadence** (`cadence.ts`): need ≥ 2 sightings (≥ 3 for weekly/fortnightly).
  Median interval → band: weekly 6–8 d, fortnightly 13–15, four_weekly 27–29
  **and** day-of-month drifts, monthly 28–31 or same day-of-month ±3 (after
  working-day adjustment), quarterly 85–97, termly = 3 per year at SLC-style
  gaps (or payer key matches `SLC|STUDENT LOAN`), yearly 355–375. Regularity =
  share of intervals inside the band. Neither → `irregular`.
- **Confidence** = `0.35·regularity + 0.25·amountStability + 0.2·min(1, sightings/4)
  + 0.2·recency`, where amountStability = `1 − min(1, CV/0.35)` and recency = 1
  if last seen within 1.5× the interval else 0. Known-merchant match (e.g.
  `APPLE.COM/BILL`, `SPOTIFY`, `SLC`) adds 0.1 (cap 1). P2P counterparties cap
  at 0.6 so they always ask. Document and unit-test this formula.
- **Income pattern:** fixed (CV < 0.05), variable (0.05–0.35 with a cadence),
  irregular (no cadence or CV > 0.35).
- **Income weekly estimate** (conservative): fixed → `typical × perYear / 52`;
  variable → 25th percentile of payments × perYear / 52; irregular → median of
  the last 12 weekly totals (zero weeks included) × 0.9. Student loan →
  each payment spread over the weeks until the next one is expected.
- **Obligation kinds:** housing (rent/mortgage/landlord/letting keywords, or
  largest monthly P2P/standing order ≥ 20% of income, as a *question*), bill
  (energy, water, council tax, phone, broadband, insurance), subscription
  (known digital services list), debt (Klarna, Clearpay, PayPal Pay in 3,
  loans; track remaining payments), savings (to own savings pots → not spending).
- **Categorise** each card txn (ported merchant rules + alias table); unmatched
  → `Other` with low confidence, eligible for `unknown_merchant`.
- **Spending profile:** discretionary = money out minus obligation payments,
  own transfers and savings. Weekly average per category over the last 8 full
  weeks. Top 3 categories feed the welcome and weekly review.

### 8.2 Weekly budget (`budget.ts`)
```
incomeWeekly      = Σ weeklyEstimate of counted income streams
obligationsWeekly = Σ weeklyEquivalent of counted obligations
                    (quarterly rent £1,650 → £1,650 × 4 / 52 = £126.92 set aside each week)
goalsWeekly       = Σ weeklyContribution of active goals
buffer            = round(5% of incomeWeekly)
budget            = max(0, floor_to_£1(incomeWeekly − obligationsWeekly − goalsWeekly − buffer))
```
- Week = Monday 00:00 to Sunday 23:59 Europe/London. The week's budget is fixed
  at the start of the week (answers mid-week recompute and say so).
- Joined mid-week → `available = budget × daysLeftIncludingToday / 7`, `prorated`.
- `tight` when budget < 60% of their usual discretionary week → welcome says
  "Tighter than you usually spend (about £X a week). I'll help you stretch it."
- `shortfall` when income doesn't cover bills + goals → budget £0, no blame,
  and a question: "Your bills come to more than I can see coming in. Is there
  money I'm missing? 1 Yes 2 No, it's tight right now".
- `billsThisWeek` lists obligations due Mon–Sun (for heads-up and review).

### 8.3 Daily (`day.ts`)
```
allowanceToday = max(0, floor((budgetAvailable − spentBeforeToday) / daysLeftIncludingToday))
overToday      = spentToday > allowanceToday
overWeek       = spentBeforeToday + spentToday > budgetAvailable
tomorrowDaily  = max(0, floor((budgetAvailable − spentThroughToday) / daysLeftAfterToday))
```
Logged cash spends (`cash_manual`) count. Obligation payments don't.

### 8.4 Triggers (`scheduler.ts` on the virtual clock)
| Message | When | Rule |
|---|---|---|
| `over_alert` | a new txn makes `overToday` true | once per day; a second one only if `overWeek` flips true |
| `eod_rebalance` | 20:30 | only if they went over today, or have daily reminders on |
| `daily_reminder` | 08:30 | opt-in only; includes bills due today/tomorrow |
| `weekly_review` | Sunday 18:00 | always (unless paused); also creates next week's plan |
| `bill_heads_up` | 2 days before a bill ≥ 25% of the weekly budget | folded into the next message if one is due within 6h |
| `income_landed` | income txn arrives | only if variable/irregular and differs > 20% from estimate |
| queued question | piggybacks on any of the above | max 1/day |
Quiet hours 21:30–08:00: nothing proactive; `over_alert` waits until 08:00 and
merges into that morning's message. Max one proactive message per day besides
`over_alert` (merge rather than send two).

### 8.5 Weekly review contents
Spent vs budget ("£198 of £230, £32 left"), streak if under ("2 weeks in a
row"), the top category with change vs their usual ("Food £74, £10 more than
usual"), next week's figure and what's due next week, one optional prompt
(leftover → goal, or a queued question). Under 700 characters.

### 8.6 Goals (`goals.ts`)
`weeklyContribution = ceil_to_£1((target − saved) / weeksUntil(targetDate))`; no
date → suggest 10% of the budget and say how long that takes. If the
contribution would leave budget < 50% of their usual discretionary week, say so
and offer a later date. Progress shown in weekly review.

---

## 9. Copy (`src/copy/`)

One pure function per `OutboundKind`, input = engine output, output = text.
WhatsApp formatting: `*bold*` for the one headline figure, plain lines, a few
emojis as icons (category emojis from constants/Categories.ts), no tables.
Money: whole pounds ≥ £10 (`£260`), pence under £10 (`£4.50`). Dates: "Fri 14
Nov". Limits: welcome ≤ 1,000 chars, others ≤ 600, one `?` max.

**Welcome (Sam). Figures follow section 8.2 for Sam: income £493.85/wk − set aside £238.84 − buffer £24.69 = £230. WP4 tests should reproduce them:**
```
Hey Sam 👋 I'm Stash. I've read your last 12 months so you don't have to.

*You've got £230 to spend this week*
That's about £32 a day, Mon to Sun.

💼 Money in: ACME LTD £2,140 monthly, around the 28th
🏠 Already taken care of (£239 a week set aside):
Rent £850, Council tax £118, PureGym £25, Three £18, Netflix £12.99, Apple Music £10.99

Where it usually goes:
🍔 Food £64 a week · 🚆 Transport £31 · 🛍️ Shopping £28

Each Sunday I'll tell you how your week went and what you've got next.
Text me anytime, like "what can I spend today?" or "I spent £12 on lunch".
```
**Question (separate message, straight after):**
```
One thing so I get this right (1 of 2):
You get about £200 from J SMITH most months. What is it?
1 Part of my income
2 Someone paying me back
3 Something else
```
**Over alert:** "Heads up: (Monday) today's £47 is £15 over your £32 for today. No stress.
You've got £183 left for the week, about £30 a day from tomorrow."
**End of day:** "Today: £47. Your new daily amount is *£30* for the next 6 days."
**Daily reminder:** "Morning Sam ☀️ *£33 to spend today.* £168 left this week.
Three £18 goes out tomorrow."
**Weekly review:** "Your week: *£198 of £230* 🎉 £32 left, 2 weeks in a row.
Food was £74, £10 more than usual. Next week: *£230*, about £32 a day. Rent
£850 goes out Mon 1 Dec. Move the £32 into Holiday? 1 Yes 2 Keep it".

Golden copy tests assert structure (headline present, ≤ limits, one `?`, no
banned words) rather than exact wording, plus exact snapshots for the four
personas' welcome messages.

---

## 10. Transport, web pages and the control panel

### 10.1 Transports
- `simulator` always runs: appends to the outbox, pushes over SSE.
- `twilio` runs when `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`,
  `TWILIO_WHATSAPP_FROM` are set: POST to
  `https://api.twilio.com/2010-04-01/Accounts/{SID}/Messages.json` with
  `From=whatsapp:+…`, `To=whatsapp:+…`, `Body`. Webhook `POST /webhooks/twilio`
  (form-encoded `From`, `Body`), signature verified, replies sent through the
  REST API (not TwiML) so every reply also lands in the outbox. Outbound to
  WhatsApp is suppressed for any number other than `ALLOWED_WHATSAPP_NUMBERS`
  (comma list), so a test can never text a stranger.
- Sandbox limits to design around (verify against current Twilio docs): the
  user must first text the join code; free-form messages only within 24h of the
  user's last message; sandbox membership expires after a few days. The control
  panel shows "WhatsApp session: open / closed (text the sandbox to reopen)"
  using the last inbound time.
- Public URL for the webhook: `cloudflared tunnel --url http://localhost:4400`
  (not installed; `brew install cloudflared`). `npm run tunnel` prints the URL
  to paste into the Twilio sandbox "When a message comes in" field.

### 10.2 Pages (served at `http://localhost:4400`)
- `/` **onboarding** (`onboard.html`): name, phone (E.164 hint), WhatsApp consent
  tick, one primary button **Link your bank** → persona picker → **Start**.
  Follows PRINCIPLES.md (one primary action, bottom; plain words).
- `/chat` **simulator + control panel** (`chat.html`), three columns on desktop,
  stacked on mobile:
  1. **Phone**: WhatsApp-style thread (green/white bubbles, ticks, timestamps on
     the virtual clock), input box that sends as the user. Mirrors what the
     real phone receives. Internal-only look; this page is never published.
  2. **Scenarios**: big buttons (below), current virtual time, user picker,
     "send to my real WhatsApp" toggle, session status.
  3. **Under the hood**: income streams, obligations, categories, week plan,
     today's state, questions queue, goals, guard rejections. Shows confidence
     and status chips so you can see *why* Stash said what it said.

### 10.3 Scenario buttons (`scenarios.ts`)
Each scenario **changes the world** (injects transactions, moves the clock,
sends a user message) and lets the normal engine + scheduler produce whatever
messages follow. No scenario hard-codes Stash's reply text; that's what makes
the demo honest.

| Button | What it does |
|---|---|
| Welcome | Fresh onboarding for the chosen persona: analyse, welcome, first question |
| Answer questions for me | Sends the "expected" answer to each pending question, in turn |
| Normal day | Adds 2–3 typical spends under today's allowance, then jumps to 20:30 |
| Go over today | Adds a spend that pushes today over → `over_alert` |
| Blow the week | Adds spends past the weekly budget → alert + gentle plan |
| End of day | Jumps to 20:30 today → `eod_rebalance` if due |
| Morning | Jumps to 08:30 tomorrow → `daily_reminder` if opted in |
| Daily reminders on / off | Sends "daily on" / "daily off" as the user |
| Under-budget week | Light spending Mon–Sat, jumps to Sun 18:00 → review + leftover → goal offer |
| Over-budget week | Heavy spending, jumps to Sun 18:00 → review with next week's plan |
| End of week | Jumps to Sun 18:00 with whatever happened |
| Payday | Lands the next expected income txn |
| Pay lower than usual | Variable/gig income lands 40% low → `income_landed` + recompute |
| Bill coming up | Moves the clock to 2 days before the biggest bill → heads-up |
| New subscription | Adds a new recurring charge (2nd sighting) → question |
| Price rise | Bumps a subscription 20% → question |
| Mystery money | Adds an unknown P2P credit → question |
| Set a goal | Sends "I want to save £400 for a holiday by March" |
| Log cash | Sends "spent £8 cash on a haircut" |
| Ask a question | Sends "can I afford a £60 jacket this week?" (LLM + guard path) |
| Pause / Resume | Sends STOP / RESUME |
| +1 day / +1 week | Advances the clock, firing everything due in between |
| Reset | Wipes `data/` for this user |

### 10.4 HTTP API
`POST /api/onboard {name, phone, personaId, consent}` · `POST /api/sim/inbound
{userId, text}` · `POST /webhooks/twilio` · `GET /api/users` ·
`GET /api/users/:id/state` · `GET /api/users/:id/thread` ·
`POST /api/scenario {userId, scenario}` · `POST /api/clock {set?|advanceMinutes?}`
· `POST /api/reset {userId?}` · `GET /api/stream` (SSE: messages + state changes).

---

## 11. Work packages and build order

Each WP: owner agent, files it may write (no others), what "done" means. Agents
write tests alongside code. Nobody edits `src/types.ts` except WP0/orchestrator.

**Wave 0 (orchestrator, serial, ~30 min)**
- **WP0 Scaffold & contracts.** Worktree, `package.json` (scripts: `dev`,
  `start`, `test`, `typecheck`, `e2e`, `tunnel`), `tsconfig.json` (strict),
  `vitest.config.ts`, `.gitignore` (`data/ out/ .env node_modules/`),
  `.env.example`, `src/types.ts` exactly as section 5, `src/money.ts`,
  `src/clock.ts`, store skeleton, the two root exclusions. Done: `npm run
  typecheck` and an empty `npm test` pass; root `npx tsc --noEmit -p .` unaffected.

**Wave 1 (parallel, Sonnet ×4)**
- **WP1 Fixtures** → `src/fixtures/**`, `test/fixtures.spec.ts`. Four personas,
  seeded generator, expected-analysis blocks. Done: deterministic (same seed →
  identical output), 12 months, every ambiguity in section 6 present.
- **WP2 Detection** → `engine/normalise|categorise|cadence|income|recurring|spending.ts`
  + specs. Done: on each persona, detects every expected stream/obligation with
  the right cadence and pattern; Alex's salary is `four_weekly` not monthly;
  Priya's rent is `quarterly`, her app sub `weekly`; confidence formula tested.
- **WP3 Budget, day, week, goals** → `engine/budget|day|week|goals.ts` + specs.
  Works from hand-built `Analysis` objects (doesn't wait for WP2). Done: every
  formula in 8.2–8.6 has worked-example tests incl. prorating, shortfall, tight,
  negative remaining, DST week (late Oct), month-end payday on a weekend.
- **WP4 Copy** → `src/copy/**` + specs. Works from hand-built engine outputs.
  Done: one function per `OutboundKind`, limits enforced by tests, banned-words
  test, examples in section 9 reproduced from matching inputs.

**Wave 2 (parallel, Sonnet ×4, after wave 1 is merged and green)**
- **WP5 Questions & answers** → `engine/questions.ts|answers.ts|analyse.ts` + specs.
  Done: each persona yields exactly its expected question kinds, ranked by
  impact; applying an answer creates an `AnswerRule`, re-running `analyse()`
  never re-asks it, and the week plan changes accordingly.
- **WP6 Brain** → `src/brain/**` + specs. Rules parser, Gemini client
  (fetch, timeout, zod), number guard, router, multi-turn goal flow.
  Done: rules parser table-tested on ≥ 60 phrasings; guard tests (invented
  number rejected, allowed numbers pass, two `?` rejected, advice topics
  rejected); router works with `LlmClient` = fake.
- **WP7 Transport & server** → `src/transport/**`, `src/server/**`, `src/store/**`
  + specs. Done: Twilio signature verify tested against a known vector from
  Twilio's docs; allow-list blocks other numbers; SSE works; all API routes.
- **WP8 Web** → `web/**`. Done: onboarding → chat works in a browser; panel
  buttons call the API; thread updates live; usable at 375px wide.

**Wave 3 (Sonnet ×1, then orchestrator)**
- **WP9 Scheduler, scenarios, e2e** → `src/scheduler/**`, `test/e2e.spec.ts`,
  `test/golden/**`, `scripts/demo.ts`. Done: every button in 10.3 works via the
  API; `npm run e2e` runs a scripted week for each persona (welcome → answers →
  normal day → over → end of day → morning (daily on) → goal → end of week) and
  writes `out/demo-<persona>.md` transcripts; golden tests check anti-spam rules
  (quiet hours, ≤ 1 proactive/day, ≤ 1 question/message).

**Wave 4: Opus review (section 13), fixes, `REPORT.md`.**

Integration rule between waves: orchestrator merges, runs `npm run typecheck &&
npm test` inside `stash-assistant/`, checks `git diff --stat` and
`git diff origin/main -- package.json package-lock.json` (must be empty: root
deps untouched), commits that WP, then starts the next wave.

---

## 12. After the prototype (not tonight)

1. **Closed beta (10–20 people):** move from sandbox to a WhatsApp Business
   number (Twilio or Meta Cloud API). Weekly review, morning reminder and alerts
   start outside the 24h window, so they need **approved utility templates**
   (with variables for the figures); costs are per message/conversation. Check
   Meta's WhatsApp Business/Commerce policy on financial services first.
2. **Real data:** plug bank linking (in progress) into `engine/analyse()` via a
   `Txn` adapter. The engine is already pure, so it can run in a Supabase edge
   function or in the app.
3. **Production home:** Supabase tables (profiles, assistant_threads, questions,
   rules, goals, outbound log), pg_cron for the schedule, edge functions for the
   webhook and sender, reusing the existing project. New migration names checked
   against the live DB, never `supabase db push`.
4. **More channels:** SMS via the same `Transport` interface; iMessage via Apple
   Messages for Business (needs Apple approval).
5. **App's role:** onboarding, bank linking, settings, a read-only "your week"
   view; the chat does the rest.
6. **Measure:** activation = answered first question; retention = replies in
   week 2; did weekly spending land under budget more often than in the app.

Open decisions (defaults chosen so tonight isn't blocked): assistant name
(**Stash**; Solon is the voice persona), week starts **Monday**, review **Sunday
18:00**, buffer **5%**, daily reminder **08:30**, end of day **20:30**.

---

## 13. Final review checklist (Opus, wave 4)

Run, don't trust summaries:
1. `cd stash-assistant && npm ci && npm run typecheck && npm test && npm run e2e`;
   read the exit codes directly (no `| tail`).
2. `git diff --stat origin/main -- . ':!stash-assistant'` → only root
   `tsconfig.json` + `eslint.config.js`. Root `npx jest --listTests | grep
   stash-assistant` → empty. Root `package.json`/lockfile unchanged.
3. Read every `out/demo-*.md`. For each message: is it understood at a glance?
   One question max? Any number that isn't explained? Any assumption made where
   it should have asked? Any message the user would find too much?
4. "Ask, don't assume" audit: for every persona ambiguity in section 6, show
   the question it produced and that the item was not silently counted.
5. Number guard: run `test/guard.spec.ts`; read `out/guard.log` from the e2e.
6. Arithmetic spot-check by hand: one persona's weekly budget from its listed
   streams/obligations; one over-budget day's rebalance.
7. Security: no secrets committed (`git grep -nE 'AC[0-9a-f]{32}|AIza'`),
   `.env` gitignored, webhook rejects bad signatures, allow-list enforced, no
   network calls in tests.
8. Click every scenario button in the browser (preview tooling), screenshot the
   chat after each into `out/screens/`.
9. If Twilio creds exist: send the welcome to the owner's WhatsApp and reply
   "1"; record what arrived. If not, say so; don't mark WhatsApp as verified.
10. Write `REPORT.md`: what works, what doesn't, how verified (commands +
    outputs), screenshots, guard log summary, and the owner's 5-minute morning
    walkthrough.
