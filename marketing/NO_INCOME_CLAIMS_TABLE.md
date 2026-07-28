# Claims → features table (paste into the PR description)

Every marketing claim in the `/no-job` landing page, `ASO_NO_INCOME_2026.md` and `CONTENT_ANGLES_NO_INCOME_2026.md`, traced to the code that makes it true.

**Verified 2026-07-28** against the working tree on `feat/income-mode-copy` and the live App Store listing (iTunes lookup: **2.0.8**, released 2026-07-03).

---

## Release status of each prompt

| Prompt | Feature | Code state | In live App Store build (2.0.8)? |
|---|---|---|---|
| 1 | Income Mode | Committed (`176625cb`, `aae5b52d`) + working tree | ❌ No |
| 2 | Make It Last (runway) | Working tree (`lib/runway.ts`, `app/runway.tsx`, migration `20260728140000_runways.sql`) | ❌ No |
| 3 | Goal Priority | Working tree (`lib/goalPriority.ts`, migration `20260728123000_goal_priority.sql`) | ❌ No |
| 4 | Language Adaptation | Committed (`176625cb`) | ❌ No |
| 5 | Adaptive Dashboard | Working tree (`hooks/useDashboardLayout.ts`, `lib/dashboardLayout.ts`) | ❌ No |
| 6 | Money Events | Working tree (`lib/goalEvents.ts`, `app/(tabs)/goals/new-event.tsx`) | ❌ No |
| 7 | Get Money hub | Working tree (`app/get-money.tsx`, `constants/getMoney.ts`) | ❌ No |
| 8 | Social Challenges | **No code in the repo** | ❌ No |

**Consequence:** the landing page is built and verified locally but **must not be deployed**, and the ASO metadata must not be applied, until a build containing Make It Last is live. Both docs carry a ship-gate block at the top.

---

## Claim-by-claim

