# Goals saving journey: build brief for implementation agents

Worktree: `/Users/ammad/Downloads/Projects/stash-wt-goals-saving`, branch `feat/goals-saving-journey`, base origin/main 810cd4a3.
Product spec: `docs/plans/goals-saving-plan-2026-11-05.md`. Read it first. Owner decisions: reminders are ON by default with a visible off switch; secondary goal tools are hidden under "More goal options", not removed; round-ups and pot lock stay untouched.

## Hard rules (every agent)

- Work only in this worktree. Never touch `/Users/ammad/Downloads/Projects/STASH_AI-main` or any other worktree.
- NO git write commands (no add/commit/stash/reset/checkout). The orchestrator commits.
- NO production actions: no `supabase db push`, no `supabase functions deploy`, no `eas update`, no `supabase db query --linked` writes, no OTA. Migrations and edge functions are written as files only.
- Do not change package.json / package-lock.json or install anything. `node_modules` is an APFS clone, so it is safe to use.
- Edit only the files your task assigns to you. If you truly need a change elsewhere, make the smallest change and list it in your report.
- Read `AGENTS.md` and `docs/design/PRINCIPLES.md` + `docs/design/interaction-principles.md` before UI work.

## Verification you must run before reporting

- `npx tsc --noEmit -p .`. Baseline errors on origin/main are in `/tmp/goals-tsc-baseline.txt`; you must add none.
- `npx jest <your test files and the existing tests for files you touched>`. Run the actual command and read the exit code. Never pipe it through `tail`, because a pipe hides the exit code.
- Lint the changed files with `git diff --name-only | grep -E '\.(ts|tsx)$' | tr '\n' '\0' | xargs -0 npx eslint`. macOS bash has no mapfile.

## Repo gotchas that apply here

- i18n is SOURCE-KEYED: `t('English text')`. Template literals never translate, so use `t('Record {amount} saved', { amount })`-style interpolation the way neighbouring code does. accessibilityLabel and placeholder need explicit translation. Wire new strings into the matching `constants/i18n/*Strings.ts` module for all 8 languages (follow `constants/i18n/completedGoalsStrings.ts` / `wideGoalsStrings.ts`). Feature modules only ADD sources and never re-translate generic keys like 'Done' or 'Cancel' (guard test `i18nFeatureModuleGenericKeys`). Never label a confirm button 'Done'.
- Auto-presented prompts use `components/ScreenOverlay.tsx`, never `<Modal transparent>`.
- `flex:1` on a ScrollView contentContainerStyle kills scrolling. Use flexGrow.
- Never put focus/active `shadow*` toggles on a View that contains a TextInput (iOS Fabric blurs it).
- Key effects on `user?.id`, never on the `user` object.
- Day counts must use `utils/calendarDays.ts`, never `Math.ceil(ms/86400000)` (DST).
- Copy: plain words, no money-movement claims. Stash TRACKS savings; it never moves money. "Record £18 saved", never "Save £18" / "Move £18".
- One primary (filled) action per screen state. Secondary actions are quiet text links.

## Live production facts (verified read-only 5 Nov 2026; do NOT re-query prod)

- `goal_plans` columns: id, goal_id, user_id, amount, currency_code, cadence (weekly|fortnightly|monthly|when_paid), first_due_date (NULL iff when_paid), checkpoint_amount, reason, constraint_note, reminders (CHECK in ('in_app','off')), snoozed_until, status (active|cleared), revision, last_request_id, assumptions jsonb, accepted_at, updated_at, shared_with_group, shared_at. UNIQUE (goal_id, user_id).
- Live RPCs: `save_goal_plan(p_goal_id, p_amount, p_cadence, p_first_due_date, p_checkpoint_amount, p_reason, p_constraint_note, p_reminders, p_expected_revision, p_request_id, p_assumptions)`, `set_goal_plan_snooze(p_goal_id, p_until)`, `clear_goal_plan(p_goal_id, p_expected_revision)`, `record_personal_goal_saving(p_goal_id, p_goal_amount, p_source_amount, p_source_currency, p_exchange_rate, p_request_id)`, `record_shared_goal_contribution(p_goal_id, p_goal_amount, p_source_amount, p_source_currency, p_exchange_rate, p_wallet_amount, p_note, p_sub_goal_id, p_request_id)`, legacy `add_personal_goal_savings(p_goal_id, p_amount)`, `add_shared_goal_contribution(...)`.
- Push infra: `push_tokens(user_id, token, platform)`, `push_tickets(ticket_id, token, source_fn)`, `user_notification_prefs` (per-type booleans like notify_split_reminder, notify_app_update), and a dedupe log pattern `runway_daily_push_log(user_id, local_date, sent_at)` pruned by cron.
- Cron pattern: `select public.cron_http_post('<job>', '<function-slug>', <timeout_ms>)` in pg_cron. Daily reminder precedent: `notify-split-reminder` at `20 10 * * *`. WARNING: `notify-runway-daily` is cron'd HOURLY. Any "daily" sender must gate on the user's local hour AND have a durable unique dedupe key, or it sends 24 times.
