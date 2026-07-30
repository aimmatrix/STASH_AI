# STASH AI — "Works Without a Paycheck" Build Prompts
**Date:** 2026-07-28 · **Owner:** Ammad · **Purpose:** Self-contained prompts to feed to AI build agents (Cursor / Claude), one per feature. Paste **Section 0** at the top of every agent prompt, then the feature prompt.

**The mission behind all 9 prompts:** STASH is the money app for Gen Z — including people with NO regular income (students, pocket money, gig drops, "money just appears sometimes"). Every budgeting app assumes a salary. STASH must work — and feel like it was designed for — someone with £120 that needs to last 11 days.

**Recommended build order & dependencies:**
1. Prompt 1 (Income Mode) — foundation, everything reads from it
2. Prompt 2 (Make It Last) — the flagship feature; needs Prompt 1
3. Prompt 3 (Goal Priority) — independent, can build in parallel with 1–2
4. Prompt 4 (Language Adaptation) — needs Prompt 1
5. Prompt 5 (Adaptive Dashboard) — needs Prompts 1 + 2
6. Prompt 6 (Money Events) — needs Prompt 3 (uses priority)
7. Prompt 7 (Get Money Hub) — needs Prompt 1
8. Prompt 8 (Social Challenges) — biggest scope, build last
9. Prompt 9 (Marketing/Positioning) — content, not app code; anytime after 1–2 exist

---

## SECTION 0 — SHARED CONTEXT BLOCK (paste at the top of EVERY agent prompt)

You are working in the STASH AI repo: an Expo React Native (RN 0.81, Fabric) iOS-first personal finance app for Gen Z, with a Supabase backend (project `inilmwnucqhxdnznlidt`, eu-north-1). Expo Router file-based navigation under `app/` with groups `(auth)` and `(tabs)`. Visible tabs (registered in `app/(tabs)/_layout.tsx`): `index` (Dashboard), `goals`, `calendar`, `chat`, `spending`, `friends`, `profile`.

**Hard conventions — violating any of these fails review:**
- **Pressable:** always `import Pressable from 'components/Pressable'` — never from react-native (iOS Fabric border/press bugs).
- **i18n:** static UI strings go in `constants/i18n/strings.ts` and are read via `const { t } = useTranslation()` from `context/LanguageContext.tsx`. Dynamic/runtime strings use `translateUiString()` from `lib/i18n/translationStore.ts`. No hardcoded user-facing English.
- **Analytics:** every new user action gets an event via `lib/analytics.ts` — use `track(event, props)` or add a namespaced helper to the `Analytics` object. Amounts must go through `amountBand()` — never raw amounts in analytics.
- **Pro gating:** feature entitlements live in `lib/proFeatures.ts` (`PRO_FEATURES`, `getGateCopy`); gate UI with `components/ProGate.tsx` + `useProStatus()` from `context/ProStatusContext.tsx`. Any server-side Pro check goes in the relevant edge function too — client and server gates ship together.
- **Migrations:** `supabase/migrations/YYYYMMDDHHMMSS_snake_case.sql`. Write the migration file; do NOT apply to the live DB — the user applies migrations. IMPORTANT: any new client-writable `profiles` column needs `GRANT UPDATE (col_name) ON public.profiles TO authenticated;` in the same migration (RLS alone is not enough — column grants are the gotcha).
- **Transactions:** any insert into `transactions` MUST set the `type` column or the balance trigger silently does nothing. Balance edits go through `lib/transactionEdit.ts` (delta-based).
- **Budgets:** the 10 canonical categories live in `lib/budgetCategories.ts`; all `category_budgets` writes go through it.
- **Push notifications:** ALL push sends go through `supabase/functions/_shared/expoPush.ts`. New senders follow the `notify-*` function pattern with `_shared/cronAuth.ts` for cron auth.
- **Navigation:** every pushed (non-tab) screen must render its own back button.
- **Do not touch** `.wolf/*` files (frozen historical data), and do not edit live Supabase functions/migrations you haven't pulled — local can drift from live.
- **Done bar:** `npx tsc --noEmit` green, lint green, `npx jest` green, then verify in the iOS simulator. Commit only when all four pass. Do not claim done otherwise. Work on a feature branch, never push to main.

