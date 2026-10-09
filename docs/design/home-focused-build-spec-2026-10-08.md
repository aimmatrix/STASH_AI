# Home "B · Focused" build spec (8 Oct 2026)

Owner picked direction **B · Focused** (Session 2 in
`home-redesign-claude-design-prompts-2026-10-07.md`). This spec turns it into code.
Background and reasoning: `home-simplification-plan-2026-10-07.md` (phases 1–3).
Visual reference (HTML mockups, open in any browser):
`docs/design/home-focused-canvas/*.dc.html` — `Main` = New, `Busy`, `Calm`,
`Runway`, `Offline`, `WhySheet`, `ExpenseSheet`, `LargeText`.
Design rules: `docs/design/PRINCIPLES.md`, `docs/design/interaction-principles.md`.

## 0. The gate (non-negotiable)

Focused Home ships **only to app binaries 2.3.3 and later**.

- `lib/homeFocused.ts` exports:
  - `isFocusedHomeVersion(version: string | null | undefined): boolean` — pure,
    semver-ish compare, true when version >= 2.3.3. `''`, null, garbage → false.
  - `isFocusedHomeEnabled(): boolean` — `isFocusedHomeVersion(Application.nativeApplicationVersion)`
    (expo-application, already a dependency, see `lib/whatsNew.ts`). Do NOT fall
    back to `Constants.expoConfig.version` (that is the JS bundle's app.json, and
    an OTA could carry a newer one). Dev override: `__DEV__ &&
    process.env.EXPO_PUBLIC_FORCE_FOCUSED_HOME === '1'` → true.
  - `FOCUSED_HERO_TITLE = false` constant (design decision D7: no title above the
    ring; flip to true to show "Weekly Safe to Spend" / "Daily Safe to Spend").
- Test `__tests__/homeFocused.test.ts`: 2.3.1, 2.3.2, 2.2.9 → false; 2.3.3, 2.3.10,
  2.4.0, 3.0.0 → true; '', null, 'abc' → false.
- **When the gate is false, Home must render and behave exactly as it does today.**
  Every change below is conditional on the gate. Do not refactor the old path.
  Do not change any calculation (presentation only). Do not bump app.json.

## 1. Focused Home, top to bottom

**Layer A · Status spot (top).** Errors and money risks are never limited: data
failed / card alerts / app update still show as today. Of the OPTIONAL items only
one shows: the Pro banner (`PromoBanner`). The reminders-off banner is no longer a
banner (it becomes a next-step candidate). Plan Pro card (`PlanHomeSection`) shows
only when the Pro banner does not.

**Hero (`BalanceHeader`, `focused` prop).**
- Top row: Customize (sliders) button left, streak chip "🔥 N days" centre (hide
  when streak is 0 / brand-new), eye toggle right. No title (unless
  `FOCUSED_HERO_TITLE`), no Reports icon, no trend arrow.
- Ring captions. Weekly budget: above "Left this week", below "of £120.00" (no
  "/week"). Daily / plan / runway: above "Today", below "a day until 12 Nov" (the
  date the plan or runway runs to; if no date is known, "a day"). Never repeat the
  amount in the caption.
- ONE line under the ring (the existing one-line rule): weekly → the existing
  pill "About £X a day until Sunday" (dot colour as today); runway active → "Why
  this number ›"; plan/new user → the existing "Improve your plan ›" row. All of
  them open the existing Why-this-number sheet except "Improve your plan".
- Wallet: a single row "<wallet name>  £642.18 ✎" (pencil still updates the
  balance). In focused mode the hero does NOT show: tracked debt, "Total, incl.
  savings & debt", "Locked in Pots", other accounts, the goal-reserve footnote, the
  stretch subtitle, the windfall / income-cadence hint under the hero. Multi-account
  swipe pages may stay.
- Number unavailable / offline: the hero card stays in place with a plain grey
  ring (no gradient, no amount, never £0), "We couldn't work out your number",
  "You're offline. Your numbers come back when you reconnect." (or for a non-offline
  failure: "Something went wrong loading your numbers."), text button "Try again".
  Under the card one muted line: "You can still add an expense. It saves now and
  syncs later." Everything else on Home hidden; Add expense stays.

**Why this number sheet (`SafeToSpendWhySheet`).** In focused mode it also lists
what left the hero, when the data exists: "Held for your goals £X until payday",
the next upcoming bill ("Upcoming · Netflix on Sunday £12.99") if the sheet can get
it, and the windfall / income-cadence hint text. Keep "Ask Atlas about this ›".

**Runway.** Active runway → card directly under the hero: "Make your money last",
thin progress bar, "Day 18 of 96" / "78 days left", "£1,495.40 left to spend ›"
(whole card tappable, opens runway as today). No runway → no permanent card; the
setup becomes next-step candidate 3 (only for students or people with no income,
see `effectiveIncomeMode` / student detection already used by the runway card).

**Today's tip (`AIWhisper`, `focused` prop).** Title "Today's tip" (not "AI
Whisper"), no streak pill, a chevron instead of "Tap for weekly recap ›", thumbs
up/down kept. Hide the "Upgrade to Pro" line while the Pro banner is showing
(`hideUpgrade` prop). Empty/new text: "Log a few expenses and I'll give you a
useful first read." with no thumbs and no chevron.

