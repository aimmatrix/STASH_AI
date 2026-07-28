# STASH AI — Finish Pack for the No-Income Suite
**Date:** 2026-07-28 · **Follows:** `AGENT_BUILD_PROMPTS_NO_INCOME_2026-07-28.md` (paste that file's **Section 0** above every prompt here too).

## Review verdict (state as of 2026-07-28)
All 9 prompts' artifacts exist and the **combined tree passes the full gate**: `tsc` clean · lint 0 errors (66 warnings) · jest **2356/2356**. Live DB already has: `profiles.income_mode/income_sources`, `goals.priority`, `goals.kind`, `goal_member_prefs`, `runways`, `made-it-last` badge.

**What is NOT done:**
1. Almost everything is **uncommitted** — only Prompt 4's two i18n commits exist (`176625cb`, `aae5b52d` on `feat/income-mode-copy`). ~106 files from Prompts 1,2,3,5,6,7,8,9 are staged/untracked on the shared working tree. → **Prompt F1**
2. **UTC day-boundary gap** in `_shared/runwayMath.ts`, `_shared/challengeEval.ts`, `notify-runway-daily` (documented in-code by the agents; `profiles` has no timezone column). Blocks scheduling any daily cron. → **Prompt F2**
3. **No combined simulator verification** — each agent verified its slice at a different tree state; nobody has walked the whole suite end-to-end. Runway top-up prompt has never been seen on screen. → **Prompt F3**
4. **i18n gaps** — hundreds of new keys (`runway_*`, `challenge_*`, `income_mode_*`, `__nosalary` variants, `supplementalStrings.ts`) likely missing from non-English locales. → **Prompt F4**
5. **User-fired ship steps** — challenges migration not applied live (verified: 0 tables); 3 new edge functions + modified `gemini-proxy` not deployed; marketing site not deployed; EAS build. → **Ship Checklist** (not an agent prompt).

**Run order:** F1 first (nothing else is safe until the work is committed) → F2 + F4 in parallel → Ship Checklist steps 1–2 → F3 (final sweep) → remaining ship steps.

---

## PROMPT F1 — Commit the suite & clean the tree

**Goal:** Turn ~106 loose files on `feat/income-mode-copy` into a reviewable commit series and push the branch (NOT main). No code changes except what's listed under Exclusions.

**Situation:** The working tree at repo root contains the completed but uncommitted work of 7 feature prompts, entangled (shared files like `constants/i18n/strings.ts`, `app/(tabs)/index.tsx`, `lib/proFeatures.ts`, `lib/atlasContext.ts` were touched by several). The branch already carries two i18n commits — keep them as-is.

1. **Before anything:** `git status -sb` and confirm you are on `feat/income-mode-copy` (concurrent sessions share this tree — re-check before EVERY commit). Run `git stash list` — if anything is stashed, stop and report.
2. **Exclusions — never commit:**
   - `~$INVESTOR_DECK_THREE_VERTICALS_2026-07-26.pptx` (Office lock file). Add a `~$*` line to `.gitignore` in the first commit.
   - `.claude/launch.json` — inspect the diff; if it's personal dev-server config, leave uncommitted.
   - Inspect `app.json` and `supabase/config.toml` diffs and report what they contain BEFORE committing them (app.json was already modified before this suite started — its diff may belong to unrelated work; if unclear, leave it out and say so).
3. **Commit series** — one commit per feature, in dependency order, message format `feat(<area>): <what> [prompt N]`:
   1. `chore: gitignore Office lock files` + the two prompt-pack docs (`AGENT_BUILD_PROMPTS...md`, `AGENT_FINISH_PROMPTS...md`, `INCOME_MODE_COPY_AUDIT...md` if untracked)
   2. Income mode [1]: `lib/incomeMode.ts`, `components/IncomeSource*`, `components/IncomeModeCatchUpCard.tsx`, `supabase/migrations/20260728120000_income_mode.sql`, `__tests__/incomeMode.test.ts`, `__tests__/incomeSourceChips.test.tsx`
   3. Runway [2]: `lib/runway*.ts`, `hooks/useRunway.ts`, `app/runway.tsx`, `components/Runway*`, `supabase/functions/_shared/runwayMath.ts`, `supabase/functions/notify-runway-daily/`, `supabase/migrations/20260728140000_runways.sql`, `__tests__/runway.test.ts`
   4. Goal priority [3]: `lib/goalPriority.ts`, `lib/goalNudgeStore.ts`, `components/GoalPriority*`, `components/GoalPaceRiskCard.tsx`, `supabase/migrations/20260728123000_goal_priority.sql`, `__tests__/goalPriority.test.ts`
   5. Events [6]: `lib/goalEvents.ts`, `app/(tabs)/goals/new-event.tsx`, `components/EventRecapCard.tsx`, `supabase/migrations/20260728150000_goal_events.sql`, `__tests__/goalEvents.test.ts`
   6. Dashboard [5]: `lib/dashboardWidgets.ts`, `lib/dashboardLayout.ts`, `hooks/useDashboardLayout.ts`, `__tests__/dashboardLayoutIncomeMode.test.ts`
   7. Get Money [7]: `app/get-money.tsx`, `constants/getMoney.ts`, `lib/getMoneyContent.ts`, `lib/findMoney.ts`, `components/GetMoneyCard.tsx`, `components/FindMoneyCard.tsx`, `supabase/functions/gemini-proxy/index.ts`, `__tests__/getMoney.test.ts`
   8. Challenges [8]: everything `challenge*` (app routes, components, hooks, lib, `supabase/functions/challenge-daily-eval/`, `notify-challenge-invite/`, `_shared/challengeEval.ts`, `supabase/migrations/20260728160000_challenges.sql`, `__tests__/challenges.test.ts`)
   9. Marketing [9]: `marketing-site/no-job.html`, `marketing-site/index.html`, `_redirects`, `vercel.json`, `marketing/` docs
   10. Shared-file remainder: any still-dirty shared files (`strings.ts`, tab screens, `lib/goals.ts`, `hooks/useGoals.tsx`, `lib/atlasContext.ts`, `lib/solon/*`, `lib/analytics.ts`, `lib/proFeatures.ts`, test updates, …) go in the LAST feature commit that logically owns them; if a file mixes several features' changes, do NOT split hunks — put it in commit 8 and note it in the message. Only the FINAL tree must pass the gate; intermediate commits need not each build.
4. **Gate on the final tree** (`tsc` + `expo lint` + `jest`), then `git push -u origin feat/income-mode-copy`. Do NOT push main, do NOT open a PR, do NOT apply migrations or deploy functions.
5. **Report:** commit list, anything excluded/unclear (app.json!), gate output summary.

---

## PROMPT F2 — Timezone correctness for daily boundaries

**Goal:** Add a real timezone to profiles and make every server-side "day" computation use it. This unblocks scheduling `notify-runway-daily` and `challenge-daily-eval`. The gap is already documented in-code at `supabase/functions/_shared/challengeEval.ts` (header) and `_shared/runwayMath.ts` — read both first.

1. **Migration** `<timestamp>_profile_timezone.sql`: `profiles.timezone text` (nullable; IANA name, e.g. `Europe/London`), CHECK length < 64, and the mandatory `GRANT UPDATE (timezone) ON public.profiles TO authenticated;`.
2. **Client:** on app start (find where the session-start profile sync happens — e.g. where `identifyUser`/language sync runs in `app/_layout.tsx` / `context/AuthContext.tsx`), write `Intl.DateTimeFormat().resolvedOptions().timeZone` to `profiles.timezone` if it differs from the stored value. Silent, no UI.
3. **Server:** in `_shared/runwayMath.ts` and `_shared/challengeEval.ts`, add `localDateString(date: Date, tz: string | null): 'YYYY-MM-DD'` implemented with `Intl.DateTimeFormat('en-CA', { timeZone: tz ?? 'UTC', ... })` (Deno supports full ICU). Replace every UTC day computation with it, threading each user's `profiles.timezone` through `notify-runway-daily` and `challenge-daily-eval` (they already join profiles for push tokens — extend the select). Null timezone → UTC (today's behavior, so this is strictly additive).
4. **Update the KNOWN LIMITATION comments** to describe the new behavior instead of deleting them silently.
5. **Tests:** unit-test `localDateString` for: UTC vs `America/Los_Angeles` across midnight, DST spring-forward day, junk tz falling back to UTC. Challenge eval: a user in LA at 23:30 local must not have their day evaluated early.
6. **Do not schedule any cron.** Ship the code; the owner applies the migration and schedules. Client-side day boundaries (`lib/runway.ts`) already use local time — do not touch them; the goal is server agreement with the client.
7. Gate + report per Section 0.