**Key existing modules you should reuse, not duplicate:**
- Onboarding: `components/onboarding/OnboardingFlow.tsx` (single flow, `STEPS` array ~L82–370 with step ids like `language`, `identity`, `age`, `income_details`, `living_situation`, `primary_goal`)
- Dashboard: `app/(tabs)/index.tsx`, `hooks/useDashboardData.ts`, `lib/dashboardWidgets.ts` (`DashboardWidgetId`, `DEFAULT_WIDGET_ORDER`), `hooks/useDashboardLayout.ts`
- Goals: `hooks/useGoals.tsx`, `lib/goals.ts`, `app/(tabs)/goals/*`, `components/GoalCard.tsx`, `lib/goalDeadlines.ts`
- Safe to spend: `lib/safeToSpend.ts`
- AI assistant (Atlas/Solon): `app/assistant/[id].tsx`, `lib/atlasContext.ts#buildAtlasContext`, `lib/solon/loadSpendContext.ts`, server `supabase/functions/gemini-proxy/index.ts` (system prompts + per-action allowlists + free-tier quotas)
- Streaks/habit: `lib/loggingStreak.ts`, `lib/firstWins.ts`, `lib/featureNudges.ts`, `hooks/useAchievements.ts`
- Score: `supabase/functions/personality-engine/index.ts`, client `lib/moneyFormPulse.ts`, `app/money-personality.tsx`

---

## PROMPT 1 — Income Mode: "How does money reach you?"

**Goal:** Add a first-class concept of *income mode* so the entire app can adapt to users with no salary. This is the foundation the other features read from.

**Why:** Real user objection: "I don't make money like that, so the app isn't for me." The app currently assumes paycheck-shaped income (see the `income_details` onboarding step and payday features). We are making "no regular income" a supported, celebrated mode — not an edge case.

### 1. Data model
Create migration `supabase/migrations/<timestamp>_income_mode.sql`:
- `profiles.income_mode text NOT NULL DEFAULT 'unset'` with CHECK constraint on: `'salary' | 'irregular' | 'allowance' | 'student' | 'none' | 'unset'`.
- `profiles.income_sources jsonb NOT NULL DEFAULT '[]'` — array of source tags the user picked (multi-select), from: `job`, `pocket_money`, `student_loan`, `side_hustle`, `gifts`, `benefits`, `other`, `nothing_regular`.
- `GRANT UPDATE (income_mode, income_sources) ON public.profiles TO authenticated;` (mandatory — see Section 0).

Mapping rule (implement in a pure function `lib/incomeMode.ts#deriveIncomeMode(sources: string[]): IncomeMode`, unit-tested):
- `job` selected → `salary`
- `student_loan` (no job) → `student`
- `pocket_money` (no job/loan) → `allowance`
- only `side_hustle`/`gifts`/`benefits`/`other` → `irregular`
- `nothing_regular` or empty → `none`

### 2. Onboarding step
In `components/onboarding/OnboardingFlow.tsx`:
- Replace/extend the existing `income_details` step with a new step id `money_sources`: headline "How does money reach you?", subtitle "No wrong answers — pick everything that applies."
- Multi-select chips (reuse the existing chip UI pattern from the currency chips ~L1811): 💼 A job · 👛 Pocket money / family · 🎓 Student loans or grants · ⚡ Side hustles & gigs · 🎁 Gifts / birthdays · 🏛️ Benefits / support · 🌀 It just appears sometimes.
- Selecting "It just appears sometimes" (`nothing_regular`) deselects all others and vice versa.
- On continue: write `income_sources` + derived `income_mode` to profiles. If mode is `none`/`irregular`/`allowance`, the NEXT onboarding copy screens must NOT ask for monthly income amounts — skip or swap any step that assumes a salary figure (audit the steps after `income_details` and gate them on mode).
- One-line reassurance under the chips when a non-salary option is picked: "Perfect — STASH is built for money that comes in weird." (via `t()`).

### 3. App-wide access
- `hooks/useIncomeMode.ts`: reads from the profile (follow the pattern other profile reads use, e.g. `context/CurrencyContext.tsx`), exposes `{ incomeMode, incomeSources, isNonSalary, refresh }`. `isNonSalary = mode !== 'salary'`.
- Editable later: add an "Income" row in the profile/settings area (find where currency/region settings rows live in `app/(tabs)/profile.tsx` and match that pattern) opening a sheet with the same chips.