**Next-step slot (Layer C).** At most ONE card, placed right after the tip.
Picked by a pure function `pickNextStep(candidates)` in `lib/homeNextStep.ts`
(with tests). Priority:
1. Income question (`IncomeModeCatchUpCard`): "Tell us how money reaches you" /
   "Stash assumes a monthly paycheck until you tell us. It takes 10 seconds." /
   outlined "Answer now" / X
2. Plan reality check (`RecalibrateCard`)
3. Runway setup (students / no income, no runway): "Loan just landed? Make it
   last until the next one" / "Tell us how much you have and when it needs to
   last. We'll give you a daily amount." / outlined "Start" / X
4. Friend request
5. Reminders off (`RemindersOffBanner` content)
6. Home Screen widget tip (`HomeWidgetNudge`)
7. Student verification expiring (`StudentDiscountBanner`)
8. Spending running hot (`HabitChangeCard`)
9. Budget rebalance (`BudgetRebalanceCard`)
10. Layout offer (mode-layout `NudgeBanner`)
Rules: each candidate keeps its own existing eligibility logic and dismissal
storage. Dismissing (X) empties the slot for this visit (do not promote the next
one until the next app open / remount). During quiet days (`useInQuietDays`) only
1–4 are eligible. In the slot, every button is OUTLINED (emerald border + text)
or a text link — never filled. Fire `home_slot_shown {candidate}` and
`home_slot_dismissed {candidate}` with the app's existing analytics helper.

**Shortcut chips.** "Spending review & swaps", "Make money last" (opens runway
setup / runway screen), "Money dates", "Split with housemates", "Student support"
(students only, as today). 44pt tall, horizontal scroll.

**Goal group.** Top goal card: button OUTLINED, label "Add to goal" (same action
as today's "Add money"). Shopping lists row as today. Budget rebalance row moves to
the slot (candidate 9).

**Your money.** Pills: "Add income" (was "Add money", same action), "Scan
statement", "Debt". Remove the Runway and Daily Scan pills. Tile grid: remove every
"Tap to edit / Tap to view / View accounts / Tap to create" hint line (and the "Tap
to …" phrase from their accessibility labels). Hide the Goals tile while the Top
goal card shows. Total balance tile detail line: "<wallet name> £X + pots £Y" when
pots > 0. New-user empty values: Budget "Not set", Activity "Nothing logged yet",
Subscriptions "None yet", Split bills "No one owes anything", Friends "Add a
friend". Friends tile shows a red count badge when a friend request is pending.

**Add expense.** Unchanged: floating, bottom right, the only filled green button
on Home (the amber "Keep Pro" is the one other allowed filled button). Scroll
padding must keep it off the last row.

## 2. Who builds what (strict file ownership)

Agents work in the same worktree at the same time. **Edit only the files you own.**
If you need something from another owner's file, write it in your report instead.

| Owner | Files |
|---|---|
| **HERO** | `lib/homeFocused.ts`, `__tests__/homeFocused.test.ts`, `components/BalanceHeader.tsx`, `components/SafeToSpendWhySheet.tsx` |
| **DASH** | `app/(tabs)/index.tsx`, `lib/homeNextStep.ts`, `__tests__/homeNextStep.test.ts`, `components/dashboard/RemindersOffBanner.tsx`, `components/dashboard/FriendsHomeSection.tsx`, `components/dashboard/FriendRequestHomeCard.tsx` |
| **LEAF** | `components/AIWhisper.tsx`, `components/IncomeModeCatchUpCard.tsx`, `components/RecalibrateCard.tsx`, `components/RunwayWidget.tsx`, `components/HomeWidgetNudge.tsx`, `components/HabitChangeCard.tsx`, `components/BudgetRebalanceCard.tsx`, `components/StudentDiscountBanner.tsx` |
| **I18N** (runs last) | `lib/i18n/**` / `autoStrings.ts` and the translation files |

Interface contract (so DASH can code against it before the others finish):
- `BalanceHeader` gets `focused?: boolean` (default false). Anything else it needs
  must come from props it already receives; if HERO needs a new prop, it is
  optional and HERO documents it in the report.
- Every LEAF component gets `focused?: boolean` (default false; false = exactly
  today's look). When true: buttons outlined / text, never filled; copy as in §1.
- `AIWhisper` also gets `hideUpgrade?: boolean`.
- `RunwayWidget` with `focused`: active state per §1; empty state is the slot
  card per §1 with an `onDismiss?: () => void` prop for its X.

## 3. Rules that have bitten this repo before

- Never touch `package.json` / lockfile, never install anything.
- No git commits, branches, stash, reset or checkout. No Metro, simulator, `eas`,
  OTA or `supabase` commands.
- i18n is keyed by English source string: user-facing strings must be plain string
  literals (template literals `${}` never translate). `accessibilityLabel` /
  placeholder strings need explicit `translateUiString(...)`. List every new
  user-facing string in your report (I18N wires them in).
- Never label a confirm button "Done". Never use `<Modal transparent>` for
  something that auto-presents (use `components/ScreenOverlay.tsx`). Never put
  `flex: 1` on a ScrollView `contentContainerStyle`. Day counts use
  `utils/calendarDays.ts`, never `Math.ceil(ms / day)`.
- Touch targets ≥ 44pt. Keep `ph-label` on every tappable; add one to anything new.
- Verify with: `npx tsc --noEmit -p .` (compare with the baseline; add no new
  errors), `npx jest <your tests and the existing tests for your files>`, and
  `git diff --name-only | tr '\n' '\0' | xargs -0 npx eslint`. Never judge a
  command by `... | tail` — check the real exit code.