| # | Claim (and where it appears) | Backed by | Evidence |
|---|---|---|---|
| 1 | "Stash asks how money reaches you… pick more than one" | Prompt 1 | `lib/incomeMode.ts` `INCOME_SOURCES` (7 sources), `applyExclusivity`, `toggleIncomeSource`; onboarding `money_sources` step |
| 2 | "'It just appears sometimes' is a real answer" | Prompt 1 | `EXCLUSIVE_INCOME_SOURCE = 'nothing_regular'` → `deriveIncomeMode` returns `none` |
| 3 | "Answer anything but 'a job' and the salary vocabulary disappears" | Prompts 1 + 4 | `isNonSalaryMode()`, `suppressesPaydayFeatures()`; `__nosalary` string variants in `constants/i18n/strings.ts` |
| 4 | "No payday countdown" | Prompts 1 + 4 | `suppressesPaydayFeatures(mode)` gates the payday check-in surfaces; commit `aae5b52d` swept the stragglers |
| 5 | "Change it any time in settings" | Prompt 1 | `components/IncomeSourceSheet.tsx` reached from the profile Income row |
| 6 | "Two questions: how much, and when does it need to last until" | Prompt 2 | `components/RunwaySetupSheet.tsx`; `validateRunwayDraft()` |
| 7 | **"You can spend today: £X"** — the daily number | Prompt 2 | `dailySafeToSpend(remaining, daysLeft, currency)` — remaining ÷ days left incl. today, floored at 0, `roundMoney` |
| 8 | "Recalculates the moment you log anything" | Prompt 2 | `computeRunwayState()` recomputes from `sumRunwaySpend()` on every transaction change |
| 9 | "Go over on Tuesday and Wednesday's number quietly drops" | Prompt 2 | Direct consequence of #7 + #8; demonstrated on the landing page with the same maths (£10.91 → £8.57) |
| 10 | "On track / spending faster than planned" pace label | Prompt 2 | `paceStatus()`, `PACE_TOLERANCE_FRACTION = 0.15` |
| 11 | "Money lands mid-stretch? Add it in and the number goes back up" | Prompt 2 | `findUnclaimedIncome()`, `topupTotal()`, `normalizeTopups()`, `topups jsonb` column |
| 12 | "Works on hand-logged spending / no bank connection needed" | Prompt 2 | `sumRunwaySpend()` reads `transactions` regardless of source; `hasSpendLoggedToday()` drives the log nudge |
| 13 | "It ends properly, either way… what you had left over / where it went" | Prompt 2 | `resolveOutcome()`, `RunwayFinaleModal.tsx`, `biggestLeak()`, `tighterPerDaySuggestion()` |
| 14 | "Offer to stash leftovers in a goal" | Prompts 2 + 3 | Finale → goal contribution deep link; highest-priority underfunded goal chosen |
| 15 | "Free to start, always" (runway creation is free) | Prompt 2 | `lib/proFeatures.ts` — only `runwayHistory` is gated; comment at L101 states creation is free forever |
| 16 | "Stash Pro adds runway history and leak analysis" | Prompt 2 | `PRO_FEATURES.runwayHistory` copy verbatim |
| 17 | "Mark what matters as high priority… spare money goes there first" | Prompt 3 | `lib/goalPriority.ts`; spare-money routing in `lib/aiGoalsFetch.ts` / round-up sweep |
| 18 | "Low-priority goals stop nagging" | Prompt 3 | Nudge schedule function in `lib/goals.ts` (high = weekly, medium = monthly, low = never) + `lib/goalNudgeStore.ts` |
| 19 | "£15/week and the festival's covered" | Prompt 6 | `lib/goalEvents.ts` + weekly-gap maths in `lib/goalDeadlines.ts`; `EVENT_TEMPLATES` includes festival |
| 20 | "Get Money: what's worth selling, what you can claim, side hustles with honest effort and weekly ranges" | Prompt 7 | `constants/getMoney.ts` — `GET_MONEY_SECTIONS = ['sell','student','hustle']`, `EFFORT_LEVELS`, `GetMoneyBand` |
| 21 | "No 'passive income' nonsense" | Prompt 7 | Effort-labelled content model; gemini-proxy system prompt forbids investment/gambling/crypto/MLM advice |
| 22 | "Shared pots with invite links" | **Already live in 2.0.8** | `hooks/useGoalInvites.ts`, `app/join-goal/[code].tsx`, `marketing-site/invite-goal.html` |
| 23 | "Split bills, settled properly" | **Already live in 2.0.8** | Split-bill feature + `app/join-split/[code].tsx`, `marketing-site/join.html` |
| 24 | "Free on the App Store" | Live | iTunes lookup: `offers.price = 0` |
| 25 | "UK-built, EU-hosted" | Live | Supabase project `inilmwnucqhxdnznlidt`, region eu-north-1 |

---

## Claims deliberately NOT made

| Not claimed | Why |
|---|---|
| Group challenges / no-spend weekends / group leaderboards | **Prompt 8 is not built.** Panel 3 of the landing page uses shared goals + split bills instead — both live in 2.0.8. Challenge content ideas 21–23 are marked do-not-publish. |
| Daily "today's number" push notification | `notify-runway-daily` ships behind `RUNWAY_DAILY_PUSH_ENABLED`, which is **off**, and the cron is unscheduled. Not a user-visible feature yet. |
| Any specific amount a user will earn or claim | Get Money content is guidance with effort labels and ranges — never a promise. Minors use this app. |
| Testimonials, user counts, ratings | We don't have honest ones to show. The site's "early days" slot stays a reserved placeholder. |
| Competitor names or screenshots | Content idea 3 uses a generic mock form field, never a branded competitor screen. |

---

## Landing-page demo honesty

The `/no-job` Make It Last demo is labelled **"Illustrative demo"** (same treatment as the affordability demo on the homepage) and its JS reproduces the real client maths from `lib/runway.ts`:

```
dailySafeToSpend = max(0, remaining / daysLeft)   // daysLeft includes today
```

Verified in-browser: £120 over 11 days with 4 days logged (£43.60) → **£10.91/day, £76.40 left, 7 days, "On track"**. Log £25 → **£8.57/day, £51.40 left, 6 days, "Spending faster than planned"**. The static (no-JS) markup and the body copy carry those exact figures, so nothing contradicts anything.