### 4. Behavioral consequences (in this PR, keep minimal — other prompts go deeper)
- The payday/hourly check-in feature (profiles payday columns, `payday-autosave`, payday check-in UI) must be suppressed client-side when `incomeMode` is `none|irregular|allowance` — find its entry points and gate them on `useIncomeMode`.
- Pass `income_mode` into the AI context in `lib/atlasContext.ts#buildAtlasContext` so Atlas/Solon stop assuming salaries (e.g. context line: "User has no regular income; money arrives irregularly. Never reference salaries or paydays.").

### 5. Analytics
- `onboarding_money_sources_selected` (props: `sources`, `derived_mode`)
- `income_mode_changed` (props: `from`, `to`, `surface`)
- Add `income_mode` to `identifyUser` person properties so we can segment every funnel by mode in PostHog.

### 6. Edge cases
- Existing users have `income_mode='unset'`: treat as `salary`-like (no behavior change) until they answer. Add a one-time dismissible dashboard card "Tell us how money reaches you" that opens the same sheet (reuse the dismissible-card pattern, e.g. `components/FirstWinsCard.tsx`).
- i18n: every new string in `constants/i18n/strings.ts` with keys prefixed `income_mode_`.

**Done when:** onboarding shows the new step; profiles get correct mode+sources; payday surfaces disappear for non-salary users; existing users see the catch-up card; tsc/lint/jest green + simulator walkthrough of onboarding both paths (job vs. nothing regular).

---

## PROMPT 2 — "Make It Last" Mode (flagship feature)

**Goal:** Lump-sum countdown budgeting: "I've got £120 and it needs to last until the 15th." The app computes a **daily safe-to-spend** number that recalculates on every transaction, and celebrates surviving the stretch. This is the killer feature for users with no income — nobody in the market has it.

**Depends on:** Prompt 1 (`useIncomeMode`) — but degrade gracefully: the feature works for everyone, it's just the default front-door experience for non-salary modes.

### 1. Data model
Migration `supabase/migrations/<timestamp>_runways.sql` — new table `runways` ("a stretch of money that has to last"):
```sql
create table public.runways (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  starting_amount numeric not null check (starting_amount > 0),
  currency text not null,
  start_date date not null default current_date,
  end_date date not null,
  reason text,                    -- 'until student loan drops', free text
  status text not null default 'active' check (status in ('active','completed','abandoned')),
  outcome text check (outcome in ('made_it','ran_out')),
  created_at timestamptz not null default now(),
  check (end_date > start_date)
);
```
RLS: owner-only select/insert/update (copy the policy shape from a recent user-owned table migration like `20260718000000_goal_section_hardening.sql`). One active runway per user: partial unique index on `(user_id) where status='active'`.

### 2. Core math — `lib/runway.ts` (pure, heavily unit-tested; this is money math, no shortcuts)
- `remainingAmount(runway, spentSinceStart)` — spent = sum of expense transactions in `[start_date, today]` in the runway currency (reuse how `lib/safeToSpend.ts` sources spend data; follow its currency handling).
- `dailySafeToSpend(remaining, daysLeft)` — remaining ÷ days left **including today**; floor at 0; round with `roundMoney` from `constants/Currencies.ts`.
- `paceStatus(...)` → `'ahead' | 'on_track' | 'behind'` comparing actual spend vs. linear pace.
- **Money landing mid-runway:** income-type transactions during an active runway trigger a prompt (not silent): "£40 landed — add it to your runway?" → if yes, `starting_amount += 40` (via an `adjustments` approach: add `topups jsonb default '[]'` column and append `{amount, date}`, keeping `starting_amount` immutable for honest end-of-runway stats).
- Day boundaries in the user's local timezone, not UTC.

### 3. UI
- **Setup** (2 inputs, zero friction): "How much have you got?" + "When does it need to last until?" (date picker with quick chips: 1 week / 2 weeks / end of month / custom) + optional reason. Entry points: dashboard widget empty-state (below) and a row on the spending tab.
- **Active widget** on the dashboard (new `DashboardWidgetId: 'runway'` in `lib/dashboardWidgets.ts`, wired through `hooks/useDashboardData.ts` and `useDashboardLayout`): big daily number ("£8.40 today"), days-left ring (reuse `components/ScoreRing.tsx`), pace label ("£12 ahead of pace 🔥" / "£6 over — tomorrow drops to £7.10"). For `incomeMode !== 'salary'` this widget defaults into the TOP slot of `DEFAULT_WIDGET_ORDER` (coordinate with Prompt 5; if built first, just add the widget and a mode-aware default order).
- **Detail screen** `app/runway.tsx` (own back button): day-by-day bar strip (under/over per day), remaining vs. days left, top-ups list, edit end date, abandon.
- **End of runway:** full-screen moment. `made_it` → celebration (reuse the badge/celebration pattern from `components/achievements/NewBadgeModal.tsx`), stats ("You made £120 last 11 days"), streak increment, and a nudge: "£14 left over → stash it in a goal?" (deep-link to goal contribution). `ran_out` → zero shame, useful: "Day 8 of 11 — the last stretch is the hardest. Biggest leak: £31 takeaway. Next time: £2/day tighter."
- Tone everywhere: survival-mode ally, never lecture. All copy via `t()`, keys prefixed `runway_`.