---

## PROMPT F3 — Combined end-to-end simulator verification (the suite has never been walked as a whole)

**Goal:** One agent walks the ENTIRE no-income suite in the iOS simulator against the live backend and delivers a written verification report with screenshots. You are testing integration seams between 8 different agents' work — assume nothing.

⚠️ The simulator's logged-in account writes to PROD. Use a fresh throwaway account for the main pass (the flows below create one anyway). Do not touch the marketing demo account (Alex Carter). Clean up all test rows when done (goals, runways, challenges, transactions you created).

**Pass 1 — fresh account, `nothing_regular` mode:**
1. Onboarding: signup → "How does money reach you?" step → pick "It just appears sometimes" (verify it deselects others) → confirm NO salary-amount question appears afterwards → finish. Check `profiles.income_mode='none'` (report the value you see in-app, e.g. via the profile Income row).
2. Dashboard: adaptive order (runway widget top), no payday/income widgets, no salary vocabulary anywhere (Prompt 4's `tm()` copy live), FirstWins checklist shows the non-salary variant.
3. Runway: create £50 / 5 days → log a £10 expense (set the type! use the normal add-transaction UI) → daily number updates correctly per start-of-day-allowance semantics → **the never-seen flow:** log an INCOME transaction dated today while the runway is active → the "add it to your runway?" top-up prompt must appear → accept → remaining increases, `topups` populated. Screenshot each state.
4. Goals + priority: create 2 goals (one HIGH, one LOW) → list sorts HIGH first, chip renders → create an Event from a template (festival, 4 weeks out) → weekly "£X/week to make it" number shown; contribute; number drops. Verify the event on the calendar tab.
5. Get Money: hub renders UK content; "Find me money" Atlas action returns leak amounts + ideas + a HIGH-goal tie-in (requires gemini-proxy deployed — if the action 404s, record it as BLOCKED-ON-DEPLOY, not failed).
6. Atlas sanity: ask Atlas something money-related; its answer must not mention salaries/paydays and should reference the runway if relevant.

**Pass 2 — salaried control account:** quick sweep that a `job`-mode account still gets the classic dashboard order, payday surfaces, and unchanged copy. The suite must be invisible to them.

**Pass 3 — challenges (only if the challenges migration is applied live; otherwise mark the whole pass BLOCKED-ON-USER):** two accounts: create No-Spend Weekend → invite code → join from account B → self-report a day on B → both rosters show ✅/❌ and NEVER amounts → challenge chat message flows. Verify in SQL (read-only) that account B cannot select `spent` (expect 42501 via a hand-rolled query with the anon/user key, NOT service role).

**Report format:** per item — PASS / FAIL(+evidence) / BLOCKED(+on what), with screenshots for the money-visible states. Fix nothing beyond one-line obvious breaks; anything structural goes in the report. Known sim gotchas: Pressables need held taps; navigate via `stashai://<route>` deep links when tab taps don't register; cold-relaunch before debugging any "Property X doesn't exist" error.

---

## PROMPT F4 — i18n gap fill for the new suite

**Goal:** Every new key shipped by Prompts 1–8 exists in ALL supported locales with native-quality, register-matched translations.

1. Scope: `constants/i18n/strings.ts` and `constants/i18n/supplementalStrings.ts` — new prefixes `income_mode_`, `runway_`, `goal_priority_`, `event_`/`goal_event_`, `get_money_`, `challenge_`, and every `__nosalary` variant. Diff against `origin/main` to enumerate exactly which keys are new.
2. Detect the repo's locale structure from those files (languages live alongside the keys — follow the existing shape exactly) and list, per locale, which new keys are missing or still English.
3. Translate with the app's register: informal, warm, Gen Z-adjacent but not cringe; the `__nosalary` variants must preserve the "stretch it / make it last" framing, not re-import salary vocabulary that the base string removed. Currency symbols and `{placeholders}` untouched.
4. Special care: challenge banter strings ("Day 4 got Sam. It happens.") must stay light in every language — if a joke doesn't translate, replace it with warmth, not a literal translation.
5. Gate (tsc catches missing-key type errors if the dictionaries are typed) + run any existing i18n coverage test; report a per-locale fill count.

---

## SHIP CHECKLIST — owner-fired steps (NOT an agent prompt; agents must never do these)

In order, after F1 (and F2 for steps 4–5):
1. **Apply challenges migration** `supabase/migrations/20260728160000_challenges.sql` (creates 4 tables + RPCs + badge seed; idempotent). Also apply F2's timezone migration when ready.
2. **Deploy edge functions** (supabase CLI, not MCP): `challenge-daily-eval`, `notify-challenge-invite`, `notify-runway-daily` (stays dormant — no cron yet).
3. **⚠️ gemini-proxy — drift check before deploy:** a gemini-proxy redeploy has been pending since the 2026-07-22 feedback batch (flag-gated changes). Pull the LIVE function definition and diff against local before deploying — confirm local contains everything live has plus `find_money`; otherwise you roll back the live version. Deploy only after the diff is clean.
4. **Schedule crons** (only after F2's migration is applied + function redeployed): `challenge-daily-eval` daily; `notify-runway-daily` only when you decide to turn the flag on.
5. **Marketing site:** verify `no-job.html` + homepage section locally, then `cd marketing-site && vercel deploy --prod --yes` (no git integration; agent deploys are blocked by the classifier).
6. **Merge & build:** review the `feat/income-mode-copy` PR/branch → merge to main → push (agents cannot push main) → EAS build → TestFlight smoke test.
7. **ASO:** apply `marketing/ASO_NO_INCOME_2026.md` choices in App Store Connect.