### 4. Integration
- Solon/Atlas: include active runway state in `lib/atlasContext.ts` and `lib/solon/loadSpendContext.ts` ("User is on day 6/11 of making £120 last; £43 remaining; today's safe-to-spend £8.40") — Solon's impulse pre-check (`lib/solon/impulseRules.ts`) should weigh a purchase against today's runway number.
- Streaks: a day spent ≤ the daily number counts toward `lib/loggingStreak.ts`-style streak; completing a runway is a badge candidate (`hooks/useAchievements.ts` seed pattern).
- Daily push (optional, flag-gated OFF by default): morning "Today's number: £8.40" via a new `notify-runway-daily` edge function using `_shared/expoPush.ts` + `_shared/cronAuth.ts`. Ship the function but leave the cron unscheduled — the user schedules it.
- Free vs Pro: creating runways is FREE (this is the acquisition hook). Pro upsell only on history/insights ("See all your past runways + leak analysis") via `lib/proFeatures.ts` + `ProGate`.

### 5. Analytics
`runway_created` (props: `amount_band` via `amountBand()`, `days`, `has_reason`, `income_mode`), `runway_topup`, `runway_completed` (props: `outcome`, `days`, `pct_left`), `runway_abandoned`, `runway_widget_viewed`.

### 6. Edge cases
- Multi-currency: v1 is single-currency per runway (user's display currency); spend in other currencies converts the way `lib/safeToSpend.ts`/`lib/splitBillConversion.ts` already convert — do not invent a new FX path.
- No linked bank / manual users: spend tracking works off manually logged transactions; if a day has zero logged spend, don't assume £0 — show "log what you spent" nudge instead of fake "ahead of pace".
- End date passing while app closed: resolve outcome lazily on next open.

**Done when:** full create → spend → daily recalc → complete loop works in the simulator with a manual-transaction user; jest covers `lib/runway.ts` math including top-ups, timezone boundary, and zero-days-left; tsc/lint green.

---

## PROMPT 3 — Goal Priority (High / Medium / Low)

**Goal:** Users mark each goal/pot as High, Medium, or Low priority so the app knows what matters most and steers money, advice, and attention accordingly. Priority must be *consequential* — not a cosmetic label.

**Independent** — can be built in parallel with Prompts 1–2.

### 1. Data model
Migration `supabase/migrations/<timestamp>_goal_priority.sql`:
- `alter table public.goals add column priority text not null default 'medium' check (priority in ('high','medium','low'));`
- Goals is a user-owned table with existing RLS (`goals_select` returns owned + shared) — no new grants needed, but confirm UPDATE policy covers the column. NOTE (known gotcha): goal queries must NOT add `.eq('user_id', ...)` — that drops shared goals.
- Shared goals: priority is **per-viewer preference**, not group state — so for shared goals store the viewer's priority in a small `goal_member_prefs (goal_id, user_id, priority)` table instead of mutating the shared row. Owned goals use the column. Wrap the read so callers get one `priority` regardless (`lib/goals.ts` helper `resolveGoalPriority`).

### 2. UI
- **Set at creation:** `app/(tabs)/goals/new.tsx` — segmented control after the amount/deadline fields: 🔥 High · ⚖️ Medium (default) · 🌱 Low, with one-line helper "High-priority goals get first claim on spare money and more nudges."
- **Edit anytime:** goal detail `app/(tabs)/goals/[id].tsx` and the edit sheet (`components/GoalBottomSheet.tsx`).
- **Visible:** `components/GoalCard.tsx` gets a small priority chip (🔥 for high, subtle dot for medium, nothing for low — don't clutter).
- **Sorting:** goals list (`app/(tabs)/goals/index.tsx` via `hooks/useGoals.tsx`) sorts High → Medium → Low, then by existing order within each band. Dashboard goal surfaces show the top HIGH goal first.

### 3. Where priority must actually change behavior
1. **Spare-money routing:** anywhere the app suggests contributing leftover money (runway completion from Prompt 2, round-up sweep `lib/roundupSweep.ts`, AI suggestions in `lib/aiGoalsFetch.ts`) — suggest the highest-priority underfunded goal first; if multiple HIGH goals, nearest deadline wins (`lib/goalDeadlines.ts`).
2. **AI context:** `lib/atlasContext.ts#buildAtlasContext` includes goal priorities so Atlas/Solon says "that £25 would put your HIGH-priority concert fund at 80%" — and never nags about LOW goals.
3. **Nudges/push:** goal-related nudges (`lib/featureNudges.ts`, `notify-goal-contribution`) — HIGH goals may nudge weekly, MEDIUM monthly, LOW never (only celebrate deposits, never prompt). Encode as a pure schedule function in `lib/goals.ts`, unit-tested.
4. **Deadline risk:** if a HIGH goal's required weekly pace becomes unreachable, surface a card: "At this pace, Ibiza lands 3 weeks late. Drop £4/week from Food or push the date?" (reuse the rebalance-card pattern `components/BudgetRebalanceCard.tsx`).

### 4. Analytics
`goal_priority_set` (props: `priority`, `surface`, `at_creation` bool), `goal_priority_changed` (props: `from`, `to`), and add `priority` as a prop on existing goal-contribution events.

### 5. Edge cases
- Migration backfill: existing goals default to `medium` — do NOT infer priority from amounts.
- Free tier goal limits (`lib/subscription.ts#canCreateGoal`) unchanged; priority itself is free for all.
- i18n keys prefixed `goal_priority_`.

**Done when:** create/edit/sort/chip all work in the simulator; the spare-money suggestion provably picks the HIGH goal in a jest test; Atlas context includes priorities; tsc/lint/jest green.

---

## PROMPT 4 — Language Adaptation ("budget" is a scary word)

**Goal:** Kill every string that assumes a salary or uses mortgage-person vocabulary when the user is in a non-salary income mode. Same features, different words. Depends on Prompt 1 (`useIncomeMode`).

### 1. Phase A — Audit (deliver this before changing anything)
Sweep `constants/i18n/strings.ts` + all `translateUiString(...)` call sites + onboarding copy for: `salary`, `income`, `payday`, `paycheck`, `monthly budget`, `allowance` (in the "budget allocation" sense), `earn`. Produce a table in the PR description: key/site → current copy → verdict (`keep` / `swap-by-mode` / `rewrite-for-everyone`). Bias: if the neutral rewrite is just as good for salaried users, rewrite for everyone (one string beats two).

### 2. Phase B — Mode-aware string mechanism (keep it boring)
- Convention: for a key `k` needing a variant, add `k__nosalary` in `constants/i18n/strings.ts`. Add helper `tm(key)` in `context/LanguageContext.tsx` that returns `t(key + '__nosalary')` when `useIncomeMode().isNonSalary` and the variant exists, else `t(key)`. No new i18n library, no nested dictionaries.
- Swap the audited call sites to `tm()`.

### 3. Vocabulary direction (for the rewrites)
- "Set your monthly budget" → "How far does your money need to stretch?"
- "Income this month" → "Money in" / "What landed"
- "Payday" → "Next time money lands"
- "You're over budget" → "You're spending faster than planned"
- General register: *stretch it · make it last · know where it went · don't go broke before Friday*. Never shame, never "you failed to save".

### 4. Feature-level suppression (copy's big brothers — verify Prompt 1 got these, finish any stragglers)
- Payday check-in & payday-autosave surfaces hidden for non-salary modes.
- Any dashboard card computing "% of income spent" must fall back to a non-income framing (or hide) when mode is `none`.

### 5. Analytics + done
- Event `copy_mode_active` on session start (prop: `income_mode`) so retention can be compared across copy modes.
- Translations: new keys need entries across all supported locales — run the repo's i18n gap check (the `/i18n-sweep` process) and fill gaps.
**Done when:** audit table delivered; simulator walkthrough as a `none`-mode user shows zero salary-assuming strings on: onboarding, dashboard, budgets, goals, spending tabs; tsc/lint/jest green.

---

## PROMPT 5 — Adaptive Dashboard (the front door matches the mode)

**Goal:** A no-income user's first dashboard should lead with what works for them (runway, goals, score, split-bill) — not income-shaped widgets. Depends on Prompts 1 + 2.

### 1. Mode-aware default layout
- In `lib/dashboardWidgets.ts`: introduce `defaultWidgetOrderFor(incomeMode)` replacing direct `DEFAULT_WIDGET_ORDER` reads (keep the constant as the `salary`/`unset` order).
- Non-salary order leads with: `runway` (Prompt 2) → balance → goals (top HIGH-priority goal, Prompt 3) → money score tile (`components/MoneyProfileTile.tsx`) → spending. Income-centric widgets (income summaries, payday countdowns, upcoming-salary cards — identify them while in there) drop to the bottom or hide for mode `none`.
- **Respect user customization:** `hooks/useDashboardLayout.ts` — the mode-aware default applies ONLY when the user has never customized. If they have a saved layout, never reorder it; at most show a one-time "New layout tuned for you — try it?" card with apply/dismiss.

### 2. Empty states that don't assume income
- Audit each widget's empty state as a `none`-mode user with no linked bank: no "connect your salary account" style prompts. The runway widget's empty state is the hero: "Got some money that needs to last? Start a stretch."
- First-run: `components/DashboardTutorial.tsx` / `FirstWinsCard.tsx` — first-win checklist for non-salary users becomes: start a runway · log a spend · set a goal with priority (instead of income-setup steps).

### 3. Analytics + done
- `dashboard_layout_mode_applied` (props: `income_mode`, `was_default`), plus existing widget-view events gain an `income_mode` prop via person properties (already handled if Prompt 1 added it to `identifyUser` — verify).
**Done when:** fresh `none`-mode account in the simulator shows the adapted order and clean empty states; an account with a customized layout is untouched; tsc/lint/jest green.

---

## PROMPT 6 — Money Events (plan around real life, not months)

**Goal:** Gen Z money is event-shaped: festival, holiday, birthday, loan drop. Let users plan for an event with a countdown and a weekly gap number. Build ON TOP of goals — an event IS a goal with a deadline and event framing. Depends on Prompt 3 (priority).

### 1. Data model (minimal)
Migration: `alter table public.goals add column kind text not null default 'goal' check (kind in ('goal','event'));` plus `event_date date` (nullable; for events, mirrors/replaces the existing deadline field usage — check how `lib/goalDeadlines.ts` stores deadlines and reuse it rather than duplicating; only add `event_date` if deadlines aren't already a first-class column).

### 2. Creation — templates over blank forms
- Entry: "＋ Event" alongside new-goal in `app/(tabs)/goals/index.tsx` and a create-affordance on the calendar tab (`app/(tabs)/calendar`).
- Template picker: 🎪 Festival · ✈️ Holiday · 🎂 Birthday · 🎄 Christmas · 🎓 Uni move-in · Custom. A template pre-fills name/emoji and asks exactly two things: rough cost + date. Priority defaults HIGH for events ≤ 8 weeks away, else MEDIUM (user can change — Prompt 3 UI).

### 3. The event card (this is the feature)
Reuses `components/GoalCard.tsx` with an event variant: countdown ("Reading Fest · 24 days"), saved vs. needed, and the one number that matters: **"£15/week to make it"** (remaining ÷ weeks left, `roundMoney`, recompute on every contribution — pure function in `lib/goalDeadlines.ts`, unit-tested). Falling behind → "£22/week now — or trim the target?" On the calendar tab, events render on their date.

### 4. Integration
- Contributions/withdrawals use the existing goal rails untouched (`goal_contributions` NOT-NULL currency columns gotcha applies: always set `source_amount`, `source_currency`, `exchange_rate`; withdrawals via the `goal_withdrawals` ledger — never negative contribution rows).
- After the event date passes: "How was it? 🎉" card → archive flow; leftover balance → suggest moving to the top HIGH-priority goal (Prompt 3 routing).
- Atlas/Solon context: upcoming events with weekly-gap numbers ("Reading Fest in 24 days, £60 short, needs £15/wk") — Solon's impulse pre-check should weigh purchases against the nearest HIGH event.
- Shared events: goals already support sharing/invites (`hooks/useGoalInvites.ts`, `app/join-goal/[code].tsx`) — verify the event variant renders correctly for members; no new sharing code.

### 5. Analytics + done
`event_created` (props: `template`, `weeks_out`, `amount_band`), `event_pace_recomputed` off, `event_completed` (props: `funded_pct`).
**Done when:** create-from-template → contribute → watch weekly number drop → event passes → archive, all in simulator; pace math jest-tested; tsc/lint/jest green.

---

## PROMPT 7 — "Get Money" Hub (help them find money, not just track it)

**Goal:** The no-income crowd's realest problem is the inflow side. V1 is a content + AI-nudge feature — NO external marketplace APIs, NO scraping, no promises of income. Depends on Prompt 1.

### 1. Surface
New screen `app/get-money.tsx` (own back button), reached from a dashboard card shown to `none|irregular|allowance|student` modes (and available to all via profile). Three sections:
1. **Sell what you've got** — checklist-style ideas (clothes → Vinted/Depop, tech → CeX/eBay, textbooks → World of Books…) as static, region-aware content. If the user's transaction history shows gaming/fashion/tech merchants, gently personalize the ordering (client-side heuristic off existing categorized transactions — no new server calls).
2. **Student & young-person money** — student discounts (UniDays/StudentBeans/TOTUM), railcards, bank switch-style freebies framed carefully, council/bursary pointers. Static content in `constants/getMoney.ts` with a `region` field keyed off `lib/regionService.ts`; UK-first, structure ready for other regions.
3. **Side hustle starters** — honest, effort-labeled ideas (dog walking, tutoring, reselling, food delivery age-permitting). Each card: effort level, realistic £/week band, first step. No "passive income" garbage — the register is a mate who's done it, not a hustle influencer.

### 2. AI integration (this is what makes it non-generic)
- New Atlas quick-action "Find me money" → Atlas reviews spend + goals and answers with: (a) the 2 leaks worth plugging with concrete £/month, (b) 1–2 sell/earn ideas fit to their profile, (c) ties it to their top HIGH goal ("that's your Ibiza gap covered in 6 weeks").
- Server: add a scoped action to `supabase/functions/gemini-proxy/index.ts` per-action allowlist (follow an existing action's shape; respect free-tier quota; system prompt must forbid: specific investment advice, gambling, crypto, MLM, anything age-inappropriate — this app has minors on it).
- Deep-link each Atlas suggestion to the hub sections.

### 3. Guardrails, analytics, done
- Content only — no affiliate links in v1 (compliance/positioning decision for later; leave a `affiliateUrl?` field unused).
- Analytics: `get_money_opened` (prop: `income_mode`), `get_money_idea_tapped` (props: `section`, `idea_id`), `atlas_find_money_used`.
- All content strings via `translateUiString` (dynamic) or `strings.ts`; effort/£ bands are content, not promises — copy reviewed for "could a 16-year-old misread this as guaranteed income?"
**Done when:** hub renders region-correct content for a UK `none`-mode user; Atlas action returns grounded suggestions in the simulator; server allowlist + quota verified; tsc/lint/jest green.

---

## PROMPT 8 — Social Challenges (broke together > broke alone)

**Goal:** Group challenges with friends: No-Spend Weekend, £5-a-day week, "survive til loan day". Doubles as the engagement engine. This is the LARGEST prompt — treat as its own mini-project; build after the others.

### 1. Data model
Migration creates:
```sql
challenges (id, creator_id, template text check (template in ('no_spend','daily_cap','category_freeze','make_it_last')),
  name text, cap_amount numeric, category text, currency text,
  start_date date, end_date date, invite_code text unique, status text default 'active',
  created_at timestamptz default now(), check (end_date > start_date))
challenge_members (challenge_id, user_id, joined_at, status text default 'active' check (status in ('active','left','completed','failed')), primary key (challenge_id, user_id))
challenge_days (challenge_id, user_id, day date, spent numeric, passed boolean, primary key (challenge_id, user_id, day))
```
RLS: members read the challenge + each other's `challenge_days` PASS/FAIL **but never amounts** — `spent` is written but only `passed` is selectable by non-owners (enforce via a view with `security_invoker` — remember the gotcha: `CREATE OR REPLACE VIEW` resets `security_invoker`, re-ALTER in the same migration). Privacy rule: friends see ✅/❌, never £.

### 2. Templates (v1: exactly these four)
No-Spend Weekend (48h, zero non-essential spend) · £X-a-day Week (daily cap, creator sets X) · Category Freeze (no spending in one category for 7 days, categories from `lib/budgetCategories.ts`) · Group Make-It-Last (everyone sets their own runway via Prompt 2 rails; winner = highest % remaining — % not £, so mixed-wealth groups stay fair).

### 3. Flows
- **Create & invite:** from friends tab (`app/(tabs)/friends`) or challenge hub; invite via code/link reusing the join-pattern (`app/join-split/[code].tsx` → build `app/join-challenge/[code].tsx`); notify via a new `notify-challenge-invite` edge function (expoPush pattern).
- **Daily evaluation:** a scheduled edge function `challenge-daily-eval` (cronAuth) computes each member's day from their transactions (server-side, since friends' clients can't read your spend), writes `challenge_days`. Users with no linked bank self-report ("Did you make it today?" push + in-app confirm) — mark self-reported days with a subtle dot, don't police it; social pressure does the work.
- **Challenge screen:** roster with per-day ✅/❌ strips, group streak, days left, banter-ready copy. End: podium + everyone's result, "run it back" re-create CTA, badge for completion (`useAchievements` seed).
- **Chat:** reuse the existing goal-chat pattern (`app/goal-chat/[id].tsx`) — a lightweight thread per challenge; system messages on day results ("Sam survived Day 3 🫡").

### 4. Guardrails
- This feature touches minors + social pressure: no public leaderboards beyond the invited group; no amounts ever shown cross-user; leaving a challenge is one tap and unceremonious; copy never dogpiles on a ❌ ("Day 4 got Sam. It happens.").
- Free for all users (growth feature), challenge count cap for free tier (e.g. 1 active) via `lib/subscription.ts` pattern + server check.

### 5. Analytics + done
`challenge_created` (props: `template`, `days`, `member_target`), `challenge_joined` (props: `via`), `challenge_day_result` (props: `passed`, `self_reported`), `challenge_completed` (props: `members`, `completion_rate`). Funnel goal: invited-friend → new signup (tie into the existing referral tracking).
**Done when:** two simulator accounts complete a full create → invite → join → 2 evaluated days → finish loop; RLS verified (member cannot select another member's `spent`); edge functions deployed to STAGING only — user fires prod deploys; tsc/lint/jest green.

---

## PROMPT 9 — Positioning & Marketing (content agent, not app code)

**Goal:** Turn "I don't have a job so I can't use it" into the hook. Deliverables are marketing-site copy + ASO + content angles — consistent with what Prompts 1–2 actually shipped (never promise features that aren't live).

### 1. Marketing site (repo: `marketing-site/` — static site, v2 "Ethereal Glass" design system, no Tailwind CDN, deployed via Vercel CLI by the owner, NOT by you)
- New section on the homepage (or `/no-job` landing page matching existing page structure): headline direction — "No job? Perfect." / "The money app for money that comes in weird." Three-panel story: pocket money & loan drops are real money → Make It Last demo (the daily number visual) → challenges with friends. Follow the existing pages' HTML/CSS conventions exactly; preserve any funnel-page JS contracts; do not deploy — leave that to the owner.
- FAQ entries: "I don't have an income — is this for me?" (answer: it's literally who we built it for), "I only get pocket money", "My money is student loan drops".

### 2. ASO (deliver as a doc, `marketing/ASO_NO_INCOME_2026.md` — the owner applies in App Store Connect)
- Subtitle/keyword candidates: "student money app", "make money last", "pocket money tracker", "money app for students", "no income budgeting" — 3 subtitle options ≤30 chars each + keyword field string ≤100 chars.
- Screenshot copy line suggestions leading with the runway daily number, not budgets.

### 3. Content angles (deliver as `marketing/CONTENT_ANGLES_NO_INCOME_2026.md`, 20 ideas minimum)
- TikTok/Reels formats: "POV: £73 to your name, 9 days til loan drop" (screen-record the runway recalc), "rating my week of £5 days", duet-bait "apps that assume you have a salary vs. STASH", challenge-recruitment format ("me and the girls are doing a no-spend weekend, app keeps score").
- The founder-voice reply to the objection, word-for-word, for comments/DMs: short, warm, ends with "it's built for exactly you".
- Each idea: hook line, 3-beat structure, CTA, which shipped feature it demos. No fabricated screenshots — only real app states.

### 4. Consistency rule
Every claim maps to a shipped prompt (1–8). Include a claims-to-features table in the PR. Tone: never mock broke-ness, never "girl math" condescension — the register is "we know exactly how this feels".
**Done when:** site section built + verified locally (owner deploys), ASO doc + content doc delivered, claims table complete.

---

*End of prompt pack. Feed Section 0 + one prompt per agent. Prompts 1→2→3 unlock the core story; 9 can start as soon as 1–2 are merged.*
